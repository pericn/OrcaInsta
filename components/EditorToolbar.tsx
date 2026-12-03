import React, { useState } from 'react';
import { Scissors, Shrink, RotateCcw, Undo2, Trash2 } from 'lucide-react';
import { PreviewMode } from '../types';

interface EditorToolbarProps {
  markdown: string;
  previewMode: PreviewMode;
  onInsertPageBreak: () => void;
  onInsertCompress: () => void;
  onClearMarkers: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onOpenClearModal: () => void;
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  markdown,
  previewMode,
  onInsertPageBreak,
  onInsertCompress,
  onClearMarkers,
  canUndo,
  onUndo,
  onOpenClearModal,
}) => {
  const [confirmingClearMarkers, setConfirmingClearMarkers] = useState(false);

  const charCount = markdown.trim().length;
  const hasMarkers = />>--->>|<<---<</.test(markdown);

  return (
    <div className="hidden md:block shrink-0 border-t border-[#dfe3e8] bg-[#f8f9fa] z-20">
      {/* Inline Confirmation Banner for Clearing Pagination Markers */}
      {previewMode === 'xh' && confirmingClearMarkers && (
        <div className="px-3.5 py-2 bg-[#f2ebe0] border-b border-[#e5dfd5] flex items-center justify-between gap-2 text-xs text-[#2b2118]">
          <span className="font-medium">清除文中全部分页与压缩标记？</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmingClearMarkers(false)}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#d6cfc3] text-[#44403c] font-medium"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => {
                onClearMarkers();
                setConfirmingClearMarkers(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#a63422] text-white font-semibold"
            >
              确认清除
            </button>
          </div>
        </div>
      )}

      {/* Minimal Desktop Editor Footer Strip */}
      <div className="px-4 py-2 flex items-center justify-between gap-2">
        {/* Left: Pagination & Compression Controls — STRICTLY shown only in 3:4 分页模式 */}
        <div className="flex items-center gap-1.5 min-w-0">
          {previewMode === 'xh' ? (
            <>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onInsertPageBreak}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#e5dfd5] text-[#1c1917] hover:border-[#c8bfb0] text-xs font-medium transition-colors"
                title="在光标处插入强制分页符 (>>--->>)"
              >
                <Scissors size={13} className="text-[#a63422]" />
                <span>分页符</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={onInsertCompress}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#e5dfd5] text-[#1c1917] hover:border-[#c8bfb0] text-xs font-medium transition-colors"
                title="在光标处插入同页压缩符 (<<---<<)，独立收纳当前页溢出内容"
              >
                <Shrink size={13} className="text-[#1e4e68]" />
                <span>压缩符</span>
              </button>

              {hasMarkers && (
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setConfirmingClearMarkers(true)}
                  className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-xs text-[#57534e] hover:bg-[#efeae1] hover:text-[#a63422] transition-colors"
                  title="清空分页与压缩标记"
                >
                  <RotateCcw size={13} />
                  <span>清标记</span>
                </button>
              )}
            </>
          ) : (
            <span className="text-xs text-[#78716c] tabular-nums">
              {charCount.toLocaleString()} 字
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {previewMode === 'xh' && (
            <span className="text-xs text-[#78716c] tabular-nums">
              {charCount.toLocaleString()} 字
            </span>
          )}

          {canUndo && (
            <button
              type="button"
              tabIndex={-1}
              onClick={onUndo}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
              title="撤销上次替换"
            >
              <Undo2 size={13} />
              <span>撤销</span>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            onClick={onOpenClearModal}
            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#e5dfd5] hover:border-[#c8bfb0] text-[#44403c] hover:text-[#a63422] text-xs font-medium transition-colors"
            title="清空并粘贴新内容"
          >
            <Trash2 size={13} />
            <span>清空</span>
          </button>
        </div>
      </div>
    </div>
  );
};
