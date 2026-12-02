import React, { forwardRef, useMemo, useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { ThemeConfig, TypographyConfig, PreviewMode, FrameStyleChoice } from '../types';
import { DENSITY_SPECS, FONT_SIZE_SPECS, DensitySpec } from '../constants';
import { cleanCitations, insertSpaceInMarkdown } from '../services/textUtils';
import { remarkEditorialTypography } from '../services/markdownPlugins';
import { VINTAGE_PAPER_GRAIN_DATA_URI } from '../services/paperTexture';
import {
  CustomBulletMarker,
  ThemeDivider,
  IndigoBookStamp,
  BotanicalHeaderEmblem,
  ThemeSheetBackdrop,
  SteppedTrailBlock,
  SteppedTrailItem,
  ORCA_STARS_DATA_URI,
} from './ThemeMotifs';

export const LONG_TARGET_WIDTH = 1080;
export const LONG_SAFE_MAX_HEIGHT = 14000;
export const LONG_SPLIT_MIN_HEIGHT = 3000;
export const LONG_SPLIT_MAX_HEIGHT = 4000;

export const XH_TARGET_WIDTH = 1080;
export const XH_TARGET_HEIGHT = 1443;

export function getLongCardCssWidth(fontSize: TypographyConfig['fontSize']): number {
  if (fontSize === 'sm') return 468;
  if (fontSize === 'base') return 504;
  return 524;
}

export interface LongSplitRangePx {
  minPx: number;
  maxPx: number;
}

interface PreviewCardProps {
  markdown: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
  previewMode: PreviewMode;
  exportMode?: boolean;
  longSplitRangePx?: LongSplitRangePx;
  onRenderComplete?: () => void;
}

interface InternalViewProps {
  markdown: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
  exportMode?: boolean;
  onRenderComplete?: () => void;
}

interface PageData {
  blocks: string[];
  h2StartIndex: number;
  scale: number;
  lineHeight: number;
  isCover: boolean;
}

interface ParsedSection {
  blocks: string[];
  forcePage: boolean;
  forceCompress: boolean;
}

function splitMarkdownBlocks(text: string): string[] {
  const lines = text.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  let fenceChar = '';

  const flush = () => {
    if (current.length > 0) {
      const joined = current.join('\n').trim();
      if (joined) blocks.push(joined);
      current = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);

    if (fenceMatch) {
      if (!inFence) {
        flush();
        inFence = true;
        fenceChar = fenceMatch[1][0];
        current.push(line);
      } else if (trimmed.startsWith(fenceChar.repeat(3))) {
        current.push(line);
        inFence = false;
        fenceChar = '';
        flush();
      } else {
        current.push(line);
      }
      continue;
    }

    if (inFence) {
      current.push(line);
      continue;
    }

    if (trimmed === '') {
      flush();
      continue;
    }

    if (/^#{1,6}\s+/.test(trimmed)) {
      flush();
      blocks.push(line.trim());
      continue;
    }

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flush();
      blocks.push('---');
      continue;
    }

    current.push(line);
  }

  flush();
  return blocks;
}

function isHeadingBlock(block: string): boolean {
  return /^#{1,4}\s+/.test(block.trim());
}

function isH2Block(block: string): boolean {
  return /^##\s+/.test(block.trim());
}

function isPlainListBlock(block: string): { isOrdered: boolean; items: string[] } | null {
  const trimmed = block.trim();
  if (trimmed.startsWith('>')) return null;
  const lines = trimmed.split('\n');
  const items: string[] = [];
  let isOrdered: boolean | null = null;

  for (const line of lines) {
    const ulMatch = line.match(/^\s*[-*+]\s+(.*)$/);
    const olMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (ulMatch) {
      if (isOrdered === true) return null;
      isOrdered = false;
      items.push(line);
    } else if (olMatch) {
      if (isOrdered === false) return null;
      isOrdered = true;
      items.push(line);
    } else if (items.length > 0 && /^\s{2,}\S/.test(line)) {
      items[items.length - 1] += `\n${line}`;
    } else {
      return null;
    }
  }

  if (isOrdered === null || items.length < 2) return null;
  return { isOrdered, items };
}

function reserializeListItems(items: string[], isOrdered: boolean, startNumber = 1): string {
  if (!isOrdered) return items.join('\n');
  return items
    .map((item, idx) => item.replace(/^\s*\d+\./, `${startNumber + idx}.`))
    .join('\n');
}

function extractHastText(node: any): string {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  if (node.tagName === 'br') return '\n';
  if (Array.isArray(node.children)) {
    return node.children.map(extractHastText).join('');
  }
  return '';
}

function parseSteppedTrailFromHast(blockquoteNode: any): SteppedTrailItem[] | null {
  if (!blockquoteNode || !Array.isArray(blockquoteNode.children)) return null;
  const outerEls = blockquoteNode.children.filter(
    (c: any) => c.type === 'element' || (c.type === 'text' && c.value?.trim())
  );
  if (outerEls.length !== 1 || outerEls[0].tagName !== 'blockquote') return null;

  const innerBq = outerEls[0];
  const innerEls = (innerBq.children || []).filter(
    (c: any) => c.type === 'element' || (c.type === 'text' && c.value?.trim())
  );
  if (innerEls.length !== 1 || innerEls[0].tagName !== 'ul') return null;

  const ulNode = innerEls[0];
  const liNodes = (ulNode.children || []).filter((c: any) => c.tagName === 'li');
  if (liNodes.length === 0) return null;

  return liNodes.map((li: any) => {
    const raw = extractHastText(li).trim();
    if (raw.includes('|')) {
      const [head, ...rest] = raw.split('|');
      return { title: head.trim(), subtitle: rest.join(' · ').trim() || undefined };
    }
    if (raw.includes('\n')) {
      const [head, ...rest] = raw.split('\n');
      return { title: head.trim(), subtitle: rest.join(' · ').trim() || undefined };
    }
    if (raw.includes(' — ')) {
      const [head, ...rest] = raw.split(' — ');
      return { title: head.trim(), subtitle: rest.join(' — ').trim() || undefined };
    }
    return { title: raw };
  });
}

function resolveBodyFontClass(theme: ThemeConfig, typography: TypographyConfig): string {
  const choice = typography.fontStyle || 'auto';
  if (choice === 'sans') return 'font-editorial-sans';
  if (choice === 'serif') return 'font-editorial-serif';
  if (theme.defaultFont === 'print-serif') return 'font-editorial-serif';
  if (theme.defaultFont === 'poetic-serif') return 'font-poetic-serif';
  return 'font-editorial-sans';
}

function shouldUsePrintDisplayFont(theme: ThemeConfig, typography: TypographyConfig): boolean {
  const choice = typography.fontStyle || 'auto';
  if (choice === 'sans') return false;
  if (choice === 'serif') return true;
  return theme.defaultFont === 'print-serif';
}

/**
 * Non-intrusive Optional Margin Frame Overlay (`none` | `single` | `double`)
 * Strictly z-[2] inside the isolated preview card so it NEVER overlaps top toolbars or popovers.
 */
const SheetMarginFrame: React.FC<{
  frameStyle?: FrameStyleChoice;
  theme: ThemeConfig;
  insetPx: number;
  xhScale?: boolean;
}> = ({ frameStyle = 'single', theme, insetPx, xhScale = false }) => {
  if (!frameStyle || frameStyle === 'none') return null;

  const outerAlpha = theme.isDark ? 0.24 : 0.22;
  const innerAlpha = theme.isDark ? 0.14 : 0.13;

  if (frameStyle === 'single') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-[2]"
        style={{
          inset: `${insetPx}px`,
          border: `${xhScale ? 2 : 1}px solid rgba(${theme.frameRgb}, ${outerAlpha})`,
        }}
      />
    );
  }

  const gapPx = xhScale ? 6 : 3;
  const innerWidthPx = xhScale ? 1.5 : 1;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute z-[2]"
      style={{
        inset: `${insetPx}px`,
        border: `${xhScale ? 2.5 : 1.5}px solid rgba(${theme.frameRgb}, ${outerAlpha + 0.04})`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: `${gapPx}px`,
          border: `${innerWidthPx}px solid rgba(${theme.frameRgb}, ${innerAlpha})`,
        }}
      />
    </div>
  );
};

/**
 * Botanical full-bleed moss-tea linen header banner:
 * Uses light warm ivory (#F7F7F0) for both the Phosphor botanical emblem and bold H1 title!
 */
const BotanicalHeroBanner: React.FC<{
  title: string;
  enableMotifs: boolean;
  compact?: boolean;
  xhScale?: boolean;
}> = ({ title, enableMotifs, compact = false, xhScale = false }) => {
  const lightInk = '#F7F7F0';

  return (
    <header
      className="w-full text-center select-none relative overflow-hidden"
      style={{
        backgroundColor: '#6F7E58',
        backgroundImage: [
          'repeating-linear-gradient(90deg, rgba(255,255,255,0.032) 0px, rgba(255,255,255,0.032) 1px, transparent 1px, transparent 5px)',
          'radial-gradient(circle at 50% 22%, rgba(226, 234, 210, 0.16), rgba(54, 64, 40, 0.24))',
        ].join(', '),
        padding: xhScale
          ? compact
            ? '68px 84px 60px'
            : '88px 104px 76px'
          : compact
            ? '26px 28px 23px'
            : '34px 38px 30px',
        color: lightInk,
      }}
    >
      {enableMotifs && <BotanicalHeaderEmblem color={lightInk} sizePx={xhScale ? 44 : 24} />}
      <h1
        className="font-poetic-serif"
        style={{
          margin: 0,
          fontSize: xhScale ? '54px' : '25px',
          fontWeight: 700,
          fontSynthesis: 'weight',
          WebkitTextStroke: '0.2px currentColor',
          letterSpacing: '0.07em',
          lineHeight: 1.34,
          color: lightInk,
          textWrap: 'balance',
        }}
      >
        {title}
      </h1>
    </header>
  );
};

