import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Image as ImageIcon,
  Grid,
  Presentation,
  FileStack,
  Loader2,
} from 'lucide-react';
import { PreviewMode, ExportAction } from '../types';

interface ToolbarProps {
  onExportLong: () => void;
  onCopy: () => void;
  onPDF: () => void;
  onXiaohongshu: () => void;
  previewMode: PreviewMode;
  setPreviewMode: (mode: PreviewMode) => void;
  exportingAction: ExportAction;
}

const Toolbar: React.FC<ToolbarProps> = ({
  onExportLong,
  onCopy,
  onPDF,
  onXiaohongshu,
  previewMode,
  setPreviewMode,
  exportingAction,
}) => {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isExportMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsExportMenuOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExportMenuOpen]);

  const isBusy = exportingAction !== null;

  return (
    <header className="relative h-14 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 bg-white border-b border-[#e5dfd5] z-40 select-none">
      {/* 1. Identity */}
      <div className="flex items-center gap-2 shrink-0">
        <img src="/logo.png" alt="OrcaInsta" className="w-7 h-7 sm:w-8 sm:h-8 object-contain" />
        <span className="hidden sm:inline text-base font-bold tracking-tight text-[#1c1917]">
          OrcaInsta
        </span>
      </div>

      {/* 2. Output Mode Switcher */}
      <div className="flex items-center bg-[#eef0f3] p-1 rounded-xl border border-[#dfe3e8] shrink-0">
        <button
          type="button"
          onClick={() => setPreviewMode('long')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            previewMode === 'long'
              ? 'bg-white shadow-sm text-[#1c1917]'
              : 'text-[#44403c] hover:text-[#1c1917]'
          }`}
          title="长图模式"
        >
          <Presentation size={14} />
          <span>长图</span>
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode('xh')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
            previewMode === 'xh'
              ? 'bg-white shadow-sm text-[#a63422]'
              : 'text-[#44403c] hover:text-[#1c1917]'
          }`}
          title="小红书 3:4 分页模式"
        >
          <FileStack size={14} />
          <span>分页</span>
        </button>
      </div>

      {/* 3. Primary Export Action */}
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setIsExportMenuOpen((prev) => !prev)}
          className="flex items-center gap-1.5 h-9 px-3.5 sm:px-4 text-xs font-semibold text-[#faf8f4] bg-[#1c1917] hover:bg-[#2e2925] disabled:opacity-60 rounded-xl transition-colors"
          title="导出作品"
          aria-expanded={isExportMenuOpen}
          aria-haspopup="menu"
        >
          {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          <span>{isBusy ? '导出中' : '导出'}</span>
          {isExportMenuOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>

        {isExportMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-[0_14px_34px_-10px_rgba(28,25,23,0.2)] border border-[#e5dfd5] overflow-hidden z-50 py-1.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsExportMenuOpen(false);
                onExportLong();
              }}
              className="w-full text-left px-3.5 py-2.5 text-sm text-[#1c1917] hover:bg-[#faf8f4] flex items-center gap-3 transition-colors"
            >
              <div className="bg-[#f5f2ec] p-2 rounded-lg text-[#1e4e68] shrink-0">
                <ImageIcon size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-xs text-[#1c1917] flex items-center gap-1.5">
                  <span>导出长图</span>
                  {previewMode === 'long' && (
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#f5f2ec] text-[#1e4e68] font-semibold">
                      当前
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#57534e]">1080px 宽高清 PNG</div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsExportMenuOpen(false);
                onXiaohongshu();
              }}
              className="w-full text-left px-3.5 py-2.5 text-sm text-[#1c1917] hover:bg-[#faf8f4] flex items-center gap-3 transition-colors"
            >
              <div className="bg-[#a63422]/10 p-2 rounded-lg text-[#a63422] shrink-0">
                <Grid size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-xs text-[#1c1917] flex items-center gap-1.5">
                  <span>导出分页图片</span>
                  {previewMode === 'xh' && (
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#a63422]/10 text-[#a63422] font-semibold">
                      当前
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#57534e]">3:4 卡片打包下载 (ZIP)</div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsExportMenuOpen(false);
                onCopy();
              }}
              className="w-full text-left px-3.5 py-2.5 text-sm text-[#1c1917] hover:bg-[#faf8f4] flex items-center gap-3 transition-colors"
            >
              <div className="bg-[#f5f2ec] p-2 rounded-lg text-[#44403c] shrink-0">
                <Copy size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-xs text-[#1c1917]">复制长图</div>
                <div className="text-[11px] text-[#57534e]">写入系统剪贴板</div>
              </div>
            </button>

            <div className="my-1 border-t border-[#efeae1]" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsExportMenuOpen(false);
                onPDF();
              }}
              className="w-full text-left px-3.5 py-2.5 text-sm text-[#1c1917] hover:bg-[#faf8f4] flex items-center gap-3 transition-colors"
            >
              <div className="bg-[#f5f2ec] p-2 rounded-lg text-[#9a3d1d] shrink-0">
                <FileText size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-xs text-[#1c1917]">导出 PDF</div>
                <div className="text-[11px] text-[#57534e]">A4 纵向打印文档</div>
              </div>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Toolbar;
