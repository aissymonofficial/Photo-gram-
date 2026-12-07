import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, QrCode, Share2, Copy, Check, Sparkles, Camera } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GRADIENTS = [
  'from-pink-500 via-purple-500 to-indigo-600',
  'from-amber-400 via-rose-500 to-purple-600',
  'from-emerald-400 via-teal-500 to-sky-600',
  'from-neutral-900 via-neutral-800 to-neutral-700',
];

export const QrCodeModal: React.FC<QrCodeModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const [gradientIdx, setGradientIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !currentUser) return null;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(`https://aissymon.app/@${currentUser.username}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm select-none p-3">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-sm bg-neutral-950 text-white rounded-3xl p-5 border border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setGradientIdx((gradientIdx + 1) % GRADIENTS.length)}
              className="text-xs font-semibold text-neutral-300 hover:text-white flex items-center space-x-1 px-2.5 py-1 rounded-full bg-neutral-800/80 border border-neutral-700"
            >
              <Sparkles size={12} className="text-amber-400" />
              <span>Tap to Change Color</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {/* QR Code Banner Container */}
          <div
            onClick={() => setGradientIdx((gradientIdx + 1) % GRADIENTS.length)}
            className={`cursor-pointer rounded-3xl p-6 bg-gradient-to-br ${GRADIENTS[gradientIdx]} flex flex-col items-center justify-center space-y-4 shadow-xl transition-all duration-300`}
          >
            {/* Embedded QR Visual */}
            <div className="bg-white p-4 rounded-2xl shadow-lg flex flex-col items-center justify-center relative">
              <div className="w-40 h-40 bg-white flex items-center justify-center relative">
                {/* Visual stylized QR pattern */}
                <svg viewBox="0 0 100 100" className="w-full h-full fill-neutral-900">
                  <rect x="5" y="5" width="25" height="25" rx="4" />
                  <rect x="10" y="10" width="15" height="15" fill="white" rx="2" />
                  <rect x="13" y="13" width="9" height="9" rx="1" />

                  <rect x="70" y="5" width="25" height="25" rx="4" />
                  <rect x="75" y="10" width="15" height="15" fill="white" rx="2" />
                  <rect x="78" y="13" width="9" height="9" rx="1" />

                  <rect x="5" y="70" width="25" height="25" rx="4" />
                  <rect x="10" y="75" width="15" height="15" fill="white" rx="2" />
                  <rect x="13" y="78" width="9" height="9" rx="1" />

                  {/* Data blocks */}
                  <rect x="35" y="8" width="8" height="8" rx="1" />
                  <rect x="48" y="8" width="12" height="8" rx="1" />
                  <rect x="35" y="22" width="15" height="8" rx="1" />
                  <rect x="55" y="22" width="8" height="8" rx="1" />

                  <rect x="8" y="38" width="8" height="12" rx="1" />
                  <rect x="22" y="38" width="18" height="8" rx="1" />
                  <rect x="8" y="54" width="14" height="8" rx="1" />

                  <rect x="44" y="44" width="12" height="12" rx="2" />
                  <rect x="62" y="38" width="12" height="8" rx="1" />
                  <rect x="80" y="38" width="12" height="12" rx="1" />

                  <rect x="38" y="68" width="12" height="8" rx="1" />
                  <rect x="55" y="62" width="8" height="14" rx="1" />
                  <rect x="68" y="68" width="18" height="8" rx="1" />
                  <rect x="38" y="82" width="18" height="10" rx="1" />
                  <rect x="62" y="82" width="12" height="10" rx="1" />
                  <rect x="80" y="82" width="12" height="10" rx="1" />
                </svg>

                {/* Center mini avatar */}
                <div className="absolute inset-0 m-auto w-10 h-10 rounded-full border-2 border-white shadow-md overflow-hidden flex items-center justify-center bg-white">
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.username}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>

              <span className="font-bold text-neutral-900 text-xs mt-2 font-mono">
                @{currentUser.username}
              </span>
            </div>

            <div className="text-center text-white drop-shadow-md">
              <span className="text-xs font-bold uppercase tracking-wider">
                Social City Profile QR
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={handleCopyLink}
              className="py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors"
            >
              {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
              <span>{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>

            <button
              onClick={handleCopyLink}
              className="py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center justify-center space-x-1.5 transition-colors shadow-md shadow-sky-500/20"
            >
              <Share2 size={14} />
              <span>Share Profile</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
