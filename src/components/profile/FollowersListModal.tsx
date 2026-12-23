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
import { useBackHandler } from '../../utils/backStack';
import { ConfirmDialog } from '../common/ConfirmDialog';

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
  const { currentUser, firebaseUser, followingIds, toggleFollow, removeFollower, isMandatoryAdminFollow, allAccounts, usersSynced } = useAuth();
  const [activeTab, setActiveTab] = useState<'followers' | 'following'>(initialTab);
  const [pendingRemoveFollower, setPendingRemoveFollower] = useState<UserProfile | null>(null);
  const [removingFollower, setRemovingFollower] = useState(false);
  const [search, setSearch] = useState('');
  const [followerUids, setFollowerUids] = useState<string[]>([]);
  const [followingUids, setFollowingUids] = useState<string[]>([]);
  const [followersSynced, setFollowersSynced] = useState(false);
  const [followingSynced, setFollowingSynced] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useBackHandler(isOpen, onClose);

  // Sync initial tab
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Real-time listener for target user profile to ensure immediate sync of privacy and counts
  const [realtimeUser, setRealtimeUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    setRealtimeUser(null);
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
  }, [isOpen, user?.uid, firebaseUser?.uid]);

  // Resolve liveUser from pool and real-time state
  const liveUser = realtimeUser || allAccounts.find(u => u.uid === user?.uid) || (currentUser?.uid === user?.uid ? currentUser : user);
  const isMe = currentUser?.uid === liveUser?.uid;
  const isFollowing = followingIds.includes(liveUser?.uid);
  
  // Follow is private if:
  // 1. The account owner enabled `isPrivateFollow: true` (only the owner themselves can see the list)
  // 2. OR the account is a Private Account (`isPrivate: true`) and viewer is not following them
  const isPrivateFollowLocked = !isMe && (Boolean(liveUser?.isPrivateFollow) || (Boolean(liveUser?.isPrivate) && !isFollowing));

  // Handle owner removing a follower with rollback if backend fails
  const handleRemoveFollower = async (targetUid: string) => {
    const prevUids = followerUids;
    setRemovingFollower(true);
    setFollowerUids(prev => prev.filter(id => id !== targetUid));
    try {
      await removeFollower(targetUid);
    } catch (e) {
      console.warn('Remove follower error, rolling back:', e);
      setFollowerUids(prevUids);
    } finally {
      setRemovingFollower(false);
      setPendingRemoveFollower(null);
    }
  };

  // Real-time Firestore follows listeners for both followers & following tabs
  useEffect(() => {
    setFollowerUids([]);
    setFollowingUids([]);
    setFollowersSynced(false);
    setFollowingSynced(false);
    if (!isOpen || !user?.uid || isPrivateFollowLocked) {
      if (isPrivateFollowLocked) setIsLoading(false);
      return;
    }
    setIsLoading(true);

    try {
      let loadedCount = 0;
      const markReady = () => {
        loadedCount++;
        if (loadedCount >= 2) setIsLoading(false);
      };

      const unsubFollowers = onSnapshot(
        query(collection(db, 'follows'), where('followingId', '==', user.uid)),
        (snapshot) => {
          const uids = new Set<string>();
          snapshot.forEach((docSnap) => {
            const target = docSnap.data()?.followerId;
            if (target && target !== user.uid) uids.add(String(target));
          });
          setFollowerUids(Array.from(uids));
          setFollowersSynced(true);
          markReady();
        },
        (err) => {
          console.warn('Followers listener error:', err);
          markReady();
        }
      );

      const unsubFollowing = onSnapshot(
        query(collection(db, 'follows'), where('followerId', '==', user.uid)),
        (snapshot) => {
          const uids = new Set<string>();
          snapshot.forEach((docSnap) => {
            const target = docSnap.data()?.followingId;
            if (target && target !== user.uid) uids.add(String(target));
          });
          setFollowingUids(Array.from(uids));
          setFollowingSynced(true);
          markReady();
        },
        (err) => {
          console.warn('Following listener error:', err);
          markReady();
        }
      );

      return () => {
        unsubFollowers();
        unsubFollowing();
      };
    } catch (e) {
      console.warn(e);
      setIsLoading(false);
    }
  }, [isOpen, user?.uid, firebaseUser?.uid, isPrivateFollowLocked]);

  if (!isOpen) return null;

  // Resolve user objects from live allAccounts (prevents deleted/orphaned follow docs from inflating counts)
  const userMap = new Map<string, UserProfile>();
  allAccounts.forEach(u => {
    if (u?.uid) userMap.set(u.uid, u);
  });

  const validFollowerUids: string[] = Array.from(
    new Set<string>(
      followerUids.filter(id => Boolean(id && id !== user.uid && (!usersSynced || userMap.size === 0 || userMap.has(id))))
    )
  );
  const validFollowingUids: string[] = Array.from(
    new Set<string>(
      followingUids.filter(id => Boolean(id && id !== user.uid && (!usersSynced || userMap.size === 0 || userMap.has(id))))
    )
  );
  const liveOwnFollowing: string[] = Array.from(
    new Set<string>(
      followingIds.filter(id => Boolean(id && id !== user.uid && (!usersSynced || userMap.size === 0 || userMap.has(id))))
    )
  );

  const resolvedFollowerUsers: UserProfile[] = validFollowerUids
    .map(uid => userMap.get(uid))
    .filter((u): u is UserProfile => !!u && u.uid !== user.uid);
  const resolvedFollowingUsers: UserProfile[] = (isMe ? liveOwnFollowing : validFollowingUids)
    .map(uid => userMap.get(uid))
    .filter((u): u is UserProfile => !!u && u.uid !== user.uid);

  // Header counts strictly match the live existing accounts shown in each tab
  const displayFollowersCount = followersSynced
    ? usersSynced
      ? resolvedFollowerUsers.length
      : validFollowerUids.length
    : Math.max(0, Number(liveUser.followersCount) || 0);
  const displayFollowingCount = isMe
    ? usersSynced
      ? resolvedFollowingUsers.length
      : liveOwnFollowing.length
    : followingSynced
      ? usersSynced
        ? resolvedFollowingUsers.length
        : validFollowingUids.length
      : Math.max(0, Number(liveUser.followingCount) || 0);

  const resolvedUsers: UserProfile[] =
    activeTab === 'followers' ? resolvedFollowerUsers : resolvedFollowingUsers;

  const filtered = resolvedUsers.filter(
    u =>
      (u.username || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.displayName || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-white dark:bg-black flex flex-col select-none max-w-xl mx-auto overflow-hidden md:border-x md:border-neutral-200 dark:md:border-neutral-800">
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
            {formatUserMetric(liveUser.customFollowersDisplay, displayFollowersCount)} Followers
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
            {formatUserMetric(liveUser.customFollowingDisplay, displayFollowingCount)} Following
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
              {isLoading ||
              (!usersSynced &&
                ((activeTab === 'followers' && validFollowerUids.length > 0) ||
                  (activeTab === 'following' &&
                    (isMe ? liveOwnFollowing.length > 0 : validFollowingUids.length > 0)))) ? (
                <div className="text-center py-10 text-neutral-400 text-xs">
                  Loading...
                </div>
              ) : filtered.length > 0 ? (
                filtered.map(target => {
                  const isFollowing = followingIds.includes(target.uid);
                  const isSelf = currentUser?.uid === target.uid;
                  const isMandatory = isMandatoryAdminFollow(target.uid);
                  const isBlocked = Boolean(
                    !isSelf &&
                      (currentUser?.blockedUsers?.includes(target.uid) ||
                        (currentUser?.uid && target.blockedUsers?.includes(currentUser.uid)))
                  );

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
                          hologramRingStyle={target.hologramRingStyle}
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
                        <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                          {!isFollowing && (
                            <button
                              onClick={() => {
                                if (!currentUser?.uid) return;
                                toggleFollow(target.uid).catch(() => {});
                              }}
                              className="px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all bg-neutral-950 dark:bg-white text-white dark:text-black active:scale-95 flex items-center space-x-1"
                            >
                              <UserPlus size={12} />
                              <span>Follow back</span>
                            </button>
                          )}
                          <button
                            onClick={() => setPendingRemoveFollower(target)}
                            title="Remove follower"
                            className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 active:scale-95 flex items-center space-x-1"
                          >
                            <UserMinus size={12} />
                            <span>Remove</span>
                          </button>
                        </div>
                      ) : !isSelf ? (
                        isBlocked ? (
                          <span className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 ml-2 bg-neutral-100 dark:bg-neutral-900 text-neutral-500">
                            Blocked
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              if (!currentUser?.uid) return;
                              toggleFollow(target.uid).catch(() => {});
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ml-2 active:scale-95 ${
                              isFollowing
                                ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-white'
                                : 'bg-neutral-950 dark:bg-white hover:opacity-90 text-white dark:text-black'
                            }`}
                          >
                            {isFollowing ? (
                              <span className="flex items-center space-x-1">
                                <Check size={12} />
                                <span>Following</span>
                                {isMandatory && <Lock size={10} className="opacity-70" />}
                              </span>
                            ) : (
                              <span className="flex items-center space-x-1">
                                <UserPlus size={12} />
                                <span>Follow</span>
                              </span>
                            )}
                          </button>
                        )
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
      <ConfirmDialog
        isOpen={Boolean(pendingRemoveFollower)}
        title="ফলোয়ার রিমুভ করতে চান?"
        description={`@${pendingRemoveFollower?.username || ''} আপনার ফলোয়ার তালিকা থেকে বাদ যাবে।`}
        confirmText="হ্যাঁ, রিমুভ করুন"
        cancelText="বাতিল"
        loading={removingFollower}
        onConfirm={() => {
          if (pendingRemoveFollower) return handleRemoveFollower(pendingRemoveFollower.uid);
        }}
        onCancel={() => setPendingRemoveFollower(null)}
      />
    </AnimatePresence>
  );
};
