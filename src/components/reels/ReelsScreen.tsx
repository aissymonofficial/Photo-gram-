import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Heart,
  MessageCircle,
  Bookmark,
  MoreVertical,
  Music,
  Volume2,
  VolumeX,
  Send,
  Repeat2,
  Disc3,
  Plus,
  Play,
  Pause,
  Loader2,
  RotateCcw,
  MapPin,
  ExternalLink,
  Captions,
  FastForward,
  Maximize2,
  Minimize2,
  EyeOff,
  PlusCircle,
  Link2,
  Check,
  SlidersHorizontal,
  X,
  ChevronRight,
  ScrollText,
  Sparkles,
  Download,
  Video,
  Share2,
  TrendingUp,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { Post, Story, UserProfile } from '../../types';
import { db } from '../../firebase/config';
import { collection, query, where, limit, onSnapshot, doc, updateDoc, increment } from 'firebase/firestore';
import { formatPostLikes, getLogicalPostViews } from '../../utils/metricUtils';
import { canViewPost } from '../../utils/postVisibility';
import { useFeedPlayback } from '../../context/FeedPlaybackContext';
import { parseFirestoreDate, resolveStableCreatedAt } from '../../utils/firestoreUtils';
import { FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { recordPostView } from '../../utils/viewTracker';
import {
  getCachedVideoBlobUrl,
  evictCachedVideoBlobUrl,
  subscribeVideoPreloaded,
  prefetchVideoSequential,
} from '../../utils/videoPreloadCache';
import { getPostImageThumb } from '../../utils/mediaUrl';
import { hasActiveMediaUploads } from '../../utils/telegramMedia';
import { MediaOverlaysLayer } from '../create/MediaOverlaysLayer';
import {
  addPostToStory,
  getAudioTrackKey,
  getHiddenReelIds,
  getRepostedPostIds,
  getSavedAudioKeys,
  hidePostFromFeed,
  toggleRepostPost,
  toggleSaveAudioKey,
} from '../../utils/reelActions';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { safeLocalStorageSet } from '../../utils/safeStorage';
import { downloadPostMedia } from '../../utils/mediaDownload';
import { useBackHandler } from '../../utils/backStack';
import { formatMoney } from '../../utils/boostPricing';

interface ReelsScreenProps {
  initialReelId?: string | null;
  onConsumedInitialReelId?: () => void;
  onOpenComments?: (post: Post) => void;
  onOpenShare?: (post: Post) => void;
  onOpenOptions?: (post: Post) => void;
  onOpenBoost?: (post: Post) => void;
  boostStartingPrice?: number | null;
  boostCurrency?: 'BDT' | 'USD';
  activeBoostedPostIds?: Set<string>;
  onViewProfile?: (userId: string) => void;
  onTagClick?: (tag: string) => void;
  onCreateReel?: () => void;
  onUseAudio?: (audio: {
    url?: string;
    title: string;
    authorUsername: string;
    sourcePostId: string;
  }) => void;
  onRemixReel?: (reel: Post) => void;
  onStoryCreated?: (story: Story) => void;
  onRequireAuth?: (message?: string) => void;
}

const isVideoOrReelPost = (p: Post): boolean =>
  Boolean(
    p.isReel ||
      p.mediaType === 'video' ||
      p.videoUrl ||
      p.mediaItems?.some((m) => m.type === 'video')
  );

function formatSecShort(sec: number): string {
  const safe = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface ReelSlideProps {
  reel: Post;
  index: number;
  isActive: boolean;
  isNextSlide: boolean;
  isPlaybackSuspended: boolean;
  shouldMountVideo: boolean;
  isMuted: boolean;
  playbackRate: number;
  autoScrollEnabled: boolean;
  captionsEnabled: boolean;
  isCleanMode: boolean;
  liveAuthor?: UserProfile;
  allAccounts: UserProfile[];
  isLiked: boolean;
  isSaved: boolean;
  isReposted: boolean;
  isFollowing: boolean;
  currentUserId?: string;
  onAutoMute: () => void;
  onToggleMute: () => void;
  onToggleLike: (reel: Post) => void;
  onDoubleTapLike: (reel: Post) => void;
  onToggleRepost: (reel: Post) => void;
  onToggleFollow: (authorId: string) => void;
  onToggleSave: (reelId: string) => void;
  onOpenComments?: (post: Post) => void;
  onOpenShare?: (post: Post) => void;
  onOpenBoost?: (post: Post) => void;
  boostStartingPrice?: number | null;
  boostCurrency?: 'BDT' | 'USD';
  hasActiveBoost?: boolean;
  onOpenReelSheet: (post: Post) => void;
  onOpenAudioSheet: (post: Post) => void;
  onExitCleanMode: () => void;
  onVideoEndedAutoScroll: () => void;
  onViewProfile?: (userId: string) => void;
  onTagClick?: (tag: string) => void;
  onRequireAuth?: (message?: string) => void;
  onActiveReady?: () => void;
}

const ReelSlide: React.FC<ReelSlideProps> = ({
  reel,
  index,
  isActive,
  isNextSlide,
  isPlaybackSuspended,
  shouldMountVideo,
  isMuted,
  playbackRate,
  autoScrollEnabled,
  captionsEnabled,
  isCleanMode,
  liveAuthor,
  allAccounts,
  isLiked,
  isSaved,
  isReposted,
  isFollowing,
  currentUserId,
  onAutoMute,
  onToggleMute,
  onToggleLike,
  onDoubleTapLike,
  onToggleRepost,
  onToggleFollow,
  onToggleSave,
  onOpenComments,
  onOpenShare,
  onOpenBoost,
  boostStartingPrice,
  boostCurrency = 'BDT',
  hasActiveBoost = false,
  onOpenReelSheet,
  onOpenAudioSheet,
  onExitCleanMode,
  onVideoEndedAutoScroll,
  onViewProfile,
  onTagClick,
  onRequireAuth,
  onActiveReady,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastTapRef = useRef<number>(0);
  const singleTapTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const muteHudTimerRef = useRef<number | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(reel.duration || 0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [showMutePill, setShowMutePill] = useState(false);
  const [isEdgeFastForward, setIsEdgeFastForward] = useState(false);
  const edgeFastForwardActiveRef = useRef<boolean>(false);
  const [retryKey, setRetryKey] = useState(0);

  const autoRetryCountRef = useRef(0);
  const needsPlayRetryRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const resumeTimeRef = useRef(0);
  const lastAdvanceAtRef = useRef(Date.now());
  const lastTimeRef = useRef(0);
  const lastBufferedEndRef = useRef(0);
  const bufferingTimerRef = useRef<number | null>(null);
  const isWaitingForCushionRef = useRef(false);
  const cushionTimeoutRef = useRef<number | null>(null);
  const activeReadyNotifiedRef = useRef(false);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const shouldPlayRef = useRef(false);
  shouldPlayRef.current = isActive && !isPlaybackSuspended && !isPaused;

  const activeVideoSrc =
    reel.videoUrl ||
    reel.mediaItems?.find((m) => m.type === 'video')?.url ||
    undefined;
  const activeAudioSrc = reel.audioUrl || undefined;
  const shouldMuteVideo =
    isMuted ||
    Boolean(activeAudioSrc && reel.muteOriginalAudio !== false) ||
    reel.originalAudioVolume === 0;
  const posterSrc = getPostImageThumb(reel) || undefined;
  const effectiveSpeed = isEdgeFastForward ? 2 : playbackRate * (reel.videoSpeed || 1);
  const originalVolume =
    typeof reel.originalAudioVolume === 'number'
      ? Math.max(0, Math.min(1, reel.originalAudioVolume))
      : 1;
  const addedVolume =
    typeof reel.addedAudioVolume === 'number'
      ? Math.max(0, Math.min(1, reel.addedAudioVolume))
      : 1;

  const baseCssFilter =
    reel.filter && FILTER_CANVAS_CSS[reel.filter] && FILTER_CANVAS_CSS[reel.filter] !== 'none'
      ? FILTER_CANVAS_CSS[reel.filter]
      : '';
  const enhanceCssFilter = reel.enhance ? 'brightness(1.06) contrast(1.08) saturate(1.12)' : '';
  const combinedCssFilter = [baseCssFilter, enhanceCssFilter].filter(Boolean).join(' ') || undefined;
  const mediaTransformParts: string[] = [];
  if (reel.videoRotation) mediaTransformParts.push(`rotate(${reel.videoRotation}deg)`);
  if (reel.videoFlipX) mediaTransformParts.push('scaleX(-1)');
  const combinedMediaTransform = mediaTransformParts.length > 0 ? mediaTransformParts.join(' ') : undefined;
  const mediaInlineStyle: React.CSSProperties | undefined =
    combinedCssFilter || combinedMediaTransform
      ? {
          ...(combinedCssFilter ? { filter: combinedCssFilter } : {}),
          ...(combinedMediaTransform ? { transform: combinedMediaTransform } : {}),
        }
      : undefined;

  const boundSourceUrlRef = useRef<string | undefined>(undefined);

  const [resolvedVideoSrc, setResolvedVideoSrc] = useState<string | undefined>(() => {
    boundSourceUrlRef.current = activeVideoSrc;
    return activeVideoSrc ? getCachedVideoBlobUrl(activeVideoSrc) || activeVideoSrc : undefined;
  });

  // Lock src per activeVideoSrc/retryKey so pause/resume or late prefetch never reloads a playing <video>
  useEffect(() => {
    if (!activeVideoSrc) {
      boundSourceUrlRef.current = undefined;
      setResolvedVideoSrc(undefined);
      return;
    }
    const cached = retryKey === 0 ? getCachedVideoBlobUrl(activeVideoSrc) : undefined;
    if (boundSourceUrlRef.current !== activeVideoSrc || retryKey > 0) {
      boundSourceUrlRef.current = activeVideoSrc;
      setResolvedVideoSrc(cached || activeVideoSrc);
    }
    return subscribeVideoPreloaded(activeVideoSrc, (blobUrl) => {
      const v = videoRef.current;
      if (!isActive && (!v || v.currentTime < 0.1)) {
        setResolvedVideoSrc(blobUrl);
      }
    });
  }, [activeVideoSrc, retryKey, isActive]);

  const notifyActiveReady = useCallback(() => {
    if (isActive && !activeReadyNotifiedRef.current) {
      activeReadyNotifiedRef.current = true;
      onActiveReady?.();
    }
  }, [isActive, onActiveReady]);

  const getAheadBufferSec = useCallback((v: HTMLVideoElement | null): number => {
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
  }, []);

  const clearCushionWait = useCallback(() => {
    isWaitingForCushionRef.current = false;
    if (cushionTimeoutRef.current) {
      window.clearTimeout(cushionTimeoutRef.current);
      cushionTimeoutRef.current = null;
    }
  }, []);

  const clearBufferingIndicator = useCallback(() => {
    if (bufferingTimerRef.current) {
      window.clearTimeout(bufferingTimerRef.current);
      bufferingTimerRef.current = null;
    }
    setIsBuffering(false);
  }, []);

  const scheduleBufferingIndicator = useCallback(() => {
    if (bufferingTimerRef.current) return;
    bufferingTimerRef.current = window.setTimeout(() => {
      bufferingTimerRef.current = null;
      const v = videoRef.current;
      if (v && v.readyState < 3 && !v.paused) {
        setIsBuffering(true);
      }
    }, 650);
  }, []);

  const revealMuteHudBriefly = useCallback(() => {
    setShowMutePill(true);
    if (muteHudTimerRef.current) window.clearTimeout(muteHudTimerRef.current);
    muteHudTimerRef.current = window.setTimeout(() => {
      setShowMutePill(false);
    }, 2400);
  }, []);

  // Sync muted, volume & playbackRate cleanly to DOM elements
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = shouldMuteVideo;
      videoRef.current.playbackRate = effectiveSpeed;
      videoRef.current.volume = originalVolume;
    }
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.playbackRate = effectiveSpeed;
      audioRef.current.volume = addedVolume;
    }
  }, [shouldMuteVideo, isMuted, effectiveSpeed, originalVolume, addedVolume]);

  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;

    if (!isActive) {
      autoRetryCountRef.current = 0;
      needsPlayRetryRef.current = false;
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      resumeTimeRef.current = 0;
      activeReadyNotifiedRef.current = false;
      clearCushionWait();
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
      setIsBuffering(false);
      setVideoProgress(0);
      setCurrentSec(0);
      return;
    }

    if (isPlaybackSuspended) {
      clearCushionWait();
      v?.pause();
      a?.pause();
      setIsBuffering(false);
      return;
    }

    setVideoError(false);
    if (!isPaused) {
      if (v && activeVideoSrc) {
        v.playbackRate = effectiveSpeed;
        v.volume = originalVolume;
        lastAdvanceAtRef.current = Date.now();
        lastTimeRef.current = v.currentTime || 0;
        const start = reel.trimStart || 0;
        const rawEnd = reel.trimEnd || 0;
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
        const playPromise = v.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              if (!shouldPlayRef.current) {
                v.pause();
                a?.pause();
                return;
              }
              needsPlayRetryRef.current = false;
              if (v.readyState >= 3 || !v.paused) setIsBuffering(false);
            })
            .catch((err) => {
              if (!shouldPlayRef.current) {
                v.pause();
                a?.pause();
                return;
              }
              if (err?.name === 'NotAllowedError' && !v.muted) {
                v.muted = true;
                onAutoMute();
                v.play()
                  .then(() => {
                    if (!shouldPlayRef.current) {
                      v.pause();
                      a?.pause();
                      return;
                    }
                    needsPlayRetryRef.current = false;
                    if (v.readyState >= 3 || !v.paused) setIsBuffering(false);
                  })
                  .catch(() => {
                    setIsPaused(true);
                    setIsBuffering(false);
                  });
              } else if (err?.name === 'NotAllowedError') {
                setIsPaused(true);
                setIsBuffering(false);
              } else {
                needsPlayRetryRef.current = true;
              }
            });
        }
      }
      if (a && activeAudioSrc) {
        a.playbackRate = effectiveSpeed;
        a.volume = addedVolume;
        const audioPlay = a.play();
        if (audioPlay && typeof audioPlay.then === 'function') {
          audioPlay
            .then(() => {
              if (!shouldPlayRef.current) a.pause();
            })
            .catch((err) => {
              if (!shouldPlayRef.current) return;
              if (err?.name === 'NotAllowedError' && !a.muted) {
                a.muted = true;
                onAutoMute();
                a.play()
                  .then(() => {
                    if (!shouldPlayRef.current) a.pause();
                  })
                  .catch(() => {});
              }
            });
        }
      }
    } else {
      clearCushionWait();
      v?.pause();
      a?.pause();
      setIsBuffering(false);
    }
  }, [
    isActive,
    isPlaybackSuspended,
    isPaused,
    activeVideoSrc,
    activeAudioSrc,
    reel.id,
    reel.trimStart,
    reel.trimEnd,
    playbackRate,
    onAutoMute,
    retryKey,
    clearBufferingIndicator,
    scheduleBufferingIndicator,
    clearCushionWait,
  ]);

  // Record genuine Reel view only after 1500ms of active, non-buffering playback
  useEffect(() => {
    if (!isActive || isPlaybackSuspended || isPaused || isBuffering || videoError || !reel.id) {
      return;
    }
    const timer = window.setTimeout(() => {
      const v = videoRef.current;
      if (activeVideoSrc && (!v || v.paused || v.readyState < 2)) return;
      void recordPostView(reel.id);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [isActive, isPlaybackSuspended, isPaused, isBuffering, videoError, activeVideoSrc, reel.id]);

  // Lightweight stall watchdog
  useEffect(() => {
    if (!isActive || isPaused || isPlaybackSuspended || videoError || !activeVideoSrc) {
      return;
    }
    lastAdvanceAtRef.current = Date.now();
    const interval = window.setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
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
        notifyActiveReady();
        return;
      }

      if (
        v.readyState >= 3 ||
        ahead >= 0.4 ||
        remaining < 0.8 ||
        (needsPlayRetryRef.current && v.readyState >= 2)
      ) {
        lastTimeRef.current = v.currentTime;
        lastAdvanceAtRef.current = Date.now();
        clearCushionWait();
        clearBufferingIndicator();
        notifyActiveReady();
        if (v.paused && !isPaused && shouldPlayRef.current) {
          v.play()
            .then(() => {
              if (!shouldPlayRef.current) {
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
        if (autoRetryCountRef.current < 3) {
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
  }, [
    isActive,
    isPaused,
    isPlaybackSuspended,
    videoError,
    activeVideoSrc,
    clearBufferingIndicator,
    clearCushionWait,
    getAheadBufferSec,
    notifyActiveReady,
  ]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (muteHudTimerRef.current) window.clearTimeout(muteHudTimerRef.current);
      if (bufferingTimerRef.current) window.clearTimeout(bufferingTimerRef.current);
      if (cushionTimeoutRef.current) window.clearTimeout(cushionTimeoutRef.current);
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {}
      }
      if (audioRef.current) {
        try {
          audioRef.current.pause();
        } catch {}
      }
    };
  }, []);

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (edgeFastForwardActiveRef.current) {
      edgeFastForwardActiveRef.current = false;
      setIsEdgeFastForward(false);
    }
    pressOriginRef.current = null;
  };

  const handleSlidePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input')) return;
    longPressTriggeredRef.current = false;
    edgeFastForwardActiveRef.current = false;
    pressOriginRef.current = { x: e.clientX, y: e.clientY };

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
    const isEdgeZone = (relX < 0.18 || relX > 0.82) && Boolean(activeVideoSrc || activeAudioSrc);

    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(
      () => {
        longPressTriggeredRef.current = true;
        if (isEdgeZone) {
          edgeFastForwardActiveRef.current = true;
          setIsEdgeFastForward(true);
        } else {
          onOpenReelSheet(reel);
        }
      },
      isEdgeZone ? 340 : 480
    );
  };

  const handleSlidePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!pressOriginRef.current) return;
    const dx = Math.abs(e.clientX - pressOriginRef.current.x);
    const dy = Math.abs(e.clientY - pressOriginRef.current.y);
    if (dx > 12 || dy > 12) {
      cancelLongPress();
    }
  };

  const handleViewportTap = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input')) return;
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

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
        if (!isActiveRef.current) return;
        const v = videoRef.current;
        const a = audioRef.current;
        if (v) {
          if (v.paused) {
            setIsPaused(false);
            v.play()
              .then(() => {
                if (!isActiveRef.current) v.pause();
              })
              .catch(() => {});
            a?.play()
              .then(() => {
                if (!isActiveRef.current) a.pause();
              })
              .catch(() => {});
          } else {
            v.pause();
            a?.pause();
            setIsPaused(true);
          }
          revealMuteHudBriefly();
        } else if (a) {
          if (a.paused) {
            setIsPaused(false);
            a.play()
              .then(() => {
                if (!isActiveRef.current) a.pause();
              })
              .catch(() => {});
          } else {
            a.pause();
            setIsPaused(true);
          }
          revealMuteHudBriefly();
        }
      }, 220);
    }
  };

  const handleTimeUpdate = () => {
    if (isBuffering) setIsBuffering(false);
    if (isScrubbing) return;
    const v = videoRef.current;
    if (!v) return;
    lastTimeRef.current = v.currentTime;
    lastAdvanceAtRef.current = Date.now();
    const start = reel.trimStart || 0;
    const rawEnd = reel.trimEnd || 0;
    const vidDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    if (vidDur > 0 && vidDur !== totalSec) setTotalSec(vidDur);

    const hasCustomTrim =
      start > 0.25 || (rawEnd > start && vidDur > 0 && rawEnd < vidDur - 0.6);
    const end = hasCustomTrim && rawEnd > start ? rawEnd : vidDur;
    if (hasCustomTrim && end > start && v.currentTime >= end) {
      if (autoScrollEnabled) {
        v.pause();
        onVideoEndedAutoScroll();
        return;
      }
      v.currentTime = start;
    }
    if (vidDur > 0 && end > start) {
      const span = Math.max(0.1, end - start);
      const elapsed = Math.max(0, v.currentTime - start);
      setCurrentSec(elapsed);
      setVideoProgress(Math.min(100, (elapsed / span) * 100));
    }
  };

  const handleLoadedMetadata = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    v.playbackRate = effectiveSpeed;
    v.volume = originalVolume;
    if (Number.isFinite(v.duration) && v.duration > 0) {
      setTotalSec(v.duration);
    }
    if (resumeTimeRef.current > 0.5 && resumeTimeRef.current < (v.duration || 1e9) - 0.5) {
      try {
        v.currentTime = resumeTimeRef.current;
      } catch {}
      resumeTimeRef.current = 0;
    }
    setIsBuffering(false);
    setVideoError(false);
  };

  const handleSeekBarChange = (percent: number) => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (!v) return;
    const start = reel.trimStart || 0;
    const rawEnd = reel.trimEnd || 0;
    const vidDur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : totalSec || 15;
    const hasCustomTrim =
      start > 0.25 || (rawEnd > start && vidDur > 0 && rawEnd < vidDur - 0.6);
    const end = hasCustomTrim && rawEnd > start ? rawEnd : vidDur;
    const span = Math.max(0.1, end - start);
    const targetSec = start + (Math.max(0, Math.min(100, percent)) / 100) * span;

    setVideoProgress(percent);
    setCurrentSec(Math.max(0, targetSec - start));
    try {
      v.currentTime = targetSec;
      if (a) a.currentTime = targetSec % Math.max(1, a.duration || targetSec + 1);
    } catch {}
  };

  const renderRichCaption = (text: string) => {
    const words = text.split(/(\s+)/);
    return words.map((word, idx) => {
      if (word && word.startsWith('#') && word.length > 1) {
        return (
          <span
            key={`tag-${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              onTagClick?.(word.slice(1));
            }}
            className="font-bold text-white hover:underline cursor-pointer"
          >
            {word}
          </span>
        );
      }
      if (word && word.startsWith('@') && word.length > 1) {
        const clean = word.slice(1).replace(/[.,!?;:)'"]+$/, '');
        const match = clean
          ? allAccounts.find((a) => a.username?.toLowerCase().trim() === clean.toLowerCase())
          : undefined;
        return (
          <span
            key={`mention-${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              if (match) onViewProfile?.(matchedUidFallback(match));
              else if (clean) onTagClick?.(clean);
            }}
            className="font-bold text-white hover:underline cursor-pointer"
          >
            {word}
          </span>
        );
      }
      return <React.Fragment key={`txt-${idx}`}>{word}</React.Fragment>;
    });
  };

  const matchedUidFallback = (u: UserProfile) => u.uid;

  const likesCount = Math.max(0, reel.likesCount ?? 0);
  const repostDisplayCount = Math.max(isReposted ? 1 : 0, Number(reel.repostsCount) || 0);
  const effectiveSpan = Math.max(
    1,
    (reel.trimEnd && reel.trimEnd > (reel.trimStart || 0) && totalSec > 0 && reel.trimEnd < totalSec - 0.6
      ? reel.trimEnd
      : totalSec) - (reel.trimStart || 0)
  );
  const authorAvatar = liveAuthor?.photoURL || reel.authorPhotoURL;
  const authorName = liveAuthor?.username || reel.authorUsername;
  const subtitleLine = (reel.overlayText || reel.title || reel.caption || '').trim();

  return (
    <section
      data-reel-index={index}
      onPointerDown={handleSlidePointerDown}
      onPointerMove={handleSlidePointerMove}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onClick={handleViewportTap}
      className="relative w-full h-full shrink-0 snap-start snap-always overflow-hidden bg-black flex items-center justify-center cursor-pointer"
    >
      {/* Crisp Media Viewport */}
      {resolvedVideoSrc && shouldMountVideo && !videoError ? (
        <video
          ref={videoRef}
          data-feed-media="reels"
          data-reel-slide-index={index}
          key={`${reel.id}_${retryKey}`}
          src={resolvedVideoSrc}
          poster={posterSrc}
          loop={!autoScrollEnabled}
          muted={shouldMuteVideo}
          playsInline
          preload={isActive || isNextSlide ? 'auto' : 'none'}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => {
            if (autoScrollEnabled && isActive) {
              onVideoEndedAutoScroll();
            }
          }}
          onLoadedData={() => {
            const v = videoRef.current;
            clearBufferingIndicator();
            setVideoError(false);
            if (v && shouldPlayRef.current && v.paused && needsPlayRetryRef.current) {
              v.play()
                .then(() => {
                  if (!shouldPlayRef.current) {
                    v.pause();
                    return;
                  }
                  needsPlayRetryRef.current = false;
                })
                .catch(() => {});
            }
          }}
          onWaiting={() => {
            const v = videoRef.current;
            if (!shouldPlayRef.current || !v) return;
            if (v.readyState < 3) {
              scheduleBufferingIndicator();
              if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
            }
          }}
          onStalled={() => {
            const v = videoRef.current;
            if (shouldPlayRef.current && (!v || v.readyState < 3)) {
              scheduleBufferingIndicator();
            }
          }}
          onProgress={() => {
            const v = videoRef.current;
            if (!v) return;
            const ahead = getAheadBufferSec(v);
            if (v.readyState >= 3 || ahead >= 0.4) {
              clearCushionWait();
              clearBufferingIndicator();
              notifyActiveReady();
              if (shouldPlayRef.current && v.paused) {
                v.play()
                  .then(() => {
                    if (!shouldPlayRef.current) {
                      v.pause();
                      return;
                    }
                    needsPlayRetryRef.current = false;
                  })
                  .catch(() => {});
              }
            }
          }}
          onCanPlay={() => {
            const v = videoRef.current;
            if (!v) return;
            clearCushionWait();
            clearBufferingIndicator();
            notifyActiveReady();
            if (shouldPlayRef.current && v.paused) {
              v.play()
                .then(() => {
                  if (!shouldPlayRef.current) {
                    v.pause();
                    return;
                  }
                  needsPlayRetryRef.current = false;
                })
                .catch(() => {});
            }
          }}
          onCanPlayThrough={() => {
            const v = videoRef.current;
            clearCushionWait();
            clearBufferingIndicator();
            notifyActiveReady();
            if (v && shouldPlayRef.current && v.paused) {
              v.play()
                .then(() => {
                  if (!shouldPlayRef.current) {
                    v.pause();
                    return;
                  }
                  needsPlayRetryRef.current = false;
                })
                .catch(() => {});
            }
          }}
          onPlaying={() => {
            if (!shouldPlayRef.current) {
              videoRef.current?.pause();
              audioRef.current?.pause();
              return;
            }
            autoRetryCountRef.current = 0;
            needsPlayRetryRef.current = false;
            lastAdvanceAtRef.current = Date.now();
            clearCushionWait();
            clearBufferingIndicator();
            setIsPaused(false);
            setVideoError(false);
            notifyActiveReady();
            if (audioRef.current && activeAudioSrc && audioRef.current.paused) {
              audioRef.current
                .play()
                .then(() => {
                  if (!shouldPlayRef.current) audioRef.current?.pause();
                })
                .catch(() => {});
            }
          }}
          onError={() => {
            if (activeVideoSrc) {
              evictCachedVideoBlobUrl(activeVideoSrc);
              setResolvedVideoSrc(activeVideoSrc);
            }
            if (autoRetryCountRef.current < 3) {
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
          onTimeUpdate={handleTimeUpdate}
          style={mediaInlineStyle}
          className={`w-full h-full bg-black transition-transform ${
            reel.videoFit === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      ) : posterSrc ? (
        <img
          src={posterSrc}
          alt={reel.caption || 'Reel media'}
          style={mediaInlineStyle}
          className={`w-full h-full bg-black select-none ${
            reel.videoFit === 'cover' ? 'object-cover' : 'object-contain'
          }`}
        />
      ) : (
        <div className="w-full h-full bg-black" />
      )}

      {activeAudioSrc && shouldMountVideo && (
        <audio
          ref={audioRef}
          data-feed-media="reels"
          data-reel-slide-index={index}
          key={`${reel.id}_aud_${retryKey}`}
          src={activeAudioSrc}
          loop={!autoScrollEnabled}
          muted={isMuted}
          preload={isActive ? 'auto' : 'none'}
        />
      )}

      {/* Subtle Instagram Edge Scrims */}
      {!isCleanMode && (
        <>
          <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 via-black/20 to-transparent pointer-events-none z-10" />
          <div className="absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none z-10" />
        </>
      )}

      <MediaOverlaysLayer
        textOverlays={reel.textOverlays}
        stickerOverlays={reel.stickerOverlays}
        drawStrokes={reel.drawStrokes}
        currentTimeSec={activeVideoSrc ? currentSec + (reel.trimStart || 0) : undefined}
      />

      {/* Instagram Edge-Hold 2x Fast-Forward HUD */}
      {isActive && isEdgeFastForward && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-white text-xs font-extrabold flex items-center space-x-1.5 shadow-xl pointer-events-none">
          <FastForward size={13} className="fill-white" />
          <span>2x</span>
        </div>
      )}

      {reel.overlayText && !captionsEnabled && (
        <div className="absolute top-[22%] left-1/2 -translate-x-1/2 max-w-[82%] px-3.5 py-1.5 rounded-xl bg-white text-black font-extrabold text-sm text-center shadow-2xl pointer-events-none z-20">
          {reel.overlayText}
        </div>
      )}

      {/* Closed Captions (CC) Overlay */}
      {captionsEnabled && subtitleLine && !isCleanMode && (
        <div className="absolute bottom-40 left-4 right-16 z-20 pointer-events-none flex justify-start">
          <div className="px-3 py-1.5 rounded-lg bg-black/75 backdrop-blur-xs text-white text-xs font-semibold leading-snug max-w-[88%] line-clamp-2 shadow-lg">
            {subtitleLine}
          </div>
        </div>
      )}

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
        <div className="absolute inset-0 flex flex-col items-center justify-center z-20 bg-black/55 space-y-2.5">
          <p className="text-xs font-semibold text-white/90">ভিডিওটি লোড হতে সমস্যা হয়েছে</p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              autoRetryCountRef.current = 0;
              needsPlayRetryRef.current = true;
              setVideoError(false);
              setIsBuffering(true);
              setRetryKey((k) => k + 1);
            }}
            className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-transform cursor-pointer"
          >
            <RotateCcw size={13} />
            <span>আবার চেষ্টা করুন</span>
          </button>
        </div>
      )}

      {/* Paused Center Indicator */}
      {isActive && isPaused && activeVideoSrc && !videoError && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-16 h-16 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center">
            <Play size={28} className="text-white fill-white ml-1" />
          </div>
        </div>
      )}

      {/* Tap Mute/Unmute Quick HUD Pill */}
      <AnimatePresence>
        {isActive && (showMutePill || isPaused) && (activeVideoSrc || activeAudioSrc) && !isCleanMode && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
              revealMuteHudBriefly();
            }}
            className="absolute top-14 right-3.5 z-30 flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold shadow-lg active:scale-95 cursor-pointer"
          >
            {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{isMuted ? 'Sound off' : 'Sound on'}</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Exit Clean / Full-screen Mode Button */}
      {isCleanMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExitCleanMode();
          }}
          className="absolute top-4 right-4 z-30 px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center space-x-1.5 active:scale-95 cursor-pointer"
        >
          <Minimize2 size={14} />
          <span>Show controls</span>
        </button>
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

      {/* Official Instagram Reels Right Action Rail */}
      {!isCleanMode && (
        <div className="absolute right-2 bottom-5 z-20 flex flex-col items-center space-y-3">
          {/* 1. Like */}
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
            className="flex flex-col items-center space-y-0.5 active:scale-90 transition-transform cursor-pointer"
            aria-label="Like reel"
          >
            <Heart
              size={22}
              className={`drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                isLiked ? 'text-rose-500 fill-rose-500' : 'text-white stroke-[2]'
              }`}
            />
            <span className="text-[10.5px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] tabular-nums">
              {formatPostLikes(likesCount)}
            </span>
          </button>

          {/* 2. Comment */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenComments?.(reel);
            }}
            className="flex flex-col items-center space-y-0.5 active:scale-90 transition-transform cursor-pointer"
            aria-label="Comments"
          >
            <MessageCircle
              size={21}
              className="text-white stroke-[2] -scale-x-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            />
            <span className="text-[10.5px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] tabular-nums">
              {formatPostLikes(reel.commentsCount || 0)}
            </span>
          </button>

          {/* 3. Repost (never allowed on own reel) */}
          {reel.authorId !== currentUserId && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleRepost(reel);
              }}
              className="flex flex-col items-center space-y-0.5 active:scale-90 transition-transform cursor-pointer"
              aria-label={isReposted ? 'Remove repost' : 'Repost'}
              title={isReposted ? 'Reposted' : 'Repost'}
            >
              <Repeat2
                size={21}
                className={`drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                  isReposted ? 'text-emerald-400 stroke-[2.4]' : 'text-white stroke-[2]'
                }`}
              />
              <span
                className={`text-[10px] font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] tabular-nums ${
                  isReposted ? 'text-emerald-300' : 'text-white'
                }`}
              >
                {repostDisplayCount > 0 ? formatPostLikes(repostDisplayCount) : 'Repost'}
              </span>
            </button>
          )}

          {/* 4. Send / Share */}
          {reel.allowSharing !== false && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenShare?.(reel);
              }}
              className="flex flex-col items-center space-y-0.5 active:scale-90 transition-transform cursor-pointer"
              aria-label="Share"
            >
              <Send
                size={20}
                className="text-white stroke-[2] -rotate-12 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
              />
              <span className="text-[10px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] tabular-nums">
                {(reel.sharesCount || 0) > 0 ? formatPostLikes(reel.sharesCount) : 'Share'}
              </span>
            </button>
          )}

          {/* 5. Save */}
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
            className="flex flex-col items-center space-y-0.5 active:scale-90 transition-transform cursor-pointer"
            aria-label="Save reel"
          >
            <Bookmark
              size={20}
              className={`drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                isSaved ? 'fill-white text-white' : 'text-white stroke-[2]'
              }`}
            />
            <span className="text-[10px] font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] tabular-nums">
              {(reel.savesCount || 0) > 0 ? formatPostLikes(reel.savesCount) : 'Save'}
            </span>
          </button>

          {/* 6. More / Playback Controls */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenReelSheet(reel);
            }}
            className="p-0.5 text-white active:scale-90 transition-transform cursor-pointer"
            aria-label="Reel options and playback controls"
          >
            <MoreVertical
              size={19}
              className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            />
          </button>

          {/* 7. Official Instagram Rounded Square Audio Thumbnail */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenAudioSheet(reel);
            }}
            className="relative mt-0.5 w-7 h-7 rounded-md border-[1.5px] border-white/90 bg-neutral-900 overflow-hidden shadow-lg active:scale-90 transition-transform cursor-pointer"
            aria-label="Open audio details"
            title={reel.audioTitle || `Original audio • ${authorName}`}
          >
            {authorAvatar ? (
              <img
                src={authorAvatar}
                alt="Audio cover"
                className={`w-full h-full object-cover ${
                  isActive && !isPaused ? 'scale-105' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-neutral-800">
                <Disc3 size={16} className="text-white" />
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-tl-md bg-black/75 flex items-center justify-center">
              <Music size={8} className="text-white" />
            </span>
          </button>
        </div>
      )}

      {/* Official Instagram Bottom-Left Creator Info, Caption & Audio Attribution */}
      {!isCleanMode && (
        <div className="absolute left-3.5 right-16 bottom-5 z-20 flex flex-col space-y-2">
          <div className="flex items-center space-x-2">
            <div
              onClick={(e) => {
                e.stopPropagation();
                onViewProfile?.(reel.authorId);
              }}
              className="cursor-pointer shrink-0"
            >
              <Avatar
                src={authorAvatar}
                size="sm"
                alt={authorName}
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
              <span className="font-bold text-[13px] text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] truncate">
                {authorName}
              </span>
              {(liveAuthor?.isVerified ?? reel.authorIsVerified) && <VerifiedBadge size={12} />}
              {(liveAuthor?.hasGoldCrown ?? reel.authorHasGoldCrown) && (
                <GoldCrownBadge size={12} />
              )}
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
                className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all shrink-0 cursor-pointer ${
                  isFollowing
                    ? 'border-white/45 text-white/95 bg-black/25 backdrop-blur-xs'
                    : 'border-white/85 text-white bg-transparent hover:bg-white/15'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          {reel.remixedFrom?.authorUsername && (
            <div className="flex items-center space-x-1.5 text-[11px] font-semibold text-white/85 drop-shadow-sm">
              <Sparkles size={11} className="shrink-0" />
              <span>Remix with @{reel.remixedFrom.authorUsername}</span>
            </div>
          )}

          {reel.title && (
            <h4 className="text-[13px] font-extrabold text-white drop-shadow-md pr-2 leading-tight">
              {reel.title}
            </h4>
          )}

          {reel.caption && (
            <div
              onClick={(e) => {
                e.stopPropagation();
                if (reel.caption.length > 70) {
                  setCaptionExpanded((prev) => !prev);
                }
              }}
              className="text-[13px] text-white/95 leading-snug drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] pr-2"
            >
              <p className={captionExpanded ? 'max-h-28 overflow-y-auto no-scrollbar' : 'line-clamp-2'}>
                {renderRichCaption(reel.caption)}
              </p>
              {reel.caption.length > 70 && (
                <span className="text-[11px] font-bold text-white/75">
                  {captionExpanded ? 'less' : 'more'}
                </span>
              )}
            </div>
          )}

          {(reel.location ||
            reel.contentDisclosure?.isPromotional ||
            reel.contentDisclosure?.isAiGenerated ||
            (reel.externalLink && /^https?:\/\//i.test(reel.externalLink))) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-white/85 drop-shadow-sm">
              {reel.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin size={11} className="shrink-0" />
                  <span>{reel.location}</span>
                </span>
              )}
              {reel.contentDisclosure?.isPromotional && (
                <span className="text-white/75">Paid partnership</span>
              )}
              {reel.contentDisclosure?.isAiGenerated && (
                <span className="text-white/75">AI info</span>
              )}
              {reel.externalLink && /^https?:\/\//i.test(reel.externalLink) && (
                <a
                  href={reel.externalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 font-bold underline underline-offset-2 text-white"
                >
                  <ExternalLink size={11} className="shrink-0" />
                  <span>{reel.externalLinkTitle || 'Learn more'}</span>
                </a>
              )}
            </div>
          )}

          {reel.taggedUsers && reel.taggedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set<string>(reel.taggedUsers.map((t) => String(t).trim()).filter(Boolean))).slice(0, 4).map((tagUser) => {
                const matched = allAccounts.find(
                  (a) => a.username?.toLowerCase().trim() === tagUser.toLowerCase().trim()
                );
                return (
                  <button
                    key={tagUser}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (matched) onViewProfile?.(matched.uid);
                    }}
                    className="text-[11px] font-semibold text-white/95 hover:underline cursor-pointer"
                  >
                    @{tagUser}
                  </button>
                );
              })}
            </div>
          )}

          {/* Official Instagram Audio Pill -> Opens Audio Sheet */}
          <div className="flex items-center space-x-2 max-w-full">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenAudioSheet(reel);
              }}
              className="flex items-center space-x-1.5 text-[11px] font-medium text-white w-fit max-w-full bg-black/35 hover:bg-black/50 backdrop-blur-xs px-2.5 py-1 rounded-full border border-white/15 active:scale-98 transition-all cursor-pointer"
            >
              <Music size={11} className="shrink-0" />
              <span className="truncate">
                {reel.audioTitle || `${authorName} • Original audio`}
              </span>
              {playbackRate !== 1 && (
                <span className="text-[10px] font-extrabold text-white/80 shrink-0">
                  {playbackRate}x
                </span>
              )}
            </button>
          </div>

          {/* Conditional Compact Boost Prompt for Newly Published Eligible Own Reel */}
          {(() => {
            if (!onOpenBoost || !currentUserId || reel.authorId !== currentUserId || hasActiveBoost) return null;
            if (reel.audience === 'private' || reel.audience === 'close_friends') return null;
            const createdMs = parseFirestoreDate(reel.createdAt).getTime();
            const isRecent =
              Number.isFinite(createdMs) && Date.now() - createdMs <= 7 * 24 * 60 * 60 * 1000;
            if (!isRecent || !boostStartingPrice || boostStartingPrice <= 0) return null;

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-fit max-w-full flex items-center gap-2 bg-black/55 backdrop-blur-md border border-white/25 rounded-xl px-2.5 py-1.5"
              >
                <TrendingUp size={12} className="text-white shrink-0" />
                <span className="text-[11px] font-bold text-white truncate">
                  Boost • From {formatMoney(boostStartingPrice, boostCurrency)}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenBoost(reel);
                  }}
                  className="px-2 py-0.5 rounded-md bg-white hover:bg-neutral-200 text-black text-[10px] font-extrabold shrink-0 cursor-pointer"
                >
                  Boost
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* Scrubbing Live Timestamp Preview */}
      {isScrubbing && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-black/80 border border-white/20 text-white text-xs font-extrabold tabular-nums pointer-events-none">
          {formatSecShort(currentSec)} / {formatSecShort(effectiveSpan)}
        </div>
      )}

      {/* Interactive Bottom Scrub Progress Bar */}
      {activeVideoSrc && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-0 left-0 right-0 h-5 flex items-end z-30 group"
        >
          <div
            className={`w-full transition-all ${
              isScrubbing ? 'h-1.5 bg-white/30' : 'h-[2.5px] group-hover:h-1.5 bg-white/25'
            } relative`}
          >
            <div
              className="h-full bg-white transition-all duration-75 relative"
              style={{ width: `${videoProgress}%` }}
            >
              <span
                className={`absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white shadow transition-opacity ${
                  isScrubbing ? 'opacity-100 scale-110' : 'opacity-0 group-hover:opacity-100'
                }`}
              />
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={0.2}
            value={videoProgress}
            onPointerDown={() => setIsScrubbing(true)}
            onPointerUp={() => setIsScrubbing(false)}
            onPointerCancel={() => setIsScrubbing(false)}
            onChange={(e) => handleSeekBarChange(Number(e.target.value))}
            aria-label="Seek video progress"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>
      )}
    </section>
  );
};

