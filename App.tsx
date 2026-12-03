import React, { useState, useRef, useCallback, useEffect, useDeferredValue, Suspense, lazy } from 'react';
import { Share2, Download as DownloadIcon, Scissors, AlertTriangle, X } from 'lucide-react';
import Toolbar from './components/Toolbar';
import PreviewCard, {
  LONG_TARGET_WIDTH,
  LONG_SAFE_MAX_HEIGHT,
  LONG_SPLIT_MIN_HEIGHT,
  LONG_SPLIT_MAX_HEIGHT,
  XH_TARGET_WIDTH,
  XH_TARGET_HEIGHT,
  LongCardLayout,
  LongSplitRangePx,
} from './components/PreviewCard';
import { BottomBar } from './components/BottomBar';
import { EditorToolbar } from './components/EditorToolbar';
import { KeyboardAccessoryBar } from './components/KeyboardAccessoryBar';
import { ClearConfirmModal } from './components/ClearConfirmModal';
import {
  OnboardingModal,
  detectBrowserEnvironment,
  BeforeInstallPromptEvent,
} from './components/OnboardingModal';
import { PreviewStyleBar } from './components/PreviewStyleBar';
import { Toast, ToastType } from './components/Toast';
import { DEFAULT_MARKDOWN, THEMES, TYPOGRAPHY_CONFIGS } from './constants';
import { generateBaseFileName, generateFileName } from './services/textUtils';
import { extractMarkdownFromAIResponse } from './services/promptService';
import { waitForMarkdownImages } from './services/markdownImages';
import { COMPRESS, PAGE_BREAK, findLayoutMarkers, removeLayoutMarkers } from './services/markdownLayout';
import { StorageService, normalizeLegacyThemeId } from './services/storageService';
import {
  EXPORT_NODE_FILTER,
  isMobileDevice,
  renderNodeToPngBlob,
} from './services/exportEngine';
import { PreviewMode, ExportAction, ThemeConfig, TypographyConfig } from './types';
import { useViewport } from './hooks/useViewportHeight';

const PromptAssistantModal = lazy(() =>
  import('./components/PromptAssistantModal').then((m) => ({ default: m.PromptAssistantModal }))
);

const MAX_MARKDOWN_LENGTH = 200_000;
const ONBOARDING_STORAGE_KEY = 'orca-insta-onboarding-seen-v1';

interface ExportJob {
  type: Exclude<ExportAction, null>;
  id: number;
  markdown: string;
  theme: ThemeConfig;
  typography: TypographyConfig;
  previewCanvasWidth: number;
  longCardLayout?: LongCardLayout;
  forceSingle?: boolean;
  splitRangePx?: LongSplitRangePx;
}

interface LongSplitPromptState {
  exportedHeight: number;
  job: ExportJob;
}

interface ReadyImageBundle {
  title: string;
  subtitle: string;
  zipBlob: Blob;
  zipFilename: string;
  files: File[];
}

interface ReadySingleImage {
  blob: Blob;
  previewUrl: string;
  filename: string;
  width: number;
  height: number;
  wasDownscaled: boolean;
  canShareFile: boolean;
  file: File;
}

interface ToastState {
  id: number;
  message: string;
  type: ToastType;
}

function resolveSavedThemeIndex(themeId?: string): number {
  const migratedId = normalizeLegacyThemeId(themeId);
  const idx = THEMES.findIndex((t) => t.id === migratedId);
  return idx !== -1 ? idx : 0;
}

function isLegacySampleMarkdown(text: string): boolean {
  return (
    (text.startsWith('# OrcaInsta 排版指南') && text.includes('「旧印」')) ||
    (text.startsWith('# 城市与山野的阅读提案') && text.includes('试试切换上方六款主题'))
  );
}

function getInitialAppState() {
  const saved = StorageService.loadData();
  if (!saved) {
    return {
      markdown: DEFAULT_MARKDOWN,
      themeIndex: 0,
      typography: TYPOGRAPHY_CONFIGS.base,
      previewMode: 'long' as PreviewMode,
    };
  }

  const resolvedMarkdown =
    !saved.markdown || isLegacySampleMarkdown(saved.markdown) ? DEFAULT_MARKDOWN : saved.markdown;

  return {
    markdown: resolvedMarkdown,
    themeIndex: resolveSavedThemeIndex(saved.themeId),
    typography: {
      fontSize: saved.typography?.fontSize || 'base',
      lineHeight: saved.typography?.lineHeight || 'airy',
      fontStyle: saved.typography?.fontStyle || 'auto',
      frameStyle: saved.typography?.frameStyle || 'single',
      enableMotifs:
        typeof saved.typography?.enableMotifs === 'boolean'
          ? saved.typography.enableMotifs
          : true,
      showPageNumbers:
        typeof saved.typography?.showPageNumbers === 'boolean'
          ? saved.typography.showPageNumbers
          : true,
      customFooter: saved.typography?.customFooter || '',
    } as TypographyConfig,
    previewMode: (saved.previewMode === 'xh' ? 'xh' : 'long') as PreviewMode,
  };
}

function triggerDownload(href: string, filename: string, revokeAfter = false) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = href;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (revokeAfter) {
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
}

