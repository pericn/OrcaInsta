/**
 * Custom remark AST plugin for OrcaInsta:
 * 1) Parses ==highlight== inline syntax into <mark class="orca-highlight"> safely
 *    (ignoring code blocks, inline code, links, and raw URLs).
 * 2) Applies CJK Runt Guard (防段尾/标题尾/列表尾孤字粘连):
 *    Inserts U+2060 (WORD JOINER) across the final 2-3 CJK characters and closing punctuation
 *    at the end of every paragraph, heading, and list item—even across trailing **bold** spans—
 *    eliminating single-character orphan lines in both live preview and exported PNG/PDF.
 */

interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  data?: Record<string, any>;
}

const CLOSING_PUNCT_RE = /^[。！？；：”’）》」』】、，.!?;:)\]]+\s*$/;

function transformHighlightInChildren(children: MdastNode[]) {
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.type === 'code' || child.type === 'inlineCode') continue;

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

function glueTrailingCjkInString(str: string): string {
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

function applyRuntGuardToBlock(block: MdastNode) {
  const leaves = collectTextLeaves(block);
  if (leaves.length === 0) return;

  const lastLeaf = leaves[leaves.length - 1];
  if (!lastLeaf.value) return;

  // If the final text node is pure closing punctuation right after **bold** or ==mark==
  // e.g. **生命状态**。 -> glue inside the preceding leaf AND glue punctuation to it
  if (CLOSING_PUNCT_RE.test(lastLeaf.value) && leaves.length >= 2) {
    lastLeaf.value = `\u2060${lastLeaf.value}`;
    const prevLeaf = leaves[leaves.length - 2];
    if (prevLeaf.value) {
      prevLeaf.value = glueTrailingCjkInString(prevLeaf.value);
    }
    return;
  }

  lastLeaf.value = glueTrailingCjkInString(lastLeaf.value);
}

function walkBlocks(node: MdastNode) {
  if (node.children) {
    transformHighlightInChildren(node.children);
    for (const child of node.children) {
      if (child.type === 'paragraph' || child.type === 'heading') {
        applyRuntGuardToBlock(child);
      } else if (child.type === 'listItem') {
        // If listItem contains direct text/inline or paragraphs, guard each paragraph or item
        const hasParagraphChild = child.children?.some((c) => c.type === 'paragraph');
        if (!hasParagraphChild) {
          applyRuntGuardToBlock(child);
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
    walkBlocks(tree);
  };
}
