import React from 'react';
import { Scissors, Shrink, RotateCcw, ChevronDown } from 'lucide-react';
import { ViewportState } from '../services/viewportService';

interface KeyboardAccessoryBarProps {
  visible: boolean;
  viewport: ViewportState;
  hasMarkers: boolean;
  onInsertPageBreak: () => void;
  onInsertCompress: () => void;
  onClearMarkers: () => void;
  onDismissKeyboard: () => void;
}

const ACCESSORY_HEIGHT = 44;

export const KeyboardAccessoryBar: React.FC<KeyboardAccessoryBarProps> = ({
  visible,
  viewport,
  hasMarkers,
  onInsertPageBreak,
  onInsertCompress,
  onClearMarkers,
  onDismissKeyboard,
}) => {
  if (!visible) return null;

  // Pin directly above the live visualViewport bottom so iOS & Android virtual keyboards NEVER cover it
  const topPx = Math.max(0, Math.round(viewport.offsetTop + viewport.height - ACCESSORY_HEIGHT));

  return (
    <div
      role="toolbar"
      aria-label="编辑器快捷标记栏"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        top: `${topPx}px`,
        height: `${ACCESSORY_HEIGHT}px`,
      }}
      className="md:hidden z-40 bg-[#f8f6f2]/96 backdrop-blur-md border-t border-[#e5dfd5] px-2.5 flex items-center justify-between gap-1.5 shadow-[0_-4px_16px_-4px_rgba(28,25,23,0.1)]"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onInsertPageBreak}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#e5dfd5] active:bg-[#f2ebe0] text-xs font-semibold text-[#1c1917] shrink-0"
          title="插入强制分页符 (>>--->>)"
        >
          <Scissors size={13} className="text-[#a63422]" />
          <span>分页符</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onInsertCompress}
          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white border border-[#e5dfd5] active:bg-[#f2ebe0] text-xs font-semibold text-[#1c1917] shrink-0"
          title="插入同页压缩符 (<<---<<)"
        >
          <Shrink size={13} className="text-[#1e4e68]" />
          <span>压缩符</span>
        </button>

        {hasMarkers && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClearMarkers}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-xs font-medium text-[#57534e] active:bg-[#efeae1] active:text-[#a63422] shrink-0"
            title="清除文中所有分页与压缩标记"
          >
            <RotateCcw size={13} />
            <span>清标记</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onDismissKeyboard}
        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-semibold text-[#57534e] active:bg-[#ebe5da] shrink-0"
        aria-label="收起键盘"
      >
        <ChevronDown size={15} />
        <span>完成</span>
      </button>
    </div>
  );
};
