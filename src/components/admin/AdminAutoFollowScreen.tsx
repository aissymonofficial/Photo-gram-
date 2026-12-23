import React, { useState } from 'react';
import { 
  Radio, 
  Users, 
  ShieldCheck, 
  CheckCircle2, 
  Plus, 
  Trash2, 
  RefreshCw, 
  Sparkles, 
  Lock, 
  AlertTriangle,
  History,
  Check,
  Search,
  Save,
  Shield,
  UserCheck,
  AlertCircle
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { motion, AnimatePresence } from 'motion/react';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const AdminAutoFollowScreen: React.FC = () => {
  const { 
    users, 
    autoFollowConfig, 
    updateAutoFollowConfig, 
    toggleFollowLockUser, 
    applyAutoFollowToAllExistingUsers,
    saveAllAdminChanges,
    auditLogs 
  } = useAdmin();

  const [isApplying, setIsApplying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [applyResult, setApplyResult] = useState<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingUnlockUser, setPendingUnlockUser] = useState<{ uid: string; username: string } | null>(null);

  const lockedUids = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || ['admin_aissymon_001'];
  
  // Follow Locked Accounts
  const lockedUsers = users.filter(u => lockedUids.includes(u.uid));
  
  // Searchable non-locked accounts
  const availableUsers = users.filter(
    u => !lockedUids.includes(u.uid) &&
    (u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
     u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
     u.email.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleToggleAutoFollow = async () => {
    await updateAutoFollowConfig({ enabled: !autoFollowConfig.enabled });
  };

  const handleTogglePreventUnfollow = async () => {
    await updateAutoFollowConfig({ preventUnfollow: !autoFollowConfig.preventUnfollow });
  };

  const handleSaveAll = async () => {
    setIsSaving(true);
    try {
      await saveAllAdminChanges();
      setSaveToast('🎉 ফলো লক সেটিংস ও সকল তথ্য সফলভাবে সেভ এবং রিয়েল-টাইমে সিঙ্ক করা হয়েছে!');
      setTimeout(() => setSaveToast(null), 4000);
    } catch (err: any) {
      setErrorToast(`Save error: ${err?.message || 'Failed'}`);
      setTimeout(() => setErrorToast(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const [confirmApplyAll, setConfirmApplyAll] = useState(false);

  const handleApplyToAll = async () => {
    if (!confirmApplyAll) {
      setConfirmApplyAll(true);
      setTimeout(() => setConfirmApplyAll(false), 4000);
      return;
    }
    setConfirmApplyAll(false);
    setIsApplying(true);
    const count = await applyAutoFollowToAllExistingUsers();
    setIsApplying(false);
    setApplyResult(`সফলভাবে ${count} টি ফলো কানেকশনে ফলো লক কার্যকর করা হয়েছে।`);
    setTimeout(() => setApplyResult(null), 4000);
  };

  const autoFollowAuditLogs = auditLogs.filter(l => l.targetType === 'auto_follow');

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      
      {/* 1. Feature Status Banner */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black shrink-0">
              <Lock size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs font-extrabold truncate">
                অটো-ফলো লক কন্ট্রোল
              </h2>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block truncate">
                নতুন অ্যাকাউন্ট খুললেই লক করা আইডি ফলো হবে
              </span>
            </div>
          </div>

          <button
            onClick={handleToggleAutoFollow}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 ${
              autoFollowConfig.enabled
                ? 'bg-emerald-600 text-white'
                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {autoFollowConfig.enabled ? 'চালু' : 'বন্ধ'}
          </button>
        </div>

        {/* Action Controls */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleSaveAll}
            disabled={isSaving}
            className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold active:scale-95 flex items-center justify-center space-x-1.5"
          >
            <Save size={13} className={isSaving ? 'animate-spin' : ''} />
            <span>{isSaving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
          </button>

          <button
            onClick={handleApplyToAll}
            disabled={isApplying || !autoFollowConfig.enabled}
            className={`py-2 px-3 rounded-xl text-xs font-bold active:scale-95 flex items-center justify-center space-x-1.5 disabled:opacity-40 transition-colors ${
              confirmApplyAll
                ? 'bg-amber-500 text-black'
                : 'bg-neutral-950 dark:bg-white text-white dark:text-black hover:opacity-90'
            }`}
          >
            <RefreshCw size={13} className={isApplying ? 'animate-spin' : ''} />
            <span>{isApplying ? 'সিঙ্ক হচ্ছে...' : confirmApplyAll ? 'নিশ্চিত করুন' : 'সবার জন্য চালু'}</span>
          </button>
        </div>

        {/* Toast / Result message */}
        <AnimatePresence>
          {saveToast && (
            <motion.div
              key="autofollow-save-toast"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center space-x-2 shadow-md"
            >
              <CheckCircle2 size={16} />
              <span>{saveToast}</span>
            </motion.div>
          )}

          {errorToast && (
            <motion.div
              key="autofollow-error-toast"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-2.5 rounded-xl bg-rose-500 text-white text-xs font-bold flex items-center space-x-2 shadow-md"
            >
              <AlertCircle size={16} />
              <span>{errorToast}</span>
            </motion.div>
          )}

          {applyResult && (
            <motion.div
              key="autofollow-apply-result"
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-2"
            >
              <CheckCircle2 size={15} />
              <span>{applyResult}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 2. Currently Locked Accounts */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center space-x-1.5">
            <Lock size={12} className="text-neutral-900 dark:text-white" />
            <span>লক করা আইডি তালিকা ({lockedUsers.length})</span>
          </span>
          <span className="text-[11px] text-neutral-700 dark:text-neutral-300 font-semibold">
            আনফলো নিষিদ্ধ
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {lockedUsers.map(user => (
            <div
              key={user.uid}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 flex items-center justify-between"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <Avatar
                  src={user.photoURL}
                  alt={user.username}
                  size="md"
                  hasGoldCrown={user.hasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center space-x-1.5 flex-wrap">
                    <span className="font-bold text-xs truncate">@{user.username}</span>
                    {user.isVerified && <VerifiedBadge size={13} />}
                    {user.hasGoldCrown && <GoldCrownBadge size={13} />}
                  </div>
                  <span className="text-[11px] text-neutral-500 truncate">{user.displayName}</span>
                  <span className="text-[10px] text-neutral-700 dark:text-neutral-300 font-bold flex items-center space-x-1 mt-0.5">
                    <Lock size={10} />
                    <span>ফলো লক কার্যকর (Mandatory Follow Lock)</span>
                  </span>
                </div>
              </div>

              {/* Unlock / Remove button if more than 1 locked user */}
              {lockedUsers.length > 1 && (
                <button
                  onClick={() => setPendingUnlockUser({ uid: user.uid, username: user.username })}
                  className="p-2 rounded-xl text-neutral-400 hover:text-red-500 bg-neutral-100 dark:bg-neutral-800 active:scale-95 transition-colors"
                  title="লক প্রত্যাহার করুন"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 3. Search & Add ANY Account to Follow Lock */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
          নতুন আইডি ফলো লকে যুক্ত করুন (Add Account to Follow Lock)
        </span>

        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="ইউজারনেম, নাম বা ইমেইল দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl pl-9 pr-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white"
          />
        </div>

        {/* Filtered User List */}
        <div className="max-h-60 overflow-y-auto no-scrollbar space-y-2">
          {availableUsers.length === 0 ? (
            <p className="text-xs text-neutral-400 py-3 text-center">
              {searchQuery ? 'কোনো ইউজার পাওয়া যায়নি' : 'অন্যান্য সকল ইউজার ইতিমধ্যে লক করা আছে'}
            </p>
          ) : (
            availableUsers.map(user => (
              <div
                key={user.uid}
                className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between"
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <Avatar
                    src={user.photoURL}
                    alt={user.username}
                    size="sm"
                    hasGoldCrown={user.hasGoldCrown}
                  />
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center space-x-1">
                      <span className="font-bold text-xs truncate">@{user.username}</span>
                      {user.isVerified && <VerifiedBadge size={11} />}
                    </div>
                    <span className="text-[10px] text-neutral-500 truncate">{user.displayName}</span>
                  </div>
                </div>

                <button
                  onClick={() => toggleFollowLockUser(user.uid, true)}
                  className="px-2.5 py-1 rounded-lg bg-neutral-950 dark:bg-white hover:opacity-90 text-white dark:text-black text-[11px] font-bold active:scale-95 flex items-center space-x-1 shrink-0"
                >
                  <Plus size={12} />
                  <span>যুক্ত করুন</span>
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 4. Audit History */}
      <div className="space-y-2 pt-1">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-neutral-500 uppercase tracking-wider">
          <History size={14} />
          <span>ফলো লক অডিট ইতিহাস</span>
        </div>

        <div className="space-y-1.5">
          {autoFollowAuditLogs.length === 0 ? (
            <p className="text-xs text-neutral-400 py-3 text-center">কোনো পরিবর্তন রেকর্ড হয়নি।</p>
          ) : (
            autoFollowAuditLogs.map(log => (
              <div
                key={log.id}
                className="p-3 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-neutral-900 dark:text-white">{log.action}</span>
                  <span className="text-[10px] text-neutral-400">
                    {new Date(log.timestamp).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-neutral-700 dark:text-neutral-300 text-[11px]">{log.reason}</p>
                <span className="text-[10px] text-neutral-400 block">By @{log.adminUsername}</span>
              </div>
            ))
          )}
        </div>
      </div>
      <ConfirmDialog
        isOpen={Boolean(pendingUnlockUser)}
        title="ফলো লক প্রত্যাহার করতে চান?"
        description={`@${pendingUnlockUser?.username || ''}-কে Mandatory Follow Lock তালিকা থেকে সরিয়ে দেওয়া হবে।`}
        confirmText="হ্যাঁ, সরিয়ে দিন"
        cancelText="বাতিল"
        loading={false}
        onConfirm={async () => {
          if (pendingUnlockUser) {
            await toggleFollowLockUser(pendingUnlockUser.uid, false);
          }
          setPendingUnlockUser(null);
        }}
        onCancel={() => setPendingUnlockUser(null)}
      />
    </div>
  );
};
