import React, { useState, useRef, useCallback, useEffect } from 'react';
import { toPng, toBlob } from 'html-to-image';
import { Share2, Download as DownloadIcon, Scissors, AlertTriangle, X } from 'lucide-react';
import Toolbar from './components/Toolbar';
import PreviewCard, {
  LONG_TARGET_WIDTH,
  LONG_SAFE_MAX_HEIGHT,
  LONG_SPLIT_MIN_HEIGHT,
  LONG_SPLIT_MAX_HEIGHT,
  XH_TARGET_WIDTH,
  XH_TARGET_HEIGHT,
  getLongCardCssWidth,
  LongSplitRangePx,
} from './components/PreviewCard';
import { BottomBar } from './components/BottomBar';
import { EditorToolbar } from './components/EditorToolbar';
import { PreviewStyleBar } from './components/PreviewStyleBar';
import { PromptAssistantModal } from './components/PromptAssistantModal';
import { Toast, ToastType } from './components/Toast';
import { DEFAULT_MARKDOWN, THEMES, TYPOGRAPHY_CONFIGS } from './constants';
import { generateBaseFileName, generateFileName } from './services/textUtils';
import { StorageService, normalizeLegacyThemeId } from './services/storageService';
import { PreviewMode, ExportAction, TypographyConfig } from './types';
import { useIsMobileKeyboardOpen } from './hooks/useViewportHeight';

interface ExportJob {
  type: Exclude<ExportAction, null>;
  id: number;
  forceSingle?: boolean;
  splitRangePx?: LongSplitRangePx;
}

interface LongSplitPromptState {
  exportedHeight: number;
}

interface ReadyImageBundle {
  title: string;
  subtitle: string;
  zipBlob: Blob;
  zipFilename: string;
  files: File[];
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

const EXPORT_NODE_FILTER = (node: Node) => {
  if (node.nodeType !== 1) return true;
  const el = node as HTMLElement;
  return el.tagName !== 'IFRAME' && el.tagName !== 'SCRIPT';
};

/**
 * Renders DOM node to PNG Data URL with full WebFont embedding first,
 * falling back to skipFonts only if browser security blocks cross-origin CSS rules.
 */
async function safeToPng(node: HTMLElement, options: Record<string, any>): Promise<string> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  try {
    return await toPng(node, {
      ...options,
      skipFonts: false,
      skipOnError: true,
    } as any);
  } catch {
    return await toPng(node, {
      ...options,
      skipFonts: true,
      skipOnError: true,
    } as any);
  }
}

async function safeToBlob(node: HTMLElement, options: Record<string, any>): Promise<Blob | null> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  try {
    return await toBlob(node, {
      ...options,
      skipFonts: false,
      skipOnError: true,
    } as any);
  } catch {
    return await toBlob(node, {
      ...options,
      skipFonts: true,
      skipOnError: true,
    } as any);
  }
}

