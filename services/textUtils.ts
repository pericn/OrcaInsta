/**
 * Removes citation markers like [cite_start] and [cite: 63]
 * while preserving the text inside.
 */
export const cleanCitations = (text: string): string => {
  return text
    .replace(/\[cite_start\]\s*/g, '')
    .replace(/\[cite:\s*\d+\]/g, '');
};

/**
 * Escapes HTML special characters for safe DOM measurement.
 */
export const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Safely adds subtle spacing between CJK characters and Latin/numeric/percent tokens
 * without touching fenced code blocks, inline code, URLs, markdown link targets,
 * or pagination markers. Intended for non-destructive render-time formatting.
 */
export const insertSpaceInMarkdown = (text: string): string => {
  if (!text) return text;

  const fencedParts = text.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~)/g);

  return fencedParts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;

      const protectedTokens: string[] = [];
      const masked = part.replace(
        /(`[^`\n]+`|>>--->>|<<---<<|\]\([^)\n]+\)|https?:\/\/[^\s)]+)/g,
        (match) => {
          const token = `\uE000${protectedTokens.length}\uE001`;
          protectedTokens.push(match);
          return token;
        }
      );

      const spaced = masked
        .replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2')
        .replace(/([A-Za-z0-9%°])([\u4e00-\u9fff])/g, '$1 $2');

      return spaced.replace(/\uE000(\d+)\uE001/g, (_, i) => protectedTokens[Number(i)] ?? '');
    })
    .join('');
};

/**
 * Generates a sanitized base filename (without extension): Title_YYMMDD
 */
export const generateBaseFileName = (content: string): string => {
  const titleMatch = content.match(/^#\s+(.+)$/m);
  let title = 'OrcaInsta';

  if (titleMatch && titleMatch[1]) {
    const cleaned = titleMatch[1]
      .replace(/[*_`~=[\]()]/g, '')
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40)
      .replace(/\.+$/, '')
      .trim();

    if (cleaned) {
      title = cleaned;
    }
  }

  const now = new Date();
  const yy = now.getFullYear().toString().slice(-2);
  const mm = (now.getMonth() + 1).toString().padStart(2, '0');
  const dd = now.getDate().toString().padStart(2, '0');
  return `${title}_${yy}${mm}${dd}`;
};

/**
 * Generates a full filename with optional extension.
 */
export const generateFileName = (content: string, extension: string): string => {
  const base = generateBaseFileName(content);
  const ext = extension.replace(/^\./, '').trim();
  return ext ? `${base}.${ext}` : base;
};

/**
 * Robust text clipboard copy with fallback for iOS Safari & non-HTTPS contexts.
 */
export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (!text) return false;

  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
};
