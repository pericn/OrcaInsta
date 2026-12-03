// Local storage service for OrcaInsta
import {
  PreviewMode,
  TypographyConfig,
  LayoutDensity,
  FontStyleChoice,
  FrameStyleChoice,
} from '../types';

export interface StoredData {
  version: string;
  timestamp: number;
  markdown: string;
  themeId: string;
  previewMode?: PreviewMode;
  typography: TypographyConfig;
}

const STORAGE_KEY = 'orca-insta-data';
const CURRENT_VERSION = '2.1.0';

const safeLocalStorage = {
  get: (key: string): string | null => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },
  remove: (key: string): boolean => {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};

export function normalizeLegacyThemeId(rawId?: string): string {
  if (!rawId) return 'print';
  switch (rawId) {
    case 'vintage-press':
    case 'paper':
      return 'print';
    case 'simple-light':
      return 'minimal';
    case 'forest':
      return 'botanical';
    case 'simple-dark':
    case 'sunset-warm':
    case 'gradient-purple':
      return 'night-cold';
    default:
      return rawId;
  }
}

export function normalizeLegacyDensity(raw?: string): LayoutDensity {
  switch (raw) {
    case 'compact':
    case 'tight':
      return 'compact';
    case 'balanced':
    case 'normal':
    case 'relaxed':
      return 'balanced';
    case 'airy':
    case 'loose':
    default:
      return 'airy';
  }
}

function normalizeFontStyle(raw?: string): FontStyleChoice {
  if (raw === 'sans' || raw === 'serif' || raw === 'auto') return raw;
  return 'auto';
}

function normalizeFrameStyle(raw?: string): FrameStyleChoice {
  if (raw === 'none' || raw === 'single' || raw === 'double') return raw;
  return 'single';
}

function createDefaultData(): StoredData {
  return {
    version: CURRENT_VERSION,
    timestamp: Date.now(),
    markdown: '',
    themeId: 'print',
    previewMode: 'long',
    typography: {
      fontSize: 'base',
      lineHeight: 'airy',
      fontStyle: 'auto',
      frameStyle: 'single',
      enableMotifs: true,
      showPageNumbers: true,
      customFooter: '',
    },
  };
}

function migrateData(oldData: any): StoredData {
  if (!oldData || typeof oldData !== 'object') {
    return createDefaultData();
  }

  const rawFontSize = oldData.typography?.fontSize;
  const validFontSize =
    rawFontSize === 'sm' || rawFontSize === 'base' || rawFontSize === 'lg' || rawFontSize === 'xl'
      ? rawFontSize
      : 'base';

  return {
    version: CURRENT_VERSION,
    timestamp: oldData.timestamp || Date.now(),
    markdown: typeof oldData.markdown === 'string' ? oldData.markdown : '',
    themeId: normalizeLegacyThemeId(typeof oldData.themeId === 'string' ? oldData.themeId : 'print'),
    previewMode: oldData.previewMode === 'xh' ? 'xh' : 'long',
    typography: {
      fontSize: validFontSize,
      lineHeight: normalizeLegacyDensity(oldData.typography?.lineHeight),
      fontStyle: normalizeFontStyle(oldData.typography?.fontStyle),
      frameStyle: normalizeFrameStyle(oldData.typography?.frameStyle),
      enableMotifs:
        typeof oldData.typography?.enableMotifs === 'boolean'
          ? oldData.typography.enableMotifs
          : true,
      showPageNumbers:
        typeof oldData.typography?.showPageNumbers === 'boolean'
          ? oldData.typography.showPageNumbers
          : true,
      customFooter:
        typeof oldData.typography?.customFooter === 'string'
          ? oldData.typography.customFooter
          : '',
    },
  };
}

export class StorageService {
  private static debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private static cachedData: StoredData | null = null;
  private static readonly SAVE_DELAY = 600;

  static loadData(): StoredData | null {
    try {
      const stored = safeLocalStorage.get(STORAGE_KEY);
      if (!stored) return null;
      const migrated = migrateData(JSON.parse(stored));
      this.cachedData = migrated;
      return migrated;
    } catch (error) {
      console.warn('Failed to load stored data:', error);
      return null;
    }
  }

  static saveData(data: Partial<StoredData>): boolean {
    try {
      const currentData = this.cachedData || this.loadData() || createDefaultData();
      const updatedData: StoredData = {
        ...currentData,
        ...data,
        timestamp: Date.now(),
      };
      this.cachedData = updatedData;
      return safeLocalStorage.set(STORAGE_KEY, JSON.stringify(updatedData));
    } catch (error) {
      console.warn('Failed to save data:', error);
      return false;
    }
  }

  static autoSave(data: Partial<StoredData>, onError?: () => void): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      const ok = this.saveData(data);
      if (!ok && onError) {
        onError();
      }
    }, this.SAVE_DELAY);
  }

  static saveMarkdown(markdown: string): boolean {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    return this.saveData({ markdown });
  }

  static clearData(): boolean {
    this.cachedData = null;
    return safeLocalStorage.remove(STORAGE_KEY);
  }
}
