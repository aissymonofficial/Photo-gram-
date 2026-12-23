import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Share2, Copy, Check, Sparkles, Loader2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_AVATAR_URL } from '../../utils/defaultAvatars';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CARD_STYLES = [
  'bg-black text-white border border-neutral-800',
  'bg-neutral-900 text-white border border-neutral-700',
  'bg-white text-black border border-neutral-200',
  'bg-neutral-100 text-black border border-neutral-300',
];

export const QrCodeModal: React.FC<QrCodeModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const [styleIdx, setStyleIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);

  const username = currentUser?.username || '';
  const profileUrl =
    typeof window !== 'undefined' && username
      ? `${window.location.origin}/#@${username}`
      : username
        ? `/#@${username}`
        : '';

  useEffect(() => {
    if (!isOpen || !profileUrl) return;
    let cancelled = false;
    setQrError(null);
    QRCode.toDataURL(profileUrl, {
      width: 320,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#171717ff',
        light: '#ffffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
          setQrError('Unable to generate QR code');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, profileUrl]);

  if (!isOpen || !currentUser) return null;

  const isLightCard = styleIdx >= 2;

  const handleCopyLink = async () => {
    if (!profileUrl) return;
    const ok = await copyToClipboardSafe(profileUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShareProfile = async () => {
    if (!profileUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `@${currentUser.username} on Social City`,
          text: `Check out @${currentUser.username} on Social City`,
          url: profileUrl,
        });
        return;
      } catch {
        // Fallback to clipboard when native share is dismissed or unavailable
      }
    }
    await handleCopyLink();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Full-Screen Top Header */}
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft size={21} />
            </button>
            <span className="font-bold text-sm tracking-tight">QR code</span>
          </div>
          <button
            type="button"
            onClick={() => setStyleIdx((styleIdx + 1) % CARD_STYLES.length)}
            className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center space-x-1 px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
          >
            <Sparkles size={12} />
            <span>Switch Style</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar flex items-center justify-center">
          <div className="w-full max-w-sm mx-auto p-4 pb-20 space-y-5">

          {/* QR Code Banner Container */}
          <div
            onClick={() => setStyleIdx((styleIdx + 1) % CARD_STYLES.length)}
            className={`cursor-pointer rounded-3xl p-6 ${CARD_STYLES[styleIdx]} flex flex-col items-center justify-center space-y-4 shadow-xl transition-all duration-300`}
          >
            {/* Scannable QR Visual */}
            <div className="bg-white p-4 rounded-2xl shadow-lg border border-neutral-200 flex flex-col items-center justify-center relative">
              <div className="w-40 h-40 bg-white flex items-center justify-center relative">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR code for @${currentUser.username}`}
                    className="w-full h-full object-contain rounded-lg"
                  />
                ) : qrError ? (
                  <span className="text-[11px] text-rose-500 text-center px-2 font-semibold">
                    {qrError}
                  </span>
                ) : (
                  <Loader2 size={24} className="animate-spin text-neutral-400" />
                )}

                {/* Center mini avatar (safe with Error Correction Level H) */}
                {qrDataUrl && (
                  <div className="absolute inset-0 m-auto w-8 h-8 rounded-full border-2 border-white shadow-md overflow-hidden flex items-center justify-center bg-white">
                    <img
                      src={currentUser.photoURL || DEFAULT_AVATAR_URL}
                      alt={currentUser.username}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
              </div>

              <span className="font-bold text-neutral-900 text-xs mt-2 font-mono">
                @{currentUser.username}
              </span>
            </div>

            <div className={`text-center ${isLightCard ? 'text-black' : 'text-white'}`}>
              <span className="text-xs font-bold uppercase tracking-wider">
                Social City Profile QR
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyLink}
              className="py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-950 dark:text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
            >
              {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareProfile}
              className="py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
            >
              <Share2 size={14} />
              <span>Share Profile</span>
            </button>
          </div>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
