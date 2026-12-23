import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldAlert, ArrowRight, CheckCircle2, History } from 'lucide-react';
import { UserProfile } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';

interface AdminCountCorrectionModalProps {
  user: UserProfile | null;
  isOpen: boolean;
  onClose: () => void;
}

export const AdminCountCorrectionModal: React.FC<AdminCountCorrectionModalProps> = ({
  user,
  isOpen,
  onClose,
}) => {
  const { adjustUserCount, countAdjustmentLogs } = useAdmin();
  const [selectedField, setSelectedField] = useState<'followersCount' | 'followingCount' | 'postsCount' | 'totalLikesCount'>('followersCount');
  const [newValue, setNewValue] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !user) return null;

  const currentValue = user[selectedField] || 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const parsed = parseInt(newValue, 10);
    if (isNaN(parsed) || parsed < 0) {
      setErrorMessage('Please enter a valid non-negative number');
      return;
    }
    if (!reason.trim()) {
      setErrorMessage('A valid reason is required for administrative count adjustments (e.g., data migration, duplicate sync)');
      return;
    }

    setIsSubmitting(true);
    await adjustUserCount(user.uid, selectedField, parsed, reason.trim());
    setIsSubmitting(false);
    setSuccessMessage(`Updated ${selectedField} from ${currentValue.toLocaleString()} to ${parsed.toLocaleString()}`);
    setTimeout(() => {
      setSuccessMessage(null);
      onClose();
    }, 1200);
  };

  const userLogs = countAdjustmentLogs.filter(l => l.targetUserId === user.uid);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center space-x-2">
              <ShieldAlert size={18} className="text-amber-500" />
              <span className="font-bold text-sm">Safe Count Correction</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
            >
              <X size={18} />
            </button>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
              {errorMessage}
            </div>
          )}

          {/* User Preview */}
          <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 flex items-center space-x-3">
            <Avatar
              src={user.photoURL}
              alt={user.username}
              size="md"
              hasGoldCrown={user.hasGoldCrown}
            />
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-xs truncate">@{user.username}</span>
              <span className="text-[11px] text-neutral-500 truncate">{user.displayName}</span>
            </div>
          </div>

          {/* Notice */}
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Do not use this to artificially fabricate fake engagement. This tool is strictly for data reconciliation, testing, and legacy migration. Every change generates an immutable Audit Log.
          </p>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                Metric to Adjust
              </label>
              <select
                value={selectedField}
                onChange={e => {
                  setSelectedField(e.target.value as any);
                  setNewValue('');
                }}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
              >
                <option value="followersCount">Followers Count</option>
                <option value="followingCount">Following Count</option>
                <option value="postsCount">Posts Count</option>
                <option value="totalLikesCount">Total Likes Count</option>
              </select>
            </div>

            {/* Current vs New Value Display */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700">
                <span className="text-[10px] text-neutral-400 block font-medium">Before Value</span>
                <span className="text-sm font-bold text-neutral-700 dark:text-neutral-300">
                  {currentValue.toLocaleString()}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-900 dark:border-white">
                <span className="text-[10px] text-neutral-600 dark:text-neutral-300 block font-medium">New Value</span>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="Enter value..."
                  value={newValue}
                  onChange={e => setNewValue(e.target.value)}
                  className="w-full bg-transparent text-sm font-bold text-neutral-950 dark:text-white focus:outline-hidden"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block mb-1">
                Audit Reason (Required)
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Legacy follower sync correction"
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            {successMessage && (
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-1.5">
                <CheckCircle2 size={14} />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !newValue || !reason.trim()}
                className="flex-1 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold disabled:opacity-40"
              >
                {isSubmitting ? 'Recording...' : 'Apply Correction'}
              </button>
            </div>
          </form>

          {/* Adjustment History for this user */}
          {userLogs.length > 0 && (
            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
              <div className="flex items-center space-x-1 text-[11px] font-bold text-neutral-500">
                <History size={12} />
                <span>Adjustment History</span>
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto no-scrollbar">
                {userLogs.map(log => (
                  <div key={log.id} className="p-2 rounded-lg bg-neutral-50 dark:bg-neutral-800/40 text-[10px] space-y-0.5 border border-neutral-100 dark:border-neutral-800">
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-neutral-800 dark:text-neutral-200">{log.field}</span>
                      <span className="text-amber-500">{log.beforeValue} → {log.newValue}</span>
                    </div>
                    <p className="text-neutral-500">{log.reason}</p>
                    <span className="text-[9px] text-neutral-400 block">by @{log.adminUsername}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
