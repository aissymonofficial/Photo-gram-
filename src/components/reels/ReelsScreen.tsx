import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Heart,
  MessageCircle,
  Bookmark,
  MoreVertical,
  Music,
  Volume2,
  VolumeX,
  Share2,
  Disc3,
  Camera,
  PlusCircle,
  Play,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { Post, UserProfile } from '../../types';
import { db } from '../../firebase/config';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { formatPostLikes } from '../../utils/metricUtils';
import { canViewPost } from '../../utils/postVisibility';

interface ReelsScreenProps {
  onOpenComments?: (post: Post) => void;
  onOpenShare?: (post: Post) => void;
  onOpenOptions?: (post: Post) => void;
  onViewProfile?: (userId: string) => void;
  onCreateReel?: () => void;
  onRequireAuth?: (message?: string) => void;
}

interface ReelSlideProps {
  reel: Post;
  index: number;
  isActive: boolean;
  shouldMountVideo: boolean;
  isMuted: boolean;
  liveAuthor?: UserProfile;
  isLiked: boolean;
  isSaved: boolean;
  isFollowing: boolean;
  currentUserId?: string;
  onAutoMute: () => void;
  onToggleMute: () => void;
  onToggleLike: (reel: Post) => void;
  onDoubleTapLike: (reel: Post) => void;
  onToggleFollow: (authorId: string) => void;
  onToggleSave: (reelId: string) => void;
  onOpenComments?: (post: Post) => void;
  onOpenShare?: (post: Post) => void;
  onOpenOptions?: (post: Post) => void;
  onViewProfile?: (userId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

const ReelSlide: React.FC<ReelSlideProps> = ({
  reel,
  index,
  isActive,
  shouldMountVideo,
  isMuted,
  liveAuthor,
  isLiked,
  isSaved,
  isFollowing,
  currentUserId,
  onAutoMute,
  onToggleMute,
  onToggleLike,
  onDoubleTapLike,
  onToggleFollow,
  onToggleSave,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onViewProfile,
  onRequireAuth,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const activeVideoSrc =
    reel.videoUrl ||
    reel.mediaItems?.find((m) => m.type === 'video')?.url ||
    undefined;
  const activeAudioSrc = reel.audioUrl || undefined;
  const shouldMuteVideo = isMuted || Boolean(activeAudioSrc && reel.muteOriginalAudio !== false);
  const posterSrc = reel.coverImageUrl || reel.imageUrl;

  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;

    if (isActive) {
      setIsPaused(false);
      setVideoError(false);
      if (v && activeVideoSrc) {
        const start = reel.trimStart || 0;
        if (v.currentTime < start || (reel.trimEnd && v.currentTime > reel.trimEnd)) {
          try {
            v.currentTime = start;
          } catch {}
        }
        const playPromise = v.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((err) => {
            if (err?.name === 'NotAllowedError' && !v.muted) {
              v.muted = true;
              onAutoMute();
              v.play().catch(() => setIsPaused(true));
            }
          });
        }
      }
      if (a && activeAudioSrc) {
        try {
          a.currentTime = 0;
        } catch {}
        const audioPlay = a.play();
        if (audioPlay && typeof audioPlay.catch === 'function') {
          audioPlay.catch((err) => {
            if (err?.name === 'NotAllowedError' && !a.muted) {
              a.muted = true;
              onAutoMute();
              a.play().catch(() => {});
            }
          });
        }
      }
    } else {
      if (v) {
        v.pause();
        try {
          v.currentTime = reel.trimStart || 0;
        } catch {}
      }
      if (a) {
        a.pause();
        try {
          a.currentTime = 0;
        } catch {}
      }
      setIsPaused(false);
      setVideoProgress(0);
    }
  }, [isActive, activeVideoSrc, activeAudioSrc, reel.id, reel.trimStart, reel.trimEnd, onAutoMute, retryKey]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const handleViewportTap = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input')) return;

    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (!currentUserId) {
        onRequireAuth?.('রিলে লাইক দিতে অনুগ্রহ করে লগইন করুন।');
      } else {
        setShowHeartBurst(true);
        setTimeout(() => setShowHeartBurst(false), 850);
        if (!isLiked) {
          onDoubleTapLike(reel);
        }
      }
      lastTapRef.current = now;
      return;
    }

