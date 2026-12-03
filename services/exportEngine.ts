import { toSvg } from 'html-to-image';

export const EXPORT_NODE_FILTER = (node: Node): boolean => {
  if (node.nodeType !== 1) return true;
  const el = node as HTMLElement;
  return el.tagName !== 'IFRAME' && el.tagName !== 'SCRIPT';
};

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(navigator.userAgent) ||
    (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches)
  );
}

export function isWebKitBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return (
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Safari/i.test(ua) && !/Chrome|Chromium|Android|Edg/i.test(ua))
  );
}

// iOS Safari hard canvas limit is 16,777,216 px (4096 x 4096).
// Keep a comfortable safety margin so mobile devices never blank or OOM.
const MOBILE_MAX_CANVAS_AREA = 14_000_000;
const MOBILE_MAX_CANVAS_HEIGHT = 14_500;
const DESKTOP_MAX_CANVAS_AREA = 64_000_000;
const DESKTOP_MAX_CANVAS_HEIGHT = 16_384;

// Vertical slice height for banded SVG rasterization (stays well below 4096px GPU texture limits).
const MOBILE_BAND_HEIGHT = 2000;
const DESKTOP_BAND_HEIGHT = 3600;

// Bounded LRU cache of fetched woff2/font data URLs across exports in the same session.
const MAX_FONT_CACHE_ENTRIES = 120;
const MAX_FONT_CACHE_BYTES = 6_000_000;
const fontDataUrlCache = new Map<string, string>();
let fontCacheBytes = 0;

function getCachedFontDataUrl(url: string): string | undefined {
  const hit = fontDataUrlCache.get(url);
  if (hit !== undefined) {
    // Refresh LRU order
    fontDataUrlCache.delete(url);
    fontDataUrlCache.set(url, hit);
  }
  return hit;
}

function setCachedFontDataUrl(url: string, dataUrl: string): void {
  if (dataUrl.length > MAX_FONT_CACHE_BYTES) return;
  const existing = fontDataUrlCache.get(url);
  if (existing !== undefined) {
    fontCacheBytes -= existing.length;
    fontDataUrlCache.delete(url);
  }
  while (
    fontDataUrlCache.size >= MAX_FONT_CACHE_ENTRIES ||
    fontCacheBytes + dataUrl.length > MAX_FONT_CACHE_BYTES
  ) {
    const oldestKey = fontDataUrlCache.keys().next().value;
    if (!oldestKey) break;
    const oldestVal = fontDataUrlCache.get(oldestKey);
    fontDataUrlCache.delete(oldestKey);
    if (oldestVal) fontCacheBytes -= oldestVal.length;
  }
  fontDataUrlCache.set(url, dataUrl);
  fontCacheBytes += dataUrl.length;
}

