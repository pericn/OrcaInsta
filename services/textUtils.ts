/**
 * Formats parsed prose without modifying Markdown syntax or code.
 */
export const formatMarkdownText = (text: string): string => {
  return text
    .replace(/\[cite_start\]\s*/g, '')
    .replace(/\[cite:\s*\d+\]/g, '')
    .replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1 $2')
    .replace(/([A-Za-z0-9%°])([\u4e00-\u9fff])/g, '$1 $2');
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