function App() {
  const initial = useRef(getInitialAppState()).current;

  const [markdown, setMarkdown] = useState<string>(initial.markdown);
  const [themeIndex, setThemeIndex] = useState<number>(initial.themeIndex);
  const [typography, setTypography] = useState<TypographyConfig>(initial.typography);
  const [previewMode, setPreviewMode] = useState<PreviewMode>(initial.previewMode);

  const [activeMobileTab, setActiveMobileTab] = useState<'editor' | 'preview'>('preview');
  const [isPromptModalOpen, setIsPromptModalOpen] = useState(false);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<string | null>(null);
  const [isEditorFocused, setIsEditorFocused] = useState(false);

  const [browserEnv] = useState(() => detectBrowserEnvironment());
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const env = detectBrowserEnvironment();
    if (env.isStandalone || !env.isMobile) return false;
    try {
      return !localStorage.getItem(ONBOARDING_STORAGE_KEY);
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleCloseOnboarding = useCallback(() => {
    setIsOnboardingOpen(false);
    setActiveMobileTab('preview');
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastIdRef = useRef(0);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, type });
  }, []);

  const updateProgressToast = useCallback((message: string) => {
    setToast((curr) => {
      if (curr && curr.type === 'info') {
        return { ...curr, message };
      }
      toastIdRef.current += 1;
      return { id: toastIdRef.current, message, type: 'info' };
    });
  }, []);

  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [longSplitPrompt, setLongSplitPrompt] = useState<LongSplitPromptState | null>(null);
  const [readyBundle, setReadyBundle] = useState<ReadyImageBundle | null>(null);
  const [readySingleImage, setReadySingleImage] = useState<ReadySingleImage | null>(null);
  const exportJobIdRef = useRef(0);
  const exportStageRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const closeReadySingleImage = useCallback(() => {
    setReadySingleImage((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      setReadySingleImage((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewUrl);
        return null;
      });
    };
  }, []);

  const viewport = useViewport();
  const isKeyboardOpen = viewport.isKeyboardOpen;
  const currentTheme = THEMES[themeIndex] || THEMES[0];
  const deferredMarkdown = useDeferredValue(markdown);
  const storageWarnedRef = useRef(false);

  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopViewport(e.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isPreviewVisible = isDesktopViewport || activeMobileTab === 'preview';

  const handleMarkdownChange = useCallback(
    (next: string) => {
      if (next.length > MAX_MARKDOWN_LENGTH) {
        setMarkdown(next.slice(0, MAX_MARKDOWN_LENGTH));
        showToast(
          `内容超过安全上限（${(MAX_MARKDOWN_LENGTH / 10000).toFixed(0)} 万字），已自动截断以防页面卡顿`,
          'info'
        );
        return;
      }
      setMarkdown(next);
    },
    [showToast]
  );

  useEffect(() => {
    if (!longSplitPrompt && !readyBundle && !readySingleImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLongSplitPrompt(null);
        setReadyBundle(null);
        closeReadySingleImage();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [longSplitPrompt, readyBundle, readySingleImage, closeReadySingleImage]);

  useEffect(() => {
    StorageService.autoSave(
      {
        markdown,
        themeId: currentTheme.id,
        previewMode,
        typography,
      },
      () => {
        if (!storageWarnedRef.current) {
          storageWarnedRef.current = true;
          showToast('本地存储空间已满或处于隐私模式，暂无法自动保存草稿，请注意及时导出', 'error');
        }
      }
    );
  }, [markdown, currentTheme.id, previewMode, typography, showToast]);

  const handleClearAndPaste = useCallback(async () => {
    const prevMarkdown = markdown;
    if (prevMarkdown.trim()) {
      setUndoSnapshot(prevMarkdown);
    }
    setIsClearModalOpen(false);

    let pastedText = '';
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        pastedText = (await navigator.clipboard.readText()) || '';
      } catch {
        pastedText = '';
      }
    }

    if (pastedText.trim()) {
      const cleaned = extractMarkdownFromAIResponse(pastedText);
      const nextText = cleaned.markdown || pastedText;
      setMarkdown(nextText);
      StorageService.saveMarkdown(nextText);
      showToast(
        cleaned.strippedCodeFence
          ? '已清空并粘贴新内容（已自动去除外层代码块标记）'
          : '已清空并粘贴剪贴板内容（可点击「撤销」恢复）',
        'success'
      );
      return;
    }

    setMarkdown('');
    StorageService.saveMarkdown('');
    showToast('已清空正文，请直接长按粘贴新内容', 'info');
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [markdown, showToast]);

  const handleLoadSample = useCallback(() => {
    if (markdown.trim() && markdown !== DEFAULT_MARKDOWN) {
      setUndoSnapshot(markdown);
    }
    setMarkdown(DEFAULT_MARKDOWN);
    setActiveMobileTab('preview');
    showToast('已加载示例文档（进入编辑页可点击「撤销」恢复）', 'info');
  }, [markdown, showToast]);

  const handleUndo = useCallback(() => {
    if (undoSnapshot === null) return;
    setMarkdown(undoSnapshot);
    setUndoSnapshot(null);
    StorageService.saveMarkdown(undoSnapshot);
    showToast('已恢复此前内容', 'info');
  }, [undoSnapshot, showToast]);

  const insertMarkerAtCursor = useCallback(
    (marker: string, label: string) => {
      const textarea = textareaRef.current;
      if (!textarea) {
        const next = markdown ? `${markdown.trimEnd()}\n\n${marker}\n\n` : `${marker}\n`;
        handleMarkdownChange(next);
        showToast(`已插入${label} ${marker}`, 'info');
        return;
      }

      const start = textarea.selectionStart ?? markdown.length;
      const end = textarea.selectionEnd ?? markdown.length;
      const before = markdown.substring(0, start);
      const after = markdown.substring(end);

      // Ensure clean blank-line separation around standalone block markers without extra blank lines
      let prefix = '';
      if (before.length > 0) {
        if (before.endsWith('\n\n')) prefix = '';
        else if (before.endsWith('\n')) prefix = '\n';
        else prefix = '\n\n';
      }

      let suffix = '';
      if (after.length > 0) {
        if (after.startsWith('\n\n')) suffix = '';
        else if (after.startsWith('\n')) suffix = '\n';
        else suffix = '\n\n';
      } else {
        suffix = '\n\n';
      }

      const insertion = `${prefix}${marker}${suffix}`;
      const nextCursorPos = before.length + insertion.length;

      textarea.focus();
      textarea.setSelectionRange(start, end);

      let insertedNatively = false;
      try {
        insertedNatively = document.execCommand('insertText', false, insertion);
      } catch {
        insertedNatively = false;
      }

      if (!insertedNatively) {
        handleMarkdownChange(before + insertion + after);
        requestAnimationFrame(() => {
          if (textareaRef.current) {
            textareaRef.current.focus();
            textareaRef.current.setSelectionRange(nextCursorPos, nextCursorPos);
          }
        });
      }

      showToast(`已插入${label} ${marker}`, 'info');
    },
    [markdown, handleMarkdownChange, showToast]
  );

  const handleEditorKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key !== 'Tab') return;
      e.preventDefault();

      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = markdown;
      const INDENT = '  ';

      if (e.shiftKey) {
        const lineStart = value.lastIndexOf('\n', start - 1) + 1;
        const selectedRegion = value.slice(lineStart, end);
        const lines = selectedRegion.split('\n');
        let removedFirst = 0;
        let removedTotal = 0;
        const nextLines = lines.map((line, idx) => {
          if (line.startsWith(INDENT)) {
            if (idx === 0) removedFirst = INDENT.length;
            removedTotal += INDENT.length;
            return line.slice(INDENT.length);
          }
          if (line.startsWith('\t') || line.startsWith(' ')) {
            if (idx === 0) removedFirst = 1;
            removedTotal += 1;
            return line.slice(1);
          }
          return line;
        });

        if (removedTotal === 0 && start === end) {
          // Support outdenting spaces right after blockquote prefix (e.g. `>>  `) or before caret
          const beforeCaret = value.slice(lineStart, start);
          const removeLen = beforeCaret.endsWith(INDENT)
            ? INDENT.length
            : beforeCaret.endsWith('\t') || beforeCaret.endsWith(' ')
              ? 1
              : 0;
          if (removeLen === 0) return;
          const nextValue = value.slice(0, start - removeLen) + value.slice(end);
          const nextPos = start - removeLen;
          handleMarkdownChange(nextValue);
          requestAnimationFrame(() => {
            textarea.setSelectionRange(nextPos, nextPos);
          });
          return;
        }
        if (removedTotal === 0) return;

        const nextValue = value.slice(0, lineStart) + nextLines.join('\n') + value.slice(end);
        const nextStart = Math.max(lineStart, start - removedFirst);
        const nextEnd = Math.max(nextStart, end - removedTotal);
        handleMarkdownChange(nextValue);
        requestAnimationFrame(() => {
          textarea.setSelectionRange(nextStart, nextEnd);
        });
        return;
      }

      if (start === end) {
        let insertedNatively = false;
        try {
          insertedNatively = document.execCommand('insertText', false, INDENT);
        } catch {
          insertedNatively = false;
        }
        if (!insertedNatively) {
          const nextValue = value.slice(0, start) + INDENT + value.slice(end);
          const nextPos = start + INDENT.length;
          handleMarkdownChange(nextValue);
          requestAnimationFrame(() => {
            textarea.setSelectionRange(nextPos, nextPos);
          });
        }
        return;
      }

      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const selectedRegion = value.slice(lineStart, end);
      const lines = selectedRegion.split('\n');
      const indented = lines.map((line) => INDENT + line).join('\n');
      const nextValue = value.slice(0, lineStart) + indented + value.slice(end);
      const nextStart = start + INDENT.length;
      const nextEnd = end + INDENT.length * lines.length;
      handleMarkdownChange(nextValue);
      requestAnimationFrame(() => {
        textarea.setSelectionRange(nextStart, nextEnd);
      });
    },
    [markdown, handleMarkdownChange]
  );

  const handleInsertPageBreak = useCallback(() => {
    insertMarkerAtCursor(PAGE_BREAK, '分页符');
  }, [insertMarkerAtCursor]);

  const handleInsertCompress = useCallback(() => {
    insertMarkerAtCursor(COMPRESS, '压缩符');
  }, [insertMarkerAtCursor]);

  const handleClearMarkers = useCallback(() => {
    const cleaned = removeLayoutMarkers(markdown);
    if (cleaned !== markdown) {
      setUndoSnapshot(markdown);
      setMarkdown(cleaned);
      showToast('已清除文中全部分页与压缩标记', 'info');
    } else {
      showToast('正文中没有分页或压缩标记', 'info');
    }
  }, [markdown, showToast]);

  const handleThemeChange = useCallback((themeId: string) => {
    const idx = THEMES.findIndex((t) => t.id === themeId);
    if (idx !== -1) {
      setThemeIndex(idx);
    }
  }, []);

  const startExportJob = useCallback(
    (
      type: Exclude<ExportAction, null>,
      previousLongJob?: ExportJob
    ) => {
      if (exportJob) return;
      const sourceMarkdown = previousLongJob?.markdown ?? markdown;
      if (!sourceMarkdown.trim()) {
        showToast('内容为空，请先输入文字后再导出', 'info');
        return;
      }
      exportJobIdRef.current += 1;
      const forceSingle = type === 'long' && Boolean(previousLongJob);
      setExportJob({
        type,
        id: exportJobIdRef.current,
        markdown: sourceMarkdown,
        theme: previousLongJob?.theme ?? currentTheme,
        typography: previousLongJob?.typography ?? typography,
        previewCanvasWidth:
          previousLongJob?.previewCanvasWidth ?? previewCanvasRef.current?.getBoundingClientRect().width ?? 0,
        longCardLayout: previousLongJob?.longCardLayout,
        forceSingle,
        splitRangePx:
          type === 'long-split'
            ? {
                minPx: LONG_SPLIT_MIN_HEIGHT,
                maxPx: LONG_SPLIT_MAX_HEIGHT,
              }
            : undefined,
      });

      if (type === 'xh') {
        showToast('正在生成 3:4 分页卡片...', 'info');
      } else if (type === 'long-split') {
        showToast('正在生成智能分页长图...', 'info');
      } else if (type === 'pdf') {
        showToast('正在生成 A4 PDF...', 'info');
      } else if (type === 'copy') {
        showToast('正在生成图片并复制...', 'info');
      } else if (forceSingle) {
        showToast('正在生成整张长图...', 'info');
      }
    },
    [currentTheme, exportJob, markdown, showToast, typography]
  );

  const deliverSingleImage = useCallback(
    (
      blob: Blob,
      filename: string,
      meta: { width: number; height: number; wasDownscaled: boolean },
      desktopSuccessToast?: string
    ) => {
      if (!isMobileDevice()) {
        const blobUrl = URL.createObjectURL(blob);
        triggerDownload(blobUrl, filename, true);
        if (desktopSuccessToast) {
          showToast(desktopSuccessToast, 'success');
        } else if (meta.wasDownscaled) {
          showToast(
            `高清长图已保存（已自动适配为 ${meta.width} × ${meta.height.toLocaleString()} px）`,
            'success'
          );
        } else {
          showToast('高清长图已保存！', 'success');
        }
        return;
      }

      const previewUrl = URL.createObjectURL(blob);
      const file = new File([blob], filename, { type: 'image/png' });

      let canShareFile = false;
      try {
        canShareFile =
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [file] });
      } catch {
        canShareFile = false;
      }

      setReadySingleImage((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewUrl);
        return {
          blob,
          previewUrl,
          filename,
          width: meta.width,
          height: meta.height,
          wasDownscaled: meta.wasDownscaled,
          canShareFile,
          file,
        };
      });
      showToast('长图已生成，可存入相册或长按保存', 'success');
    },
    [showToast]
  );

  const deliverImageBundle = useCallback(
    async (
      items: { filename: string; blob: Blob }[],
      baseName: string,
      zipFilename: string,
      successToast: string,
      bundleTitle: string,
      bundleSubtitle: string
    ) => {
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const imgFolder = zip.folder(baseName) || zip;
      for (const item of items) {
        imgFolder.file(item.filename, item.blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });

      const isMobile = isMobileDevice();
      const files = items.map((it) => new File([it.blob], it.filename, { type: 'image/png' }));

      let canShareFiles = false;
      try {
        canShareFiles =
          isMobile &&
          typeof navigator !== 'undefined' &&
          typeof navigator.share === 'function' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files });
      } catch {
        canShareFiles = false;
      }

      if (canShareFiles) {
        setReadyBundle({
          title: bundleTitle,
          subtitle: bundleSubtitle,
          zipBlob,
          zipFilename,
          files,
        });
        return;
      }

      const blobUrl = URL.createObjectURL(zipBlob);
      triggerDownload(blobUrl, zipFilename, true);
      showToast(successToast, 'success');
    },
    [showToast]
  );

  useEffect(() => {
    if (!exportJob || exportJob.type === 'xh' || exportJob.type === 'long-split') return;

    let cancelled = false;

    const runExport = async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => {}),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      }
      if (cancelled) return;

      const stage = exportStageRef.current;
      const contentDiv = stage?.querySelector<HTMLElement>('[data-export-card="long"]');
      const contentBody = contentDiv?.querySelector<HTMLElement>('[data-long-card-content]');

      if (!contentDiv || !contentBody || contentDiv.offsetWidth === 0) {
        showToast('导出画布准备失败，请重试', 'error');
        setExportJob(null);
        return;
      }

      try {
        await waitForMarkdownImages(contentDiv);
        if (cancelled) return;

        if (exportJob.type === 'long') {
          const { offsetWidth, offsetHeight } = contentDiv;
          const targetWidth = LONG_TARGET_WIDTH;
          const scale = targetWidth / offsetWidth;
          const exportedHeight = Math.round(offsetHeight * scale);

          if (exportedHeight > LONG_SPLIT_MAX_HEIGHT && !exportJob.forceSingle) {
            const padding = getComputedStyle(contentBody).padding;
            setLongSplitPrompt({
              exportedHeight,
              job: { ...exportJob, longCardLayout: { width: offsetWidth, padding } },
            });
            return;
          }

          if (!exportJob.forceSingle) {
            updateProgressToast('正在生成高清长图...');
          }

          const rendered = await renderNodeToPngBlob(contentDiv, {
            targetWidth,
            targetHeight: exportedHeight,
            sourceWidth: offsetWidth,
            sourceHeight: offsetHeight,
            filter: EXPORT_NODE_FILTER,
            onProgress: (msg) => {
              if (!cancelled) updateProgressToast(msg);
            },
          });

          if (cancelled) return;
          deliverSingleImage(rendered.blob, generateFileName(exportJob.markdown, 'png'), rendered);
        } else if (exportJob.type === 'copy') {
          if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            showToast('当前浏览器不支持复制图片，请改用「导出长图」', 'error');
            return;
          }

          const { offsetWidth, offsetHeight } = contentDiv;
          const targetWidth = LONG_TARGET_WIDTH;
          const scale = targetWidth / offsetWidth;

          const rendered = await renderNodeToPngBlob(contentDiv, {
            targetWidth,
            targetHeight: Math.round(offsetHeight * scale),
            sourceWidth: offsetWidth,
            sourceHeight: offsetHeight,
            filter: EXPORT_NODE_FILTER,
            onProgress: (msg) => {
              if (!cancelled) updateProgressToast(msg);
            },
          });

          if (cancelled) return;

          await navigator.clipboard.write([new ClipboardItem({ 'image/png': rendered.blob })]);
          showToast('高清图片已复制到剪贴板！', 'success');
        } else if (exportJob.type === 'pdf') {
          // @ts-ignore - html2pdf.js ships default export
          const html2pdf = (await import('html2pdf.js')).default;
          const opt = {
            margin: [10, 10, 10, 10] as [number, number, number, number],
            filename: generateFileName(exportJob.markdown, 'pdf'),
            image: { type: 'jpeg' as const, quality: 0.96 },
            html2canvas: {
              scale: 2,
              useCORS: true,
              scrollY: 0,
            },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
            pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
          };

          await html2pdf().set(opt).from(contentDiv).save();
          showToast('PDF 导出成功！', 'success');
        }
      } catch (err) {
        console.error(`Export (${exportJob.type}) failed:`, err);
        if (exportJob.type === 'copy') {
          showToast('复制图片失败（部分移动端浏览器限制剪贴板写入），请使用「导出长图」', 'error');
        } else if (exportJob.type === 'pdf') {
          showToast('PDF 导出失败，请重试', 'error');
        } else {
          showToast('导出图片失败，建议使用「智能分页打包」或重试', 'error');
        }
      } finally {
        if (!cancelled) {
          setExportJob(null);
        }
      }
    };

    runExport();

    return () => {
      cancelled = true;
    };
  }, [deliverSingleImage, exportJob, showToast, updateProgressToast]);

  const finalizeLongSplitExport = useCallback(async () => {
    if (exportJob?.type !== 'long-split' || !exportStageRef.current) {
      setExportJob(null);
      return;
    }

    const pages = exportStageRef.current.querySelectorAll('.long-split-page');
    if (pages.length === 0) {
      showToast('无法生成切分内容，请重试', 'error');
      setExportJob(null);
      return;
    }

    const maxPx = exportJob.splitRangePx?.maxPx || LONG_SPLIT_MAX_HEIGHT;

    try {
      const baseName = generateBaseFileName(exportJob.markdown);

      if (pages.length === 1) {
        const singleEl = pages[0] as HTMLElement;
        const { offsetWidth, offsetHeight } = singleEl;
        const scale = LONG_TARGET_WIDTH / offsetWidth;
        const targetHeight = Math.round(offsetHeight * scale);
        const rendered = await renderNodeToPngBlob(singleEl, {
          targetWidth: LONG_TARGET_WIDTH,
          targetHeight,
          sourceWidth: offsetWidth,
          sourceHeight: offsetHeight,
          filter: EXPORT_NODE_FILTER,
          onProgress: updateProgressToast,
        });

        deliverSingleImage(
          rendered.blob,
          generateFileName(exportJob.markdown, 'png'),
          rendered,
          `当前长图总高 ${targetHeight}px（未超 ${maxPx}px 安全线），无需切分，已直接保存原图！`
        );
        return;
      }

      updateProgressToast(`正在渲染并打包 ${pages.length} 张智能切分长图...`);
      const items: { filename: string; blob: Blob }[] = [];

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i] as HTMLElement;
        const { offsetWidth, offsetHeight } = page;
        const scale = LONG_TARGET_WIDTH / offsetWidth;
        const targetHeight = Math.round(offsetHeight * scale);

        updateProgressToast(`正在渲染智能分页长图 (${i + 1}/${pages.length})...`);
        const rendered = await renderNodeToPngBlob(page, {
          targetWidth: LONG_TARGET_WIDTH,
          targetHeight,
          sourceWidth: offsetWidth,
          sourceHeight: offsetHeight,
          filter: EXPORT_NODE_FILTER,
        });

        const indexStr = String(i + 1).padStart(2, '0');
        items.push({ filename: `${baseName}_长图_${indexStr}.png`, blob: rendered.blob });
        await new Promise((r) => setTimeout(r, 60));
      }

      if (items.length === 0) throw new Error('No slices rendered');

      await deliverImageBundle(
        items,
        baseName,
        `${baseName}_切分长图.zip`,
        `已智能切分为 ${items.length} 张长图并打包下载！`,
        `已切分为 ${items.length} 张防糊长图`,
        `每张宽度 1080px · 高度不超过 ${maxPx.toLocaleString()}px，按段落无损断开`
      );
    } catch (err) {
      console.error('Long Split Export Error:', err);
      showToast('切分长图导出失败，请重试', 'error');
    } finally {
      setExportJob(null);
    }
  }, [
    deliverImageBundle,
    deliverSingleImage,
    exportJob,
    showToast,
    updateProgressToast,
  ]);

  const finalizeXHExport = useCallback(async () => {
    if (exportJob?.type !== 'xh' || !exportStageRef.current) {
      setExportJob(null);
      return;
    }

    const pages = exportStageRef.current.querySelectorAll('.xh-page');
    if (pages.length === 0) {
      showToast('无法找到分页内容', 'error');
      setExportJob(null);
      return;
    }

    updateProgressToast(`正在打包 ${pages.length} 张 3:4 卡片...`);

    try {
      const baseName = generateBaseFileName(exportJob.markdown);
      const items: { filename: string; blob: Blob }[] = [];

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i] as HTMLElement;
        updateProgressToast(`正在渲染 3:4 卡片 (${i + 1}/${pages.length})...`);
        const rendered = await renderNodeToPngBlob(page, {
          targetWidth: XH_TARGET_WIDTH,
          targetHeight: XH_TARGET_HEIGHT,
          sourceWidth: XH_TARGET_WIDTH,
          sourceHeight: XH_TARGET_HEIGHT,
          filter: EXPORT_NODE_FILTER,
          disableBanding: true,
        });

        const indexStr = String(i + 1).padStart(2, '0');
        items.push({ filename: `${baseName}_${indexStr}.png`, blob: rendered.blob });
        await new Promise((r) => setTimeout(r, 60));
      }

      if (items.length === 0) throw new Error('No XH cards rendered');

      await deliverImageBundle(
        items,
        baseName,
        `${baseName}.zip`,
        `已成功导出 ${items.length} 张分页卡片！`,
        `已生成 ${items.length} 张 3:4 分页卡片`,
        '1080 × 1443 高清卡片，可直接存入系统相册或下载 ZIP'
      );
    } catch (err) {
      console.error('XH Export Error:', err);
      showToast('分页打包导出失败，请重试', 'error');
    } finally {
      setExportJob(null);
    }
  }, [deliverImageBundle, exportJob, showToast, updateProgressToast]);

  const exportingAction: ExportAction = exportJob?.type ?? null;
  const hasMarkers = React.useMemo(
    () => findLayoutMarkers(deferredMarkdown).length > 0,
    [deferredMarkdown]
  );
  const isMobileEditing = activeMobileTab === 'editor' && (isKeyboardOpen || isEditorFocused);
  const showKeyboardBar = previewMode === 'xh' && isMobileEditing;

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-white">
      {/* Unified Single Top Navigation Bar (fused with iOS Dynamic Island safe area) */}
      <Toolbar
        onExportImage={() => startExportJob(previewMode)}
        onCopy={() => startExportJob('copy')}
        onPDF={() => startExportJob('pdf')}
        previewMode={previewMode}
        setPreviewMode={setPreviewMode}
        exportingAction={exportingAction}
        onOpenAIFormatting={() => setIsPromptModalOpen(true)}
        onLoadSample={handleLoadSample}
        onOpenInstallGuide={() => setIsOnboardingOpen(true)}
        isStandalone={browserEnv.isStandalone}
      />

      {/* Split Workspace */}
      <main className="relative flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-white">
        {/* Editor Pane */}
        <section
          aria-label="Markdown 编辑器"
          className={`w-full md:w-1/2 flex-1 min-h-0 flex flex-col md:border-r border-[#e5dfd5] bg-white ${
            activeMobileTab === 'editor' ? 'flex' : 'hidden md:flex'
          }`}
        >
          <textarea
            ref={textareaRef}
            aria-label="Markdown 正文输入"
            className="flex-1 min-h-0 w-full px-4 pt-4 pb-28 sm:px-7 sm:pt-6 md:pb-6 resize-none focus:outline-none font-editor-mono text-base md:text-sm leading-relaxed text-[#1c1917] placeholder:text-[#6b655e] bg-transparent"
            value={markdown}
            onChange={(e) => handleMarkdownChange(e.target.value)}
            onKeyDown={handleEditorKeyDown}
            onFocus={() => setIsEditorFocused(true)}
            onBlur={() => setIsEditorFocused(false)}
            placeholder="在这里输入或粘贴 Markdown / 纯文本草稿..."
            spellCheck={false}
          />

          <EditorToolbar
            markdown={markdown}
            previewMode={previewMode}
            hasMarkers={hasMarkers}
            onInsertPageBreak={handleInsertPageBreak}
            onInsertCompress={handleInsertCompress}
            onClearMarkers={handleClearMarkers}
            canUndo={undoSnapshot !== null}
            onUndo={handleUndo}
            onOpenClearModal={() => setIsClearModalOpen(true)}
          />
        </section>

        {/* Preview Pane */}
        <section
          aria-label="排版预览"
          aria-hidden={!isPreviewVisible}
          className={`w-full md:w-1/2 flex-1 min-h-0 flex flex-col bg-[#eef0f3] overflow-hidden ${
            activeMobileTab === 'preview' ? '' : 'absolute inset-0 invisible md:static md:visible'
          }`}
        >
          {/* Desktop Preview Style Strip (hidden on mobile; mobile uses floating style sheet) */}
          <PreviewStyleBar
            themes={THEMES}
            currentThemeId={currentTheme.id}
            onThemeChange={handleThemeChange}
            typography={typography}
            setTypography={setTypography}
            previewMode={previewMode}
          />

          {/* Scrollable Preview Canvas (isolated z-0 stacking context so card frames never overlap popovers) */}
          <div className="relative z-0 isolate flex-1 min-h-0 overflow-y-auto px-3.5 pt-4 pb-28 sm:px-6 sm:pt-7 md:px-8 md:py-10">
            <div ref={previewCanvasRef} className="max-w-2xl mx-auto">
              {isPreviewVisible && (
                <PreviewCard
                  markdown={deferredMarkdown}
                  theme={currentTheme}
                  typography={typography}
                  previewMode={previewMode}
                />
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Keyboard Accessory Bar (visualViewport-pinned above virtual keyboard for 分页符 / 压缩符) */}
      <KeyboardAccessoryBar
        visible={showKeyboardBar}
        viewport={viewport}
        hasMarkers={hasMarkers}
        onInsertPageBreak={handleInsertPageBreak}
        onInsertCompress={handleInsertCompress}
        onClearMarkers={handleClearMarkers}
        onDismissKeyboard={() => {
          textareaRef.current?.blur();
          setIsEditorFocused(false);
        }}
      />

      {/* Mobile Floating Capsule Navigation & Contextual Actions */}
      {!isMobileEditing && (
        <BottomBar
          activeTab={activeMobileTab}
          onTabChange={setActiveMobileTab}
          themes={THEMES}
          currentTheme={currentTheme}
          onThemeChange={handleThemeChange}
          typography={typography}
          setTypography={setTypography}
          previewMode={previewMode}
          onOpenClearModal={() => setIsClearModalOpen(true)}
          canUndo={undoSnapshot !== null}
          onUndo={handleUndo}
        />
      )}

      {/* Spacious Clear & Paste Confirmation Modal */}
      <ClearConfirmModal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        onClearAndPaste={handleClearAndPaste}
        charCount={markdown.trim().length}
      />

      {/* Progressive First-Visit & WebApp Install Onboarding Modal */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onClose={handleCloseOnboarding}
        env={browserEnv}
        deferredInstallPrompt={deferredInstallPrompt}
        onInstallTriggered={() => setDeferredInstallPrompt(null)}
        showToast={showToast}
      />

      {/* Simplified AI Formatting Modal (lazy-loaded only when opened) */}
      {isPromptModalOpen && (
        <Suspense fallback={null}>
          <PromptAssistantModal
            isOpen={isPromptModalOpen}
            onClose={() => setIsPromptModalOpen(false)}
            sourceMarkdown={markdown}
            previewMode={previewMode}
            showToast={showToast}
          />
        </Suspense>
      )}

      {/* Progressive Disclosure Modal: Shown ONLY when 1080px-wide long image exceeds 4,000px */}
      {longSplitPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="long-split-prompt-title"
          onClick={() => setLongSplitPrompt(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#e5dfd5] p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#1c1917]">
                <div className="p-2 rounded-xl bg-[#1e4e68]/10 text-[#1e4e68] shrink-0">
                  <Scissors size={17} />
                </div>
                <div>
                  <h2 id="long-split-prompt-title" className="text-sm font-bold leading-snug">
                    长图超过 4,000 px
                  </h2>
                  <span className="text-[11px] text-[#78716c] tabular-nums">
                    当前尺寸：1080 × {longSplitPrompt.exportedHeight.toLocaleString()} px
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLongSplitPrompt(null)}
                className="p-1 text-[#78716c] hover:text-[#1c1917] rounded-lg"
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-[#44403c]">
                超过 4000px 在微信聊天、朋友圈和公众号中易被压缩，建议分成多张以提升可读性。
              </p>

              {longSplitPrompt.exportedHeight > LONG_SAFE_MAX_HEIGHT && (
                <p className="text-[11px] leading-relaxed text-amber-800 bg-amber-50 border border-amber-200/70 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>当前已超手机浏览器 14,000px 渲染安全线，导出整图可能出现空白。</span>
                </p>
              )}
            </div>

            <div className="space-y-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setLongSplitPrompt(null);
                  startExportJob('long-split', longSplitPrompt.job);
                }}
                className="w-full h-10 px-4 rounded-xl bg-[#1c1917] hover:bg-[#2e2925] text-[#faf8f4] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Scissors size={14} />
                <span>智能分页打包</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLongSplitPrompt(null);
                  startExportJob('long', longSplitPrompt.job);
                }}
                className="w-full h-10 px-4 rounded-xl bg-[#f5f2ec] hover:bg-[#ebe5da] text-[#1c1917] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>继续导出整图</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Single Long-Image Ready Sheet (Share to Photos / Long-Press / Download) */}
      {readySingleImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ready-single-image-title"
          onClick={closeReadySingleImage}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#e5dfd5] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ready-single-image-title" className="text-sm font-bold text-[#1c1917]">
                  高清长图已生成
                </h2>
                <p className="text-[11px] text-[#57534e] mt-0.5 tabular-nums">
                  {readySingleImage.width} × {readySingleImage.height.toLocaleString()} px
                  {readySingleImage.wasDownscaled ? ' · 已适配手机安全画布尺寸' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReadySingleImage}
                className="p-1 text-[#78716c] hover:text-[#1c1917] rounded-lg shrink-0"
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl border border-[#e5dfd5] bg-[#f5f2ec] overflow-hidden">
              <div className="max-h-[42dvh] overflow-y-auto overscroll-contain">
                <img
                  src={readySingleImage.previewUrl}
                  alt={readySingleImage.filename}
                  className="w-full h-auto block select-auto"
                />
              </div>
              <div className="px-3 py-1.5 text-[11px] text-center text-[#57534e] bg-[#faf8f4] border-t border-[#e5dfd5]">
                提示：也可长按上方图片直接保存至相册
              </div>
            </div>

            <div className="space-y-2">
              {readySingleImage.canShareFile && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.share({ files: [readySingleImage.file] });
                      closeReadySingleImage();
                      showToast('已打开系统菜单，可选择「存储图像」直接存入相册', 'success');
                    } catch (err: any) {
                      if (err?.name !== 'AbortError') {
                        showToast('系统分享暂不可用，可点击下方下载或长按图片保存', 'info');
                      }
                    }
                  }}
                  className="w-full h-11 px-4 rounded-xl bg-[#1c1917] active:bg-[#2e2925] text-[#faf8f4] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Share2 size={15} />
                  <span>存入手机相册 / 直接分享</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  triggerDownload(readySingleImage.previewUrl, readySingleImage.filename, false);
                  showToast('已触发原图下载！若未自动保存可长按上方图片', 'success');
                }}
                className={`w-full h-10 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  readySingleImage.canShareFile
                    ? 'bg-[#f5f2ec] active:bg-[#ebe5da] text-[#1c1917]'
                    : 'bg-[#1c1917] active:bg-[#2e2925] text-[#faf8f4]'
                }`}
              >
                <DownloadIcon size={14} />
                <span>下载 PNG 原图</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Multi-Image Share (Save Straight to System Photos) + ZIP Fallback Sheet */}
      {readyBundle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ready-bundle-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-[1px]"
        >
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-[#e5dfd5] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ready-bundle-title" className="text-sm font-bold text-[#1c1917]">
                  {readyBundle.title}
                </h2>
                <p className="text-xs text-[#57534e] mt-1 leading-relaxed">{readyBundle.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setReadyBundle(null)}
                className="p-1 text-[#78716c] hover:text-[#1c1917] rounded-lg shrink-0"
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.share({ files: readyBundle.files });
                    setReadyBundle(null);
                    showToast('已打开系统菜单，可选择「存储图像」直接存入相册', 'success');
                  } catch (err: any) {
                    if (err?.name !== 'AbortError') {
                      showToast('系统分享暂不可用，请点击下方下载 ZIP', 'info');
                    }
                  }
                }}
                className="w-full h-11 px-4 rounded-xl bg-[#1c1917] active:bg-[#2e2925] text-[#faf8f4] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Share2 size={15} />
                <span>存入手机相册 / 直接分享 ({readyBundle.files.length} 张原图)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const blobUrl = URL.createObjectURL(readyBundle.zipBlob);
                  triggerDownload(blobUrl, readyBundle.zipFilename, true);
                  setReadyBundle(null);
                  showToast('已开始下载 ZIP 压缩包！', 'success');
                }}
                className="w-full h-10 px-4 rounded-xl bg-[#f5f2ec] active:bg-[#ebe5da] text-[#1c1917] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <DownloadIcon size={14} />
                <span>下载 ZIP 压缩包</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => setToast((curr) => (curr?.id === toast.id ? null : curr))}
        />
      )}

      {/* Unified Off-Screen Export Stage */}
      {exportJob && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-10000px',
            top: 0,
            width:
              exportJob.type === 'xh'
                ? `${XH_TARGET_WIDTH}px`
                : exportJob.type === 'pdf'
                  ? '794px'
                  : exportJob.previewCanvasWidth,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <PreviewCard
            key={exportJob.id}
            ref={exportStageRef}
            markdown={exportJob.markdown}
            theme={exportJob.theme}
            typography={exportJob.typography}
            previewMode={exportJob.type === 'xh' ? 'xh' : 'long'}
            exportMode={exportJob.type === 'pdf' ? 'pdf' : 'image'}
            longCardLayout={exportJob.longCardLayout}
            longSplitRangePx={exportJob.type === 'long-split' ? exportJob.splitRangePx : undefined}
            onRenderComplete={
              exportJob.type === 'xh'
                ? finalizeXHExport
                : exportJob.type === 'long-split'
                  ? finalizeLongSplitExport
                  : undefined
            }
          />
        </div>
      )}
    </div>
  );
}

export default App;
