import { formatMarkdownText } from './textUtils';

/**
 * Custom remark AST plugin for OrcaInsta:
 * 1) Parses ==highlight== inline syntax into <mark class="orca-highlight"> safely
 *    (ignoring code blocks, inline code, links, and raw URLs).
 * 2) Applies CJK Semantic Phrase Protection & Runt Guard (防拆词 / 防孤字粘连):
 *    - Uses native `Intl.Segmenter('zh-CN', { granularity: 'word' })` (with regex fallback)
 *      to keep short CJK words (2–4 chars) intact inside headings so lines wrap cleanly
 *      at semantic phrase boundaries instead of slicing words in half.
 *    - Glues the trailing semantic CJK word (2–4 chars) + closing punctuation via U+2060
 *      (WORD JOINER) at the end of every paragraph, heading, and list item—even across
 *      trailing **bold** or ==mark== spans—preventing single-character orphan lines
 *      without compressing earlier lines.
 */

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  data?: Record<string, any>;
}

const CLOSING_PUNCT_RE = /^[。！？；：”’）》」』】、，.!?;:)\]]+\s*$/;
const TRAILING_PUNCT_RE = /([。！？；：”’）》」』】、，.!?;:)\]]+)$/;
const PURE_CJK_RE = /^[\u4e00-\u9fff]+$/;
const SINGLE_CJK_WITH_PUNCT_RE = /^[\u4e00-\u9fff][。！？；：”’）》」』】、，.!?;:)\]]*\s*$/;

interface WordSegment {
  segment: string;
  isWordLike?: boolean;
}

interface WordSegmenterLike {
  segment(input: string): Iterable<WordSegment>;
}

let cachedZhSegmenter: WordSegmenterLike | null | undefined;

function getZhWordSegmenter(): WordSegmenterLike | null {
  if (cachedZhSegmenter !== undefined) return cachedZhSegmenter;
  try {
    const IntlAny = Intl as unknown as {
      Segmenter?: new (
        locales: string,
        options: { granularity: 'word' }
      ) => WordSegmenterLike;
    };
    if (typeof IntlAny?.Segmenter === 'function') {
      cachedZhSegmenter = new IntlAny.Segmenter('zh-CN', { granularity: 'word' });
      return cachedZhSegmenter;
    }
  } catch {
    // Fallback to regex-only runt guard
  }
  cachedZhSegmenter = null;
  return null;
}

function joinWithWordJoiner(text: string): string {
  return Array.from(text).join('\u2060');
}

function glueTrailingCjkFallback(str: string): string {
  // Case A: ends with 2+ CJK chars + optional closing punctuation
  const cjkRe = /([\u4e00-\u9fff])([\u4e00-\u9fff])([。！？；：”’）》」』】、，.!?;:)\]]*\s*)$/;
  if (cjkRe.test(str)) {
    return str.replace(cjkRe, (_m, c1, c2, punct) => {
      const gluedPunct = punct ? `\u2060${punct}` : '';
      return `${c1}\u2060${c2}${gluedPunct}`;
    });
  }

  // Case B: ends with CJK + short Latin/number word (e.g. "支持 AI。")
  const mixedRe = /([\u4e00-\u9fff])\s+([A-Za-z0-9]{1,6}[。！？.!?;:)\]]*\s*)$/;
  if (mixedRe.test(str)) {
    return str.replace(mixedRe, '$1\u00A0$2');
  }

  return str;
}

