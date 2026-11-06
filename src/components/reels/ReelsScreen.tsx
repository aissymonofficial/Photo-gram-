import React, { useState, useRef, useEffect } from 'react';
import { 
  Heart, 
  MessageCircle, 
  Send, 
  Bookmark, 
  MoreVertical, 
  Music, 
  Volume2, 
  VolumeX, 
  Plus, 
  Sparkles, 
  Share2, 
  Disc3, 
  Camera, 
  UserPlus, 
  Check, 
  PlusCircle, 
  Image as ImageIcon 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { Post } from '../../types';
import { db } from '../../firebase/config';
import { collection, query, onSnapshot, doc, setDoc, deleteDoc, increment, serverTimestamp } from 'firebase/firestore';
import { formatPostLikes } from '../../utils/metricUtils';

interface ReelsScreenProps {
  onOpenComments?: (post: any) => void;
  onOpenShare?: (post: any) => void;
  onViewProfile?: (userId: string) => void;
  onCreateReel?: () => void;
}

export const ReelsScreen: React.FC<ReelsScreenProps> = ({
  onOpenComments,
  onOpenShare,
  onViewProfile,
  onCreateReel,
}) => {
  const { currentUser, toggleFollow, followingIds, toggleSavePost, savedPostIds, likedPostIds, toggleLikePost } = useAuth();
  const [reels, setReels] = useState<Post[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const lastTapRef = useRef<number>(0);

  // Fetch real-time posts/reels from Firestore
  useEffect(() => {
    try {
      const q = query(collection(db, 'posts'));
      const unsub = onSnapshot(q, (snapshot) => {
        const livePosts: Post[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          livePosts.push({
            ...data,
            id: docSnap.id,
            likesCount: Math.max(0, data.likesCount ?? 0),
            commentsCount: Math.max(0, data.commentsCount ?? 0),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
          } as Post);
        });
        // Sort newest first
        livePosts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReels(livePosts);
      }, (err) => {
        console.warn('Reels fetch note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const currentReel = reels[currentIndex];

  // Document level real-time listener for the currently playing reel
  useEffect(() => {
    if (!currentReel?.id) return;
    try {
      const postRef = doc(db, 'posts', currentReel.id);
      const unsub = onSnapshot(postRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setReels(prev => prev.map(item => item.id === currentReel.id ? {
            ...item,
            ...data,
            id: docSnap.id,
            likesCount: Math.max(0, data.likesCount ?? item.likesCount ?? 0),
            commentsCount: Math.max(0, data.commentsCount ?? item.commentsCount ?? 0),
          } as Post : item));
        }
      }, (err) => {
        console.warn('Current reel listener note (handled):', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Current reel listener note:', e);
    }
  }, [currentReel?.id]);
  const isLiked = currentReel ? likedPostIds.includes(currentReel.id) : false;
  const isSaved = currentReel ? (savedPostIds || []).includes(currentReel.id) : false;
  const isFollowing = currentReel?.authorId ? followingIds.includes(currentReel.authorId) : false;
  const likesCount = currentReel?.likesCount ?? 0;

  const handleToggleLike = async () => {
    if (!currentReel || !currentUser) return;
    const nowLiked = !isLiked;
    if (nowLiked) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
    }
    // Optimistic instant UI update
    setReels(prev =>
      prev.map((item, idx) =>
        idx === currentIndex
          ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + (nowLiked ? 1 : -1)) }
          : item
      )
    );
    try {
      await toggleLikePost(currentReel.id, currentReel.authorId, currentReel.videoUrl || currentReel.imageUrl);
    } catch (err) {
      console.warn('Reel like error:', err);
      // Rollback on error
      setReels(prev =>
        prev.map((item, idx) =>
          idx === currentIndex
            ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + (nowLiked ? -1 : 1)) }
            : item
        )
      );
    }
  };

  const handleDoubleTap = async () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
      if (!isLiked && currentReel) {
        // Optimistic instant UI update
        setReels(prev =>
          prev.map((item, idx) =>
            idx === currentIndex
              ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + 1) }
              : item
          )
        );
        try {
          await toggleLikePost(currentReel.id, currentReel.authorId, currentReel.videoUrl || currentReel.imageUrl);
        } catch (err) {
          console.warn('Reel double tap like error:', err);
          setReels(prev =>
            prev.map((item, idx) =>
              idx === currentIndex
                ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) - 1) }
                : item
            )
          );
        }
      }
    }
    lastTapRef.current = now;
  };

  const handleNextReel = () => {
    if (currentIndex < reels.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      setCurrentIndex(0);
    }
  };

  const handlePrevReel = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  return (
    <div className="w-full flex-1 h-full bg-black text-white relative flex flex-col justify-between overflow-hidden select-none">
      {reels.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-neutral-900 flex items-center justify-center text-neutral-400">
            <Disc3 size={32} className="animate-spin text-neutral-500" />
          </div>
          <div>
            <h3 className="font-bold text-base text-neutral-200">No Reels Yet</h3>
            <p className="text-xs text-neutral-500 mt-1 max-w-xs leading-relaxed">
              Be the first to post a photo or story to populate the Reels feed.
            </p>
          </div>
          {onCreateReel && (
            <button
              onClick={onCreateReel}
              className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 active:scale-95 text-white font-bold text-xs shadow-md transition-transform flex items-center space-x-2"
            >
              <PlusCircle size={16} />
              <span>Create First Post</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Top Header Overlay */}
          <div className="absolute top-0 left-0 right-0 p-4 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent">
            <div className="flex items-center space-x-2">
              <span className="font-black tracking-wider text-base">Reels</span>
              <Sparkles size={14} className="text-amber-400" />
            </div>
            <div className="flex items-center space-x-3">
              {onCreateReel && (
                <button
                  onClick={onCreateReel}
                  className="p-1.5 rounded-full bg-white/20 backdrop-blur-md text-white active:scale-90"
                  aria-label="Create reel"
                >
                  <Camera size={18} />
                </button>
              )}
              <button
                onClick={() => setIsMuted(prev => !prev)}
                className="p-1.5 rounded-full bg-white/20 backdrop-blur-md text-white active:scale-90"
              >
                {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
            </div>
          </div>

          {/* Reel Visual Content Area */}
          <div
            onClick={handleDoubleTap}
            className="absolute inset-0 z-0 bg-neutral-950 flex items-center justify-center cursor-pointer overflow-hidden"
          >
            <img
              src={currentReel.imageUrl}
              alt={currentReel.caption || 'Reel media'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/90 pointer-events-none" />

            {/* Heart burst animation on double tap or like */}
            <AnimatePresence>
              {showHeartBurst && (
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: [0, 1.3, 1], opacity: [0, 1, 0] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                  className="absolute pointer-events-none z-30 drop-shadow-2xl"
                >
                  <Heart size={100} className="text-rose-500 fill-rose-500" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Action Bar */}
          <div className="absolute right-3 bottom-20 z-20 flex flex-col items-center space-y-4">
            {/* 1. Like Button */}
            <button
              onClick={handleToggleLike}
              className="flex flex-col items-center space-y-1 group active:scale-90 transition-transform"
            >
              <div className="p-2 rounded-full bg-black/40 backdrop-blur-md text-white group-hover:bg-black/60 transition-colors">
                <Heart
                  size={24}
                  className={`transition-colors ${
                    isLiked ? 'text-rose-500 fill-rose-500' : 'text-white stroke-[2.2]'
                  }`}
                />
              </div>
              <span className="text-[11px] font-bold drop-shadow-md">
                {formatPostLikes(likesCount)}
              </span>
            </button>

            {/* 2. Comments Button */}
            <button
              onClick={() => onOpenComments && onOpenComments(currentReel)}
              className="flex flex-col items-center space-y-1 group active:scale-90 transition-transform"
            >
              <div className="p-2 rounded-full bg-black/40 backdrop-blur-md text-white group-hover:bg-black/60 transition-colors">
                <MessageCircle size={24} className="stroke-[2.2]" />
              </div>
              <span className="text-[11px] font-bold drop-shadow-md">
                {currentReel.commentsCount || 0}
              </span>
            </button>

            {/* 3. Share Button */}
            <button
              onClick={() => onOpenShare && onOpenShare(currentReel)}
              className="flex flex-col items-center space-y-1 group active:scale-90 transition-transform"
            >
              <div className="p-2 rounded-full bg-black/40 backdrop-blur-md text-white group-hover:bg-black/60 transition-colors">
                <Share2 size={24} className="stroke-[2.2]" />
              </div>
              <span className="text-[11px] font-bold drop-shadow-md">Share</span>
            </button>

            {/* 4. Bookmark/Save */}
            <button
              onClick={() => toggleSavePost(currentReel.id)}
              className="p-2 rounded-full bg-black/40 backdrop-blur-md text-white active:scale-90 transition-transform"
            >
              <Bookmark
                size={22}
                className={isSaved ? 'fill-white text-white' : 'text-white stroke-[2.2]'}
              />
            </button>

            {/* 5. Audio Spinning Disc */}
            <div className="w-8 h-8 rounded-full border-2 border-white/80 overflow-hidden bg-neutral-900 flex items-center justify-center animate-spin">
              <Disc3 size={20} className="text-white" />
            </div>
          </div>

          {/* Bottom Left Author & Description */}
          <div className="absolute left-3 right-16 bottom-20 z-20 flex flex-col space-y-2.5">
            {/* Author details */}
            <div className="flex items-center space-x-2">
              <div
                onClick={() => onViewProfile && onViewProfile(currentReel.authorId)}
                className="cursor-pointer"
              >
                <Avatar
                  src={currentReel.authorPhotoURL}
                  size="sm"
                  alt={currentReel.authorUsername}
                  hasGoldCrown={currentReel.authorHasGoldCrown}
                />
              </div>
              <div
                onClick={() => onViewProfile && onViewProfile(currentReel.authorId)}
                className="flex items-center space-x-1 cursor-pointer"
              >
                <span className="font-bold text-xs text-white drop-shadow-md">
                  {currentReel.authorUsername}
                </span>
                {currentReel.authorIsVerified && <VerifiedBadge size={12} />}
                {currentReel.authorHasGoldCrown && <GoldCrownBadge size={12} />}
              </div>

              {currentUser?.uid !== currentReel.authorId && (
                <button
                  onClick={() => toggleFollow(currentReel.authorId)}
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition-all ${
                    isFollowing
                      ? 'border-white/40 text-white/80 bg-black/30'
                      : 'border-sky-500 bg-sky-500 text-white'
                  }`}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>

            {/* Caption */}
            {currentReel.caption && (
              <p className="text-xs text-white/95 line-clamp-2 leading-relaxed drop-shadow-md pr-2">
                {currentReel.caption}
              </p>
            )}

            {/* Audio info */}
            <div className="flex items-center space-x-2 text-[11px] text-white/80">
              <Music size={12} />
              <span className="truncate">Original Audio • {currentReel.authorUsername}</span>
            </div>
          </div>

          {/* Swipe navigation helper touch indicators */}
          <div className="absolute top-16 bottom-28 left-0 right-16 z-10 flex flex-col justify-between pointer-events-none opacity-0">
            <button onClick={handlePrevReel} className="h-1/2 pointer-events-auto" />
            <button onClick={handleNextReel} className="h-1/2 pointer-events-auto" />
          </div>
        </>
      )}
    </div>
  );
};
