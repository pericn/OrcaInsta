import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';

export const PAGE_BREAK = '>>--->>';
export const COMPRESS = '<<---<<';

const parser = unified().use(remarkParse).use(remarkGfm);
type MarkdownNode = {
  type: string;
  position?: ReturnType<typeof parser.parse>['position'];
  children?: MarkdownNode[];
};
type SourceRange = { start: number; end: number };
type LayoutMarker = SourceRange & { value: typeof PAGE_BREAK | typeof COMPRESS };

function protectedRanges(node: MarkdownNode, ranges: SourceRange[]) {
  if (
    ['code', 'inlineCode', 'definition', 'html', 'image', 'link'].includes(node.type) &&
    node.position?.start.offset !== undefined && node.position.end.offset !== undefined
  ) {
    ranges.push({ start: node.position.start.offset, end: node.position.end.offset });
  } else if (node.children) {
    for (const child of node.children) protectedRanges(child, ranges);
  }
}

export function findLayoutMarkers(text: string): LayoutMarker[] {
  const matches = Array.from(text.matchAll(/>>--->>|<<---<</g));
  if (matches.length === 0) return [];

  const ranges: SourceRange[] = [];
  protectedRanges(parser.parse(text), ranges);
  let rangeIndex = 0;
  const markers: LayoutMarker[] = [];

  for (const match of matches) {
    const start = match.index;
    while (ranges[rangeIndex]?.end <= start) rangeIndex++;
    if (ranges[rangeIndex]?.start <= start) continue;

    let escapeStart = start;
    while (escapeStart > 0 && text[escapeStart - 1] === '\\') escapeStart--;
    if ((start - escapeStart) % 2 === 1) continue;

    const value = match[0] as LayoutMarker['value'];
    markers.push({ start, end: start + value.length, value });
  }

  return markers;
}

export function removeLayoutMarkers(text: string, markers = findLayoutMarkers(text)): string {
  let result = '';
  let start = 0;
  for (const marker of markers) {
    result += text.slice(start, marker.start);
    start = marker.end;
  }
  return result + text.slice(start);
}

export function splitMarkdownBlocks(text: string): { blocks: string[]; definitions: string } {
  const blocks: string[] = [];
  const definitions: string[] = [];

  for (const node of parser.parse(text).children) {
    if (!node.position) continue;
    // Start at the beginning of the line to keep the indentation of code blocks.
    const start = text.lastIndexOf('\n', (node.position.start.offset ?? 0) - 1) + 1;
    const source = text.slice(start, node.position.end.offset);
    if (node.type === 'definition' || node.type === 'footnoteDefinition') {
      definitions.push(source);
    } else {
      blocks.push(node.type === 'thematicBreak' ? '---' : source);
    }
  }

  return { blocks, definitions: definitions.join('\n\n') };
}

export function isSplittableProse(text: string): boolean {
  const [node, next] = parser.parse(text).children;
  return !next && node?.type === 'paragraph' &&
    node.children.every((child) => child.type === 'text' || child.type === 'break') &&
    !/[\[\]=]/.test(text);
}

export function getHeadingLevel(text: string): number | undefined {
  const atx = text.match(/^ {0,3}(#{1,6})(?:[ \t]|$)/);
  if (atx) return atx[1].length;
  if (!/\n {0,3}(?:=+|-+)[ \t]*$/.test(text)) return undefined;
  const [node] = parser.parse(text).children;
  return node?.type === 'heading' ? node.depth : undefined;
}