function glueTrailingCjkInString(str: string): string {
  if (!str) return str;

  const trailingWsMatch = str.match(/(\s+)$/);
  const trailingWs = trailingWsMatch ? trailingWsMatch[1] : '';
  const body = trailingWs ? str.slice(0, -trailingWs.length) : str;
  if (!body) return str;

  const punctMatch = body.match(TRAILING_PUNCT_RE);
  const punct = punctMatch ? punctMatch[1] : '';
  const core = punct ? body.slice(0, -punct.length) : body;
  if (!core) return str;

  // Case B: ends with CJK + short Latin/number word (e.g. "支持 AI。")
  const mixedRe = /([\u4e00-\u9fff])\s+([A-Za-z0-9]{1,6})$/;
  if (mixedRe.test(core)) {
    const gluedCore = core.replace(mixedRe, '$1\u00A0$2');
    const gluedPunct = punct ? `\u2060${punct}` : '';
    return `${gluedCore}${gluedPunct}${trailingWs}`;
  }

  // Case A: ends with CJK characters — glue the final semantic word(s) so at least 2 CJK chars
  // (up to 4 chars for a complete word like "亲密性" or "恰到好处") stay together on the last line.
  const segmenter = getZhWordSegmenter();
  if (!segmenter) {
    return glueTrailingCjkFallback(str);
  }

  const segments = Array.from(segmenter.segment(core)).map((s) => s.segment);
  if (segments.length === 0) return str;

  const lastSeg = segments[segments.length - 1];
  if (!PURE_CJK_RE.test(lastSeg)) {
    return glueTrailingCjkFallback(str);
  }

  let tailStartIdx = segments.length - 1;
  let cjkCount = Array.from(lastSeg).length;

  // If the final word is a single CJK char (e.g. "亲密" + "性"), pull preceding CJK word(s)
  // while keeping the glued tail compact (<= 4 CJK chars) to avoid wide gaps on narrow viewports.
  while (cjkCount < 2 && tailStartIdx > 0) {
    const prevSeg = segments[tailStartIdx - 1];
    if (!PURE_CJK_RE.test(prevSeg)) break;
    const prevLen = Array.from(prevSeg).length;
    if (cjkCount + prevLen <= 4) {
      tailStartIdx -= 1;
      cjkCount += prevLen;
    } else {
      // Preceding segment is long: only borrow its final character
      const prevChars = Array.from(prevSeg);
      const borrowed = prevChars.pop()!;
      segments[tailStartIdx - 1] = prevChars.join('');
      segments[tailStartIdx] = `${borrowed}${segments[tailStartIdx]}`;
      cjkCount += 1;
      break;
    }
  }

  if (cjkCount < 2) {
    return glueTrailingCjkFallback(str);
  }

  const prefix = segments.slice(0, tailStartIdx).join('');
  const tailText = segments.slice(tailStartIdx).join('');
  const tailChars = Array.from(tailText);

  // If a single word segment at the end is unusually long (> 4 CJK chars), only glue its final 2 chars
  let gluedTail: string;
  if (tailChars.length > 4) {
    const headPart = tailChars.slice(0, -2).join('');
    const endPart = joinWithWordJoiner(tailChars.slice(-2).join(''));
    gluedTail = `${headPart}${endPart}`;
  } else {
    gluedTail = joinWithWordJoiner(tailText);
  }

  const gluedPunct = punct ? `\u2060${punct}` : '';
  return `${prefix}${gluedTail}${gluedPunct}${trailingWs}`;
}

