import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Download, Check, X, Smartphone, Sparkles, ArrowRight, ExternalLink } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { HologramGoldenEagleIcon } from './HologramGoldenEagleIcon';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'header' | 'floating' | 'banner';
}

/**
 * Shared Mobile Bottom-Sheet Install Guide Modal
 */
export const PWAInstallGuideModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const { hasPrompt, triggerInstall, isIOS } = usePWAInstall();
  const isInsideIframe = typeof window !== 'undefined' && window.self !== window.top;
  const [copiedLink, setCopiedLink] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (!isOpen) return null;

  const handleOpenInDirectBrowser = () => {
    try {
      const directUrl = window.location.href;
      if (window.top && window.top !== window.self) {
        window.top.location.href = directUrl;
      } else {
        window.location.assign(directUrl);
      }
    } catch {
      window.location.href = window.location.href;
    }
  };

  const handleCopyLink = () => {
    try {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch (e) {}
  };

  const handleDirectInstall = async () => {
    setInstalling(true);
    const res = await triggerInstall();
    setInstalling(false);
    if (res === 'accepted') {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-sm select-none p-4">
        {/* Backdrop click to dismiss */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        {/* Modal Container */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-sm bg-neutral-900 border border-amber-500/40 rounded-3xl p-5 text-white shadow-2xl space-y-3.5 max-h-[90vh] overflow-y-auto z-10"
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-neutral-800">
            <div className="flex items-center space-x-2.5">
              <div className="p-1 rounded-2xl bg-neutral-950 border border-amber-500/50 shadow-md">
                <HologramGoldenEagleIcon size={34} />
              </div>
              <div>
                <h3 className="text-xs font-extrabold tracking-tight text-white flex items-center space-x-1.5">
                  <span>AiSGRAM অ্যাপ ইনস্টল করুন</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block animate-pulse" />
                </h3>
                <p className="text-[10px] font-medium text-amber-400">
                  মোবাইল হোমস্ক্রিন • ফুল স্ক্রিন অ্যাপ
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={17} />
            </button>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2">
            <button
              onClick={handleDirectInstall}
              disabled={installing}
              className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-black text-xs shadow-lg active:scale-98 transition-transform cursor-pointer flex items-center justify-center space-x-2 disabled:opacity-60"
            >
              <Download size={15} className="stroke-[2.5]" />
              <span>{installing ? 'চেষ্টা করা হচ্ছে...' : 'হোমস্ক্রিনে ইনস্টল করুন (Direct Install)'}</span>
            </button>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleCopyLink}
                className="flex-1 py-2 px-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-[11px] flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                {copiedLink ? <Check size={14} className="text-emerald-400" /> : <Sparkles size={14} className="text-amber-400" />}
                <span>{copiedLink ? 'লিঙ্ক কপি হয়েছে!' : 'লিঙ্ক কপি করুন'}</span>
              </button>

              <button
                onClick={handleOpenInDirectBrowser}
                className="flex-1 py-2 px-2.5 rounded-xl bg-sky-600/30 hover:bg-sky-600/50 border border-sky-500/40 text-sky-300 font-semibold text-[11px] flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
              >
                <ExternalLink size={14} />
                <span>ব্রাউজারে খুলুন</span>
              </button>
            </div>
          </div>

          {isInsideIframe && (
            <p className="text-[10px] text-amber-400/90 text-center bg-amber-500/10 p-2 rounded-xl border border-amber-500/20 leading-relaxed">
              💡 আপনি প্রিভিউ ফ্রেমের ভেতরে থাকলে ব্রাউজারের ৩-ডট মেনু ব্যবহার করে সরাসরি মোবাইলের হোমস্ক্রিনে অ্যাপটি যোগ করতে পারবেন।
            </p>
          )}

          {/* Step-by-Step Instructions */}
          <div className="space-y-2 text-xs text-neutral-300">
            {/* Android Chrome Instructions */}
            <div className="flex items-start space-x-2.5 bg-neutral-950/80 p-2.5 rounded-2xl border border-neutral-800">
              <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 border border-amber-500/40">
                1
              </span>
              <div>
                <p className="font-semibold text-white text-[11px]">
                  {isIOS ? 'Safari ব্রাউজারে Share বাটনে চাপুন' : 'Chrome ব্রাউজারের ৩ ডট মেনু (⋮) চাপুন'}
                </p>
                <p className="text-neutral-400 text-[10px] mt-0.5 leading-relaxed">
                  {isIOS
                    ? 'আইফোনের নিচে Safari মেনুতে থাকা Share (শেয়ার) আইকনটিতে চাপ দিন।'
                    : 'আপনার মোবাইলের একদম উপরে ডানপাশে থাকা তিনটি ডট (⋮) অপশনে চাপ দিন।'}
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-2.5 bg-neutral-950/80 p-2.5 rounded-2xl border border-neutral-800">
              <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 border border-amber-500/40">
                2
              </span>
              <div>
                <p className="font-semibold text-white text-[11px]">
                  "Install app" বা "Add to Home Screen" সিলেক্ট করুন
                </p>
                <p className="text-neutral-400 text-[10px] mt-0.5 leading-relaxed">
                  এরপর সরাসরি <strong>'Add'</strong> বা <strong>'Install'</strong> এ ক্লিক করলেই AiSGRAM গোল্ডেন ঈগল আইকনসহ মোবাইলের হোমস্ক্রিনে অ্যাপ হিসেবে ইনস্টল হয়ে যাবে।
                </p>
              </div>
            </div>
          </div>

          {/* Close Button */}
          <button
            onClick={onClose}
            className="w-full py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white font-bold text-xs transition-colors cursor-pointer"
          >
            বুঝেছি / ঠিক আছে (Done)
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'header',
}) => {
  const { isInstalled, isIOS, triggerInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [installStatus, setInstallStatus] = useState<'idle' | 'installing' | 'success'>('idle');

  // If already installed in standalone mode, hide
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (isIOS) {
      setShowGuideModal(true);
      return;
    }

    setInstallStatus('installing');
    const result = await triggerInstall();

    if (result === 'accepted') {
      setInstallStatus('success');
      setTimeout(() => {
        setInstallStatus('idle');
      }, 3000);
    } else if (result === 'unsupported' || result === 'dismissed') {
      setShowGuideModal(true);
      setInstallStatus('idle');
    } else {
      setInstallStatus('idle');
    }
  };

  return (
    <>
      {/* 1. Header Variant Button */}
      {variant === 'header' && (
        <button
          id="header-install-pwa-btn"
          onClick={handleInstallClick}
          className={`relative p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform flex items-center justify-center group ${className}`}
          aria-label="Install AiSGRAM App"
          title="AiSGRAM মোবাইল অ্যাপ ইনস্টল করুন"
        >
          <div className="relative flex items-center justify-center">
            <HologramGoldenEagleIcon
              size={22}
              showDownloadBadge={installStatus !== 'success'}
              className="group-hover:scale-105 transition-transform"
            />

            {installStatus === 'success' && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-xs ring-1 ring-white dark:ring-black">
                <Check size={9} className="stroke-[3.5]" />
              </span>
            )}
          </div>
        </button>
      )}

      {/* 2. Floating Pill Variant */}
      {variant === 'floating' && (
        <button
          onClick={handleInstallClick}
          className={`flex items-center space-x-2 px-3.5 py-2 rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-black font-bold text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-transform cursor-pointer ${className}`}
        >
          <HologramGoldenEagleIcon size={18} showDownloadBadge={false} />
          <span>অ্যাপ ইনস্টল করুন</span>
        </button>
      )}

      {/* Bottom Sheet Modal */}
      <PWAInstallGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />
    </>
  );
};

/**
 * Mobile In-App Floating Install Banner
 * Shows smoothly near the bottom above the bottom navigation to keep feed unhindered.
 */
export const PWAInstallBanner: React.FC<{ onDismiss?: () => void }> = ({ onDismiss }) => {
  const { isInstalled, isIOS, triggerInstall, hasPrompt } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('aissymon_pwa_banner_dismissed') === 'true';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState<boolean>(false);

  if (isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('aissymon_pwa_banner_dismissed', 'true');
    } catch {}
    onDismiss?.();
  };

  const handleInstall = async () => {
    if (isIOS) {
      setShowGuide(true);
      return;
    }
    const res = await triggerInstall();
    if (res === 'unsupported' || res === 'dismissed') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="fixed bottom-13 left-2 right-2 max-w-sm mx-auto z-30 pointer-events-auto select-none">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-neutral-900/95 via-neutral-950/95 to-neutral-900/95 border border-amber-500/40 p-2 shadow-2xl flex items-center justify-between text-white backdrop-blur-md ring-1 ring-amber-500/20">
          <div className="flex items-center space-x-2 min-w-0 pr-1.5 cursor-pointer" onClick={handleInstall}>
            <div className="p-1 rounded-xl bg-neutral-950 border border-amber-500/50 shrink-0">
              <HologramGoldenEagleIcon size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-1">
                <span className="font-extrabold text-[11px] text-white truncate">
                  AiSGRAM App ইনস্টল করুন
                </span>
                <span className="px-1 py-0.2 rounded-full bg-amber-500/20 text-amber-400 text-[8px] font-bold border border-amber-500/30">
                  Android
                </span>
              </div>
              <p className="text-[9px] text-neutral-400 truncate mt-0.5">
                মোবাইল হোমস্ক্রিনে ফুলস্ক্রিন ইনস্টল করতে ট্যাপ করুন
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-1 shrink-0">
            <button
              onClick={handleInstall}
              className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 text-black font-extrabold text-[10px] shadow-sm active:scale-95 transition-transform cursor-pointer flex items-center space-x-1"
            >
              <Download size={11} className="stroke-[3]" />
              <span>ইন্সটল</span>
            </button>
            <button
              onClick={handleDismiss}
              className="p-1 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      </div>

      <PWAInstallGuideModal
        isOpen={showGuide}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
};
