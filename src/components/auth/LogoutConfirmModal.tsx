import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { LogOut, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLogoutAll?: boolean;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({
  isOpen,
  onClose,
  isLogoutAll = false,
}) => {
  const { currentUser, logout, logoutAll } = useAuth();
  const { startUpload, finishUpload, resetUpload } = useUploadProgress();
  const [isProcessing, setIsProcessing] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    startUpload('প্রসেসিং...');
    try {
      await new Promise((resolve) => setTimeout(resolve, 220));
      if (isLogoutAll) {
        await logoutAll();
      } else {
        await logout();
      }
      finishUpload('সম্পন্ন ✓');
      onClose();
    } catch {
      resetUpload();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!isProcessing) onClose();
          }}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.92, opacity: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-xs bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 text-center space-y-4 text-neutral-900 dark:text-neutral-100"
        >
          <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
            {isProcessing ? <Loader2 size={22} className="animate-spin" /> : <LogOut size={22} />}
          </div>

          <div className="space-y-1.5">
            <h3 className="font-bold text-base">
              {isProcessing
                ? 'প্রসেসিং...'
                : isLogoutAll
                ? 'Log out of all accounts?'
                : `Log out of @${currentUser?.username}?`}
            </h3>
            {!isProcessing && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                {isLogoutAll
                  ? 'You will need to log back in to all accounts to access your saved posts and notifications.'
                  : 'You will need to log back in to access this account next time.'}
              </p>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleConfirm}
              className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 disabled:opacity-75 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-2"
            >
              {isProcessing ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>প্রসেসিং...</span>
                </>
              ) : (
                <span>{isLogoutAll ? 'Log Out of All Accounts' : 'Log Out'}</span>
              )}
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-semibold text-xs hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