/**
 * Shared Proportional Markdown Renderer:
 * Every vertical rhythm metric (`paragraphGapEm`, `listItemGapEm`, `blockGapEm`, `dividerGapEm`,
 * `trailConnectorEm`, `headingTopEm`, `headingBottomEm`) scales harmoniously in `em` units!
 */
const EditorialMarkdownBody: React.FC<{
  content: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
  baseFontPx: number;
  h1Ratio: number;
  h2Ratio: number;
  h3Ratio: number;
  lineHeight: number;
  densitySpec: DensitySpec;
  h2StartIndex?: number;
  isCover?: boolean;
}> = ({
  content,
  theme,
  typography,
  baseFontPx,
  h1Ratio,
  h2Ratio,
  h3Ratio,
  lineHeight,
  densitySpec,
  h2StartIndex = 0,
  isCover = false,
}) => {
  const enableMotifs = typography.enableMotifs !== false;
  const usePrintDisplay = shouldUsePrintDisplayFont(theme, typography);
  const needsSyntheticBoldHint =
    usePrintDisplay || (theme.defaultFont === 'poetic-serif' && (typography.fontStyle || 'auto') === 'auto');

  const {
    paragraphGapEm,
    listItemGapEm,
    blockGapEm,
    dividerGapEm,
    trailConnectorEm,
    headingTopEm,
    headingBottomEm,
  } = densitySpec;

  let h2Counter = h2StartIndex;

  return (
    <div
      className="orca-editorial-body break-words w-full"
      style={{
        fontSize: `${baseFontPx}px`,
        lineHeight,
        color: theme.inkColor,
        textAlign: isCover ? 'center' : undefined,
      }}
    >
      <style>{`
        /* Prevent double-stacked spacing when a section divider (---) immediately precedes a heading */
        .orca-editorial-body [data-orca-divider] + h2,
        .orca-editorial-body [data-orca-divider] + [data-orca-h2],
        .orca-editorial-body [data-orca-divider] + h3 {
          margin-top: 0.2em !important;
        }
        /* Keep top heading flush with top padding when a paginated/sliced card begins with a section heading */
        .orca-card-flow .orca-editorial-body > h2:first-child,
        .orca-card-flow .orca-editorial-body > [data-orca-h2]:first-child,
        .orca-card-flow .orca-editorial-body > h3:first-child,
        .orca-card-flow .orca-editorial-body > h4:first-child {
          margin-top: 0.12em !important;
        }
      `}</style>

      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkEditorialTypography]}
        components={{
          p: ({ children }) => (
            <p
              style={{
                marginTop: 0,
                marginBottom: `${paragraphGapEm}em`,
                textAlign: isCover ? 'center' : 'justify',
                lineBreak: 'strict',
                wordBreak: 'normal',
                overflowWrap: 'break-word',
              }}
            >
              {children}
            </p>
          ),

          h1: ({ children }) => {
            const h1Size = baseFontPx * h1Ratio;
            const boldHeadingStyle: React.CSSProperties = {
              fontWeight: 700,
              fontSynthesis: 'weight',
              WebkitTextStroke: needsSyntheticBoldHint ? '0.22px currentColor' : undefined,
            };

            if (theme.id === 'indigo' && enableMotifs && !isCover) {
              return (
                <div
                  className="flex items-center justify-between gap-4"
                  style={{
                    marginTop: '0.08em',
                    marginBottom: `${headingBottomEm * 1.3}em`,
                    paddingBottom: '0.52em',
                    borderBottom: `2px solid ${theme.headingColor}`,
                  }}
                >
                  <h1
                    className={`min-w-0 flex-1 ${usePrintDisplay ? 'font-print-display' : ''}`}
                    style={{
                      ...boldHeadingStyle,
                      margin: 0,
                      fontSize: `${h1Size}px`,
                      lineHeight: 1.28,
                      color: theme.headingColor,
                      textWrap: 'balance',
                    }}
                  >
                    {children}
                  </h1>
                  <IndigoBookStamp
                    primary={theme.headingColor}
                    secondary="#D6B254"
                  />
                </div>
              );
            }

            if (theme.id === 'print') {
              return (
                <div
                  style={{
                    marginTop: '0.08em',
                    marginBottom: `${headingBottomEm * 1.32}em`,
                    paddingBottom: '0.5em',
                    borderBottom: `1px solid rgba(61, 49, 35, 0.22)`,
                  }}
                >
                  <h1
                    className={usePrintDisplay ? 'font-print-display' : ''}
                    style={{
                      ...boldHeadingStyle,
                      margin: 0,
                      fontSize: `${h1Size}px`,
                      letterSpacing: '0.03em',
                      lineHeight: 1.28,
                      color: theme.headingColor,
                      textWrap: 'balance',
                    }}
                  >
                    {children}
                  </h1>
                </div>
              );
            }

            return (
              <h1
                className={usePrintDisplay ? 'font-print-display' : ''}
                style={{
                  ...boldHeadingStyle,
                  marginTop: '0.1em',
                  marginBottom: `${headingBottomEm * 1.28}em`,
                  paddingBottom: theme.id === 'orca' ? '0.18em' : '0.42em',
                  borderBottom:
                    theme.id === 'orca'
                      ? 'none'
                      : `1.5px solid ${theme.isDark ? 'rgba(154,196,238,0.24)' : theme.borderColor}`,
                  fontSize: `${h1Size}px`,
                  lineHeight: 1.3,
                  letterSpacing: usePrintDisplay ? '0.03em' : '-0.015em',
                  color: theme.headingColor,
                  textWrap: 'balance',
                }}
              >
                {children}
              </h1>
            );
          },

          h2: ({ children }) => {
            h2Counter += 1;
            const numStr = String(h2Counter).padStart(2, '0');
            const h2Size = baseFontPx * h2Ratio;
            const boldH2Style: React.CSSProperties = {
              fontWeight: 700,
              fontSynthesis: 'weight',
              WebkitTextStroke: needsSyntheticBoldHint ? '0.18px currentColor' : undefined,
            };

            if (theme.id === 'orca' && enableMotifs) {
              return (
                <div
                  data-orca-h2=""
                  style={{
                    position: 'relative',
                    marginTop: `${headingTopEm}em`,
                    marginBottom: `${headingBottomEm}em`,
                    paddingLeft: '0.45em',
                    textAlign: 'left',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'block',
                      fontFamily: 'var(--font-ui)',
                      fontSize: `${h2Size * 1.48}px`,
                      fontWeight: 800,
                      lineHeight: 1,
                      color: theme.headingColor,
                      opacity: 0.09,
                      margin: '0 0 -0.44em -0.32em',
                      userSelect: 'none',
                    }}
                  >
                    {numStr}
                  </span>
                  <h2
                    className={usePrintDisplay ? 'font-print-display' : ''}
                    style={{
                      ...boldH2Style,
                      position: 'relative',
                      zIndex: 2,
                      margin: 0,
                      fontSize: `${h2Size}px`,
                      lineHeight: 1.4,
                      color: theme.headingColor,
                      textWrap: 'balance',
                    }}
                  >
                    {children}
                  </h2>
                  <img
                    src={ORCA_STARS_DATA_URI}
                    alt=""
                    aria-hidden="true"
                    style={{
                      display: 'block',
                      width: `${h2Size * 8}px`,
                      maxWidth: '78%',
                      height: 'auto',
                      marginTop: `-${h2Size * 1.42}px`,
                      pointerEvents: 'none',
                    }}
                  />
                </div>
              );
            }

            if (theme.id === 'indigo' && enableMotifs) {
              return (
                <h2
                  data-orca-h2=""
                  className={usePrintDisplay ? 'font-print-display' : ''}
                  style={{
                    ...boldH2Style,
                    display: 'inline-block',
                    marginTop: `${headingTopEm}em`,
                    marginBottom: `${headingBottomEm}em`,
                    fontSize: `${h2Size}px`,
                    lineHeight: 1.36,
                    color: theme.headingColor,
                    background: `linear-gradient(to top, rgba(38, 67, 158, 0.14) 36%, transparent 36%)`,
                    padding: '0 0.2em 0.05em 0',
                    textWrap: 'balance',
                  }}
                >
                  {children}
                </h2>
              );
            }

            return (
              <h2
                data-orca-h2=""
                className={usePrintDisplay ? 'font-print-display' : ''}
                style={{
                  ...boldH2Style,
                  marginTop: `${headingTopEm}em`,
                  marginBottom: `${headingBottomEm}em`,
                  fontSize: `${h2Size}px`,
                  letterSpacing: theme.id === 'botanical' || usePrintDisplay ? '0.03em' : '-0.01em',
                  lineHeight: 1.38,
                  color: theme.id === 'night-cold' ? theme.accentColor : theme.headingColor,
                  textWrap: 'balance',
                }}
              >
                {children}
              </h2>
            );
          },

          h3: ({ children }) => (
            <h3
              className={usePrintDisplay ? 'font-print-display' : ''}
              style={{
                marginTop: `${headingTopEm * 0.78}em`,
                marginBottom: `${headingBottomEm * 0.78}em`,
                fontSize: `${baseFontPx * h3Ratio}px`,
                fontWeight: 600,
                fontSynthesis: 'weight',
                lineHeight: 1.44,
                color: theme.headingColor,
                textWrap: 'balance',
              }}
            >
              {children}
            </h3>
          ),

          h4: ({ children }) => (
            <h4
              style={{
                marginTop: `${headingTopEm * 0.65}em`,
                marginBottom: `${headingBottomEm * 0.65}em`,
                fontSize: `${baseFontPx}px`,
                fontWeight: 600,
                lineHeight: 1.48,
                color: theme.headingColor,
              }}
            >
              {children}
            </h4>
          ),

          strong: ({ children }) => {
            if (theme.id === 'print') {
              return (
                <strong
                  style={{
                    fontWeight: 600,
                    fontSynthesis: 'weight',
                    color: theme.headingColor,
                    borderBottom: `1.5px solid ${theme.headingColor}`,
                    paddingBottom: '0.08em',
                  }}
                >
                  {children}
                </strong>
              );
            }
            return (
              <strong
                style={{
                  fontWeight: 700,
                  fontSynthesis: 'weight',
                  color: theme.headingColor,
                }}
              >
                {children}
              </strong>
            );
          },

          del: ({ children }) => (
            <del style={{ color: theme.mutedColor, textDecorationThickness: '1px' }}>{children}</del>
          ),

          em: ({ children }) => (
            <em
              className={usePrintDisplay ? 'font-print-display' : ''}
              style={{
                fontStyle: 'italic',
                color: theme.mutedColor,
              }}
            >
              {children}
            </em>
          ),

          mark: ({ children }) => (
            <mark
              style={{
                backgroundColor: 'transparent',
                backgroundImage: `linear-gradient(to top, ${theme.highlightBg} 46%, transparent 46%)`,
                color: 'inherit',
                padding: '0 0.14em',
                borderRadius: '2px',
              }}
            >
              {children}
            </mark>
          ),

          a: ({ children, href }) => (
            <a
              href={href}
              style={{
                color: theme.isDark ? theme.accentColor : theme.headingColor,
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
              }}
            >
              {children}
            </a>
          ),

          hr: () => (
            <ThemeDivider
              theme={theme}
              enableMotifs={enableMotifs}
              dividerGapEm={dividerGapEm}
            />
          ),

          ul: ({ children }) => (
            <ul
              className="orca-ul list-none p-0"
              style={{
                marginTop: '0.1em',
                marginBottom: `${paragraphGapEm}em`,
                textAlign: 'left',
              }}
            >
              {children}
            </ul>
          ),

          ol: ({ children, start }) => {
            const startNum = typeof start === 'number' ? start : 1;
            const items = React.Children.toArray(children).filter((child) =>
              React.isValidElement(child)
            );

            return (
              <ol
                start={startNum}
                className="orca-ol list-none p-0"
                style={{
                  marginTop: '0.1em',
                  marginBottom: `${paragraphGapEm}em`,
                  textAlign: 'left',
                }}
              >
                {items.map((item, idx) => {
                  const itemEl = item as React.ReactElement<{ children?: React.ReactNode }>;
                  const num = startNum + idx;
                  const useStampBadge = theme.id === 'print' || theme.id === 'indigo';

                  return (
                    <li
                      key={idx}
                      data-orca-li=""
                      className="flex items-start gap-[0.55em]"
                      style={{
                        marginBottom: idx === items.length - 1 ? 0 : `${listItemGapEm}em`,
                        lineBreak: 'strict',
                      }}
                    >
                      {useStampBadge ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center justify-center rounded-full font-bold shrink-0 tabular-nums"
                          style={{
                            width: '1.36em',
                            height: '1.36em',
                            fontSize: '0.73em',
                            marginTop: `${Math.max(0.16, (lineHeight - 1.05) * 0.4)}em`,
                            backgroundColor: theme.headingColor,
                            color: theme.paperBg,
                            fontFamily: 'var(--font-ui)',
                          }}
                        >
                          {num}
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="shrink-0 font-semibold tabular-nums"
                          style={{
                            minWidth: '1.32em',
                            color: theme.secondaryAccent,
                            fontFamily: 'var(--font-ui)',
                          }}
                        >
                          {num}.
                        </span>
                      )}
                      <div className="min-w-0 flex-1 [&>p]:mb-1 [&>p:last-child]:mb-0">
                        {itemEl.props.children}
                      </div>
                    </li>
                  );
                })}
              </ol>
            );
          },

          li: ({ children }) => {
            const bulletColor = theme.id === 'orca' ? '#E2AD3E' : theme.secondaryAccent;

            return (
              <li
                data-orca-li=""
                className="flex items-start gap-[0.55em] last:!mb-0"
                style={{
                  marginBottom: `${listItemGapEm}em`,
                  lineBreak: 'strict',
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center shrink-0"
                  style={{
                    height: `${lineHeight}em`,
                  }}
                >
                  <CustomBulletMarker bulletStyle={theme.bulletStyle} color={bulletColor} />
                </span>
                <div className="min-w-0 flex-1 [&>p]:mb-1 [&>p:last-child]:mb-0">{children}</div>
              </li>
            );
          },

          blockquote: ({ node, children }) => {
            const steppedItems = parseSteppedTrailFromHast(node);
            if (steppedItems && steppedItems.length > 0) {
              return (
                <SteppedTrailBlock
                  items={steppedItems}
                  theme={theme}
                  blockGapEm={blockGapEm}
                  trailConnectorEm={trailConnectorEm}
                  usePrintDisplayFont={usePrintDisplay}
                />
              );
            }

            if (theme.id === 'orca') {
              return (
                <blockquote
                  style={{
                    backgroundColor: theme.quoteBg,
                    boxShadow:
                      '4px 4px 14px 1px rgba(53, 50, 40, 0.08), 0 0 0 1px rgba(53, 50, 40, 0.045)',
                    borderRadius: '10px',
                    padding: '0.82em 1.12em',
                    margin: `0.2em 0.25em ${blockGapEm}em 0`,
                    fontSize: '0.94em',
                    color: 'rgba(53, 50, 40, 0.88)',
                    textAlign: 'left',
                  }}
                  className="[&>p:last-child]:!mb-0"
                >
                  {children}
                </blockquote>
              );
            }

            if (theme.id === 'print') {
              return (
                <blockquote
                  className={`${usePrintDisplay ? 'font-print-display' : ''} [&>p:last-child]:!mb-0`}
                  style={{
                    backgroundColor: theme.quoteBg,
                    borderTop: '1px solid rgba(61, 49, 35, 0.22)',
                    borderBottom: '1px solid rgba(61, 49, 35, 0.22)',
                    padding: '0.8em 1.05em',
                    margin: `0.2em 0 ${blockGapEm}em`,
                    fontSize: '0.95em',
                    color: theme.headingColor,
                    textAlign: 'left',
                  }}
                >
                  {children}
                </blockquote>
              );
            }

            if (theme.id === 'botanical') {
              return (
                <blockquote
                  className="[&>p:last-child]:!mb-0"
                  style={{
                    backgroundColor: theme.quoteBg,
                    borderLeft: `2.5px solid ${theme.secondaryAccent}`,
                    borderRadius: '0 8px 8px 0',
                    padding: '0.8em 1.12em',
                    margin: `0.2em 0 ${blockGapEm}em`,
                    fontSize: '0.95em',
                    color: theme.accentColor,
                    textAlign: 'left',
                  }}
                >
                  {children}
                </blockquote>
              );
            }

            if (theme.id === 'indigo') {
              return (
                <blockquote
                  className="[&>p:last-child]:!mb-0"
                  style={{
                    backgroundColor: theme.quoteBg,
                    border: `1.5px solid ${theme.headingColor}`,
                    boxShadow: enableMotifs ? `4px 4px 0px rgba(33, 54, 122, 0.15)` : 'none',
                    borderRadius: '6px',
                    padding: '0.82em 1.1em',
                    margin: `0.2em 4px ${blockGapEm}em 0`,
                    fontSize: '0.94em',
                    color: theme.inkColor,
                    textAlign: 'left',
                  }}
                >
                  {children}
                </blockquote>
              );
            }

            if (theme.id === 'minimal') {
              return (
                <blockquote
                  className="[&>p:last-child]:!mb-0"
                  style={{
                    backgroundColor: 'transparent',
                    borderLeft: `2px solid ${theme.headingColor}`,
                    padding: '0.25em 0 0.25em 1.15em',
                    margin: `0.35em 0 ${blockGapEm * 1.12}em`,
                    fontSize: '0.95em',
                    color: '#383838',
                    textAlign: 'left',
                  }}
                >
                  {children}
                </blockquote>
              );
            }

            return (
              <blockquote
                className="[&>p:last-child]:!mb-0"
                style={{
                  backgroundColor: theme.quoteBg,
                  borderLeft: `3px solid ${theme.secondaryAccent}`,
                  borderRadius: '0 8px 8px 0',
                  padding: '0.78em 1.1em',
                  margin: `0.2em 0 ${blockGapEm}em`,
                  fontSize: '0.95em',
                  color: theme.inkColor,
                  textAlign: 'left',
                }}
              >
                {children}
              </blockquote>
            );
          },

          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className && className.includes('language-'));
            if (isBlock) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                style={{
                  fontFamily: 'var(--font-mono-editor)',
                  fontSize: '0.86em',
                  backgroundColor: theme.codeBg,
                  color: theme.codeText,
                  border: `1px solid ${theme.codeBorder}`,
                  padding: '0.1em 0.34em',
                  borderRadius: '4px',
                }}
                {...props}
              >
                {children}
              </code>
            );
          },

          pre: ({ children }) => (
            <pre
              style={{
                fontFamily: 'var(--font-mono-editor)',
                fontSize: '0.82em',
                lineHeight: 1.6,
                backgroundColor: theme.codeBg,
                color: theme.codeText,
                border: `1px solid ${theme.codeBorder}`,
                borderRadius: theme.id === 'print' ? '4px' : '8px',
                padding: '0.85em 1.08em',
                margin: `0.15em 0 ${blockGapEm}em`,
                overflowX: 'auto',
                textAlign: 'left',
              }}
            >
              {children}
            </pre>
          ),

          table: ({ children }) => (
            <div style={{ margin: `0.15em 0 ${blockGapEm}em`, overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: '0.88em',
                  lineHeight: 1.56,
                  textAlign: 'left',
                  borderTop:
                    theme.id === 'print'
                      ? `2px solid ${theme.headingColor}`
                      : `1px solid ${theme.borderColor}`,
                  borderBottom:
                    theme.id === 'print'
                      ? `2px solid ${theme.headingColor}`
                      : `1px solid ${theme.borderColor}`,
                }}
              >
                {children}
              </table>
            </div>
          ),

          th: ({ children }) => (
            <th
              style={{
                padding: '0.54em 0.76em',
                fontWeight: 600,
                color: theme.headingColor,
                borderBottom: `1.5px solid ${theme.isDark ? 'rgba(154,196,238,0.24)' : theme.borderColor}`,
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)',
              }}
            >
              {children}
            </th>
          ),

          td: ({ children }) => (
            <td
              style={{
                padding: '0.52em 0.76em',
                borderBottom: `1px solid ${theme.isDark ? 'rgba(255,255,255,0.08)' : theme.borderColor}`,
              }}
            >
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

function getEffectiveDensitySpec(base: DensitySpec, theme: ThemeConfig): DensitySpec {
  // '素' (minimal) leans into architectural gallery negative space & breathing room
  if (theme.id !== 'minimal') return base;
  return {
    ...base,
    paragraphGapEm: Number((base.paragraphGapEm * 1.12).toFixed(2)),
    blockGapEm: Number((base.blockGapEm * 1.15).toFixed(2)),
    dividerGapEm: Number((base.dividerGapEm * 1.18).toFixed(2)),
    headingTopEm: Number((base.headingTopEm * 1.14).toFixed(2)),
    headingBottomEm: Number((base.headingBottomEm * 1.1).toFixed(2)),
    longPaddingClass:
      base.lineHeight <= 1.7
        ? 'px-8 py-9 sm:px-11 sm:py-10'
        : base.lineHeight <= 1.9
          ? 'px-9 py-11 sm:px-12 sm:py-13'
          : 'px-9 py-12 sm:px-14 sm:py-16',
    longExportPaddingPx:
      base.lineHeight <= 1.7 ? '42px 46px' : base.lineHeight <= 1.9 ? '54px 54px' : '66px 60px',
    xhPaddingX: base.xhPaddingX + 14,
    xhPaddingTop: base.xhPaddingTop + 14,
  };
}

function getPaperSurfaceStyle(theme: ThemeConfig): React.CSSProperties {
  if (theme.hasPaperGrain) {
    return {
      backgroundColor: theme.paperBg,
      backgroundImage: `url("${VINTAGE_PAPER_GRAIN_DATA_URI}")`,
      backgroundRepeat: 'repeat',
      backgroundSize: '72px 72px',
    };
  }
  if (theme.id === 'indigo') {
    // Faintest unbleached cotton paper warmth (#FAF9F5) with subtle cool-ivory edge clarity
    return {
      backgroundColor: theme.paperBg,
      backgroundImage:
        'radial-gradient(ellipse at 50% 35%, rgba(255, 255, 255, 0.55) 0%, rgba(246, 244, 237, 0.25) 100%)',
    };
  }
  if (theme.id === 'botanical') {
    return {
      backgroundColor: theme.paperBg,
      backgroundImage: 'linear-gradient(180deg, #EAF0E2 0%, #F5F6F0 36%, #F7F7F2 100%)',
    };
  }
  return {
    backgroundColor: theme.paperBg,
  };
}

function parseExportPaddingPx(spec: string): { padY: number; padX: number } {
  const parts = spec
    .trim()
    .split(/\s+/)
    .map((v) => parseFloat(v));
  const padY = Number.isFinite(parts[0]) ? parts[0] : 46;
  const padX = Number.isFinite(parts[1]) ? parts[1] : padY;
  return { padY, padX };
}

function splitProseParagraphByBudget(
  text: string,
  remainingCssH: number,
  fullBlockCssH: number
): [string, string] | null {
  const trimmed = text.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('>') ||
    trimmed.startsWith('```') ||
    trimmed.startsWith('~~~') ||
    trimmed.includes('|') ||
    isPlainListBlock(trimmed)
  ) {
    return null;
  }

  const segments = trimmed.match(/[^。！？；\n]+[。！？；\n]*\s*/g);
  if (!segments || segments.length < 2) return null;

  const totalLen = trimmed.length;
  const targetRatio = Math.max(0.15, Math.min(0.88, (remainingCssH / Math.max(fullBlockCssH, 1)) * 0.92));
  const targetChars = Math.floor(totalLen * targetRatio);

  let acc = '';
  let splitIdx = -1;
  for (let i = 0; i < segments.length - 1; i++) {
    const nextAcc = acc + segments[i];
    if (nextAcc.length > targetChars && acc.trim().length >= 36) {
      break;
    }
    acc = nextAcc;
    splitIdx = i;
    if (acc.length >= targetChars && acc.trim().length >= 36) {
      break;
    }
  }

  if (splitIdx < 0) return null;
  const head = segments.slice(0, splitIdx + 1).join('').trim();
  const tail = segments.slice(splitIdx + 1).join('').trim();
  if (head.length < 32 || tail.length < 32) return null;
  return [head, tail];
}

