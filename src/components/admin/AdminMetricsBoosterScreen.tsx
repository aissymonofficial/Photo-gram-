import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Rocket, 
  Search, 
  Heart, 
  Users, 
  UserPlus, 
  FileText, 
  Sparkles, 
  CheckCircle2, 
  RotateCcw, 
  TrendingUp, 
  RefreshCw,
  Flame,
  Check,
  AlertCircle,
  Repeat2,
  Send,
  Bookmark,
  Eye,
  Zap
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Post, UserProfile } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { parseMetricInput, formatUserMetric, formatPostLikes, getLogicalPostViews } from '../../utils/metricUtils';
import { AdminPostBoostModal } from './AdminPostBoostModal';

interface AdminMetricsBoosterScreenProps {
  initialSelectedUserUid?: string;
  onNavigateToUser?: (user: UserProfile) => void;
}

export const AdminMetricsBoosterScreen: React.FC<AdminMetricsBoosterScreenProps> = ({
  initialSelectedUserUid,
  onNavigateToUser
}) => {
  const { users, posts, batchAdjustMetrics, countAdjustmentLogs, saveAllAdminChanges } = useAdmin();
  const { updateAnyUserProfile } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(() => {
    if (initialSelectedUserUid) {
      return users.find(u => u.uid === initialSelectedUserUid) || users[0] || null;
    }
    return users[0] || null;
  });

  // Metric input states (accepts any custom string, numbers, shorthand like 10.5M, 1B, emojis, etc.)
  const [followersInput, setFollowersInput] = useState<string>('');
  const [followingInput, setFollowingInput] = useState<string>('');
  const [likesInput, setLikesInput] = useState<string>('');
  const [postsInput, setPostsInput] = useState<string>('');
  const [reason, setReason] = useState<string>('Custom Lifetime Metric Booster');
  const [isSaving, setIsSaving] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [selectedPostForBoost, setSelectedPostForBoost] = useState<Post | null>(null);

  // Sync inputs whenever selected user changes or users state updates
  useEffect(() => {
    if (selectedUser) {
      const latest = users.find(u => u.uid === selectedUser.uid) || selectedUser;
      setFollowersInput(latest.customFollowersDisplay || (latest.followersCount !== undefined ? String(latest.followersCount) : '0'));
      setFollowingInput(latest.customFollowingDisplay || (latest.followingCount !== undefined ? String(latest.followingCount) : '0'));
      setLikesInput(latest.customLikesDisplay || (latest.totalLikesCount !== undefined ? String(latest.totalLikesCount) : '0'));
      setPostsInput(latest.customPostsDisplay || (latest.postsCount !== undefined ? String(latest.postsCount) : '0'));
    }
  }, [selectedUser?.uid, users]);

  // Filtered users for search dropdown/list
  const searchResults = users.filter(u =>
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Quick preset adder helpers
  const addFollowers = (amount: number) => {
    const parsed = parseMetricInput(followersInput, 0);
    const newVal = Math.max(0, parsed.numeric + amount);
    setFollowersInput(String(newVal));
  };

  const addLikes = (amount: number) => {
    const parsed = parseMetricInput(likesInput, 0);
    const newVal = Math.max(0, parsed.numeric + amount);
    setLikesInput(String(newVal));
  };

  const setSpecialPreset = (field: 'followers' | 'likes', displayVal: string) => {
    if (field === 'followers') setFollowersInput(displayVal);
    if (field === 'likes') setLikesInput(displayVal);
  };

  // Reset back to original values
  const handleResetToCurrent = () => {
    if (!selectedUser) return;
    const latest = users.find(u => u.uid === selectedUser.uid) || selectedUser;
    setFollowersInput(latest.customFollowersDisplay || String(latest.followersCount ?? 0));
    setFollowingInput(latest.customFollowingDisplay || String(latest.followingCount ?? 0));
    setLikesInput(latest.customLikesDisplay || String(latest.totalLikesCount ?? 0));
    setPostsInput(latest.customPostsDisplay || String(latest.postsCount ?? 0));
  };

  // Save all edited values live
  const handleSaveMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    setIsSaving(true);
    try {
      const followersParsed = parseMetricInput(followersInput, selectedUser.followersCount || 0);
      const followingParsed = parseMetricInput(followingInput, selectedUser.followingCount || 0);
      const likesParsed = parseMetricInput(likesInput, selectedUser.totalLikesCount || 0);
      const postsParsed = parseMetricInput(postsInput, selectedUser.postsCount || 0);

      const payload = {
        followersCount: Math.max(0, followersParsed.numeric),
        followingCount: Math.max(0, followingParsed.numeric),
        totalLikesCount: Math.max(0, likesParsed.numeric),
        postsCount: Math.max(0, postsParsed.numeric),
        customFollowersDisplay:
          followersInput.trim() && followersInput.trim() !== String(followersParsed.numeric)
            ? followersInput.trim()
            : '',
        customFollowingDisplay:
          followingInput.trim() && followingInput.trim() !== String(followingParsed.numeric)
            ? followingInput.trim()
            : '',
        customLikesDisplay:
          likesInput.trim() && likesInput.trim() !== String(likesParsed.numeric)
            ? likesInput.trim()
            : '',
        customPostsDisplay:
          postsInput.trim() && postsInput.trim() !== String(postsParsed.numeric)
            ? postsInput.trim()
            : '',
      };

      // 1. Update in AdminContext
      await batchAdjustMetrics(selectedUser.uid, payload, reason.trim() || 'Custom Metric Booster');

      // 2. Sync to AuthContext & Live app state across all sessions
      await updateAnyUserProfile(selectedUser.uid, payload);
      await saveAllAdminChanges();

      setSuccessToast(`🎉 @${selectedUser.username} এর লাইক ও ফলোয়ার্স সফলভাবে সেভ ও রিয়েল-টাইমে আপডেট হয়েছে!`);
      setTimeout(() => setSuccessToast(null), 4000);
    } catch (err: any) {
      setErrorToast(`Error applying booster: ${err?.message || 'Failed'}`);
      setTimeout(() => setErrorToast(null), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  const currentFollowersDisplay = formatUserMetric(selectedUser?.followersCount, selectedUser?.customFollowersDisplay);
  const currentLikesDisplay = formatUserMetric(selectedUser?.totalLikesCount, selectedUser?.customLikesDisplay);
  const currentFollowingDisplay = formatUserMetric(selectedUser?.followingCount, selectedUser?.customFollowingDisplay);
  const currentPostsDisplay = formatUserMetric(selectedUser?.postsCount, selectedUser?.customPostsDisplay);

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      
      {/* 1. Header Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-yellow-500/10 border border-amber-500/30 space-y-2 relative overflow-hidden shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-black shadow-md">
              <Rocket size={22} className="animate-bounce" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h2 className="text-sm font-black tracking-tight">Engagement & Metrics Booster</h2>
                <Flame size={15} className="text-orange-500" />
              </div>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-300 font-medium">
                সংখ্যা বা কিবোর্ডের যেকোনো টেক্সট (যেমন: 10M, 1.5B, 👑 VIP) লিখে লাইভ বাড়ান
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Success Notification Toast */}
      <AnimatePresence>
        {successToast && (
          <motion.div
            key="booster-success-toast"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3 rounded-2xl bg-emerald-500 text-white font-bold text-xs shadow-lg flex items-center space-x-2"
          >
            <CheckCircle2 size={18} className="shrink-0" />
            <span>{successToast}</span>
          </motion.div>
        )}
        {errorToast && (
          <motion.div
            key="booster-error-toast"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-3 rounded-2xl bg-rose-500 text-white font-bold text-xs shadow-lg flex items-center space-x-2"
          >
            <AlertCircle size={18} className="shrink-0" />
            <span>{errorToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. User Selector / Search Hub */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5">
        <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block">
          ১. টার্গেট ইউজার নির্বাচন করুন (Select User to Boost)
        </label>

        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-neutral-400" />
          <input
            type="text"
            placeholder="ইউজারনেম, নাম বা ইমেইল দিয়ে খুঁজুন..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl pl-9 pr-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {/* Search Results Dropdown List */}
        {searchQuery.trim() ? (
          <div className="max-h-48 overflow-y-auto no-scrollbar space-y-1 pt-1">
            {searchResults.length === 0 ? (
              <p className="text-[11px] text-neutral-400 py-2 text-center">কোন ইউজার খুঁজে পাওয়া যায়নি</p>
            ) : (
              searchResults.map(u => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => {
                    setSelectedUser(u);
                    setSearchQuery('');
                  }}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all ${
                    selectedUser?.uid === u.uid
                      ? 'bg-amber-500/15 border border-amber-500/40 text-amber-500 font-bold'
                      : 'hover:bg-neutral-100 dark:hover:bg-neutral-800/60'
                  }`}
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <Avatar src={u.photoURL} alt={u.username} size="sm" hasGoldCrown={u.hasGoldCrown} />
                    <div className="min-w-0">
                      <span className="text-xs font-bold block truncate">{u.displayName || u.username}</span>
                      <span className="text-[10px] text-neutral-400 truncate">@{u.username}</span>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-neutral-400">
                    {formatUserMetric(u.followersCount, u.customFollowersDisplay)} followers
                  </span>
                </button>
              ))
            )}
          </div>
        ) : (
          /* Horizontal Quick User Avatars */
          <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar pt-1">
            {users.slice(0, 8).map(u => {
              const isSelected = selectedUser?.uid === u.uid;
              return (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => setSelectedUser(u)}
                  className={`flex flex-col items-center space-y-1 p-1.5 rounded-2xl transition-all shrink-0 ${
                    isSelected
                      ? 'bg-amber-500/20 ring-2 ring-amber-500 scale-105'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  <Avatar src={u.photoURL} alt={u.username} size="md" hasGoldCrown={u.hasGoldCrown} />
                  <span className="text-[9px] font-bold max-w-[54px] truncate">{u.username}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Selected User Overview Card */}
      {selectedUser && (
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 min-w-0">
              <Avatar
                src={selectedUser.photoURL}
                alt={selectedUser.username}
                size="lg"
                hasGoldCrown={selectedUser.hasGoldCrown}
              />
              <div className="min-w-0">
                <div className="flex items-center space-x-1">
                  <span className="text-sm font-extrabold truncate text-neutral-900 dark:text-white">
                    {selectedUser.displayName || selectedUser.username}
                  </span>
                  {selectedUser.isVerified && <VerifiedBadge size={14} />}
                  {selectedUser.hasGoldCrown && <GoldCrownBadge size={15} />}
                </div>
                <span className="text-xs text-neutral-400 truncate block">@{selectedUser.username}</span>
              </div>
            </div>

            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                onClick={handleResetToCurrent}
                title="Reset to current stats"
                className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-white active:scale-95 transition-all"
              >
                <RotateCcw size={15} />
              </button>
              {onNavigateToUser && (
                <button
                  type="button"
                  onClick={() => onNavigateToUser(selectedUser)}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/10 text-amber-500 font-bold text-[11px] hover:bg-amber-500/20 active:scale-95"
                >
                  View Profile
                </button>
              )}
            </div>
          </div>

          {/* Current Live Stats */}
          <div className="grid grid-cols-4 gap-1.5 pt-1 text-center">
            <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80">
              <span className="text-[9px] text-neutral-400 block uppercase font-bold">Followers</span>
              <span className="text-xs font-black text-amber-500 truncate block">
                {currentFollowersDisplay}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80">
              <span className="text-[9px] text-neutral-400 block uppercase font-bold">Likes</span>
              <span className="text-xs font-black text-rose-500 truncate block">
                {currentLikesDisplay}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80">
              <span className="text-[9px] text-neutral-400 block uppercase font-bold">Following</span>
              <span className="text-xs font-black text-neutral-700 dark:text-neutral-300 truncate block">
                {currentFollowingDisplay}
              </span>
            </div>

            <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80">
              <span className="text-[9px] text-neutral-400 block uppercase font-bold">Posts</span>
              <span className="text-xs font-black text-neutral-700 dark:text-neutral-300 truncate block">
                {currentPostsDisplay}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4. Booster Form: Hand-Typed Custom Input Fields & Quick Presets */}
      {selectedUser && (
        <form onSubmit={handleSaveMetrics} className="space-y-4">
          
          {/* A. Followers Booster Field */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-amber-500/10 text-amber-500">
                  <Users size={16} />
                </div>
                <div>
                  <span className="text-xs font-extrabold block">ফলোয়ার্স সংখ্যা (Followers Count & Text)</span>
                  <span className="text-[10px] text-neutral-400">যেকোনো সংখ্যা বা টেক্সট (যেমন: 10M, 1.2B, 999K+, 👑 VIP) টাইপ করুন</span>
                </div>
              </div>
              <span className="text-[11px] font-bold text-amber-500">
                Live: {currentFollowersDisplay}
              </span>
            </div>

            {/* Custom Input Field allowing ANY keyboard character */}
            <div className="relative">
              <input
                type="text"
                required
                value={followersInput}
                onChange={e => setFollowersInput(e.target.value)}
                placeholder="যেমন: 50000, 10.5M, 1.2B, 👑 VIP 1M"
                className="w-full px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-800/80 border-2 border-amber-500/30 rounded-xl text-base font-black text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <span className="absolute right-3.5 top-3 text-xs font-bold text-neutral-400">Followers</span>
            </div>

            {/* Quick 1-Tap Preset Increment & Shorthand Pills */}
            <div className="space-y-1.5">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pt-0.5">
                <span className="text-[10px] font-bold text-neutral-400 shrink-0">Quick Add:</span>
                {[
                  { label: '+1,000', val: 1000 },
                  { label: '+10,000', val: 10000 },
                  { label: '+50,000', val: 50000 },
                  { label: '+100K', val: 100000 },
                  { label: '+1M', val: 1000000 },
                ].map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => addFollowers(preset.val)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[11px] font-bold whitespace-nowrap active:scale-95 transition-all border border-amber-500/20"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Shorthand Preset Tags */}
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold text-neutral-400 shrink-0">Presets:</span>
                {['100K', '500K+', '1M', '10.5M', '50M', '100M', '1.2B', '👑 1M VIP'].map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSpecialPreset('followers', tag)}
                    className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-[10px] font-bold whitespace-nowrap hover:bg-amber-500 hover:text-black transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* B. Total Likes Booster Field */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
                  <Heart size={16} />
                </div>
                <div>
                  <span className="text-xs font-extrabold block">মোট লাইক সংখ্যা (Total Likes Count & Text)</span>
                  <span className="text-[10px] text-neutral-400">যেকোনো সংখ্যা বা টেক্সট (যেমন: 250000, 5M, 100K+) টাইপ করুন</span>
                </div>
              </div>
              <span className="text-[11px] font-bold text-rose-500">
                Live: {currentLikesDisplay}
              </span>
            </div>

            {/* Custom Input Field */}
            <div className="relative">
              <input
                type="text"
                required
                value={likesInput}
                onChange={e => setLikesInput(e.target.value)}
                placeholder="যেমন: 250000, 5M, 2.5B, ❤️ 1M"
                className="w-full px-3.5 py-2.5 bg-neutral-50 dark:bg-neutral-800/80 border-2 border-rose-500/30 rounded-xl text-base font-black text-neutral-900 dark:text-white focus:outline-none focus:border-rose-500"
              />
              <span className="absolute right-3.5 top-3 text-xs font-bold text-neutral-400">Likes</span>
            </div>

            {/* Quick 1-Tap Preset Increment Pills */}
            <div className="space-y-1.5">
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pt-0.5">
                <span className="text-[10px] font-bold text-neutral-400 shrink-0">Quick Add:</span>
                {[
                  { label: '+1,000', val: 1000 },
                  { label: '+10,000', val: 10000 },
                  { label: '+50,000', val: 50000 },
                  { label: '+100K', val: 100000 },
                  { label: '+500K', val: 500000 },
                ].map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => addLikes(preset.val)}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[11px] font-bold whitespace-nowrap active:scale-95 transition-all border border-rose-500/20"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Shorthand Preset Tags */}
              <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar">
                <span className="text-[10px] font-bold text-neutral-400 shrink-0">Presets:</span>
                {['50K', '250K', '1M', '5M', '25M', '100M', '❤️ 5M+'].map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSpecialPreset('likes', tag)}
                    className="px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-[10px] font-bold whitespace-nowrap hover:bg-rose-500 hover:text-white transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* C. Following & Posts Count (Grid of 2) */}
          <div className="grid grid-cols-2 gap-2.5">
            {/* Following Count */}
            <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-1.5">
              <div className="flex items-center space-x-1.5 text-neutral-500">
                <UserPlus size={14} className="text-neutral-700 dark:text-neutral-300" />
                <span className="text-[11px] font-bold">Following Count</span>
              </div>
              <input
                type="text"
                required
                value={followingInput}
                onChange={e => setFollowingInput(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm font-black text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            {/* Posts Count */}
            <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-1.5">
              <div className="flex items-center space-x-1.5 text-neutral-500">
                <FileText size={14} className="text-neutral-700 dark:text-neutral-300" />
                <span className="text-[11px] font-bold">Posts Count</span>
              </div>
              <input
                type="text"
                required
                value={postsInput}
                onChange={e => setPostsInput(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-sm font-black text-neutral-900 dark:text-white focus:outline-none focus:border-neutral-900 dark:focus:border-white"
              />
            </div>
          </div>

          {/* Audit Reason Field */}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider block">
              পরিবর্তনের কারণ বা নোট (Audit Note)
            </label>
            <input
              type="text"
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="e.g. Creator Growth Boost"
              className="w-full px-3.5 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* 5. Master Action Buttons */}
          <div className="pt-2 flex items-center space-x-2">
            <button
              type="button"
              onClick={handleResetToCurrent}
              className="py-3.5 px-4 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-xs font-bold active:scale-98 transition-all"
            >
              Reset
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 text-black font-black text-xs uppercase tracking-wider shadow-lg hover:opacity-95 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>লাইভ আপডেট হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Rocket size={16} />
                  <span>🚀 পরিবর্তন সেভ ও লাইভ করুন (Boost Live)</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* 6. Recent Boost History Stream */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-neutral-500 uppercase tracking-wider">
          <TrendingUp size={14} />
          <span>সাম্প্রতিক বুস্ট ও মেট্রিক হিস্ট্রি (Recent Metric Boost Logs)</span>
        </div>

        <div className="space-y-1.5">
          {countAdjustmentLogs.slice(0, 5).map(log => (
            <div
              key={log.id}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs space-y-1"
            >
              <div className="flex items-center justify-between font-bold">
                <span className="text-neutral-800 dark:text-neutral-200">@{log.targetUsername}</span>
                <span className="text-amber-500 font-extrabold">
                  {log.field}: {log.beforeValue.toLocaleString()} → {log.newValue.toLocaleString()}
                </span>
              </div>
              <p className="text-neutral-500 text-[11px]">{log.reason}</p>
              <span className="text-[9px] text-neutral-400 block">
                by @{log.adminUsername} • {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 7. Per-Post Engagement Booster (Likes, Reposts, Shares, Saves) */}
      {selectedUser && (() => {
        const userPosts = posts.filter(
          (p) => p.authorId === selectedUser.uid || p.userId === selectedUser.uid
        );
        return (
          <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between border-b border-neutral-200/70 dark:border-neutral-800 pb-2">
              <div className="flex items-center space-x-2">
                <div className="p-1.5 rounded-lg bg-amber-500/15 text-amber-500">
                  <Zap size={16} />
                </div>
                <div>
                  <span className="text-xs font-extrabold block">
                    পোস্ট ও রিলস এনগেজমেন্ট বুস্ট (Likes, Reposts, Shares, Saves)
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    @{selectedUser.username} এর যেকোনো পোস্টে ক্লিক করে লাইক, রিপোস্ট, শেয়ার ও সেভ বাড়ান
                  </span>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                {userPosts.length} Posts
              </span>
            </div>

            {userPosts.length === 0 ? (
              <p className="text-[11px] text-neutral-400 text-center py-4">
                এই ইউজারের এখনো কোনো পোস্ট বা রিলস নেই
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {userPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => setSelectedPostForBoost(post)}
                    className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700 hover:border-amber-500/60 text-left flex items-center space-x-3 active:scale-98 transition-all cursor-pointer"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-black shrink-0 border border-neutral-700">
                      {post.coverImageUrl || post.imageUrl ? (
                        <img
                          src={post.coverImageUrl || post.imageUrl}
                          alt={post.caption || 'Post'}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-500">
                          <FileText size={16} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold block truncate">
                        {post.title || post.caption || 'No Caption'}
                      </span>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold mt-1">
                        <span className="flex items-center space-x-0.5 text-rose-500">
                          <Heart size={10} />
                          <span>{formatPostLikes(post.likesCount || 0)}</span>
                        </span>
                        <span className="flex items-center space-x-0.5 text-emerald-500">
                          <Repeat2 size={10} />
                          <span>{formatPostLikes(post.repostsCount || 0)}</span>
                        </span>
                        <span className="flex items-center space-x-0.5 text-sky-500">
                          <Send size={9} />
                          <span>{formatPostLikes(post.sharesCount || 0)}</span>
                        </span>
                        <span className="flex items-center space-x-0.5 text-amber-500">
                          <Bookmark size={10} />
                          <span>{formatPostLikes(post.savesCount || 0)}</span>
                        </span>
                        <span className="flex items-center space-x-0.5 text-neutral-400">
                          <Eye size={10} />
                          <span>{formatPostLikes(getLogicalPostViews(post))}</span>
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      <AdminPostBoostModal
        post={selectedPostForBoost}
        onClose={() => setSelectedPostForBoost(null)}
        onSuccess={(result) => {
          setSuccessToast(
            `✓ লাইক (${formatPostLikes(result.likesCount)}), রিপোস্ট (${formatPostLikes(result.repostsCount)}), শেয়ার (${formatPostLikes(result.sharesCount)}) ও সেভ (${formatPostLikes(result.savesCount)}) লাইভ আপডেট হয়েছে!`
          );
          setTimeout(() => setSuccessToast(null), 4000);
        }}
        onError={(msg) => {
          setErrorToast(msg);
          setTimeout(() => setErrorToast(null), 4000);
        }}
      />

    </div>
  );
};
