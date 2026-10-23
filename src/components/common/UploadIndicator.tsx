import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, CheckCircle2, Image as ImageIcon } from 'lucide-react';
import { useUploadProgress } from '../../context/UploadProgressContext';

export const UploadIndicator: React.FC = () => {
  const { uploadState } = useUploadProgress();
  const { isUploading, progress, statusText, isCompleted } = uploadState;

  if (!isUploading && !isCompleted) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="upload-corner-indicator"
        initial={{ opacity: 0, y: -20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -15, scale: 0.9 }}
        transition={{ type: 'spring', damping: 20, stiffness: 350 }}
        className="fixed top-3 right-3 z-[9999] pointer-events-none select-none max-w-[280px]"
      >
        <div
          className={`flex items-center space-x-2.5 px-3 py-2 rounded-2xl shadow-xl backdrop-blur-md border transition-all duration-300 ${
            isCompleted
              ? 'bg-emerald-950/90 dark:bg-emerald-950/95 text-emerald-200 border-emerald-500/50 shadow-emerald-500/20'
              : 'bg-neutral-900/90 dark:bg-neutral-900/95 text-neutral-100 border-neutral-700/60 shadow-black/40'
          }`}
        >
          {/* Animated Status Icon */}
          <div className="relative shrink-0 flex items-center justify-center">
            {isCompleted ? (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center"
              >
                <CheckCircle2 size={15} className="stroke-[3]" />
              </motion.div>
            ) : (
              <div className="relative w-6 h-6 flex items-center justify-center">
                <svg className="w-6 h-6 -rotate-90" viewBox="0 0 36 36">
                  {/* Background track */}
                  <path
                    className="text-neutral-700 stroke-current"
                    strokeWidth="3.5"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  {/* Active progress */}
                  <path
                    className="text-sky-400 stroke-current transition-all duration-200"
                    strokeDasharray={`${progress}, 100`}
                    strokeLinecap="round"
                    strokeWidth="3.5"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <Loader2 size={12} className="absolute text-sky-400 animate-spin" />
              </div>
            )}
          </div>

          {/* Text & Status */}
          <div className="min-w-0 pr-1">
            <div className="flex items-center space-x-1.5">
              <span className="text-[11px] font-bold leading-tight truncate">
                {isCompleted ? 'আপলোড সম্পন্ন!' : 'ছবি প্রসেসিং...'}
              </span>
              {!isCompleted && progress > 0 && (
                <span className="text-[10px] text-sky-400 font-mono font-bold">
                  {Math.round(progress)}%
                </span>
              )}
            </div>
            <p className="text-[10px] text-neutral-300 dark:text-neutral-400 truncate max-w-[190px]">
              {statusText || (isCompleted ? '✓ সফলভাবে আপলোড হয়েছে' : 'দয়া করে অপেক্ষা করুন...')}
            </p>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
