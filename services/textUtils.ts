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

function applySpacingToProseSegment(segment: string): string {
  if (!segment) return segment;
  const protectedTokens: string[] = [];
  const masked = segment.replace(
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
}

/**
 * Safely adds subtle spacing between CJK characters and Latin/numeric/percent tokens
 * without touching fenced code blocks, inline code, URLs, markdown link targets,
 * or pagination markers. Uses a linear O(n) line scanner to prevent regex backtracking.
 */
export const insertSpaceInMarkdown = (text: string): string => {
  if (!text) return text;

  const lines = text.split('\n');
  const out: string[] = [];
  let proseBuffer: string[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  const flushProse = () => {
    if (proseBuffer.length > 0) {
      out.push(applySpacingToProseSegment(proseBuffer.join('\n')));
      proseBuffer = [];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trimStart();

    if (!inFence) {
      const openMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (openMatch) {
        flushProse();
        inFence = true;
        fenceChar = openMatch[1][0];
        fenceLen = openMatch[1].length;
        out.push(line);
        continue;
      }
      proseBuffer.push(line);
    } else {
      out.push(line);
      if (
        trimmed.startsWith(fenceChar.repeat(fenceLen)) &&
        trimmed.slice(fenceLen).replace(new RegExp(`^${fenceChar}*`), '').trim() === ''
      ) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
    }
  }

  flushProse();
  return out.join('\n');
};

const WINDOWS_RESERVED_NAME_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

/**
 * Generates a sanitized base filename (without extension): Title_YYMMDD
 */
export const generateBaseFileName = (content: string): string => {
  const titleMatch = content.match(/^#\s+(.+)$/m);
  let title = 'OrcaInsta';

  if (titleMatch && titleMatch[1]) {
    const cleaned = titleMatch[1]
      .replace(/[\x00-\x1f\x7f]/g, '')
      .replace(/[*_`~=[\]()]/g, '')
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, '')
      .slice(0, 40)
      .replace(/\.+$/, '')
      .trim();

    if (cleaned && !WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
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
