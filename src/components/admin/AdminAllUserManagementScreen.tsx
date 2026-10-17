import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Search, 
  Crown, 
  CheckCircle2, 
  ShieldAlert, 
  Heart, 
  ArrowLeft, 
  Save, 
  Trash2, 
  Ban, 
  Check, 
  Lock, 
  FileText, 
  Plus, 
  Sparkles, 
  Mail, 
  ShieldCheck, 
  UserCheck, 
  Radio, 
  Flame, 
  ExternalLink,
  ChevronRight,
  AlertTriangle,
  RotateCcw,
  UserPlus,
  UserMinus
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { UserProfile, HologramRingStyle, Post } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { HolographicFrame } from '../common/HolographicFrame';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { parseMetricInput, formatNumber } from '../../utils/metricUtils';

interface AdminAllUserManagementScreenProps {
  onBackToDashboard?: () => void;
  initialUserUid?: string;
}

export const AdminAllUserManagementScreen: React.FC<AdminAllUserManagementScreenProps> = ({
  onBackToDashboard,
  initialUserUid
}) => {
  const { 
    users, 
    posts, 
    batchAdjustMetrics, 
    toggleUserVerification, 
    toggleUserGoldCrown, 
    setUserHologramRing, 
    updateUserStatus, 
    banUser, 
    unbanUser, 
    deleteUserPermanently, 
    toggleFollowLockUser,
    isUserFollowLocked,
    updatePostMetrics,
    saveAllAdminChanges 
  } = useAdmin();

  const { currentUser, updateAnyUserProfile, removeAccountByAdmin, toggleFollow, followingIds } = useAuth();

  // Navigation & Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'admin' | 'gold_crown' | 'verified' | 'banned'>('all');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);

  // Editable fields for the selected user (Real-time keyboard input)
  const [editFollowers, setEditFollowers] = useState<string>('0');
  const [editFollowing, setEditFollowing] = useState<string>('0');
  const [editLikes, setEditLikes] = useState<string>('0');
  const [editPostsCount, setEditPostsCount] = useState<string>('0');
  const [isVerified, setIsVerified] = useState<boolean>(false);
  const [hasGoldCrown, setHasGoldCrown] = useState<boolean>(false);
  const [selectedRing, setSelectedRing] = useState<HologramRingStyle>('solar_flare');
  const [isFollowLocked, setIsFollowLocked] = useState<boolean>(false);
  const [accountStatus, setAccountStatus] = useState<'active' | 'restricted' | 'suspended' | 'banned'>('active');

  // Post Like Editor State
  const [selectedPostForBoost, setSelectedPostForBoost] = useState<Post | null>(null);
  const [postLikeInput, setPostLikeInput] = useState<string>('0');

  // Action status state
  const [isSaving, setIsSaving] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Ensure master admin user is always in the list and pinned to the very top
  const sortedAndFilteredUsers = useMemo(() => {
    // Determine admin checking function
    const isUserAdmin = (u: UserProfile) => {
      const r = (u.role || '').toLowerCase().trim();
      return (
        r === 'admin' ||
        r === 'superadmin' ||
        r === 'super-admin' ||
        r === 'super_admin' ||
        (currentUser && u.uid === currentUser.uid && ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(currentUser.role?.toLowerCase()?.trim() || ''))
      );
    };

    // Make sure currentUser (if admin) exists in the master list
    let fullList = [...users];
    if (currentUser && isUserAdmin(currentUser)) {
      const exists = fullList.some(u => u.uid === currentUser.uid || u.email?.toLowerCase() === currentUser.email?.toLowerCase());
      if (!exists) {
        fullList.push(currentUser);
      }
    }

    // Filter out dummy demo accounts if any
    fullList = fullList.filter(u => !u.uid?.startsWith('demo_user_'));

    // Separate Admin accounts and Regular users
    const adminAccounts: UserProfile[] = [];
    const regularAccounts: UserProfile[] = [];

    fullList.forEach(u => {
      if (isUserAdmin(u)) {
        adminAccounts.push(u);
      } else {
        regularAccounts.push(u);
      }
    });

    // Pinned Admin accounts at top, then regular accounts
    let unifiedList = [...adminAccounts, ...regularAccounts];

    // Filter by tab
    if (filterTab === 'admin') {
      unifiedList = unifiedList.filter(u => isUserAdmin(u));
    } else if (filterTab === 'gold_crown') {
      unifiedList = unifiedList.filter(u => u.hasGoldCrown);
    } else if (filterTab === 'verified') {
      unifiedList = unifiedList.filter(u => u.isVerified);
    } else if (filterTab === 'banned') {
      unifiedList = unifiedList.filter(u => u.accountStatus === 'banned');
    }

    // Filter by search query (Name, Username, Email)
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      unifiedList = unifiedList.filter(u => 
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
      );
    }

    return unifiedList;
  }, [users, currentUser, filterTab, searchQuery]);

  // When a user is selected, populate form inputs
  const handleSelectUser = (user: UserProfile) => {
    setSelectedUser(user);
    setEditFollowers(user.customFollowersDisplay || String(user.followersCount ?? 0));
    setEditFollowing(user.customFollowingDisplay || String(user.followingCount ?? 0));
    setEditLikes(user.customLikesDisplay || String(user.totalLikesCount ?? 0));
    setEditPostsCount(user.customPostsDisplay || String(user.postsCount ?? 0));
    setIsVerified(!!user.isVerified);
    setHasGoldCrown(!!user.hasGoldCrown);
    setSelectedRing(user.hologramRingStyle || 'solar_flare');
    setIsFollowLocked(isUserFollowLocked(user.uid));
    setAccountStatus(user.accountStatus || 'active');
    setSelectedPostForBoost(null);
  };

  // Auto-select user if initialUserUid was passed
  useEffect(() => {
    if (initialUserUid && users.length > 0) {
      const match = users.find(u => u.uid === initialUserUid);
      if (match) {
        handleSelectUser(match);
      }
    }
  }, [initialUserUid, users]);

  // Real-time update check if user is admin
  const isSelectedAdmin = useMemo(() => {
    if (!selectedUser) return false;
    const r = (selectedUser.role || '').toLowerCase().trim();
    return (
      r === 'admin' ||
      r === 'superadmin' ||
      r === 'super-admin' ||
      r === 'super_admin' ||
      (currentUser && selectedUser.uid === currentUser.uid && ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(currentUser.role?.toLowerCase()?.trim() || ''))
    );
  }, [selectedUser, currentUser]);

  // Posts belonging to the selected user
  const userPosts = useMemo(() => {
    if (!selectedUser) return [];
    return posts.filter(p => p.authorId === selectedUser.uid || p.userId === selectedUser.uid);
  }, [posts, selectedUser]);

  // Helper for quick follower preset addition
  const addFollowerPreset = (amount: number) => {
    const parsed = parseMetricInput(editFollowers, 0);
    const newVal = Math.max(0, parsed.numeric + amount);
    setEditFollowers(String(newVal));
  };

  // Helper for quick likes preset addition
  const addLikesPreset = (amount: number) => {
    const parsed = parseMetricInput(editLikes, 0);
    const newVal = Math.max(0, parsed.numeric + amount);
    setEditLikes(String(newVal));
  };

  // Helper for quick following preset addition
  const addFollowingPreset = (amount: number) => {
    const parsed = parseMetricInput(editFollowing, 0);
    const newVal = Math.max(0, parsed.numeric + amount);
    setEditFollowing(String(newVal));
  };

  // Follow / Unfollow (বা আনফ্রেন্ড) Toggle
  const isFollowingSelectedUser = useMemo(() => {
    if (!selectedUser) return false;
    return followingIds.includes(selectedUser.uid) || !!(currentUser?.following?.includes(selectedUser.uid));
  }, [followingIds, currentUser, selectedUser]);

  const handleFollowToggle = async () => {
    if (!selectedUser) return;
    try {
      const nowFollowing = await toggleFollow(selectedUser.uid);
      if (nowFollowing) {
        addFollowerPreset(1);
        showToast(`✓ @${selectedUser.username}-কে সফলভাবে ফলো করা হয়েছে!`, 'success');
      } else {
        addFollowerPreset(-1);
        showToast(`✓ @${selectedUser.username}-কে আনফলো / আনফ্রেন্ড করা হয়েছে।`, 'info');
      }
    } catch (e: any) {
      showToast(e.message || 'ফলো পরিবর্তনে ত্রুটি হয়েছে', 'error');
    }
  };

  // MASTER REAL-TIME SAVE FUNCTION
  const handleSaveAll = async () => {
    if (!selectedUser) return;
    setIsSaving(true);

    try {
      const followersParsed = parseMetricInput(editFollowers, 0);
      const followingParsed = parseMetricInput(editFollowing, 0);
      const likesParsed = parseMetricInput(editLikes, 0);
      const postsParsed = parseMetricInput(editPostsCount, 0);

      const metricsPayload = {
        followersCount: followersParsed.numeric,
        followingCount: followingParsed.numeric,
        totalLikesCount: likesParsed.numeric,
        postsCount: postsParsed.numeric,
        customFollowersDisplay: editFollowers !== String(followersParsed.numeric) ? editFollowers : undefined,
        customFollowingDisplay: editFollowing !== String(followingParsed.numeric) ? editFollowing : undefined,
        customLikesDisplay: editLikes !== String(likesParsed.numeric) ? editLikes : undefined,
        customPostsDisplay: editPostsCount !== String(postsParsed.numeric) ? editPostsCount : undefined,
      };

      // 1. Batch adjust metrics
      await batchAdjustMetrics(selectedUser.uid, metricsPayload, 'Admin All User Management Console Save');

      // 2. Verified status
      if (selectedUser.isVerified !== isVerified) {
        await toggleUserVerification(selectedUser.uid, isVerified, 'Admin All User Management Toggle');
      }

      // 3. Gold Crown status & Ring
      if (selectedUser.hasGoldCrown !== hasGoldCrown || selectedUser.hologramRingStyle !== selectedRing) {
        await toggleUserGoldCrown(selectedUser.uid, hasGoldCrown, 'Admin All User Management Toggle', selectedRing);
      }

      // 4. Follow lock
      const currentLocked = isUserFollowLocked(selectedUser.uid);
      if (currentLocked !== isFollowLocked) {
        await toggleFollowLockUser(selectedUser.uid, isFollowLocked);
      }

      // 5. Account status (if not admin)
      if (!isSelectedAdmin && selectedUser.accountStatus !== accountStatus) {
        await updateUserStatus(selectedUser.uid, accountStatus, 'Admin All User Management Status Update');
      }

      // 6. Direct sync across AuthContext and storage
      await updateAnyUserProfile(selectedUser.uid, {
        ...metricsPayload,
        isVerified,
        hasGoldCrown,
        hologramRingStyle: selectedRing,
        accountStatus: isSelectedAdmin ? 'active' : accountStatus,
      });

      await saveAllAdminChanges();

      // Update local state copy
      setSelectedUser(prev => prev ? ({
        ...prev,
        ...metricsPayload,
        isVerified,
        hasGoldCrown,
        hologramRingStyle: selectedRing,
        accountStatus: isSelectedAdmin ? 'active' : accountStatus,
      }) : null);

      showToast(`✓ @${selectedUser.username} এর সমস্ত সেটিংস রিয়েল-টাইমে পার্মানেন্টলি সেভ হয়েছে!`, 'success');
    } catch (err: any) {
      console.error(err);
      showToast(`সেভ করতে সমস্যা হয়েছে: ${err.message || 'Error'}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // BAN / UNBAN TOGGLE
  const handleToggleBan = async () => {
    if (!selectedUser) return;
    if (isSelectedAdmin) {
      showToast('মাস্টার এডমিন একাউন্ট ব্যান করা সম্পূর্ণ নিষিদ্ধ!', 'error');
      return;
    }

    try {
      if (accountStatus === 'banned') {
        await unbanUser(selectedUser.uid, 'Administrative unban from All User Management');
        setAccountStatus('active');
        showToast(`✓ @${selectedUser.username} এর ব্যান প্রত্যাহার করে সক্রিয় করা হয়েছে।`, 'success');
      } else {
        await banUser(selectedUser.uid, 'Administrative ban from All User Management');
        setAccountStatus('banned');
        showToast(`🚫 @${selectedUser.username} একাউন্টটি ব্যান করা হয়েছে।`, 'info');
      }
    } catch (e: any) {
      showToast(e.message || 'ব্যান অ্যাকশনে সমস্যা হয়েছে', 'error');
    }
  };

  // PERMANENT REMOVE ACCOUNT
  const handleConfirmDelete = async () => {
    if (!selectedUser) return;
    if (isSelectedAdmin) {
      showToast('মাস্টার এডমিন একাউন্ট রিমুভ করা সম্পূর্ণ নিষিদ্ধ!', 'error');
      setShowDeleteConfirm(false);
      return;
    }

    setIsDeleting(true);
    try {
      const targetUsername = selectedUser.username;
      await deleteUserPermanently(selectedUser.uid, 'User removed from All User Management console');
      
      // Close detail view
      setSelectedUser(null);
      setShowDeleteConfirm(false);
      showToast(`✓ @${targetUsername} একাউন্টটি সফলভাবে এবং স্থায়ীভাবে রিমুভ করা হয়েছে।`, 'success');
    } catch (e: any) {
      console.error(e);
      showToast(`ডিলিট করতে ব্যর্থ: ${e.message || 'Error'}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  // BOOST POST LIKES
  const handleSavePostLikes = async () => {
    if (!selectedPostForBoost) return;
    try {
      const parsed = parseMetricInput(postLikeInput, selectedPostForBoost.likesCount || 0);
      await updatePostMetrics(selectedPostForBoost.id, { likesCount: parsed.numeric });
      showToast(`✓ পোস্টের লাইক সংখ্যা ${parsed.numeric} এ আপডেট করা হয়েছে!`, 'success');
      setSelectedPostForBoost(null);
    } catch (e: any) {
      showToast(`পোস্ট লাইক আপডেটে সমস্যা: ${e.message || 'Error'}`, 'error');
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 overflow-hidden relative font-sans">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl shadow-xl border flex items-center space-x-2 text-xs font-bold max-w-[90%] ${
              toastMessage.type === 'error'
                ? 'bg-red-500 text-white border-red-600'
                : toastMessage.type === 'info'
                ? 'bg-amber-500 text-black border-amber-600'
                : 'bg-emerald-600 text-white border-emerald-700'
            }`}
          >
            {toastMessage.type === 'error' ? (
              <AlertTriangle size={16} />
            ) : toastMessage.type === 'info' ? (
              <ShieldAlert size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          VIEW A: FULL-SCREEN USER PROFILE & CONTROL DASHBOARD
          ========================================================================= */}
      {selectedUser ? (
        <div className="w-full h-full flex flex-col overflow-hidden bg-neutral-900 text-white z-40">
          
          {/* Top Control Bar with Back & Sticky Save Button */}
          <div className="w-full bg-neutral-900/95 backdrop-blur-md border-b border-neutral-800 px-3.5 py-3 flex items-center justify-between shrink-0 sticky top-0 z-30">
            <button
              onClick={() => setSelectedUser(null)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold active:scale-95 transition-all"
            >
              <ArrowLeft size={16} />
              <span>পিছনে যান</span>
            </button>

            <div className="flex items-center space-x-2 min-w-0 px-2">
              <span className="font-extrabold text-sm truncate text-amber-400">
                @{selectedUser.username}
              </span>
              {isSelectedAdmin && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black shrink-0">
                  👑 ADMIN
                </span>
              )}
            </div>

            {/* SAVE BUTTON */}
            <button
              onClick={handleSaveAll}
              disabled={isSaving}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black text-xs font-black shadow-lg shadow-amber-500/20 active:scale-95 transition-all disabled:opacity-50 shrink-0"
            >
              <Save size={15} />
              <span>{isSaving ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
            </button>
          </div>

          {/* Scrollable User Profile Editor Body */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-3.5 space-y-4 pb-28">
            
            {/* 1. User Hero Profile Header Card */}
            <div className={`p-4 rounded-3xl border relative overflow-hidden ${
              isSelectedAdmin 
                ? 'bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-transparent border-amber-500/40 shadow-amber-500/10' 
                : 'bg-neutral-800/80 border-neutral-700/60'
            }`}>
              <div className="flex items-center space-x-3.5">
                <div className="relative shrink-0">
                  <Avatar
                    src={selectedUser.photoURL}
                    alt={selectedUser.displayName || selectedUser.username}
                    size="xl"
                    hasGoldCrown={hasGoldCrown}
                    hologramRingStyle={hasGoldCrown ? selectedRing : undefined}
                  />
                  {hasGoldCrown && (
                    <span className="absolute -top-1 -right-1 text-base">👑</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center space-x-1.5 flex-wrap">
                    <span className="font-extrabold text-base text-white truncate">
                      {selectedUser.displayName || selectedUser.username}
                    </span>
                    {isVerified && <VerifiedBadge size={16} />}
                    {hasGoldCrown && <GoldCrownBadge size={16} />}
                  </div>

                  <span className="text-xs text-neutral-400 block font-medium">
                    @{selectedUser.username}
                  </span>

                  {/* Gmail ID Chip */}
                  <div className="mt-1.5 flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-black/40 border border-neutral-700 text-neutral-300 text-[11px] font-mono w-fit max-w-full truncate">
                    <Mail size={12} className="text-sky-400 shrink-0" />
                    <span className="truncate">{selectedUser.email || 'ইমেইল নেই (No Gmail)'}</span>
                  </div>

                  {/* Status Pills and Follow Toggle */}
                  <div className="flex items-center flex-wrap gap-2 mt-2">
                    {isSelectedAdmin ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-400 text-[10px] font-black">
                        🛡️ সুরক্ষিত মাস্টার এডমিন
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={handleFollowToggle}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all active:scale-95 flex items-center space-x-1.5 shadow-xs ${
                            isFollowingSelectedUser
                              ? 'bg-neutral-700/90 hover:bg-red-500/20 hover:text-red-300 text-neutral-200 border border-neutral-600'
                              : 'bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white shadow-sky-500/20'
                          }`}
                        >
                          {isFollowingSelectedUser ? (
                            <>
                              <UserMinus size={12} className="text-red-400" />
                              <span>✓ ফলোয়িং (আনফ্রেন্ড করতে ক্লিক)</span>
                            </>
                          ) : (
                            <>
                              <UserPlus size={12} />
                              <span>+ ফলো করুন</span>
                            </>
                          )}
                        </button>

                        {accountStatus === 'banned' ? (
                          <span className="px-2 py-0.5 rounded-md bg-red-500/20 border border-red-500/40 text-red-400 text-[10px] font-black flex items-center space-x-1">
                            <Ban size={11} />
                            <span>ব্যানকৃত (Banned)</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-[10px] font-black">
                            সক্রিয় একাউন্ট (Active)
                          </span>
                        )}
                      </>
                    )}

                    <span className="text-[10px] text-neutral-500">
                      UID: {selectedUser.uid?.substring(0, 10)}...
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Direct Keyboard Input Engagement Controls (Followers, Following, Likes) */}
            <div className="p-4 rounded-3xl bg-neutral-800/80 border border-neutral-700/60 space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-700/60 pb-2.5">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-xl bg-amber-500/20 text-amber-400">
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <span className="text-xs font-black text-white uppercase tracking-wider block">
                      কাস্টম মেট্রিক্স ও এনগেজমেন্ট কন্ট্রোল
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      কিবোর্ড থেকে ইচ্ছামতো সংখ্যা লিখে বা বোতাম চেপে এড করুন
                    </span>
                  </div>
                </div>
              </div>

              {/* A. Followers Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-200 flex items-center space-x-1.5">
                    <Users size={14} className="text-sky-400" />
                    <span>ফলোয়ার সংখ্যা (Followers Count):</span>
                  </label>
                  <span className="text-[11px] font-mono text-neutral-400">
                    বর্তমান: {formatNumber(parseMetricInput(editFollowers).numeric)}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={editFollowers}
                    onChange={e => setEditFollowers(e.target.value)}
                    placeholder="কিবোর্ড থেকে সংখ্যা লিখুন (e.g. 50000)"
                    className="flex-1 bg-black/60 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-amber-500 outline-hidden transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setEditFollowers('0')}
                    className="p-2 rounded-xl bg-neutral-700 text-neutral-300 text-xs hover:bg-neutral-600 active:scale-95"
                    title="Reset to 0"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>

                {/* Followers Quick Preset Chips */}
                <div className="flex items-center space-x-1.5 flex-wrap gap-y-1 pt-1">
                  <span className="text-[10px] text-neutral-500 font-bold mr-1">Quick Add:</span>
                  {[
                    { label: '+500', val: 500 },
                    { label: '+1K', val: 1000 },
                    { label: '+5K', val: 5000 },
                    { label: '+10K', val: 10000 },
                    { label: '+50K', val: 50000 },
                    { label: '+100K', val: 100000 },
                    { label: '+1M', val: 1000000 },
                  ].map(btn => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => addFollowerPreset(btn.val)}
                      className="px-2 py-0.5 rounded-lg bg-neutral-700/80 hover:bg-neutral-600 text-[10px] font-mono text-amber-300 border border-neutral-600 active:scale-95 transition-all"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* B. Total Likes Input */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-700/40">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-200 flex items-center space-x-1.5">
                    <Heart size={14} className="text-rose-500" />
                    <span>মোট লাইক সংখ্যা (Total Likes Count):</span>
                  </label>
                  <span className="text-[11px] font-mono text-neutral-400">
                    বর্তমান: {formatNumber(parseMetricInput(editLikes).numeric)}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={editLikes}
                    onChange={e => setEditLikes(e.target.value)}
                    placeholder="কিবোর্ড থেকে লাইক লিখুন (e.g. 100000)"
                    className="flex-1 bg-black/60 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-rose-500 outline-hidden transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setEditLikes('0')}
                    className="p-2 rounded-xl bg-neutral-700 text-neutral-300 text-xs hover:bg-neutral-600 active:scale-95"
                    title="Reset to 0"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>

                {/* Likes Quick Preset Chips */}
                <div className="flex items-center space-x-1.5 flex-wrap gap-y-1 pt-1">
                  <span className="text-[10px] text-neutral-500 font-bold mr-1">Quick Add:</span>
                  {[
                    { label: '+500', val: 500 },
                    { label: '+1K', val: 1000 },
                    { label: '+5K', val: 5000 },
                    { label: '+10K', val: 10000 },
                    { label: '+50K', val: 50000 },
                    { label: '+100K', val: 100000 },
                  ].map(btn => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => addLikesPreset(btn.val)}
                      className="px-2 py-0.5 rounded-lg bg-neutral-700/80 hover:bg-neutral-600 text-[10px] font-mono text-rose-300 border border-neutral-600 active:scale-95 transition-all"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* C. Following Input */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-700/40">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-neutral-200 flex items-center space-x-1.5">
                    <UserCheck size={14} className="text-emerald-400" />
                    <span>ফলোয়িং সংখ্যা (Following Count):</span>
                  </label>
                  <span className="text-[11px] font-mono text-neutral-400">
                    বর্তমান: {formatNumber(parseMetricInput(editFollowing).numeric)}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={editFollowing}
                    onChange={e => setEditFollowing(e.target.value)}
                    placeholder="কিবোর্ড থেকে ফলোয়িং লিখুন"
                    className="flex-1 bg-black/60 border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-emerald-500 outline-hidden transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setEditFollowing('0')}
                    className="p-2 rounded-xl bg-neutral-700 text-neutral-300 text-xs hover:bg-neutral-600 active:scale-95"
                    title="Reset to 0"
                  >
                    <RotateCcw size={14} />
                  </button>
                </div>

                <div className="flex items-center space-x-1.5 flex-wrap gap-y-1 pt-1">
                  <span className="text-[10px] text-neutral-500 font-bold mr-1">Quick Add:</span>
                  {[
                    { label: '+10', val: 10 },
                    { label: '+50', val: 50 },
                    { label: '+100', val: 100 },
                    { label: '+500', val: 500 },
                  ].map(btn => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => addFollowingPreset(btn.val)}
                      className="px-2 py-0.5 rounded-lg bg-neutral-700/80 hover:bg-neutral-600 text-[10px] font-mono text-emerald-300 border border-neutral-600 active:scale-95 transition-all"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Badges, Verification & VIP Gold Crown Privileges */}
            <div className="p-4 rounded-3xl bg-neutral-800/80 border border-neutral-700/60 space-y-3.5">
              <div className="flex items-center space-x-2 border-b border-neutral-700/60 pb-2">
                <div className="p-1.5 rounded-xl bg-sky-500/20 text-sky-400">
                  <CheckCircle2 size={16} />
                </div>
                <div>
                  <span className="text-xs font-black text-white uppercase tracking-wider block">
                    ভেরিফিকেশন ও প্রিমিয়াম স্ট্যাটাস
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    ব্লু টিক, গোল্ডেন ক্রাউন ও ৫টি স্পেশাল রিং কন্ট্রোল
                  </span>
                </div>
              </div>

              {/* Blue Verification Toggle */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-neutral-700">
                <div className="flex items-center space-x-2.5">
                  <VerifiedBadge size={22} />
                  <div>
                    <span className="text-xs font-bold text-white block">অফিসিয়াল ব্লু ভেরিফাইড টিক</span>
                    <span className="text-[10px] text-neutral-400">Instagram-স্টাইল আসল ভেরিফাইড ব্যাজ</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsVerified(!isVerified)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                    isVerified 
                      ? 'bg-sky-500 text-white shadow-md shadow-sky-500/30' 
                      : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                  }`}
                >
                  {isVerified ? '✓ ভেরিফাইড (ON)' : 'আন-ভেরিফাইড (OFF)'}
                </button>
              </div>

              {/* 24K Gold Crown VIP Toggle */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <div className="p-1.5 rounded-xl bg-amber-500/20 text-amber-400">
                      <Crown size={20} />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-amber-400 block">24K Gold Crown VIP মেম্বারশিপ</span>
                      <span className="text-[10px] text-neutral-400">গোল্ডেন ক্রাউন ও হোলোগ্রাফিক অ্যানিমেটেড রিং</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setHasGoldCrown(!hasGoldCrown)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                      hasGoldCrown 
                        ? 'bg-amber-500 text-black font-black shadow-md shadow-amber-500/30' 
                        : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                    }`}
                  >
                    {hasGoldCrown ? '👑 প্রিমিয়াম (ON)' : 'সাধারণ (OFF)'}
                  </button>
                </div>

                {/* Hologram Ring Style Selector (If Gold Crown Active) */}
                {hasGoldCrown && (
                  <div className="pt-2 border-t border-neutral-700/60 space-y-2">
                    <span className="text-[11px] font-bold text-neutral-300 block">
                      হোলোগ্রাফিক রিং স্টাইল নির্বাচন করুন:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {HOLOGRAM_RING_STYLES.map(style => {
                        const isSelected = selectedRing === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setSelectedRing(style.id)}
                            className={`p-2 rounded-xl text-left flex items-center justify-between border text-xs transition-all active:scale-98 ${
                              isSelected
                                ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                                : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                            }`}
                          >
                            <div className="flex items-center space-x-2">
                              <span>{style.badgeEmoji}</span>
                              <div className="min-w-0">
                                <span className="block truncate font-bold text-[11px]">{style.nameBn}</span>
                                <span className="block text-[9px] text-neutral-500 truncate">{style.nameEn}</span>
                              </div>
                            </div>
                            {isSelected && <Check size={14} className="text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Mandatory Auto-Follow Lock Toggle */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-neutral-700">
                <div className="flex items-center space-x-2.5">
                  <div className="p-1.5 rounded-xl bg-purple-500/20 text-purple-400">
                    <Lock size={18} />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">বাধ্যতামূলক অটো ফলো লক</span>
                    <span className="text-[10px] text-neutral-400">নতুন ইউজার রেজিস্ট্রেশন করলেই এই আইডি ফলো হবে</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFollowLocked(!isFollowLocked)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                    isFollowLocked 
                      ? 'bg-purple-500 text-white shadow-md shadow-purple-500/30' 
                      : 'bg-neutral-700 text-neutral-300 hover:bg-neutral-600'
                  }`}
                >
                  {isFollowLocked ? '🔒 লক সক্রিয়' : 'লক নিষ্ক্রিয়'}
                </button>
              </div>
            </div>

            {/* 4. User Posts & Post Likes Management */}
            <div className="p-4 rounded-3xl bg-neutral-800/80 border border-neutral-700/60 space-y-3">
              <div className="flex items-center justify-between border-b border-neutral-700/60 pb-2">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-xl bg-rose-500/20 text-rose-400">
                    <Heart size={16} />
                  </div>
                  <div>
                    <span className="text-xs font-black text-white uppercase tracking-wider block">
                      পোস্টে লাইক বৃদ্ধি (Post Likes Booster)
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      যেকোনো পোস্টে ক্লিক করে কিবোর্ড থেকে ইচ্ছামতো লাইক বাড়ান
                    </span>
                  </div>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-neutral-700 text-neutral-300">
                  {userPosts.length} Posts
                </span>
              </div>

              {userPosts.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-black/30 border border-neutral-800">
                  <FileText size={28} className="mx-auto text-neutral-600 mb-2" />
                  <span className="text-xs text-neutral-400 block font-bold">
                    এই ইউজারের এখনো কোনো পোস্ট নেই
                  </span>
                  <span className="text-[10px] text-neutral-500 block mt-0.5">
                    ইউজার পোস্ট আপলোড করলে এখানে লাইক বাড়ানোর অপশন প্রদর্শিত হবে
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {userPosts.map(post => (
                    <div
                      key={post.id}
                      onClick={() => {
                        setSelectedPostForBoost(post);
                        setPostLikeInput(String(post.likesCount || 0));
                      }}
                      className="p-2.5 rounded-2xl bg-black/40 border border-neutral-700 hover:border-amber-500/60 cursor-pointer active:scale-98 transition-all flex items-center space-x-3"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-neutral-900 shrink-0 relative border border-neutral-800">
                        {post.imageUrl ? (
                          <img
                            src={post.imageUrl}
                            alt="Post"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-neutral-600">
                            <FileText size={18} />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-neutral-200 block truncate">
                          {post.caption || 'No Caption'}
                        </span>
                        <div className="flex items-center space-x-1.5 text-[11px] text-rose-400 font-bold mt-1">
                          <Heart size={12} className="fill-rose-500 text-rose-500" />
                          <span>{formatNumber(post.likesCount || 0)} Likes</span>
                        </div>
                        <span className="text-[9px] text-neutral-500 block">
                          ক্লিক করে লাইক সেট করুন →
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 5. DANGER ZONE / ACCOUNT MODERATION & DELETION */}
            <div className="p-4 rounded-3xl bg-neutral-800/80 border border-neutral-700/60 space-y-3">
              <div className="flex items-center space-x-2 border-b border-neutral-700/60 pb-2">
                <div className="p-1.5 rounded-xl bg-red-500/20 text-red-400">
                  <ShieldAlert size={16} />
                </div>
                <div>
                  <span className="text-xs font-black text-white uppercase tracking-wider block">
                    একাউন্ট স্ট্যাটাস ও অপসারণ নিয়ন্ত্রণ
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    ব্যান, আনব্যান অথবা একাউন্ট সম্পূর্ণ রিমুভ করুন
                  </span>
                </div>
              </div>

              {/* STRICT PROTECTION FOR ADMIN ACCOUNT */}
              {isSelectedAdmin ? (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start space-x-3">
                  <ShieldCheck size={24} className="text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-xs font-black text-amber-300 block">
                      🛡️ মাস্টার এডমিন একাউন্ট সম্পূর্ণ সুরক্ষিত
                    </span>
                    <span className="text-[11px] text-neutral-300 block mt-1 leading-relaxed">
                      এডমিন একাউন্ট সিস্টেমের মূল কর্ণধার। নিয়ম অনুযায়ী এডমিন একাউন্ট ব্যান করা বা রিমুভ করার অপশন স্থায়ীভাবে ব্লক করা হয়েছে। তবে আপনি ফলোয়ার ও পোস্টের লাইক সম্পূর্ণ অবাধে পরিবর্তন করতে পারবেন।
                    </span>
                  </div>
                </div>
              ) : (
                /* REGULAR USER DANGER CONTROLS */
                <div className="space-y-2.5">
                  {/* Ban / Unban Button */}
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-black/40 border border-neutral-700">
                    <div>
                      <span className="text-xs font-bold text-white block">
                        {accountStatus === 'banned' ? 'একাউন্ট ব্যান প্রত্যাহার' : 'একাউন্ট সাময়িক/স্থায়ী ব্যান'}
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        {accountStatus === 'banned' ? 'ইউজার প্ল্যাটফর্মে লগইন ও পোস্ট করতে পারবে' : 'ইউজারের অ্যাক্সেস ও লগইন সাময়িকভাবে স্থগিত হবে'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleToggleBan}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold active:scale-95 transition-all flex items-center space-x-1.5 ${
                        accountStatus === 'banned'
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-red-950/80 hover:bg-red-900 text-red-300 border border-red-700'
                      }`}
                    >
                      {accountStatus === 'banned' ? (
                        <>
                          <Check size={14} />
                          <span>আনব্যান করুন</span>
                        </>
                      ) : (
                        <>
                          <Ban size={14} />
                          <span>ব্যান করুন</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Permanently Remove Account Button */}
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-red-950/20 border border-red-500/30">
                    <div>
                      <span className="text-xs font-bold text-red-400 block">
                        একাউন্ট সম্পূর্ণ রিমুভ করুন (Delete Account)
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        এই ইউজারের সমস্ত ডেটা, ছবি ও পোস্ট চিরতরে মুছে যাবে
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(true)}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold active:scale-95 transition-all flex items-center space-x-1.5 shadow-md shadow-red-600/30 shrink-0"
                    >
                      <Trash2 size={14} />
                      <span>সম্পূর্ণ রিমুভ</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Save Bar Reminder */}
            <div className="pt-3 pb-6 flex justify-end">
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={isSaving}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-black font-black text-sm flex items-center justify-center space-x-2 shadow-xl shadow-amber-500/20 active:scale-98 transition-all disabled:opacity-50"
              >
                <Save size={18} />
                <span>{isSaving ? 'রিয়েল-টাইমে সেভ হচ্ছে...' : 'সব পরিবর্তন রিয়েল-টাইমে সেভ করুন (Save Changes)'}</span>
              </button>
            </div>

          </div>

          {/* Modal for Post Like Boosting */}
          <AnimatePresence>
            {selectedPostForBoost && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="w-full max-w-sm rounded-3xl bg-neutral-900 border border-neutral-700 p-4 space-y-3 shadow-2xl text-white"
                >
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                    <span className="font-extrabold text-sm text-rose-400 flex items-center space-x-1.5">
                      <Heart size={16} className="fill-rose-500 text-rose-500" />
                      <span>পোস্টের লাইক সংখ্যা বাড়ান</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPostForBoost(null)}
                      className="p-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex items-center space-x-3">
                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-black shrink-0 border border-neutral-700">
                      {selectedPostForBoost.imageUrl ? (
                        <img
                          src={selectedPostForBoost.imageUrl}
                          alt="Post Preview"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-600">
                          <FileText size={20} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-xs text-neutral-300 block truncate">
                        {selectedPostForBoost.caption || 'No Caption'}
                      </span>
                      <span className="text-[11px] text-neutral-400 block mt-1">
                        বর্তমান লাইক: <span className="font-bold text-white">{selectedPostForBoost.likesCount || 0}</span>
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-neutral-300 block">
                      কিবোর্ড থেকে নতুন লাইক সংখ্যা লিখুন:
                    </label>
                    <input
                      type="text"
                      value={postLikeInput}
                      onChange={e => setPostLikeInput(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-rose-500 outline-hidden"
                      autoFocus
                    />
                  </div>

                  {/* Quick buttons */}
                  <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                    {[
                      { label: '+50', val: 50 },
                      { label: '+100', val: 100 },
                      { label: '+500', val: 500 },
                      { label: '+1K', val: 1000 },
                      { label: '+5K', val: 5000 },
                      { label: '+10K', val: 10000 },
                    ].map(btn => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => {
                          const curr = parseMetricInput(postLikeInput, 0).numeric;
                          setPostLikeInput(String(curr + btn.val));
                        }}
                        className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-rose-300 text-[11px] font-mono border border-neutral-700"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPostForBoost(null)}
                      className="flex-1 py-2 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-bold hover:bg-neutral-700"
                    >
                      বাতিল
                    </button>
                    <button
                      type="button"
                      onClick={handleSavePostLikes}
                      className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/30"
                    >
                      লাইক আপডেট করুন
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

          {/* Confirmation Modal for Permanent Account Deletion */}
          <AnimatePresence>
            {showDeleteConfirm && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-xs p-4">
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="w-full max-w-sm rounded-3xl bg-neutral-900 border border-red-500/40 p-4 space-y-3 shadow-2xl text-white"
                >
                  <div className="flex items-center space-x-2.5 text-red-400 border-b border-neutral-800 pb-2">
                    <AlertTriangle size={20} />
                    <span className="font-extrabold text-sm">একাউন্ট স্থায়ীভাবে ডিলিট করবেন?</span>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">
                    আপনি কি নিশ্চিতভাবে <span className="font-bold text-white">@{selectedUser.username}</span> ({selectedUser.email || 'No email'}) একাউন্টটি সিস্টেম থেকে চিরতরে মুছে ফেলতে চান? এই ইউজারের সকল পোস্ট, লাইক ও ডেটা মুছে যাবে এবং এটি আর পুনরুদ্ধার করা যাবে না।
                  </p>

                  <div className="flex items-center space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      disabled={isDeleting}
                      className="flex-1 py-2 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-bold hover:bg-neutral-700"
                    >
                      বাতিল করুন
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmDelete}
                      disabled={isDeleting}
                      className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-md shadow-red-600/40 flex items-center justify-center space-x-1"
                    >
                      <Trash2 size={14} />
                      <span>{isDeleting ? 'মুছে ফেলা হচ্ছে...' : 'হ্যাঁ, সম্পূর্ণ ডিলিট করুন'}</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>

        </div>
      ) : (

        /* =========================================================================
            VIEW B: ALL USER MANAGEMENT LIST VIEW
            ========================================================================= */
        <div className="w-full h-full flex flex-col overflow-hidden">
          
          {/* Header Bar */}
          <div className="p-3.5 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 shrink-0 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-500 text-black shadow-xs">
                  <Users size={18} />
                </div>
                <div>
                  <div className="flex items-center space-x-1.5">
                    <span className="font-black text-sm text-neutral-900 dark:text-white">
                      অল ইউজার ম্যানেজমেন্ট
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      {sortedAndFilteredUsers.length} Users
                    </span>
                  </div>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block">
                    আইডিতে ক্লিক করে প্রোফাইল ওপেন করুন এবং ফলোয়ার, লাইক ও কন্ট্রোল করুন
                  </span>
                </div>
              </div>

              {onBackToDashboard && (
                <button
                  type="button"
                  onClick={onBackToDashboard}
                  className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 text-xs font-bold active:scale-95"
                  title="Dashboard"
                >
                  <ArrowLeft size={16} />
                </button>
              )}
            </div>

            {/* Search Input for Name, Username, Gmail/Email */}
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="নাম, ইউজারনেম (@username) অথবা Gmail দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-8 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs placeholder:text-neutral-400 focus:border-amber-500 outline-hidden transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-200 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center space-x-1 overflow-x-auto no-scrollbar pt-0.5">
              {[
                { id: 'all', label: 'সকল ইউজার (All)' },
                { id: 'admin', label: '👑 এডমিন (Admin)' },
                { id: 'gold_crown', label: 'VIP গোল্ড ক্রাউন' },
                { id: 'verified', label: '✓ ব্লু ভেরিফাইড' },
                { id: 'banned', label: '🚫 ব্যানকৃত' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setFilterTab(tab.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all shrink-0 ${
                    filterTab === tab.id
                      ? 'bg-amber-500 text-black shadow-xs'
                      : 'bg-neutral-100 dark:bg-neutral-800/80 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* User List Body: Users displayed one below another */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2 pb-24">
            {sortedAndFilteredUsers.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                <Users size={32} className="mx-auto text-neutral-400 mb-2" />
                <span className="text-xs font-bold text-neutral-500 block">
                  কোনো ইউজার খুঁজে পাওয়া যায়নি
                </span>
                <span className="text-[10px] text-neutral-400 block mt-1">
                  অন্য কোনো নাম বা ইমেইল দিয়ে সার্চ করুন
                </span>
              </div>
            ) : (
              sortedAndFilteredUsers.map((user, idx) => {
                const r = (user.role || '').toLowerCase().trim();
                const isAdmin = (
                  r === 'admin' ||
                  r === 'superadmin' ||
                  r === 'super-admin' ||
                  r === 'super_admin' ||
                  (currentUser && user.uid === currentUser.uid && ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(currentUser.role?.toLowerCase()?.trim() || ''))
                );

                const isBanned = user.accountStatus === 'banned';

                return (
                  <motion.div
                    key={user.uid || idx}
                    onClick={() => handleSelectUser(user)}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer relative overflow-hidden flex items-center justify-between ${
                      isAdmin 
                        ? 'bg-gradient-to-r from-amber-500/10 via-yellow-500/5 to-white dark:to-neutral-900 border-amber-500/40 shadow-xs ring-1 ring-amber-500/20' 
                        : isBanned
                        ? 'bg-red-500/5 border-red-500/30'
                        : 'bg-white dark:bg-neutral-900 border-neutral-200/90 dark:border-neutral-800 hover:border-amber-400 dark:hover:border-amber-500/50 shadow-xs'
                    }`}
                  >
                    {/* Left: Avatar & User Metadata */}
                    <div className="flex items-center space-x-3 min-w-0 flex-1">
                      <div className="relative shrink-0">
                        <Avatar
                          src={user.photoURL}
                          alt={user.displayName || user.username}
                          size="md"
                          hasGoldCrown={user.hasGoldCrown}
                          hologramRingStyle={user.hasGoldCrown ? user.hologramRingStyle : undefined}
                        />
                        {isAdmin && (
                          <span className="absolute -top-1 -right-1 text-xs">👑</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {/* Name + Badges */}
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <span className="font-extrabold text-xs text-neutral-900 dark:text-white truncate">
                            {user.displayName || user.username}
                          </span>
                          {user.isVerified && <VerifiedBadge size={13} />}
                          {user.hasGoldCrown && <GoldCrownBadge size={13} />}
                          {isAdmin && (
                            <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-black text-[9px] font-black shrink-0">
                              ADMIN
                            </span>
                          )}
                        </div>

                        {/* Username */}
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block font-medium truncate">
                          @{user.username}
                        </span>

                        {/* Gmail ID Row */}
                        <div className="flex items-center space-x-1 text-[10px] text-sky-600 dark:text-sky-400 font-mono mt-0.5 truncate">
                          <Mail size={11} className="shrink-0 text-sky-500" />
                          <span className="truncate">{user.email || 'ইমেইল নেই (No Email)'}</span>
                        </div>

                        {/* Stats Row */}
                        <div className="flex items-center space-x-2 text-[10px] text-neutral-500 dark:text-neutral-400 font-mono mt-1">
                          <span className="flex items-center space-x-0.5">
                            <Users size={11} className="text-neutral-400" />
                            <span>{formatNumber(user.followersCount || 0)} ফলোয়ার</span>
                          </span>
                          <span>•</span>
                          <span className="flex items-center space-x-0.5">
                            <Heart size={11} className="text-rose-500" />
                            <span>{formatNumber(user.totalLikesCount || 0)} লাইক</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Status Pill & Arrow */}
                    <div className="flex items-center space-x-2 shrink-0 ml-2">
                      {isBanned ? (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-500 text-[10px] font-bold">
                          ব্যানকৃত
                        </span>
                      ) : isAdmin ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-500 text-[10px] font-bold">
                          মাস্টার এডমিন
                        </span>
                      ) : user.hasGoldCrown ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          VIP
                        </span>
                      ) : null}

                      <div className="p-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 group-hover:text-amber-500">
                        <ChevronRight size={15} />
                      </div>
                    </div>
                  </motion.div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