    lastTapRef.current = now;
    if (activeVideoSrc || activeAudioSrc) {
      singleTapTimerRef.current = window.setTimeout(() => {
        const v = videoRef.current;
        const a = audioRef.current;
        if (v) {
          if (v.paused) {
            v.play().catch(() => {});
            a?.play().catch(() => {});
            setIsPaused(false);
          } else {
            v.pause();
            a?.pause();
            setIsPaused(true);
          }
        } else if (a) {
          if (a.paused) {
            a.play().catch(() => {});
            setIsPaused(false);
          } else {
            a.pause();
            setIsPaused(true);
          }
        }
      }, 220);
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const start = reel.trimStart || 0;
    const end = reel.trimEnd && reel.trimEnd > start ? reel.trimEnd : v.duration || 0;
    if (end > start && v.currentTime >= end) {
      v.currentTime = start;
    }
    if (v.duration > 0) {
      const span = Math.max(0.1, end - start);
      const elapsed = Math.max(0, v.currentTime - start);
      setVideoProgress(Math.min(100, (elapsed / span) * 100));
    }
  };

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    if (v.videoWidth > 0 && v.videoHeight > 0) {
      setIsLandscape(v.videoWidth > v.videoHeight * 1.05);
    }
    setIsBuffering(false);
    setVideoError(false);
  };

  const likesCount = Math.max(0, reel.likesCount ?? 0);

  return (
    <section
      data-reel-index={index}
      onClick={handleViewportTap}
      className="relative w-full h-full shrink-0 snap-start snap-always overflow-hidden bg-black flex items-center justify-center cursor-pointer"
    >
      {/* Crisp Media Viewport */}
      {activeVideoSrc && shouldMountVideo && !videoError ? (
        <video
          ref={videoRef}
          key={`${reel.id}_${retryKey}`}
          src={activeVideoSrc}
          poster={posterSrc}
          loop
          muted={shouldMuteVideo}
          playsInline
          preload={isActive ? 'auto' : 'metadata'}
          onLoadedMetadata={handleLoadedMetadata}
          onWaiting={() => isActive && setIsBuffering(true)}
          onCanPlay={() => setIsBuffering(false)}
          onPlaying={() => {
            setIsBuffering(false);
            setIsPaused(false);
          }}
          onError={() => {
            setIsBuffering(false);
            setVideoError(true);
          }}
          onTimeUpdate={handleTimeUpdate}
          className={`w-full h-full bg-black ${isLandscape ? 'object-contain' : 'object-cover'}`}
        />
      ) : (
        <img
          src={posterSrc}
          alt={reel.caption || 'Reel media'}
          className={`w-full h-full bg-black select-none ${isLandscape ? 'object-contain' : 'object-cover'}`}
        />
      )}

      {activeAudioSrc && shouldMountVideo && (
        <audio
          ref={audioRef}
          key={`${reel.id}_aud_${retryKey}`}
          src={activeAudioSrc}
          loop
          muted={isMuted}
          preload={isActive ? 'auto' : 'metadata'}
        />
      )}

      {/* Subtle Edge Scrims for Legibility */}
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 via-black/25 to-transparent pointer-events-none z-10" />
      <div className="absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none z-10" />

      {/* Buffering Indicator */}
      {isActive && isBuffering && !isPaused && !videoError && activeVideoSrc && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center">
            <Loader2 size={24} className="text-white animate-spin" />
          </div>
        </div>
      )}

      {/* Video Error Retry State */}
      {isActive && videoError && activeVideoSrc && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-black/50 space-y-2.5">
          <p className="text-xs font-semibold text-white/90">ভিডিওটি লোড হতে সমস্যা হয়েছে</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setVideoError(false);
              setIsBuffering(true);
              setRetryKey((k) => k + 1);
            }}
            className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-transform"
          >
            <RotateCcw size={13} />
            <span>আবার চেষ্টা করুন</span>
          </button>
        </div>
      )}

      {/* Paused Indicator */}
      {isActive && isPaused && activeVideoSrc && !videoError && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center">
            <Play size={28} className="text-white fill-white ml-1" />
          </div>
        </div>
      )}

      {/* Double-Tap Heart Burst */}
      <AnimatePresence>
        {showHeartBurst && (
          <motion.div
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: [0, 1.3, 1], opacity: [0, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
            className="absolute pointer-events-none z-30 drop-shadow-2xl"
          >
            <Heart size={96} className="text-rose-500 fill-rose-500" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right Action Bar (Clean & Clutter-Free, No Up/Down Arrows) */}
      <div className="absolute right-3 bottom-20 z-20 flex flex-col items-center space-y-3.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!isLiked) {
              setShowHeartBurst(true);
              setTimeout(() => setShowHeartBurst(false), 850);
            }
            onToggleLike(reel);
          }}
          className="flex flex-col items-center space-y-1 active:scale-90 transition-transform"
          aria-label="Like reel"
        >
          <div className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white">
            <Heart
              size={23}
              className={isLiked ? 'text-rose-500 fill-rose-500' : 'text-white stroke-[2.2]'}
            />
          </div>
          <span className="text-[11px] font-bold drop-shadow-md tabular-nums">
            {formatPostLikes(likesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments?.(reel);
          }}
          className="flex flex-col items-center space-y-1 active:scale-90 transition-transform"
          aria-label="Comments"
        >
          <div className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white">
            <MessageCircle size={23} className="stroke-[2.2]" />
          </div>
          <span className="text-[11px] font-bold drop-shadow-md tabular-nums">
            {reel.commentsCount || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenShare?.(reel);
          }}
          className="flex flex-col items-center space-y-1 active:scale-90 transition-transform"
          aria-label="Share"
        >
          <div className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white">
            <Share2 size={21} className="stroke-[2.2]" />
          </div>
          <span className="text-[11px] font-bold drop-shadow-md">Share</span>
        </button>

        {activeVideoSrc && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white active:scale-90 transition-transform"
            aria-label={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!currentUserId) {
              onRequireAuth?.('রিল সেভ করতে অনুগ্রহ করে লগইন করুন।');
              return;
            }
            onToggleSave(reel.id);
          }}
          className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white active:scale-90 transition-transform"
          aria-label="Save reel"
        >
          <Bookmark
            size={20}
            className={isSaved ? 'fill-white text-white' : 'text-white stroke-[2.2]'}
          />
        </button>

        {onOpenOptions && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOptions(reel);
            }}
            className="p-2.5 rounded-full bg-black/45 backdrop-blur-md text-white active:scale-90 transition-transform"
            aria-label="Reel options"
          >
            <MoreVertical size={19} />
          </button>
        )}
      </div>

      {/* Bottom Left Author & Caption */}
      <div className="absolute left-3.5 right-18 bottom-20 z-20 flex flex-col space-y-2">
        <div className="flex items-center space-x-2">
          <div
            onClick={(e) => {
              e.stopPropagation();
              onViewProfile?.(reel.authorId);
            }}
            className="cursor-pointer"
          >
            <Avatar
              src={liveAuthor?.photoURL || reel.authorPhotoURL}
              size="sm"
              alt={liveAuthor?.username || reel.authorUsername}
              hasGoldCrown={liveAuthor?.hasGoldCrown ?? reel.authorHasGoldCrown}
            />
          </div>
          <div
            onClick={(e) => {
              e.stopPropagation();
              onViewProfile?.(reel.authorId);
            }}
            className="flex items-center space-x-1 cursor-pointer min-w-0"
          >
            <span className="font-bold text-xs text-white drop-shadow-md truncate">
              {liveAuthor?.username || reel.authorUsername}
            </span>
            {(liveAuthor?.isVerified ?? reel.authorIsVerified) && <VerifiedBadge size={12} />}
            {(liveAuthor?.hasGoldCrown ?? reel.authorHasGoldCrown) && <GoldCrownBadge size={12} />}
          </div>

          {currentUserId !== reel.authorId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!currentUserId) {
                  onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন।');
                  return;
                }
                onToggleFollow(reel.authorId);
              }}
              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition-all shrink-0 ${
                isFollowing
                  ? 'border-white/40 text-white/85 bg-black/35'
                  : 'border-white bg-white text-black hover:bg-neutral-200'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          )}
        </div>

        {reel.title && (
          <h4 className="text-xs font-extrabold text-white drop-shadow-md pr-2 leading-tight">
            {reel.title}
          </h4>
        )}

        {reel.caption && (
          <p className="text-xs text-white/95 line-clamp-2 leading-relaxed drop-shadow-md pr-2">
            {reel.caption}
          </p>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          className="flex items-center space-x-1.5 text-[11px] text-white/85 w-fit max-w-full"
        >
          <Music size={12} className="shrink-0" />
          <span className="truncate">
            {reel.audioTitle || `Original Audio • ${liveAuthor?.username || reel.authorUsername}`}
          </span>
        </button>
      </div>

      {/* Bottom Video Progress Bar */}
      {activeVideoSrc && (
        <div className="absolute bottom-14 left-0 right-0 h-0.5 bg-white/25 z-20 pointer-events-none">
          <div
            className="h-full bg-white transition-all duration-100"
            style={{ width: `${videoProgress}%` }}
          />
        </div>
      )}
    </section>
  );
};

