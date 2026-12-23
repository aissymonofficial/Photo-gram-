import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Plus, LogIn, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { getDeviceAccounts, removeDeviceAccount, DeviceAccount } from '../../utils/deviceAccounts';

interface SwitchAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogin: (prefillEmail?: string) => void;
  onOpenSignup: () => void;
}

export const SwitchAccountModal: React.FC<SwitchAccountModalProps> = ({
  isOpen,
  onClose,
  onOpenLogin,
  onOpenSignup,
}) => {
  const { currentUser, switchUserAccount } = useAuth();
  const [deviceAccounts, setDeviceAccounts] = useState<DeviceAccount[]>(() => getDeviceAccounts());

  useEffect(() => {
    const handleSync = () => {
      setDeviceAccounts(getDeviceAccounts());
    };
    window.addEventListener('aissymon_device_accounts_changed', handleSync);
    return () => window.removeEventListener('aissymon_device_accounts_changed', handleSync);
  }, []);

  if (!isOpen) return null;

  const handleSelectAccount = (uid: string, email?: string) => {
    if (uid === currentUser?.uid) return;
    const switched = switchUserAccount(uid);
    onClose();
    if (!switched) {
      onOpenLogin(email);
    }
  };

  // Build the list of accounts strictly present on this device
  const displayList: Array<{
    uid: string;
    username: string;
    displayName?: string;
    email?: string;
    photoURL?: string;
    isVerified?: boolean;
    hasGoldCrown?: boolean;
    role?: string;
  }> = [];

  if (currentUser) {
    displayList.push(currentUser);
  }

  deviceAccounts.forEach(acc => {
    if (!displayList.some(item => item.uid === acc.uid)) {
      displayList.push(acc);
    }
  });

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
          className="w-full md:max-w-md bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-200 dark:border-neutral-800 p-4 pb-8 z-10 flex flex-col space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto no-scrollbar"
        >
          {/* Top Grab Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto" />

          {/* Header */}
          <div className="flex items-center justify-between px-1">
            <div>
              <h2 className="font-bold text-base">Switch accounts</h2>
              <p className="text-[10px] text-neutral-400">Accounts saved on this device</p>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Accounts List */}
          {displayList.length > 0 ? (
            <div className="bg-neutral-50 dark:bg-neutral-800/50 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              {displayList.map(account => {
                const isCurrent = account.uid === currentUser?.uid;
                return (
                  <div
                    key={account.uid}
                    className={`p-3 flex items-center justify-between transition-colors ${
                      isCurrent
                        ? 'bg-neutral-100/70 dark:bg-neutral-800'
                        : 'hover:bg-neutral-100/50 dark:hover:bg-neutral-800/40'
                    }`}
                  >
                    <div
                      onClick={() => !isCurrent && handleSelectAccount(account.uid, account.email)}
                      className="flex items-center space-x-3 min-w-0 flex-1 cursor-pointer"
                    >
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
                            ? 'Social City Official Admin'
                            : account.displayName || 'Device Account'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0 ml-2">
                      {isCurrent ? (
                        <div className="w-6 h-6 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center">
                          <Check size={14} className="stroke-[3]" />
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleSelectAccount(account.uid, account.email)}
                            className="text-xs font-semibold text-neutral-950 dark:text-white underline underline-offset-2 cursor-pointer px-1.5 py-1"
                          >
                            Switch
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeDeviceAccount(account.uid);
                            }}
                            title="Remove from device"
                            className="p-1 rounded-full text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-4 text-center rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
              <p className="text-xs text-neutral-400">No accounts currently saved on this device</p>
            </div>
          )}

          {/* Add account buttons */}
          <div className="space-y-2 pt-1">
            <button
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="w-full py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-bold flex items-center justify-center space-x-2 transition-colors active:scale-98"
            >
              <LogIn size={16} className="text-neutral-950 dark:text-white" />
              <span>Log in to an existing account</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onOpenSignup();
              }}
              className="w-full py-3 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold flex items-center justify-center space-x-2 transition-colors shadow-sm active:scale-98"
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
