import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, CheckCircle2, X, RotateCcw, AlertCircle } from 'lucide-react';
import { useUploadProgress } from '../../context/UploadProgressContext';

export const UploadIndicator: React.FC = () => {
  const { uploadState, queue, cancelQueueItem, retryQueueItem, dismissQueueItem } = useUploadProgress();
  const { isUploading, progress, statusText, isCompleted } = uploadState;

  const failedItems = queue.filter((q) => q.status === 'failed');

  if (!isUploading && !isCompleted && failedItems.length === 0) return null;

  const displayText = isCompleted
    ? 'সম্পন্ন ✓'
    : statusText && !/telegram|টেলিগ্রাম|firebase|ফায়ারবেস|ফায়ারবেস|channel|চ্যানেল|ডাটাবেজ|সার্ভার/i.test(statusText)
    ? statusText
    : 'প্রসেসিং...';

  return (
    <AnimatePresence>
      <motion.div
        key="processing-corner-indicator"
        initial={{ opacity: 0, y: -12, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.94 }}
        transition={{ duration: 0.16 }}
        className="fixed top-3 right-3 z-[9999] select-none max-w-[220px] space-y-1.5"
      >
        {(isUploading || isCompleted) && (
          <div
            className={`inline-flex items-center space-x-2 px-3 py-1.5 rounded-full shadow-lg backdrop-blur-md border text-[11px] font-semibold transition-colors ${
              isCompleted
                ? 'bg-neutral-900/95 text-emerald-300 border-emerald-500/40'
                : 'bg-neutral-900/95 text-white border-neutral-700/70'
            }`}
          >
            {isCompleted ? (
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
            ) : (
              <Loader2 size={14} className="text-white animate-spin shrink-0" />
            )}

            <span className="truncate max-w-[140px]">
              {isCompleted ? displayText : 'প্রসেসিং...'}
            </span>

            {!isCompleted && progress > 0 && progress < 100 && (
              <span className="text-[10px] text-neutral-300 font-mono tabular-nums shrink-0">
                {Math.round(progress)}%
              </span>
            )}
          </div>
        )}

        {failedItems.slice(0, 1).map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between space-x-2 px-3 py-1.5 rounded-full bg-neutral-900/95 border border-rose-500/40 text-neutral-100 shadow-lg text-[10px]"
          >
            <div className="flex items-center space-x-1.5 min-w-0">
              <AlertCircle size={12} className="text-rose-400 shrink-0" />
              <span className="truncate max-w-[110px]">{item.error || 'ব্যর্থ হয়েছে'}</span>
            </div>

            <div className="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={() => retryQueueItem(item.id)}
                className="p-1 rounded-full bg-white/10 text-white hover:bg-white/20"
                title="আবার চেষ্টা করুন"
              >
                <RotateCcw size={11} />
              </button>
              <button
                type="button"
                onClick={() =>
                  item.status === 'failed' ? dismissQueueItem(item.id) : cancelQueueItem(item.id)
                }
                className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10"
                title="বাতিল"
              >
                <X size={11} />
              </button>
            </div>
          </div>
        ))}
      </motion.div>
    </AnimatePresence>
  );
};
