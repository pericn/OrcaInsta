import React, { useState, useEffect, RefObject } from 'react';
import { Sparkles, Scissors, Shrink, RotateCcw, Undo2, BookOpen, Trash2, X } from 'lucide-react';
import { PreviewMode } from '../types';

interface EditorToolbarProps {
  markdown: string;
  onMarkdownChange: (text: string) => void;
  previewMode: PreviewMode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  textareaRef: RefObject<HTMLTextAreaElement>;
  onOpenPromptAssistant: () => void;
  canUndoAI: boolean;
  onUndoAI: () => void;
  onLoadSample: () => void;
  onConfirmClearAll: () => void;
}

type BannerType = 'page-break' | 'compress' | 'clear-markers' | 'clear-all' | null;

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  markdown,
  onMarkdownChange,
  previewMode,
  showToast,
  textareaRef,
  onOpenPromptAssistant,
  canUndoAI,
  onUndoAI,
  onLoadSample,
  onConfirmClearAll,
}) => {
  const [activeBanner, setActiveBanner] = useState<BannerType>(null);

  useEffect(() => {
    if (!activeBanner || activeBanner === 'clear-markers' || activeBanner === 'clear-all') return;
    const timer = setTimeout(() => setActiveBanner(null), 5500);
    return () => clearTimeout(timer);
  }, [activeBanner]);

  const insertMarker = (marker: string, banner: BannerType) => {
    const textarea = textareaRef.current;
    if (!textarea) {
      onMarkdownChange(markdown ? `${markdown}\n\n${marker}\n\n` : `${marker}\n`);
      setActiveBanner(banner);
      return;
    }

    const start = textarea.selectionStart ?? markdown.length;
    const end = textarea.selectionEnd ?? markdown.length;
    const before = markdown.substring(0, start);
    const after = markdown.substring(end);
    const prefix = before.length > 0 && !before.endsWith('\n') ? '\n' : '';
    const suffix = after.length > 0 && !after.startsWith('\n') ? '\n' : '';
    const insertion = `${prefix}${marker}${suffix}`;

    const nextValue = before + insertion + after;
    const nextCursorPos = before.length + insertion.length;

    onMarkdownChange(nextValue);
    setActiveBanner(banner);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursorPos, nextCursorPos);
      }
    });
  };

  const confirmClearMarkers = () => {
    const cleaned = markdown.replace(/\n?(>>--->>|<<---<<)\n?/g, '\n');
    if (cleaned !== markdown) {
      onMarkdownChange(cleaned.trim());
      showToast('已清除所有分页与压缩标记', 'info');
    } else {
      showToast('正文中没有分页或压缩标记', 'info');
    }
    setActiveBanner(null);
  };

  const charCount = markdown.trim().length;
  const hasMarkers = />>--->>|<<---<</.test(markdown);

  return (
    <div className="shrink-0 border-t border-[#dfe3e8] bg-[#f8f9fa] z-20">
      {/* Inline Non-Overlapping Tip or Confirmation Banner */}
      {activeBanner && (
        <div className="px-3.5 py-2 bg-[#f2ebe0] border-b border-[#e5dfd5] flex items-center justify-between gap-3 text-xs text-[#2b2118]">
          {activeBanner === 'page-break' && (
            <p className="leading-snug">
              已插入 <code className="font-bold text-[#a63422]">&gt;&gt;---&gt;&gt;</code>，其后内容将强制开启新的一页。
            </p>
          )}
          {activeBanner === 'compress' && (
            <p className="leading-snug">
              已插入 <code className="font-bold text-[#a63422]">&lt;&lt;---&lt;&lt;</code>，将把上一分页符至此的内容缩放到同一页。
            </p>
          )}
          {activeBanner === 'clear-markers' && (
            <div className="flex items-center justify-between w-full gap-2">
              <span className="font-medium">清除文中全部分页与压缩标记？</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveBanner(null)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#d6cfc3] text-[#44403c] font-medium"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={confirmClearMarkers}
                  className="px-2.5 py-1 rounded-lg bg-[#a63422] text-white font-semibold"
                >
                  确认清除
                </button>
              </div>
            </div>
          )}
          {activeBanner === 'clear-all' && (
            <div className="flex items-center justify-between w-full gap-2">
              <span className="font-medium">清空编辑器中的全部文字？</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveBanner(null)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-[#d6cfc3] text-[#44403c] font-medium"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmClearAll();
                    setActiveBanner(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#a63422] text-white font-semibold"
                >
                  确认清空
                </button>
              </div>
            </div>
          )}

          {(activeBanner === 'page-break' || activeBanner === 'compress') && (
            <button
              type="button"
              onClick={() => setActiveBanner(null)}
              className="p-1 text-[#57534e] hover:text-[#1c1917] rounded-md shrink-0"
              aria-label="关闭提示"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Docked Editor Action Strip */}
      <div className="px-3 sm:px-4 py-2 flex items-center justify-between gap-2">
        {/* Left: AI Prompt Assistant + Conditional Undo / Sample */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onOpenPromptAssistant}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#a63422]/10 hover:bg-[#a63422]/15 text-[#8f2919] text-xs font-semibold transition-colors shrink-0"
            title="复制排版指令 + 原文给任意 AI，再将 Markdown 粘回"
          >
            <Sparkles size={14} />
            <span>AI 排版 Prompt</span>
          </button>

          {canUndoAI && (
            <button
              type="button"
              onClick={onUndoAI}
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors shrink-0"
              title="撤销上次 AI 排版替换"
            >
              <Undo2 size={14} />
              <span>撤销</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLoadSample}
            className="inline-flex items-center gap-1 h-9 px-2.5 rounded-lg bg-white border border-[#e5dfd5] hover:border-[#c8bfb0] text-[#44403c] text-xs font-medium transition-colors shrink-0"
            title="加载完整排版示例文档"
          >
            <BookOpen size={14} />
            <span>示例</span>
          </button>
        </div>

        {/* Right: Mode-Scoped Pagination Markers + Char Count + Subtle Clear */}
        <div className="flex items-center gap-1 shrink-0">
          {previewMode === 'xh' && (
            <>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertMarker('>>--->>', 'page-break')}
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                  activeBanner === 'page-break'
                    ? 'bg-[#a63422]/12 text-[#8f2919]'
                    : 'text-[#44403c] hover:bg-[#efeae1]'
                }`}
                title="插入强制分页符 (>>--->>)"
              >
                <Scissors size={14} />
                <span className="hidden sm:inline">分页符</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertMarker('<<---<<', 'compress')}
                className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors ${
                  activeBanner === 'compress'
                    ? 'bg-[#a63422]/12 text-[#8f2919]'
                    : 'text-[#44403c] hover:bg-[#efeae1]'
                }`}
                title="插入同页压缩符 (<<---<<)"
              >
                <Shrink size={14} />
                <span className="hidden sm:inline">压缩符</span>
              </button>

              {hasMarkers && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setActiveBanner('clear-markers')}
                  className="flex items-center justify-center w-9 h-9 rounded-lg text-[#57534e] hover:bg-[#efeae1] hover:text-[#a63422] transition-colors"
                  title="清空分页与压缩标记"
                  aria-label="清空分页与压缩标记"
                >
                  <RotateCcw size={14} />
                </button>
              )}
            </>
          )}

          <span className="text-xs text-[#57534e] tabular-nums px-1.5 hidden sm:inline">
            {charCount.toLocaleString()} 字
          </span>

          {charCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveBanner(activeBanner === 'clear-all' ? null : 'clear-all')}
              className={`flex items-center justify-center w-9 h-9 rounded-lg transition-colors ${
                activeBanner === 'clear-all'
                  ? 'bg-[#a63422]/12 text-[#a63422]'
                  : 'text-[#57534e] hover:bg-[#efeae1] hover:text-[#a63422]'
              }`}
              title="清空正文"
              aria-label="清空正文"
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
