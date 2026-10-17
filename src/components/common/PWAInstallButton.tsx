import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Download, Check, X, Smartphone, Share2, PlusSquare } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { HologramGoldenEagleIcon } from './HologramGoldenEagleIcon';

interface PWAInstallButtonProps {
  className?: string;
  variant?: 'header' | 'floating';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  variant = 'header',
}) => {
  const { isInstalled, isInstallable, isIOS, isAndroid, triggerInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState<boolean>(false);
  const [installStatus, setInstallStatus] = useState<'idle' | 'installing' | 'success'>('idle');

  // If already installed in standalone mode, hide to preserve clean native app look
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
    } else if (result === 'unsupported') {
      setShowGuideModal(true);
      setInstallStatus('idle');
    } else {
      setInstallStatus('idle');
    }
  };

  return (
    <>
      {/* Header Button Variant (Sits directly next to Heart and Direct icons in top-right header) */}
      <button
        id="header-install-pwa-btn"
        onClick={handleInstallClick}
        className={`relative p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform flex items-center justify-center group ${className}`}
        aria-label="Install AiSGRAM App"
        title="Install AiSGRAM (Android PWA)"
      >
        <div className="relative flex items-center justify-center">
          {/* Hologram Golden Eagle Icon */}
          <HologramGoldenEagleIcon
            size={22}
            showDownloadBadge={installStatus !== 'success'}
            className="group-hover:scale-105 transition-transform"
          />

          {/* Success Checkmark indicator */}
          {installStatus === 'success' && (
            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-black flex items-center justify-center shadow-xs ring-1 ring-white dark:ring-black">
              <Check size={9} className="stroke-[3.5]" />
            </span>
          )}
        </div>
      </button>

      {/* Installation Guide Modal (For iOS Safari or browsers where native prompt is triggered via menu) */}
      <AnimatePresence>
        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="w-full max-w-sm bg-neutral-900 border border-amber-500/30 rounded-3xl p-5 text-white shadow-2xl shadow-black/80 space-y-4"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                <div className="flex items-center space-x-3">
                  <div className="p-1 rounded-2xl bg-neutral-950 border border-amber-500/40 shadow-md">
                    <HologramGoldenEagleIcon size={34} />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold tracking-tight text-white flex items-center space-x-1.5">
                      <span>Install AiSGRAM</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block animate-pulse" />
                    </h3>
                    <p className="text-[11px] font-medium text-amber-400/90">
                      Hologram Golden Edition • Android App
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowGuideModal(false)}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Instructions */}
              <div className="space-y-2.5 text-xs text-neutral-300">
                <div className="flex items-start space-x-3 bg-neutral-950/70 p-3 rounded-2xl border border-neutral-800">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 border border-amber-500/40">
                    1
                  </span>
                  <div>
                    <p className="font-semibold text-white">Tap Browser Menu or Share</p>
                    <p className="text-neutral-400 text-[11px] mt-0.5">
                      In Chrome on Android, tap the <strong>three dots (⋮)</strong> at the top right. In Safari, tap the <strong>Share</strong> button.
                    </p>
                  </div>
                </div>

                <div className="flex items-start space-x-3 bg-neutral-950/70 p-3 rounded-2xl border border-neutral-800">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5 border border-amber-500/40">
                    2
                  </span>
                  <div>
                    <p className="font-semibold text-white">Select "Install app" or "Add to Home Screen"</p>
                    <p className="text-neutral-400 text-[11px] mt-0.5">
                      AiSGRAM will appear with its original Hologram Golden Eagle icon on your home screen and run standalone without browser bars.
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Button */}
              <button
                onClick={() => setShowGuideModal(false)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-extrabold text-xs shadow-lg active:scale-98 transition-transform cursor-pointer"
              >
                Understood
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
