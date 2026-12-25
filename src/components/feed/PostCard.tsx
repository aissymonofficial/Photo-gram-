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
  Loader2,
  RotateCcw,
  ExternalLink,
  Repeat2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Post, TelegramMediaItem } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { OwnerBadge } from '../common/OwnerBadge';
import { ReelsIcon } from '../common/ReelsIcon';
import { useAuth } from '../../context/AuthContext';
import { useFeedPlayback } from '../../context/FeedPlaybackContext';
import { db } from '../../firebase/config';
import { doc, onSnapshot } from 'firebase/firestore';
import { formatPostLikes, formatExactCount, getLogicalPostViews } from '../../utils/metricUtils';
import { parseFirestoreDate, resolveStableCreatedAt } from '../../utils/firestoreUtils';
import { FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { recordPostView } from '../../utils/viewTracker';
import { getCachedVideoBlobUrl, evictCachedVideoBlobUrl, subscribeVideoPreloaded, warmMediaOnServer } from '../../utils/videoPreloadCache';
import { hasActiveMediaUploads } from '../../utils/telegramMedia';
import { SmartMediaImage } from '../common/SmartMediaImage';
import { isImageLikeUrl, getPostImageThumb } from '../../utils/mediaUrl';
import { MediaOverlaysLayer } from '../create/MediaOverlaysLayer';
import { getRepostedPostIds, toggleRepostPost } from '../../utils/reelActions';
import { formatMoney } from '../../utils/boostPricing';

interface PostCardProps {
  post: Post;
  forceActive?: boolean;
  externalPaused?: boolean;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onOpenOptions: (post: Post) => void;
  onOpenReel?: (post: Post) => void;
  onOpenBoost?: (post: Post) => void;
  boostStartingPrice?: number | null;
  boostCurrency?: 'BDT' | 'USD';
  hasActiveBoost?: boolean;
  onViewProfile: (userId: string) => void;
  onLikeToggle?: (postId: string, isLiked: boolean) => void;
  onTagClick?: (tag: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  forceActive = false,
  externalPaused = false,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onOpenReel,
  onOpenBoost,
  boostStartingPrice,
  boostCurrency = 'BDT',
  hasActiveBoost = false,
  onViewProfile,
  onLikeToggle,
  onTagClick,
  onRequireAuth,
}) => {
  const { currentUser, savedPostIds, toggleSavePost, followingIds, toggleFollow, allAccounts, likedPostIds, toggleLikePost } = useAuth();
  const { activePostId, isSuspended, isMuted, toggleMute, reportVisibility, unregisterCard, requestManualPlay } = useFeedPlayback();

  const [livePost, setLivePost] = useState<Post>(post);
  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [isVideoPaused, setIsVideoPaused] = useState<boolean>(false);
  const [manualPaused, setManualPaused] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [showExactMetric, setShowExactMetric] = useState<'likes' | 'views' | null>(null);
  const [currentVideoSec, setCurrentVideoSec] = useState<number>(0);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(forceActive);
  const cardRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const autoRetryCountRef = useRef<number>(0);
  const needsPlayRetryRef = useRef<boolean>(false);
  const retryTimerRef = useRef<number | null>(null);
  const resumeTimeRef = useRef<number>(0);
  const lastAdvanceAtRef = useRef<number>(Date.now());
  const lastTimeRef = useRef<number>(0);
  const lastBufferedEndRef = useRef<number>(0);
  const bufferingTimerRef = useRef<number | null>(null);
  const isWaitingForCushionRef = useRef<boolean>(false);
  const cushionTimeoutRef = useRef<number | null>(null);

  const getAheadBufferSec = (v: HTMLVideoElement | null): number => {
    if (!v || !v.buffered || v.buffered.length === 0) return 0;
    const t = v.currentTime || 0;
    for (let i = 0; i < v.buffered.length; i++) {
      const start = v.buffered.start(i);
      const end = v.buffered.end(i);
      if (t >= start - 0.5 && t <= end + 0.1) {
        return Math.max(0, end - t);
      }
    }
    return 0;
  };

  const clearCushionWait = () => {
    isWaitingForCushionRef.current = false;
    if (cushionTimeoutRef.current) {
      window.clearTimeout(cushionTimeoutRef.current);
      cushionTimeoutRef.current = null;
    }
  };

  const clearBufferingIndicator = () => {
    if (bufferingTimerRef.current) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
    setIsBuffering(false);
  };

  const scheduleBufferingIndicator = () => {
    if (bufferingTimerRef.current) return;
    bufferingTimerRef.current = window.setTimeout(() => {
      bufferingTimerRef.current = null;
      const v = videoRef.current;
      if (v && v.readyState < 3 && !v.paused) {
        setIsBuffering(true);
      }
    }, 650);
  };

  useEffect(() => {
    setLivePost(post);
  }, [post]);

  useEffect(() => {
    setSlideIndex(0);
    setManualPaused(false);
    clearCushionWait();
    clearBufferingIndicator();
    setVideoError(false);
    setShowExactMetric(null);
    setCurrentVideoSec(0);
    autoRetryCountRef.current = 0;
    needsPlayRetryRef.current = false;
    if (retryTimerRef.current) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    resumeTimeRef.current = 0;
    lastBufferedEndRef.current = 0;
    return () => {
      if (bufferingTimerRef.current) {
        window.clearTimeout(bufferingTimerRef.current);
        bufferingTimerRef.current = null;
      }
      if (cushionTimeoutRef.current) {
        window.clearTimeout(cushionTimeoutRef.current);
        cushionTimeoutRef.current = null;
      }
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [post.id]);

  // Only subscribe individually in standalone detail/modal view (feed receives live updates from App.tsx)
  useEffect(() => {
    if (!forceActive || !post?.id) return;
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
              viewsCount: Math.max(0, Number(data.viewsCount ?? prev.viewsCount ?? 0) || 0),
              repostsCount: Math.max(0, Number(data.repostsCount ?? prev.repostsCount ?? 0) || 0),
              sharesCount: Math.max(0, Number(data.sharesCount ?? prev.sharesCount ?? 0) || 0),
              savesCount: Math.max(0, Number(data.savesCount ?? prev.savesCount ?? 0) || 0),
              createdAt: resolveStableCreatedAt(data.createdAt, prev.createdAt, docSnap.id),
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
  }, [forceActive, post?.id]);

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
  const hasVideoSlide = currentSlide?.type === 'video';
  const hasAudioTrack = Boolean(livePost.audioUrl);
  const hasPlayableMedia = hasVideoSlide || hasAudioTrack;
  const isThisVideoActive =
    hasVideoSlide &&
    !manualPaused &&
    !externalPaused &&
    (forceActive || (!isSuspended && activePostId === livePost.id));
  const isThisAudioOnlyActive =
    !hasVideoSlide &&
    hasAudioTrack &&
    !manualPaused &&
    !externalPaused &&
    (forceActive || (!isSuspended && activePostId === livePost.id));
  const isPlaybackAllowedRef = useRef<boolean>(false);
  isPlaybackAllowedRef.current = isThisVideoActive || isThisAudioOnlyActive;
  const shouldRenderVideoElement = isNearViewport || forceActive || isThisVideoActive;
  const effectiveMuted =
    isMuted ||
    Boolean(livePost.audioUrl && livePost.muteOriginalAudio !== false) ||
    livePost.originalAudioVolume === 0;

  const activeFilterName =
    (currentSlide?.filter && currentSlide.filter !== 'Normal'
      ? currentSlide.filter
      : livePost.filter) || 'Normal';
  const activeEnhance = Boolean(currentSlide?.enhance ?? livePost.enhance);
  const baseFilterCss =
    FILTER_CANVAS_CSS[activeFilterName] && FILTER_CANVAS_CSS[activeFilterName] !== 'none'
      ? FILTER_CANVAS_CSS[activeFilterName]
      : '';
  const composedFilterCss =
    [baseFilterCss, activeEnhance ? 'brightness(1.06) contrast(1.08) saturate(1.12)' : '']
      .filter(Boolean)
      .join(' ') || undefined;

  const activeRotation = currentSlide?.videoRotation ?? livePost.videoRotation ?? 0;
  const activeFlipX = Boolean(currentSlide?.videoFlipX ?? livePost.videoFlipX);
  const activeVideoSpeed = currentSlide?.videoSpeed ?? livePost.videoSpeed ?? 1;
  const mediaTransformCss =
    [activeRotation ? `rotate(${activeRotation}deg)` : '', activeFlipX ? 'scaleX(-1)' : '']
      .filter(Boolean)
      .join(' ') || undefined;

  const boundVideoSourceRef = useRef<string | undefined>(undefined);

  const [resolvedSlideVideoUrl, setResolvedSlideVideoUrl] = useState<string | undefined>(() => {
    boundVideoSourceRef.current = currentSlide?.type === 'video' ? currentSlide?.url : undefined;
    return currentSlide?.type === 'video' && currentSlide?.url
      ? (getCachedVideoBlobUrl(currentSlide.url) || currentSlide.url)
      : currentSlide?.url;
  });

  useEffect(() => {
    if (currentSlide?.type !== 'video' || !currentSlide?.url) {
      boundVideoSourceRef.current = undefined;
      setResolvedSlideVideoUrl(currentSlide?.url);
      return;
    }
    const url = currentSlide.url;
    const cached = retryKey === 0 ? getCachedVideoBlobUrl(url) : undefined;
    if (boundVideoSourceRef.current !== url || retryKey > 0) {
      boundVideoSourceRef.current = url;
      setResolvedSlideVideoUrl(cached || url);
    }
    if (isThisVideoActive) {
      warmMediaOnServer(url, 'high');
    } else if (isNearViewport && !hasActiveMediaUploads()) {
      warmMediaOnServer(url, 'normal');
    }
    return subscribeVideoPreloaded(url, (blobUrl) => {
      const v = videoRef.current;
      if (!isThisVideoActive && (!v || v.currentTime < 0.1)) {
        setResolvedSlideVideoUrl(blobUrl);
      }
    });
  }, [currentSlide?.type, currentSlide?.url, isThisVideoActive, isNearViewport, retryKey]);

  // Viewport margin gating so offscreen feed videos do not consume concurrent connections
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !hasVideoSlide || forceActive) {
      setIsNearViewport(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setIsNearViewport(true);
          else if (!isThisVideoActive) setIsNearViewport(false);
        }
      },
      { rootMargin: '360px 0px', threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasVideoSlide, forceActive, isThisVideoActive]);

  // Sync mute, playback rate, and volume levels directly to media elements
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = effectiveMuted;
      videoRef.current.playbackRate = activeVideoSpeed;
      videoRef.current.volume = Math.max(0, Math.min(1, livePost.originalAudioVolume ?? 1));
    }
    if (audioRef.current) {
      audioRef.current.muted = isMuted || livePost.addedAudioVolume === 0;
      audioRef.current.volume = Math.max(0, Math.min(1, livePost.addedAudioVolume ?? 1));
    }
  }, [
    effectiveMuted,
    isMuted,
    activeVideoSpeed,
    livePost.originalAudioVolume,
    livePost.addedAudioVolume,
  ]);

  // Observe card visibility for single-active-video / audio-photo feed autoplay
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !hasPlayableMedia || forceActive) {
      unregisterCard(livePost.id);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          reportVisibility(livePost.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
      },
      {
        threshold: [0, 0.2, 0.35, 0.5, 0.75, 0.9],
      }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      unregisterCard(livePost.id);
    };
  }, [livePost.id, hasPlayableMedia, forceActive, reportVisibility, unregisterCard]);

  // Unmount cleanup & global suspend listener to prevent scrolled-past or closed-tab audio bleed
  useEffect(() => {
    const pauseCardMedia = () => {
      try {
        videoRef.current?.pause();
        audioRef.current?.pause();
      } catch {}
    };
    if (!forceActive && typeof window !== 'undefined') {
      window.addEventListener('sc_pause_all_media', pauseCardMedia);
    }
    return () => {
      if (!forceActive && typeof window !== 'undefined') {
        window.removeEventListener('sc_pause_all_media', pauseCardMedia);
      }
      pauseCardMedia();
    };
  }, [forceActive]);

  // Play/pause audio track for Photo / Carousel posts that carry a Sound
  useEffect(() => {
    const a = audioRef.current;
    if (hasVideoSlide || !hasAudioTrack || !a) return;
    if (isThisAudioOnlyActive) {
      a.muted = isMuted;
      const p = a.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!isPlaybackAllowedRef.current) {
            a.pause();
          }
        }).catch((err) => {
          if (!isPlaybackAllowedRef.current) return;
          if (err?.name === 'NotAllowedError' && !a.muted) {
            a.muted = true;
            if (!isMuted) toggleMute();
            a.play()
              .then(() => {
                if (!isPlaybackAllowedRef.current) a.pause();
              })
              .catch(() => {});
          }
        });
      }
    } else {
      a.pause();
    }
  }, [hasVideoSlide, hasAudioTrack, isThisAudioOnlyActive, isMuted, livePost.audioUrl]);

  // Play/pause based strictly on single-active-video state
  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (!hasVideoSlide || !v) {
      setIsBuffering(false);
      return;
    }

    if (isThisVideoActive) {
      setVideoError(false);
      lastAdvanceAtRef.current = Date.now();
      lastTimeRef.current = v.currentTime || 0;
      const start = currentSlide.trimStart || 0;
      const rawEnd = currentSlide.trimEnd || 0;
      const vidDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      const hasCustomTrim =
        start > 0.25 || (rawEnd > start && vidDur > 0 && rawEnd < vidDur - 0.6);
      if (hasCustomTrim && (v.currentTime < start || (rawEnd > start && v.currentTime > rawEnd))) {
        try {
          v.currentTime = start;
        } catch {}
      }
      if (v.readyState < 2) {
        scheduleBufferingIndicator();
      } else {
        clearBufferingIndicator();
      }
      const p = v.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (!isPlaybackAllowedRef.current) {
            v.pause();
            a?.pause();
            return;
          }
          needsPlayRetryRef.current = false;
          setIsVideoPaused(false);
          if (v.readyState >= 3) setIsBuffering(false);
          if (a && livePost.audioUrl) {
            a.play()
              .then(() => {
                if (!isPlaybackAllowedRef.current) a.pause();
              })
              .catch(() => {});
          }
        }).catch((err) => {
          if (!isPlaybackAllowedRef.current) {
            v.pause();
            a?.pause();
            return;
          }
          if (err?.name === 'NotAllowedError' && !v.muted) {
            v.muted = true;
            if (!isMuted) toggleMute();
            v.play()
              .then(() => {
                if (!isPlaybackAllowedRef.current) {
                  v.pause();
                  a?.pause();
                  return;
                }
                needsPlayRetryRef.current = false;
                setIsVideoPaused(false);
                if (v.readyState >= 3) setIsBuffering(false);
              })
              .catch(() => {
                setIsVideoPaused(true);
                setIsBuffering(false);
              });
          } else if (err?.name === 'NotAllowedError') {
            setIsVideoPaused(true);
            setIsBuffering(false);
          } else {
            needsPlayRetryRef.current = true;
          }
        });
      }
    } else {
      clearCushionWait();
      v.pause();
      a?.pause();
      setIsVideoPaused(true);
      setIsBuffering(false);
    }
  }, [isThisVideoActive, hasVideoSlide, currentSlide?.url, currentSlide?.trimStart, currentSlide?.trimEnd, livePost.audioUrl, retryKey, shouldRenderVideoElement]);

  // Lightweight stall watchdog: detects genuine network stalls and recovers cleanly at exact timestamp
  useEffect(() => {
    if (!isThisVideoActive || isVideoPaused || videoError) return;
    lastAdvanceAtRef.current = Date.now();
    const interval = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || manualPaused || !isPlaybackAllowedRef.current) return;
      const bufferedEnd =
        v.buffered && v.buffered.length > 0 ? v.buffered.end(v.buffered.length - 1) : 0;
      const ahead = getAheadBufferSec(v);
      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
      const remaining = dur > 0 ? dur - v.currentTime : 99;

      const loopedCleanly = !v.paused && v.currentTime < lastTimeRef.current - 0.4;
      if (v.currentTime > lastTimeRef.current + 0.05 || loopedCleanly) {
        lastTimeRef.current = v.currentTime;
        lastBufferedEndRef.current = bufferedEnd;
        lastAdvanceAtRef.current = Date.now();
        clearCushionWait();
        clearBufferingIndicator();
        return;
      }

      if (v.readyState >= 3 || ahead >= 0.4 || remaining < 0.8 || (needsPlayRetryRef.current && v.readyState >= 2)) {
        lastTimeRef.current = v.currentTime;
        lastAdvanceAtRef.current = Date.now();
        clearCushionWait();
        clearBufferingIndicator();
        if (v.paused && !manualPaused && isPlaybackAllowedRef.current) {
          v.play()
            .then(() => {
              if (!isPlaybackAllowedRef.current) {
                v.pause();
                return;
              }
              needsPlayRetryRef.current = false;
            })
            .catch(() => {});
        }
        return;
      }

      if (bufferedEnd > lastBufferedEndRef.current + 0.15) {
        lastBufferedEndRef.current = bufferedEnd;
        lastAdvanceAtRef.current = Date.now();
        return;
      }

      const stalledForMs = Date.now() - lastAdvanceAtRef.current;
      if (stalledForMs >= 12000) {
        if (autoRetryCountRef.current < 2) {
          autoRetryCountRef.current += 1;
          needsPlayRetryRef.current = true;
          clearCushionWait();
          resumeTimeRef.current = v.currentTime || 0;
          lastAdvanceAtRef.current = Date.now();
          setRetryKey((k) => k + 1);
        } else {
          clearCushionWait();
          clearBufferingIndicator();
          setVideoError(true);
        }
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isThisVideoActive, isVideoPaused, videoError, manualPaused]);

  // Track post/video view only after genuine dwell (1500ms playing for video, 1000ms visible for photo)
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !livePost.id) return;
    let dwellTimer: number | null = null;
    const dwellMs = hasVideoSlide ? 1500 : 1000;
    const fireIfGenuine = () => {
      if (hasVideoSlide) {
        const v = videoRef.current;
        if (!v || v.paused || v.readyState < 2 || videoError) return;
      }
      void recordPostView(livePost.id);
    };
    if (forceActive) {
      dwellTimer = window.setTimeout(fireIfGenuine, dwellMs);
      return () => {
        if (dwellTimer) window.clearTimeout(dwellTimer);
      };
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && entry.intersectionRatio >= 0.5) {
          if (!dwellTimer) {
            dwellTimer = window.setTimeout(fireIfGenuine, dwellMs);
          }
        } else if (dwellTimer) {
          window.clearTimeout(dwellTimer);
          dwellTimer = null;
        }
      },
      { threshold: [0, 0.5] }
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      if (dwellTimer) window.clearTimeout(dwellTimer);
    };
  }, [livePost.id, forceActive, hasVideoSlide, videoError, isVideoPaused]);

  const isLiked = likedPostIds.includes(livePost.id);
  const likesCount = Math.max(0, livePost.likesCount || 0);
  const commentsCount = Math.max(0, livePost.commentsCount || 0);
  const repostsCount = Math.max(0, livePost.repostsCount || 0);
  const sharesCount = Math.max(0, livePost.sharesCount || 0);
  const savesCount = Math.max(0, livePost.savesCount || 0);
  const viewsCount = getLogicalPostViews(livePost);
  const [showHeartBurst, setShowHeartBurst] = useState<boolean>(false);
  const [isReposted, setIsReposted] = useState<boolean>(() =>
    getRepostedPostIds(currentUser?.uid).has(post.id)
  );
  const isSaved = savedPostIds.includes(livePost.id);
  const isFollowingAuthor = followingIds.includes(livePost.authorId);
  const isOwnPost = currentUser?.uid === livePost.authorId;

  useEffect(() => {
    setIsReposted(getRepostedPostIds(currentUser?.uid).has(livePost.id));
    const sync = () => setIsReposted(getRepostedPostIds(currentUser?.uid).has(livePost.id));
    window.addEventListener('sc_repost_sync', sync);
    return () => window.removeEventListener('sc_repost_sync', sync);
  }, [currentUser?.uid, livePost.id]);

  const liveAuthor = allAccounts.find((a) => a.uid === livePost.authorId);
  const displayAuthorPhoto = liveAuthor?.photoURL || livePost.authorPhotoURL;
  const displayAuthorUsername = liveAuthor?.username || livePost.authorUsername;
  const displayAuthorIsVerified = liveAuthor?.isVerified ?? livePost.authorIsVerified;
  const displayAuthorHasGoldCrown = liveAuthor?.hasGoldCrown ?? livePost.authorHasGoldCrown;
  const displayAuthorRingStyle = liveAuthor?.hologramRingStyle;

  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
    };
  }, []);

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
    setLivePost((prev) => {
      const nextLikes = Math.max(0, (prev.likesCount || 0) + (targetState ? 1 : -1));
      return {
        ...prev,
        likesCount: nextLikes,
        viewsCount: targetState ? Math.max(Number(prev.viewsCount) || 0, nextLikes) : prev.viewsCount,
      };
    });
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
    if (now - lastTapRef.current < 280) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      if (!currentUser) {
        onRequireAuth?.('পোস্টে লাইক দিতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
        return;
      }
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 900);
      if (!isLiked) {
        setLivePost((prev) => {
          const nextLikes = Math.max(0, (prev.likesCount || 0) + 1);
          return {
            ...prev,
            likesCount: nextLikes,
            viewsCount: Math.max(Number(prev.viewsCount) || 0, nextLikes),
          };
        });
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
      return;
    }

    lastTapRef.current = now;

    // On Instagram, single-tapping a Reel playing in the Home feed opens full-screen Reels directly on that Reel
    if (livePost.isReel && onOpenReel) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        if (videoRef.current && !videoRef.current.paused) {
          videoRef.current.pause();
        }
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        onOpenReel(livePost);
      }, 250);
      return;
    }

    if (currentSlide?.type === 'video' && videoRef.current) {
      if (videoRef.current.paused) {
        setManualPaused(false);
        requestManualPlay(livePost.id);
        videoRef.current.play().catch(() => {});
        audioRef.current?.play().catch(() => {});
        setIsVideoPaused(false);
      } else {
        setManualPaused(true);
        videoRef.current.pause();
        audioRef.current?.pause();
        setIsVideoPaused(true);
      }
    } else if (hasAudioTrack && audioRef.current) {
      if (audioRef.current.paused) {
        setManualPaused(false);
        requestManualPlay(livePost.id);
        audioRef.current.play().catch(() => {});
      } else {
        setManualPaused(true);
        audioRef.current.pause();
      }
    }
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
            className="text-neutral-900 dark:text-white font-bold cursor-pointer hover:underline"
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
            className="text-neutral-950 dark:text-white font-bold cursor-pointer hover:underline"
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
    const date = parseFirestoreDate(dateInput);
    const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const aspectClass =
    livePost.aspectRatio === '4:5' || livePost.aspectRatio === '9:16'
      ? 'aspect-[4/5]'
      : livePost.aspectRatio === '16:9'
      ? 'aspect-[16/9]'
      : 'aspect-square';

  return (
    <article ref={cardRef} id={`post-card-${livePost.id}`} className="w-full border-b border-neutral-200 dark:border-neutral-800 pb-2.5 bg-white dark:bg-black select-none">
      {/* 1. Post Header */}
      <div className="w-full px-2.5 py-2 flex items-center justify-between">
        <div
          onClick={() => onViewProfile(livePost.authorId)}
          className="flex items-center space-x-1.5 cursor-pointer flex-1 min-w-0"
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
              <span className="font-semibold text-xs text-black dark:text-white truncate">
                {displayAuthorUsername}
              </span>
              {displayAuthorIsVerified && <VerifiedBadge size={12} />}
              {displayAuthorHasGoldCrown && <GoldCrownBadge size={13} />}
              <OwnerBadge user={liveAuthor} size="xs" />
              {!isOwnPost && (
                <>
                  <span className="text-neutral-400 text-xs">•</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!currentUser) {
                        onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন');
                        return;
                      }
                      toggleFollow(livePost.authorId);
                    }}
                    className={`text-xs font-bold hover:opacity-75 cursor-pointer transition-colors ${
                      isFollowingAuthor
                        ? 'text-neutral-500 dark:text-neutral-400'
                        : 'text-black dark:text-white'
                    }`}
                  >
                    {isFollowingAuthor ? 'Following' : 'Follow'}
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
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 cursor-pointer"
            aria-label="Post Options"
          >
            <MoreHorizontal size={19} />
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
        {currentSlide?.type === 'video' && currentSlide.url ? (
          <>
            {!shouldRenderVideoElement ? (
              <div className="relative w-full h-full flex items-center justify-center bg-black">
                {(currentSlide.coverImageUrl || livePost.coverImageUrl || livePost.imageUrl || currentSlide.url) && (
                  <SmartMediaImage
                    src={
                      isImageLikeUrl(currentSlide.coverImageUrl)
                        ? currentSlide.coverImageUrl
                        : getPostImageThumb(livePost)
                    }
                    fallbackVideoSrc={currentSlide.url}
                    isVideo
                    alt={livePost.caption || 'Video preview'}
                    style={{ filter: composedFilterCss, transform: mediaTransformCss }}
                    className={`w-full h-full bg-black select-none pointer-events-none ${
                      (currentSlide.videoFit || livePost.videoFit) === 'cover'
                        ? 'object-cover'
                        : 'object-contain'
                    }`}
                    loading="lazy"
                  />
                )}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                    <Play size={22} className="text-white fill-white ml-0.5" />
                  </div>
                </div>
              </div>
            ) : !videoError ? (
              <video
                ref={videoRef}
                data-feed-media={forceActive ? 'modal' : 'home'}
                key={`${currentSlide.url}_${retryKey}`}
                src={resolvedSlideVideoUrl || currentSlide.url}
                poster={
                  (isImageLikeUrl(currentSlide.coverImageUrl)
                    ? currentSlide.coverImageUrl
                    : getPostImageThumb(livePost)) || undefined
                }
                loop
                muted={effectiveMuted}
                playsInline
                preload={isThisVideoActive ? 'auto' : isNearViewport ? 'metadata' : 'none'}
                onLoadedMetadata={() => {
                  const v = videoRef.current;
                  if (v) {
                    v.playbackRate = activeVideoSpeed;
                    v.volume = Math.max(0, Math.min(1, livePost.originalAudioVolume ?? 1));
                    if (resumeTimeRef.current > 0.5 && resumeTimeRef.current < (v.duration || 1e9) - 0.5) {
                      try {
                        v.currentTime = resumeTimeRef.current;
                      } catch {}
                      resumeTimeRef.current = 0;
                    }
                  }
                  clearBufferingIndicator();
                  setVideoError(false);
                }}
                onLoadedData={() => {
                  const v = videoRef.current;
                  clearBufferingIndicator();
                  setVideoError(false);
                  if (v && isPlaybackAllowedRef.current && !manualPaused && v.paused && needsPlayRetryRef.current) {
                    v.play()
                      .then(() => {
                        if (!isPlaybackAllowedRef.current) { v.pause(); return; }
                        needsPlayRetryRef.current = false;
                      })
                      .catch(() => {});
                  }
                }}
                onCanPlay={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  clearCushionWait();
                  clearBufferingIndicator();
                  setVideoError(false);
                  if (isPlaybackAllowedRef.current && !manualPaused && v.paused) {
                    v.play()
                      .then(() => {
                        if (!isPlaybackAllowedRef.current) { v.pause(); return; }
                        needsPlayRetryRef.current = false;
                      })
                      .catch(() => {});
                  }
                }}
                onCanPlayThrough={() => {
                  const v = videoRef.current;
                  clearCushionWait();
                  clearBufferingIndicator();
                  if (v && isPlaybackAllowedRef.current && !manualPaused && v.paused) {
                    v.play()
                      .then(() => {
                        if (!isPlaybackAllowedRef.current) { v.pause(); return; }
                        needsPlayRetryRef.current = false;
                      })
                      .catch(() => {});
                  }
                }}
                onProgress={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  const ahead = getAheadBufferSec(v);
                  if (v.readyState >= 3 || ahead >= 0.4) {
                    clearCushionWait();
                    clearBufferingIndicator();
                    if (isPlaybackAllowedRef.current && !manualPaused && v.paused) {
                      v.play()
                        .then(() => {
                          if (!isPlaybackAllowedRef.current) { v.pause(); return; }
                          needsPlayRetryRef.current = false;
                        })
                        .catch(() => {});
                    }
                  }
                }}
                onPlaying={() => {
                  if (!isPlaybackAllowedRef.current) {
                    videoRef.current?.pause();
                    audioRef.current?.pause();
                    return;
                  }
                  autoRetryCountRef.current = 0;
                  needsPlayRetryRef.current = false;
                  lastAdvanceAtRef.current = Date.now();
                  clearCushionWait();
                  clearBufferingIndicator();
                  setIsVideoPaused(false);
                  setVideoError(false);
                }}
                onWaiting={() => {
                  const v = videoRef.current;
                  if (!isThisVideoActive || manualPaused || !v) return;
                  if (v.readyState < 3) {
                    scheduleBufferingIndicator();
                  }
                }}
                onStalled={() => {
                  const v = videoRef.current;
                  if (isThisVideoActive && (!v || v.readyState < 3)) {
                    scheduleBufferingIndicator();
                  }
                }}
                onError={() => {
                  // Evict any bad/corrupt cached Blob URL so retry hits live `/api/media/stream/*`
                  if (currentSlide?.url) {
                    evictCachedVideoBlobUrl(currentSlide.url);
                    setResolvedSlideVideoUrl(currentSlide.url);
                  }
                  if (autoRetryCountRef.current < 2) {
                    autoRetryCountRef.current += 1;
                    needsPlayRetryRef.current = true;
                    const delayMs = 600 * autoRetryCountRef.current;
                    clearCushionWait();
                    resumeTimeRef.current = videoRef.current?.currentTime || 0;
                    scheduleBufferingIndicator();
                    if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
                    retryTimerRef.current = window.setTimeout(() => {
                      retryTimerRef.current = null;
                      setRetryKey((k) => k + 1);
                    }, delayMs);
                    return;
                  }
                  clearCushionWait();
                  clearBufferingIndicator();
                  setVideoError(true);
                }}
                onTimeUpdate={() => {
                  if (isBuffering || bufferingTimerRef.current) clearBufferingIndicator();
                  const v = videoRef.current;
                  if (!v) return;
                  lastTimeRef.current = v.currentTime;
                  lastAdvanceAtRef.current = Date.now();
                  setCurrentVideoSec(v.currentTime || 0);
                  const start = currentSlide.trimStart || 0;
                  const rawEnd = currentSlide.trimEnd || 0;
                  const vidDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
                  const hasCustomTrim =
                    start > 0.25 || (rawEnd > start && vidDur > 0 && rawEnd < vidDur - 0.6);
                  if (hasCustomTrim && rawEnd > start && v.currentTime >= rawEnd) {
                    v.currentTime = start;
                  }
                }}
                style={{ filter: composedFilterCss, transform: mediaTransformCss }}
                className={`w-full h-full bg-black ${
                  (currentSlide.videoFit || livePost.videoFit) === 'cover'
                    ? 'object-cover'
                    : 'object-contain'
                }`}
              />
            ) : (
              <div className="relative w-full h-full flex flex-col items-center justify-center bg-black/90 text-white p-4 space-y-2.5 z-20">
                {(currentSlide.coverImageUrl || livePost.coverImageUrl || livePost.imageUrl) && (
                  <img
                    src={currentSlide.coverImageUrl || livePost.coverImageUrl || livePost.imageUrl}
                    alt="Video preview"
                    className="absolute inset-0 w-full h-full object-contain opacity-30 pointer-events-none"
                  />
                )}
                <p className="relative z-10 text-xs font-semibold text-white/90">
                  ভিডিওটি লোড হতে সমস্যা হয়েছে
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    autoRetryCountRef.current = 0;
                    needsPlayRetryRef.current = true;
                    setVideoError(false);
                    setIsBuffering(true);
                    setManualPaused(false);
                    setRetryKey((k) => k + 1);
                  }}
                  className="relative z-10 px-4 py-2 rounded-full bg-white text-black text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>আবার চেষ্টা করুন</span>
                </button>
              </div>
            )}
            {isThisVideoActive && isBuffering && !isVideoPaused && !videoError && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Loader2 size={22} className="text-white animate-spin" />
                </div>
              </div>
            )}
            {isVideoPaused && !videoError && !isBuffering && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center">
                  <Play size={22} className="text-white fill-white ml-0.5" />
                </div>
              </div>
            )}
          </>
        ) : (currentSlide?.url || livePost.imageUrl || livePost.coverImageUrl) ? (
          <SmartMediaImage
            src={currentSlide?.url || livePost.imageUrl || livePost.coverImageUrl}
            fallbackVideoSrc={livePost.videoUrl}
            alt={livePost.caption || 'Social City post'}
            style={{ filter: composedFilterCss, transform: mediaTransformCss }}
            className="w-full h-full object-cover select-none pointer-events-none"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
        )}

        {livePost.audioUrl && (shouldRenderVideoElement || !hasVideoSlide) && (
          <audio
            ref={audioRef}
            data-feed-media={forceActive ? 'modal' : 'home'}
            src={livePost.audioUrl}
            loop
            muted={isMuted}
            preload={isThisVideoActive || isThisAudioOnlyActive ? 'auto' : 'none'}
          />
        )}

        {livePost.audioTitle && (
          <div className="absolute bottom-3 left-3 z-20 px-2.5 py-1 rounded-full bg-black/65 text-white text-[10px] font-semibold backdrop-blur-sm flex items-center space-x-1 max-w-[68%] pointer-events-none">
            <Music size={10} className="shrink-0" />
            <span className="truncate">{livePost.audioTitle}</span>
          </div>
        )}

        {livePost.isReel && mediaSlides.length <= 1 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenReel?.(livePost);
            }}
            className="absolute top-3 right-3 z-20 p-1.5 rounded-full bg-black/55 text-white backdrop-blur-sm hover:bg-black/75 active:scale-95 transition-all cursor-pointer"
            aria-label="Open in Reels"
            title="Watch in Reels"
          >
            <ReelsIcon active={false} size={17} />
          </button>
        )}

        {(hasVideoSlide || hasAudioTrack) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleMute();
            }}
            className="absolute bottom-3 right-3 z-20 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm cursor-pointer"
            aria-label="Toggle Mute"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        )}

        <MediaOverlaysLayer
          textOverlays={currentSlide?.textOverlays || livePost.textOverlays}
          stickerOverlays={currentSlide?.stickerOverlays || livePost.stickerOverlays}
          drawStrokes={currentSlide?.drawStrokes || livePost.drawStrokes}
          currentTimeSec={currentSlide?.type === 'video' ? currentVideoSec : undefined}
        />

        {livePost.overlayText?.trim() && (
          <div className="pointer-events-none absolute inset-x-4 bottom-12 flex justify-center z-10">
            <div className="px-3.5 py-1.5 rounded-xl bg-black/65 backdrop-blur-md border border-white/20 text-white text-xs font-extrabold text-center shadow-lg max-w-[90%] break-words">
              {livePost.overlayText}
            </div>
          </div>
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
                idx === slideIndex ? 'w-3 bg-black dark:bg-white' : 'w-1.5 bg-neutral-300 dark:bg-neutral-700'
              }`}
            />
          ))}
        </div>
      )}

      {/* 3. Action Buttons Row */}
      <div className="w-full px-1.5 pt-0.5 pb-0.5 flex items-center justify-between text-neutral-800 dark:text-neutral-200">
        <div className="flex items-center space-x-0.5">
          <button
            onClick={handleLikeClick}
            className="min-w-[34px] min-h-[34px] flex items-center justify-center active:scale-75 transition-transform cursor-pointer"
            aria-label="Like Post"
          >
            <motion.div
              key={isLiked ? 'liked' : 'unliked'}
              initial={{ scale: 0.85 }}
              animate={{ scale: [0.85, 1.25, 0.95, 1] }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
            >
              <Heart
                size={19}
                className={`transition-colors duration-150 ${
                  isLiked
                    ? 'fill-rose-500 text-rose-500 stroke-rose-500'
                    : 'stroke-[1.85] hover:text-neutral-600'
                }`}
              />
            </motion.div>
          </button>

          {!livePost.hideComments ? (
            <button
              onClick={() => onOpenComments(livePost)}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center active:scale-80 transition-transform cursor-pointer"
              aria-label="Comment"
            >
              <MessageCircle size={19} className="stroke-[1.85] -rotate-6 hover:text-neutral-600" />
            </button>
          ) : (
            <span title="Comments are turned off" className="min-w-[34px] min-h-[34px] flex items-center justify-center text-neutral-400 dark:text-neutral-600 cursor-not-allowed">
              <MessageSquareOff size={17} className="stroke-[1.5]" />
            </span>
          )}

          {!isOwnPost && (
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onRequireAuth?.('রিপোস্ট করতে অনুগ্রহ করে লগইন করুন');
                  return;
                }
                if (livePost.authorId === currentUser.uid) return;
                void toggleRepostPost(livePost.id, currentUser.uid, livePost.authorId);
              }}
              className="min-w-[34px] min-h-[34px] px-1 flex items-center justify-center active:scale-80 transition-transform cursor-pointer"
              aria-label={isReposted ? 'Remove Repost' : 'Repost'}
              title={isReposted ? 'Reposted' : 'Repost'}
            >
              <Repeat2
                size={18.5}
                className={`transition-colors ${
                  isReposted
                    ? 'text-emerald-500 stroke-[2.3]'
                    : 'stroke-[1.85] hover:text-neutral-600'
                }`}
              />
              {repostsCount > 0 && (
                <span
                  className={`ml-0.5 text-[10.5px] font-semibold tabular-nums ${
                    isReposted ? 'text-emerald-500' : 'text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {formatPostLikes(repostsCount)}
                </span>
              )}
            </button>
          )}

          {livePost.allowSharing !== false && (
            <button
              onClick={() => onOpenShare(livePost)}
              className="min-w-[34px] min-h-[34px] px-1 flex items-center justify-center active:scale-80 transition-transform cursor-pointer"
              aria-label="Share"
            >
              <Send size={17.5} className="stroke-[1.85] -rotate-12 hover:text-neutral-600" />
              {sharesCount > 0 && (
                <span className="ml-0.5 text-[10.5px] font-semibold tabular-nums text-neutral-700 dark:text-neutral-300">
                  {formatPostLikes(sharesCount)}
                </span>
              )}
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
          className="min-w-[34px] min-h-[34px] px-1 flex items-center justify-center active:scale-80 transition-transform cursor-pointer"
          aria-label="Save Post"
        >
          <Bookmark
            size={18.5}
            className={`transition-colors ${
              isSaved
                ? 'fill-neutral-900 dark:fill-white text-neutral-900 dark:text-white stroke-[2]'
                : 'stroke-[1.85] hover:text-neutral-600'
            }`}
          />
          {savesCount > 0 && (
            <span className="ml-0.5 text-[10.5px] font-semibold tabular-nums text-neutral-700 dark:text-neutral-300">
              {formatPostLikes(savesCount)}
            </span>
          )}
        </button>
      </div>

      {/* 4. Likes & Views Count */}
      <div className="w-full px-3 pt-1 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (!livePost.hideLikesCount || isOwnPost) {
              setShowExactMetric((prev) => (prev === 'likes' ? null : 'likes'));
            }
          }}
          title={formatExactCount(likesCount)}
          className="font-bold text-xs text-black dark:text-white tabular-nums cursor-pointer text-left"
        >
          {livePost.hideLikesCount && !isOwnPost
            ? likesCount > 0
              ? 'Liked by others'
              : '0 likes'
            : `${showExactMetric === 'likes' ? formatExactCount(likesCount) : formatPostLikes(likesCount)} likes`}
        </button>

        <div className="flex items-center space-x-1 text-[10px] text-neutral-500 dark:text-neutral-400">
          <button
            type="button"
            onClick={() => setShowExactMetric((prev) => (prev === 'views' ? null : 'views'))}
            title={formatExactCount(viewsCount)}
            className="flex items-center space-x-1 tabular-nums cursor-pointer"
          >
            <Eye size={11} className="text-neutral-400 dark:text-neutral-500" />
            <span className="font-medium">
              {showExactMetric === 'views' ? formatExactCount(viewsCount) : formatPostLikes(viewsCount)} views
            </span>
          </button>
        </div>
      </div>

      {/* 5. Title, Remix & Caption */}
      {(livePost.title || livePost.caption || livePost.remixedFrom?.authorUsername || livePost.externalLink || livePost.contentDisclosure?.isPromotional || livePost.contentDisclosure?.isAiGenerated) && (
        <div className="w-full px-2.5 pt-1 text-xs text-neutral-900 dark:text-neutral-100 leading-snug space-y-0.5">
          {livePost.remixedFrom?.authorUsername && (
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
              <Sparkles size={11} />
              <span>Remix with @{livePost.remixedFrom.authorUsername}</span>
            </div>
          )}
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
          {(livePost.contentDisclosure?.isPromotional || livePost.contentDisclosure?.isAiGenerated || (livePost.externalLink && /^https?:\/\//i.test(livePost.externalLink))) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-neutral-500 dark:text-neutral-400 pt-0.5">
              {livePost.contentDisclosure?.isPromotional && <span>Promotional content</span>}
              {livePost.contentDisclosure?.isAiGenerated && <span>AI-generated</span>}
              {livePost.externalLink && /^https?:\/\//i.test(livePost.externalLink) && (
                <a
                  href={livePost.externalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-white underline underline-offset-2"
                >
                  <ExternalLink size={11} className="shrink-0" />
                  <span>{livePost.externalLinkTitle || 'Learn more'}</span>
                </a>
              )}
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
            {commentsCount > 0 ? `View all ${formatPostLikes(commentsCount)} comments` : 'Add a comment...'}
          </button>
        )}
      </div>

      {/* 7. Timestamp */}
      <div className="w-full px-2.5 pt-0.5 flex items-center justify-between gap-2">
        <time className="text-[9px] tracking-wider uppercase text-neutral-400 dark:text-neutral-500 font-medium">
          {formatTimeAgo(livePost.createdAt)}
        </time>
      </div>

      {/* 8. Conditional Compact Boost Prompt Below Newly Published Eligible Own Video */}
      {(() => {
        if (!isOwnPost || !onOpenBoost || hasActiveBoost) return null;
        const isEligibleVideo = Boolean(livePost.isReel || livePost.mediaType === 'video' || livePost.videoUrl);
        if (!isEligibleVideo) return null;
        if (livePost.audience === 'private' || livePost.audience === 'close_friends') return null;
        const createdMs = parseFirestoreDate(livePost.createdAt).getTime();
        const isRecentlyPublished =
          Number.isFinite(createdMs) && Date.now() - createdMs <= 7 * 24 * 60 * 60 * 1000;
        if (!isRecentlyPublished) return null;
        if (!boostStartingPrice || boostStartingPrice <= 0) return null;

        return (
          <div className="mx-2.5 mt-2 px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white flex items-center justify-center shrink-0">
                <TrendingUp size={13} />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-neutral-900 dark:text-white block truncate">
                  Boost this video
                </span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block truncate">
                  From {formatMoney(boostStartingPrice, boostCurrency)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenBoost(livePost)}
              className="px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-[11px] font-extrabold shrink-0 cursor-pointer active:scale-95 transition-transform"
            >
              Boost
            </button>
          </div>
        );
      })()}
    </article>
  );
};
