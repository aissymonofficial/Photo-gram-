import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Crown, 
  CheckCircle2, 
  Ban, 
  UserCheck, 
  ShieldCheck, 
  UserX, 
  Search, 
  Filter, 
  Sliders, 
  Rocket, 
  Check, 
  X, 
  AlertTriangle, 
  Sparkles, 
  RotateCcw,
  Shield,
  Heart,
  Users,
  Eye,
  ChevronRight,
  UserCog
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { UserProfile } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { formatUserMetric } from '../../utils/metricUtils';

interface AdminUserModerationHubProps {
  onSelectUserForModal?: (user: UserProfile) => void;
  onNavigateToBooster?: (userUid: string) => void;
}

export const AdminUserModerationHub: React.FC<AdminUserModerationHubProps> = ({
  onSelectUserForModal,
  onNavigateToBooster
}) => {
  const { 
    users, 
    toggleUserGoldCrown, 
    toggleUserVerification, 
    updateUserStatus,
    banUser,
    unbanUser,
    updateUserRole,
    auditLogs
  } = useAdmin();
  const { updateAnyUserProfile } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'crown' | 'verified' | 'banned' | 'suspended' | 'admins'>('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isProcessingUid, setIsProcessingUid] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // 1. Toggle Gold Crown
  const handleToggleGoldCrown = async (user: UserProfile) => {
    const nextVal = !user.hasGoldCrown;
    setIsProcessingUid(user.uid);
    try {
      await toggleUserGoldCrown(
        user.uid, 
        nextVal, 
        nextVal ? 'Granted Gold Crown VIP via Unified Moderation Hub' : 'Revoked Gold Crown VIP'
      );
      await updateAnyUserProfile(user.uid, { hasGoldCrown: nextVal });
      showToast(nextVal ? `👑 @${user.username} কে গোল্ডেন ক্রাউন দেওয়া হয়েছে!` : `👑 @${user.username} এর গোল্ডেন ক্রাউন উঠানো হয়েছে!`);
    } catch (e: any) {
      showToast(`⚠️ Action failed: ${e?.message || 'Error'}`);
    } finally {
      setIsProcessingUid(null);
    }
  };

  // 2. Toggle ID Verification
  const handleToggleVerification = async (user: UserProfile) => {
    const nextVal = !user.isVerified;
    setIsProcessingUid(user.uid);
    try {
      await toggleUserVerification(
        user.uid, 
        nextVal, 
        nextVal ? 'Granted Blue Verified Badge via Unified Moderation Hub' : 'Revoked Verified Badge'
      );
      await updateAnyUserProfile(user.uid, { isVerified: nextVal });
      showToast(nextVal ? `✓ @${user.username} এর আইডি সফলভাবে ভেরিফাই করা হয়েছে!` : `✕ @${user.username} এর ভেরিফাই ব্যাজ উঠানো হয়েছে!`);
    } catch (e: any) {
      showToast(`⚠️ Action failed: ${e?.message || 'Error'}`);
    } finally {
      setIsProcessingUid(null);
    }
  };

  // 3. Toggle Ban / Unban
  const handleToggleBan = async (user: UserProfile) => {
    const isCurrentlyBanned = user.accountStatus === 'banned' || user.accountStatus === 'suspended';
    setIsProcessingUid(user.uid);
    try {
      if (isCurrentlyBanned) {
        await unbanUser(user.uid, 'Administrative pardon & account unbanned via Unified Hub');
        await updateAnyUserProfile(user.uid, { accountStatus: 'active' });
        showToast(`🔓 @${user.username} কে আনব্যান করে সক্রিয় করা হয়েছে!`);
      } else {
        await banUser(user.uid, 'Administrative ban enforced via Unified Moderation Hub');
        await updateAnyUserProfile(user.uid, { accountStatus: 'banned' });
        showToast(`🚫 @${user.username} কে ব্যান করা হয়েছে!`);
      }
    } catch (e: any) {
      showToast(`⚠️ Action failed: ${e?.message || 'Error'}`);
    } finally {
      setIsProcessingUid(null);
    }
  };

  // Filter users list
  const filteredUsers = users.filter(user => {
    // 1. Search Query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const match = 
        user.username.toLowerCase().includes(q) ||
        user.displayName.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q);
      if (!match) return false;
    }

    // 2. Category filter
    if (activeFilter === 'crown') return user.hasGoldCrown;
    if (activeFilter === 'verified') return user.isVerified;
    if (activeFilter === 'banned') return user.accountStatus === 'banned';
    if (activeFilter === 'suspended') return user.accountStatus === 'suspended';
    if (activeFilter === 'admins') return ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(user.role?.toLowerCase()?.trim() || '');
    return true;
  });

  const crownCount = users.filter(u => u.hasGoldCrown).length;
  const verifiedCount = users.filter(u => u.isVerified).length;
  const bannedCount = users.filter(u => u.accountStatus === 'banned').length;
  const suspendedCount = users.filter(u => u.accountStatus === 'suspended').length;
  const adminCount = users.filter(u => ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(u.role?.toLowerCase()?.trim() || '')).length;

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      
      {/* 1. Header Banner */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 relative overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-black">
              <ShieldCheck size={22} />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h2 className="text-sm font-black tracking-tight">Unified Moderation & Verification Hub</h2>
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-medium">
                গোল্ডেন ক্রাউন, ব্লু ভেরিফাই, ব্যান/আনব্যান ও এডমিন কন্ট্রোল — এক ক্লিকে
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3 rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 font-bold text-xs shadow-lg flex items-center space-x-2 border border-neutral-700"
          >
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Search & Category Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search size={16} className="absolute left-3.5 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="ইউজার খুঁজুন (ইউজারনেম, নাম, ইমেইল)..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-2xl pl-10 pr-4 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-2.5 text-neutral-400 hover:text-neutral-200"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar py-0.5">
          {[
            { id: 'all', label: `সব ইউজার (${users.length})`, icon: Users },
            { id: 'crown', label: `👑 গোল্ডেন ক্রাউন (${crownCount})`, icon: Crown, activeColor: 'bg-amber-500 text-black' },
            { id: 'verified', label: `✓ ভেরিফাইড আইডি (${verifiedCount})`, icon: CheckCircle2, activeColor: 'bg-neutral-950 text-white dark:bg-white dark:text-black' },
            { id: 'banned', label: `🚫 ব্যান করা (${bannedCount})`, icon: Ban, activeColor: 'bg-red-600 text-white' },
            { id: 'suspended', label: `⚠️ সাসপেন্ড (${suspendedCount})`, icon: AlertTriangle, activeColor: 'bg-amber-600 text-white' },
            { id: 'admins', label: `👮 এডমিন স্টাফ (${adminCount})`, icon: Shield, activeColor: 'bg-neutral-950 text-white dark:bg-white dark:text-black' },
          ].map(f => {
            const isSel = activeFilter === f.id;
            return (
              <button
                key={f.id}
                onClick={() => setActiveFilter(f.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap transition-all flex items-center space-x-1.5 shrink-0 ${
                  isSel
                    ? f.activeColor || 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                    : 'bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800'
                }`}
              >
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. User Cards Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-[11px] font-bold text-neutral-400 px-1">
          <span>ইউজার তালিকা ({filteredUsers.length} জন)</span>
          <span>দ্রুত অ্যাকশন বার</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filteredUsers.length === 0 ? (
          <div className="col-span-full p-8 rounded-3xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-center space-y-2">
            <Users size={32} className="mx-auto text-neutral-400 opacity-60" />
            <p className="text-xs font-bold text-neutral-400">কোন ইউজার পাওয়া যায়নি</p>
          </div>
        ) : (
          filteredUsers.map(user => {
            const isBanned = user.accountStatus === 'banned' || user.accountStatus === 'suspended';
            const isBusy = isProcessingUid === user.uid;

            return (
              <div
                key={user.uid}
                className={`p-3.5 rounded-3xl bg-white dark:bg-neutral-950 border transition-all space-y-3 ${
                  isBanned 
                    ? 'border-red-500/40 bg-red-500/[0.02]' 
                    : user.hasGoldCrown 
                    ? 'border-amber-500/40' 
                    : 'border-neutral-200/80 dark:border-neutral-800'
                }`}
              >
                {/* User Header Info */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3 min-w-0">
                    <Avatar
                      src={user.photoURL}
                      alt={user.username}
                      size="md"
                      hasGoldCrown={user.hasGoldCrown}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-extrabold text-xs truncate text-neutral-900 dark:text-white">
                          @{user.username}
                        </span>
                        {user.isVerified && <VerifiedBadge size={13} />}
                        {user.hasGoldCrown && <GoldCrownBadge size={13} />}
                        {['admin', 'superadmin', 'super-admin', 'super_admin'].includes(user.role?.toLowerCase()?.trim() || '') && (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-neutral-900 dark:bg-white text-white dark:text-black">
                            Admin
                          </span>
                        )}
                        {isBanned && (
                          <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-300 border border-red-300 dark:border-red-800">
                            {user.accountStatus}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-neutral-500 truncate block">{user.displayName}</span>
                    </div>
                  </div>

                  {/* Metrics Badge */}
                  <div className="text-right shrink-0">
                    <div className="flex items-center space-x-2 text-[10px] text-neutral-400 font-bold">
                      <span className="text-amber-500">{formatUserMetric(user.customFollowersDisplay, user.followersCount)} f</span>
                      <span>•</span>
                      <span className="text-rose-500">{formatUserMetric(user.customLikesDisplay, user.totalLikesCount || 0)} likes</span>
                    </div>
                  </div>
                </div>

                {/* Direct 1-Click Action Control Grid */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  
                  {/* 1. Gold Crown Toggle Button */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleGoldCrown(user)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center space-x-1.5 transition-all active:scale-95 border ${
                      user.hasGoldCrown
                        ? 'bg-amber-500 text-black border-amber-600 shadow-xs'
                        : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/30'
                    }`}
                  >
                    <Crown size={14} />
                    <span>{user.hasGoldCrown ? '👑 গোল্ড ক্রাউন উঠান' : '👑 গোল্ড ক্রাউন দিন'}</span>
                  </button>

                  {/* 2. Blue Verify Toggle Button */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleVerification(user)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center space-x-1.5 transition-all active:scale-95 border ${
                      user.isVerified
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-900 dark:border-white shadow-xs'
                        : 'bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-900 dark:text-white border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <CheckCircle2 size={14} />
                    <span>{user.isVerified ? '✓ ভেরিফাই উঠান' : '✓ আইডি ভেরিফাই'}</span>
                  </button>

                  {/* 3. Ban / Unban Toggle Button */}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleToggleBan(user)}
                    className={`py-2 px-2.5 rounded-xl text-[11px] font-extrabold flex items-center justify-center space-x-1.5 transition-all active:scale-95 border ${
                      isBanned
                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                        : 'bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30'
                    }`}
                  >
                    {isBanned ? <UserCheck size={14} /> : <Ban size={14} />}
                    <span>{isBanned ? '🔓 আনব্যান করুন (Unban)' : '🚫 ব্যান করুন (Ban)'}</span>
                  </button>

                  {/* 4. Booster Shortcut Button */}
                  <button
                    type="button"
                    onClick={() => {
                      if (onNavigateToBooster) {
                        onNavigateToBooster(user.uid);
                      }
                    }}
                    className="py-2 px-2.5 rounded-xl text-[11px] font-extrabold bg-neutral-950 dark:bg-white text-white dark:text-black flex items-center justify-center space-x-1.5 active:scale-95 transition-all hover:opacity-90"
                  >
                    <Rocket size={14} />
                    <span>⚡ লাইক/ফলোয়ার বাড়ান</span>
                  </button>

                </div>

                {/* Secondary Row: Admin Status & Inspect Modal Trigger */}
                <div className="flex items-center justify-between pt-1 border-t border-neutral-100 dark:border-neutral-800 text-[10px]">
                  {user.role === 'admin' || user.role === 'super_admin' ? (
                    <div className="text-neutral-900 dark:text-white font-bold flex items-center space-x-1">
                      <Shield size={12} />
                      <span>এডমিন (ডাটাবেস ভেরিফাইড 🔒)</span>
                    </div>
                  ) : (
                    <div className="text-neutral-400 font-medium flex items-center space-x-1">
                      <Shield size={12} className="opacity-40" />
                      <span>ইউজার (এডমিন কেবল DB থেকে)</span>
                    </div>
                  )}

                  {onSelectUserForModal && (
                    <button
                      type="button"
                      onClick={() => onSelectUserForModal(user)}
                      className="text-neutral-900 dark:text-white hover:underline font-bold flex items-center space-x-0.5"
                    >
                      <span>সম্পূর্ণ প্রোফাইল ও বিস্তারিত</span>
                      <ChevronRight size={12} />
                    </button>
                  )}
                </div>

              </div>
            );
          })
        )}
        </div>
      </div>

    </div>
  );
};
