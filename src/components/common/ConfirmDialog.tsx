import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, Trash2, Loader2 } from 'lucide-react';
import { useBackHandler } from '../../utils/backStack';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'default';
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  description,
  confirmText = 'হ্যাঁ, ডিলিট করুন',
  cancelText = 'বাতিল',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useBackHandler(isOpen, () => {
    if (!loading) onCancel();
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, loading, onCancel]);

  if (typeof document === 'undefined') return null;

  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  const iconBgClass = isDanger
    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
    : isWarning
    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white';

  const confirmBtnClass = isDanger
    ? 'bg-rose-600 hover:bg-rose-700 text-white'
    : isWarning
    ? 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black'
    : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black';

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          onClick={(e) => {
            e.stopPropagation();
            if (!loading) onCancel();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-2xl bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconBgClass}`}
              >
                {isDanger ? <Trash2 size={18} /> : <AlertTriangle size={18} />}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <h3
                  id="confirm-dialog-title"
                  className="text-sm font-extrabold leading-snug"
                >
                  {title}
                </h3>
                {description && (
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {description}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {cancelText}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onConfirm()}
                className={`flex-1 min-h-[42px] px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors ${confirmBtnClass}`}
              >
                {loading && <Loader2 size={14} className="animate-spin shrink-0" />}
                <span className="truncate">{confirmText}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
