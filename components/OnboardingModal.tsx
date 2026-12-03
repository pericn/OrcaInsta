import React, { useEffect, useState } from 'react';
import {
  X,
  Share,
  PlusSquare,
  Download,
  Copy,
  Check,
  MoreHorizontal,
  MoreVertical,
  ArrowRight,
} from 'lucide-react';
import { copyTextToClipboard } from '../services/textUtils';

export const APP_SLOGAN = '浮出纸页的呼吸';

export interface BrowserEnvironment {
  isStandalone: boolean;
  isInAppBrowser: boolean;
  inAppLabel: string;
  isIOS: boolean;
  iosMajorVersion: number | null;
  isAndroid: boolean;
  isMobile: boolean;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function detectBrowserEnvironment(): BrowserEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isStandalone: false,
      isInAppBrowser: false,
      inAppLabel: '',
      isIOS: false,
      iosMajorVersion: null,
      isAndroid: false,
      isMobile: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)')?.matches === true ||
    (navigator as any).standalone === true;

  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isMobile = isIOS || isAndroid || window.innerWidth < 768;

  // Detect Safari / iOS major version (iOS 26 moved Share inside address bar "···" menu)
  let iosMajorVersion: number | null = null;
  if (isIOS) {
    const versionMatch = ua.match(/Version\/(\d+)/i) || ua.match(/OS (\d+)_/i);
    if (versionMatch) {
      const parsed = parseInt(versionMatch[1], 10);
      if (!Number.isNaN(parsed)) iosMajorVersion = parsed;
    }
  }

  const inAppDetectors: { regex: RegExp; label: string }[] = [
    { regex: /wxwork/i, label: '企业微信' },
    { regex: /MicroMessenger/i, label: '微信' },
    { regex: /\bQQ\/|\bMQQBrowser.*QQ/i, label: 'QQ' },
    { regex: /Weibo/i, label: '微博' },
    { regex: /xhslink|discover\/|XiaoHongShu/i, label: '小红书' },
    { regex: /BytedanceWebview|aweme|Toutiao/i, label: '抖音' },
    { regex: /Lark|Feishu/i, label: '飞书' },
    { regex: /DingTalk/i, label: '钉钉' },
    { regex: /FBAN|FBAV|Instagram|Line\/|Twitter/i, label: '应用内浏览器' },
  ];

  let isInAppBrowser = false;
  let inAppLabel = '';
  for (const detector of inAppDetectors) {
    if (detector.regex.test(ua)) {
      isInAppBrowser = true;
      inAppLabel = detector.label;
      break;
    }
  }

  if (
    !isInAppBrowser &&
    isIOS &&
    !isStandalone &&
    !/Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
  ) {
    isInAppBrowser = true;
    inAppLabel = '应用内浏览器';
  }

  return {
    isStandalone,
    isInAppBrowser,
    inAppLabel,
    isIOS,
    iosMajorVersion,
    isAndroid,
    isMobile,
  };
}

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  env: BrowserEnvironment;
  deferredInstallPrompt: BeforeInstallPromptEvent | null;
  onInstallTriggered: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  env,
  deferredInstallPrompt,
  onInstallTriggered,
  showToast,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCopiedUrl(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isModernSafari = env.iosMajorVersion !== null && env.iosMajorVersion >= 26;

  const handleCopyUrl = async () => {
    const ok = await copyTextToClipboard(window.location.href);
    if (ok) {
      setCopiedUrl(true);
      showToast('已复制链接，请粘贴到系统浏览器打开', 'success');
    } else {
      showToast('请点右上角菜单选择「在浏览器中打开」', 'info');
    }
  };

  const handleNativeInstall = async () => {
    if (!deferredInstallPrompt) return;
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      onInstallTriggered();
      if (choice.outcome === 'accepted') {
        showToast('已添加到桌面', 'success');
        onClose();
      }
    } catch {
      showToast('可在浏览器菜单中选择「添加到主屏幕」', 'info');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-[#1c1917]/45 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white rounded-3xl shadow-[0_24px_60px_-14px_rgba(28,25,23,0.34)] border border-[#e5dfd5] p-6 space-y-5 pb-safe"
      >
        {/* Brand + Slogan */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="OrcaInsta" className="w-9 h-9 object-contain shrink-0" />
            <div>
              <div className="text-sm font-bold text-[#1c1917] leading-tight">OrcaInsta</div>
              <div className="text-xs text-[#78716c] mt-0.5">{APP_SLOGAN}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-[#78716c] hover:text-[#1c1917] hover:bg-[#f5f2ec] transition-colors shrink-0"
            aria-label="关闭"
          >
            <X size={17} />
          </button>
        </div>

        {/* Tier 1: In-App Browser */}
        {env.isInAppBrowser ? (
          <>
            <h2 id="onboarding-title" className="text-[15px] font-bold text-[#1c1917]">
              请用{env.isIOS ? ' Safari ' : '系统浏览器'}打开
            </h2>

            <div className="rounded-2xl bg-[#faf8f4] border border-[#ebe5da] px-4 py-3.5 space-y-2.5 text-xs text-[#2b2118]">
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  点右上角 <strong className="font-semibold">···</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  选 <strong className="font-semibold">「在{env.isIOS ? ' Safari ' : '默认浏览器'}中打开」</strong>
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`w-full h-11 px-4 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                  copiedUrl
                    ? 'bg-emerald-700 text-white'
                    : 'bg-[#1c1917] active:bg-[#2e2925] text-[#faf8f4]'
                }`}
              >
                {copiedUrl ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedUrl ? '已复制链接' : '复制链接'}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-10 px-4 rounded-2xl bg-[#f5f2ec] active:bg-[#ebe5da] text-[#44403c] text-xs font-medium flex items-center justify-center gap-1 transition-colors"
              >
                <span>继续预览</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </>
        ) : (
          /* Tier 2: System Browser -> Add to Home Screen */
          <>
            <h2 id="onboarding-title" className="text-[15px] font-bold text-[#1c1917]">
              添加到桌面，全屏使用
            </h2>

            {deferredInstallPrompt ? (
              <button
                type="button"
                onClick={handleNativeInstall}
                className="w-full h-11 px-4 rounded-2xl bg-[#a63422] active:bg-[#8b2818] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <Download size={15} />
                <span>一键添加到桌面</span>
              </button>
            ) : env.isIOS ? (
              <div className="rounded-2xl bg-[#faf8f4] border border-[#ebe5da] px-4 py-3.5 space-y-2.5 text-xs text-[#2b2118]">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  {isModernSafari ? (
                    <div className="leading-relaxed">
                      点地址栏旁
                      <span className="inline-flex items-center mx-1 px-1.5 py-0.5 rounded bg-white border border-[#e5dfd5] align-middle">
                        <MoreHorizontal size={12} />
                      </span>
                      →
                      <span className="inline-flex items-center gap-0.5 mx-1 px-1.5 py-0.5 rounded bg-white border border-[#e5dfd5] font-semibold align-middle">
                        <Share size={11} className="text-[#1e4e68]" />
                        共享
                      </span>
                    </div>
                  ) : (
                    <div className="leading-relaxed">
                      <div>
                        点地址栏旁
                        <span className="inline-flex items-center mx-1 px-1.5 py-0.5 rounded bg-white border border-[#e5dfd5] align-middle">
                          <MoreHorizontal size={12} />
                        </span>
                        →
                        <span className="inline-flex items-center gap-0.5 mx-1 px-1.5 py-0.5 rounded bg-white border border-[#e5dfd5] font-semibold align-middle">
                          <Share size={11} className="text-[#1e4e68]" />
                          共享
                        </span>
                      </div>
                      <div className="text-[11px] text-[#78716c] mt-0.5">
                        旧版 iOS 请直接点底部「共享」图标
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="flex items-center gap-1 flex-wrap">
                    选
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white border border-[#e5dfd5] font-semibold">
                      <PlusSquare size={11} className="text-[#1c1917]" />
                      添加到主屏幕
                    </span>
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#faf8f4] border border-[#ebe5da] px-4 py-3.5 space-y-2.5 text-xs text-[#2b2118]">
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="flex items-center gap-1">
                    点浏览器菜单
                    <span className="inline-flex items-center px-1 py-0.5 rounded bg-white border border-[#e5dfd5]">
                      <MoreVertical size={12} />
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#1c1917] text-[#faf8f4] text-[11px] font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    选 <strong className="font-semibold">「添加到主屏幕」</strong>
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 px-4 rounded-2xl bg-[#1c1917] active:bg-[#2e2925] text-[#faf8f4] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>开始使用</span>
              <ArrowRight size={14} />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
