import React, { useState, useEffect, useRef } from 'react';
import {
  PenLine,
  Eye,
  Trash2,
  Undo2,
  SlidersHorizontal,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import {
  ThemeConfig,
  TypographyConfig,
  LayoutDensity,
  FontStyleChoice,
  FrameStyleChoice,
  PreviewMode,
} from '../types';

interface BottomBarProps {
  activeTab: 'editor' | 'preview';
  onTabChange: (tab: 'editor' | 'preview') => void;
  themes: ThemeConfig[];
  currentTheme: ThemeConfig;
  onThemeChange: (themeId: string) => void;
  typography: TypographyConfig;
  setTypography: (config: TypographyConfig) => void;
  previewMode: PreviewMode;
  onOpenClearModal: () => void;
  canUndo: boolean;
  onUndo: () => void;
}

const FONT_SIZE_OPTIONS: { value: TypographyConfig['fontSize']; label: string }[] = [
  { value: 'sm', label: '小' },
  { value: 'base', label: '中' },
  { value: 'lg', label: '大' },
  { value: 'xl', label: '特大' },
];

const DENSITY_OPTIONS: { value: LayoutDensity; label: string }[] = [
  { value: 'compact', label: '紧凑' },
  { value: 'balanced', label: '舒展' },
  { value: 'airy', label: '呼吸' },
];

const FONT_STYLE_OPTIONS: { value: FontStyleChoice; label: string }[] = [
  { value: 'auto', label: '随主题' },
  { value: 'sans', label: '黑体' },
  { value: 'serif', label: '宋体' },
];

const FRAME_STYLE_OPTIONS: { value: FrameStyleChoice; label: string }[] = [
  { value: 'none', label: '无框' },
  { value: 'single', label: '细线框' },
  { value: 'double', label: '双线框' },
];

export const BottomBar: React.FC<BottomBarProps> = ({
  activeTab,
  onTabChange,
  themes,
  currentTheme,
  onThemeChange,
  typography,
  setTypography,
  previewMode,
  onOpenClearModal,
  canUndo,
  onUndo,
}) => {
  const [isStyleSheetOpen, setIsStyleSheetOpen] = useState(false);
  const [showMoreStyle, setShowMoreStyle] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  // Close style sheet when switching away from preview
  useEffect(() => {
    if (activeTab !== 'preview') {
      setIsStyleSheetOpen(false);
    }
  }, [activeTab]);

  // Close style sheet on outside click or Escape
  useEffect(() => {
    if (!isStyleSheetOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsStyleSheetOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsStyleSheetOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isStyleSheetOpen]);

  const currentFontStyle = typography.fontStyle || 'auto';
  const currentFrameStyle = typography.frameStyle || 'single';
  const motifsEnabled = typography.enableMotifs !== false;
  const pageNumbersEnabled = typography.showPageNumbers !== false;

  return (
    <div
      ref={dockRef}
      className="md:hidden fixed inset-x-0 bottom-safe-float z-30 pointer-events-none flex flex-col items-center px-3.5 gap-2.5"
    >
      {/* Progressive Floating Theme & Style Sheet (Preview Only) */}
      {activeTab === 'preview' && isStyleSheetOpen && (
        <div
          role="dialog"
          aria-label="主题与版式设置"
          className="pointer-events-auto w-full max-w-sm bg-white/95 backdrop-blur-xl rounded-2xl shadow-[0_18px_46px_-10px_rgba(28,25,23,0.28)] border border-[#e5dfd5] p-3.5 space-y-3 max-h-[62dvh] overflow-y-auto"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-[#1c1917]">主题与版式</span>
              <span className="text-[11px] text-[#78716c] truncate">
                {currentTheme.name} · {currentTheme.subtitle.split('·')[0].trim()}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsStyleSheetOpen(false)}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-[#78716c] hover:text-[#1c1917] hover:bg-[#f5f2ec]"
              aria-label="收起样式面板"
            >
              <X size={15} />
            </button>
          </div>

          {/* 6 Editorial Swatches */}
          <div
            role="radiogroup"
            aria-label="纸面与油墨主题"
            className="grid grid-cols-6 gap-1.5"
          >
            {themes.map((theme) => {
              const active = theme.id === currentTheme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onThemeChange(theme.id)}
                  className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl border text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-[#1c1917] text-[#faf8f4] border-[#1c1917] shadow-sm'
                      : 'bg-[#faf8f4] text-[#44403c] border-[#ebe5da] active:bg-[#f0eae0]'
                  }`}
                  aria-label={`主题 ${theme.name}`}
                >
                  <span
                    className={`relative w-4 h-4 rounded-full shrink-0 ${theme.swatch} ${
                      active ? 'ring-1 ring-white/75' : ''
                    }`}
                  >
                    {theme.swatchDot && (
                      <span
                        aria-hidden="true"
                        className="absolute right-[1.5px] bottom-[1.5px] w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: theme.swatchDot }}
                      />
                    )}
                  </span>
                  <span>{theme.name}</span>
                </button>
              );
            })}
          </div>

          {/* Primary Typography Row: Font Size + Density */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[#57534e]">字号</div>
              <div className="grid grid-cols-4 gap-0.5 bg-[#f3f0ea] p-0.5 rounded-lg">
                {FONT_SIZE_OPTIONS.map((opt) => {
                  const selected = typography.fontSize === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, fontSize: opt.value })}
                      className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-[#57534e]">呼吸度</div>
              <div className="grid grid-cols-3 gap-0.5 bg-[#f3f0ea] p-0.5 rounded-lg">
                {DENSITY_OPTIONS.map((opt) => {
                  const selected = typography.lineHeight === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, lineHeight: opt.value })}
                      className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Progressive Disclosure: Secondary Controls */}
          <div className="pt-1 border-t border-[#f0ebe2]">
            <button
              type="button"
              onClick={() => setShowMoreStyle((prev) => !prev)}
              className="w-full flex items-center justify-between py-1 text-[11px] font-medium text-[#57534e] hover:text-[#1c1917]"
            >
              <span>更多设置（外框 · 字体 · 装饰 · 页脚）</span>
              {showMoreStyle ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showMoreStyle && (
              <div className="pt-2.5 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[#57534e]">版心外框</div>
                    <div className="grid grid-cols-3 gap-0.5 bg-[#f3f0ea] p-0.5 rounded-lg">
                      {FRAME_STYLE_OPTIONS.map((opt) => {
                        const selected = currentFrameStyle === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setTypography({ ...typography, frameStyle: opt.value })}
                            className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                              selected
                                ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                                : 'text-[#57534e]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[#57534e]">字体气质</div>
                    <div className="grid grid-cols-3 gap-0.5 bg-[#f3f0ea] p-0.5 rounded-lg">
                      {FONT_STYLE_OPTIONS.map((opt) => {
                        const selected = currentFontStyle === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setTypography({ ...typography, fontStyle: opt.value })}
                            className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                              selected
                                ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                                : 'text-[#57534e]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#44403c]">
                    <Sparkles size={12} className="text-[#a63422]" />
                    <span>图案装饰</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={motifsEnabled}
                    onClick={() => setTypography({ ...typography, enableMotifs: !motifsEnabled })}
                    className={`h-6 px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                      motifsEnabled
                        ? 'bg-[#1c1917] text-[#faf8f4]'
                        : 'bg-[#f3f0ea] text-[#57534e]'
                    }`}
                  >
                    {motifsEnabled ? '已开启' : '已关闭'}
                  </button>
                </div>

                {previewMode === 'xh' && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#44403c]">分页页码</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={pageNumbersEnabled}
                      onClick={() =>
                        setTypography({ ...typography, showPageNumbers: !pageNumbersEnabled })
                      }
                      className={`h-6 px-2.5 rounded-full text-[11px] font-semibold transition-colors ${
                        pageNumbersEnabled
                          ? 'bg-[#1c1917] text-[#faf8f4]'
                          : 'bg-[#f3f0ea] text-[#57534e]'
                      }`}
                    >
                      {pageNumbersEnabled ? '显示' : '隐藏'}
                    </button>
                  </div>
                )}

                <div className="space-y-1">
                  <label
                    htmlFor="orca-mobile-footer"
                    className="block text-[11px] font-semibold text-[#44403c]"
                  >
                    页脚署名 <span className="font-normal text-[#78716c]">（留空不显示）</span>
                  </label>
                  <input
                    id="orca-mobile-footer"
                    type="text"
                    value={typography.customFooter || ''}
                    onChange={(e) => setTypography({ ...typography, customFooter: e.target.value })}
                    placeholder="例如：@你的署名 或 文章出处"
                    maxLength={60}
                    className="w-full h-8 px-2.5 rounded-lg bg-[#faf8f4] border border-[#e5dfd5] text-xs text-[#1c1917] placeholder:text-[#9c9488] focus:outline-none focus:bg-white focus:border-[#a63422]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Capsule Dock */}
      <nav
        aria-label="移动端悬浮操作栏"
        className="pointer-events-auto flex items-center justify-center gap-2"
      >
        {/* 2-Tab Floating Mode Switch: Preview / Edit */}
        <div className="flex items-center bg-white/92 backdrop-blur-xl p-1 rounded-full border border-[#e5dfd5] shadow-[0_10px_28px_-6px_rgba(28,25,23,0.18)]">
          <button
            type="button"
            onClick={() => onTabChange('preview')}
            className={`flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold transition-all ${
              activeTab === 'preview'
                ? 'bg-[#1c1917] text-[#faf8f4] shadow-sm'
                : 'text-[#57534e] active:text-[#1c1917]'
            }`}
          >
            <Eye size={14} />
            <span>预览</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('editor')}
            className={`flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-semibold transition-all ${
              activeTab === 'editor'
                ? 'bg-[#1c1917] text-[#faf8f4] shadow-sm'
                : 'text-[#57534e] active:text-[#1c1917]'
            }`}
          >
            <PenLine size={14} />
            <span>编辑</span>
          </button>
        </div>

        {/* Contextual Floating Action next to Tab Switch */}
        {activeTab === 'preview' ? (
          <button
            type="button"
            onClick={() => setIsStyleSheetOpen((prev) => !prev)}
            aria-expanded={isStyleSheetOpen}
            aria-haspopup="dialog"
            className={`flex items-center gap-2 h-11 px-3.5 rounded-full border text-xs font-semibold backdrop-blur-xl shadow-[0_10px_28px_-6px_rgba(28,25,23,0.18)] transition-all ${
              isStyleSheetOpen
                ? 'bg-[#1c1917] text-[#faf8f4] border-[#1c1917]'
                : 'bg-white/92 text-[#1c1917] border-[#e5dfd5] active:bg-[#f5f2ec]'
            }`}
            title="切换主题与版式"
          >
            <span
              className={`relative w-3.5 h-3.5 rounded-full shrink-0 ${currentTheme.swatch} ${
                isStyleSheetOpen ? 'ring-1 ring-white/75' : ''
              }`}
            >
              {currentTheme.swatchDot && (
                <span
                  aria-hidden="true"
                  className="absolute right-[1.5px] bottom-[1.5px] w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: currentTheme.swatchDot }}
                />
              )}
            </span>
            <span>{currentTheme.name}</span>
            <SlidersHorizontal size={13} className="opacity-75" />
          </button>
        ) : (
          <div className="flex items-center gap-2">
            {canUndo && (
              <button
                type="button"
                onClick={onUndo}
                className="flex items-center gap-1.5 h-11 px-3.5 rounded-full bg-emerald-50/95 backdrop-blur-xl border border-emerald-200 text-emerald-800 text-xs font-semibold shadow-[0_10px_24px_-6px_rgba(16,185,129,0.2)] active:bg-emerald-100 transition-colors"
                title="撤销上次操作"
              >
                <Undo2 size={14} />
                <span>撤销</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenClearModal}
              className="flex items-center gap-1.5 h-11 px-3.5 rounded-full bg-white/92 backdrop-blur-xl border border-[#e5dfd5] text-[#1c1917] active:bg-[#f5f2ec] text-xs font-semibold shadow-[0_10px_28px_-6px_rgba(28,25,23,0.18)] transition-colors"
              title="清空或粘贴新内容"
            >
              <Trash2 size={14} className="text-[#a63422]" />
              <span>清空</span>
            </button>
          </div>
        )}
      </nav>
    </div>
  );
};