function protectHeadingCoreAndTail(str: string, glueTail: boolean): string {
  if (!str) return str;

  // Keep leading heading numbering (e.g. "1. ", "2) ") attached to the following word
  const normalized = str.replace(/^(\s*\d+[.)、])\s+/, '$1\u00A0');

  const trailingWsMatch = normalized.match(/(\s+)$/);
  const trailingWs = trailingWsMatch ? trailingWsMatch[1] : '';
  const body = trailingWs ? normalized.slice(0, -trailingWs.length) : normalized;
  if (!body) return normalized;

  const punctMatch = body.match(TRAILING_PUNCT_RE);
  const punct = punctMatch ? punctMatch[1] : '';
  const core = punct ? body.slice(0, -punct.length) : body;
  if (!core) return normalized;

  const segmenter = getZhWordSegmenter();
  if (!segmenter) {
    return glueTail ? glueTrailingCjkFallback(normalized) : normalized;
  }

  const segList = Array.from(segmenter.segment(core));
  if (segList.length === 0) return normalized;

  // Determine the trailing runt-guard window (if requested) before inserting any U+2060
  let tailStartIdx = segList.length;
  let mixedTailApplied = false;
  let coreForMixed = core;

  if (glueTail) {
    const mixedRe = /([\u4e00-\u9fff])\s+([A-Za-z0-9]{1,6})$/;
    if (mixedRe.test(core)) {
      mixedTailApplied = true;
      coreForMixed = core.replace(mixedRe, '$1\u00A0$2');
    } else {
      const lastSeg = segList[segList.length - 1].segment;
      if (PURE_CJK_RE.test(lastSeg)) {
        let startIdx = segList.length - 1;
        let cjkCount = Array.from(lastSeg).length;
        while (cjkCount < 2 && startIdx > 0) {
          const prevSeg = segList[startIdx - 1].segment;
          if (!PURE_CJK_RE.test(prevSeg)) break;
          const prevLen = Array.from(prevSeg).length;
          if (cjkCount + prevLen <= 4) {
            startIdx -= 1;
            cjkCount += prevLen;
          } else {
            break;
          }
        }
        if (cjkCount >= 2) {
          tailStartIdx = startIdx;
        }
      }
    }
  }

  if (mixedTailApplied) {
    // Re-segment prefix before the mixed tail so heading words stay protected
    const protectedMixed = Array.from(segmenter.segment(coreForMixed))
      .map(({ segment, isWordLike }) => {
        if (isWordLike && PURE_CJK_RE.test(segment)) {
          const len = Array.from(segment).length;
          if (len >= 2 && len <= 4) return joinWithWordJoiner(segment);
        }
        return segment;
      })
      .join('');
    const gluedPunct = punct ? `\u2060${punct}` : '';
    return `${protectedMixed}${gluedPunct}${trailingWs}`;
  }

  const out: string[] = [];
  for (let i = 0; i < tailStartIdx; i++) {
    const { segment, isWordLike } = segList[i];
    if (isWordLike && PURE_CJK_RE.test(segment)) {
      const len = Array.from(segment).length;
      if (len >= 2 && len <= 4) {
        out.push(joinWithWordJoiner(segment));
        continue;
      }
    }
    out.push(segment);
  }

  if (tailStartIdx < segList.length) {
    const tailText = segList
      .slice(tailStartIdx)
      .map((s) => s.segment)
      .join('');
    const tailChars = Array.from(tailText);
    if (tailChars.length > 4) {
      out.push(tailChars.slice(0, -2).join(''));
      out.push(joinWithWordJoiner(tailChars.slice(-2).join('')));
    } else {
      out.push(joinWithWordJoiner(tailText));
    }
    const gluedPunct = punct ? `\u2060${punct}` : '';
    return `${out.join('')}${gluedPunct}${trailingWs}`;
  }

  const joined = `${out.join('')}${punct}${trailingWs}`;
  return glueTail ? glueTrailingCjkFallback(joined) : joined;
}

/**
 * Public helper for raw heading strings rendered outside ReactMarkdown (e.g. BotanicalHeroBanner).
 */
export function formatEditorialHeadingText(text: string): string {
  if (!text) return text;
  return protectHeadingCoreAndTail(text, true);
}

function formatTextNodes(node: MdastNode) {
  if (node.type === 'link' || node.type === 'linkReference') return;
  if (node.type === 'text' && node.value) node.value = formatMarkdownText(node.value);
  node.children?.forEach(formatTextNodes);
}

function transformHighlightInChildren(children: MdastNode[]) {
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (['code', 'inlineCode', 'link', 'linkReference'].includes(child.type)) continue;

    if (child.type === 'text' && child.value && child.value.includes('==')) {
      const regex = /==([^=\n]+?)==/g;
      let match: RegExpExecArray | null;
      let lastIndex = 0;
      const replacements: MdastNode[] = [];

      while ((match = regex.exec(child.value)) !== null) {
        if (match.index > lastIndex) {
          replacements.push({
            type: 'text',
            value: child.value.slice(lastIndex, match.index),
          });
        }
        replacements.push({
          type: 'orcaMark',
          data: {
            hName: 'mark',
            hProperties: { className: ['orca-highlight'] },
          },
          children: [{ type: 'text', value: match[1] }],
        });
        lastIndex = regex.lastIndex;
      }

      if (replacements.length > 0) {
        if (lastIndex < child.value.length) {
          replacements.push({
            type: 'text',
            value: child.value.slice(lastIndex),
          });
        }
        children.splice(i, 1, ...replacements);
        i += replacements.length - 1;
        continue;
      }
    }

    if (child.children && child.children.length > 0) {
      transformHighlightInChildren(child.children);
    }
  }
}