export const ReelsScreen: React.FC<ReelsScreenProps> = ({
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onViewProfile,
  onCreateReel,
  onRequireAuth,
}) => {
  const { currentUser, toggleFollow, followingIds, toggleSavePost, savedPostIds, likedPostIds, toggleLikePost, allAccounts } = useAuth();
  const [reels, setReels] = useState<Post[]>(() => {
    try {
      const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_cached_posts') || '[]');
      const custom: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
      const mergedMap = new Map<string, Post>();
      [...custom, ...cached].forEach((p) => {
        if (p && p.id && !p.isArchived) mergedMap.set(p.id, p);
      });
      const list = Array.from(mergedMap.values());
      list.sort((a, b) => {
        const aIsVid = Boolean(a.isReel || a.videoUrl || a.mediaType === 'video');
        const bIsVid = Boolean(b.isReel || b.videoUrl || b.mediaType === 'video');
        if (aIsVid !== bIsVid) return aIsVid ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      return list;
    } catch {
      return [];
    }
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const feedRef = useRef<HTMLDivElement>(null);
  const pointerDragRef = useRef<{ active: boolean; startY: number; startScrollTop: number }>({
    active: false,
    startY: 0,
    startScrollTop: 0,
  });

  useEffect(() => {
    try {
      const q = query(collection(db, 'posts'));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const livePosts: Post[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data.isArchived) return;
            livePosts.push({
              ...data,
              id: docSnap.id,
              likesCount: Math.max(0, data.likesCount ?? 0),
              commentsCount: Math.max(0, data.commentsCount ?? 0),
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            } as Post);
          });
          livePosts.sort((a, b) => {
            const aIsVid = Boolean(a.isReel || a.videoUrl || a.mediaType === 'video');
            const bIsVid = Boolean(b.isReel || b.videoUrl || b.mediaType === 'video');
            if (aIsVid !== bIsVid) return aIsVid ? -1 : 1;
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
          });
          setReels(livePosts);
        },
        (err) => {
          console.warn('Reels fetch note:', err);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, []);

  const visibleReels = reels.filter((reel) =>
    canViewPost(reel, currentUser, followingIds, allAccounts)
  );

  useEffect(() => {
    if (visibleReels.length > 0 && currentIndex >= visibleReels.length) {
      setCurrentIndex(0);
    }
  }, [visibleReels.length, currentIndex]);

  useEffect(() => {
    const container = feedRef.current;
    if (!container || visibleReels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idxAttr = entry.target.getAttribute('data-reel-index');
            if (idxAttr !== null) {
              const idx = Number(idxAttr);
              if (!Number.isNaN(idx)) {
                setCurrentIndex(idx);
              }
            }
          }
        }
      },
      {
        root: container,
        threshold: [0.6],
      }
    );

    const slides = container.querySelectorAll('[data-reel-index]');
    slides.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [visibleReels.length]);

  const scrollToIndex = useCallback(
    (targetIdx: number) => {
      const container = feedRef.current;
      if (!container || visibleReels.length === 0) return;
      const clamped = Math.max(0, Math.min(visibleReels.length - 1, targetIdx));
      container.scrollTo({
        top: clamped * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [visibleReels.length]
  );

  // Keyboard ArrowUp / ArrowDown navigation support
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(currentIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(currentIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, scrollToIndex]);

  // Desktop mouse drag-up / drag-down support for smooth vertical swipe
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return; // Native touch snap handles mobile cleanly
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input')) return;
    const container = feedRef.current;
    if (!container) return;
    pointerDragRef.current = {
      active: true,
      startY: e.clientY,
      startScrollTop: container.scrollTop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDragRef.current.active || e.pointerType === 'touch') return;
    const container = feedRef.current;
    if (!container) return;
    const delta = pointerDragRef.current.startY - e.clientY;
    container.scrollTop = pointerDragRef.current.startScrollTop + delta;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDragRef.current.active || e.pointerType === 'touch') return;
    pointerDragRef.current.active = false;
    const container = feedRef.current;
    if (!container) return;
    const delta = pointerDragRef.current.startY - e.clientY;
    if (delta > 45) {
      scrollToIndex(currentIndex + 1);
    } else if (delta < -45) {
      scrollToIndex(currentIndex - 1);
    } else {
      scrollToIndex(currentIndex);
    }
  };

  const handleToggleLike = useCallback(
    async (reel: Post) => {
      if (!currentUser) {
        onRequireAuth?.('রিলে লাইক দিতে অনুগ্রহ করে লগইন করুন।');
        return;
      }
      const nowLiked = !likedPostIds.includes(reel.id);
      setReels((prev) =>
        prev.map((item) =>
          item.id === reel.id
            ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + (nowLiked ? 1 : -1)) }
            : item
        )
      );
      try {
        await toggleLikePost(reel.id, reel.authorId, reel.coverImageUrl || reel.imageUrl);
      } catch {
        setReels((prev) =>
          prev.map((item) =>
            item.id === reel.id
              ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + (nowLiked ? -1 : 1)) }
              : item
          )
        );
      }
    },
    [currentUser, likedPostIds, onRequireAuth, toggleLikePost]
  );

  const handleDoubleTapLike = useCallback(
    (reel: Post) => {
      setReels((prev) =>
        prev.map((item) =>
          item.id === reel.id ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + 1) } : item
        )
      );
      toggleLikePost(reel.id, reel.authorId, reel.coverImageUrl || reel.imageUrl).catch(() => {});
    },
    [toggleLikePost]
  );

  const handleToggleFollow = useCallback(
    (authorId: string) => {
      toggleFollow(authorId).catch(() => {});
    },
    [toggleFollow]
  );

  const handleAutoMute = useCallback(() => {
    setIsMuted(true);
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  return (
    <div className="w-full flex-1 h-full bg-black text-white relative flex flex-col overflow-hidden select-none">
      {visibleReels.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400">
            <Disc3 size={30} className="text-neutral-400" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white">কোনো Reel নেই</h3>
            <p className="text-xs text-neutral-400 mt-1 max-w-xs leading-relaxed">
              সরাসরি ভিডিও আপলোড অথবা ক্যামেরা দিয়ে রেকর্ড করে প্রথম Reel শেয়ার করুন।
            </p>
          </div>
          {onCreateReel && (
            <button
              onClick={onCreateReel}
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 active:scale-95 text-black font-bold text-xs shadow-md transition-transform flex items-center space-x-2"
            >
              <PlusCircle size={16} />
              <span>নতুন Reel তৈরি করুন</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Minimal Top Overlay Header */}
          <div className="absolute top-0 left-0 right-0 px-4 py-3 z-30 flex items-center justify-between pointer-events-none">
            <span className="font-extrabold tracking-tight text-base text-white drop-shadow-md pointer-events-auto">
              Reels
            </span>
            {onCreateReel && (
              <button
                type="button"
                onClick={onCreateReel}
                className="pointer-events-auto px-3 py-1.5 rounded-full bg-white text-black hover:bg-neutral-200 text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-transform shadow-sm"
                aria-label="Create reel"
              >
                <Camera size={14} />
                <span>তৈরি</span>
              </button>
            )}
          </div>

          {/* Vertical Snap-Scrolling Reels Feed (Swipe Up/Down to Change Videos) */}
          <div
            ref={feedRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              pointerDragRef.current.active = false;
            }}
            className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar overscroll-y-contain touch-pan-y"
          >
            {visibleReels.map((reel, idx) => {
              const liveAuthor = allAccounts.find((a) => a.uid === reel.authorId);
              const isLiked = likedPostIds.includes(reel.id);
              const isSaved = (savedPostIds || []).includes(reel.id);
              const isFollowing = reel.authorId ? followingIds.includes(reel.authorId) : false;

              return (
                <ReelSlide
                  key={reel.id}
                  reel={reel}
                  index={idx}
                  isActive={idx === currentIndex}
                  shouldMountVideo={Math.abs(idx - currentIndex) <= 1}
                  isMuted={isMuted}
                  liveAuthor={liveAuthor}
                  isLiked={isLiked}
                  isSaved={isSaved}
                  isFollowing={isFollowing}
                  currentUserId={currentUser?.uid}
                  onAutoMute={handleAutoMute}
                  onToggleMute={handleToggleMute}
                  onToggleLike={handleToggleLike}
                  onDoubleTapLike={handleDoubleTapLike}
                  onToggleFollow={handleToggleFollow}
                  onToggleSave={toggleSavePost}
                  onOpenComments={onOpenComments}
                  onOpenShare={onOpenShare}
                  onOpenOptions={onOpenOptions}
                  onViewProfile={onViewProfile}
                  onRequireAuth={onRequireAuth}
                />
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
