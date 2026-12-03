import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X, Info } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

interface ToastProps {
  message: string;
  type: ToastType;
  onClose: () => void;
  duration?: number;
}

export const Toast: React.FC<ToastProps> = ({
  message,
  type,
  onClose,
  duration = 2800,
}) => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const enterTimer = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(enterTimer);
  }, []);

  useEffect(() => {
    let exitDoneTimer: ReturnType<typeof setTimeout> | null = null;

    const dismissTimer = setTimeout(() => {
      setIsVisible(false);
      exitDoneTimer = setTimeout(onClose, 240);
    }, duration);

    return () => {
      clearTimeout(dismissTimer);
      if (exitDoneTimer) clearTimeout(exitDoneTimer);
    };
  }, [duration, message, onClose]);

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />;
      case 'error':
        return <AlertCircle size={16} className="text-[#a63422] shrink-0" />;
      case 'info':
        return <Info size={16} className="text-[#1e4e68] shrink-0" />;
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.875rem)' }}
      className={`fixed left-1/2 -translate-x-1/2 z-[100] w-max max-w-[calc(100vw-2rem)] flex items-center gap-2.5 px-4 py-2.5 rounded-xl shadow-[0_12px_28px_-8px_rgba(28,25,23,0.2)] border transition-all duration-200 ease-out bg-white border-[#e5dfd5] text-[#1c1917] ${
        isVisible
          ? 'translate-y-0 opacity-100 scale-100'
          : '-translate-y-2 opacity-0 scale-95 pointer-events-none'
      }`}
    >
      {getIcon()}
      <span className="text-xs sm:text-sm font-medium leading-snug">{message}</span>
      <button
        type="button"
        onClick={() => {
          setIsVisible(false);
          setTimeout(onClose, 200);
        }}
        className="ml-1 p-1 hover:bg-[#f5f2ec] rounded-full transition-colors shrink-0"
        aria-label="关闭提示"
      >
        <X size={13} className="text-[#57534e]" />
      </button>
    </div>
  );
};