const PreviewCard = forwardRef<HTMLDivElement, PreviewCardProps>(
  (
    {
      markdown,
      theme,
      typography,
      previewMode,
      exportMode = false,
      longSplitRangePx,
      onRenderComplete,
    },
    ref
  ) => {
    if (longSplitRangePx) {
      return (
        <LongSplitExportView
          markdown={markdown}
          theme={theme}
          typography={typography}
          splitRangePx={longSplitRangePx}
          onRenderComplete={onRenderComplete}
          ref={ref}
        />
      );
    }
    if (previewMode === 'long') {
      return (
        <LongModeView
          markdown={markdown}
          theme={theme}
          typography={typography}
          exportMode={exportMode}
          ref={ref}
        />
      );
    }
    return (
      <XHModeView
        markdown={markdown}
        theme={theme}
        typography={typography}
        exportMode={exportMode}
        ref={ref}
        onRenderComplete={onRenderComplete}
      />
    );
  }
);

/**
 * LONG MODE VIEW — Proportional card width & padding calibrated across all 12 fontSize × density combos
 */
const LongModeView = forwardRef<HTMLDivElement, InternalViewProps>(
  ({ markdown, theme, typography, exportMode = false }, ref) => {
    const cleanedMarkdown = useMemo(() => {
      let content = cleanCitations(markdown);
      content = insertSpaceInMarkdown(content);
      content = content.replace(/>>--->>/g, '').replace(/<<---<</g, '');
      return content;
    }, [markdown]);

    const enableMotifs = typography.enableMotifs !== false;
    const frameStyle = typography.frameStyle || 'single';
    const userFooter = (typography.customFooter || '').trim();
    const densitySpec = getEffectiveDensitySpec(
      DENSITY_SPECS[typography.lineHeight] || DENSITY_SPECS.airy,
      theme
    );
    const sizeSpec = FONT_SIZE_SPECS[typography.fontSize] || FONT_SIZE_SPECS.base;
    const bodyFontClass = resolveBodyFontClass(theme, typography);

    // Calibrate measure (chars per line) so small font + compact never looks stretched wide
    const previewMaxWidthClass =
      typography.fontSize === 'sm'
        ? 'max-w-[390px] sm:max-w-[468px]'
        : typography.fontSize === 'base'
          ? 'max-w-[400px] sm:max-w-[504px]'
          : 'max-w-[400px] sm:max-w-[524px]';

    const { botanicalHeroTitle, bodyMarkdown } = useMemo(() => {
      const trimmed = cleanedMarkdown.trim();
      if (theme.id === 'botanical' && enableMotifs && /^#\s+[^\n]+/.test(trimmed)) {
        const match = trimmed.match(/^#\s+([^\n]+)\n*([\s\S]*)$/);
        if (match) {
          return { botanicalHeroTitle: match[1].trim(), bodyMarkdown: match[2] };
        }
      }
      return { botanicalHeroTitle: null, bodyMarkdown: cleanedMarkdown };
    }, [cleanedMarkdown, theme.id, enableMotifs]);

    const radiusClass = exportMode
      ? 'rounded-none'
      : frameStyle !== 'none' || theme.id === 'print'
        ? 'rounded-[4px]'
        : 'rounded-xl';

    const sheetStyle: React.CSSProperties = {
      ...getPaperSurfaceStyle(theme),
      color: theme.inkColor,
      border: `1px solid ${theme.borderColor}`,
    };

    return (
      <div ref={ref} className="orca-long-preview flex flex-col items-center">
        <style>{`
          @media print {
            .orca-editorial-body h1,
            .orca-editorial-body h2,
            .orca-editorial-body h3 {
              break-after: avoid;
              page-break-after: avoid;
            }
            .orca-editorial-body p,
            .orca-editorial-body li,
            .orca-editorial-body blockquote {
              orphans: 2;
              widows: 2;
            }
            .orca-editorial-body pre,
            .orca-editorial-body blockquote,
            .orca-editorial-body table {
              break-inside: avoid;
            }
          }
        `}</style>

        <div
          data-export-card="long"
          className={`relative flex flex-col flex-shrink-0 w-full overflow-hidden ${bodyFontClass} ${radiusClass} ${
            exportMode ? '' : `${previewMaxWidthClass} ${theme.shadowClass}`
          }`}
          style={sheetStyle}
        >
          <SheetMarginFrame
            frameStyle={frameStyle}
            theme={theme}
            insetPx={densitySpec.longFrameInsetPx}
            xhScale={false}
          />

          {botanicalHeroTitle && (
            <BotanicalHeroBanner
              title={botanicalHeroTitle}
              enableMotifs={enableMotifs}
              compact={typography.lineHeight === 'compact'}
            />
          )}

          <div
            className={`relative flex-1 flex flex-col min-h-0 ${exportMode ? '' : densitySpec.longPaddingClass}`}
            style={exportMode ? { padding: densitySpec.longExportPaddingPx } : undefined}
          >
            <ThemeSheetBackdrop theme={theme} enableMotifs={enableMotifs} />

            <div className="relative z-10 flex-1 [&_.orca-editorial-body>*:last-child]:!mb-0">
              {cleanedMarkdown.trim() ? (
                bodyMarkdown.trim() ? (
                  <EditorialMarkdownBody
                    content={bodyMarkdown}
                    theme={theme}
                    typography={typography}
                    baseFontPx={sizeSpec.longFontPx}
                    h1Ratio={sizeSpec.h1Ratio}
                    h2Ratio={sizeSpec.h2Ratio}
                    h3Ratio={sizeSpec.h3Ratio}
                    lineHeight={densitySpec.lineHeight}
                    densitySpec={densitySpec}
                  />
                ) : null
              ) : (
                <div className="py-16 text-center opacity-70 text-sm">
                  在左侧输入或粘贴 Markdown，此处实时呈现排版效果
                </div>
              )}
            </div>

            {userFooter.length > 0 && (
              <div
                className="relative z-10 mt-6 pt-3 flex items-center justify-end text-xs tracking-wide"
                style={{
                  borderTop: `1px solid rgba(${theme.frameRgb}, 0.14)`,
                  color: theme.mutedColor,
                }}
              >
                <span>{userFooter}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
);

interface LongSliceData {
  blocks: string[];
  h2StartIndex: number;
  includeHero: boolean;
}

interface LongSplitExportViewProps {
  markdown: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
  splitRangePx: LongSplitRangePx;
  onRenderComplete?: () => void;
}

/**
 * LONG SPLIT EXPORT VIEW:
 * Block-aware smart slicing into self-contained 1080px-wide editorial long cards
 * (default target 3000px ~ 4000px, strict <= maxPx ceiling, zero mid-line text cuts).
 */
const LongSplitExportView = forwardRef<HTMLDivElement, LongSplitExportViewProps>(
  ({ markdown, theme, typography, splitRangePx, onRenderComplete }, ref) => {
    const [slices, setSlices] = useState<LongSliceData[]>([]);
    const [fontsTick, setFontsTick] = useState(0);
    const measureContainerRef = useRef<HTMLDivElement>(null);
    const heroMeasureRef = useRef<HTMLDivElement>(null);
    const renderNotifiedRef = useRef(false);

    const enableMotifs = typography.enableMotifs !== false;
    const frameStyle = typography.frameStyle || 'single';
    const showPageNumbers = typography.showPageNumbers !== false;
    const userFooter = (typography.customFooter || '').trim();

    const densitySpec = getEffectiveDensitySpec(
      DENSITY_SPECS[typography.lineHeight] || DENSITY_SPECS.airy,
      theme
    );
    const sizeSpec = FONT_SIZE_SPECS[typography.fontSize] || FONT_SIZE_SPECS.base;
    const bodyFontClass = resolveBodyFontClass(theme, typography);

    const cardCssWidth = getLongCardCssWidth(typography.fontSize);
    const scale = LONG_TARGET_WIDTH / cardCssWidth;
    const { padY, padX } = parseExportPaddingPx(densitySpec.longExportPaddingPx);
    const contentWidthCss = Math.max(200, cardCssWidth - 2 - padX * 2);

    const cleanedMarkdown = useMemo(() => {
      let content = cleanCitations(markdown);
      content = insertSpaceInMarkdown(content);
      content = content.replace(/>>--->>/g, '').replace(/<<---<</g, '');
      return content;
    }, [markdown]);

    const { botanicalHeroTitle, flatBlocks } = useMemo(() => {
      const trimmed = cleanedMarkdown.trim();
      if (theme.id === 'botanical' && enableMotifs && /^#\s+[^\n]+/.test(trimmed)) {
        const match = trimmed.match(/^#\s+([^\n]+)\n*([\s\S]*)$/);
        if (match) {
          return {
            botanicalHeroTitle: match[1].trim(),
            flatBlocks: splitMarkdownBlocks(match[2]),
          };
        }
      }
      return {
        botanicalHeroTitle: null,
        flatBlocks: splitMarkdownBlocks(cleanedMarkdown),
      };
    }, [cleanedMarkdown, theme.id, enableMotifs]);

    useEffect(() => {
      renderNotifiedRef.current = false;
    }, [
      markdown,
      theme.id,
      typography.fontSize,
      typography.lineHeight,
      typography.fontStyle,
      typography.frameStyle,
      typography.enableMotifs,
      typography.showPageNumbers,
      typography.customFooter,
      splitRangePx.minPx,
      splitRangePx.maxPx,
    ]);

    useEffect(() => {
      let active = true;
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          if (active) setFontsTick((t) => t + 1);
        });
      }
      return () => {
        active = false;
      };
    }, [theme.id, typography.fontStyle, markdown]);

    useEffect(() => {
      if (slices.length > 0 && onRenderComplete && !renderNotifiedRef.current) {
        const timer = setTimeout(() => {
          if (!renderNotifiedRef.current) {
            renderNotifiedRef.current = true;
            onRenderComplete();
          }
        }, 130);
        return () => clearTimeout(timer);
      }
    }, [slices, onRenderComplete]);

    useEffect(() => {
      const computeSlices = () => {
        const stage = measureContainerRef.current;
        if (!stage) return;

        const heroCssH =
          botanicalHeroTitle && heroMeasureRef.current ? heroMeasureRef.current.offsetHeight : 0;

        if (flatBlocks.length === 0) {
          setSlices([
            {
              blocks: [],
              h2StartIndex: 0,
              includeHero: Boolean(botanicalHeroTitle),
            },
          ]);
          return;
        }

        const blockNodes = Array.from(stage.querySelectorAll<HTMLElement>('[data-measure-block]'));
        if (blockNodes.length !== flatBlocks.length) return;

        interface QueueItem {
          block: string;
          height: number;
          itemBottoms: number[];
        }

        const queue: QueueItem[] = blockNodes.map((el, idx) => {
          const rectH = el.offsetHeight;
          const liEls = Array.from(
            el.querySelectorAll<HTMLElement>(
              ':scope .orca-editorial-body > ul > li, :scope .orca-editorial-body > ol > li'
            )
          );
          const itemBottoms = liEls.map((li) => li.offsetTop + li.offsetHeight);
          return {
            block: flatBlocks[idx],
            height: rectH,
            itemBottoms,
          };
        });

        const baseChromeCss = 2 + padY * 2;
        const singleFooterCss = userFooter.length > 0 ? 44 : 0;
        const singleMaxCss =
          Math.floor(splitRangePx.maxPx / scale) - baseChromeCss - singleFooterCss - heroCssH - 10;
        const totalMeasuredH = queue.reduce((sum, q) => sum + q.height, 0);

        if (totalMeasuredH <= singleMaxCss) {
          setSlices([
            {
              blocks: flatBlocks,
              h2StartIndex: 0,
              includeHero: Boolean(botanicalHeroTitle),
            },
          ]);
          return;
        }

        const multiFooterCss = userFooter.length > 0 || showPageNumbers ? 44 : 0;
        const getBudget = (sliceIdx: number) => {
          const extraHero = sliceIdx === 0 ? heroCssH : 0;
          const maxCss = Math.max(
            220,
            Math.floor(splitRangePx.maxPx / scale) -
              baseChromeCss -
              multiFooterCss -
              extraHero -
              12
          );
          const minCss = Math.max(
            160,
            Math.min(
              maxCss * 0.88,
              Math.floor((splitRangePx.minPx + 220) / scale) -
                baseChromeCss -
                multiFooterCss -
                extraHero
            )
          );
          return { minCss, maxCss };
        };

        const rawSlices: { items: QueueItem[]; totalH: number; includeHero: boolean }[] = [];
        let curItems: QueueItem[] = [];
        let curH = 0;
        let headIdx = 0;

        const flushSlice = () => {
          while (curItems.length > 1 && curItems[curItems.length - 1].block.trim() === '---') {
            const popped = curItems.pop()!;
            curH = Math.max(0, curH - popped.height);
          }
          if (curItems.length > 0 || (rawSlices.length === 0 && botanicalHeroTitle)) {
            rawSlices.push({
              items: curItems,
              totalH: curH,
              includeHero: rawSlices.length === 0 && Boolean(botanicalHeroTitle),
            });
            curItems = [];
            curH = 0;
          }
        };

        while (headIdx < queue.length) {
          const currentSliceIdx = rawSlices.length;
          const { minCss, maxCss } = getBudget(currentSliceIdx);
          const item = queue[headIdx];
          const trimmed = item.block.trim();

          if (curItems.length === 0 && trimmed === '---') {
            headIdx += 1;
            continue;
          }

          // Natural chapter/section break once we are inside the [minPx, maxPx] sweet spot
          if (
            curItems.length > 0 &&
            curH >= minCss &&
            (trimmed === '---' || /^#{1,2}\s+/.test(trimmed))
          ) {
            flushSlice();
            continue;
          }

          // Keep headings bound to their following paragraph / first 2 list items
          if (
            isHeadingBlock(item.block) &&
            headIdx + 1 < queue.length &&
            !isHeadingBlock(queue[headIdx + 1].block)
          ) {
            const nextItem = queue[headIdx + 1];
            const nextList = isPlainListBlock(nextItem.block);
            let minFollowH = nextItem.height;
            if (nextList && nextList.items.length >= 3 && nextItem.itemBottoms.length >= 2) {
              minFollowH = nextItem.itemBottoms[1] + 16;
            } else if (nextItem.height > maxCss * 0.45) {
              minFollowH = Math.min(nextItem.height, 96);
            }

            if (curItems.length > 0 && curH + item.height + minFollowH > maxCss) {
              flushSlice();
              continue;
            }
          }

          if (curH + item.height <= maxCss) {
            curItems.push(item);
            curH += item.height;
            headIdx += 1;
            continue;
          }

          // Try splitting plain unordered/ordered lists cleanly between items
          const listInfo = isPlainListBlock(item.block);
          if (
            listInfo &&
            listInfo.items.length >= 3 &&
            item.itemBottoms.length === listInfo.items.length
          ) {
            const remainingH = maxCss - curH;
            const minItemsHere = curItems.length === 0 ? 1 : 2;
            let splitK = -1;
            for (let k = listInfo.items.length - 1; k >= minItemsHere; k--) {
              if (item.itemBottoms[k - 1] <= remainingH) {
                splitK = k;
                break;
              }
            }

            if (
              splitK >= minItemsHere &&
              (curItems.length === 0 || curH + item.itemBottoms[splitK - 1] >= minCss * 0.65)
            ) {
              const baseStart = listInfo.isOrdered
                ? parseInt(listInfo.items[0].match(/^\s*(\d+)\./)?.[1] || '1', 10)
                : 1;
              const headList = reserializeListItems(
                listInfo.items.slice(0, splitK),
                listInfo.isOrdered,
                baseStart
              );
              const tailList = reserializeListItems(
                listInfo.items.slice(splitK),
                listInfo.isOrdered,
                baseStart + splitK
              );
              const splitY = item.itemBottoms[splitK - 1];

              curItems.push({
                block: headList,
                height: splitY,
                itemBottoms: item.itemBottoms.slice(0, splitK),
              });
              curH += splitY;
              flushSlice();

              queue[headIdx] = {
                block: tailList,
                height: Math.max(48, item.height - splitY),
                itemBottoms: item.itemBottoms.slice(splitK).map((y) => Math.max(24, y - splitY)),
              };
              continue;
            }
          }

          // Try splitting oversized prose paragraphs cleanly at sentence punctuation
          const remainingH = maxCss - curH;
          if (curItems.length === 0 || curH >= minCss * 0.6) {
            const paraSplit = splitProseParagraphByBudget(item.block, remainingH, item.height);
            if (paraSplit) {
              const [paraHead, paraTail] = paraSplit;
              const headRatio = paraHead.length / Math.max(item.block.length, 1);
              const headEstH = Math.min(remainingH, Math.max(48, Math.round(item.height * headRatio)));
              if (curItems.length === 0 || curH + headEstH >= minCss * 0.72) {
                curItems.push({ block: paraHead, height: headEstH, itemBottoms: [] });
                curH += headEstH;
                flushSlice();

                queue[headIdx] = {
                  block: paraTail,
                  height: Math.max(48, item.height - headEstH),
                  itemBottoms: [],
                };
                continue;
              }
            }
          }

          if (curItems.length > 0) {
            flushSlice();
            continue;
          }

          // Fallback for a single indivisible block (e.g. very tall table or code block)
          curItems.push(item);
          curH += item.height;
          flushSlice();
          headIdx += 1;
        }

        flushSlice();

        // Anti-orphan-tail rebalancing: prevent a tiny 2-line stub on the final slice
        if (rawSlices.length >= 2) {
          const lastIdx = rawSlices.length - 1;
          const last = rawSlices[lastIdx];
          const prev = rawSlices[lastIdx - 1];
          const lastBudget = getBudget(lastIdx);

          while (last.totalH < lastBudget.minCss * 0.42 && prev.items.length >= 3) {
            const m = prev.items.length - 1;
            const movePair = m >= 1 && isHeadingBlock(prev.items[m - 1].block);
            const moveCount = movePair ? 2 : 1;
            if (prev.items.length - moveCount < 1) break;

            const candidates = prev.items.slice(prev.items.length - moveCount);
            const moveH = candidates.reduce((s, c) => s + c.height, 0);

            if (
              last.totalH + moveH <= lastBudget.maxCss &&
              prev.totalH - moveH >= (last.totalH + moveH) * 0.65
            ) {
              prev.items.splice(prev.items.length - moveCount, moveCount);
              prev.totalH -= moveH;
              last.items.unshift(...candidates);
              last.totalH += moveH;
            } else {
              break;
            }
          }
        }

        let runningH2 = 0;
        const numberedSlices: LongSliceData[] = rawSlices.map((sl) => {
          const startIdx = runningH2;
          for (const it of sl.items) {
            if (isH2Block(it.block)) runningH2 += 1;
          }
          return {
            blocks: sl.items.map((it) => it.block),
            h2StartIndex: startIdx,
            includeHero: sl.includeHero,
          };
        });

        setSlices(numberedSlices);
      };

      const timer = setTimeout(computeSlices, 40);
      return () => clearTimeout(timer);
    }, [
      flatBlocks,
      botanicalHeroTitle,
      theme.id,
      enableMotifs,
      showPageNumbers,
      userFooter,
      densitySpec.lineHeight,
      densitySpec.longExportPaddingPx,
      sizeSpec.longFontPx,
      typography.fontStyle,
      cardCssWidth,
      contentWidthCss,
      padY,
      scale,
      splitRangePx.minPx,
      splitRangePx.maxPx,
      fontsTick,
    ]);

    const sheetStyle: React.CSSProperties = {
      ...getPaperSurfaceStyle(theme),
      color: theme.inkColor,
      border: `1px solid ${theme.borderColor}`,
      width: `${cardCssWidth}px`,
    };

    return (
      <div ref={ref} className="orca-long-split-stage flex flex-col items-start gap-4">
        {/* Hidden 1:1 Isomorphic Measurement Stage */}
        <div
          aria-hidden="true"
          className={`fixed invisible pointer-events-none ${bodyFontClass}`}
          style={{
            top: '-99999px',
            left: '-99999px',
          }}
        >
          {botanicalHeroTitle && (
            <div ref={heroMeasureRef} style={{ width: `${cardCssWidth - 2}px` }}>
              <BotanicalHeroBanner
                title={botanicalHeroTitle}
                enableMotifs={enableMotifs}
                compact={typography.lineHeight === 'compact'}
              />
            </div>
          )}

          <div ref={measureContainerRef} style={{ width: `${contentWidthCss}px` }}>
            {flatBlocks.map((block, i) => (
              <div key={i} data-measure-block="" className="flow-root">
                <EditorialMarkdownBody
                  content={block}
                  theme={theme}
                  typography={typography}
                  baseFontPx={sizeSpec.longFontPx}
                  h1Ratio={sizeSpec.h1Ratio}
                  h2Ratio={sizeSpec.h2Ratio}
                  h3Ratio={sizeSpec.h3Ratio}
                  lineHeight={densitySpec.lineHeight}
                  densitySpec={densitySpec}
                  h2StartIndex={i}
                />
              </div>
            ))}
          </div>
        </div>

        {/* Rendered Self-Contained Long Slices */}
        {slices.map((slice, idx) => {
          const sliceMarkdown = slice.blocks.join('\n\n');
          const showCounter = showPageNumbers && slices.length > 1;
          const renderFooter = userFooter.length > 0 || showCounter;

          return (
            <div
              key={idx}
              data-export-card="long-split"
              className={`relative flex flex-col flex-shrink-0 overflow-hidden rounded-none long-split-page orca-card-flow ${bodyFontClass}`}
              style={sheetStyle}
            >
              <SheetMarginFrame
                frameStyle={frameStyle}
                theme={theme}
                insetPx={densitySpec.longFrameInsetPx}
                xhScale={false}
              />

              {slice.includeHero && botanicalHeroTitle && (
                <BotanicalHeroBanner
                  title={botanicalHeroTitle}
                  enableMotifs={enableMotifs}
                  compact={typography.lineHeight === 'compact'}
                />
              )}

              <div
                className="relative flex-1 flex flex-col min-h-0"
                style={{ padding: densitySpec.longExportPaddingPx }}
              >
                <ThemeSheetBackdrop theme={theme} enableMotifs={enableMotifs} />

                <div className="relative z-10 flex-1 [&_.orca-editorial-body>*:last-child]:!mb-0">
                  {sliceMarkdown.trim() && (
                    <EditorialMarkdownBody
                      content={sliceMarkdown}
                      theme={theme}
                      typography={typography}
                      baseFontPx={sizeSpec.longFontPx}
                      h1Ratio={sizeSpec.h1Ratio}
                      h2Ratio={sizeSpec.h2Ratio}
                      h3Ratio={sizeSpec.h3Ratio}
                      lineHeight={densitySpec.lineHeight}
                      densitySpec={densitySpec}
                      h2StartIndex={slice.h2StartIndex}
                    />
                  )}
                </div>

                {renderFooter && (
                  <div
                    className="relative z-10 mt-6 pt-3 flex items-center justify-between gap-3 text-xs tracking-wide tabular-nums"
                    style={{
                      borderTop: `1px solid rgba(${theme.frameRgb}, 0.14)`,
                      color: theme.mutedColor,
                    }}
                  >
                    <span className="truncate">{userFooter}</span>
                    {showCounter && (
                      <span className="shrink-0" style={{ fontFamily: 'var(--font-ui)' }}>
                        {idx + 1} / {slices.length}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
);

LongSplitExportView.displayName = 'LongSplitExportView';

/**
 * XH MODE VIEW: 3:4 Paginated Cards (1080 x 1443)
 */
const XHModeView = forwardRef<HTMLDivElement, InternalViewProps>(
  ({ markdown, theme, typography, exportMode = false, onRenderComplete }, ref) => {
    const [paginatedPages, setPaginatedPages] = useState<PageData[]>([]);
    const [containerWidth, setContainerWidth] = useState(460);
    const [fontsTick, setFontsTick] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const measureContainerRef = useRef<HTMLDivElement>(null);
    const renderNotifiedRef = useRef(false);

    const enableMotifs = typography.enableMotifs !== false;
    const frameStyle = typography.frameStyle || 'single';
    const showPageNumbers = typography.showPageNumbers !== false;
    const userFooter = (typography.customFooter || '').trim();
    const hasBottomMeta = showPageNumbers || userFooter.length > 0;

    const densitySpec = getEffectiveDensitySpec(
      DENSITY_SPECS[typography.lineHeight] || DENSITY_SPECS.airy,
      theme
    );
    const sizeSpec = FONT_SIZE_SPECS[typography.fontSize] || FONT_SIZE_SPECS.base;
    const bodyFontClass = resolveBodyFontClass(theme, typography);

    const contentWidthPx = XH_TARGET_WIDTH - densitySpec.xhPaddingX * 2;
    const bottomPaddingPx = hasBottomMeta ? 128 : densitySpec.xhPaddingTop;
    const CONTENT_MAX_H = XH_TARGET_HEIGHT - densitySpec.xhPaddingTop - bottomPaddingPx;

    useEffect(() => {
      renderNotifiedRef.current = false;
    }, [
      markdown,
      theme.id,
      typography.fontSize,
      typography.lineHeight,
      typography.fontStyle,
      typography.frameStyle,
      typography.enableMotifs,
      typography.showPageNumbers,
      typography.customFooter,
      exportMode,
    ]);

    useEffect(() => {
      let active = true;
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          if (active) setFontsTick((t) => t + 1);
        });
      }
      return () => {
        active = false;
      };
    }, [theme.id, typography.fontStyle, markdown]);

    useEffect(() => {
      if (paginatedPages.length > 0 && onRenderComplete && !renderNotifiedRef.current) {
        const timer = setTimeout(() => {
          if (!renderNotifiedRef.current) {
            renderNotifiedRef.current = true;
            onRenderComplete();
          }
        }, 140);
        return () => clearTimeout(timer);
      }
    }, [paginatedPages, onRenderComplete]);

    useEffect(() => {
      if (exportMode || !containerRef.current) return;
      const obs = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const width = entry.contentRect.width;
          if (width > 0) setContainerWidth(width);
        }
      });
      obs.observe(containerRef.current);
      return () => obs.disconnect();
    }, [exportMode]);

    const previewScale = exportMode ? 1 : Math.min(containerWidth, 460) / XH_TARGET_WIDTH;
    const scaledHeight = XH_TARGET_HEIGHT * previewScale;

    const cleanedMarkdown = useMemo(() => {
      let content = cleanCitations(markdown);
      content = insertSpaceInMarkdown(content);
      return content;
    }, [markdown]);

    const { parsedSections, flatMeasureBlocks } = useMemo(() => {
      const parts = cleanedMarkdown.split('>>--->>');
      const sections: ParsedSection[] = [];

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (part.includes('<<---<<')) {
          const [beforeCompress, ...restAfter] = part.split('<<---<<');
          const afterCompress = restAfter.join('\n\n');
          if (beforeCompress.trim()) {
            sections.push({
              blocks: splitMarkdownBlocks(beforeCompress.trim()),
              forcePage: i > 0,
              forceCompress: true,
            });
          }
          if (afterCompress.trim()) {
            sections.push({
              blocks: splitMarkdownBlocks(afterCompress.trim()),
              forcePage: true,
              forceCompress: false,
            });
          }
        } else {
          const cleanText = part.trim();
          if (cleanText || i > 0) {
            sections.push({
              blocks: splitMarkdownBlocks(cleanText),
              forcePage: i > 0,
              forceCompress: false,
            });
          }
        }
      }

      const flat: string[] = [];
      for (const sec of sections) {
        for (const b of sec.blocks) {
          flat.push(b);
        }
      }

      return { parsedSections: sections, flatMeasureBlocks: flat };
    }, [cleanedMarkdown]);

    useEffect(() => {
      const runPagination = () => {
        const stage = measureContainerRef.current;
        if (!stage) return;

        if (flatMeasureBlocks.length === 0) {
          setPaginatedPages([
            {
              blocks: [' '],
              h2StartIndex: 0,
              scale: 1,
              lineHeight: densitySpec.lineHeight,
              isCover: false,
            },
          ]);
          return;
        }

        const blockNodes = Array.from(
          stage.querySelectorAll<HTMLElement>('[data-measure-block]')
        );
        if (blockNodes.length !== flatMeasureBlocks.length) return;

        const blockMetrics = blockNodes.map((el) => {
          const rectH = el.offsetHeight;
          const liEls = Array.from(
            el.querySelectorAll<HTMLElement>(
              ':scope .orca-editorial-body > ul > li, :scope .orca-editorial-body > ol > li'
            )
          );
          const itemBottoms = liEls.map((li) => li.offsetTop + li.offsetHeight);
          return {
            height: rectH,
            itemBottoms,
          };
        });

        const finalPages: Omit<PageData, 'h2StartIndex'>[] = [];
        let globalIdx = 0;

        const makeCompressedPage = (
          blocks: string[],
          totalH: number,
          isCover = false
        ): Omit<PageData, 'h2StartIndex'> => {
          if (totalH <= CONTENT_MAX_H) {
            return { blocks, scale: 1, lineHeight: densitySpec.lineHeight, isCover };
          }
          const scale = Math.max(0.74, (CONTENT_MAX_H * 0.97) / Math.max(totalH, 1));
          return {
            blocks,
            scale,
            lineHeight: Math.max(1.55, densitySpec.lineHeight - 0.14),
            isCover,
          };
        };

        const paginateRange = (startIdx: number, count: number) => {
          let curBlocks: string[] = [];
          let curH = 0;
          let i = startIdx;
          const endIdx = startIdx + count;

          const flushCurrent = () => {
            while (curBlocks.length > 1 && curBlocks[curBlocks.length - 1].trim() === '---') {
              curBlocks.pop();
            }
            if (curBlocks.length > 0) {
              finalPages.push({
                blocks: curBlocks,
                scale: 1,
                lineHeight: densitySpec.lineHeight,
                isCover: false,
              });
              curBlocks = [];
              curH = 0;
            }
          };

          while (i < endIdx) {
            const block = flatMeasureBlocks[i];
            const metric = blockMetrics[i];
            const h = metric.height;

            if (curBlocks.length === 0 && block.trim() === '---') {
              i += 1;
              continue;
            }

            if (isHeadingBlock(block) && i + 1 < endIdx && !isHeadingBlock(flatMeasureBlocks[i + 1])) {
              const nextBlock = flatMeasureBlocks[i + 1];
              const nextMetric = blockMetrics[i + 1];
              const nextList = isPlainListBlock(nextBlock);

              let minFollowH = nextMetric.height;
              if (nextList && nextList.items.length >= 4 && nextMetric.itemBottoms.length >= 2) {
                minFollowH = nextMetric.itemBottoms[1] + 16;
              }

              if (curBlocks.length > 0 && curH + h + minFollowH > CONTENT_MAX_H) {
                flushCurrent();
                continue;
              }
            }

            if (curH + h <= CONTENT_MAX_H) {
              curBlocks.push(block);
              curH += h;
              i += 1;
              continue;
            }

            const listInfo = isPlainListBlock(block);
            if (listInfo && listInfo.items.length >= 4 && metric.itemBottoms.length === listInfo.items.length) {
              const remainingH = CONTENT_MAX_H - curH;
              let splitK = -1;
              for (let k = listInfo.items.length - 2; k >= 2; k--) {
                if (metric.itemBottoms[k - 1] <= remainingH) {
                  splitK = k;
                  break;
                }
              }

              if (splitK >= 2) {
                const headItems = listInfo.items.slice(0, splitK);
                const tailItems = listInfo.items.slice(splitK);
                curBlocks.push(reserializeListItems(headItems, listInfo.isOrdered, 1));
                flushCurrent();

                curBlocks.push(reserializeListItems(tailItems, listInfo.isOrdered, splitK + 1));
                curH = Math.max(80, h - metric.itemBottoms[splitK - 1]);
                i += 1;
                continue;
              }
            }

            const trimmedBlock = block.trim();
            const isSplittablePara =
              !trimmedBlock.startsWith('#') &&
              !trimmedBlock.startsWith('>') &&
              !trimmedBlock.startsWith('```') &&
              !trimmedBlock.startsWith('~~~') &&
              !trimmedBlock.includes('|') &&
              !listInfo;

            if (isSplittablePara) {
              const hardLines = trimmedBlock.split('\n').filter((l) => l.trim().length > 0);
              if (hardLines.length >= 4 && curBlocks.length > 0) {
                const remainingH = CONTENT_MAX_H - curH;
                const avgLineH = h / hardLines.length;
                const fitCount = Math.floor(remainingH / Math.max(avgLineH, 1));
                const clampedK = Math.min(hardLines.length - 2, fitCount);
                if (clampedK >= 2) {
                  curBlocks.push(hardLines.slice(0, clampedK).join('\n'));
                  flushCurrent();
                  curBlocks.push(hardLines.slice(clampedK).join('\n'));
                  curH = avgLineH * (hardLines.length - clampedK);
                  i += 1;
                  continue;
                }
              }
            }

            if (curBlocks.length > 0) {
              flushCurrent();
              continue;
            }

            finalPages.push(makeCompressedPage([block], h, false));
            i += 1;
          }

          flushCurrent();
        };

        for (const section of parsedSections) {
          const count = section.blocks.length;

          if (section.forcePage && count === 0) {
            finalPages.push({
              blocks: [' '],
              scale: 1,
              lineHeight: densitySpec.lineHeight,
              isCover: false,
            });
            continue;
          }

          if (section.forceCompress) {
            let sumH = 0;
            for (let k = 0; k < count; k++) sumH += blockMetrics[globalIdx + k].height;
            finalPages.push(makeCompressedPage(section.blocks, sumH, false));
            globalIdx += count;
            continue;
          }

          if (
            finalPages.length === 0 &&
            count > 0 &&
            section.blocks[0].trim().startsWith('# ')
          ) {
            const coverBlocks: string[] = [section.blocks[0]];
            let coverH = blockMetrics[globalIdx].height;
            if (theme.id === 'botanical' && enableMotifs) {
              coverH += 190;
            }
            let restOffset = 1;

            for (let k = 1; k < count; k++) {
              const candidate = section.blocks[k].trim();
              if (candidate.startsWith('# ') || candidate.startsWith('## ') || candidate === '---') {
                restOffset = k;
                break;
              }
              const nextH = blockMetrics[globalIdx + k].height;
              if (coverH + nextH > CONTENT_MAX_H * 0.88) {
                restOffset = k;
                break;
              }
              coverBlocks.push(section.blocks[k]);
              coverH += nextH;
              restOffset = k + 1;
            }

            finalPages.push({
              blocks: coverBlocks,
              scale: 1,
              lineHeight: densitySpec.lineHeight,
              isCover: true,
            });

            const remCount = count - restOffset;
            if (remCount > 0) {
              paginateRange(globalIdx + restOffset, remCount);
            }
            globalIdx += count;
            continue;
          }

          paginateRange(globalIdx, count);
          globalIdx += count;
        }

        let runningH2 = 0;
        const numberedPages: PageData[] = (
          finalPages.length > 0
            ? finalPages
            : [{ blocks: [' '], scale: 1, lineHeight: densitySpec.lineHeight, isCover: false }]
        ).map((page) => {
          const startIdx = runningH2;
          for (const b of page.blocks) {
            if (isH2Block(b)) runningH2 += 1;
          }
          return {
            ...page,
            h2StartIndex: startIdx,
          };
        });

        setPaginatedPages(numberedPages);
      };

      const delay = exportMode ? 35 : 90;
      const timer = setTimeout(runPagination, delay);
      return () => clearTimeout(timer);
    }, [
      flatMeasureBlocks,
      parsedSections,
      theme.id,
      enableMotifs,
      densitySpec.lineHeight,
      densitySpec.xhPaddingTop,
      densitySpec.xhPaddingX,
      sizeSpec.xhBasePx,
      typography.fontStyle,
      CONTENT_MAX_H,
      exportMode,
      fontsTick,
    ]);

    return (
      <div ref={ref} className={`w-full flex flex-col items-center xh-engine ${exportMode ? '' : 'pb-16'}`}>
        {!exportMode && <div ref={containerRef} className="w-full max-w-[460px] h-0 invisible" />}

        {!exportMode && paginatedPages.length > 0 && (
          <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#e5dfd5] text-xs font-medium text-[#57534e] tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-[#a63422]" />
            <span>共 {paginatedPages.length} 页 · 3:4 比例 (1080×1443)</span>
          </div>
        )}

        {/* Hidden 1:1 Isomorphic React Measurement Stage */}
        <div
          ref={measureContainerRef}
          aria-hidden="true"
          className={`fixed invisible pointer-events-none ${bodyFontClass}`}
          style={{
            width: `${contentWidthPx}px`,
            top: '-99999px',
            left: '-99999px',
          }}
        >
          {flatMeasureBlocks.map((block, i) => (
            <div key={i} data-measure-block="" className="flow-root">
              <EditorialMarkdownBody
                content={block}
                theme={theme}
                typography={typography}
                baseFontPx={sizeSpec.xhBasePx}
                h1Ratio={sizeSpec.h1Ratio}
                h2Ratio={sizeSpec.h2Ratio}
                h3Ratio={sizeSpec.h3Ratio}
                lineHeight={densitySpec.lineHeight}
                densitySpec={densitySpec}
                h2StartIndex={i}
              />
            </div>
          ))}
        </div>

        {/* Rendered 3:4 Cards */}
        {paginatedPages.map((page, idx) => {
          const rawPageBlocks = page.blocks;

          let botanicalHeroTitle: string | null = null;
          let renderBlocks = rawPageBlocks;
          if (
            theme.id === 'botanical' &&
            enableMotifs &&
            idx === 0 &&
            rawPageBlocks.length > 0 &&
            rawPageBlocks[0].trim().startsWith('# ')
          ) {
            botanicalHeroTitle = rawPageBlocks[0].trim().replace(/^#\s+/, '');
            renderBlocks = rawPageBlocks.slice(1);
          }

          const pageMarkdown = renderBlocks.join('\n\n').replace(/<<---<</g, '');
          const centerCoverContent = page.isCover && !botanicalHeroTitle && theme.id !== 'indigo';
          const showPageCounterHere = showPageNumbers && paginatedPages.length > 1;
          const renderFooterRow = userFooter.length > 0 || showPageCounterHere;

          const cardElement = (
            <div
              className={`relative flex flex-col w-full h-full xh-page orca-card-flow overflow-hidden ${bodyFontClass} ${
                exportMode ? '' : theme.shadowClass
              }`}
              style={{
                width: `${XH_TARGET_WIDTH}px`,
                height: `${XH_TARGET_HEIGHT}px`,
                ...getPaperSurfaceStyle(theme),
                color: theme.inkColor,
                border: exportMode ? 'none' : `1px solid ${theme.borderColor}`,
              }}
            >
              <SheetMarginFrame
                frameStyle={frameStyle}
                theme={theme}
                insetPx={densitySpec.xhFrameInsetPx}
                xhScale={true}
              />

              {botanicalHeroTitle && (
                <BotanicalHeroBanner
                  title={botanicalHeroTitle}
                  enableMotifs={enableMotifs}
                  compact={typography.lineHeight === 'compact'}
                  xhScale={true}
                />
              )}

              <div
                className="relative flex-1 flex flex-col min-h-0"
                style={{
                  paddingLeft: `${densitySpec.xhPaddingX}px`,
                  paddingRight: `${densitySpec.xhPaddingX}px`,
                  paddingTop: botanicalHeroTitle ? '64px' : `${densitySpec.xhPaddingTop}px`,
                  paddingBottom: `${bottomPaddingPx}px`,
                  justifyContent: centerCoverContent ? 'center' : 'flex-start',
                }}
              >
                <ThemeSheetBackdrop theme={theme} enableMotifs={enableMotifs} />

                <div
                  className="relative z-10 w-full [&_.orca-editorial-body>*:last-child]:!mb-0"
                  style={
                    page.scale < 1
                      ? {
                          transform: `scale(${page.scale})`,
                          transformOrigin: centerCoverContent ? 'center center' : 'top center',
                        }
                      : undefined
                  }
                >
                  {pageMarkdown.trim() && (
                    <EditorialMarkdownBody
                      content={pageMarkdown}
                      theme={theme}
                      typography={typography}
                      baseFontPx={sizeSpec.xhBasePx}
                      h1Ratio={sizeSpec.h1Ratio}
                      h2Ratio={sizeSpec.h2Ratio}
                      h3Ratio={sizeSpec.h3Ratio}
                      lineHeight={page.lineHeight}
                      densitySpec={densitySpec}
                      h2StartIndex={page.h2StartIndex}
                      isCover={centerCoverContent}
                    />
                  )}
                </div>

                {renderFooterRow && (
                  <div
                    className="absolute z-10 bottom-11 flex justify-between items-center text-[20px] whitespace-nowrap tabular-nums"
                    style={{
                      left: `${densitySpec.xhPaddingX}px`,
                      right: `${densitySpec.xhPaddingX}px`,
                      color: theme.mutedColor,
                    }}
                  >
                    <span>{userFooter}</span>
                    {showPageCounterHere && (
                      <span style={{ fontFamily: 'var(--font-ui)', fontSize: '18px' }}>
                        {idx + 1} / {paginatedPages.length}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );

          if (exportMode) {
            return (
              <div key={idx} style={{ width: `${XH_TARGET_WIDTH}px`, height: `${XH_TARGET_HEIGHT}px` }}>
                {cardElement}
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="w-full max-w-[460px] mx-auto mb-8 relative"
              style={{ height: `${scaledHeight}px` }}
            >
              <div
                className="absolute top-0 left-1/2 origin-top"
                style={{
                  width: `${XH_TARGET_WIDTH}px`,
                  height: `${XH_TARGET_HEIGHT}px`,
                  marginLeft: `-${XH_TARGET_WIDTH / 2}px`,
                  transform: `scale(${previewScale})`,
                }}
              >
                {cardElement}
              </div>
            </div>
          );
        })}
      </div>
    );
  }
);

PreviewCard.displayName = 'PreviewCard';
export default PreviewCard;
