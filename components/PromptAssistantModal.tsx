import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  PROMPT_PRESETS,
  AI_CHATBOT_LINKS,
  PromptPresetId,
  buildFormattingPrompt,
} from '../services/promptService';
import { copyTextToClipboard } from '../services/textUtils';
import { PreviewMode } from '../types';

interface PromptAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceMarkdown: string;
  previewMode: PreviewMode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PromptAssistantModal: React.FC<PromptAssistantModalProps> = ({
  isOpen,
  onClose,
  sourceMarkdown,
  previewMode,
  showToast,
}) => {
  const [preset, setPreset] = useState<PromptPresetId>(
    previewMode === 'xh' ? 'xiaohongshu' : 'standard'
  );
  const [wrapInCodeBlock, setWrapInCodeBlock] = useState(true);
  const [includePageBreaks, setIncludePageBreaks] = useState(previewMode === 'xh');
  const [showPreview, setShowPreview] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setHasCopied(false);
      setShowPreview(false);
      setPreset(previewMode === 'xh' ? 'xiaohongshu' : 'standard');
      setIncludePageBreaks(previewMode === 'xh');
    }
  }, [isOpen, previewMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const assembledPrompt = useMemo(
    () =>
      buildFormattingPrompt(sourceMarkdown, {
        preset,
        wrapInCodeBlock,
        includePageBreaks,
      }),
    [sourceMarkdown, preset, wrapInCodeBlock, includePageBreaks]
  );

  if (!isOpen) return null;

  const hasSourceText = sourceMarkdown.trim().length > 0;
  const activePreset = PROMPT_PRESETS.find((p) => p.id === preset) || PROMPT_PRESETS[0];

  const handleCopyPrompt = async () => {
    if (!hasSourceText) {
      showToast('编辑器当前为空，请先输入或粘贴原文', 'info');
      return;
    }

    const ok = await copyTextToClipboard(assembledPrompt);
    if (ok) {
      setHasCopied(true);
      showToast('已复制排版命令与原文，去发给任意 AI 即可', 'success');
    } else {
      setShowPreview(true);
      showToast('自动复制受限，请展开下方预览手动复制', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1c1917]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-assistant-title"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-[0_24px_60px_-14px_rgba(28,25,23,0.34)] border border-[#e5dfd5] max-h-[86dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#a63422]/10 text-[#a63422] flex items-center justify-center">
              <Sparkles size={16} />
            </div>
            <h2 id="prompt-assistant-title" className="text-base font-bold text-[#1c1917]">
              AI 排版
            </h2>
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

        {/* Clean Progressive Body */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-4 pb-safe">
          {/* 3 Clean Presets */}
          <div className="grid grid-cols-3 gap-2">
            {PROMPT_PRESETS.map((item) => {
              const selected = item.id === preset;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPreset(item.id);
                    if (item.id === 'xiaohongshu') {
                      setIncludePageBreaks(true);
                    }
                    setHasCopied(false);
                  }}
                  className={`flex flex-col items-start px-3 py-2.5 rounded-2xl border text-left transition-all ${
                    selected
                      ? 'border-[#1c1917] bg-[#1c1917] text-[#faf8f4] shadow-sm'
                      : 'border-[#e5dfd5] bg-[#faf8f4] text-[#44403c] hover:border-[#c8bfb0]'
                  }`}
                >
                  <span className="text-xs font-bold">{item.name}</span>
                  <span
                    className={`text-[11px] mt-0.5 ${
                      selected ? 'text-[#e5dfd5]' : 'text-[#78716c]'
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#57534e] leading-relaxed">
            {activePreset.description}
          </p>

          {/* Single Primary CTA */}
          <button
            type="button"
            onClick={handleCopyPrompt}
            disabled={!hasSourceText}
            className={`w-full flex items-center justify-center gap-2 h-12 px-4 rounded-2xl text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
              hasCopied
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                : 'bg-[#1c1917] hover:bg-[#2e2925] active:bg-[#2e2925] text-[#faf8f4]'
            }`}
          >
            {hasCopied ? <Check size={17} /> : <Copy size={17} />}
            <span>{hasCopied ? '已复制命令加原文' : '一键复制命令加原文'}</span>
          </button>

          {!hasSourceText && (
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2">
              编辑器当前为空，请先填入原文后再复制。
            </p>
          )}

          {/* Subtle Quick AI Launchers */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {AI_CHATBOT_LINKS.map((bot) => (
              <a
                key={bot.name}
                href={bot.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-full bg-[#f5f2ec] hover:bg-[#ebe5da] text-[11px] font-medium text-[#44403c] transition-colors"
              >
                <span>{bot.name}</span>
                <ExternalLink size={10} className="opacity-70" />
              </a>
            ))}
          </div>

          {/* Progressive Disclosure: Preview & Minimal Toggles */}
          <div className="pt-2 border-t border-[#f0ebe2]">
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="w-full flex items-center justify-between py-1 text-xs font-medium text-[#57534e] hover:text-[#1c1917] transition-colors"
            >
              <span>{showPreview ? '收起命令预览' : '预览命令与选项'}</span>
              {showPreview ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {showPreview && (
              <div className="mt-2.5 space-y-2.5">
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#44403c]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includePageBreaks}
                      onChange={(e) => {
                        setIncludePageBreaks(e.target.checked);
                        setHasCopied(false);
                      }}
                      className="rounded border-[#c8bfb0] accent-[#a63422]"
                    />
                    <span>含分页与压缩符说明</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={wrapInCodeBlock}
                      onChange={(e) => {
                        setWrapInCodeBlock(e.target.checked);
                        setHasCopied(false);
                      }}
                      className="rounded border-[#c8bfb0] accent-[#a63422]"
                    />
                    <span>代码块回复</span>
                  </label>
                </div>

                <textarea
                  readOnly
                  value={assembledPrompt}
                  onFocus={(e) => e.target.select()}
                  rows={7}
                  aria-label="排版命令预览"
                  className="w-full p-3 rounded-xl bg-[#faf8f4] border border-[#e5dfd5] font-editor-mono text-xs text-[#2b2118] leading-relaxed resize-none focus:outline-none"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
