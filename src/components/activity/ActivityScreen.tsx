import React, { useState, useEffect, useRef } from 'react';
import { Heart, MessageCircle, Sparkles, Lock, ArrowLeft, SlidersHorizontal, ShoppingBag, TrendingUp } from 'lucide-react';
import { NotificationItem, Post } from '../../types';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, limit, onSnapshot, writeBatch } from 'firebase/firestore';
import { ActivitySettingsModal } from './ActivitySettingsModal';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

interface ActivityScreenProps {
  onViewProfile: (userId: string) => void;
  onOpenPost: (post: Post) => void;
  onOpenBoostOrders?: () => void;
  onBack?: () => void;
  onOpenActivitySettings?: () => void;
  posts?: Post[];
}

export const ActivityScreen: React.FC<ActivityScreenProps> = ({
  onViewProfile,
  onOpenPost,
  onOpenBoostOrders,
  onBack,
  posts = [],
}) => {
  const { currentUser, firebaseUser, followingIds, toggleFollow, isMandatoryAdminFollow, allAccounts } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'follows' | 'likes' | 'comments'>('all');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const markedReadIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) return;

    try {
      const q = query(
        collection(db, 'notifications'),
        where('recipientId', '==', currentUser.uid),
        limit(80)
      );

      const unsub = onSnapshot(q, (snapshot) => {
        const notifMap = new Map<string, NotificationItem>();
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          notifMap.set(docSnap.id, {
            ...d,
            id: docSnap.id,
            createdAt: parseFirestoreDate(d.createdAt),
          } as NotificationItem);
        });

        const liveNotifs = Array.from(notifMap.values());
        // Sort by timestamp desc
        liveNotifs.sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime());
        setNotifications(liveNotifs);

        // Batch-mark unread notifications once per session to avoid write bursts inside onSnapshot
        const unreadDocs = snapshot.docs.filter((d) => {
          if (markedReadIdsRef.current.has(d.id)) return false;
          const data = d.data();
          return !data.read || !data.isRead;
        });
        if (unreadDocs.length > 0) {
          const batch = writeBatch(db);
          unreadDocs.slice(0, 40).forEach((d) => {
            markedReadIdsRef.current.add(d.id);
            batch.update(d.ref, { read: true, isRead: true });
          });
          batch.commit().catch(() => {
            unreadDocs.slice(0, 40).forEach((d) => markedReadIdsRef.current.delete(d.id));
          });
        }
      }, (err) => {
        console.warn('Real-time notifications sync warning:', err);
      });

      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid, firebaseUser?.uid]);

  const filtered = notifications.filter(n => {
    if (filter === 'follows') return n.type === 'follow';
    if (filter === 'likes') return n.type === 'like';
    if (filter === 'comments') return n.type === 'comment' || n.type === 'reply';
    return true;
  });

  const formatTimeAgo = (dateInput: any) => {
    if (!dateInput) return 'Just now';
    const date = parseFirestoreDate(dateInput);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-y-auto no-scrollbar">
      {/* 1. Header */}
      <div className="h-10.5 px-2.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
        <div className="flex items-center space-x-1">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center -ml-1 rounded-full text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Back to Home"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <h1 className="font-bold text-[13px] tracking-tight">Activity</h1>
        </div>
        <div className="flex items-center space-x-0.5 text-xs">
          {(['all', 'follows', 'likes', 'comments'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-1.5 py-0.5 rounded-md capitalize text-[10.5px] transition-colors cursor-pointer ${
                filter === tab
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-black font-bold'
                  : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
              }`}
            >
              {tab}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="p-1 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            aria-label="Notification settings"
            title="Notification settings"
          >
            <SlidersHorizontal size={14} />
          </button>
        </div>
      </div>

      {/* 2. Notifications List */}
      <div className="p-3 divide-y divide-neutral-100 dark:divide-neutral-900/60 pb-16 max-w-2xl mx-auto w-full">
        <div className="py-2 flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Recent
          </span>
          <span className="text-[11px] text-neutral-400">
            {filtered.length} updates
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-center text-neutral-400">
            <Sparkles size={32} className="text-neutral-300 dark:text-neutral-700 mb-2" />
            <p className="text-xs font-medium">No notifications yet</p>
            <p className="text-[11px] text-neutral-500 mt-1 max-w-[240px]">
              When people like your photos, comment, or follow you, updates will appear here in real-time.
            </p>
          </div>
        ) : (
          filtered.map(notif => {
            const isFollowing = followingIds.includes(notif.senderId);
            const isMandatory = isMandatoryAdminFollow(notif.senderId);
            const liveSender = allAccounts.find(u => u.uid === notif.senderId);
            const senderPhoto = liveSender?.photoURL || notif.senderPhotoURL;
            const senderUsername = liveSender?.username || notif.senderUsername;
            const senderHasGoldCrown = liveSender?.hasGoldCrown ?? notif.senderHasGoldCrown;

            return (
              <div
                key={notif.id}
                className="py-3 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/30 rounded-xl px-1.5 transition-colors"
              >
                {/* Left: Avatar & Text */}
                <div
                  onClick={() => {
                    if (notif.type === 'boost_order' && onOpenBoostOrders) {
                      onOpenBoostOrders();
                    } else {
                      onViewProfile(notif.senderId);
                    }
                  }}
                  className="flex items-center space-x-3 cursor-pointer min-w-0 flex-1 mr-2"
                >
                  <div className="relative">
                    <Avatar
                      src={senderPhoto}
                      alt={senderUsername}
                      size="md"
                      hasGoldCrown={senderHasGoldCrown}
                    />
                    {/* Badge Type mini overlay */}
                    <span
                      className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-black ${
                        notif.type === 'like'
                          ? 'bg-rose-500 text-white'
                          : notif.type === 'admin_announcement' || notif.type === 'boost_order'
                          ? 'bg-amber-500 text-black'
                          : 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                      }`}
                    >
                      {notif.type === 'like' ? (
                        <Heart size={8} className="fill-white" />
                      ) : notif.type === 'comment' || notif.type === 'reply' ? (
                        <MessageCircle size={8} className="fill-white" />
                      ) : notif.type === 'shop_order' ? (
                        <ShoppingBag size={8} />
                      ) : notif.type === 'boost_order' ? (
                        <TrendingUp size={8} />
                      ) : (
                        <Sparkles size={8} />
                      )}
                    </span>
                  </div>

                  <div className="flex flex-col min-w-0 text-xs leading-snug">
                    <p className="text-neutral-800 dark:text-neutral-200">
                      <span className="font-bold mr-1 text-neutral-900 dark:text-white">
                        {senderUsername}
                      </span>
                      {notif.type === 'like'
                        ? (notif.commentText || 'liked your photo.')
                        : notif.type === 'comment'
                        ? `commented: "${notif.commentText || ''}"`
                        : notif.type === 'reply'
                        ? `replied: "${notif.commentText || ''}"`
                        : notif.type === 'follow'
                        ? 'started following you.'
                        : notif.commentText || 'sent an update.'}
                    </p>
                    <span className="text-[10px] text-neutral-400 mt-0.5">
                      {formatTimeAgo(notif.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Right Action: Follow Button or Post Preview Thumbnail */}
                {notif.type === 'follow' && notif.senderId !== currentUser?.uid ? (
                  <button
                    onClick={() => toggleFollow(notif.senderId).catch(err => console.warn('Follow error:', err))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-all flex items-center space-x-1 ${
                      isFollowing
                        ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200'
                        : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black shadow-xs'
                    }`}
                  >
                    {isFollowing ? (
                      <>
                        <span>Following</span>
                        {isMandatory && <Lock size={10} className="text-amber-500 ml-1" />}
                      </>
                    ) : (
                      <span>Follow</span>
                    )}
                  </button>
                ) : notif.postImageUrl ? (
                  <div
                    onClick={() => {
                      if (notif.postId) {
                        const matchedPost = posts.find(p => p.id === notif.postId);
                        if (matchedPost) {
                          onOpenPost(matchedPost);
                        }
                      }
                    }}
                    className="w-10 h-10 rounded-lg overflow-hidden shrink-0 cursor-pointer border border-neutral-200 dark:border-neutral-800 group"
                  >
                    <img
                      src={notif.postImageUrl}
                      alt="Post thumbnail"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Activity & Notification Settings Drawer */}
      <ActivitySettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        currentFilter={filter}
        onSetFilter={setFilter}
      />
    </div>
  );
};