const URL_EXTRACT_REGEX = /url\((['"]?)([^'")]+)\1\)/g;

function normalizeFontFamily(font: string): string {
  return font.trim().replace(/^["']|["']$/g, '').trim();
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseUnicodeRanges(rangeStr: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  if (!rangeStr) return ranges;

  for (const rawPart of rangeStr.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const match = part.match(/^U\+([0-9a-fA-F?]+)(?:-([0-9a-fA-F]+))?$/i);
    if (!match) continue;

    const startRaw = match[1];
    const endRaw = match[2];

    if (startRaw.includes('?')) {
      const low = parseInt(startRaw.replace(/\?/g, '0'), 16);
      const high = parseInt(startRaw.replace(/\?/g, 'F'), 16);
      if (!Number.isNaN(low) && !Number.isNaN(high)) {
        ranges.push([low, high]);
      }
    } else if (endRaw) {
      const low = parseInt(startRaw, 16);
      const high = parseInt(endRaw, 16);
      if (!Number.isNaN(low) && !Number.isNaN(high)) {
        ranges.push([low, high]);
      }
    } else {
      const cp = parseInt(startRaw, 16);
      if (!Number.isNaN(cp)) {
        ranges.push([cp, cp]);
      }
    }
  }
  return ranges;
}

function collectUsedCodePoints(node: HTMLElement): Set<number> {
  const codePoints = new Set<number>();
  // Include basic ASCII printable range (counters, punctuation, numbers, Latin)
  for (let cp = 0x20; cp <= 0x7e; cp += 1) {
    codePoints.add(cp);
  }
  const text = node.textContent || '';
  for (let i = 0; i < text.length; i += 1) {
    const cp = text.codePointAt(i);
    if (cp !== undefined) {
      codePoints.add(cp);
      if (cp > 0xffff) i += 1;
    }
  }
  return codePoints;
}

function rangeIntersectsCodePoints(
  ranges: Array<[number, number]>,
  codePoints: Set<number>
): boolean {
  if (ranges.length === 0) return true;
  for (const cp of codePoints) {
    for (let i = 0; i < ranges.length; i += 1) {
      if (cp >= ranges[i][0] && cp <= ranges[i][1]) {
        return true;
      }
    }
  }
  return false;
}

function collectUsedFontFamilies(node: HTMLElement): Set<string> {
  const families = new Set<string>();
  const addStack = (stack: string | null | undefined) => {
    if (!stack) return;
    for (const part of stack.split(',')) {
      const normalized = normalizeFontFamily(part);
      if (normalized) families.add(normalized);
    }
  };

  addStack(window.getComputedStyle(node).fontFamily);
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT);
  let current = walker.nextNode();
  let visited = 0;
  // Cap walk for gigantic documents while still sampling every distinct container/element type
  while (current && visited < 1500) {
    if (current instanceof HTMLElement) {
      const inlineFont = current.style.fontFamily;
      if (inlineFont) {
        addStack(inlineFont);
      } else {
        addStack(window.getComputedStyle(current).fontFamily);
      }
      visited += 1;
    }
    current = walker.nextNode();
  }
  return families;
}

function getLoadedFontFamilies(): Set<string> | null {
  if (typeof document === 'undefined' || !document.fonts) return null;
  const loaded = new Set<string>();
  try {
    document.fonts.forEach((face) => {
      if (face.status === 'loaded') {
        const fam = normalizeFontFamily(face.family);
        if (fam) loaded.add(fam);
      }
    });
    return loaded;
  } catch {
    return null;
  }
}

function resolveFontUrl(rawUrl: string, baseHref: string | null): string {
  if (/^(data:|https?:|blob:)/i.test(rawUrl)) return rawUrl;
  try {
    return new URL(rawUrl, baseHref || window.location.href).href;
  } catch {
    return rawUrl;
  }
}

async function fetchFontAsDataUrl(url: string, timeoutMs: number): Promise<string | null> {
  const cached = getCachedFontDataUrl(url);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'force-cache',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) {
      setCachedFontDataUrl(url, dataUrl);
    }
    return dataUrl;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Builds a minimal @font-face CSS bundle containing ONLY:
 * 1. Font families actually used in `node` AND confirmed loaded in `document.fonts`
 *    (skips all 460+ Noto Sans SC slices on iOS/macOS when system PingFang SC is active,
 *     and skips any blocked/unreachable remote font CDN).
 * 2. Specific `unicode-range` woff2 slices that intersect characters actually present in `node`.
 * 3. Bounded concurrency, HTTP disk cache reuse (no cacheBust), in-memory cache, and byte/time budgets.
 */
async function buildCompactFontEmbedCSS(
  node: HTMLElement,
  mobile: boolean
): Promise<string> {
  if (typeof document === 'undefined') return '';

  // Wait briefly for webfonts, but never stall indefinitely if a remote CDN is blocked.
  if (document.fonts?.ready) {
    await Promise.race([document.fonts.ready.catch(() => {}), delay(2200)]);
  }

  const usedFamilies = collectUsedFontFamilies(node);
  if (usedFamilies.size === 0) return '';

  const loadedFamilies = getLoadedFontFamilies();
  const targetFamilies = new Set<string>();
  usedFamilies.forEach((fam) => {
    if (!loadedFamilies || loadedFamilies.has(fam)) {
      targetFamilies.add(fam);
    }
  });

  if (targetFamilies.size === 0) return '';

  const usedCodePoints = collectUsedCodePoints(node);

  interface MatchedFontRule {
    cssText: string;
    rawUrl: string;
    resolvedUrl: string;
  }

  const matchedRules: MatchedFontRule[] = [];
  const seenKeys = new Set<string>();

  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      // Cross-origin stylesheet without CORS headers
      continue;
    }
    if (!rules) continue;

    for (let i = 0; i < rules.length; i += 1) {
      const rule = rules[i];
      if (rule.type !== CSSRule.FONT_FACE_RULE) continue;

      const fontRule = rule as CSSFontFaceRule;
      const family = normalizeFontFamily(fontRule.style.getPropertyValue('font-family'));
      if (!family || !targetFamilies.has(family)) continue;

      const src = fontRule.style.getPropertyValue('src');
      if (!src || !src.includes('url(')) continue;

      const unicodeRange = fontRule.style.getPropertyValue('unicode-range');
      const parsedRanges = parseUnicodeRanges(unicodeRange);
      if (!rangeIntersectsCodePoints(parsedRanges, usedCodePoints)) continue;

      URL_EXTRACT_REGEX.lastIndex = 0;
      let rawUrl: string | null = null;
      let match: RegExpExecArray | null;
      while ((match = URL_EXTRACT_REGEX.exec(src)) !== null) {
        const candidate = match[2];
        if (!candidate || candidate.startsWith('data:')) continue;
        if (!rawUrl) rawUrl = candidate;
        if (/\.woff2(\?|$)/i.test(candidate)) {
          rawUrl = candidate;
          break;
        }
      }
      if (!rawUrl) continue;

      const resolvedUrl = resolveFontUrl(rawUrl, sheet.href);
      const dedupeKey = `${family}|${fontRule.style.getPropertyValue('font-weight')}|${fontRule.style.getPropertyValue('font-style')}|${resolvedUrl}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      matchedRules.push({
        cssText: fontRule.cssText,
        rawUrl,
        resolvedUrl,
      });
    }
  }

  if (matchedRules.length === 0) return '';

  const maxTotalBytes = mobile ? 4_500_000 : 12_000_000;
  const deadline = Date.now() + (mobile ? 8000 : 12000);
  const concurrency = mobile ? 4 : 6;

  let totalBytes = 0;
  let nextIdx = 0;
  const embeddedCssBlocks: string[] = [];

  const worker = async () => {
    while (nextIdx < matchedRules.length) {
      if (Date.now() > deadline || totalBytes >= maxTotalBytes) break;
      const idx = nextIdx;
      nextIdx += 1;

      const item = matchedRules[idx];
      const remaining = Math.max(800, Math.min(4000, deadline - Date.now()));
      const dataUrl = await fetchFontAsDataUrl(item.resolvedUrl, remaining);
      if (!dataUrl) continue;

      if (totalBytes + dataUrl.length > maxTotalBytes) continue;
      totalBytes += dataUrl.length;

      // Replace url(...) with embedded data URL
      const inlinedRule = item.cssText.replace(
        URL_EXTRACT_REGEX,
        (full, _quote, matchedUrl) => {
          if (matchedUrl === item.rawUrl) {
            return `url("${dataUrl}")`;
          }
          return full;
        }
      );
      embeddedCssBlocks.push(inlinedRule);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, matchedRules.length) }, () => worker())
  );

  return embeddedCssBlocks.join('\n');
}

/**
 * Loads an SVG data URL into an HTMLImageElement safely.
 * Fixes html-to-image@1.11.11's unhandled `img.decode()` rejection deadlock
 * and enforces a strict timeout so mobile browsers can never hang forever.
 */
async function loadSvgImageSafely(
  src: string,
  opts: { timeoutMs?: number; warmupWebKit?: boolean } = {}
): Promise<HTMLImageElement> {
  const timeoutMs = opts.timeoutMs ?? 15_000;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      el.onload = null;
      el.onerror = null;
      el.src = '';
      reject(new Error('SVG image decode timed out'));
    }, timeoutMs);

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.onload = null;
      el.onerror = null;
      resolve(el);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.onload = null;
      el.onerror = null;
      el.src = '';
      reject(err);
    };

    el.onload = () => {
      const done = () => requestAnimationFrame(() => finish());
      if (typeof el.decode === 'function') {
        // Always handle rejection: if SVG decode rejects after onload, still proceed to drawImage.
        el.decode().then(done, done);
      } else {
        done();
      }
    };

    el.onerror = () => fail(new Error('SVG image failed to load'));
    el.decoding = 'async';
    el.src = src;
  });

  if (opts.warmupWebKit) {
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    const pCtx = probe.getContext('2d');
    if (pCtx) {
      try {
        pCtx.drawImage(img, 0, 0, 2, 2);
      } catch {
        // ignore warmup failure
      }
    }
    probe.width = 0;
    probe.height = 0;
    await delay(60);
  }

  return img;
}

/**
 * Extracts the URL-encoded inner DOM markup from html-to-image's `toSvg()` output
 * so we can wrap it in small vertical band SVGs without re-cloning or re-encoding.
 */
function extractEncodedForeignObjectBody(svgDataUrl: string): string | null {
  const prefix = 'data:image/svg+xml;charset=utf-8,';
  if (!svgDataUrl.startsWith(prefix)) return null;

  const openTagStart = svgDataUrl.indexOf('%3CforeignObject');
  if (openTagStart === -1) return null;

  const openTagEnd = svgDataUrl.indexOf('%3E', openTagStart);
  if (openTagEnd === -1) return null;

  const closeTag = '%3C%2FforeignObject%3E%3C%2Fsvg%3E';
  const closeIdx = svgDataUrl.lastIndexOf(closeTag);
  if (closeIdx === -1 || closeIdx <= openTagEnd) return null;

  return svgDataUrl.slice(openTagEnd + 3, closeIdx);
}

function buildBandSvgDataUrl(
  encodedInnerNode: string,
  width: number,
  totalHeight: number,
  bandY: number,
  bandHeight: number
): string {
  const head = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bandHeight}" viewBox="0 0 ${width} ${bandHeight}">` +
      `<foreignObject width="${width}" height="${bandHeight}" x="0" y="0" externalResourcesRequired="true">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${bandHeight}px;overflow:hidden;position:relative;margin:0;padding:0;box-sizing:border-box;">` +
      `<div style="position:absolute;top:-${bandY}px;left:0;width:${width}px;height:${totalHeight}px;margin:0;padding:0;box-sizing:border-box;">`
  );
  const tail = encodeURIComponent('</div></div></foreignObject></svg>');
  return `data:image/svg+xml;charset=utf-8,${head}${encodedInnerNode}${tail}`;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('PNG encoding timed out'));
    }, 20_000);

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          window.clearTimeout(timer);
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Canvas produced empty PNG blob'));
          }
        },
        'image/png',
        1
      );
      return;
    }

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const bin = window.atob(dataUrl.split(',')[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        arr[i] = bin.charCodeAt(i);
      }
      window.clearTimeout(timer);
      resolve(new Blob([arr], { type: 'image/png' }));
    } catch (err) {
      window.clearTimeout(timer);
      reject(err instanceof Error ? err : new Error('Canvas toDataURL failed'));
    }
  });
}

