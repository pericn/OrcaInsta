import React from 'react';
import { PenLine, Eye, Download, Loader2 } from 'lucide-react';
import { PreviewMode, ExportAction } from '../types';

interface BottomBarProps {
  activeTab: 'editor' | 'preview';
  onTabChange: (tab: 'editor' | 'preview') => void;
  onPrimaryExport: () => void;
  previewMode: PreviewMode;
  exportingAction: ExportAction;
}

export const BottomBar: React.FC<BottomBarProps> = ({
  activeTab,
  onTabChange,
  onPrimaryExport,
  previewMode,
  exportingAction,
}) => {
  const isBusy = exportingAction !== null;

  return (
    <nav
      aria-label="移动端底部导航"
      className="md:hidden shrink-0 w-full bg-white px-3 pt-2 pb-safe z-30 flex items-center justify-between gap-2 border-t border-[#e5dfd5]"
    >
      {/* Distilled 2-Tab Switcher (>= 44px touch targets) */}
      <div className="flex bg-[#eef0f3] p-1 rounded-xl border border-[#dfe3e8]">
        <button
          type="button"
          onClick={() => onTabChange('editor')}
          className={`flex items-center gap-1.5 h-10 px-4 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'editor'
              ? 'bg-white text-[#1c1917] shadow-sm'
              : 'text-[#44403c]'
          }`}
        >
          <PenLine size={15} />
          <span>编辑</span>
        </button>
        <button
          type="button"
          onClick={() => onTabChange('preview')}
          className={`flex items-center gap-1.5 h-10 px-4 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'preview'
              ? 'bg-white text-[#1c1917] shadow-sm'
              : 'text-[#44403c]'
          }`}
        >
          <Eye size={15} />
          <span>预览</span>
        </button>
      </div>

      {/* Mode-Aware Primary CTA */}
      <button
        type="button"
        disabled={isBusy}
        onClick={onPrimaryExport}
        className="flex items-center gap-1.5 h-11 px-4 bg-[#1c1917] active:bg-[#2e2925] disabled:opacity-60 text-[#faf8f4] text-xs font-semibold rounded-xl transition-colors"
        title={previewMode === 'xh' ? '导出分页卡片 ZIP' : '导出高清长图'}
      >
        {isBusy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
        <span>{previewMode === 'xh' ? '导出分页' : '导出长图'}</span>
      </button>
    </nav>
  );
};
