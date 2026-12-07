import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Search, Check, UserPlus, UserMinus, Users, Lock } from 'lucide-react';
import { UserProfile } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { formatUserMetric } from '../../utils/metricUtils';

interface FollowersListModalProps {
  user: UserProfile;
  initialTab?: 'followers' | 'following';
  isOpen: boolean;
  onClose: () => void;
  onSelectUser: (user: UserProfile) => void;
}

export const FollowersListModal: React.FC<FollowersListModalProps> = ({
  user,
  initialTab = 'followers',
  isOpen,
  onClose,
  onSelectUser,
}) => {
  const { currentUser, followingIds, toggleFollow, removeFollower, allAccounts } = useAuth();
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [search, setSearch] = useState('');
  const [targetUids, setTargetUids] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Sync initial tab
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Real-time listener for target user profile to ensure immediate sync of privacy and counts
  const [realtimeUser, setRealtimeUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!isOpen || !user?.uid) return;
    try {
      const unsub = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
        if (docSnap.exists()) {
          setRealtimeUser({ uid: docSnap.id, ...docSnap.data() } as UserProfile);
        }
      }, (err) => {
        console.warn('Realtime modal user sync note (handled):', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Realtime modal user sync note:', e);
    }
  }, [isOpen, user?.uid]);

  // Resolve liveUser from pool and real-time state
  const liveUser = realtimeUser || allAccounts.find(u => u.uid === user?.uid) || (currentUser?.uid === user?.uid ? currentUser : user);
  const isMe = currentUser?.uid === liveUser?.uid;
  const isFollowing = followingIds.includes(liveUser?.uid);
  
  // Follow is private if:
  // 1. The account owner enabled `isPrivateFollow: true` (only the owner themselves can see the list)
  // 2. OR the account is a Private Account (`isPrivate: true`) and viewer is not following them
  const isPrivateFollowLocked = !isMe && (Boolean(liveUser?.isPrivateFollow) || (Boolean(liveUser?.isPrivate) && !isFollowing));

  // Handle owner removing a follower
  const handleRemoveFollower = async (targetUid: string) => {
    setTargetUids(prev => prev.filter(id => id !== targetUid));
    try {
      await removeFollower(targetUid);
    } catch (e) {
      console.warn('Remove follower error:', e);
    }
  };

  // Real-time Firestore follows query based on active tab
  useEffect(() => {
    if (!isOpen || !user?.uid || isPrivateFollowLocked) {
      if (isPrivateFollowLocked) setIsLoading(false);
      return;
    }
    setIsLoading(true);

    try {
      const isFollowers = activeTab === 'followers';
      const q = query(
        collection(db, 'follows'),
        where(isFollowers ? 'followingId' : 'followerId', '==', user.uid)
      );

      const unsub = onSnapshot(q, (snapshot) => {
        const uids: string[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const target = isFollowers ? data.followerId : data.followingId;
          if (target && !uids.includes(target)) {
            uids.push(target);
          }
        });
        setTargetUids(uids);
        setIsLoading(false);
      }, (err) => {
        console.warn('Followers listener error:', err);
        setIsLoading(false);
      });

      return () => unsub();
    } catch (e) {
      console.warn(e);
      setIsLoading(false);
    }
  }, [isOpen, user?.uid, activeTab, isPrivateFollowLocked]);

  if (!isOpen) return null;

  // Resolve user objects from allAccounts
  const userMap = new Map<string, UserProfile>();
  allAccounts.forEach(u => userMap.set(u.uid, u));

  // Determine active UIDs list
  let activeUids = targetUids;
  if (isMe && activeTab === 'following' && followingIds.length > 0) {
    activeUids = Array.from(new Set([...targetUids, ...followingIds]));
  }

  const resolvedUsers: UserProfile[] = activeUids
    .map(uid => userMap.get(uid))
    .filter((u): u is UserProfile => !!u && u.uid !== user.uid);

  const filtered = resolvedUsers.filter(
    u =>
      (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-white dark:bg-black flex flex-col select-none max-w-[430px] mx-auto overflow-hidden">
        {/* Header */}
        <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-sm text-neutral-900 dark:text-white">
              @{liveUser.username}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-neutral-500 hover:text-neutral-900 dark:hover:text-white active:scale-90"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Headers - Always visible like Instagram */}
        <div className="flex border-b border-neutral-100 dark:border-neutral-900 text-xs font-semibold shrink-0">
          <button
            onClick={() => setActiveTab('followers')}
            className={`flex-1 py-3 text-center transition-colors relative ${
              activeTab === 'followers'
                ? 'text-neutral-900 dark:text-white font-bold'
                : 'text-neutral-400'
            }`}
          >
            {formatUserMetric(liveUser.customFollowersDisplay, liveUser.followersCount ?? targetUids.length)} Followers
            {activeTab === 'followers' && (
              <motion.div
                layoutId="followersTabIndicator"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900 dark:bg-white"
              />
            )}
          </button>
          <button
            onClick={() => setActiveTab('following')}
            className={`flex-1 py-3 text-center transition-colors relative ${
              activeTab === 'following'
                ? 'text-neutral-900 dark:text-white font-bold'
                : 'text-neutral-400'
            }`}
          >
            {formatUserMetric(liveUser.customFollowingDisplay, liveUser.followingCount ?? (isMe ? followingIds.length : targetUids.length))} Following
            {activeTab === 'following' && (
              <motion.div
                layoutId="followersTabIndicator"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900 dark:bg-white"
              />
            )}
          </button>
        </div>

        {isPrivateFollowLocked ? (
          /* Instagram-Style Private Follow Notice */
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3.5 select-none">
            <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-400">
              <Lock size={26} className="stroke-[1.75]" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h3 className="text-sm font-bold text-neutral-900 dark:text-white">
                Only @{liveUser.username} can see all {activeTab === 'followers' ? 'followers' : 'following'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                এই অ্যাকাউন্টের {activeTab === 'followers' ? 'ফলোয়ার' : 'ফলোয়িং'} তালিকা প্রাইভেট করা রয়েছে।
              </p>
            </div>
          </div>
        ) : (
          <>

            {/* Search */}
            <div className="p-3 border-b border-neutral-100 dark:border-neutral-900 shrink-0">
              <div className="h-9 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-xl flex items-center space-x-2">
                <Search size={15} className="text-neutral-400" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search"
                  className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                />
                {search && (
                  <button onClick={() => setSearch('')} className="p-0.5 text-neutral-400">
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Users List */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3">
              {isLoading ? (
                <div className="text-center py-10 text-neutral-400 text-xs">
                  Loading...
                </div>
              ) : filtered.length > 0 ? (
                filtered.map(target => {
                  const isFollowing = followingIds.includes(target.uid);
                  const isSelf = currentUser?.uid === target.uid;

                  return (
                    <div
                      key={target.uid}
                      className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                    >
                      <div
                        onClick={() => {
                          onSelectUser(target);
                          onClose();
                        }}
                        className="flex items-center space-x-3 cursor-pointer min-w-0"
                      >
                        <Avatar
                          src={target.photoURL}
                          size="md"
                          alt={target.username}
                          hasGoldCrown={target.hasGoldCrown}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center space-x-1">
                            <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                              {target.username}
                            </span>
                            {target.isVerified && <VerifiedBadge size={12} />}
                            {target.hasGoldCrown && <GoldCrownBadge size={12} />}
                          </div>
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate block">
                            {target.displayName}
                          </span>
                        </div>
                      </div>

                      {isMe && activeTab === 'followers' ? (
                        <button
                          onClick={() => handleRemoveFollower(target.uid)}
                          title="Remove follower"
                          className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ml-2 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 active:scale-95 flex items-center space-x-1"
                        >
                          <UserMinus size={12} />
                          <span>Remove</span>
                        </button>
                      ) : !isSelf ? (
                        <button
                          onClick={() => {
                            if (!currentUser?.uid) return;
                            toggleFollow(target.uid).catch(() => {});
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ml-2 active:scale-95 ${
                            isFollowing
                              ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white'
                              : 'bg-sky-500 hover:bg-sky-600 text-white'
                          }`}
                        >
                          {isFollowing ? (
                            <span className="flex items-center space-x-1">
                              <Check size={12} />
                              <span>Following</span>
                            </span>
                          ) : (
                            <span className="flex items-center space-x-1">
                              <UserPlus size={12} />
                              <span>Follow</span>
                            </span>
                          )}
                        </button>
                      ) : null}
                    </div>
                  );
                })
              ) : (
                <div className="text-center py-12 text-neutral-400 text-xs space-y-2">
                  <Users size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
                  <p>
                    {activeTab === 'followers'
                      ? 'No followers yet'
                      : 'Not following anyone yet'}
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AnimatePresence>
  );
};