function collectTextLeaves(node: MdastNode, out: MdastNode[] = []): MdastNode[] {
  if (node.type === 'code' || node.type === 'inlineCode') return out;
  if (node.type === 'text') {
    if (node.value && node.value.length > 0) {
      out.push(node);
    }
    return out;
  }
  if (node.children) {
    for (const c of node.children) {
      // Do not descend into nested sublists when guarding a listItem's own line
      if (c.type === 'list') continue;
      collectTextLeaves(c, out);
    }
  }
  return out;
}

function applyRuntGuardToBlock(block: MdastNode, isHeading = false) {
  const leaves = collectTextLeaves(block);
  if (leaves.length === 0) return;

  const lastIdx = leaves.length - 1;
  const lastLeaf = leaves[lastIdx];
  if (!lastLeaf.value) return;

  // If the final text node is pure closing punctuation right after **bold** or ==mark==
  // e.g. **生命状态**。 -> glue inside the preceding leaf AND glue punctuation to it
  if (CLOSING_PUNCT_RE.test(lastLeaf.value) && leaves.length >= 2) {
    if (isHeading) {
      for (let i = 0; i < lastIdx - 1; i++) {
        if (leaves[i].value) leaves[i].value = protectHeadingCoreAndTail(leaves[i].value!, false);
      }
    }
    lastLeaf.value = `\u2060${lastLeaf.value}`;
    const prevLeaf = leaves[lastIdx - 1];
    if (prevLeaf.value) {
      prevLeaf.value = isHeading
        ? protectHeadingCoreAndTail(prevLeaf.value, true)
        : glueTrailingCjkInString(prevLeaf.value);
    }
    return;
  }

  // If the final text node is a single CJK char (+ optional punct) right after inline formatting
  // e.g. **排版**学。 -> bind it to the end of the preceding leaf so it cannot drop alone
  if (SINGLE_CJK_WITH_PUNCT_RE.test(lastLeaf.value) && leaves.length >= 2) {
    if (isHeading) {
      for (let i = 0; i < lastIdx - 1; i++) {
        if (leaves[i].value) leaves[i].value = protectHeadingCoreAndTail(leaves[i].value!, false);
      }
    }
    const trimmedLast = lastLeaf.value.trimEnd();
    const ws = lastLeaf.value.slice(trimmedLast.length);
    const chars = Array.from(trimmedLast);
    const gluedLast = chars.length > 1 ? `${chars[0]}\u2060${chars.slice(1).join('')}` : chars[0];
    lastLeaf.value = `\u2060${gluedLast}${ws}`;
    const prevLeaf = leaves[lastIdx - 1];
    if (prevLeaf.value) {
      prevLeaf.value = isHeading
        ? protectHeadingCoreAndTail(prevLeaf.value, true)
        : glueTrailingCjkInString(prevLeaf.value);
    }
    return;
  }

  if (isHeading) {
    for (let i = 0; i < lastIdx; i++) {
      if (leaves[i].value) leaves[i].value = protectHeadingCoreAndTail(leaves[i].value!, false);
    }
    lastLeaf.value = protectHeadingCoreAndTail(lastLeaf.value, true);
  } else {
    lastLeaf.value = glueTrailingCjkInString(lastLeaf.value);
  }
}

function walkBlocks(node: MdastNode) {
  if (node.children) {
    transformHighlightInChildren(node.children);
    for (const child of node.children) {
      if (child.type === 'heading') {
        applyRuntGuardToBlock(child, true);
      } else if (child.type === 'paragraph') {
        applyRuntGuardToBlock(child, false);
      } else if (child.type === 'listItem') {
        // If listItem contains direct text/inline or paragraphs, guard each paragraph or item
        const hasParagraphChild = child.children?.some((c) => c.type === 'paragraph');
        if (!hasParagraphChild) {
          applyRuntGuardToBlock(child, false);
        }
        walkBlocks(child);
      } else {
        walkBlocks(child);
      }
    }
  }
}

export function remarkEditorialTypography() {
  return (tree: MdastNode) => {
    formatTextNodes(tree);
    walkBlocks(tree);
  };
}
