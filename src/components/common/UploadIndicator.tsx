import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X, RotateCcw, AlertCircle } from 'lucide-react';
import { useUploadProgress } from '../../context/UploadProgressContext';

const RING_RADIUS = 15;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const UploadIndicator: React.FC = () => {
  const { uploadState, queue, cancelQueueItem, retryQueueItem, dismissQueueItem } = useUploadProgress();
  const { isUploading, progress, statusText, isCompleted } = uploadState;

  const failedItems = queue.filter((q) => q.status === 'failed');
  const activeQueueItem = queue.find((q) => q.status === 'uploading' || q.status === 'queued');

  if (!isUploading && !isCompleted && failedItems.length === 0) return null;

  const pct = Math.min(100, Math.max(0, Math.round(isCompleted ? 100 : progress)));
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - pct / 100);

  const sanitizeInfraWords = (txt?: string) => {
    if (!txt) return '';
    return /telegram|টেলিগ্রাম|firebase|ফায়ারবেস|ফায়ারবেস|channel|চ্যানেল|ডাটাবেজ|সার্ভার/i.test(txt)
      ? 'আপলোড ব্যর্থ হয়েছে'
      : txt;
  };

  const sanitizedLabel = sanitizeInfraWords(statusText);
  const stageLabel = isCompleted
    ? 'সম্পন্ন ✓'
    : sanitizedLabel === 'আপলোড ব্যর্থ হয়েছে'
    ? (pct >= 85 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে')
    : sanitizedLabel || (pct >= 85 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে');

  return (
    <AnimatePresence>
      <motion.div
        key="tiktok-upload-progress-ring"
        initial={{ opacity: 0, y: -12, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.94 }}
        transition={{ duration: 0.18 }}
        className="fixed top-3 right-3 z-[9999] select-none max-w-[250px] space-y-1.5"
      >
        {(isUploading || isCompleted) && (
          <div
            className={`inline-flex items-center space-x-2.5 pl-2 pr-3 py-1.5 rounded-2xl shadow-2xl backdrop-blur-md border transition-colors ${
              isCompleted
                ? 'bg-neutral-950/95 text-emerald-300 border-emerald-500/40'
                : 'bg-neutral-950/95 text-white border-neutral-800'
            }`}
          >
            {/* TikTok-style SVG Circular Progress Ring */}
            <div className="relative w-9 h-9 flex items-center justify-center shrink-0">
              <svg className="w-9 h-9 -rotate-90" viewBox="0 0 38 38">
                <circle
                  cx="19"
                  cy="19"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="3"
                />
                <circle
                  cx="19"
                  cy="19"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={isCompleted ? '#34d399' : '#ffffff'}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  style={{ transition: 'stroke-dashoffset 150ms ease-out, stroke 200ms ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                {isCompleted ? (
                  <Check size={14} className="text-emerald-400 stroke-[3]" />
                ) : (
                  <span className="text-[9px] font-extrabold text-white tabular-nums leading-none">
                    {pct}%
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col min-w-0 pr-1">
              <span className="text-[11px] font-extrabold tracking-tight truncate max-w-[130px]">
                {stageLabel}
              </span>
              {!isCompleted && (
                <span className="text-[9px] text-neutral-400 tabular-nums">
                  {pct >= 85 ? 'প্রায় হয়ে গেছে' : 'ভিডিও/মিডিয়া'}
                </span>
              )}
            </div>

            {!isCompleted && activeQueueItem && (
              <button
                type="button"
                onClick={() => cancelQueueItem(activeQueueItem.id)}
                className="p-1 rounded-full text-neutral-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                title="আপলোড বাতিল করুন"
              >
                <X size={12} />
              </button>
            )}
          </div>
        )}

        {failedItems.slice(0, 1).map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between space-x-2 px-3 py-2 rounded-2xl bg-neutral-950/95 border border-rose-500/40 text-neutral-100 shadow-2xl text-[11px]"
          >
            <div className="flex items-center space-x-2 min-w-0">
              <AlertCircle size={15} className="text-rose-400 shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-rose-300 leading-tight">ব্যর্থ</p>
                <p className="text-[10px] text-neutral-400 truncate max-w-[120px]">
                  {sanitizeInfraWords(item.error) || 'আপলোড ব্যর্থ হয়েছে'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={() => retryQueueItem(item.id)}
                className="p-1.5 rounded-full bg-white text-black hover:bg-neutral-200"
                title="আবার চেষ্টা করুন"
              >
                <RotateCcw size={11} />
              </button>
              <button
                type="button"
                onClick={() => dismissQueueItem(item.id)}
                className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-white/10"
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
