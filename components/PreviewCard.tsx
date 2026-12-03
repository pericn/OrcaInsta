import React, { forwardRef, useMemo, useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import ReactMarkdown, { type ExtraProps } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import { ThemeConfig, TypographyConfig, PreviewMode, FrameStyleChoice } from '../types';
import { DENSITY_SPECS, FONT_SIZE_SPECS, DensitySpec } from '../constants';
import { formatMarkdownText } from '../services/textUtils';
import {
  COMPRESS,
  PAGE_BREAK,
  findLayoutMarkers,
  getHeadingLevel,
  isSplittableProse,
  removeLayoutMarkers,
  splitMarkdownBlocks,
} from '../services/markdownLayout';
import { remarkEditorialTypography, formatEditorialHeadingText } from '../services/markdownPlugins';
import { measureMarkdownLayout } from '../services/markdownImages';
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

export interface LongCardLayout {
  width: number;
  padding: string;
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
  exportMode?: 'image' | 'pdf';
  longCardLayout?: LongCardLayout;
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

function isHeadingBlock(block: string): boolean {
  return getHeadingLevel(block) !== undefined;
}

function isH2Block(block: string): boolean {
  return getHeadingLevel(block) === 2;
}

function withDefinitions(content: string, definitions: string): string {
  return definitions ? `${definitions}\n\n${content}` : content;
}

function getTaskChecked(node: ExtraProps['node']): boolean | undefined {
  const classes = node?.properties.className;
  if (!Array.isArray(classes) || !classes.includes('task-list-item')) return undefined;

  const firstChild = node?.children.find((child) => child.type === 'element');
  const checkbox = firstChild?.tagName === 'p'
    ? firstChild.children.find((child) => child.type === 'element')
    : firstChild;
  if (checkbox?.tagName === 'input' && checkbox.properties.type === 'checkbox') {
    return Boolean(checkbox.properties.checked);
  }
}

function isDividerBlock(block: string): boolean {
  return block === '---';
}

function isHeadingOrDividerBlock(block: string): boolean {
  return isHeadingBlock(block) || isDividerBlock(block);
}

function getStandaloneImage(node: ExtraProps['node']) {
  const children = node?.children.filter((child) => child.type !== 'text' || child.value.trim());
  if (children?.length !== 1 || children[0].type !== 'element') return undefined;
  const element = children[0];
  if (element.tagName === 'img') return element;
  if (element.tagName === 'a' && element.children.length === 1) {
    const child = element.children[0];
    if (child.type === 'element' && child.tagName === 'img') return child;
  }
}

function isPlainListBlock(block: string): { isOrdered: boolean; items: string[] } | null {
  const lines = block.split('\n');
  const indent = lines[0].match(/^ {0,3}(?=\S)/)?.[0];
  if (indent === undefined) return null;
  const items: string[] = [];
  let isOrdered: boolean | null = null;

  for (const line of lines) {
    const itemStart = line.startsWith(indent) ? line.slice(indent.length) : '';
    const ulMatch = itemStart.match(/^[-*+]\s+(.*)$/);
    const olMatch = itemStart.match(/^(\d+)[.)]\s+(.*)$/);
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
    .map((item, idx) => item.replace(/^( {0,3})\d+([.)])/, (_, indent, delimiter) => `${indent}${startNumber + idx}${delimiter}`))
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
  if (innerEls.length !== 1 || innerEls[0].tagName !== 'ol') return null;

  const olNode = innerEls[0];
  if (olNode.properties?.className?.includes('contains-task-list')) return null;
  const liNodes = (olNode.children || []).filter((c: any) => c.tagName === 'li');
  if (liNodes.length === 0) return null;

  return liNodes.map((li: any) => {
    const mainSegments: string[] = [];
    const subItems: string[] = [];

    const collectNestedSubList = (listNode: any) => {
      const nestedLis = (listNode.children || []).filter((n: any) => n.tagName === 'li');
      for (const nestedLi of nestedLis) {
        const parts: string[] = [];
        for (const subChild of nestedLi.children || []) {
          if (subChild.type === 'element' && (subChild.tagName === 'ul' || subChild.tagName === 'ol')) {
            collectNestedSubList(subChild);
          } else {
            const t = extractHastText(subChild).replace(/\s*\n+\s*/g, ' ').trim();
            if (t) parts.push(t);
          }
        }
        const combined = parts.join(' ').trim();
        if (combined) subItems.push(combined);
      }
    };

    for (const child of li.children || []) {
      if (child.type === 'element' && (child.tagName === 'ul' || child.tagName === 'ol')) {
        collectNestedSubList(child);
      } else if (child.type === 'element' && child.tagName === 'p') {
        const pText = extractHastText(child).trim();
        if (pText) mainSegments.push(pText);
      } else {
        const txt = extractHastText(child);
        if (txt.trim()) mainSegments.push(txt.trim());
      }
    }

    const raw = mainSegments.join('\n').trim();
    let title = raw;
    let subtitle: string | undefined;

    if (raw.includes('|')) {
      const [head, ...rest] = raw.split('|');
      title = head.trim();
      subtitle = rest.join(' · ').trim() || undefined;
    } else if (raw.includes('\n')) {
      const [head, ...rest] = raw.split('\n');
      title = head.trim();
      subtitle = rest.map((s) => s.trim()).filter(Boolean).join(' · ') || undefined;
    } else if (raw.includes(' — ')) {
      const [head, ...rest] = raw.split(' — ');
      title = head.trim();
      subtitle = rest.join(' — ').trim() || undefined;
    }

    return {
      title,
      subtitle,
      subItems: subItems.length > 0 ? subItems : undefined,
    };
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
          lineBreak: 'strict',
          textWrap: 'balance',
        }}
      >
        {formatEditorialHeadingText(title)}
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
  maxImageHeightPx?: number;
  eagerImages?: boolean;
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
  maxImageHeightPx,
  eagerImages = false,
}) => {
  const enableMotifs = typography.enableMotifs !== false;
  const usePrintDisplay = shouldUsePrintDisplayFont(theme, typography);
  const needsSyntheticBoldHint =
    usePrintDisplay || (theme.defaultFont === 'poetic-serif' && (typography.fontStyle || 'auto') === 'auto');

  const {
    letterSpacingEm,
    paragraphGapEm,
    listItemGapEm,
    blockGapEm,
    dividerGapEm,
    trailConnectorEm,
    headingTopEm,
    headingBottomEm,
  } = densitySpec;

  const listStyle: React.CSSProperties = {
    marginTop: '0.1em',
    marginBottom: `${paragraphGapEm}em`,
    textAlign: 'left',
  };

  const renderMinorHeading = (Tag: 'h4' | 'h5' | 'h6', children: React.ReactNode) => (
    <Tag style={{
      marginTop: `${headingTopEm * 0.65}em`,
      marginBottom: `${headingBottomEm * 0.65}em`,
      fontSize: `${baseFontPx * ({ h4: 1, h5: 0.94, h6: 0.88 }[Tag])}px`,
      fontWeight: 600,
      lineHeight: 1.48,
      lineBreak: 'strict',
      textWrap: 'wrap',
      color: Tag === 'h6' ? theme.mutedColor : theme.headingColor,
    }}>
      {children}
    </Tag>
  );

  const renderListItem = (children: React.ReactNode, node: ExtraProps['node'], number?: number, key?: React.Key | null) => {
    const checked = getTaskChecked(node);
    const useStampBadge = theme.id === 'print' || theme.id === 'indigo';
    const bulletColor = theme.id === 'orca' ? '#E2AD3E' : theme.secondaryAccent;

    let marker: React.ReactNode;
    if (checked !== undefined) {
      marker = (
        <span
          role="img"
          aria-label={checked ? '已完成' : '未完成'}
          className="inline-flex items-center justify-center shrink-0"
          style={{ height: `${lineHeight}em`, width: '1em' }}
        >
          <span
            className="inline-flex items-center justify-center"
            style={{
              width: '0.86em',
              height: '0.86em',
              border: '0.08em solid currentColor',
              color: theme.headingColor,
              borderRadius: '0.19em',
              backgroundColor: checked ? theme.headingColor : undefined,
            }}
          >
            {checked && (
              <span style={{
                width: '0.28em',
                height: '0.47em',
                border: `solid ${theme.paperBg}`,
                borderWidth: '0 0.09em 0.09em 0',
                transform: 'translateY(-0.05em) rotate(45deg)',
              }} />
            )}
          </span>
        </span>
      );
    } else if (number === undefined) {
      marker = (
        <span aria-hidden="true" className="inline-flex items-center justify-center shrink-0" style={{ height: `${lineHeight}em` }}>
          <CustomBulletMarker bulletStyle={theme.bulletStyle} color={bulletColor} />
        </span>
      );
    } else if (useStampBadge) {
      marker = (
        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center rounded-full font-bold shrink-0 tabular-nums tracking-normal"
          style={{
            minWidth: '1.36em',
            height: '1.36em',
            paddingInline: '0.12em',
            fontSize: '0.73em',
            marginTop: `${Math.max(0.16, (lineHeight - 1.05) * 0.4)}em`,
            backgroundColor: theme.headingColor,
            color: theme.paperBg,
            fontFamily: 'var(--font-ui)',
          }}
        >
          {number}
        </span>
      );
    } else {
      marker = (
        <span
          aria-hidden="true"
          className="shrink-0 font-semibold tabular-nums tracking-normal"
          style={{ minWidth: '1.32em', color: theme.secondaryAccent, fontFamily: 'var(--font-ui)' }}
        >
          {number}.
        </span>
      );
    }

    return (
      <li
        key={key}
        data-orca-li=""
        className="flex items-start gap-[0.55em] last:!mb-0"
        style={{ marginBottom: `${listItemGapEm}em`, lineBreak: 'strict', textWrap: 'pretty' }}
      >
        {marker}
        <div className="min-w-0 flex-1 [&>p]:mb-1 [&>p:last-child]:mb-0">{children}</div>
      </li>
    );
  };

  let h2Counter = h2StartIndex;

  return (
    <div
      className="orca-editorial-body break-words w-full"
      style={{
        fontSize: `${baseFontPx}px`,
        lineHeight,
        letterSpacing: `${letterSpacingEm}em`,
        color: theme.inkColor,
        textAlign: isCover ? 'center' : undefined,
        '--orca-code-bg': theme.codeBg,
        '--orca-code-text': theme.codeText,
        '--orca-code-border': theme.codeBorder,
        '--orca-image-max-height': maxImageHeightPx === undefined ? undefined : `${maxImageHeightPx}px`,
      } as React.CSSProperties}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkEditorialTypography]}
        remarkRehypeOptions={{ footnoteLabel: '脚注' }}
        components={{
          p: ({ children, node }) => {
            const image = getStandaloneImage(node);
            if (image) {
              const title = typeof image.properties.title === 'string' ? image.properties.title.trim() : '';
              return (
                <figure style={{ margin: `0.15em 0 ${blockGapEm}em`, textAlign: 'center' }}>
                  {children}
                  {title && (
                    <figcaption style={{
                      color: theme.mutedColor,
                      fontSize: '0.82em',
                      lineHeight: 1.55,
                      marginTop: '0.55em',
                      overflowWrap: 'anywhere',
                    }}>
                      {formatMarkdownText(title)}
                    </figcaption>
                  )}
                </figure>
              );
            }
            return (
              <p
                style={{
                  marginTop: 0,
                  marginBottom: `${paragraphGapEm}em`,
                  textAlign: isCover ? 'center' : 'justify',
                  lineBreak: 'strict',
                  wordBreak: 'normal',
                  overflowWrap: 'break-word',
                  textWrap: 'pretty',
                }}
              >
                {children}
              </p>
            );
          },

          section: ({ children }) => (
            <section
              className="orca-footnotes"
              style={{
                borderTop: '1px solid ' + theme.borderColor,
                marginTop: blockGapEm + 'em',
                paddingTop: '0.65em',
                fontSize: '0.82em',
                lineHeight: 1.55,
                color: theme.mutedColor,
              }}
            >
              {children}
            </section>
          ),

          h1: ({ children }) => {
            const h1Size = baseFontPx * h1Ratio;
            const boldHeadingStyle: React.CSSProperties = {
              fontWeight: 700,
              fontSynthesis: 'weight',
              WebkitTextStroke: needsSyntheticBoldHint ? '0.22px currentColor' : undefined,
              lineBreak: 'strict',
              textWrap: isCover ? 'balance' : 'wrap',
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
                      letterSpacing: `${0.03 + letterSpacingEm}em`,
                      lineHeight: 1.28,
                      color: theme.headingColor,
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
                  letterSpacing: `${(usePrintDisplay ? 0.03 : -0.015) + letterSpacingEm}em`,
                  color: theme.headingColor,
                }}
              >
                {children}
              </h1>
            );
          },

          h2: ({ children, id }) => {
            if (id === 'footnote-label') {
              return <h2 id={id} className="font-semibold" style={{ marginBottom: '0.5em', color: theme.headingColor }}>{children}</h2>;
            }
            h2Counter += 1;
            const numStr = String(h2Counter).padStart(2, '0');
            const h2Size = baseFontPx * h2Ratio;
            const boldH2Style: React.CSSProperties = {
              fontWeight: 700,
              fontSynthesis: 'weight',
              WebkitTextStroke: needsSyntheticBoldHint ? '0.18px currentColor' : undefined,
              lineBreak: 'strict',
              textWrap: 'wrap',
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
                  letterSpacing: `${(theme.id === 'botanical' || usePrintDisplay ? 0.03 : -0.01) + letterSpacingEm}em`,
                  lineHeight: 1.38,
                  color: theme.id === 'night-cold' ? theme.accentColor : theme.headingColor,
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
                lineBreak: 'strict',
                textWrap: 'wrap',
              }}
            >
              {children}
            </h3>
          ),

          h4: ({ children }) => renderMinorHeading('h4', children),
          h5: ({ children }) => renderMinorHeading('h5', children),
          h6: ({ children }) => renderMinorHeading('h6', children),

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

          a: ({ children, href, node }) => {
            if (node?.properties.dataFootnoteBackref !== undefined) return null;
            if (node?.properties.dataFootnoteRef !== undefined) {
              return <span style={{ color: theme.headingColor }}>{children}</span>;
            }
            const rawHref = typeof href === 'string' ? href.trim() : '';
            const isSafeHref = /^(?:https?:\/\/|mailto:)/i.test(rawHref);
            if (!isSafeHref) {
              return (
                <span
                  style={{
                    color: theme.isDark ? theme.accentColor : theme.headingColor,
                    textDecoration: 'underline',
                    textUnderlineOffset: '3px',
                  }}
                >
                  {children}
                </span>
              );
            }
            return (
              <a
                href={rawHref}
                target="_blank"
                rel="noopener noreferrer nofollow"
                style={{
                  color: theme.isDark ? theme.accentColor : theme.headingColor,
                  textDecoration: 'underline',
                  textUnderlineOffset: '3px',
                }}
              >
                {children}
              </a>
            );
          },

          img: ({ src, alt, title }) => {
            const rawSrc = typeof src === 'string' ? src.trim() : '';
            const isSafeImgSrc =
              /^(?:https?:\/\/|\/(?!\/))/i.test(rawSrc) ||
              /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(rawSrc);
            if (!isSafeImgSrc) return null;
            return (
              <img
                src={rawSrc}
                alt={alt || ''}
                title={title}
                className="orca-markdown-image"
                loading={eagerImages ? 'eager' : 'lazy'}
                referrerPolicy="no-referrer"
                crossOrigin="anonymous"
                style={{
                  borderRadius: theme.id === 'print' ? '4px' : '8px',
                }}
              />
            );
          },

          hr: () => (
            <ThemeDivider
              theme={theme}
              enableMotifs={enableMotifs}
              dividerGapEm={dividerGapEm}
            />
          ),

          ul: ({ children }) => (
            <ul className="orca-ul list-none p-0" style={listStyle}>
              {children}
            </ul>
          ),

          ol: ({ children, start }) => {
            const startNum = typeof start === 'number' ? start : 1;
            return (
              <ol start={startNum} className="orca-ol list-none p-0" style={listStyle}>
                {React.Children.toArray(children).filter(React.isValidElement).map((child, idx) => {
                  const item = child as React.ReactElement<ExtraProps & { children?: React.ReactNode }>;
                  return renderListItem(item.props.children, item.props.node, startNum + idx, item.key);
                })}
              </ol>
            );
          },

          li: ({ children, node }) => renderListItem(children, node),

          input: () => null,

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
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                textAlign: 'left',
                letterSpacing: 'normal',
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

          th: ({ children, style }) => (
            <th
              style={{
                ...style,
                overflowWrap: 'anywhere',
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

          td: ({ children, style }) => (
            <td
              style={{
                ...style,
                overflowWrap: 'anywhere',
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
  if (!isSplittableProse(text)) return null;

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
      exportMode,
      longCardLayout,
      longSplitRangePx,
      onRenderComplete,
    },
    ref
  ) => {
    if (longSplitRangePx && longCardLayout) {
      return (
        <LongSplitExportView
          markdown={markdown}
          theme={theme}
          typography={typography}
          longCardLayout={longCardLayout}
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
          longCardLayout={longCardLayout}
          ref={ref}
        />
      );
    }
    return (
      <XHModeView
        markdown={markdown}
        theme={theme}
        typography={typography}
        exportMode={Boolean(exportMode)}
        ref={ref}
        onRenderComplete={onRenderComplete}
      />
    );
  }
);

/**
 * LONG MODE VIEW — Proportional card width & padding calibrated across all 12 fontSize × density combos
 */
type LongModeViewProps = Pick<
  PreviewCardProps,
  'markdown' | 'theme' | 'typography' | 'exportMode' | 'longCardLayout'
>;

const LongModeView = forwardRef<HTMLDivElement, LongModeViewProps>(
  ({ markdown, theme, typography, exportMode, longCardLayout }, ref) => {
    const cleanedMarkdown = useMemo(() => removeLayoutMarkers(markdown), [markdown]);

    const enableMotifs = typography.enableMotifs !== false;
    const frameStyle = typography.frameStyle || 'single';
    const userFooter = (typography.customFooter || '').trim();
    const densitySpec = getEffectiveDensitySpec(
      DENSITY_SPECS[typography.lineHeight] || DENSITY_SPECS.airy,
      theme
    );
    const sizeSpec = FONT_SIZE_SPECS[typography.fontSize] || FONT_SIZE_SPECS.base;
    const bodyFontClass = resolveBodyFontClass(theme, typography);
    const padding = exportMode === 'pdf' ? densitySpec.longExportPaddingPx : longCardLayout?.padding;

    // Calibrate measure (chars per line) so small font + compact never looks stretched wide
    const previewMaxWidthClass =
      typography.fontSize === 'sm'
        ? 'max-w-[390px] sm:max-w-[468px]'
        : typography.fontSize === 'base'
          ? 'max-w-[400px] sm:max-w-[504px]'
          : 'max-w-[400px] sm:max-w-[524px]';

    const { botanicalHeroTitle, bodyMarkdown } = useMemo(() => {
      const trimmed = cleanedMarkdown.replace(/^(?:[ \t]*\r?\n)+/, '');
      if (theme.id === 'botanical' && enableMotifs && /^#\s+[^\n]+/.test(trimmed)) {
        const match = trimmed.match(/^#\s+([^\n]+)\n*([\s\S]*)$/);
        if (match) {
          return { botanicalHeroTitle: formatMarkdownText(match[1].trim()), bodyMarkdown: match[2] };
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
      width: longCardLayout?.width,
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
            exportMode === 'pdf' || longCardLayout ? '' : previewMaxWidthClass
          } ${
            exportMode ? '' : theme.shadowClass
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
            data-long-card-content=""
            className={`relative flex-1 flex flex-col min-h-0 ${padding ? '' : densitySpec.longPaddingClass}`}
            style={padding ? { padding } : undefined}
          >
            <ThemeSheetBackdrop theme={theme} enableMotifs={enableMotifs} />

            <div className="relative z-10 flex-1 [&_.orca-editorial-body>*:last-child]:!mb-0">
              {cleanedMarkdown.trim() ? (
                bodyMarkdown.trim() ? (
                  <EditorialMarkdownBody
                    content={bodyMarkdown}
                    eagerImages={Boolean(exportMode)}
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
  longCardLayout: LongCardLayout;
  splitRangePx: LongSplitRangePx;
  onRenderComplete?: () => void;
}

/**
 * LONG SPLIT EXPORT VIEW:
 * Block-aware smart slicing into self-contained 1080px-wide editorial long cards
 * (default target 3000px ~ 4000px, strict <= maxPx ceiling, zero mid-line text cuts).
 */
const LongSplitExportView = forwardRef<HTMLDivElement, LongSplitExportViewProps>(
  ({ markdown, theme, typography, longCardLayout, splitRangePx, onRenderComplete }, ref) => {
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

    const { width: cardCssWidth, padding } = longCardLayout;
    const scale = LONG_TARGET_WIDTH / cardCssWidth;
    const { padY, padX } = parseExportPaddingPx(padding);
    const contentWidthCss = Math.max(1, cardCssWidth - 2 - padX * 2);

    const cleanedMarkdown = useMemo(() => removeLayoutMarkers(markdown), [markdown]);

    const { botanicalHeroTitle, blocks: flatBlocks, definitions } = useMemo(() => {
      const trimmed = cleanedMarkdown.replace(/^(?:[ \t]*\r?\n)+/, '');
      if (theme.id === 'botanical' && enableMotifs && /^#\s+[^\n]+/.test(trimmed)) {
        const match = trimmed.match(/^#\s+([^\n]+)\n*([\s\S]*)$/);
        if (match) {
          return {
            botanicalHeroTitle: formatMarkdownText(match[1].trim()),
            ...splitMarkdownBlocks(match[2]),
          };
        }
      }
      return {
        botanicalHeroTitle: null,
        ...splitMarkdownBlocks(cleanedMarkdown.replace(/\r\n?/g, '\n')),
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

        const isSplittableLongProse = (block: string): boolean => {
          if (!isSplittableProse(block)) return false;
          const t = block.trim();
          const segments = t.match(/[^。！？；\n]+[。！？；\n]*\s*/g);
          return Boolean(segments && segments.length >= 2);
        };

        const flushSlice = (stripTrailingHeadings = false) => {
          let carried: QueueItem[] = [];

          if (stripTrailingHeadings) {
            let splitIdx = curItems.length;
            while (splitIdx > 0 && isHeadingOrDividerBlock(curItems[splitIdx - 1].block)) {
              splitIdx -= 1;
            }
            if (splitIdx > 0 && splitIdx < curItems.length) {
              const trailing = curItems.slice(splitIdx);
              if (trailing.some((it) => isHeadingBlock(it.block))) {
                curItems = curItems.slice(0, splitIdx);
                let firstNonDiv = 0;
                while (firstNonDiv < trailing.length && isDividerBlock(trailing[firstNonDiv].block)) {
                  firstNonDiv += 1;
                }
                carried = trailing.slice(firstNonDiv);
                curH = curItems.reduce((sum, it) => sum + it.height, 0);
              }
            }
          }

          while (curItems.length > 0 && isDividerBlock(curItems[curItems.length - 1].block)) {
            const popped = curItems.pop()!;
            curH = Math.max(0, curH - popped.height);
          }

          if (curItems.length > 0 || (rawSlices.length === 0 && botanicalHeroTitle)) {
            rawSlices.push({
              items: curItems,
              totalH: curH,
              includeHero: rawSlices.length === 0 && Boolean(botanicalHeroTitle),
            });
            curItems = carried;
            curH = carried.reduce((sum, it) => sum + it.height, 0);
          } else if (carried.length > 0) {
            curItems = carried;
            curH = carried.reduce((sum, it) => sum + it.height, 0);
          }
        };

        while (headIdx < queue.length) {
          const currentSliceIdx = rawSlices.length;
          const { minCss, maxCss } = getBudget(currentSliceIdx);
          const item = queue[headIdx];
          const headingLevel = getHeadingLevel(item.block);
          const hasNonHeadingInCur = curItems.some((it) => !isHeadingOrDividerBlock(it.block));

          if (curItems.length === 0 && isDividerBlock(item.block)) {
            headIdx += 1;
            continue;
          }

          // Natural chapter/section break once we are inside the [minPx, maxPx] sweet spot
          if (
            hasNonHeadingInCur &&
            curH >= minCss &&
            (item.block === '---' || headingLevel === 1 || headingLevel === 2)
          ) {
            flushSlice(true);
            continue;
          }

          // Keep consecutive heading chains (e.g. ## followed by ###) bound together
          // AND bound to their first following content block (CLREQ keep-with-next / 防背题)
          if (isHeadingBlock(item.block) && hasNonHeadingInCur) {
            let k = headIdx;
            let chainH = 0;
            while (k < queue.length && isHeadingOrDividerBlock(queue[k].block)) {
              chainH += queue[k].height;
              k += 1;
            }
            if (k < queue.length) {
              const nextItem = queue[k];
              const nextList = isPlainListBlock(nextItem.block);
              let minFollowH = nextItem.height;
              if (nextList && nextList.items.length >= 3 && nextItem.itemBottoms.length >= 2) {
                minFollowH = nextItem.itemBottoms[1] + 16;
              } else if (nextItem.height > maxCss * 0.45 && isSplittableLongProse(nextItem.block)) {
                minFollowH = Math.min(nextItem.height, 96);
              }

              if (curH + chainH + minFollowH > maxCss) {
                flushSlice(true);
                continue;
              }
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
            const minItemsHere = hasNonHeadingInCur ? 2 : 1;
            let splitK = -1;
            for (let k = listInfo.items.length - 1; k >= minItemsHere; k--) {
              if (item.itemBottoms[k - 1] <= remainingH) {
                splitK = k;
                break;
              }
            }

            if (
              splitK >= minItemsHere &&
              (!hasNonHeadingInCur || curH + item.itemBottoms[splitK - 1] >= minCss * 0.65)
            ) {
              const baseStart = listInfo.isOrdered
                ? parseInt(listInfo.items[0].match(/^\s*(\d+)[.)]/)?.[1] || '1', 10)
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
              flushSlice(false);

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
          if (!hasNonHeadingInCur || curH >= minCss * 0.6) {
            const paraSplit = splitProseParagraphByBudget(item.block, remainingH, item.height);
            if (paraSplit) {
              const [paraHead, paraTail] = paraSplit;
              const headRatio = paraHead.length / Math.max(item.block.length, 1);
              const headEstH = Math.min(remainingH, Math.max(48, Math.round(item.height * headRatio)));
              if (!hasNonHeadingInCur || curH + headEstH >= minCss * 0.72) {
                curItems.push({ block: paraHead, height: headEstH, itemBottoms: [] });
                curH += headEstH;
                flushSlice(false);

                queue[headIdx] = {
                  block: paraTail,
                  height: Math.max(48, item.height - headEstH),
                  itemBottoms: [],
                };
                continue;
              }
            }
          }

          if (hasNonHeadingInCur) {
            flushSlice(true);
            continue;
          }

          // Fallback for a single indivisible block (or heading(s) + indivisible tall block)
          curItems.push(item);
          curH += item.height;
          flushSlice(false);
          headIdx += 1;
        }

        flushSlice(false);

        // Anti-orphan-tail rebalancing: prevent a tiny 2-line stub on the final slice
        if (rawSlices.length >= 2) {
          const lastIdx = rawSlices.length - 1;
          const last = rawSlices[lastIdx];
          const prev = rawSlices[lastIdx - 1];
          const lastBudget = getBudget(lastIdx);

          while (last.totalH < lastBudget.minCss * 0.42 && prev.items.length >= 3) {
            let startMove = prev.items.length - 1;
            // Include any consecutive preceding headings (and dividers) so prev never ends with a heading
            while (startMove > 0 && isHeadingOrDividerBlock(prev.items[startMove - 1].block)) {
              startMove -= 1;
            }
            if (startMove < 1) break;

            const moveCount = prev.items.length - startMove;
            const rawCandidates = prev.items.slice(startMove);
            let firstNonDiv = 0;
            while (firstNonDiv < rawCandidates.length && isDividerBlock(rawCandidates[firstNonDiv].block)) {
              firstNonDiv += 1;
            }
            const candidates = rawCandidates.slice(firstNonDiv);
            const removedH = rawCandidates.reduce((s, c) => s + c.height, 0);
            const addedH = candidates.reduce((s, c) => s + c.height, 0);

            if (
              candidates.length > 0 &&
              last.totalH + addedH <= lastBudget.maxCss &&
              prev.totalH - removedH >= (last.totalH + addedH) * 0.65
            ) {
              prev.items.splice(startMove, moveCount);
              prev.totalH = Math.max(0, prev.totalH - removedH);
              last.items.unshift(...candidates);
              last.totalH += addedH;
            } else {
              break;
            }
          }
        }

        // Strict post-pass invariant: no non-final slice may end with a stranded heading or divider
        for (let s = 0; s < rawSlices.length - 1; s++) {
          const slice = rawSlices[s];
          const nextSlice = rawSlices[s + 1];
          let splitIdx = slice.items.length;
          while (splitIdx > 0 && isHeadingOrDividerBlock(slice.items[splitIdx - 1].block)) {
            splitIdx -= 1;
          }
          if (splitIdx > 0 && splitIdx < slice.items.length) {
            const trailing = slice.items.splice(splitIdx);
            slice.totalH = slice.items.reduce((sum, it) => sum + it.height, 0);
            let firstNonDiv = 0;
            while (firstNonDiv < trailing.length && isDividerBlock(trailing[firstNonDiv].block)) {
              firstNonDiv += 1;
            }
            const carry = trailing.slice(firstNonDiv);
            if (carry.length > 0) {
              nextSlice.items.unshift(...carry);
              nextSlice.totalH += carry.reduce((sum, it) => sum + it.height, 0);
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

      return measureMarkdownLayout(measureContainerRef.current, computeSlices, 40, true);
    }, [
      flatBlocks,
      botanicalHeroTitle,
      theme.id,
      enableMotifs,
      showPageNumbers,
      userFooter,
      densitySpec.lineHeight,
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
                  content={withDefinitions(block, definitions)}
                  eagerImages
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
                style={{ padding }}
              >
                <ThemeSheetBackdrop theme={theme} enableMotifs={enableMotifs} />

                <div className="relative z-10 flex-1 [&_.orca-editorial-body>*:last-child]:!mb-0">
                  {sliceMarkdown.trim() && (
                    <EditorialMarkdownBody
                      content={withDefinitions(sliceMarkdown, definitions)}
                      eagerImages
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
    const [activeXhPage, setActiveXhPage] = useState(0);
    const [containerWidth, setContainerWidth] = useState(460);
    const [fontsTick, setFontsTick] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const xhCarouselRef = useRef<HTMLDivElement>(null);
    const measureContainerRef = useRef<HTMLDivElement>(null);
    const renderNotifiedRef = useRef(false);

    useEffect(() => {
      if (paginatedPages.length > 0 && activeXhPage >= paginatedPages.length) {
        setActiveXhPage(paginatedPages.length - 1);
      }
    }, [paginatedPages.length, activeXhPage]);

    const scrollToXhPage = (index: number) => {
      const clamped = Math.max(0, Math.min(index, paginatedPages.length - 1));
      setActiveXhPage(clamped);
      const el = xhCarouselRef.current;
      if (el) {
        el.scrollTo({
          left: clamped * el.clientWidth,
          behavior: 'smooth',
        });
      }
    };

    const handleCarouselScroll = () => {
      const el = xhCarouselRef.current;
      if (!el || el.clientWidth <= 0) return;
      const idx = Math.round(el.scrollLeft / el.clientWidth);
      if (idx !== activeXhPage && idx >= 0 && idx < paginatedPages.length) {
        setActiveXhPage(idx);
      }
    };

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
    const maxImageHeightPx = CONTENT_MAX_H - sizeSpec.xhBasePx * 3;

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

    const { parsedSections, flatMeasureBlocks, definitions } = useMemo(() => {
      const source = markdown.replace(/\r\n?/g, '\n');
      const markers = findLayoutMarkers(source);
      const sections: ParsedSection[] = [];
      const definitions: string[] = [];
      let start = 0;
      let pendingForcePage = false;

      for (const marker of [...markers, undefined]) {
        const chunk = source.slice(start, marker?.start ?? source.length);
        const split = splitMarkdownBlocks(chunk);
        if (split.definitions) definitions.push(split.definitions);
        if (split.blocks.length > 0) {
          sections.push({
            blocks: split.blocks,
            forcePage: pendingForcePage,
            forceCompress: marker?.value === COMPRESS,
          });
        } else if (!chunk.trim() && pendingForcePage && marker?.value === PAGE_BREAK) {
          sections.push({
            blocks: [],
            forcePage: true,
            forceCompress: false,
          });
        }

        pendingForcePage = Boolean(marker);
        start = marker?.end ?? source.length;
      }

      const flat: string[] = [];
      for (const sec of sections) {
        for (const b of sec.blocks) {
          flat.push(b);
        }
      }

      return { parsedSections: sections, flatMeasureBlocks: flat, definitions: definitions.join('\n\n') };
    }, [markdown]);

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
          interface XhPageItem {
            block: string;
            height: number;
          }

          let curItems: XhPageItem[] = [];
          let curH = 0;
          let i = startIdx;
          const endIdx = startIdx + count;

          const flushCurrent = (stripTrailingHeadings = false) => {
            let carried: XhPageItem[] = [];

            if (stripTrailingHeadings) {
              // Never leave trailing heading(s) (or a divider right above them) stranded at page bottom
              // when there is preceding non-heading content on the page.
              let splitIdx = curItems.length;
              while (splitIdx > 0 && isHeadingOrDividerBlock(curItems[splitIdx - 1].block)) {
                splitIdx -= 1;
              }
              if (splitIdx > 0 && splitIdx < curItems.length) {
                const trailing = curItems.slice(splitIdx);
                if (trailing.some((it) => isHeadingBlock(it.block))) {
                  curItems = curItems.slice(0, splitIdx);
                  let firstNonDiv = 0;
                  while (firstNonDiv < trailing.length && isDividerBlock(trailing[firstNonDiv].block)) {
                    firstNonDiv += 1;
                  }
                  carried = trailing.slice(firstNonDiv);
                }
              }
            }

            while (curItems.length > 0 && isDividerBlock(curItems[curItems.length - 1].block)) {
              curItems.pop();
            }

            if (curItems.length > 0) {
              finalPages.push({
                blocks: curItems.map((it) => it.block),
                scale: 1,
                lineHeight: densitySpec.lineHeight,
                isCover: false,
              });
              curItems = carried;
              curH = carried.reduce((sum, it) => sum + it.height, 0);
            } else if (carried.length > 0) {
              curItems = carried;
              curH = carried.reduce((sum, it) => sum + it.height, 0);
            } else {
              curH = 0;
            }
          };

          while (i < endIdx) {
            const block = flatMeasureBlocks[i];
            const metric = blockMetrics[i];
            const h = metric.height;
            const hasNonHeadingInCur = curItems.some((it) => !isHeadingOrDividerBlock(it.block));

            if (curItems.length === 0 && isDividerBlock(block)) {
              i += 1;
              continue;
            }

            // Keep consecutive heading chains (e.g. ## followed by ###) bound together
            // AND bound to their first following content block (CLREQ keep-with-next / 防背题)
            if (isHeadingBlock(block) && hasNonHeadingInCur) {
              let k = i;
              let chainH = 0;
              while (k < endIdx && isHeadingOrDividerBlock(flatMeasureBlocks[k])) {
                chainH += blockMetrics[k].height;
                k += 1;
              }

              if (k < endIdx) {
                const nextBlock = flatMeasureBlocks[k];
                const nextMetric = blockMetrics[k];
                const nextList = isPlainListBlock(nextBlock);

                let minFollowH = nextMetric.height;
                if (nextList && nextList.items.length >= 4 && nextMetric.itemBottoms.length >= 2) {
                  minFollowH = nextMetric.itemBottoms[1] + 16;
                } else {
                  const nextTrimmed = nextBlock.trim();
                  if (isSplittableProse(nextBlock)) {
                    const hardLines = nextTrimmed.split('\n').filter((l) => l.trim().length > 0);
                    if (hardLines.length >= 4) {
                      minFollowH = Math.ceil((nextMetric.height / hardLines.length) * 2) + 12;
                    }
                  }
                }

                if (curH + chainH + minFollowH > CONTENT_MAX_H) {
                  flushCurrent(true);
                  continue;
                }
              }
            }

            if (curH + h <= CONTENT_MAX_H) {
              curItems.push({ block, height: h });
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
                const baseStart = listInfo.isOrdered
                  ? parseInt(listInfo.items[0].match(/^\s*(\d+)[.)]/)?.[1] || '1', 10)
                  : 1;
                const headItems = listInfo.items.slice(0, splitK);
                const tailItems = listInfo.items.slice(splitK);
                const splitY = metric.itemBottoms[splitK - 1];
                curItems.push({
                  block: reserializeListItems(headItems, listInfo.isOrdered, baseStart),
                  height: splitY,
                });
                flushCurrent(false);

                const tailH = Math.max(80, h - splitY);
                curItems.push({
                  block: reserializeListItems(tailItems, listInfo.isOrdered, baseStart + splitK),
                  height: tailH,
                });
                curH += tailH;
                i += 1;
                continue;
              }
            }

            if (isSplittableProse(block)) {
              const trimmedBlock = block.trim();
              const hardLines = trimmedBlock.split('\n').filter((l) => l.trim().length > 0);
              if (hardLines.length >= 4 && curItems.length > 0) {
                const remainingH = CONTENT_MAX_H - curH;
                const avgLineH = h / hardLines.length;
                const fitCount = Math.floor(remainingH / Math.max(avgLineH, 1));
                const clampedK = Math.min(hardLines.length - 2, fitCount);
                if (clampedK >= 2) {
                  curItems.push({
                    block: hardLines.slice(0, clampedK).join('\n'),
                    height: avgLineH * clampedK,
                  });
                  flushCurrent(false);
                  const tailH = avgLineH * (hardLines.length - clampedK);
                  curItems.push({
                    block: hardLines.slice(clampedK).join('\n'),
                    height: tailH,
                  });
                  curH += tailH;
                  i += 1;
                  continue;
                }
              }
            }

            if (hasNonHeadingInCur) {
              flushCurrent(true);
              continue;
            }

            // Fresh page (or heading-only page) + indivisible tall block: keep headings bound with the block
            const combinedBlocks = [...curItems.map((it) => it.block), block];
            finalPages.push(makeCompressedPage(combinedBlocks, curH + h, false));
            curItems = [];
            curH = 0;
            i += 1;
          }

          flushCurrent(false);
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

            // If bounded by a preceding marker OR within ~1.48 pages, compress the whole section onto 1 page.
            // If standalone <<---<< was dropped several pages into the document without a preceding >>--->>,
            // keep earlier pages at 100% normal pagination and only compress the final overflowing page!
            if (section.forcePage || sumH <= CONTENT_MAX_H * 1.48) {
              finalPages.push(makeCompressedPage(section.blocks, sumH, false));
              globalIdx += count;
              continue;
            }

            let tailH = 0;
            let splitAt = count - 1;
            const compressBudget = CONTENT_MAX_H * 1.42;
            for (let k = count - 1; k >= 0; k--) {
              const bh = blockMetrics[globalIdx + k].height;
              if (tailH > 0 && tailH + bh > compressBudget) {
                break;
              }
              tailH += bh;
              splitAt = k;
            }
            // Do not split right after a heading so the preceding paginated page never ends with an orphan heading
            while (splitAt > 0 && isHeadingOrDividerBlock(section.blocks[splitAt - 1])) {
              splitAt -= 1;
              tailH += blockMetrics[globalIdx + splitAt].height;
            }

            if (splitAt > 0) {
              if (
                finalPages.length === 0 &&
                getHeadingLevel(section.blocks[0]) === 1
              ) {
                const coverBlocks: string[] = [section.blocks[0]];
                let coverH = blockMetrics[globalIdx].height;
                let restOffset = 1;
                while (
                  restOffset < splitAt &&
                  !isHeadingOrDividerBlock(section.blocks[restOffset]) &&
                  coverH + blockMetrics[globalIdx + restOffset].height <= CONTENT_MAX_H * 0.72
                ) {
                  coverBlocks.push(section.blocks[restOffset]);
                  coverH += blockMetrics[globalIdx + restOffset].height;
                  restOffset += 1;
                }
                finalPages.push({
                  blocks: coverBlocks,
                  scale: 1,
                  lineHeight: densitySpec.lineHeight,
                  isCover: true,
                });
                if (splitAt - restOffset > 0) {
                  paginateRange(globalIdx + restOffset, splitAt - restOffset);
                }
              } else {
                paginateRange(globalIdx, splitAt);
              }
            }

            finalPages.push(makeCompressedPage(section.blocks.slice(splitAt), tailH, false));
            globalIdx += count;
            continue;
          }

          if (
            finalPages.length === 0 &&
            count > 0 &&
            getHeadingLevel(section.blocks[0]) === 1
          ) {
            const coverBlocks: string[] = [section.blocks[0]];
            let coverH = blockMetrics[globalIdx].height;
            if (theme.id === 'botanical' && enableMotifs) {
              coverH += 190;
            }
            let restOffset = 1;

            for (let k = 1; k < count; k++) {
              const candidate = section.blocks[k];
              if (isHeadingOrDividerBlock(candidate)) {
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

      const delay = exportMode ? 35 : 180;
      return measureMarkdownLayout(measureContainerRef.current, runPagination, delay, exportMode);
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

    const renderXhCardElement = (page: PageData, idx: number) => {
      const rawPageBlocks = page.blocks;

      let botanicalHeroTitle: string | null = null;
      let renderBlocks = rawPageBlocks;
      if (
        theme.id === 'botanical' &&
        enableMotifs &&
        idx === 0 &&
        rawPageBlocks.length > 0 &&
        /^ {0,3}#[ \t]+/.test(rawPageBlocks[0])
      ) {
        botanicalHeroTitle = formatMarkdownText(rawPageBlocks[0].trim().replace(/^#\s+/, ''));
        renderBlocks = rawPageBlocks.slice(1);
      }

      const pageMarkdown = renderBlocks.join('\n\n');
      const centerCoverContent = page.isCover && !botanicalHeroTitle && theme.id !== 'indigo';
      const showPageCounterHere = showPageNumbers && paginatedPages.length > 1;
      const renderFooterRow = userFooter.length > 0 || showPageCounterHere;

      return (
        <div
          className={`relative flex flex-col w-full h-full xh-page orca-card-flow overflow-hidden ${bodyFontClass} ${
            exportMode ? '' : theme.shadowClass
          }`}
          style={{
            width: `${XH_TARGET_WIDTH}px`,
            height: `${XH_TARGET_HEIGHT}px`,
            ...getPaperSurfaceStyle(theme),
            color: theme.inkColor,
            border: `1px solid ${theme.borderColor}`,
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
                  content={withDefinitions(pageMarkdown, definitions)}
                  maxImageHeightPx={maxImageHeightPx}
                  eagerImages={exportMode}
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
    };

    return (
      <div ref={ref} className={`w-full flex flex-col items-center xh-engine ${exportMode ? '' : 'pb-6'}`}>
        {!exportMode && <div ref={containerRef} className="w-full max-w-[460px] h-0 invisible" />}

        {!exportMode && paginatedPages.length > 0 && (
          <div className="mb-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 border border-[#e5dfd5] text-xs font-medium text-[#57534e] tabular-nums shadow-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-[#a63422]" />
            <span>
              第 {Math.min(activeXhPage + 1, paginatedPages.length)} / {paginatedPages.length} 页
              {paginatedPages.length > 1 ? ' · 左右滑动翻页' : ' · 3:4 比例'}
            </span>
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
                content={withDefinitions(block, definitions)}
                eagerImages
                theme={theme}
                typography={typography}
                baseFontPx={sizeSpec.xhBasePx}
                h1Ratio={sizeSpec.h1Ratio}
                h2Ratio={sizeSpec.h2Ratio}
                h3Ratio={sizeSpec.h3Ratio}
                lineHeight={densitySpec.lineHeight}
                densitySpec={densitySpec}
                h2StartIndex={i}
                maxImageHeightPx={maxImageHeightPx}
              />
            </div>
          ))}
        </div>

        {/* Rendered 3:4 Cards: Vertical offscreen stack for export, Horizontal swipe carousel for preview */}
        {exportMode ? (
          paginatedPages.map((page, idx) => (
            <div
              key={idx}
              style={{ width: `${XH_TARGET_WIDTH}px`, height: `${XH_TARGET_HEIGHT}px` }}
            >
              {renderXhCardElement(page, idx)}
            </div>
          ))
        ) : (
          <div className="relative w-full max-w-[520px] mx-auto">
            {/* Desktop Prev / Next Arrows */}
            {paginatedPages.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollToXhPage(activeXhPage - 1)}
                  disabled={activeXhPage === 0}
                  aria-label="上一页"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-[#e5dfd5] text-[#1c1917] shadow-md disabled:opacity-25 disabled:cursor-not-allowed transition-all absolute left-0 top-1/2 -translate-y-1/2 z-20"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToXhPage(activeXhPage + 1)}
                  disabled={activeXhPage >= paginatedPages.length - 1}
                  aria-label="下一页"
                  className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white border border-[#e5dfd5] text-[#1c1917] shadow-md disabled:opacity-25 disabled:cursor-not-allowed transition-all absolute right-0 top-1/2 -translate-y-1/2 z-20"
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}

            {/* Horizontal Snap Swipe Viewport */}
            <div
              ref={xhCarouselRef}
              onScroll={handleCarouselScroll}
              className="w-full overflow-x-auto snap-x snap-mandatory flex no-scrollbar scroll-smooth"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {paginatedPages.map((page, idx) => (
                <div
                  key={idx}
                  className="w-full shrink-0 snap-center flex justify-center py-1"
                >
                  <div
                    className="w-full max-w-[460px] relative"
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
                      {renderXhCardElement(page, idx)}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Page Indicator Dots */}
            {paginatedPages.length > 1 && (
              <div
                className="mt-4 flex items-center justify-center gap-1.5"
                role="tablist"
                aria-label="页码切换"
              >
                {paginatedPages.map((_, idx) => {
                  const active = idx === activeXhPage;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`切换到第 ${idx + 1} 页`}
                      onClick={() => scrollToXhPage(idx)}
                      className={`h-1.5 rounded-full transition-all ${
                        active
                          ? 'w-5 bg-[#1c1917]'
                          : 'w-1.5 bg-[#cfc7ba] hover:bg-[#9c9488]'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);

PreviewCard.displayName = 'PreviewCard';
export default React.memo(PreviewCard);
