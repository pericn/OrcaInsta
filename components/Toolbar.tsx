import React, { useState, useEffect, useRef } from 'react';
import {
  MoreHorizontal,
  X,
  Copy,
  FileText,
  Image as ImageIcon,
  Grid,
  Presentation,
  FileStack,
  Sparkles,
  BookOpen,
  Smartphone,
  Loader2,
} from 'lucide-react';
import { PreviewMode, ExportAction } from '../types';

interface ToolbarProps {
  onExportImage: () => void;
  onCopy: () => void;
  onPDF: () => void;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  exportingAction: ExportAction;
  onOpenAIFormatting: () => void;
  onLoadSample: () => void;
  onOpenInstallGuide: () => void;
  isStandalone?: boolean;
}

const Toolbar: React.FC<ToolbarProps> = ({
  onExportImage,
  onCopy,
  onPDF,
  previewMode,
  setPreviewMode,
  exportingAction,
  onOpenAIFormatting,
  onLoadSample,
  onOpenInstallGuide,
  isStandalone = false,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const isBusy = exportingAction !== null;

  return (
    <header className="relative shrink-0 bg-white pt-safe border-b border-[#ebe6dd] z-40 select-none">
      <div className="h-12 sm:h-14 flex items-center justify-between gap-2 px-3.5 sm:px-5">
        {/* Left: Clean Brand Identity + Subtle Mode Indicator */}
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/logo.png"
            alt="OrcaInsta"
            className="w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0"
          />
          <span className="text-sm sm:text-base font-bold tracking-tight text-[#1c1917] truncate">
            OrcaInsta
          </span>
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors shrink-0 ${
              previewMode === 'xh'
                ? 'bg-[#a63422]/10 text-[#a63422]'
                : 'bg-[#f3f0ea] text-[#57534e]'
            }`}
            title="点击打开菜单切换模式"
          >
            {previewMode === 'xh' ? '3:4 分页' : '长图'}
          </button>
        </div>

        {/* Right: Single Unified "···" Menu Button (Mode + Export + AI + Sample) */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            className={`flex items-center justify-center gap-1.5 h-9 min-w-[2.25rem] px-1.5 rounded-xl transition-colors ${
              isBusy
                ? 'text-[#1c1917]'
                : isMenuOpen
                  ? 'text-[#1c1917] opacity-80'
                  : 'text-[#1c1917] active:opacity-50'
            }`}
            title="菜单与导出"
            aria-label="打开菜单"
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
          >
            {isBusy ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                <span className="text-xs font-semibold">导出中</span>
              </>
            ) : isMenuOpen ? (
              <X size={20} strokeWidth={2} />
            ) : (
              <MoreHorizontal size={22} strokeWidth={2} />
            )}
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-[0_18px_44px_-10px_rgba(28,25,23,0.24)] border border-[#e5dfd5] overflow-hidden z-50 p-2.5 space-y-2.5"
            >
              {/* 1. Output Mode Switcher */}
              <div>
                <div className="text-[11px] font-semibold text-[#78716c] px-1 mb-1.5">
                  排版模式
                </div>
                <div className="grid grid-cols-2 gap-1 bg-[#f3f0ea] p-1 rounded-xl">
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={previewMode === 'long'}
                    onClick={() => {
                      setPreviewMode('long');
                      setIsMenuOpen(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
                      previewMode === 'long'
                        ? 'bg-white text-[#1c1917] shadow-sm'
                        : 'text-[#57534e] hover:text-[#1c1917]'
                    }`}
                  >
                    <Presentation size={14} />
                    <span>长图模式</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={previewMode === 'xh'}
                    onClick={() => {
                      setPreviewMode('xh');
                      setIsMenuOpen(false);
                    }}
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg text-xs font-semibold transition-colors ${
                      previewMode === 'xh'
                        ? 'bg-white text-[#a63422] shadow-sm'
                        : 'text-[#57534e] hover:text-[#1c1917]'
                    }`}
                  >
                    <FileStack size={14} />
                    <span>分页模式</span>
                  </button>
                </div>
              </div>

              <div className="border-t border-[#f0ebe2]" />

              {/* 2. Export Actions inside Menu */}
              <div>
                <div className="text-[11px] font-semibold text-[#78716c] px-1 mb-1.5">
                  导出作品
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportImage();
                    }}
                    className="col-span-2 flex items-center gap-2 px-2.5 py-2.5 rounded-xl text-left text-xs font-semibold bg-[#1c1917] text-[#faf8f4] hover:bg-[#2e2925] transition-colors disabled:opacity-50"
                  >
                    {previewMode === 'xh' ? <Grid size={14} /> : <ImageIcon size={14} />}
                    <span>{previewMode === 'xh' ? '导出分页' : '导出长图'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onCopy();
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium bg-[#faf8f4] text-[#44403c] border border-[#ebe5da] hover:bg-[#f2ede4] transition-colors disabled:opacity-50"
                  >
                    <Copy size={13} className="shrink-0" />
                    <span className="truncate">复制长图</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBusy}
                    onClick={() => {
                      setIsMenuOpen(false);
                      onPDF();
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-xs font-medium bg-[#faf8f4] text-[#44403c] border border-[#ebe5da] hover:bg-[#f2ede4] transition-colors disabled:opacity-50"
                  >
                    <FileText size={13} className="shrink-0" />
                    <span className="truncate">导出 PDF</span>
                  </button>
                </div>
              </div>

              <div className="border-t border-[#f0ebe2]" />

              {/* 3. Tools & Guide */}
              <div className="space-y-0.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onOpenAIFormatting();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf8f4] active:bg-[#f2ede4] flex items-center gap-2.5 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#a63422]/10 text-[#a63422] flex items-center justify-center shrink-0">
                    <Sparkles size={14} />
                  </div>
                  <span className="text-xs font-semibold text-[#1c1917]">AI 排版</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onLoadSample();
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf8f4] active:bg-[#f2ede4] flex items-center gap-2.5 transition-colors"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#f5f2ec] text-[#44403c] flex items-center justify-center shrink-0">
                    <BookOpen size={14} />
                  </div>
                  <span className="text-xs font-semibold text-[#1c1917]">示例文档</span>
                </button>

                {!isStandalone && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenInstallGuide();
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[#faf8f4] active:bg-[#f2ede4] flex items-center gap-2.5 transition-colors"
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#f5f2ec] text-[#57534e] flex items-center justify-center shrink-0">
                      <Smartphone size={14} />
                    </div>
                    <span className="text-xs font-semibold text-[#1c1917]">添加到桌面</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Toolbar;