export const ReelsScreen: React.FC<ReelsScreenProps> = ({
  initialReelId,
  onConsumedInitialReelId,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onOpenBoost,
  boostStartingPrice,
  boostCurrency = 'BDT',
  activeBoostedPostIds,
  onViewProfile,
  onTagClick,
  onCreateReel,
  onUseAudio,
  onRemixReel,
  onStoryCreated,
  onRequireAuth,
}) => {
  const {
    currentUser,
    isAdmin,
    toggleFollow,
    followingIds,
    toggleSavePost,
    savedPostIds,
    likedPostIds,
    toggleLikePost,
    allAccounts,
  } = useAuth();
  const { hasOverlayOpen } = useFeedPlayback();
  const reelsCreatedAtRef = useRef<Map<string, Date>>(new Map());
  const [reels, setReels] = useState<Post[]>(() => {
    try {
      const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_cached_posts') || '[]');
      const custom: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
      const mergedMap = new Map<string, Post>();
      [...custom, ...cached].forEach((p) => {
        if (p && p.id && !p.isArchived && isVideoOrReelPost(p)) {
          const stableDate = resolveStableCreatedAt(p.createdAt, reelsCreatedAtRef.current.get(p.id), p.id);
          reelsCreatedAtRef.current.set(p.id, stableDate);
          mergedMap.set(p.id, { ...p, createdAt: stableDate });
        }
      });
      const list = Array.from(mergedMap.values());
      list.sort(
        (a, b) =>
          parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
          b.id.localeCompare(a.id)
      );
      return list;
    } catch {
      return [];
    }
  });

  const [activeReelTab, setActiveReelTab] = useState<'following' | 'friends' | 'for_you'>('for_you');
  const [followerIds, setFollowerIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [activeSlideReady, setActiveSlideReady] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  // Official Instagram Reels interactive states
  const [repostedIds, setRepostedIds] = useState<Set<string>>(() =>
    getRepostedPostIds(currentUser?.uid)
  );
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => getHiddenReelIds());
  const [savedAudioKeys, setSavedAudioKeys] = useState<Set<string>>(() => getSavedAudioKeys());

  const [playbackRate, setPlaybackRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('sc_reels_speed'));
      return [0.5, 1, 1.5, 2].includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [autoScrollEnabled, setAutoScrollEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sc_reels_autoscroll') === '1';
    } catch {
      return false;
    }
  });
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sc_reels_captions') === '1';
    } catch {
      return false;
    }
  });
  const [isCleanMode, setIsCleanMode] = useState<boolean>(false);

  // Sub-sheets inside Reels
  const [optionsSheetReel, setOptionsSheetReel] = useState<Post | null>(null);
  const [audioSheetReel, setAudioSheetReel] = useState<Post | null>(null);
  const [audioPreviewPlaying, setAudioPreviewPlaying] = useState(false);
  const [sheetLinkCopied, setSheetLinkCopied] = useState(false);
  const [soundLinkCopied, setSoundLinkCopied] = useState(false);
  const [sheetStoryAdded, setSheetStoryAdded] = useState(false);
  const [sheetDownloading, setSheetDownloading] = useState(false);
  const [sheetDownloaded, setSheetDownloaded] = useState(false);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const warmedIdsRef = useRef<Set<string>>(new Set());
  const pointerDragRef = useRef<{ active: boolean; startY: number; startScrollTop: number }>({
    active: false,
    startY: 0,
    startScrollTop: 0,
  });

  // Sync reposted, hidden, and saved audio state across modals/tabs
  useEffect(() => {
    setRepostedIds(getRepostedPostIds(currentUser?.uid));
  }, [currentUser?.uid]);

  useEffect(() => {
    const syncRepost = () => setRepostedIds(getRepostedPostIds(currentUser?.uid));
    const syncHidden = () => setHiddenIds(getHiddenReelIds());
    const syncAudio = () => setSavedAudioKeys(getSavedAudioKeys());
    const onPrivacyChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.postId) return;
      if (detail.privacyStatus === 'private') {
        setReels((prev) => prev.filter((r) => r.id !== detail.postId));
      } else if (detail.privacyStatus === 'public' && detail.post) {
        setReels((prev) => (prev.some((r) => r.id === detail.postId) ? prev : [detail.post, ...prev]));
      }
    };
    const onVideoDeleted = (e: Event) => {
      const postId = (e as CustomEvent).detail?.postId;
      if (!postId) return;
      setReels((prev) => prev.filter((r) => r.id !== postId));
    };
    window.addEventListener('sc_repost_sync', syncRepost);
    window.addEventListener('sc_hidden_sync', syncHidden);
    window.addEventListener('sc_saved_audio_sync', syncAudio);
    window.addEventListener('sc_video_privacy_changed', onPrivacyChanged);
    window.addEventListener('sc_video_deleted', onVideoDeleted);
    return () => {
      window.removeEventListener('sc_repost_sync', syncRepost);
      window.removeEventListener('sc_hidden_sync', syncHidden);
      window.removeEventListener('sc_saved_audio_sync', syncAudio);
      window.removeEventListener('sc_video_privacy_changed', onPrivacyChanged);
      window.removeEventListener('sc_video_deleted', onVideoDeleted);
    };
  }, [currentUser?.uid]);

  // Stop preview audio cleanly when Audio Sheet closes or ReelsScreen unmounts
  useEffect(() => {
    setAudioPreviewPlaying(false);
    setSoundLinkCopied(false);
    if (audioPreviewRef.current) {
      audioPreviewRef.current.pause();
      audioPreviewRef.current.currentTime = 0;
    }
  }, [audioSheetReel]);

  useEffect(() => {
    return () => {
      if (audioPreviewRef.current) {
        try {
          audioPreviewRef.current.pause();
        } catch {}
      }
      if (feedRef.current) {
        feedRef.current.querySelectorAll<HTMLMediaElement>('video, audio').forEach((el) => {
          try {
            el.pause();
          } catch {}
        });
      }
    };
  }, []);

  useEffect(() => {
    setSheetLinkCopied(false);
    setSheetStoryAdded(false);
    setSheetDownloading(false);
    setSheetDownloaded(false);
  }, [optionsSheetReel]);

  // Track followers of current user so Friends tab accurately shows mutual friends
  useEffect(() => {
    if (!currentUser?.uid) {
      setFollowerIds([]);
      return;
    }
    try {
      const followersQuery = query(
        collection(db, 'follows'),
        where('followingId', '==', currentUser.uid),
        limit(400)
      );
      const unsub = onSnapshot(
        followersQuery,
        (snapshot) => {
          const ids: string[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data?.followerId) ids.push(String(data.followerId));
          });
          setFollowerIds(ids);
        },
        (err) => {
          console.warn('Reels mutual followers sync note:', err);
        }
      );
      return () => unsub();
    } catch {
      setFollowerIds([]);
    }
  }, [currentUser?.uid]);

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
            const stableCreated = resolveStableCreatedAt(
              data.createdAt,
              reelsCreatedAtRef.current.get(docSnap.id),
              docSnap.id
            );
            reelsCreatedAtRef.current.set(docSnap.id, stableCreated);
            const postObj = {
              ...data,
              id: docSnap.id,
              likesCount: Math.max(0, Number(data.likesCount) || 0),
              commentsCount: Math.max(0, Number(data.commentsCount) || 0),
              viewsCount: Math.max(0, Number(data.viewsCount) || 0),
              repostsCount: Math.max(0, Number(data.repostsCount) || 0),
              sharesCount: Math.max(0, Number(data.sharesCount) || 0),
              savesCount: Math.max(0, Number(data.savesCount) || 0),
              createdAt: stableCreated,
            } as Post;
            if (isVideoOrReelPost(postObj)) {
              livePosts.push(postObj);
            }
          });
          livePosts.sort((a, b) => {
            const aIsReel = Boolean(a.isReel);
            const bIsReel = Boolean(b.isReel);
            if (aIsReel !== bIsReel) return aIsReel ? -1 : 1;
            return (
              parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
              b.id.localeCompare(a.id)
            );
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

  const followingSet = useMemo(() => new Set(followingIds), [followingIds]);
  const friendSet = useMemo(
    () => new Set(followerIds.filter((id) => followingSet.has(id))),
    [followerIds, followingSet]
  );

  const baseVisibleReels = useMemo(
    () =>
      reels.filter(
        (reel) =>
          !hiddenIds.has(reel.id) &&
          isVideoOrReelPost(reel) &&
          canViewPost(reel, currentUser, followingIds, allAccounts, { excludeOwnerPrivate: true })
      ),
    [reels, hiddenIds, currentUser, followingIds, allAccounts]
  );

  const visibleReels = useMemo(() => {
    if (activeReelTab === 'following') {
      return baseVisibleReels.filter((reel) => followingSet.has(reel.authorId));
    }
    if (activeReelTab === 'friends') {
      return baseVisibleReels.filter((reel) => friendSet.has(reel.authorId));
    }
    return baseVisibleReels;
  }, [activeReelTab, baseVisibleReels, followingSet, friendSet]);

  const handleSelectReelTab = useCallback((nextTab: 'following' | 'friends' | 'for_you') => {
    setActiveReelTab(nextTab);
    setCurrentIndex(0);
    setActiveSlideReady(false);
    if (feedRef.current) {
      feedRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    setActiveSlideReady(false);
    const fallbackTimer = window.setTimeout(() => {
      setActiveSlideReady(true);
    }, 1500);
    return () => window.clearTimeout(fallbackTimer);
  }, [currentIndex, activeReelTab]);

  // Give active reel 100% immediate bandwidth; warm & prefetch next reel only after active slide is ready
  useEffect(() => {
    const activeItem = visibleReels[currentIndex];
    const nextItem = visibleReels[currentIndex + 1];

    const getVideoUrl = (item?: Post) =>
      item?.videoUrl || item?.mediaItems?.find((m) => m.type === 'video')?.url;
    const getFid = (item?: Post) => {
      const explicit =
        item?.telegramFileId || item?.mediaItems?.find((m) => m.type === 'video')?.telegramFileId;
      if (explicit) return explicit;
      const u = getVideoUrl(item);
      const m = u ? u.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/) : null;
      return m ? m[1] : undefined;
    };

    const activeFid = getFid(activeItem);
    if (activeFid && !warmedIdsRef.current.has(activeFid)) {
      warmedIdsRef.current.add(activeFid);
      fetch(`/api/media/warm/${encodeURIComponent(activeFid)}?type=video&priority=high`).catch(
        () => {}
      );
    }

    if (!activeSlideReady || hasActiveMediaUploads()) return;

    const nextFid = getFid(nextItem);
    if (nextFid && !warmedIdsRef.current.has(nextFid)) {
      warmedIdsRef.current.add(nextFid);
      fetch(`/api/media/warm/${encodeURIComponent(nextFid)}?type=video`).catch(() => {});
    }
    const nextUrl = getVideoUrl(nextItem);
    if (nextUrl) {
      void prefetchVideoSequential(nextUrl);
    }
  }, [currentIndex, activeSlideReady, visibleReels]);

  useEffect(() => {
    if (visibleReels.length > 0 && currentIndex >= visibleReels.length) {
      setCurrentIndex(0);
    }
  }, [visibleReels.length, currentIndex]);

  useEffect(() => {
    if (!initialReelId || baseVisibleReels.length === 0) return;
    const inCurrentTabIdx = visibleReels.findIndex((r) => r.id === initialReelId);
    if (inCurrentTabIdx >= 0) {
      setCurrentIndex(inCurrentTabIdx);
      const scrollExact = () => {
        const container = feedRef.current;
        if (!container) return;
        const slideEl = container.querySelector(`[data-reel-index="${inCurrentTabIdx}"]`) as HTMLElement | null;
        if (slideEl) {
          slideEl.scrollIntoView({ behavior: 'auto', block: 'start' });
        } else if (container.clientHeight > 0) {
          container.scrollTo({
            top: inCurrentTabIdx * container.clientHeight,
            behavior: 'auto',
          });
        }
      };
      scrollExact();
      const rafId = window.requestAnimationFrame(scrollExact);
      onConsumedInitialReelId?.();
      return () => window.cancelAnimationFrame(rafId);
    }
    const inAllIdx = baseVisibleReels.findIndex((r) => r.id === initialReelId);
    if (inAllIdx >= 0) {
      setActiveReelTab('for_you');
    }
  }, [initialReelId, baseVisibleReels, visibleReels, onConsumedInitialReelId]);

  useEffect(() => {
    const container = feedRef.current;
    if (!container || visibleReels.length === 0) return;

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idxAttr = entry.target.getAttribute('data-reel-index');
          if (idxAttr === null) continue;
          const idx = Number(idxAttr);
          if (Number.isNaN(idx)) continue;
          ratios.set(idx, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let bestIdx = -1;
        let bestRatio = 0.5;
        ratios.forEach((ratio, idx) => {
          if (ratio >= bestRatio) {
            bestRatio = ratio;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          setCurrentIndex(bestIdx);
        }
      },
      {
        root: container,
        threshold: [0.25, 0.55, 0.8],
      }
    );

    const slides = container.querySelectorAll('[data-reel-index]');
    slides.forEach((el) => observer.observe(el));

    let rafId: number | null = null;
    const handleScrollSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!container || container.clientHeight <= 0) return;
        const approx = Math.round(container.scrollTop / container.clientHeight);
        const clamped = Math.max(0, Math.min(visibleReels.length - 1, approx));
        setCurrentIndex((prev) => (prev === clamped ? prev : clamped));
      });
    };
    container.addEventListener('scroll', handleScrollSync, { passive: true });

    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', handleScrollSync);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [visibleReels.length, activeReelTab]);

  // Hard sweep: guarantee scrolled-past or backgrounded slides never continue playing audio/video
  useEffect(() => {
    const container = feedRef.current;
    if (!container) return;
    const activeStr = String(currentIndex);
    const suspendAll = hasOverlayOpen || Boolean(optionsSheetReel) || Boolean(audioSheetReel);
    container.querySelectorAll<HTMLMediaElement>('video, audio').forEach((el) => {
      const slideIdx = el.getAttribute('data-reel-slide-index');
      if (suspendAll || slideIdx !== activeStr) {
        try {
          if (!el.paused) el.pause();
        } catch {}
      }
    });
  }, [currentIndex, hasOverlayOpen, optionsSheetReel, audioSheetReel, visibleReels.length]);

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
    if (e.pointerType === 'touch') return;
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
          item.id === reel.id
            ? { ...item, likesCount: Math.max(0, (item.likesCount || 0) + 1) }
            : item
        )
      );
      toggleLikePost(reel.id, reel.authorId, reel.coverImageUrl || reel.imageUrl).catch(() => {});
    },
    [toggleLikePost]
  );

  const handleToggleRepost = useCallback(
    (reel: Post) => {
      if (!currentUser) {
        onRequireAuth?.('রিপোস্ট করতে অনুগ্রহ করে লগইন করুন।');
        return;
      }
      if (reel.authorId === currentUser.uid) return;
      const willRepost = !repostedIds.has(reel.id);
      setReels((prev) =>
        prev.map((item) =>
          item.id === reel.id
            ? { ...item, repostsCount: Math.max(0, (item.repostsCount || 0) + (willRepost ? 1 : -1)) }
            : item
        )
      );
      void toggleRepostPost(reel.id, currentUser.uid, reel.authorId);
    },
    [currentUser, onRequireAuth, repostedIds]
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

  const handleChangeSpeed = (speed: number) => {
    setPlaybackRate(speed);
    safeLocalStorageSet('sc_reels_speed', String(speed));
  };

  const handleToggleAutoScroll = () => {
    setAutoScrollEnabled((prev) => {
      const next = !prev;
      safeLocalStorageSet('sc_reels_autoscroll', next ? '1' : '0');
      return next;
    });
  };

  const handleToggleCaptions = () => {
    setCaptionsEnabled((prev) => {
      const next = !prev;
      safeLocalStorageSet('sc_reels_captions', next ? '1' : '0');
      return next;
    });
  };

  const activeSheetOverlayOpen = Boolean(optionsSheetReel) || Boolean(audioSheetReel);

  useBackHandler(activeSheetOverlayOpen, () => {
    if (audioSheetReel) {
      setAudioSheetReel(null);
      return;
    }
    if (optionsSheetReel) {
      setOptionsSheetReel(null);
    }
  });

  // Audio Detail Sheet derived data (TikTok Sound Page UI: sorted by popularity, identifies Original sound post)
  const audioSheetKey = audioSheetReel ? getAudioTrackKey(audioSheetReel) : '';
  const isAudioSaved = audioSheetKey ? savedAudioKeys.has(audioSheetKey) : false;
  const audioSheetSrc = audioSheetReel
    ? audioSheetReel.audioUrl ||
      audioSheetReel.videoUrl ||
      audioSheetReel.mediaItems?.find((m) => m.type === 'video')?.url ||
      ''
    : '';
  const { matchingAudioReels, originalSoundReelId } = useMemo(() => {
    if (!audioSheetReel) {
      return { matchingAudioReels: [] as Post[], originalSoundReelId: null as string | null };
    }
    const targetKey = getAudioTrackKey(audioSheetReel);
    const filtered = baseVisibleReels.filter((item) => getAudioTrackKey(item) === targetKey);
    const oldestFirst = [...filtered].sort(
      (a, b) =>
        parseFirestoreDate(a.createdAt, 0).getTime() - parseFirestoreDate(b.createdAt, 0).getTime()
    );
    const popularFirst = [...filtered].sort(
      (a, b) => getLogicalPostViews(b) - getLogicalPostViews(a)
    );
    return {
      matchingAudioReels: popularFirst,
      originalSoundReelId: oldestFirst[0]?.id || audioSheetReel.id,
    };
  }, [audioSheetReel, baseVisibleReels]);

  const handleToggleAudioPreview = () => {
    const a = audioPreviewRef.current;
    if (!a || !audioSheetSrc) return;
    if (audioPreviewPlaying) {
      a.pause();
      setAudioPreviewPlaying(false);
    } else {
      a.play()
        .then(() => setAudioPreviewPlaying(true))
        .catch(() => setAudioPreviewPlaying(false));
    }
  };

  const handleShareAudioSound = async () => {
    if (!audioSheetReel) return;
    const title = audioSheetReel.audioTitle || `Original sound - ${audioSheetReel.authorUsername}`;
    const url = `${window.location.origin}/?post=${encodeURIComponent(audioSheetReel.id)}&sound=1`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title,
          text: `${title} • @${audioSheetReel.authorUsername}`,
          url,
        });
        return;
      } catch {}
    }
    const copied = await copyToClipboardSafe(url);
    if (copied) {
      setSoundLinkCopied(true);
      window.setTimeout(() => setSoundLinkCopied(false), 2000);
    }
  };

  const handleTriggerUseAudio = (reel: Post) => {
    const trackTitle =
      reel.audioTitle || `Original audio • ${reel.authorUsername}`;
    const trackUrl =
      reel.audioUrl ||
      reel.videoUrl ||
      reel.mediaItems?.find((m) => m.type === 'video')?.url;
    setAudioSheetReel(null);
    setOptionsSheetReel(null);
    if (!currentUser) {
      onRequireAuth?.('এই অডিও দিয়ে নতুন Reel তৈরি করতে লগইন করুন।');
      return;
    }
    if (onUseAudio) {
      onUseAudio({
        url: trackUrl,
        title: trackTitle,
        authorUsername: reel.authorUsername,
        sourcePostId: reel.id,
      });
    } else {
      onCreateReel?.();
    }
  };

  return (
    <div className="w-full flex-1 h-full bg-black text-white relative flex flex-col overflow-hidden select-none">
      {/* Top Overlay Header: Following | Friends | For You + Sound + Create '+' */}
      {!isCleanMode && (
        <div className="absolute top-0 left-0 right-0 px-2.5 pt-2 pb-1.5 z-30 flex items-center justify-between pointer-events-none">
          <div className="w-10 shrink-0 flex items-center">
            <button
              type="button"
              onClick={handleToggleMute}
              className="pointer-events-auto min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full text-white/90 hover:bg-white/15 active:scale-90 transition-all cursor-pointer"
              aria-label={isMuted ? 'Unmute reels' : 'Mute reels'}
              title={isMuted ? 'Sound off' : 'Sound on'}
            >
              {isMuted ? (
                <VolumeX size={16.5} className="drop-shadow-md" />
              ) : (
                <Volume2 size={16.5} className="drop-shadow-md" />
              )}
            </button>
          </div>

          <nav
            aria-label="Reels feed tabs"
            className="pointer-events-auto flex items-center justify-center gap-3.5 sm:gap-4"
          >
            {(
              [
                { id: 'following', label: 'Following' },
                { id: 'friends', label: 'Friends' },
                { id: 'for_you', label: 'For You' },
              ] as const
            ).map((tab) => {
              const isTabActive = activeReelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectReelTab(tab.id)}
                  className={`relative py-1 px-0.5 text-[13.5px] tracking-tight transition-all cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
                    isTabActive
                      ? 'font-extrabold text-white scale-[1.03]'
                      : 'font-semibold text-white/65 hover:text-white/90'
                  }`}
                >
                  <span>{tab.label}</span>
                  {isTabActive && (
                    <span className="absolute left-1/2 -translate-x-1/2 bottom-0 w-6 h-[2px] rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.6)]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="w-10 shrink-0 flex items-center justify-end">
            {onCreateReel && (
              <button
                type="button"
                onClick={onCreateReel}
                className="pointer-events-auto min-w-[34px] min-h-[34px] flex items-center justify-center rounded-full text-white hover:bg-white/15 active:scale-90 transition-all cursor-pointer"
                aria-label="Create reel"
                title="নতুন Reel তৈরি করুন"
              >
                <Plus size={20} strokeWidth={2.3} className="drop-shadow-md" />
              </button>
            )}
          </div>
        </div>
      )}

      {visibleReels.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400">
            <Disc3 size={30} className="text-neutral-400" />
          </div>
          <div>
            <h3 className="font-bold text-base text-white">
              {activeReelTab === 'following'
                ? 'Following ফিডে কোনো Reel নেই'
                : activeReelTab === 'friends'
                ? 'Friends ফিডে কোনো Reel নেই'
                : 'কোনো Reel নেই'}
            </h3>
            <p className="text-xs text-neutral-400 mt-1.5 max-w-xs leading-relaxed">
              {activeReelTab === 'following'
                ? currentUser
                  ? 'আপনি যাদের ফলো করেন তাদের নতুন ভিডিও এখানে দেখাবে।'
                  : 'আপনার ফলো করা ক্রিয়েটরদের ভিডিও দেখতে লগইন করুন।'
                : activeReelTab === 'friends'
                ? currentUser
                  ? 'যাদের আপনি ফলো করেন এবং তারাও আপনাকে ফলো করে (মিউচুয়াল ফ্রেন্ড), তাদের ভিডিও এখানে দেখাবে।'
                  : 'ফ্রেন্ডদের ভিডিও দেখতে অনুগ্রহ করে লগইন করুন।'
                : 'উপরের + আইকনে ট্যাপ করে প্রথম Reel শেয়ার করুন।'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {activeReelTab !== 'for_you' && (
              <button
                type="button"
                onClick={() => handleSelectReelTab('for_you')}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 active:scale-95 text-black font-bold text-xs shadow-md transition-transform cursor-pointer"
              >
                For You দেখুন
              </button>
            )}
            {activeReelTab !== 'for_you' && !currentUser && onRequireAuth && (
              <button
                type="button"
                onClick={() => onRequireAuth('Following এবং Friends ফিড দেখতে লগইন করুন।')}
                className="px-5 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 active:scale-95 text-white font-bold text-xs border border-neutral-700 transition-transform cursor-pointer"
              >
                লগইন করুন
              </button>
            )}
            {activeReelTab === 'for_you' && onCreateReel && (
              <button
                type="button"
                onClick={onCreateReel}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 active:scale-95 text-black font-bold text-xs shadow-md transition-transform flex items-center space-x-2 cursor-pointer"
              >
                <Plus size={16} strokeWidth={2.4} />
                <span>নতুন Reel তৈরি করুন</span>
              </button>
            )}
          </div>
        </div>
      ) : (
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
            const isReposted = repostedIds.has(reel.id);
            const isFollowing = reel.authorId ? followingIds.includes(reel.authorId) : false;

            return (
              <ReelSlide
                key={reel.id}
                reel={reel}
                index={idx}
                isActive={idx === currentIndex}
                isNextSlide={activeSlideReady && idx === currentIndex + 1}
                isPlaybackSuspended={hasOverlayOpen || activeSheetOverlayOpen}
                shouldMountVideo={Math.abs(idx - currentIndex) <= 1}
                isMuted={isMuted}
                playbackRate={playbackRate}
                autoScrollEnabled={autoScrollEnabled}
                captionsEnabled={captionsEnabled}
                isCleanMode={isCleanMode}
                liveAuthor={liveAuthor}
                allAccounts={allAccounts}
                isLiked={isLiked}
                isSaved={isSaved}
                isReposted={isReposted}
                isFollowing={isFollowing}
                currentUserId={currentUser?.uid}
                onAutoMute={handleAutoMute}
                onToggleMute={handleToggleMute}
                onToggleLike={handleToggleLike}
                onDoubleTapLike={handleDoubleTapLike}
                onToggleRepost={handleToggleRepost}
                onToggleFollow={handleToggleFollow}
                onToggleSave={toggleSavePost}
                onOpenComments={onOpenComments}
                onOpenShare={onOpenShare}
                onOpenBoost={onOpenBoost}
                boostStartingPrice={boostStartingPrice}
                boostCurrency={boostCurrency}
                hasActiveBoost={activeBoostedPostIds ? activeBoostedPostIds.has(reel.id) : false}
                onOpenReelSheet={(target) => setOptionsSheetReel(target)}
                onOpenAudioSheet={(target) => setAudioSheetReel(target)}
                onExitCleanMode={() => setIsCleanMode(false)}
                onVideoEndedAutoScroll={() => {
                  if (idx + 1 < visibleReels.length) {
                    scrollToIndex(idx + 1);
                  }
                }}
                onViewProfile={onViewProfile}
                onTagClick={onTagClick}
                onRequireAuth={onRequireAuth}
                onActiveReady={() => setActiveSlideReady(true)}
              />
            );
          })}
        </div>
      )}

      {/* Official Instagram Reels Playback & Options Bottom Sheet (from '...' or Long-Press) */}
      <AnimatePresence>
        {optionsSheetReel && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs select-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOptionsSheetReel(null)}
              className="absolute inset-0"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative z-10 w-full md:max-w-md bg-neutral-900 text-white rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-800 p-4 pb-7 space-y-3 shadow-2xl"
            >
              <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto" />

              {/* Quick Action Tiles (Save, Download, Story, Use Audio, Remix, Copy Link) */}
              <div className="grid grid-cols-3 gap-1.5 bg-neutral-800/70 p-2 rounded-2xl border border-neutral-800">
                <button
                  type="button"
                  onClick={() => {
                    const target = optionsSheetReel;
                    setOptionsSheetReel(null);
                    if (!currentUser) {
                      onRequireAuth?.('রিল সেভ করতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    toggleSavePost(target.id);
                  }}
                  className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer"
                >
                  <Bookmark
                    size={19}
                    className={
                      (savedPostIds || []).includes(optionsSheetReel.id)
                        ? 'fill-white text-white'
                        : 'text-white'
                    }
                  />
                  <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                    {(savedPostIds || []).includes(optionsSheetReel.id) ? 'Saved' : 'Save'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={sheetDownloading}
                  onClick={async () => {
                    if (sheetDownloading) return;
                    setSheetDownloading(true);
                    const ok = await downloadPostMedia(optionsSheetReel);
                    setSheetDownloading(false);
                    if (ok) {
                      setSheetDownloaded(true);
                      setTimeout(() => setSheetDownloaded(false), 1800);
                    }
                  }}
                  className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {sheetDownloading ? (
                    <Loader2 size={19} className="text-white animate-spin" />
                  ) : sheetDownloaded ? (
                    <Check size={19} className="text-emerald-400" />
                  ) : (
                    <Download size={19} className="text-white" />
                  )}
                  <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                    {sheetDownloaded ? 'Saved file' : sheetDownloading ? 'Saving...' : 'Download'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!currentUser) {
                      setOptionsSheetReel(null);
                      onRequireAuth?.('স্টোরিতে যোগ করতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    try {
                      await addPostToStory(optionsSheetReel, currentUser, onStoryCreated);
                      setSheetStoryAdded(true);
                      updateDoc(doc(db, 'posts', optionsSheetReel.id), {
                        sharesCount: increment(1),
                      }).catch(() => {});
                    } catch {}
                  }}
                  className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer"
                >
                  {sheetStoryAdded ? (
                    <Check size={19} className="text-emerald-400" />
                  ) : (
                    <PlusCircle size={19} className="text-white" />
                  )}
                  <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                    {sheetStoryAdded ? 'Added' : 'Story'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTriggerUseAudio(optionsSheetReel)}
                  className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer"
                >
                  <Music size={19} className="text-white" />
                  <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                    Use audio
                  </span>
                </button>

                {onRemixReel && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = optionsSheetReel;
                      setOptionsSheetReel(null);
                      if (!currentUser) {
                        onRequireAuth?.('রিল রিমিক্স করতে অনুগ্রহ করে লগইন করুন।');
                        return;
                      }
                      onRemixReel(target);
                    }}
                    className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer"
                  >
                    <Sparkles size={19} className="text-white" />
                    <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                      Remix
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboardSafe(
                      optionsSheetReel.coverImageUrl ||
                        optionsSheetReel.videoUrl ||
                        window.location.href
                    );
                    setSheetLinkCopied(true);
                    setTimeout(() => setSheetLinkCopied(false), 1600);
                  }}
                  className="min-h-[54px] flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-700/60 transition-colors cursor-pointer"
                >
                  {sheetLinkCopied ? (
                    <Check size={19} className="text-emerald-400" />
                  ) : (
                    <Link2 size={19} className="text-white" />
                  )}
                  <span className="text-[11px] font-semibold mt-1.5 text-neutral-200">
                    {sheetLinkCopied ? 'Copied' : 'Link'}
                  </span>
                </button>
              </div>

              {/* Instagram Reels Playback Controls */}
              <div className="bg-neutral-800/70 rounded-2xl border border-neutral-800 divide-y divide-neutral-800 overflow-hidden">
                {/* Playback Speed */}
                <div className="px-4 py-3 flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    <FastForward size={17} className="text-neutral-300" />
                    <span className="text-xs font-semibold text-white">Playback speed</span>
                  </div>
                  <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-lg">
                    {[0.5, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => handleChangeSpeed(spd)}
                        className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                          playbackRate === spd
                            ? 'bg-white text-black'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Auto-scroll */}
                <button
                  type="button"
                  onClick={handleToggleAutoScroll}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-800/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <ScrollText size={17} className="text-neutral-300" />
                    <div className="text-left">
                      <p className="text-xs font-semibold text-white">Auto-scroll</p>
                      <p className="text-[10px] text-neutral-400">
                        Automatically advance when reel ends
                      </p>
                    </div>
                  </div>
                  <span
                    className={`w-10 h-5.5 rounded-full p-0.5 transition-colors flex items-center ${
                      autoScrollEnabled ? 'bg-white justify-end' : 'bg-neutral-700 justify-start'
                    }`}
                  >
                    <span
                      className={`w-4.5 h-4.5 rounded-full ${
                        autoScrollEnabled ? 'bg-black' : 'bg-white'
                      }`}
                    />
                  </span>
                </button>

                {/* Captions (CC) */}
                <button
                  type="button"
                  onClick={handleToggleCaptions}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-800/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Captions size={17} className="text-neutral-300" />
                    <span className="text-xs font-semibold text-white">Captions (CC)</span>
                  </div>
                  <span
                    className={`w-10 h-5.5 rounded-full p-0.5 transition-colors flex items-center ${
                      captionsEnabled ? 'bg-white justify-end' : 'bg-neutral-700 justify-start'
                    }`}
                  >
                    <span
                      className={`w-4.5 h-4.5 rounded-full ${
                        captionsEnabled ? 'bg-black' : 'bg-white'
                      }`}
                    />
                  </span>
                </button>

                {/* Clean / Full-screen View */}
                <button
                  type="button"
                  onClick={() => {
                    setIsCleanMode((prev) => !prev);
                    setOptionsSheetReel(null);
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-neutral-800/80 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {isCleanMode ? (
                      <Minimize2 size={17} className="text-neutral-300" />
                    ) : (
                      <Maximize2 size={17} className="text-neutral-300" />
                    )}
                    <span className="text-xs font-semibold text-white">
                      {isCleanMode ? 'Show screen controls' : 'Clear mode (hide overlays)'}
                    </span>
                  </div>
                </button>
              </div>

              {/* Not Interested & Standard Post Options */}
              <div className="bg-neutral-800/70 rounded-2xl border border-neutral-800 divide-y divide-neutral-800 overflow-hidden">
                {optionsSheetReel.authorId !== currentUser?.uid && (
                  <button
                    type="button"
                    onClick={() => {
                      hidePostFromFeed(optionsSheetReel.id);
                      setOptionsSheetReel(null);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-white hover:bg-neutral-800/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center space-x-2.5">
                      <EyeOff size={17} className="text-neutral-300" />
                      <span>Not interested</span>
                    </span>
                  </button>
                )}

                {onOpenBoost &&
                  (optionsSheetReel.authorId === currentUser?.uid || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = optionsSheetReel;
                      setOptionsSheetReel(null);
                      onOpenBoost(target);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-white hover:bg-neutral-800/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center space-x-2.5">
                      <TrendingUp size={17} className="text-white" />
                      <span>Boost</span>
                    </span>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {onOpenOptions && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = optionsSheetReel;
                      setOptionsSheetReel(null);
                      onOpenOptions(target);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-white hover:bg-neutral-800/80 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center space-x-2.5">
                      <SlidersHorizontal size={17} className="text-neutral-300" />
                      <span>
                        {optionsSheetReel.authorId === currentUser?.uid
                          ? 'Manage reel (Edit, Comments, Delete)'
                          : 'More options & Report'}
                      </span>
                    </span>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Official TikTok Sound Detail Sheet */}
      <AnimatePresence>
        {audioSheetReel && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-xs select-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAudioSheetReel(null)}
              className="absolute inset-0"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative z-10 w-full md:max-w-md bg-neutral-950 text-white rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-800 max-h-[86dvh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Drag Handle & TikTok Sound Header */}
              <div className="pt-2.5 px-4 pb-2.5 border-b border-neutral-800/80 shrink-0">
                <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto mb-2.5" />
                <div className="flex items-center justify-between">
                  <div className="w-20" />
                  <h2 className="text-sm font-extrabold tracking-tight text-white">Sound</h2>
                  <div className="w-20 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => void handleShareAudioSound()}
                      className="min-w-[40px] min-h-[40px] rounded-full hover:bg-neutral-800 text-neutral-200 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                      aria-label="Share sound"
                      title={soundLinkCopied ? 'Copied!' : 'Share sound'}
                    >
                      {soundLinkCopied ? (
                        <Check size={17} className="text-emerald-400" />
                      ) : (
                        <Share2 size={17} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioSheetReel(null)}
                      className="min-w-[40px] min-h-[40px] rounded-full hover:bg-neutral-800 text-neutral-300 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                      aria-label="Close sound page"
                    >
                      <X size={19} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Hidden Audio Element for Sound Preview */}
              {audioSheetSrc && (
                <audio
                  ref={audioPreviewRef}
                  data-feed-media="reels"
                  src={audioSheetSrc}
                  onEnded={() => setAudioPreviewPlaying(false)}
                />
              )}

              {/* Sound Hero Cover + Creator Metadata */}
              <div className="px-4 pt-4 pb-3 flex items-center gap-3.5 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleAudioPreview}
                  disabled={!audioSheetSrc}
                  className="relative w-20 h-20 rounded-xl overflow-hidden bg-neutral-800 border border-neutral-800 shrink-0 group cursor-pointer disabled:opacity-60"
                  aria-label={audioPreviewPlaying ? 'Pause sound preview' : 'Play sound preview'}
                >
                  {audioSheetReel.coverImageUrl || audioSheetReel.imageUrl || audioSheetReel.authorPhotoURL ? (
                    <img
                      src={
                        audioSheetReel.coverImageUrl ||
                        audioSheetReel.imageUrl ||
                        audioSheetReel.authorPhotoURL
                      }
                      alt={audioSheetReel.audioTitle || audioSheetReel.authorUsername}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-800">
                      <Music size={24} className="text-neutral-300" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                    <div className="w-9 h-9 rounded-full bg-black/65 backdrop-blur-xs flex items-center justify-center text-white border border-white/25">
                      {audioPreviewPlaying ? (
                        <Pause size={16} className="fill-white" />
                      ) : (
                        <Play size={16} className="fill-white ml-0.5" />
                      )}
                    </div>
                  </div>
                </button>

                <div className="min-w-0 flex-1">
                  <h3 className="font-extrabold text-[15px] text-white leading-snug line-clamp-2">
                    {audioSheetReel.audioTitle ||
                      `original sound - ${audioSheetReel.authorUsername}`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const authorId = audioSheetReel.authorId;
                      setAudioSheetReel(null);
                      onViewProfile?.(authorId);
                    }}
                    className="text-xs text-neutral-300 hover:underline font-semibold inline-flex items-center gap-1 mt-1 cursor-pointer"
                  >
                    <span>@{audioSheetReel.authorUsername}</span>
                    {audioSheetReel.authorIsVerified && <VerifiedBadge size={12} />}
                  </button>
                  <p className="text-xs text-neutral-400 tabular-nums mt-0.5">
                    {matchingAudioReels.length}{' '}
                    {matchingAudioReels.length === 1 ? 'video' : 'videos'}
                  </p>
                </div>
              </div>

              {/* Add to Favorites + Play Preview Row */}
              <div className="px-4 pb-3 grid grid-cols-2 gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (audioSheetKey && audioSheetReel) {
                      toggleSaveAudioKey(audioSheetKey, {
                        title:
                          audioSheetReel.audioTitle ||
                          `original sound - ${audioSheetReel.authorUsername}`,
                        url: audioSheetSrc,
                        authorUsername: audioSheetReel.authorUsername,
                        sourcePostId: audioSheetReel.id,
                      });
                    }
                  }}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer active:scale-[0.98] ${
                    isAudioSaved
                      ? 'bg-neutral-800 border-white/30 text-white'
                      : 'bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-200'
                  }`}
                >
                  <Bookmark
                    size={15}
                    className={isAudioSaved ? 'fill-white text-white' : 'text-neutral-200'}
                  />
                  <span>{isAudioSaved ? 'Added to Favorites' : 'Add to Favorites'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleAudioPreview}
                  disabled={!audioSheetSrc}
                  className="min-h-[44px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer active:scale-[0.98]"
                >
                  {audioPreviewPlaying ? (
                    <Pause size={15} className="fill-white" />
                  ) : (
                    <Play size={15} className="fill-white" />
                  )}
                  <span>{audioPreviewPlaying ? 'Pause' : 'Play preview'}</span>
                </button>
              </div>

              {/* Popularity-Sorted 3-Column TikTok Video Grid */}
              <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-4 space-y-2 border-t border-neutral-900">
                <div className="flex items-center justify-between pt-2.5">
                  <p className="text-[11px] font-bold text-neutral-400">
                    Videos with this sound
                  </p>
                  <span className="text-[11px] font-semibold text-neutral-500">
                    Popular
                  </span>
                </div>

                {matchingAudioReels.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    {matchingAudioReels.slice(0, 18).map((item) => {
                      const thumb = item.coverImageUrl || item.imageUrl;
                      const isOriginal = item.id === originalSoundReelId;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            const targetIdx = visibleReels.findIndex((r) => r.id === item.id);
                            setAudioSheetReel(null);
                            if (targetIdx >= 0) {
                              scrollToIndex(targetIdx);
                            } else {
                              setActiveReelTab('for_you');
                            }
                          }}
                          className="relative aspect-[9/16] rounded-lg overflow-hidden bg-neutral-900 group cursor-pointer"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.caption || 'Video'}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-neutral-900">
                              <Play size={18} className="text-neutral-400" />
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />
                          {isOriginal && (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white">
                              Original
                            </span>
                          )}
                          <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-[10.5px] font-bold tabular-nums text-white drop-shadow">
                            <Play size={10} className="fill-white" />
                            <span>{formatPostLikes(getLogicalPostViews(item))}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="py-8 text-center text-xs text-neutral-500">
                    No videos using this sound yet.
                  </p>
                )}
              </div>

              {/* Sticky Bottom Primary TikTok CTA: Use this sound -> Live Reel Camera */}
              <div className="px-4 pt-3 pb-4 pb-safe border-t border-neutral-800 bg-neutral-950 shrink-0">
                <button
                  type="button"
                  onClick={() => handleTriggerUseAudio(audioSheetReel)}
                  className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-white hover:bg-neutral-200 text-black text-sm font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer shadow-lg"
                >
                  <Video size={18} />
                  <span>Use this sound</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
