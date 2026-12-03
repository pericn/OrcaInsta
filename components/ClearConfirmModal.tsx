import React, { useEffect } from 'react';
import { ClipboardPaste, Eraser, X } from 'lucide-react';

interface ClearConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClearAndPaste: () => void;
  charCount: number;
}

export const ClearConfirmModal: React.FC<ClearConfirmModalProps> = ({
  isOpen,
  onClose,
  onClearAndPaste,
  charCount,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="clear-confirm-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#1c1917]/45 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white rounded-3xl shadow-[0_24px_56px_-14px_rgba(28,25,23,0.32)] border border-[#e5dfd5] p-6 space-y-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#a63422]/10 text-[#a63422] flex items-center justify-center shrink-0">
            <Eraser size={20} />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-[#78716c] hover:text-[#1c1917] hover:bg-[#f5f2ec] transition-colors"
            aria-label="关闭"
          >
            <X size={17} />
          </button>
        </div>

        {/* Copy */}
        <div className="space-y-1.5">
          <h2 id="clear-confirm-title" className="text-base font-bold text-[#1c1917]">
            清空并粘贴新内容
          </h2>
          <p className="text-xs leading-relaxed text-[#57534e]">
            {charCount > 0
              ? `将替换当前正文（共 ${charCount.toLocaleString()} 字）并自动读取剪贴板；若需找回原稿，替换后可随时点击「撤销」。`
              : '将直接读取剪贴板中的文本填入编辑器（若剪贴板为空则自动聚焦输入框）。'}
          </p>
        </div>

        {/* Two Clear Options: 清空并粘贴 + 取消 */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onClearAndPaste}
            className="w-full h-12 px-4 rounded-2xl bg-[#1c1917] hover:bg-[#2e2925] active:bg-[#2e2925] text-[#faf8f4] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <ClipboardPaste size={16} />
            <span>清空并粘贴</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 px-4 rounded-2xl bg-[#f5f2ec] hover:bg-[#ebe5da] active:bg-[#ebe5da] text-[#44403c] text-sm font-medium flex items-center justify-center transition-colors"
          >
            取消
          </button>
        </div>
      </div>
    </div>
  );
};