function App() {
  const initial = useRef(getInitialAppState()).current;

  const [markdown, setMarkdown] = useState<string>(initial.markdown);
  const [themeIndex, setThemeIndex] = useState<number>(initial.themeIndex);
  const [typography, setTypography] = useState<TypographyConfig>(initial.typography);
  const [previewMode, setPreviewMode] = useState<PreviewMode>(initial.previewMode);

  const [activeMobileTab, setActiveMobileTab] = useState<'editor' | 'preview'>('editor');
  const [isPromptModalOpen, setIsPromptModalOpen] = useState(false);
  const [aiUndoSnapshot, setAiUndoSnapshot] = useState<string | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastIdRef = useRef(0);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, type });
  }, []);

  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [longSplitPrompt, setLongSplitPrompt] = useState<LongSplitPromptState | null>(null);
  const [readyBundle, setReadyBundle] = useState<ReadyImageBundle | null>(null);
  const exportJobIdRef = useRef(0);
  const exportStageRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isKeyboardOpen = useIsMobileKeyboardOpen();
  const currentTheme = THEMES[themeIndex] || THEMES[0];

  useEffect(() => {
    if (!longSplitPrompt && !readyBundle) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLongSplitPrompt(null);
        setReadyBundle(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [longSplitPrompt, readyBundle]);

  useEffect(() => {
    StorageService.autoSave({
      markdown,
      themeId: currentTheme.id,
      previewMode,
      typography,
    });
  }, [markdown, currentTheme.id, previewMode, typography]);

  const handleConfirmClearAll = useCallback(() => {
    setMarkdown('');
    setAiUndoSnapshot(null);
    StorageService.saveMarkdown('');
    showToast('已清空正文', 'info');
  }, [showToast]);

  const handleLoadSample = useCallback(() => {
    if (markdown.trim() && markdown !== DEFAULT_MARKDOWN) {
      setAiUndoSnapshot(markdown);
    }
    setMarkdown(DEFAULT_MARKDOWN);
    showToast('已加载排版示例文档（可点击「撤销」恢复此前内容）', 'info');
  }, [markdown, showToast]);

  const handleApplyAIFormatted = useCallback(
    (formattedMarkdown: string) => {
      setAiUndoSnapshot(markdown);
      setMarkdown(formattedMarkdown);
      showToast('已应用 AI 排版结果，可随时点击「撤销」恢复原文', 'success');
    },
    [markdown, showToast]
  );

  const handleUndoAI = useCallback(() => {
    if (aiUndoSnapshot === null) return;
    setMarkdown(aiUndoSnapshot);
    setAiUndoSnapshot(null);
    showToast('已恢复到排版前的原文', 'info');
  }, [aiUndoSnapshot, showToast]);

  const handleThemeChange = useCallback((themeId: string) => {
    const idx = THEMES.findIndex((t) => t.id === themeId);
    if (idx !== -1) {
      setThemeIndex(idx);
    }
  }, []);

  const startExportJob = useCallback(
    (
      type: Exclude<ExportAction, null>,
      opts?: { forceSingle?: boolean; splitRangePx?: LongSplitRangePx }
    ) => {
      if (exportJob) return;
      if (!markdown.trim()) {
        showToast('内容为空，请先输入文字后再导出', 'info');
        return;
      }
      exportJobIdRef.current += 1;
      setExportJob({
        type,
        id: exportJobIdRef.current,
        forceSingle: opts?.forceSingle,
        splitRangePx:
          type === 'long-split'
            ? opts?.splitRangePx || {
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
      } else if (opts?.forceSingle) {
        showToast('正在生成整张长图...', 'info');
      }
    },
    [exportJob, markdown, showToast]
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

      const isMobile =
        typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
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
      await new Promise((r) => setTimeout(r, 90));
      if (cancelled) return;

      const stage = exportStageRef.current;
      const contentDiv = stage?.querySelector('[data-export-card="long"]') as HTMLElement | null;

      if (!contentDiv || contentDiv.offsetWidth === 0) {
        showToast('导出画布准备失败，请重试', 'error');
        setExportJob(null);
        return;
      }

      try {
        if (exportJob.type === 'long') {
          const { offsetWidth, offsetHeight } = contentDiv;
          const targetWidth = LONG_TARGET_WIDTH;
          const scale = targetWidth / offsetWidth;
          const exportedHeight = Math.round(offsetHeight * scale);

          if (exportedHeight > LONG_SPLIT_MAX_HEIGHT && !exportJob.forceSingle) {
            setLongSplitPrompt({ exportedHeight });
            return;
          }

          if (!exportJob.forceSingle) {
            showToast('正在生成高清长图...', 'info');
          }

          const dataUrl = await safeToPng(contentDiv, {
            cacheBust: true,
            width: targetWidth,
            height: exportedHeight,
            style: {
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              width: `${offsetWidth}px`,
              height: `${offsetHeight}px`,
            },
            pixelRatio: 1,
            filter: EXPORT_NODE_FILTER,
          });

          triggerDownload(dataUrl, generateFileName(markdown, 'png'));
          showToast('高清长图已保存！', 'success');
        } else if (exportJob.type === 'copy') {
          if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
            showToast('当前浏览器不支持复制图片，请改用「导出长图」', 'error');
            return;
          }

          const { offsetWidth, offsetHeight } = contentDiv;
          const targetWidth = LONG_TARGET_WIDTH;
          const scale = targetWidth / offsetWidth;

          const blob = await safeToBlob(contentDiv, {
            cacheBust: true,
            width: targetWidth,
            height: Math.round(offsetHeight * scale),
            style: {
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              width: `${offsetWidth}px`,
              height: `${offsetHeight}px`,
            },
            pixelRatio: 1,
            filter: EXPORT_NODE_FILTER,
          });

          if (!blob) throw new Error('Empty image blob');

          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          showToast('高清图片已复制到剪贴板！', 'success');
        } else if (exportJob.type === 'pdf') {
          if (document.fonts?.ready) {
            await document.fonts.ready;
          }
          // @ts-ignore - html2pdf.js ships default export
          const html2pdf = (await import('html2pdf.js')).default;
          const opt = {
            margin: [10, 10, 10, 10] as [number, number, number, number],
            filename: generateFileName(markdown, 'pdf'),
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
          showToast('复制图片失败（部分移动端浏览器限制剪贴板写入），请使用「只导出长图」', 'error');
        } else if (exportJob.type === 'pdf') {
          showToast('PDF 导出失败，请重试', 'error');
        } else {
          showToast('导出图片失败，请重试', 'error');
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
  }, [exportJob, markdown, showToast]);

  const finalizeLongSplitExport = useCallback(async () => {
    if (!exportStageRef.current) {
      setExportJob(null);
      return;
    }

    const pages = exportStageRef.current.querySelectorAll('.long-split-page');
    if (pages.length === 0) {
      showToast('无法生成切分内容，请重试', 'error');
      setExportJob(null);
      return;
    }

    const maxPx = exportJob?.splitRangePx?.maxPx || LONG_SPLIT_MAX_HEIGHT;

    try {
      const baseName = generateBaseFileName(markdown);

      if (pages.length === 1) {
        const singleEl = pages[0] as HTMLElement;
        const { offsetWidth, offsetHeight } = singleEl;
        const scale = LONG_TARGET_WIDTH / offsetWidth;
        const targetHeight = Math.round(offsetHeight * scale);
        const blob = await safeToBlob(singleEl, {
          cacheBust: true,
          width: LONG_TARGET_WIDTH,
          height: targetHeight,
          style: {
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: `${offsetWidth}px`,
            height: `${offsetHeight}px`,
          },
          pixelRatio: 1,
          filter: EXPORT_NODE_FILTER,
        });

        if (!blob) throw new Error('Empty slice blob');
        const blobUrl = URL.createObjectURL(blob);
        triggerDownload(blobUrl, generateFileName(markdown, 'png'), true);
        showToast(
          `当前长图总高 ${targetHeight}px（未超 ${maxPx}px 安全线），无需切分，已直接保存原图！`,
          'success'
        );
        return;
      }

      showToast(`正在渲染并打包 ${pages.length} 张智能切分长图...`, 'info');
      const items: { filename: string; blob: Blob }[] = [];

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i] as HTMLElement;
        const { offsetWidth, offsetHeight } = page;
        const scale = LONG_TARGET_WIDTH / offsetWidth;
        const targetHeight = Math.round(offsetHeight * scale);

        const blob = await safeToBlob(page, {
          cacheBust: true,
          width: LONG_TARGET_WIDTH,
          height: targetHeight,
          style: {
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: `${offsetWidth}px`,
            height: `${offsetHeight}px`,
          },
          pixelRatio: 1,
          filter: EXPORT_NODE_FILTER,
        });

        if (blob) {
          const indexStr = String(i + 1).padStart(2, '0');
          items.push({ filename: `${baseName}_长图_${indexStr}.png`, blob });
        }
        await new Promise((r) => setTimeout(r, 110));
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
  }, [deliverImageBundle, exportJob?.splitRangePx?.maxPx, markdown, showToast]);

  const finalizeXHExport = useCallback(async () => {
    if (!exportStageRef.current) {
      setExportJob(null);
      return;
    }

    const pages = exportStageRef.current.querySelectorAll('.xh-page');
    if (pages.length === 0) {
      showToast('无法找到分页内容', 'error');
      setExportJob(null);
      return;
    }

    showToast(`正在打包 ${pages.length} 张 3:4 卡片...`, 'info');

    try {
      const baseName = generateBaseFileName(markdown);
      const items: { filename: string; blob: Blob }[] = [];

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i] as HTMLElement;
        const blob = await safeToBlob(page, {
          cacheBust: true,
          width: XH_TARGET_WIDTH,
          height: XH_TARGET_HEIGHT,
          pixelRatio: 1,
          filter: EXPORT_NODE_FILTER,
        });

        if (blob) {
          const indexStr = String(i + 1).padStart(2, '0');
          items.push({ filename: `${baseName}_${indexStr}.png`, blob });
        }
        await new Promise((r) => setTimeout(r, 120));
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
  }, [deliverImageBundle, markdown, showToast]);

  const handlePrimaryMobileExport = useCallback(() => {
    startExportJob(previewMode === 'xh' ? 'xh' : 'long');
  }, [previewMode, startExportJob]);

  const exportingAction: ExportAction = exportJob?.type ?? null;

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[#eef0f3]">
      {/* Distilled Top Workspace Bar */}
      <Toolbar
        onExportLong={() => startExportJob('long')}
        onCopy={() => startExportJob('copy')}
        onPDF={() => startExportJob('pdf')}
        onXiaohongshu={() => startExportJob('xh')}
        previewMode={previewMode}
        setPreviewMode={setPreviewMode}
        exportingAction={exportingAction}
      />

      {/* Split Workspace */}
      <main className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden bg-white">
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
            className="flex-1 min-h-0 w-full px-4 py-4 sm:px-7 sm:py-6 resize-none focus:outline-none font-editor-mono text-base md:text-sm leading-relaxed text-[#1c1917] placeholder:text-[#6b655e] bg-transparent"
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder="在这里输入或粘贴 Markdown / 纯文本草稿..."
            spellCheck={false}
          />

          <EditorToolbar
            markdown={markdown}
            onMarkdownChange={setMarkdown}
            previewMode={previewMode}
            showToast={showToast}
            textareaRef={textareaRef}
            onOpenPromptAssistant={() => setIsPromptModalOpen(true)}
            canUndoAI={aiUndoSnapshot !== null}
            onUndoAI={handleUndoAI}
            onLoadSample={handleLoadSample}
            onConfirmClearAll={handleConfirmClearAll}
          />
        </section>

        {/* Preview Pane */}
        <section
          aria-label="排版预览"
          className={`w-full md:w-1/2 flex-1 min-h-0 flex-col bg-[#eef0f3] overflow-hidden ${
            activeMobileTab === 'preview' ? 'flex' : 'hidden md:flex'
          }`}
        >
          {/* Unified Preview Style Strip */}
          <PreviewStyleBar
            themes={THEMES}
            currentThemeId={currentTheme.id}
            onThemeChange={handleThemeChange}
            typography={typography}
            setTypography={setTypography}
            previewMode={previewMode}
          />

          {/* Scrollable Preview Canvas (isolated z-0 stacking context so card frames never overlap style popover) */}
          <div className="relative z-0 isolate flex-1 min-h-0 overflow-y-auto px-3.5 py-6 sm:px-6 sm:py-9 md:px-8 md:py-10">
            <div className="max-w-2xl mx-auto">
              <PreviewCard
                markdown={markdown}
                theme={currentTheme}
                typography={typography}
                previewMode={previewMode}
              />
            </div>
          </div>
        </section>
      </main>

      {/* Mobile Bottom Navigation */}
      {!isKeyboardOpen && (
        <BottomBar
          activeTab={activeMobileTab}
          onTabChange={setActiveMobileTab}
          onPrimaryExport={handlePrimaryMobileExport}
          previewMode={previewMode}
          exportingAction={exportingAction}
        />
      )}

      {/* Guided AI Prompt Copy & Paste-Back Modal */}
      <PromptAssistantModal
        isOpen={isPromptModalOpen}
        onClose={() => setIsPromptModalOpen(false)}
        sourceMarkdown={markdown}
        previewMode={previewMode}
        onApplyFormatted={handleApplyAIFormatted}
        showToast={showToast}
      />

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
                  startExportJob('long-split');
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
                  startExportJob('long', { forceSingle: true });
                }}
                className="w-full h-10 px-4 rounded-xl bg-[#f5f2ec] hover:bg-[#ebe5da] text-[#1c1917] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>继续导出整图</span>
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
            left: '-99999px',
            top: 0,
            width:
              exportJob.type === 'xh'
                ? `${XH_TARGET_WIDTH}px`
                : exportJob.type === 'pdf'
                  ? '794px'
                  : `${getLongCardCssWidth(typography.fontSize)}px`,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <PreviewCard
            key={exportJob.id}
            ref={exportStageRef}
            markdown={markdown}
            theme={currentTheme}
            typography={typography}
            previewMode={exportJob.type === 'xh' ? 'xh' : 'long'}
            exportMode={true}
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
