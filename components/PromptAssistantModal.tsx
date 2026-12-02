import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  ClipboardPaste,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import {
  PROMPT_PRESETS,
  AI_CHATBOT_LINKS,
  PromptPresetId,
  buildFormattingPrompt,
  extractMarkdownFromAIResponse,
  computePreservationScore,
} from '../services/promptService';
import { copyTextToClipboard } from '../services/textUtils';
import { PreviewMode } from '../types';

interface PromptAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceMarkdown: string;
  previewMode: PreviewMode;
  onApplyFormatted: (formattedMarkdown: string) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PromptAssistantModal: React.FC<PromptAssistantModalProps> = ({
  isOpen,
  onClose,
  sourceMarkdown,
  previewMode,
  onApplyFormatted,
  showToast,
}) => {
  const [preset, setPreset] = useState<PromptPresetId>(
    previewMode === 'xh' ? 'xiaohongshu' : 'standard'
  );
  const [wrapInCodeBlock, setWrapInCodeBlock] = useState(true);
  const [includePageBreaks, setIncludePageBreaks] = useState(previewMode === 'xh');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);
  const [pastedResponse, setPastedResponse] = useState('');

  useEffect(() => {
    if (isOpen) {
      setHasCopied(false);
      setPastedResponse('');
      setShowAdvanced(false);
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

  const cleanedResult = useMemo(
    () => extractMarkdownFromAIResponse(pastedResponse),
    [pastedResponse]
  );

  const preservationScore = useMemo(() => {
    if (!cleanedResult.markdown || !sourceMarkdown.trim()) return null;
    return computePreservationScore(sourceMarkdown, cleanedResult.markdown);
  }, [sourceMarkdown, cleanedResult.markdown]);

  if (!isOpen) return null;

  const hasSourceText = sourceMarkdown.trim().length > 0;

  const handleCopyPrompt = async () => {
    if (!hasSourceText) {
      showToast('编辑器当前为空，请先输入或粘贴原文', 'info');
      return;
    }

    const ok = await copyTextToClipboard(assembledPrompt);
    if (ok) {
      setHasCopied(true);
      showToast('已复制 Prompt + 原文，去粘贴给任意 AI 吧！', 'success');
    } else {
      setShowAdvanced(true);
      showToast('自动复制受限，请展开下方预览框手动全选复制', 'error');
    }
  };

  const handlePasteFromClipboard = async () => {
    if (!navigator.clipboard?.readText) {
      showToast('当前浏览器不支持自动读取剪贴板，请直接点击下方输入框粘贴', 'info');
      return;
    }
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText.trim()) {
        showToast('剪贴板为空，请先复制 AI 回复内容', 'info');
        return;
      }
      setPastedResponse(clipText);
      showToast('已从剪贴板读取内容', 'success');
    } catch {
      showToast('未获得剪贴板权限，请直接在下方输入框粘贴', 'info');
    }
  };

  const handleApply = () => {
    if (!cleanedResult.markdown) {
      showToast('请先粘贴 AI 生成的 Markdown 内容', 'info');
      return;
    }
    onApplyFormatted(cleanedResult.markdown);
    onClose();
  };

  const activePreset = PROMPT_PRESETS.find((p) => p.id === preset) || PROMPT_PRESETS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1c1917]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-assistant-title"
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-2xl sm:rounded-2xl shadow-[0_20px_50px_-14px_rgba(28,25,23,0.3)] border border-[#e5dfd5] max-h-[90dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#efeae1] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#a63422]/10 text-[#a63422] flex items-center justify-center">
              <Sparkles size={16} />
            </div>
            <div>
              <h2 id="prompt-assistant-title" className="text-base font-bold text-[#1c1917] leading-tight">
                AI 排版助手
              </h2>
              <p className="text-xs text-[#57534e]">
                复制指令给任意大模型，再把 Markdown 结果粘回
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-[#57534e] hover:text-[#1c1917] hover:bg-[#f5f2ec] transition-colors"
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Step 1: Copy Prompt */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1c1917]">
                第一步：复制排版指令 + 原文
              </h3>
              <span className="text-xs text-[#57534e] tabular-nums">
                原文 {sourceMarkdown.trim().length} 字
              </span>
            </div>

            {!hasSourceText && (
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                <AlertTriangle size={15} className="shrink-0" />
                <span>编辑器当前为空，请先输入或粘贴文章正文后再复制指令。</span>
              </div>
            )}

            {/* Preset Pills */}
            <div className="grid grid-cols-3 gap-2">
              {PROMPT_PRESETS.map((item) => {
                const selected = item.id === preset;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPreset(item.id);
                      setHasCopied(false);
                    }}
                    className={`flex flex-col items-start px-3 py-2 rounded-xl border text-left transition-colors ${
                      selected
                        ? 'border-[#1c1917] bg-[#faf8f4] text-[#1c1917]'
                        : 'border-[#e5dfd5] bg-white text-[#57534e] hover:border-[#c8bfb0]'
                    }`}
                  >
                    <span className="text-xs font-bold">{item.name}</span>
                    <span className={`text-[11px] mt-0.5 ${selected ? 'text-[#a63422] font-medium' : 'text-[#57534e]'}`}>
                      {item.badge}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#57534e] leading-relaxed">
              {activePreset.description}
            </p>

            {/* Primary Copy CTA */}
            <button
              type="button"
              onClick={handleCopyPrompt}
              disabled={!hasSourceText}
              className={`w-full flex items-center justify-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                hasCopied
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-[#1c1917] hover:bg-[#2e2925] text-[#faf8f4]'
              }`}
            >
              {hasCopied ? <Check size={17} /> : <Copy size={17} />}
              <span>{hasCopied ? '已复制 Prompt + 原文（再次点击可重复制）' : '一键复制 Prompt + 原文'}</span>
            </button>

            {/* Quick AI Launch + Progressive Disclosure for Advanced Options & Preview */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-[#57534e]">打开：</span>
                {AI_CHATBOT_LINKS.map((bot) => (
                  <a
                    key={bot.name}
                    href={bot.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md bg-[#f5f2ec] hover:bg-[#ebe5da] text-xs font-medium text-[#2b2118] transition-colors"
                  >
                    <span>{bot.name}</span>
                    <ExternalLink size={11} />
                  </a>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#57534e] hover:text-[#1c1917] transition-colors"
              >
                {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                <span>{showAdvanced ? '收起指令与选项' : '指令选项与预览'}</span>
              </button>
            </div>

            {showAdvanced && (
              <div className="space-y-2.5 pt-2 border-t border-[#efeae1]">
                <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#44403c]">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={wrapInCodeBlock}
                      onChange={(e) => {
                        setWrapInCodeBlock(e.target.checked);
                        setHasCopied(false);
                      }}
                      className="rounded border-[#c8bfb0] accent-[#a63422]"
                    />
                    <span>让 AI 用代码块回复（更易复制）</span>
                  </label>

                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includePageBreaks}
                      onChange={(e) => {
                        setIncludePageBreaks(e.target.checked);
                        setHasCopied(false);
                      }}
                      className="rounded border-[#c8bfb0] accent-[#a63422]"
                    />
                    <span>附带分页符建议</span>
                  </label>
                </div>

                <textarea
                  readOnly
                  value={assembledPrompt}
                  onFocus={(e) => e.target.select()}
                  rows={6}
                  aria-label="完整 Prompt 预览"
                  className="w-full p-3 rounded-xl bg-[#faf8f4] border border-[#e5dfd5] font-editor-mono text-xs text-[#2b2118] leading-relaxed resize-none focus:outline-none"
                />
              </div>
            )}
          </section>

          <div className="border-t border-[#efeae1]" />

          {/* Step 2: Paste Back & Apply */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#1c1917]">
                第二步：粘贴 AI 返回的 Markdown
              </h3>
              <button
                type="button"
                onClick={handlePasteFromClipboard}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#8f2919] bg-[#a63422]/10 hover:bg-[#a63422]/15 transition-colors"
              >
                <ClipboardPaste size={13} />
                <span>从剪贴板粘贴</span>
              </button>
            </div>

            <textarea
              value={pastedResponse}
              onChange={(e) => setPastedResponse(e.target.value)}
              placeholder="把 AI 返回的排版结果粘贴到这里（外层包含 ```markdown 代码块时会自动剥离）..."
              rows={4}
              aria-label="粘贴 AI 返回的 Markdown"
              className="w-full p-3 rounded-xl bg-[#faf8f4] border border-[#e5dfd5] font-editor-mono text-base sm:text-xs text-[#1c1917] placeholder:text-[#6b655e] leading-relaxed resize-none focus:outline-none focus:bg-white focus:border-[#a63422] transition-colors"
            />

            {pastedResponse.trim().length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {cleanedResult.strippedCodeFence && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 font-medium">
                    <CheckCircle2 size={13} />
                    已自动去除外层代码块标记
                  </span>
                )}
                {preservationScore !== null && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-medium tabular-nums ${
                      preservationScore >= 85
                        ? 'bg-[#f5f2ec] text-[#2b2118]'
                        : 'bg-amber-50 text-amber-900'
                    }`}
                  >
                    {preservationScore < 85 && <AlertTriangle size={13} />}
                    原文保留度约 {preservationScore}%
                    {preservationScore < 85 ? '（AI 可能改写或遗漏了部分文字）' : ''}
                  </span>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#efeae1] bg-[#faf8f4] flex items-center justify-between gap-3 shrink-0 pb-safe">
          <span className="text-xs text-[#57534e] hidden sm:inline">
            替换后可在底栏随时「撤销」恢复原文
          </span>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-10 rounded-xl text-xs font-semibold text-[#44403c] hover:bg-[#ebe5da] transition-colors"
            >
              关闭
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!cleanedResult.markdown}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 h-10 rounded-xl text-xs font-semibold text-white bg-[#a63422] hover:bg-[#8b2818] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>应用到编辑器</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
