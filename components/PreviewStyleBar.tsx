import React, { useState, useRef, useEffect } from 'react';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  ThemeConfig,
  TypographyConfig,
  LayoutDensity,
  FontStyleChoice,
  FrameStyleChoice,
  PreviewMode,
} from '../types';

interface PreviewStyleBarProps {
  themes: ThemeConfig[];
  currentThemeId: string;
  onThemeChange: (themeId: string) => void;
  typography: TypographyConfig;
  setTypography: (config: TypographyConfig) => void;
  previewMode: PreviewMode;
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

export const PreviewStyleBar: React.FC<PreviewStyleBarProps> = ({
  themes,
  currentThemeId,
  onThemeChange,
  typography,
  setTypography,
  previewMode,
}) => {
  const [isTypeOpen, setIsTypeOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isTypeOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsTypeOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsTypeOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isTypeOpen]);

  const currentSizeLabel =
    FONT_SIZE_OPTIONS.find((o) => o.value === typography.fontSize)?.label || '中';
  const currentDensityLabel =
    DENSITY_OPTIONS.find((o) => o.value === typography.lineHeight)?.label || '呼吸';
  const currentFontStyle = typography.fontStyle || 'auto';
  const currentFrameStyle = typography.frameStyle || 'single';
  const motifsEnabled = typography.enableMotifs !== false;
  const pageNumbersEnabled = typography.showPageNumbers !== false;

  return (
    <div className="hidden md:flex relative shrink-0 bg-[#f8f9fa] border-b border-[#dfe3e8] px-3 sm:px-5 py-2 items-center justify-between gap-2 z-30">
      {/* Primary Visual Choice: 6 Editorial Ink & Paper Swatches */}
      <div
        role="radiogroup"
        aria-label="纸面与油墨主题"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
      >
        {themes.map((theme) => {
          const active = theme.id === currentThemeId;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onThemeChange(theme.id)}
              className={`flex items-center justify-center gap-1.5 h-8 rounded-full text-xs font-medium shrink-0 transition-colors ${
                active
                  ? 'bg-[#1c1917] text-[#faf8f4] px-3 shadow-sm'
                  : 'bg-white border border-[#e5dfd5] text-[#44403c] hover:border-[#c8bfb0] w-8 sm:w-auto sm:px-2.5'
              }`}
              title={`${theme.name}：${theme.subtitle}`}
              aria-label={`主题 ${theme.name}（${theme.subtitle}）`}
            >
              <span
                className={`relative w-3.5 h-3.5 rounded-full shrink-0 ${theme.swatch} ${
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
              <span className={active ? 'inline' : 'hidden sm:inline'}>{theme.name}</span>
            </button>
          );
        })}
      </div>

      {/* Progressive Disclosure: Typography, Frame, Motif & Custom Footer */}
      <div className="relative shrink-0" ref={popoverRef}>
        <button
          type="button"
          onClick={() => setIsTypeOpen((prev) => !prev)}
          aria-expanded={isTypeOpen}
          aria-haspopup="dialog"
          className={`flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-colors ${
            isTypeOpen
              ? 'bg-[#1c1917] text-[#faf8f4] border-[#1c1917]'
              : 'bg-white text-[#44403c] border-[#e5dfd5] hover:border-[#c8bfb0]'
          }`}
          title="调整字号、呼吸度、版心外框、图案装饰与自定义页脚"
        >
          <SlidersHorizontal size={13} />
          <span>版式</span>
          <span className={`hidden sm:inline ${isTypeOpen ? 'text-white/80' : 'text-[#57534e]'}`}>
            · {currentSizeLabel}/{currentDensityLabel}
          </span>
        </button>

        {isTypeOpen && (
          <div
            role="dialog"
            aria-label="版式参数设置"
            className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-[0_14px_36px_-8px_rgba(28,25,23,0.2)] border border-[#e5dfd5] p-3.5 z-40 space-y-3.5"
          >
            {/* 1. 4-Tier Font Size */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#44403c]">字号大小</div>
              <div className="grid grid-cols-4 gap-1 bg-[#f5f2ec] p-1 rounded-lg">
                {FONT_SIZE_OPTIONS.map((opt) => {
                  const selected = typography.fontSize === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, fontSize: opt.value })}
                      className={`h-7 rounded-md text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e] hover:text-[#1c1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Consolidated 3-Tier Layout Density */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#44403c]">版面呼吸</span>
                <span className="text-[11px] text-[#78716c]">联动字距 · 行距 · 段距 · 留白</span>
              </div>
              <div className="grid grid-cols-3 gap-1 bg-[#f5f2ec] p-1 rounded-lg">
                {DENSITY_OPTIONS.map((opt) => {
                  const selected = typography.lineHeight === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, lineHeight: opt.value })}
                      className={`h-7 rounded-md text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e] hover:text-[#1c1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Optional Margin Frame */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#44403c]">版心外框</div>
              <div className="grid grid-cols-3 gap-1 bg-[#f5f2ec] p-1 rounded-lg">
                {FRAME_STYLE_OPTIONS.map((opt) => {
                  const selected = currentFrameStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, frameStyle: opt.value })}
                      className={`h-7 rounded-md text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e] hover:text-[#1c1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Font Style Override */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#44403c]">字体气质</div>
              <div className="grid grid-cols-3 gap-1 bg-[#f5f2ec] p-1 rounded-lg">
                {FONT_STYLE_OPTIONS.map((opt) => {
                  const selected = currentFontStyle === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTypography({ ...typography, fontStyle: opt.value })}
                      className={`h-7 rounded-md text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-white text-[#1c1917] shadow-sm font-semibold'
                          : 'text-[#57534e] hover:text-[#1c1917]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Progressive Toggles & Optional User Footer */}
            <div className="pt-2 border-t border-[#efeae1] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#44403c]">
                  <Sparkles size={13} className="text-[#a63422]" />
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
                      : 'bg-[#f5f2ec] text-[#57534e] hover:text-[#1c1917]'
                  }`}
                >
                  {motifsEnabled ? '已开启' : '已关闭'}
                </button>
              </div>

              {previewMode === 'xh' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#44403c]">分页页码</span>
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
                        : 'bg-[#f5f2ec] text-[#57534e] hover:text-[#1c1917]'
                    }`}
                  >
                    {pageNumbersEnabled ? '显示' : '隐藏'}
                  </button>
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="orca-custom-footer"
                  className="block text-xs font-semibold text-[#44403c]"
                >
                  页脚署名 <span className="font-normal text-[#78716c]">（留空则不显示任何页脚）</span>
                </label>
                <input
                  id="orca-custom-footer"
                  type="text"
                  value={typography.customFooter || ''}
                  onChange={(e) => setTypography({ ...typography, customFooter: e.target.value })}
                  placeholder="例如：@你的署名 或 文章出处"
                  maxLength={60}
                  className="w-full h-8 px-2.5 rounded-lg bg-[#faf8f4] border border-[#e5dfd5] text-xs text-[#1c1917] placeholder:text-[#9c9488] focus:outline-none focus:bg-white focus:border-[#a63422]"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