export interface RenderNodeOptions {
  targetWidth: number;
  targetHeight?: number;
  sourceWidth?: number;
  sourceHeight?: number;
  backgroundColor?: string;
  filter?: (node: Node) => boolean;
  onProgress?: (message: string) => void;
  /** Disable banded rendering when caller already renders small fixed-size cards */
  disableBanding?: boolean;
}

export interface RenderNodeResult {
  blob: Blob;
  width: number;
  height: number;
  wasDownscaled: boolean;
}

/**
 * Renders a DOM node to a PNG Blob using:
 * - Minimal unicode-range-filtered WebFont embedding (avoids downloading 900+ unused CJK slices)
 * - Automatic mobile canvas pixel-area protection (stays under iOS Safari's 16.7 MP ceiling)
 * - Banded/tiled vertical SVG rasterization for tall long images (avoids >4096px GPU/SVG stalls)
 * - Timeout-guarded SVG decoding (fixes html-to-image's infinite decode deadlock)
 * - Explicit canvas backing-store cleanup (prevents mobile WebKit cumulative memory exhaustion)
 */
export async function renderNodeToPngBlob(
  node: HTMLElement,
  options: RenderNodeOptions
): Promise<RenderNodeResult> {
  const mobile = isMobileDevice();
  const webkit = isWebKitBrowser();

  const sourceWidth = options.sourceWidth ?? node.offsetWidth;
  const sourceHeight = options.sourceHeight ?? node.offsetHeight;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error('Export target has zero dimensions');
  }

  const rawWidth = Math.round(options.targetWidth);
  const rawScale = rawWidth / sourceWidth;
  const rawHeight =
    options.targetHeight != null
      ? Math.round(options.targetHeight)
      : Math.round(sourceHeight * rawScale);

  const maxArea = mobile ? MOBILE_MAX_CANVAS_AREA : DESKTOP_MAX_CANVAS_AREA;
  const maxHeight = mobile ? MOBILE_MAX_CANVAS_HEIGHT : DESKTOP_MAX_CANVAS_HEIGHT;

  let downscale = 1;
  if (rawHeight > maxHeight) {
    downscale = Math.min(downscale, maxHeight / rawHeight);
  }
  if (rawWidth * rawHeight > maxArea) {
    downscale = Math.min(downscale, Math.sqrt(maxArea / (rawWidth * rawHeight)));
  }

  const outputWidth = Math.max(1, Math.round(rawWidth * downscale));
  const outputHeight = Math.max(1, Math.round(rawHeight * downscale));
  const effectiveScale = outputWidth / sourceWidth;
  const wasDownscaled = downscale < 0.995;

  // Let loading spinner / toast paint before CPU work begins
  await delay(16);

  const fontEmbedCSS = await buildCompactFontEmbedCSS(node, mobile);

  const buildBaseSvg = async (css: string) => {
    const needsScale = Math.abs(effectiveScale - 1) > 0.0005;
    let timeoutId: number | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = window.setTimeout(() => {
        reject(new Error('DOM serialization timed out'));
      }, 18_000);
    });

    try {
      return await Promise.race([
        toSvg(node, {
          cacheBust: false,
          width: outputWidth,
          height: outputHeight,
          fontEmbedCSS: css,
          skipFonts: !css,
          filter: options.filter ?? EXPORT_NODE_FILTER,
          style: needsScale
            ? {
                transform: `scale(${effectiveScale})`,
                transformOrigin: 'top left',
                width: `${sourceWidth}px`,
                height: `${sourceHeight}px`,
              }
            : undefined,
        }),
        timeoutPromise,
      ]);
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  };

  let baseSvgDataUrl: string;
  try {
    baseSvgDataUrl = await buildBaseSvg(fontEmbedCSS);
  } catch {
    baseSvgDataUrl = await buildBaseSvg('');
  }

  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Failed to acquire 2D canvas context');
  }

  const bg = options.backgroundColor || window.getComputedStyle(node).backgroundColor;
  if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, outputWidth, outputHeight);
  }

  const bandHeight = mobile ? MOBILE_BAND_HEIGHT : DESKTOP_BAND_HEIGHT;
  const shouldBand = !options.disableBanding && outputHeight > bandHeight;
  const encodedInner = shouldBand ? extractEncodedForeignObjectBody(baseSvgDataUrl) : null;

  try {
    if (shouldBand && encodedInner) {
      let activeInner = encodedInner;
      let usingEmbeddedFonts = Boolean(fontEmbedCSS);
      const totalBands = Math.ceil(outputHeight / bandHeight);
      for (let bandIdx = 0; bandIdx < totalBands; bandIdx += 1) {
        const y = bandIdx * bandHeight;
        const bandH = Math.min(bandHeight, outputHeight - y);

        options.onProgress?.(`正在渲染长图 (${bandIdx + 1}/${totalBands})...`);

        const bandSvg = buildBandSvgDataUrl(
          activeInner,
          outputWidth,
          outputHeight,
          y,
          bandH
        );

        let bandImg: HTMLImageElement;
        try {
          bandImg = await loadSvgImageSafely(bandSvg, {
            timeoutMs: 15_000,
            warmupWebKit: bandIdx === 0 && webkit && usingEmbeddedFonts,
          });
        } catch (bandErr) {
          // If embedded font CSS caused a decode failure on mobile, switch remaining bands to system fonts
          if (usingEmbeddedFonts) {
            usingEmbeddedFonts = false;
            const fallbackSvg = await buildBaseSvg('');
            const fallbackInner = extractEncodedForeignObjectBody(fallbackSvg);
            if (!fallbackInner) throw bandErr;
            activeInner = fallbackInner;
            const retryBandSvg = buildBandSvgDataUrl(
              activeInner,
              outputWidth,
              outputHeight,
              y,
              bandH
            );
            bandImg = await loadSvgImageSafely(retryBandSvg, { timeoutMs: 15_000 });
          } else {
            throw bandErr;
          }
        }

        ctx.drawImage(bandImg, 0, y, outputWidth, bandH);
        bandImg.src = '';

        // Yield back to event loop so mobile UI stays responsive and GC can reclaim band memory
        await delay(16);
      }
    } else {
      let img: HTMLImageElement;
      try {
        img = await loadSvgImageSafely(baseSvgDataUrl, {
          timeoutMs: 15_000,
          warmupWebKit: webkit && Boolean(fontEmbedCSS),
        });
      } catch (singleErr) {
        if (fontEmbedCSS) {
          const fallbackSvg = await buildBaseSvg('');
          img = await loadSvgImageSafely(fallbackSvg, { timeoutMs: 15_000 });
        } else {
          throw singleErr;
        }
      }
      ctx.drawImage(img, 0, 0, outputWidth, outputHeight);
      img.src = '';
    }

    if (shouldBand) {
      options.onProgress?.('正在打包高清 PNG...');
      await delay(16);
    }

    const blob = await canvasToPngBlob(canvas);
    return {
      blob,
      width: outputWidth,
      height: outputHeight,
      wasDownscaled,
    };
  } finally {
    // Release GPU/RAM backing store immediately (crucial on iOS Safari's cumulative canvas pool)
    canvas.width = 0;
    canvas.height = 0;
  }
}
