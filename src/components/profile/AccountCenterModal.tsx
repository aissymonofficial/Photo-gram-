import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  ShieldCheck, 
  Key, 
  User, 
  Lock, 
  CreditCard, 
  Sparkles, 
  ChevronRight,
  Smartphone,
  CheckCircle2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';

interface AccountCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenTwoFactor?: () => void;
  onOpenPayments?: () => void;
}

export const AccountCenterModal: React.FC<AccountCenterModalProps> = ({
  isOpen,
  onClose,
  onOpenTwoFactor,
  onOpenPayments,
}) => {
  const { currentUser } = useAuth();
  const [expandedRow, setExpandedRow] = React.useState<'details' | 'devices' | null>(null);

  if (!isOpen || !currentUser) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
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
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <span className="font-extrabold text-xs tracking-wider uppercase text-sky-500">Social City</span>
              <span className="text-xs text-neutral-400">• Accounts Center</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          <div className="space-y-1">
            <h2 className="font-bold text-lg">Accounts Center</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Manage your connected experiences, account security, personal info, and ad settings across Social City.
            </p>
          </div>

          {/* Connected Profiles Card */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl p-3 border border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Avatar
                src={currentUser.photoURL}
                alt={currentUser.username}
                size="md"
                hasGoldCrown={currentUser.hasGoldCrown}
              />
              <div className="flex flex-col">
                <div className="flex items-center space-x-1">
                  <span className="font-bold text-xs">@{currentUser.username}</span>
                  {currentUser.isVerified && <VerifiedBadge size={12} />}
                  {currentUser.hasGoldCrown && <GoldCrownBadge size={13} />}
                </div>
                <span className="text-[10px] text-neutral-400">Primary Social City Profile</span>
              </div>
            </div>
            <span className="text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full flex items-center space-x-1">
              <CheckCircle2 size={10} />
              <span>Synced</span>
            </span>
          </div>

          {/* Account Settings List */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
              Account Settings
            </label>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              <button
                type="button"
                onClick={() => onOpenTwoFactor?.()}
                className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <div className="flex items-center space-x-3">
                  <Key size={18} className="text-neutral-600 dark:text-neutral-300" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Password and security</span>
                    <span className="text-[10px] text-neutral-400">2-Factor Authentication, Saved Logins</span>
                  </div>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>

              <button
                type="button"
                onClick={() => setExpandedRow(expandedRow === 'details' ? null : 'details')}
                className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <div className="flex items-center space-x-3">
                  <User size={18} className="text-neutral-600 dark:text-neutral-300" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Personal details</span>
                    <span className="text-[10px] text-neutral-400">{currentUser.email || 'Contact info, Birthday'}</span>
                  </div>
                </div>
                <ChevronRight size={16} className={`text-neutral-400 transition-transform ${expandedRow === 'details' ? 'rotate-90' : ''}`} />
              </button>
              {expandedRow === 'details' && (
                <div className="px-3 py-2.5 bg-white/70 dark:bg-neutral-900/60 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-1">
                  <p><span className="font-semibold">Email:</span> {currentUser.email || 'Not set'}</p>
                  <p><span className="font-semibold">Handle:</span> @{currentUser.username}</p>
                  <p><span className="font-semibold">Privacy:</span> {currentUser.isPrivate ? 'Private Account' : 'Public Account'}</p>
                </div>
              )}

              <button
                type="button"
                onClick={() => onOpenPayments?.()}
                className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <div className="flex items-center space-x-3">
                  <CreditCard size={18} className="text-neutral-600 dark:text-neutral-300" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Payments & Payouts</span>
                    <span className="text-[10px] text-neutral-400">Creator tipping, Gold badge subscription</span>
                  </div>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>

              <button
                type="button"
                onClick={() => setExpandedRow(expandedRow === 'devices' ? null : 'devices')}
                className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
              >
                <div className="flex items-center space-x-3">
                  <Smartphone size={18} className="text-neutral-600 dark:text-neutral-300" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Active Session & Devices</span>
                    <span className="text-[10px] text-neutral-400">Current browser session verified</span>
                  </div>
                </div>
                <ChevronRight size={16} className={`text-neutral-400 transition-transform ${expandedRow === 'devices' ? 'rotate-90' : ''}`} />
              </button>
              {expandedRow === 'devices' && (
                <div className="px-3 py-2.5 bg-white/70 dark:bg-neutral-900/60 text-[11px] text-neutral-600 dark:text-neutral-300">
                  Signed in on this device via Social City Firebase Auth ({currentUser.uid.slice(0, 8)}…).
                </div>
              )}
            </div>
          </div>

          <div className="pt-2 text-center">
            <button
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs font-bold transition-colors"
            >
              Done
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
