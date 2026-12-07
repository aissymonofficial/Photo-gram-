import React, { useState, useRef, useEffect } from 'react';
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  MapPin,
  Eye,
  Star,
  Lock,
  MessageSquareOff,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Play,
  Music,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Post, TelegramMediaItem } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { OwnerBadge } from '../common/OwnerBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, onSnapshot } from 'firebase/firestore';
import { formatPostLikes } from '../../utils/metricUtils';

const FILTER_CLASSES: Record<string, string> = {
  Normal: 'filter-none',
  Clarendon: 'contrast-125 saturate-125 brightness-105',
  Juno: 'contrast-115 saturate-140 hue-rotate-5',
  Ludwig: 'contrast-105 brightness-110 saturate-90',
  Valencia: 'sepia-[0.25] contrast-110 brightness-105',
  Noir: 'grayscale contrast-135 brightness-95',
  Sepia: 'sepia contrast-115',
  Warm: 'sepia-[0.35] saturate-130 hue-rotate-[-10deg]',
  Cyber: 'contrast-130 saturate-150 hue-rotate-30',
};

interface PostCardProps {
  post: Post;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onOpenOptions: (post: Post) => void;
  onViewProfile: (userId: string) => void;
  onLikeToggle?: (postId: string, isLiked: boolean) => void;
  onTagClick?: (tag: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onViewProfile,
  onLikeToggle,
  onTagClick,
  onRequireAuth,
}) => {
  const { currentUser, savedPostIds, toggleSavePost, followingIds, toggleFollow, allAccounts, likedPostIds, toggleLikePost } = useAuth();

  const [livePost, setLivePost] = useState<Post>(post);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [isVideoPaused, setIsVideoPaused] = useState<boolean>(false);
  const [isVideoLandscape, setIsVideoLandscape] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    setLivePost(post);
    setSlideIndex(0);
    setIsVideoLandscape(false);
  }, [post]);

  useEffect(() => {
    if (!post?.id) return;
    try {
      const postRef = doc(db, 'posts', post.id);
      const unsub = onSnapshot(
        postRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            setLivePost((prev) => ({
              ...prev,
              ...data,
              id: docSnap.id,
              likesCount: Math.max(0, data.likesCount ?? prev.likesCount ?? 0),
              commentsCount: Math.max(0, data.commentsCount ?? prev.commentsCount ?? 0),
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || prev.createdAt),
            } as Post));
          }
        },
        (err) => {
          console.warn('PostCard individual doc snapshot listener note:', err);
        }
      );

      return () => unsub();
    } catch (e) {
      console.warn('PostCard onSnapshot setup note:', e);
    }
  }, [post?.id]);

  const mediaSlides: TelegramMediaItem[] =
    livePost.mediaItems && livePost.mediaItems.length > 0
      ? livePost.mediaItems
      : [
          {
            uniqueMediaId: livePost.uniqueMediaId || livePost.id,
            url: livePost.videoUrl || livePost.imageUrl,
            type: livePost.videoUrl || livePost.mediaType === 'video' ? 'video' : 'image',
            mimeType: livePost.videoUrl ? 'video/mp4' : 'image/jpeg',
            fileSize: 0,
            telegramFileId: livePost.telegramFileId || '',
            telegramMessageId: livePost.telegramMessageId || 0,
            coverImageUrl: livePost.coverImageUrl || livePost.imageUrl,
            trimStart: livePost.trimStart,
            trimEnd: livePost.trimEnd,
          },
        ];

  const currentSlide = mediaSlides[Math.min(slideIndex, mediaSlides.length - 1)];

  const isLiked = likedPostIds.includes(livePost.id);
  const likesCount = Math.max(0, livePost.likesCount || 0);
  const commentsCount = Math.max(0, livePost.commentsCount || 0);
  const viewsCount = (livePost as any).viewsCount || Math.max(1, likesCount);
  const [showHeartBurst, setShowHeartBurst] = useState<boolean>(false);
  const isSaved = savedPostIds.includes(livePost.id);
  const isFollowingAuthor = followingIds.includes(livePost.authorId);
  const isOwnPost = currentUser?.uid === livePost.authorId;

  const liveAuthor = allAccounts.find((a) => a.uid === livePost.authorId);
  const displayAuthorPhoto = liveAuthor?.photoURL || livePost.authorPhotoURL;
  const displayAuthorUsername = liveAuthor?.username || livePost.authorUsername;
  const displayAuthorIsVerified = liveAuthor?.isVerified ?? livePost.authorIsVerified;
  const displayAuthorHasGoldCrown = liveAuthor?.hasGoldCrown ?? livePost.authorHasGoldCrown;
  const displayAuthorRingStyle = liveAuthor?.hologramRingStyle;

  const lastTapRef = useRef<number>(0);

  const handleLikeClick = async () => {
    if (!currentUser) {
      onRequireAuth?.('পোস্টে লাইক দিতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
      return;
    }
    const targetState = !isLiked;
    if (targetState) {
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
    }
    setLivePost((prev) => ({
      ...prev,
      likesCount: Math.max(0, (prev.likesCount || 0) + (targetState ? 1 : -1)),
    }));
    onLikeToggle?.(livePost.id, targetState);
    try {
      await toggleLikePost(livePost.id, livePost.authorId, livePost.coverImageUrl || livePost.imageUrl);
    } catch {
      setLivePost((prev) => ({
        ...prev,
        likesCount: Math.max(0, (prev.likesCount || 0) + (targetState ? -1 : 1)),
      }));
    }
  };

  const handleMediaTap = async () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (!currentUser) {
        onRequireAuth?.('পোস্টে লাইক দিতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
        return;
      }
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
      if (!isLiked) {
        setLivePost((prev) => ({
          ...prev,
          likesCount: Math.max(0, (prev.likesCount || 0) + 1),
        }));
        onLikeToggle?.(livePost.id, true);
        try {
          await toggleLikePost(livePost.id, livePost.authorId, livePost.coverImageUrl || livePost.imageUrl);
        } catch {
          setLivePost((prev) => ({
            ...prev,
            likesCount: Math.max(0, (prev.likesCount || 0) - 1),
          }));
        }
      }
    } else if (currentSlide?.type === 'video' && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(() => {});
        audioRef.current?.play().catch(() => {});
        setIsVideoPaused(false);
      } else {
        videoRef.current.pause();
        audioRef.current?.pause();
        setIsVideoPaused(true);
      }
    }
    lastTapRef.current = now;
  };

  const renderFormattedCaption = (text?: string) => {
    if (!text) return null;
    const words = (text || '').split(/(\s+)/);
    return words.map((word, idx) => {
      if (word && word.startsWith('#') && word.length > 1) {
        return (
          <span
            key={`hashtag-${idx}-${word}`}
            onClick={() => onTagClick?.(word.slice(1))}
            className="text-sky-600 dark:text-sky-400 font-medium cursor-pointer hover:underline"
          >
            {word}
          </span>
        );
      }
      if (word && word.startsWith('@') && word.length > 1) {
        const cleanHandle = word.slice(1).replace(/[.,!?;:)'"]+$/, '');
        const matchedAccount = cleanHandle
          ? allAccounts.find((a) => a.username?.toLowerCase().trim() === cleanHandle.toLowerCase())
          : undefined;
        return (
          <span
            key={`mention-${idx}-${word}`}
            onClick={() => {
              if (matchedAccount) {
                onViewProfile(matchedAccount.uid);
              } else if (cleanHandle) {
                onTagClick?.(cleanHandle);
              }
            }}
            className="text-sky-600 dark:text-sky-400 font-medium cursor-pointer hover:underline"
          >
            {word}
          </span>
        );
      }
      return <React.Fragment key={`text-${idx}`}>{word}</React.Fragment>;
    });
  };

  const formatTimeAgo = (dateInput: any) => {
    if (!dateInput) return 'Just now';
    const date = dateInput.toDate ? dateInput.toDate() : new Date(dateInput);
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const aspectClass =
    livePost.aspectRatio === '4:5'
      ? 'aspect-[4/5]'
      : livePost.aspectRatio === '16:9'
      ? 'aspect-[16/9]'
      : 'aspect-square';

  return (
    <article id={`post-card-${livePost.id}`} className="w-full border-b border-neutral-100 dark:border-neutral-900 pb-2.5 bg-white dark:bg-black select-none">
      {/* 1. Post Header */}
      <div className="w-full px-2.5 py-2 flex items-center justify-between">
        <div
          onClick={() => onViewProfile(livePost.authorId)}
          className="flex items-center space-x-2 cursor-pointer flex-1 min-w-0"
        >
          <Avatar
            src={displayAuthorPhoto}
            alt={displayAuthorUsername}
            size="sm"
            hasGoldCrown={displayAuthorHasGoldCrown}
            hologramRingStyle={displayAuthorRingStyle}
          />
          <div className="flex flex-col min-w-0">
            <div className="flex items-center space-x-1">
              <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 truncate">
                {displayAuthorUsername}
              </span>
              {displayAuthorIsVerified && <VerifiedBadge size={12} />}
              {displayAuthorHasGoldCrown && <GoldCrownBadge size={13} />}
              <OwnerBadge user={liveAuthor} size="xs" />
              {!isOwnPost && !isFollowingAuthor && (
                <>
                  <span className="text-neutral-400 text-xs">•</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!currentUser) {
                        onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন');
                        return;
                      }
                      toggleFollow(livePost.authorId);
                    }}
                    className="text-xs font-semibold text-sky-500 hover:text-sky-600 active:opacity-75 cursor-pointer"
                  >
                    Follow
                  </button>
                </>
              )}
            </div>
            {livePost.location && (
              <span className="text-[9px] text-neutral-500 dark:text-neutral-400 truncate flex items-center">
                <MapPin size={8} className="mr-0.5 inline shrink-0" />
                {livePost.location}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {livePost.audience === 'close_friends' && (
            <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10px] flex items-center space-x-1">
              <Star size={10} className="fill-emerald-500 text-emerald-500" />
              <span>Close Friends</span>
            </span>
          )}
          {livePost.audience === 'private' && (
            <span className="text-amber-600 dark:text-amber-400 font-bold text-[10px] flex items-center space-x-1">
              <Lock size={10} className="text-amber-500" />
              <span>Private</span>
            </span>
          )}
          <button
            onClick={() => onOpenOptions(livePost)}
            className="p-1 rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90"
            aria-label="Post Options"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>

      {/* 2. Carousel / Video / Photo Content */}
      <div
        onClick={handleMediaTap}
        className={`w-full relative overflow-hidden ${
          currentSlide?.type === 'video' ? 'bg-black' : 'bg-neutral-100 dark:bg-neutral-950'
        } flex items-center justify-center cursor-pointer ${aspectClass}`}
      >
        {currentSlide?.type === 'video' ? (
          <>
            <video
              ref={videoRef}
              key={currentSlide.url}
              src={currentSlide.url}
              poster={currentSlide.coverImageUrl || livePost.coverImageUrl || livePost.imageUrl}
              autoPlay
              loop
              muted={isMuted || Boolean(livePost.audioUrl && livePost.muteOriginalAudio !== false)}
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  setIsVideoLandscape(v.videoWidth > v.videoHeight * 1.05);
                }
              }}
              onTimeUpdate={() => {
                const v = videoRef.current;
                if (!v) return;
                const start = currentSlide.trimStart || 0;
                const end = currentSlide.trimEnd && currentSlide.trimEnd > start ? currentSlide.trimEnd : 0;
                if (end > 0 && v.currentTime >= end) {
                  v.currentTime = start;
                }
              }}
              className={`w-full h-full bg-black ${isVideoLandscape ? 'object-contain' : 'object-cover'}`}
            />
            {livePost.audioUrl && (
              <audio
                ref={audioRef}
                src={livePost.audioUrl}
                autoPlay
                loop
                muted={isMuted}
              />
            )}
            {livePost.audioTitle && (
              <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/60 text-white text-[10px] font-semibold backdrop-blur-sm flex items-center space-x-1 max-w-[68%]">
                <Music size={10} className="shrink-0" />
                <span className="truncate">{livePost.audioTitle}</span>
              </div>
            )}
            {isVideoPaused && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Play size={22} className="text-white fill-white ml-0.5" />
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsMuted((m) => !m);
              }}
              className="absolute bottom-3 right-3 z-20 p-1.5 rounded-full bg-black/60 text-white backdrop-blur-sm"
              aria-label="Toggle Mute"
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </>
        ) : (
          <img
            src={currentSlide?.url || livePost.imageUrl}
            alt={livePost.caption || 'Social City post'}
            className={`w-full h-full object-cover select-none pointer-events-none ${
              livePost.filter ? FILTER_CLASSES[livePost.filter] || '' : ''
            }`}
            loading="lazy"
          />
        )}

        {/* Carousel Slide Counter & Navigation Arrows */}
        {mediaSlides.length > 1 && (
          <>
            <div className="absolute top-3 right-3 z-20 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
              {slideIndex + 1}/{mediaSlides.length}
            </div>
            {slideIndex > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((i) => Math.max(0, i - 1));
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/60 text-white"
              >
                <ChevronLeft size={16} />
              </button>
            )}
            {slideIndex < mediaSlides.length - 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex((i) => Math.min(mediaSlides.length - 1, i + 1));
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 z-20 p-1.5 rounded-full bg-black/60 text-white"
              >
                <ChevronRight size={16} />
              </button>
            )}
          </>
        )}

        <AnimatePresence>
          {showHeartBurst && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0, 1.2, 1], opacity: [0, 1, 0.9] }}
              exit={{ scale: 1.3, opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
            >
              <Heart
                size={76}
                className="fill-rose-500 text-rose-500 filter drop-shadow-[0_4px_16px_rgba(244,63,94,0.6)]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Carousel Pagination Dots */}
      {mediaSlides.length > 1 && (
        <div className="flex items-center justify-center space-x-1 pt-2">
          {mediaSlides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIndex(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === slideIndex ? 'w-3 bg-sky-500' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
              }`}
            />
          ))}
        </div>
      )}

      {/* 3. Action Buttons Row */}
      <div className="w-full px-2.5 pt-2 pb-0.5 flex items-center justify-between text-neutral-800 dark:text-neutral-200">
        <div className="flex items-center space-x-3.5">
          <button
            onClick={handleLikeClick}
            className="active:scale-75 transition-transform p-0.5 cursor-pointer"
            aria-label="Like Post"
          >
            <motion.div
              key={isLiked ? 'liked' : 'unliked'}
              initial={{ scale: 0.85 }}
              animate={{ scale: [0.85, 1.25, 0.95, 1] }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
            >
              <Heart
                size={21}
                className={`transition-colors duration-150 ${
                  isLiked
                    ? 'fill-rose-500 text-rose-500 stroke-rose-500'
                    : 'stroke-[1.8] hover:text-neutral-600'
                }`}
              />
            </motion.div>
          </button>

          {!livePost.hideComments ? (
            <button
              onClick={() => onOpenComments(livePost)}
              className="active:scale-80 transition-transform p-0.5 cursor-pointer"
              aria-label="Comment"
            >
              <MessageCircle size={21} className="stroke-[1.8] -rotate-6 hover:text-neutral-600" />
            </button>
          ) : (
            <span title="Comments are turned off" className="p-0.5 text-neutral-400 dark:text-neutral-600 cursor-not-allowed">
              <MessageSquareOff size={19} className="stroke-[1.5]" />
            </span>
          )}

          {livePost.allowSharing !== false && (
            <button
              onClick={() => onOpenShare(livePost)}
              className="active:scale-80 transition-transform p-0.5 cursor-pointer"
              aria-label="Share"
            >
              <Send size={19} className="stroke-[1.8] -rotate-12 hover:text-neutral-600" />
            </button>
          )}
        </div>

        <button
          onClick={() => {
            if (!currentUser) {
              onRequireAuth?.('পোস্ট সেভ করতে অনুগ্রহ করে লগইন করুন');
              return;
            }
            toggleSavePost(livePost.id);
          }}
          className="active:scale-80 transition-transform p-0.5 cursor-pointer"
          aria-label="Save Post"
        >
          <Bookmark
            size={21}
            className={`transition-colors ${
              isSaved
                ? 'fill-neutral-900 dark:fill-white text-neutral-900 dark:text-white stroke-[2]'
                : 'stroke-[1.8] hover:text-neutral-600'
            }`}
          />
        </button>
      </div>

      {/* 4. Likes & Views Count */}
      <div className="w-full px-2.5 pt-1 flex items-center justify-between">
        <span className="font-bold text-xs text-neutral-900 dark:text-neutral-100">
          {livePost.hideLikesCount && !isOwnPost
            ? likesCount > 0
              ? 'Liked by others'
              : '0 likes'
            : `${formatPostLikes(likesCount)} likes`}
        </span>

        <div className="flex items-center space-x-1 text-[10px] text-neutral-500 dark:text-neutral-400">
          <span className="flex items-center space-x-1">
            <Eye size={11} className="text-neutral-400 dark:text-neutral-500" />
            <span className="font-medium">{viewsCount.toLocaleString()} views</span>
          </span>
        </div>
      </div>

      {/* 5. Title & Caption */}
      {(livePost.title || livePost.caption) && (
        <div className="w-full px-2.5 pt-1 text-xs text-neutral-900 dark:text-neutral-100 leading-snug space-y-0.5">
          {livePost.title && (
            <p className="font-extrabold text-[13px] text-neutral-950 dark:text-white leading-tight">
              {livePost.title}
            </p>
          )}
          {livePost.caption && (
            <div>
              <span
                onClick={() => onViewProfile(livePost.authorId)}
                className="font-bold mr-1.5 cursor-pointer hover:underline"
              >
                {displayAuthorUsername}
              </span>
              <span>{renderFormattedCaption(livePost.caption)}</span>
            </div>
          )}
        </div>
      )}

      {/* 6. Comments link */}
      <div className="w-full px-2.5 pt-1">
        {livePost.hideComments ? (
          <span className="text-[10px] text-neutral-400 italic">Comments are turned off for this post</span>
        ) : (
          <button
            onClick={() => onOpenComments(livePost)}
            className="text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
          >
            {commentsCount > 0 ? `View all ${commentsCount} comments` : 'Add a comment...'}
          </button>
        )}
      </div>

      {/* 7. Timestamp */}
      <div className="w-full px-2.5 pt-0.5">
        <time className="text-[9px] tracking-wider uppercase text-neutral-400 dark:text-neutral-500 font-medium">
          {formatTimeAgo(livePost.createdAt)}
        </time>
      </div>
    </article>
  );
};
