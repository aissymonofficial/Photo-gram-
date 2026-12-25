import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Heart, Send, Eye, Check, Trash2, Volume2, VolumeX, Loader2, RotateCcw, Star, Music, Smile } from 'lucide-react';
import { Story } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  increment,
  collection,
  query,
  where,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { deleteTelegramMedia } from '../../utils/telegramMedia';
import { safeLocalStorageSet, compactStoriesForCache } from '../../utils/safeStorage';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { FILTER_CANVAS_CSS } from '../../utils/filterPresets';
import { useBackHandler } from '../../utils/backStack';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { MediaOverlaysLayer } from '../create/MediaOverlaysLayer';

const STORY_QUICK_EMOJIS = ['😂', '😮', '😍', '😢', '👏', '🔥'];

interface StoryViewerModalProps {
  stories: Story[];
  initialStoryIndex?: number;
  isOpen: boolean;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialStoryIndex = 0,
  isOpen,
  onClose,
  onViewProfile,
}) => {
  const { currentUser } = useAuth();
  const [currentIndex, setCurrentIndex] = useState<number>(initialStoryIndex);
  const [progress, setProgress] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [replyText, setReplyText] = useState<string>('');
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [showViewers, setShowViewers] = useState<boolean>(false);
  const [realViewers, setRealViewers] = useState<any[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [isHoldingCleanView, setIsHoldingCleanView] = useState<boolean>(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);
  const [currentStorySec, setCurrentStorySec] = useState<number>(0);
  const [isDeletingStory, setIsDeletingStory] = useState<boolean>(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const hasAutoRetriedRef = useRef<boolean>(false);
  const resumeTimeRef = useRef<number>(0);
  const lastAdvanceAtRef = useRef<number>(Date.now());
  const lastTimeRef = useRef<number>(0);
  const swipeStartYRef = useRef<number | null>(null);
  const bufferingTimerRef = useRef<number | null>(null);
  const holdHideTimerRef = useRef<number | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());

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

  useEffect(() => {
    return () => {
      if (bufferingTimerRef.current) window.clearTimeout(bufferingTimerRef.current);
      if (holdHideTimerRef.current) window.clearTimeout(holdHideTimerRef.current);
    };
  }, []);

  const startHoldPause = useCallback(() => {
    setIsPaused(true);
    if (holdHideTimerRef.current) window.clearTimeout(holdHideTimerRef.current);
    holdHideTimerRef.current = window.setTimeout(() => {
      setIsHoldingCleanView(true);
    }, 180);
  }, []);

  const endHoldPause = useCallback(() => {
    if (holdHideTimerRef.current) {
      window.clearTimeout(holdHideTimerRef.current);
      holdHideTimerRef.current = null;
    }
    setIsHoldingCleanView(false);
    setIsPaused(false);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    if (isOpen) {
      const validIndex = Math.max(0, Math.min(initialStoryIndex, (stories?.length || 1) - 1));
      setCurrentIndex(validIndex);
      setProgress(0);
      setIsLiked(false);
      setIsPaused(false);
      setIsHoldingCleanView(false);
      setShowEmojiPicker(false);
      setShowViewers(false);
      setReplyText('');
      setCurrentStorySec(0);
      setIsBuffering(false);
      setVideoError(false);
      hasAutoRetriedRef.current = false;
      resumeTimeRef.current = 0;
    }
  }, [isOpen, initialStoryIndex, stories?.length]);

  const handleNext = useCallback(() => {
    setProgress(0);
    setIsLiked(false);
    setShowEmojiPicker(false);
    setCurrentStorySec(0);
    setIsBuffering(false);
    setVideoError(false);
    hasAutoRetriedRef.current = false;
    resumeTimeRef.current = 0;
    if (currentIndex < (stories?.length || 0) - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      onClose();
    }
  }, [currentIndex, stories?.length, onClose]);

  const handlePrev = useCallback(() => {
    setProgress(0);
    setIsLiked(false);
    setShowEmojiPicker(false);
    setCurrentStorySec(0);
    setIsBuffering(false);
    setVideoError(false);
    hasAutoRetriedRef.current = false;
    resumeTimeRef.current = 0;
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  const currentStory = stories[currentIndex] || stories[0];
  const isVideoStory = Boolean(currentStory?.videoUrl || currentStory?.mediaType === 'video');
  const hasAudioTrack = Boolean(currentStory?.audioUrl);
  const effectiveDurationSec =
    currentStory?.trimEnd && currentStory.trimEnd > (currentStory.trimStart || 0)
      ? Math.max(3, Math.round(currentStory.trimEnd - (currentStory.trimStart || 0)))
      : currentStory?.duration || 5;
  const durationMs = Math.max(4000, Math.min(30000, effectiveDurationSec * 1000));

  useBackHandler(isOpen, () => {
    if (showViewers) {
      setShowViewers(false);
      return;
    }
    onClose();
  });

  // Prioritize current story stream; warm next story after a brief delay
  useEffect(() => {
    if (!isOpen || !stories?.length) return;
    const warmStory = (st?: Story, priority: 'high' | 'normal' = 'normal') => {
      if (!st) return;
      const isVid = Boolean(st.videoUrl || st.mediaType === 'video');
      if (isVid && st.telegramFileId) {
        fetch(`/api/media/warm/${encodeURIComponent(st.telegramFileId)}?type=video&priority=${priority}`, {
          method: 'GET',
        }).catch(() => {});
      }
    };
    warmStory(stories[currentIndex], 'high');
    const timer = window.setTimeout(() => warmStory(stories[currentIndex + 1], 'normal'), 750);
    return () => window.clearTimeout(timer);
  }, [isOpen, currentIndex, stories]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted || Boolean(currentStory?.muteOriginalAudio);
    }
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted, currentStory?.muteOriginalAudio]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a || !hasAudioTrack || !isOpen) return;
    if (isPaused || showViewers || showEmojiPicker || confirmDeleteOpen) {
      a.pause();
    } else {
      a.muted = isMuted;
      a.playbackRate = currentStory?.videoSpeed || 1;
      a.play().catch((err) => {
        if (err?.name === 'NotAllowedError' && !a.muted) {
          a.muted = true;
          setIsMuted(true);
          a.play().catch(() => {});
        }
      });
    }
  }, [isPaused, showViewers, showEmojiPicker, confirmDeleteOpen, hasAudioTrack, isOpen, currentStory?.id, currentStory?.videoSpeed, isMuted]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !isVideoStory || !isOpen) {
      clearBufferingIndicator();
      return;
    }
    if (isPaused || showViewers || showEmojiPicker || confirmDeleteOpen) {
      v.pause();
      clearBufferingIndicator();
    } else {
      setVideoError(false);
      v.playbackRate = currentStory?.videoSpeed || 1;
      lastAdvanceAtRef.current = Date.now();
      const startSec = currentStory?.trimStart || 0;
      if (startSec > 0.25 && v.currentTime < startSec) {
        try {
          v.currentTime = startSec;
        } catch {}
      }
      lastTimeRef.current = v.currentTime || 0;
      if (v.readyState < 2) scheduleBufferingIndicator();
      else clearBufferingIndicator();
      const p = v.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (v.readyState >= 3 || !v.paused) clearBufferingIndicator();
        }).catch((err) => {
          if (err?.name === 'NotAllowedError' && !v.muted) {
            v.muted = true;
            setIsMuted(true);
            v.play().catch(() => clearBufferingIndicator());
          } else {
            clearBufferingIndicator();
          }
        });
      }
    }
  }, [isPaused, showViewers, showEmojiPicker, confirmDeleteOpen, isVideoStory, isOpen, currentStory?.id, currentStory?.videoSpeed, retryKey, clearBufferingIndicator, scheduleBufferingIndicator]);

  useEffect(() => {
    if (!isOpen || !isVideoStory || !isBuffering || isPaused || showViewers || videoError) return;
    lastAdvanceAtRef.current = Date.now();
    const interval = window.setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      if (v.readyState >= 3 || v.currentTime > lastTimeRef.current + 0.05) {
        lastTimeRef.current = v.currentTime;
        lastAdvanceAtRef.current = Date.now();
        setIsBuffering(false);
        return;
      }
      if (Date.now() - lastAdvanceAtRef.current >= 25000) {
        if (!hasAutoRetriedRef.current) {
          hasAutoRetriedRef.current = true;
          resumeTimeRef.current = v.currentTime || 0;
          lastAdvanceAtRef.current = Date.now();
          setRetryKey((k) => k + 1);
        } else {
          setIsBuffering(false);
          setVideoError(true);
        }
      }
    }, 2500);
    return () => window.clearInterval(interval);
  }, [isOpen, isVideoStory, isBuffering, isPaused, showViewers, videoError]);

  // Auto-progress timer for photo stories (video stories sync via onTimeUpdate with fallback)
  useEffect(() => {
    if (!isOpen || isPaused || showViewers || showEmojiPicker || confirmDeleteOpen || !stories?.length || isVideoStory) return;

    const stepTime = 50;
    const stepIncrement = (stepTime / durationMs) * 100;

    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) return 100;
        return Math.min(100, prev + stepIncrement);
      });
    }, stepTime);

    return () => clearInterval(interval);
  }, [isOpen, currentIndex, isPaused, showViewers, confirmDeleteOpen, stories?.length, isVideoStory, durationMs]);

  useEffect(() => {
    if (progress >= 100) {
      handleNext();
    }
  }, [progress, handleNext]);

  // Record real-time story view in Firestore (deduplicated per story + viewer)
  useEffect(() => {
    const activeStory = stories[currentIndex] || stories[0];
    if (!isOpen || !activeStory?.id || !currentUser?.uid) return;
    if (activeStory.authorId === currentUser.uid) return;

    const viewDocId = `${activeStory.id}_${currentUser.uid}`;
    if (recordedViewsRef.current.has(viewDocId)) return;
    recordedViewsRef.current.add(viewDocId);

    let cancelled = false;
    (async () => {
      try {
        const viewRef = doc(db, 'storyViews', viewDocId);
        const existingSnap = await getDoc(viewRef).catch(() => null);
        if (cancelled) return;

        const alreadyViewed = Boolean(existingSnap && existingSnap.exists());
        if (alreadyViewed && existingSnap?.data()?.liked) {
          setIsLiked(true);
        }

        await setDoc(
          viewRef,
          {
            id: viewDocId,
            storyId: activeStory.id,
            viewerId: currentUser.uid,
            viewerUsername: currentUser.username,
            viewerDisplayName: currentUser.displayName,
            viewerPhotoURL: currentUser.photoURL || '',
            viewerHasGoldCrown: !!currentUser.hasGoldCrown,
            viewedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (!alreadyViewed) {
          await setDoc(
            doc(db, 'stories', activeStory.id),
            {
              viewsCount: increment(1),
            },
            { merge: true }
          );
        }
      } catch (e) {
        recordedViewsRef.current.delete(viewDocId);
        console.warn('Record story view note:', e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, currentIndex, stories, currentUser?.uid]);

  // Real-time story viewers listener
  useEffect(() => {
    const activeStory = stories[currentIndex] || stories[0];
    if (!isOpen || !activeStory?.id) {
      setRealViewers([]);
      return;
    }
    try {
      const q = query(collection(db, 'storyViews'), where('storyId', '==', activeStory.id));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const viewersList: any[] = [];
          snap.forEach((d) => {
            viewersList.push({ id: d.id, ...d.data() });
          });
          setRealViewers(viewersList);
          if (currentUser?.uid) {
            const mine = viewersList.find((v) => v.viewerId === currentUser.uid);
            if (mine && typeof mine.liked === 'boolean') {
              setIsLiked(mine.liked);
            }
          }
        },
        (err) => {
          console.warn('Real-time story viewers listener note:', err);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentIndex, stories, currentUser?.uid]);

  if (!isOpen || !stories?.length || !currentStory) return null;

  const isOwnStory = currentStory.authorId === currentUser?.uid;
  const overlayText = currentStory.textOverlay || currentStory.caption;
  const baseStoryCssFilter =
    currentStory.filter &&
    FILTER_CANVAS_CSS[currentStory.filter] &&
    FILTER_CANVAS_CSS[currentStory.filter] !== 'none'
      ? FILTER_CANVAS_CSS[currentStory.filter]
      : '';
  const enhanceStoryCssFilter = currentStory.enhance
    ? 'brightness(1.06) contrast(1.08) saturate(1.12)'
    : '';
  const combinedStoryFilter =
    [baseStoryCssFilter, enhanceStoryCssFilter].filter(Boolean).join(' ') || undefined;
  const storyTransforms: string[] = [];
  if (currentStory.videoRotation) storyTransforms.push(`rotate(${currentStory.videoRotation}deg)`);
  if (currentStory.videoFlipX) storyTransforms.push('scaleX(-1)');
  const combinedStoryTransform = storyTransforms.length > 0 ? storyTransforms.join(' ') : undefined;
  const storyMediaStyle: React.CSSProperties | undefined =
    combinedStoryFilter || combinedStoryTransform
      ? {
          ...(combinedStoryFilter ? { filter: combinedStoryFilter } : {}),
          ...(combinedStoryTransform ? { transform: combinedStoryTransform } : {}),
        }
      : undefined;

  const overlayPillClass =
    currentStory.overlayStyle === 'solid'
      ? 'inline-block bg-white text-black text-xs px-4 py-1.5 rounded-xl font-extrabold shadow-lg'
      : currentStory.overlayStyle === 'classic'
      ? 'inline-block text-white text-base font-black drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] px-3 py-1'
      : 'inline-block bg-black/60 backdrop-blur-md text-white text-xs px-3.5 py-1.5 rounded-full shadow-lg font-medium';

  const sendStoryDmMessage = async (messageBody: string, previewLabel: string) => {
    if (!currentStory || !currentUser) return;
    const convKey = [currentUser.uid, currentStory.authorId].sort().join('_');
    const convRef = doc(db, 'conversations', convKey);

    // Ensure parent conversation exists with currentUser as participant before creating message
    await setDoc(
      convRef,
      {
        id: convKey,
        participants: [currentUser.uid, currentStory.authorId],
        participantUsers: {
          [currentUser.uid]: {
            uid: currentUser.uid,
            username: currentUser.username,
            displayName: currentUser.displayName,
            photoURL: currentUser.photoURL || '',
            hasGoldCrown: !!currentUser.hasGoldCrown,
            isVerified: !!currentUser.isVerified,
          },
          [currentStory.authorId]: {
            uid: currentStory.authorId,
            username: currentStory.authorUsername,
            displayName: currentStory.authorDisplayName || currentStory.authorUsername,
            photoURL: currentStory.authorPhotoURL || '',
            hasGoldCrown: !!currentStory.authorHasGoldCrown,
            isVerified: !!currentStory.authorIsVerified,
          },
        },
        lastMessage: previewLabel,
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        unreadBy: [currentStory.authorId],
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    const msgId = `msg_story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const msgRef = doc(db, 'conversations', convKey, 'messages', msgId);
    await setDoc(msgRef, {
      id: msgId,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      text: messageBody,
      messageType: 'text',
      status: 'sent',
      deliveredTo: [],
      readBy: [currentUser.uid],
      createdAt: serverTimestamp(),
    });
  };

  const handleSendStoryReply = async () => {
    if (!replyText.trim() || !currentStory) return;
    if (!currentUser) {
      showToast('রিপ্লাই পাঠাতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    const text = replyText.trim();
    setReplyText('');

    try {
      await sendStoryDmMessage(`Replied to your story: "${text}"`, `Replied to story: ${text}`);
      showToast(`Reply sent to @${currentStory.authorUsername}!`);
    } catch {
      showToast('রিপ্লাই পাঠানো যায়নি। পুনরায় চেষ্টা করুন।');
    }
  };

  const handleQuickReactEmoji = async (emoji: string) => {
    setShowEmojiPicker(false);
    if (!currentUser) {
      showToast('রিঅ্যাক্ট করতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    setBurstEmoji(emoji);
    window.setTimeout(() => setBurstEmoji(null), 900);
    try {
      await sendStoryDmMessage(`Reacted ${emoji} to your story`, `Reacted ${emoji} to story`);
      showToast(`Sent ${emoji} to @${currentStory.authorUsername}`);
    } catch {
      showToast('রিঅ্যাকশন পাঠানো যায়নি');
    }
  };

  const handleShareStory = async () => {
    const shareUrl = `${window.location.origin}/#story-${currentStory.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${currentStory.authorUsername}'s Story on Social City`,
          text: `Check out @${currentStory.authorUsername}'s story on Social City!`,
          url: shareUrl,
        });
        showToast('Story shared!');
        return;
      } catch {}
    }
    const ok = await copyToClipboardSafe(shareUrl);
    showToast(ok ? 'Story link copied to clipboard!' : 'লিঙ্ক কপি করা যায়নি');
  };

  const handleToggleLikeStory = async () => {
    if (!currentUser?.uid) {
      showToast('লাইক দিতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (!currentStory?.id) return;
    const prevLiked = isLiked;
    const nextLiked = !prevLiked;
    setIsLiked(nextLiked);

    const viewDocId = `${currentStory.id}_${currentUser.uid}`;
    try {
      await setDoc(
        doc(db, 'storyViews', viewDocId),
        {
          id: viewDocId,
          storyId: currentStory.id,
          viewerId: currentUser.uid,
          viewerUsername: currentUser.username,
          viewerDisplayName: currentUser.displayName,
          viewerPhotoURL: currentUser.photoURL || '',
          viewerHasGoldCrown: !!currentUser.hasGoldCrown,
          liked: nextLiked,
          viewedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await setDoc(
        doc(db, 'stories', currentStory.id),
        { reactionsCount: increment(nextLiked ? 1 : -1) },
        { merge: true }
      );
      if (nextLiked && currentStory.authorId !== currentUser.uid) {
        const notifId = `notif_storylike_${currentUser.uid}_${currentStory.id}`;
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientId: currentStory.authorId,
          senderId: currentUser.uid,
          senderUsername: currentUser.username,
          senderDisplayName: currentUser.displayName,
          senderPhotoURL: currentUser.photoURL || '',
          senderHasGoldCrown: !!currentUser.hasGoldCrown,
          type: 'like',
          postImageUrl: currentStory.coverImageUrl || currentStory.imageUrl || '',
          commentText: 'liked your story.',
          read: false,
          isRead: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      setIsLiked(prevLiked);
      showToast('লাইক সেভ করা যায়নি');
    }
  };

  const handleDeleteMyStory = async () => {
    if (!currentStory?.id || !currentUser?.uid || isDeletingStory) return;
    const targetStory = currentStory;
    setIsDeletingStory(true);
    try {
      // Delete Firestore document first so we never orphan a story pointing to deleted Telegram media
      await deleteDoc(doc(db, 'stories', targetStory.id));
      try {
        const cached = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
        safeLocalStorageSet(
          'aissymon_custom_stories',
          JSON.stringify(compactStoriesForCache(cached.filter((s: any) => s.id !== targetStory.id), 15))
        );
      } catch {}
      showToast('স্টোরি ডিলিট করা হয়েছে');
      setIsDeletingStory(false);
      setConfirmDeleteOpen(false);
      onClose();
      // Cleanup Telegram storage in the background so UI never stays spinning
      void deleteTelegramMedia({
        telegramMessageId: targetStory.telegramMessageId,
        uniqueMediaId: targetStory.uniqueMediaId,
        telegramChatId: targetStory.telegramChatId,
      }).catch(() => {});
    } catch (e) {
      console.warn('Delete story error:', e);
      showToast('স্টোরি ডিলিট করা যায়নি। পুনরায় চেষ্টা করুন।');
      setIsDeletingStory(false);
      setConfirmDeleteOpen(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 md:p-4 select-none">
        <div className="w-full md:max-w-[460px] h-[100dvh] md:h-[92dvh] md:rounded-3xl md:border md:border-neutral-800 relative bg-neutral-950 flex flex-col justify-between overflow-hidden shadow-2xl">
          {toastMessage && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-black/90 border border-white/20 text-white text-xs font-bold shadow-xl flex items-center space-x-1.5 pointer-events-none">
              <Check size={13} className="text-emerald-400" />
              <span>{toastMessage}</span>
            </div>
          )}

          {/* Top Segmented Progress Bars */}
          <div
            className={`absolute top-2 inset-x-0 px-3 z-30 flex items-center space-x-1 transition-opacity duration-150 ${
              isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            {(stories || []).map((s, idx) => {
              let barWidth = 0;
              if (idx < currentIndex) barWidth = 100;
              else if (idx === currentIndex) barWidth = progress;

              return (
                <div key={s.id} className="flex-1 h-0.5 bg-white/30 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Top Story Header */}
          <div
            className={`absolute top-5 inset-x-0 px-3 z-30 flex items-center justify-between text-white transition-opacity duration-150 ${
              isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            <div
              onClick={() => {
                if (onViewProfile) onViewProfile(currentStory.authorId);
              }}
              className="flex items-center space-x-2.5 cursor-pointer"
            >
              <Avatar
                src={currentStory.authorPhotoURL}
                alt={currentStory.authorUsername}
                size="sm"
                hasGoldCrown={currentStory.authorHasGoldCrown}
              />
              <div className="flex items-center space-x-1">
                <span className="font-bold text-xs shadow-xs drop-shadow-md">
                  {currentStory.authorUsername}
                </span>
                {currentStory.authorIsVerified && <VerifiedBadge size={13} />}
                {currentStory.audience === 'close_friends' && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-extrabold inline-flex items-center space-x-0.5 shadow-xs">
                    <Star size={9} className="fill-white" />
                    <span>Close Friends</span>
                  </span>
                )}
                <span className="text-white/70 text-xs ml-1">• 24h</span>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {(isVideoStory || hasAudioTrack) && (
                <button
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-1.5 rounded-full bg-black/40 text-white/90 hover:text-white active:scale-90 cursor-pointer"
                  aria-label="Toggle Mute"
                >
                  {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              )}
              {isOwnStory && (
                <button
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={isDeletingStory}
                  className="p-1 rounded-full text-white/80 hover:text-rose-400 active:scale-90 transition-colors disabled:opacity-50"
                  title="Delete story"
                  aria-label="Delete story"
                >
                  {isDeletingStory ? <Loader2 size={18} className="animate-spin" /> : <Trash2 size={20} />}
                </button>
              )}
              <button
                onClick={onClose}
                className="p-1 rounded-full text-white/90 hover:text-white active:scale-90"
              >
                <X size={24} />
              </button>
            </div>
          </div>

          {/* Story Media & Touch Navigation Zones */}
          <div
            className="flex-1 relative w-full h-full flex items-center justify-center bg-black"
            onMouseDown={startHoldPause}
            onMouseUp={endHoldPause}
            onMouseLeave={endHoldPause}
            onTouchStart={(e) => {
              startHoldPause();
              swipeStartYRef.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              endHoldPause();
              if (swipeStartYRef.current !== null && e.changedTouches[0]) {
                const dy = e.changedTouches[0].clientY - swipeStartYRef.current;
                swipeStartYRef.current = null;
                if (dy > 90 && !showViewers) {
                  onClose();
                }
              }
            }}
            onTouchCancel={endHoldPause}
          >
            {isVideoStory && currentStory.videoUrl ? (
              !videoError ? (
                <>
                  <video
                    ref={videoRef}
                    key={`${currentStory.id}_${retryKey}`}
                    src={currentStory.videoUrl}
                    poster={(currentStory.coverImageUrl || currentStory.imageUrl) || undefined}
                    autoPlay
                    playsInline
                    preload="auto"
                    muted={isMuted || Boolean(currentStory.muteOriginalAudio)}
                    onLoadedMetadata={() => {
                      const v = videoRef.current;
                      if (v) v.playbackRate = currentStory.videoSpeed || 1;
                      const trimStartVal = currentStory.trimStart || 0;
                      if (v && resumeTimeRef.current > 0.5 && resumeTimeRef.current < (v.duration || 1e9) - 0.5) {
                        try {
                          v.currentTime = resumeTimeRef.current;
                        } catch {}
                        resumeTimeRef.current = 0;
                      } else if (v && trimStartVal > 0.25 && v.duration > trimStartVal) {
                        try {
                          v.currentTime = trimStartVal;
                        } catch {}
                      }
                      clearBufferingIndicator();
                      setVideoError(false);
                    }}
                    onLoadedData={() => {
                      clearBufferingIndicator();
                      setVideoError(false);
                    }}
                    onCanPlay={() => clearBufferingIndicator()}
                    onCanPlayThrough={() => clearBufferingIndicator()}
                    onProgress={() => {
                      const v = videoRef.current;
                      if (v && v.readyState >= 3) clearBufferingIndicator();
                    }}
                    onPlaying={() => {
                      hasAutoRetriedRef.current = false;
                      lastAdvanceAtRef.current = Date.now();
                      clearBufferingIndicator();
                      setVideoError(false);
                    }}
                    onWaiting={() => {
                      const v = videoRef.current;
                      if (!isPaused && !showViewers && (!v || v.readyState < 3)) {
                        scheduleBufferingIndicator();
                      }
                    }}
                    onStalled={() => {
                      const v = videoRef.current;
                      if (!isPaused && !showViewers && (!v || v.readyState < 3)) {
                        scheduleBufferingIndicator();
                      }
                    }}
                    onError={() => {
                      if (!hasAutoRetriedRef.current) {
                        hasAutoRetriedRef.current = true;
                        resumeTimeRef.current = videoRef.current?.currentTime || 0;
                        scheduleBufferingIndicator();
                        window.setTimeout(() => setRetryKey((k) => k + 1), 450);
                        return;
                      }
                      clearBufferingIndicator();
                      setVideoError(true);
                    }}
                    onTimeUpdate={() => {
                      if (isBuffering || bufferingTimerRef.current) clearBufferingIndicator();
                      const v = videoRef.current;
                      if (v) {
                        setCurrentStorySec(v.currentTime || 0);
                        lastTimeRef.current = v.currentTime;
                        lastAdvanceAtRef.current = Date.now();
                        const tStart = currentStory.trimStart || 0;
                        const tEnd = currentStory.trimEnd || 0;
                        if (tEnd > tStart && v.currentTime >= tEnd) {
                          setProgress(100);
                          return;
                        }
                        const span = tEnd > tStart ? tEnd - tStart : v.duration;
                        if (span > 0) {
                          const elapsed = Math.max(0, v.currentTime - (tEnd > tStart ? tStart : 0));
                          setProgress(Math.min(100, (elapsed / span) * 100));
                        }
                      }
                    }}
                    onEnded={() => setProgress(100)}
                    style={storyMediaStyle}
                    className={`w-full h-full bg-black select-none pointer-events-none ${
                      currentStory.videoFit === 'cover' ? 'object-cover' : 'object-contain'
                    }`}
                  />
                  {isBuffering && !isPaused && !showViewers && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-25">
                      <div className="w-11 h-11 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center">
                        <Loader2 size={22} className="text-white animate-spin" />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="relative w-full h-full flex flex-col items-center justify-center bg-black text-white p-6 space-y-3 z-30">
                  <p className="text-xs font-semibold text-white/90">স্টোরি ভিডিও লোড হতে সমস্যা হয়েছে</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      hasAutoRetriedRef.current = false;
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
              )
            ) : (currentStory.imageUrl || currentStory.coverImageUrl) ? (
              <img
                src={currentStory.imageUrl || currentStory.coverImageUrl}
                alt={overlayText || 'Story photo'}
                style={storyMediaStyle}
                className="w-full h-full object-contain bg-black select-none pointer-events-none"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full bg-black" />
            )}

            {currentStory.audioUrl && (
              <audio
                ref={audioRef}
                key={`${currentStory.id}_aud`}
                src={currentStory.audioUrl}
                loop
                muted={isMuted}
                preload="auto"
              />
            )}

            <MediaOverlaysLayer
              textOverlays={currentStory.textOverlays}
              stickerOverlays={currentStory.stickerOverlays}
              drawStrokes={currentStory.drawStrokes}
              currentTimeSec={isVideoStory ? currentStorySec : undefined}
            />

            {/* Floating Emoji Burst on Quick React */}
            <AnimatePresence>
              {burstEmoji && (
                <motion.div
                  initial={{ scale: 0.4, y: 20, opacity: 0 }}
                  animate={{ scale: 1.5, y: -40, opacity: 1 }}
                  exit={{ scale: 1.8, y: -90, opacity: 0 }}
                  transition={{ duration: 0.75, ease: 'easeOut' }}
                  className="absolute inset-0 flex items-center justify-center pointer-events-none z-40 text-6xl drop-shadow-2xl"
                >
                  {burstEmoji}
                </motion.div>
              )}
            </AnimatePresence>

            {currentStory.audioTitle && (
              <div className="absolute top-16 left-3 z-25 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white text-[10px] font-semibold flex items-center space-x-1 max-w-[70%] pointer-events-none">
                <Music size={10} className="shrink-0" />
                <span className="truncate">{currentStory.audioTitle}</span>
              </div>
            )}

            <div
              onClick={handlePrev}
              className="absolute inset-y-0 left-0 w-1/3 z-20 cursor-pointer"
            />
            <div
              onClick={handleNext}
              className="absolute inset-y-0 right-0 w-2/3 z-20 cursor-pointer"
            />

            {overlayText && (
              <div className="absolute bottom-20 inset-x-4 z-20 text-center pointer-events-none">
                <p className={overlayPillClass}>
                  {overlayText}
                </p>
              </div>
            )}
          </div>

          {/* Quick Reactions Popover Strip (Instagram Stories style) */}
          {!isOwnStory && showEmojiPicker && !isHoldingCleanView && (
            <div className="absolute bottom-16 inset-x-3 z-35 flex items-center justify-center">
              <div className="px-3 py-2 rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 flex items-center gap-2.5 shadow-2xl">
                {STORY_QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void handleQuickReactEmoji(emoji)}
                    className="w-10 h-10 rounded-full hover:bg-white/15 active:scale-125 transition-transform flex items-center justify-center text-2xl cursor-pointer"
                    aria-label={`React ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Story Action Footer */}
          <div
            className={`absolute bottom-3 inset-x-0 px-3 z-30 flex items-center space-x-2 text-white transition-opacity duration-150 ${
              isHoldingCleanView ? 'opacity-0 pointer-events-none' : 'opacity-100'
            }`}
          >
            {isOwnStory ? (
              <button
                onClick={() => setShowViewers(true)}
                className="w-full py-2.5 px-4 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center space-x-2 text-xs font-semibold hover:bg-white/30 active:scale-95 transition-all"
              >
                <Eye size={16} />
                <span>Seen by {realViewers.length > 0 ? realViewers.length : (currentStory.viewsCount || 0)} viewers</span>
              </button>
            ) : (
              <>
                <div className="flex-1 px-3.5 py-2.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 flex items-center gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onFocus={() => setShowEmojiPicker(true)}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && replyText.trim()) {
                        void handleSendStoryReply();
                      }
                    }}
                    placeholder={`Reply to ${currentStory.authorUsername}...`}
                    className="w-full bg-transparent text-xs text-white placeholder-white/70 focus:outline-hidden"
                  />
                  {replyText.trim() ? (
                    <button
                      onClick={handleSendStoryReply}
                      className="text-white font-bold text-xs hover:text-neutral-200 active:scale-90 transition-transform cursor-pointer"
                    >
                      <Send size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker((v) => !v)}
                      className="text-white/80 hover:text-white active:scale-90 transition-transform cursor-pointer"
                      aria-label="Quick emoji reactions"
                      title="Quick reactions"
                    >
                      <Smile size={17} />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => void handleToggleLikeStory()}
                  className="p-2 rounded-full hover:bg-white/20 active:scale-90 transition-transform cursor-pointer"
                >
                  <Heart
                    size={24}
                    className={`transition-colors ${
                      isLiked ? 'fill-rose-500 text-rose-500' : 'text-white'
                    }`}
                  />
                </button>

                <button
                  onClick={handleShareStory}
                  className="p-2 rounded-full hover:bg-white/20 active:scale-90 transition-transform cursor-pointer"
                >
                  <Send size={22} className="-rotate-12" />
                </button>
              </>
            )}
          </div>

          {showViewers && (
            <div className="absolute inset-0 bg-black/85 z-40 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
                <span className="font-bold text-sm text-white">
                  Story Viewers ({realViewers.length > 0 ? realViewers.length : (currentStory.viewsCount || 0)})
                </span>
                <button
                  onClick={() => setShowViewers(false)}
                  className="text-neutral-400 hover:text-white"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-3 space-y-3">
                {realViewers.length > 0 ? (
                  realViewers.map((v) => (
                    <div
                      key={v.id}
                      onClick={() => {
                        setShowViewers(false);
                        onClose();
                        onViewProfile?.(v.viewerId);
                      }}
                      className="flex items-center space-x-3 cursor-pointer hover:opacity-80 active:scale-98 transition-all"
                    >
                      <Avatar src={v.viewerPhotoURL} size="sm" hasGoldCrown={v.viewerHasGoldCrown} />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-semibold text-white truncate">@{v.viewerUsername}</span>
                        <span className="text-[10px] text-neutral-400">{v.viewerDisplayName || 'Viewer'}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-neutral-400 space-y-2">
                    <Eye size={24} className="text-neutral-600" />
                    <span className="text-xs font-semibold text-neutral-300">No viewers yet</span>
                    <span className="text-[11px] text-neutral-500">
                      When people view your story, they will appear here in real-time.
                    </span>
                  </div>
                )}
              </div>

              <button
                onClick={() => setShowViewers(false)}
                className="w-full py-2.5 rounded-xl bg-neutral-800 text-xs font-semibold text-white"
              >
                Close Viewers
              </button>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="এই স্টোরিটি ডিলিট করতে চান?"
        description="ডিলিট করলে এই স্টোরিটি স্থায়ীভাবে মুছে যাবে এবং ভিউয়ারদের কাছ থেকে সরে যাবে।"
        confirmText="হ্যাঁ, ডিলিট করুন"
        cancelText="বাতিল"
        loading={isDeletingStory}
        onConfirm={handleDeleteMyStory}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </AnimatePresence>
  );
};
