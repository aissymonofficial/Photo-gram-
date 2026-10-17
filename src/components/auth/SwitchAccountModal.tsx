import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Plus, LogIn, UserPlus, X, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { UserProfile } from '../../types';

interface SwitchAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
}

export const SwitchAccountModal: React.FC<SwitchAccountModalProps> = ({
  isOpen,
  onClose,
  onOpenLogin,
  onOpenSignup,
}) => {
  const { currentUser, allAccounts, switchUserAccount } = useAuth();

  if (!isOpen) return null;

  const handleSelectAccount = (uid: string) => {
    switchUserAccount(uid);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className="w-full max-w-[430px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 p-4 pb-8 z-10 flex flex-col space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto no-scrollbar"
        >
          {/* Top Grab Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto" />

          {/* Header */}
          <div className="flex items-center justify-between px-1">
            <h2 className="font-bold text-base">Switch accounts</h2>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={18} />
            </button>
          </div>

          {/* Accounts List */}
          <div className="bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
            {(allAccounts || []).map(account => {
              const isCurrent = account.uid === currentUser?.uid;
              return (
                <div
                  key={account.uid}
                  onClick={() => handleSelectAccount(account.uid)}
                  className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-neutral-100/70 dark:bg-neutral-800'
                      : 'hover:bg-neutral-100/50 dark:hover:bg-neutral-800/40'
                  }`}
                >
                  <div className="flex items-center space-x-3 min-w-0">
                    <Avatar
                      src={account.photoURL}
                      alt={account.username}
                      size="md"
                      hasGoldCrown={account.hasGoldCrown}
                    />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold truncate">{account.username}</span>
                        {account.isVerified && <VerifiedBadge size={13} />}
                        {account.hasGoldCrown && <GoldCrownBadge size={14} />}
                      </div>
                      <span className="text-[11px] text-neutral-400 truncate">
                        {['admin', 'superadmin', 'super-admin', 'super_admin'].includes(account.role?.toLowerCase()?.trim() || '')
                          ? 'AiS SYMON Official Admin'
                          : account.displayName || 'Active Account'}
                      </span>
                    </div>
                  </div>

                  {isCurrent ? (
                    <div className="w-6 h-6 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                      <Check size={14} className="stroke-[3]" />
                    </div>
                  ) : (
                    <span className="text-xs font-semibold text-sky-500 shrink-0">Switch</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add account buttons */}
          <div className="space-y-2 pt-1">
            <button
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="w-full py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700/80 text-xs font-bold flex items-center justify-center space-x-2 transition-colors active:scale-98"
            >
              <LogIn size={16} className="text-sky-500" />
              <span>Log in to an existing account</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onOpenSignup();
              }}
              className="w-full py-3 rounded-2xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold flex items-center justify-center space-x-2 transition-colors shadow-md shadow-sky-500/20 active:scale-98"
            >
              <Plus size={16} />
              <span>Create new account</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
