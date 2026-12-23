import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Heart,
  ThumbsDown,
  MoreVertical,
  MessageSquare,
  Trash2,
  Smile,
  Pencil,
  Flag,
  ChevronDown,
  ChevronUp,
  Check,
  Crown,
  Users,
  AtSign,
  Mic,
  Square,
  ArrowUp,
  Image as ImageIcon,
  BarChart2,
  Sparkles,
  Copy,
  Play,
  Pause,
  Reply,
  Film,
  Plus,
  Loader2,
  Images,
  Clock,
  Eye,
  Pin,
  MessageSquareOff,
} from 'lucide-react';
import { Post, Comment, CommentMediaItem, CommentPoll } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { MentionAutocompleteInput } from '../common/MentionAutocompleteInput';
import { EmojiPickerSheet, recordRecentEmoji } from '../common/EmojiPickerSheet';
import { ReportModal } from '../common/ReportModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  increment,
  runTransaction,
} from 'firebase/firestore';
import { formatPostLikes, getLogicalPostViews } from '../../utils/metricUtils';
import { sanitizeFirestoreData, parseFirestoreDate } from '../../utils/firestoreUtils';
import {
  startAudioRecording,
  stopAudioRecording,
  cancelAudioRecording,
  getLastMicError,
  getLastRecordingPeakLevel,
  voicePlayer,
} from '../../utils/audioUtils';
import { subscribeMediaPermissionChange } from '../../utils/mediaPermissions';
import { uploadMediaToTelegram, deleteTelegramMedia, captureVideoFrameAt } from '../../utils/telegramMedia';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import {
  CommentVoicePlayer,
  CommentPollCard,
  CommentPhotoGallery,
  CommentStickerBubble,
  CommentMediaLightbox,
} from './CommentThreadMedia';
import {
  STICKER_ITEMS,
  STICKER_CATEGORIES,
  StickerCategory,
  GIF_REACTION_ITEMS,
  GIF_CATEGORIES,
  GifCategory,
  CommentStickerArtwork,
  AnimatedReactionGifCard,
} from './CommentExpressions';

interface CommentsDrawerProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
  onTagClick?: (tag: string) => void;
  onRequireAuth?: (message?: string) => void;
}

type DrawerPanel = 'expression' | 'photo' | 'poll' | null;
type ExpressionTab = 'emoji' | 'stickers' | 'gif';

interface PendingCommentMedia {
  id: string;
  file: File;
  previewUrl: string;
  type: 'image' | 'live_photo';
  motionFile?: File;
}

const MAX_VOICE_SECONDS = 60;
const MAX_CAROUSEL_PHOTOS = 9;
const QUICK_EMOJIS = ['❤️', '😂', '😳', '🥺', '👏', '👍', '🔥'];

const formatRelativeCommentTime = (dateInput: any): string => {
  if (!dateInput) return '';
  const date = parseFirestoreDate(dateInput);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
};

const formatCountCommas = (n?: number): string => {
  const num = Math.max(0, Number(n) || 0);
  if (num >= 10000) return formatPostLikes(num);
  return num.toLocaleString();
};

const formatSecondsClock = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
};

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  post,
  isOpen,
  onClose,
  onViewProfile,
  onTagClick,
  onRequireAuth,
}) => {
  const { currentUser, isAdmin, allAccounts, followingIds } = useAuth();
  const [livePost, setLivePost] = useState<Post | null>(post);
  const [comments, setComments] = useState<Comment[]>([]);
  const [creatorPosts, setCreatorPosts] = useState<Post[]>([]);
  const [activeHeaderTab, setActiveHeaderTab] = useState<'comments' | 'creator_videos'>('comments');
  const [sortBy, setSortBy] = useState<'top' | 'newest'>('top');
  const [inputText, setInputText] = useState<string>('');
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    parentId: string;
    username: string;
  } | null>(null);
  const [likedCommentIds, setLikedCommentIds] = useState<string[]>([]);
  const [creatorLikedCommentIds, setCreatorLikedCommentIds] = useState<string[]>([]);
  const [dislikedCommentIds, setDislikedCommentIds] = useState<string[]>([]);
  const [userPollVotes, setUserPollVotes] = useState<Record<string, string>>({});
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [openMenuCommentId, setOpenMenuCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [reportingComment, setReportingComment] = useState<Comment | null>(null);
  const [pendingDeleteComment, setPendingDeleteComment] = useState<Comment | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);
  const [isSheetExpanded, setIsSheetExpanded] = useState<boolean>(false);
  const [isExpressionExpanded, setIsExpressionExpanded] = useState<boolean>(false);
  const [visibleLimit, setVisibleLimit] = useState<number>(25);

  // TikTok "Say More in the Comments" on-demand drawer & rich media states (collapsed by default)
  const [activeDrawer, setActiveDrawer] = useState<DrawerPanel>(null);
  const [expressionTab, setExpressionTab] = useState<ExpressionTab>('emoji');
  const [stickerCategory, setStickerCategory] = useState<'All' | StickerCategory>('All');
  const [gifCategory, setGifCategory] = useState<GifCategory>('All');
  const [gifSearch, setGifSearch] = useState<string>('');
  const [isSubmittingMedia, setIsSubmittingMedia] = useState<boolean>(false);
  const [uploadStageLabel, setUploadStageLabel] = useState<string>('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const exprDragStartYRef = useRef<number | null>(null);

  // Voice Comments (up to 60s)
  const [voiceMode, setVoiceMode] = useState<'idle' | 'preparing' | 'recording' | 'denied' | 'preview'>('idle');
  const [voiceDenyMessage, setVoiceDenyMessage] = useState<string>('');
  const [voiceSeconds, setVoiceSeconds] = useState<number>(0);
  const [liveWaveBars, setLiveWaveBars] = useState<number[]>(() =>
    Array.from({ length: 20 }, () => 22)
  );
  const [recordedVoice, setRecordedVoice] = useState<{
    blob: Blob;
    mimeType: string;
    dataUrl: string;
    durationSeconds: number;
    waveform: number[];
  } | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);

  // Creator Comment Polls (up to 5 options + timeframe)
  const [pollQuestion, setPollQuestion] = useState<string>('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationHours, setPollDurationHours] = useState<number>(24);
  const [pendingPoll, setPendingPoll] = useState<CommentPoll | null>(null);

  // Photo Carousel (up to 9) & Live Photos
  const [pendingMedia, setPendingMedia] = useState<PendingCommentMedia[]>([]);
  const [lightboxState, setLightboxState] = useState<{
    items: CommentMediaItem[];
    index: number;
  } | null>(null);

  const dragStartYRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceSecRef = useRef<number>(0);
  const liveWaveBarsRef = useRef<number[]>(liveWaveBars);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const livePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingMediaRef = useRef<PendingCommentMedia[]>([]);

  useEffect(() => {
    liveWaveBarsRef.current = liveWaveBars;
  }, [liveWaveBars]);

  useEffect(() => {
    pendingMediaRef.current = pendingMedia;
  }, [pendingMedia]);

  useEffect(() => {
    if (!isOpen || voiceMode !== 'denied') return;
    return subscribeMediaPermissionChange('microphone', () => {
      void handleStartVoiceRecording(true);
    });
  }, [isOpen, voiceMode]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      cancelAudioRecording();
      voicePlayer.stop();
      pendingMediaRef.current.forEach((m) => URL.revokeObjectURL(m.previewUrl));
    };
  }, []);

  useEffect(() => {
    setLivePost(post);
    if (!isOpen) {
      setEditingCommentId(null);
      setOpenMenuCommentId(null);
      setReplyingTo(null);
      setIsSheetExpanded(false);
      setVisibleLimit(25);
      setActiveHeaderTab('comments');
      setActiveDrawer(null);
      setExpressionTab('emoji');
      setStickerCategory('All');
      setGifCategory('All');
      setComposerError(null);
      setVoiceDenyMessage('');
      setLightboxState(null);
      setPendingPoll(null);
      setPollQuestion('');
      setPollOptions(['', '']);
      setPollDurationHours(24);
      setRecordedVoice(null);
      setVoiceMode('idle');
      setVoiceSeconds(0);
      setIsPreviewPlaying(false);
      voicePlayer.stop();
      cancelAudioRecording();
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
        voiceTimerRef.current = null;
      }
      pendingMediaRef.current.forEach((m) => URL.revokeObjectURL(m.previewUrl));
      setPendingMedia([]);
    }
  }, [post, isOpen]);

  // Real-time listener for user's liked comments
  useEffect(() => {
    if (!isOpen || !currentUser?.uid) {
      setLikedCommentIds([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'commentLikes'),
        where('userId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const ids = new Set<string>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data && data.commentId) {
              ids.add(data.commentId);
            }
          });
          setLikedCommentIds(Array.from(ids));
        },
        (err) => {
          console.warn('Comment likes listener note:', err);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentUser?.uid]);

  // Real-time listener for user's poll votes in comments
  useEffect(() => {
    if (!isOpen || !currentUser?.uid || !post?.id) {
      setUserPollVotes({});
      return;
    }
    try {
      const q = query(
        collection(db, 'commentPollVotes'),
        where('postId', '==', post.id),
        where('userId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const map: Record<string, string> = {};
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d?.commentId && d?.optionId) {
              map[String(d.commentId)] = String(d.optionId);
            }
          });
          setUserPollVotes(map);
        },
        () => {}
      );
      return () => unsub();
    } catch {
      setUserPollVotes({});
    }
  }, [isOpen, currentUser?.uid, post?.id]);

  // Real-time listener for comments liked by the post creator (to show TikTok creator-liked heart avatar badge)
  useEffect(() => {
    if (!isOpen || !post?.id || !post?.authorId) {
      setCreatorLikedCommentIds([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'commentLikes'),
        where('postId', '==', post.id),
        where('userId', '==', post.authorId)
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const ids = new Set<string>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data?.commentId) ids.add(data.commentId);
          });
          setCreatorLikedCommentIds(Array.from(ids));
        },
        () => {}
      );
      return () => unsub();
    } catch {
      setCreatorLikedCommentIds([]);
    }
  }, [isOpen, post?.id, post?.authorId]);

  // Real-time listener for creator's videos/posts (for "Creator videos" tab)
  useEffect(() => {
    if (!isOpen || activeHeaderTab !== 'creator_videos' || !livePost?.authorId) return;
    try {
      const q = query(collection(db, 'posts'), where('authorId', '==', livePost.authorId));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: Post[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (d.isArchived) return;
            list.push({
              ...d,
              id: docSnap.id,
              createdAt: parseFirestoreDate(d.createdAt),
            } as Post);
          });
          list.sort(
            (a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime()
          );
          setCreatorPosts(list);
        },
        () => {}
      );
      return () => unsub();
    } catch {
      setCreatorPosts([]);
    }
  }, [isOpen, activeHeaderTab, livePost?.authorId]);

  // Real-time post listener
  useEffect(() => {
    if (!isOpen || !post?.id) return;
    try {
      const postRef = doc(db, 'posts', post.id);
      const unsubPost = onSnapshot(
        postRef,
        (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            setLivePost((prev) =>
              prev
                ? ({
                    ...prev,
                    ...data,
                    id: docSnap.id,
                    likesCount: Math.max(0, data.likesCount ?? prev.likesCount ?? 0),
                    commentsCount: Math.max(0, data.commentsCount ?? prev.commentsCount ?? 0),
                    createdAt: parseFirestoreDate(
                      data.createdAt,
                      parseFirestoreDate(prev.createdAt).getTime()
                    ),
                  } as Post)
                : null
            );
          }
        },
        (err) => {
          console.warn('CommentsDrawer livePost listener note:', err);
        }
      );
      return () => unsubPost();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, post?.id]);

  // Real-time Firestore comments listener
  useEffect(() => {
    if (!isOpen || !post?.id) {
      setComments([]);
      return;
    }

    try {
      const q = query(collection(db, 'comments'), where('postId', '==', post.id));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const commentsMap = new Map<string, Comment>();
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            commentsMap.set(docSnap.id, {
              ...d,
              id: docSnap.id,
              createdAt: parseFirestoreDate(d.createdAt),
            } as Comment);
          });

          const liveComments = Array.from(commentsMap.values());
          liveComments.sort(
            (a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime()
          );
          setComments(liveComments);
        },
        (err) => {
          console.warn('Comments listener note:', err);
        }
      );

      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, post?.id]);

  // Hidden words list configured by viewer or post author
  const hiddenWordsList = useMemo(() => {
    const postOwner = allAccounts.find((a) => a.uid === livePost?.authorId);
    const words = [
      ...(currentUser?.hiddenWords || []),
      ...(postOwner?.hiddenWords || []),
    ]
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
    return Array.from(new Set(words));
  }, [currentUser?.hiddenWords, allAccounts, livePost?.authorId]);

  // Filter hidden words & group comments into top-level threads and nested replies
  const { topLevelComments, repliesByParent, visibleCount } = useMemo(() => {
    const filteredComments = comments.filter((c) => {
      if (currentUser?.uid && c.authorId === currentUser.uid) return true;
      if (hiddenWordsList.length === 0) return true;
      const lower = (c.text || '').toLowerCase();
      return !hiddenWordsList.some((w) => lower.includes(w));
    });

    const idSet = new Set(filteredComments.map((c) => c.id));
    const top: Comment[] = [];
    const byParent: Record<string, Comment[]> = {};

    filteredComments.forEach((c) => {
      if (c.parentCommentId && idSet.has(c.parentCommentId)) {
        if (!byParent[c.parentCommentId]) byParent[c.parentCommentId] = [];
        byParent[c.parentCommentId].push(c);
      } else {
        top.push(c);
      }
    });

    Object.keys(byParent).forEach((pid) => {
      byParent[pid].sort(
        (a, b) => parseFirestoreDate(a.createdAt).getTime() - parseFirestoreDate(b.createdAt).getTime()
      );
    });

    top.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      if (sortBy === 'top') {
        const scoreA = (a.likesCount || 0) * 2 + (byParent[a.id]?.length || a.repliesCount || 0);
        const scoreB = (b.likesCount || 0) * 2 + (byParent[b.id]?.length || b.repliesCount || 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
      }
      return parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime();
    });

    return { topLevelComments: top, repliesByParent: byParent, visibleCount: filteredComments.length };
  }, [comments, hiddenWordsList, sortBy, currentUser?.uid]);

  if (!isOpen || !livePost) return null;

  const isPostOwner = Boolean(currentUser?.uid && currentUser.uid === livePost.authorId);
  const postOwnerAccount = allAccounts.find((a) => a.uid === livePost.authorId);
  const isBlockedForComment = Boolean(
    currentUser?.uid &&
      currentUser.uid !== livePost.authorId &&
      (postOwnerAccount?.blockedUsers?.includes(currentUser.uid) ||
        currentUser.blockedUsers?.includes(livePost.authorId))
  );
  const followerOnlyCommentBlocked = Boolean(
    currentUser?.uid &&
      currentUser.uid !== livePost.authorId &&
      postOwnerAccount?.preferences?.privacy?.allowCommentsFrom === 'followers' &&
      !followingIds.includes(livePost.authorId)
  );
  const commentsDisabledReason = livePost.hideComments
    ? 'Comments are turned off for this post.'
    : isBlockedForComment
    ? 'You cannot comment on this post.'
    : followerOnlyCommentBlocked
    ? 'Only followers can comment on this post.'
    : null;

  const showComposerError = (msg: string) => {
    setComposerError(msg);
    window.setTimeout(() => {
      setComposerError((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const persistComment = async (payload: {
    text: string;
    commentType?: Comment['commentType'];
    voiceUrl?: string;
    voiceDuration?: number;
    voiceWaveform?: number[];
    voiceMediaMeta?: any;
    mediaItems?: CommentMediaItem[];
    poll?: CommentPoll;
    stickerId?: string;
    stickerLabel?: string;
    gifId?: string;
    gifUrl?: string;
    gifTitle?: string;
    gifBgGradient?: string;
    gifEmoji?: string;
  }) => {
    if (!currentUser) {
      onRequireAuth?.('কমেন্ট করতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (commentsDisabledReason) {
      showComposerError(commentsDisabledReason);
      return;
    }
    if (isSubmittingMedia && (!payload.commentType || payload.commentType === 'text')) {
      return;
    }

    const baseText = payload.text.trim();
    const commentText =
      replyingTo && baseText && !baseText.startsWith(`@${replyingTo.username}`)
        ? `@${replyingTo.username} ${baseText}`
        : replyingTo && !baseText
        ? `@${replyingTo.username}`
        : baseText;

    const commentId = `comment_${Date.now()}_${currentUser.uid}`;
    const prevReplyingTo = replyingTo;
    const parentId = replyingTo?.parentId;

    const newComment: Comment = {
      id: commentId,
      postId: livePost.id,
      ...(parentId ? { parentCommentId: parentId } : {}),
      authorId: currentUser.uid,
      authorUsername: currentUser.username,
      authorDisplayName: currentUser.displayName,
      authorPhotoURL: currentUser.photoURL,
      authorIsVerified: currentUser.isVerified,
      authorHasGoldCrown: currentUser.hasGoldCrown,
      text: commentText,
      commentType: payload.commentType || 'text',
      ...(payload.voiceUrl ? { voiceUrl: payload.voiceUrl } : {}),
      ...(payload.voiceDuration ? { voiceDuration: payload.voiceDuration } : {}),
      ...(payload.voiceWaveform ? { voiceWaveform: payload.voiceWaveform } : {}),
      ...(payload.voiceMediaMeta ? { voiceMediaMeta: payload.voiceMediaMeta } : {}),
      ...(payload.mediaItems && payload.mediaItems.length > 0 ? { mediaItems: payload.mediaItems } : {}),
      ...(payload.poll ? { poll: payload.poll } : {}),
      ...(payload.stickerId ? { stickerId: payload.stickerId } : {}),
      ...(payload.stickerLabel ? { stickerLabel: payload.stickerLabel } : {}),
      ...(payload.gifId ? { gifId: payload.gifId } : {}),
      ...(payload.gifUrl ? { gifUrl: payload.gifUrl } : {}),
      ...(payload.gifTitle ? { gifTitle: payload.gifTitle } : {}),
      ...(payload.gifBgGradient ? { gifBgGradient: payload.gifBgGradient } : {}),
      ...(payload.gifEmoji ? { gifEmoji: payload.gifEmoji } : {}),
      likesCount: 0,
      repliesCount: 0,
      createdAt: new Date(),
    };

    setComments((prev) => [newComment, ...prev.filter((c) => c.id !== newComment.id)]);
    if (parentId) {
      setExpandedThreads((prev) => ({ ...prev, [parentId]: true }));
    }
    setReplyingTo(null);

    try {
      await setDoc(
        doc(db, 'comments', commentId),
        sanitizeFirestoreData({
          ...newComment,
          createdAt: serverTimestamp(),
        })
      );

      if (parentId) {
        await updateDoc(doc(db, 'comments', parentId), {
          repliesCount: increment(1),
        }).catch(() => {});
      }

      // Use updateDoc so a deleted post is never resurrected as a ghost document
      await updateDoc(doc(db, 'posts', livePost.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      if (livePost.authorId && livePost.authorId !== currentUser.uid) {
        const notifId = `notif_comment_${commentId}`;
        const summaryText =
          commentText ||
          (payload.commentType === 'voice'
            ? '🎤 Voice comment'
            : payload.commentType === 'poll'
            ? `📊 ${payload.poll?.question || 'Poll'}`
            : payload.commentType === 'photo'
            ? `📷 Photo comment (${payload.mediaItems?.length || 1})`
            : 'Commented on your post');

        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientId: livePost.authorId,
          senderId: currentUser.uid,
          senderUsername: currentUser.username,
          senderDisplayName: currentUser.displayName,
          senderPhotoURL: currentUser.photoURL,
          senderHasGoldCrown: currentUser.hasGoldCrown || false,
          type: parentId ? 'reply' : 'comment',
          postId: livePost.id,
          postImageUrl: livePost.imageUrl,
          commentText: summaryText,
          read: false,
          isRead: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch (err: any) {
      console.warn('Comment post error:', err);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setReplyingTo(prevReplyingTo);
      showComposerError(err?.message || 'কমেন্ট পাঠানো যায়নি। পুনরায় চেষ্টা করুন।');
    }
  };

  const handleSubmitComposer = async () => {
    if (!currentUser) {
      onRequireAuth?.('কমেন্ট করতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (isSubmittingMedia) return;

    const trimmed = inputText.trim();
    const hasMedia = pendingMedia.length > 0;
    const hasVoice = Boolean(recordedVoice);
    const hasPoll = Boolean(pendingPoll);
    if (!trimmed && !hasMedia && !hasVoice && !hasPoll) return;

    // 1. Voice Comment submission
    if (hasVoice && recordedVoice) {
      setIsSubmittingMedia(true);
      setUploadStageLabel('Uploading voice...');
      try {
        const rawMime = (recordedVoice.mimeType || 'audio/webm').split(';')[0].trim();
        const ext = rawMime.includes('wav')
          ? 'wav'
          : rawMime.includes('ogg') || rawMime.includes('opus')
          ? 'ogg'
          : rawMime.includes('mp4') || rawMime.includes('m4a')
          ? 'm4a'
          : 'webm';
        const voiceFile = new File([recordedVoice.blob], `comment_voice_${Date.now()}.${ext}`, {
          type: rawMime,
        });

        const uploaded = await uploadMediaToTelegram(voiceFile, {
          category: 'voice_notes',
          username: currentUser.username,
          caption: `Voice comment (${recordedVoice.durationSeconds}s)`,
          mediaType: 'audio',
          duration: recordedVoice.durationSeconds,
          onProgress: (_pct, label) => setUploadStageLabel(label || 'ভয়েস টেলিগ্রামে সংরক্ষণ হচ্ছে...'),
        });

        await persistComment({
          text: trimmed,
          commentType: 'voice',
          voiceUrl: uploaded.url,
          voiceDuration: recordedVoice.durationSeconds,
          voiceWaveform: recordedVoice.waveform,
          voiceMediaMeta: uploaded,
        });

        setInputText('');
        setRecordedVoice(null);
        setVoiceMode('idle');
        setVoiceSeconds(0);
        setIsPreviewPlaying(false);
        voicePlayer.stop();
      } catch (err: any) {
        showComposerError(err?.message || 'ভয়েস কমেন্ট টেলিগ্রাম স্টোরেজে সংরক্ষণ করা যায়নি।');
      } finally {
        setIsSubmittingMedia(false);
        setUploadStageLabel('');
      }
      return;
    }

    // 2. Photo Carousel (up to 9) / Live Photo submission (Mandatory Telegram Storage)
    if (hasMedia) {
      setIsSubmittingMedia(true);
      try {
        const uploadedItems: CommentMediaItem[] = [];
        for (let i = 0; i < pendingMedia.length; i++) {
          const item = pendingMedia[i];
          setUploadStageLabel(`Uploading ${i + 1}/${pendingMedia.length}...`);

          if (item.type === 'live_photo' && item.motionFile) {
            const [thumbMeta, videoMeta] = await Promise.all([
              uploadMediaToTelegram(item.file, {
                category: 'posts',
                username: currentUser.username,
                mediaType: 'image',
              }),
              uploadMediaToTelegram(item.motionFile, {
                category: 'posts',
                username: currentUser.username,
                mediaType: 'video',
              }),
            ]);

            uploadedItems.push({
              id: item.id,
              url: thumbMeta.url,
              type: 'live_photo',
              motionVideoUrl: videoMeta.url,
              telegramFileId: videoMeta.telegramFileId || thumbMeta.telegramFileId,
            });
          } else {
            const imgMeta = await uploadMediaToTelegram(item.file, {
              category: 'posts',
              username: currentUser.username,
              mediaType: 'image',
            });

            uploadedItems.push({
              id: item.id,
              url: imgMeta.url,
              type: item.type,
              telegramFileId: imgMeta.telegramFileId,
            });
          }
        }

        await persistComment({
          text: trimmed,
          commentType: 'photo',
          mediaItems: uploadedItems,
        });

        pendingMedia.forEach((m) => URL.revokeObjectURL(m.previewUrl));
        setPendingMedia([]);
        setInputText('');
        setActiveDrawer(null);
      } catch {
        showComposerError('ছবি আপলোড সম্পন্ন হয়নি। আবার চেষ্টা করুন।');
      } finally {
        setIsSubmittingMedia(false);
        setUploadStageLabel('');
      }
      return;
    }

    // 3. Creator Poll submission
    if (hasPoll && pendingPoll) {
      await persistComment({
        text: trimmed,
        commentType: 'poll',
        poll: pendingPoll,
      });
      setPendingPoll(null);
      setPollQuestion('');
      setPollOptions(['', '']);
      setInputText('');
      setActiveDrawer(null);
      return;
    }

    // 4. Plain / Mention / Emoji Text Comment
    await persistComment({ text: trimmed, commentType: 'text' });
    setInputText('');
    setActiveDrawer(null);
  };

  const handleQuickEmoji = (emoji: string) => {
    recordRecentEmoji(emoji);
    setInputText((prev) => prev + emoji);
  };

  const handleStartVoiceRecording = async (forceRetry = false) => {
    if (!currentUser) {
      onRequireAuth?.('ভয়েস কমেন্ট করতে লগইন করুন');
      return;
    }
    setActiveDrawer(null);
    voicePlayer.stop();
    setIsPreviewPlaying(false);
    setRecordedVoice(null);
    setComposerError(null);
    setVoiceDenyMessage('');
    setLiveWaveBars(Array.from({ length: 20 }, () => 18));
    // Open Voice studio bar immediately on click, then prompt OS/browser mic permission cleanly
    setVoiceMode('preparing');

    const started = await startAudioRecording({
      forceRetry,
      onLevel: (lvl) => {
        setLiveWaveBars((prev) => [...prev.slice(1), lvl]);
      },
    });
    if (!started) {
      setVoiceMode('denied');
      setVoiceDenyMessage(
        getLastMicError() || 'ভয়েস রেকর্ড করতে মাইক্রোফোনের অনুমতি দিন।'
      );
      return;
    }

    setVoiceMode('recording');
    setVoiceSeconds(0);
    voiceSecRef.current = 0;

    if (voiceTimerRef.current) window.clearInterval(voiceTimerRef.current);
    voiceTimerRef.current = window.setInterval(() => {
      voiceSecRef.current += 1;
      setVoiceSeconds(voiceSecRef.current);
      if (voiceSecRef.current >= MAX_VOICE_SECONDS) {
        void handleStopVoiceRecording();
      }
    }, 1000);
  };

  const handleStopVoiceRecording = async () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    const elapsed = Math.max(1, voiceSecRef.current || voiceSeconds || 1);
    const res = await stopAudioRecording(elapsed);
    if (!res.blob || res.blob.size < 64) {
      setVoiceMode('idle');
      setRecordedVoice(null);
      showComposerError('ভয়েস রেকর্ড ঠিকমতো সেভ হয়নি। আবার চেষ্টা করুন।');
      return;
    }
    if (elapsed >= 2 && getLastRecordingPeakLevel() < 14) {
      showComposerError('ভয়েস খুবই ক্ষীণ শোনা যাচ্ছে — মাইক্রোফোন মিউট আছে কিনা দেখে আবার চেষ্টা করুন।');
    }
    setRecordedVoice({
      blob: res.blob,
      mimeType: res.mimeType,
      dataUrl: res.dataUrl,
      durationSeconds: Math.min(MAX_VOICE_SECONDS, res.durationSeconds || elapsed),
      waveform: [...liveWaveBarsRef.current],
    });
    setVoiceMode('preview');
  };

  const handleCancelVoiceRecording = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    cancelAudioRecording();
    voicePlayer.stop();
    setIsPreviewPlaying(false);
    setRecordedVoice(null);
    setVoiceMode('idle');
    setVoiceDenyMessage('');
    setVoiceSeconds(0);
  };

  const handleFilesSelected = async (
    files: FileList | null,
    asLivePhoto: boolean
  ) => {
    if (!files || files.length === 0) return;
    if (!currentUser) {
      onRequireAuth?.('ছবি যোগ করতে অনুগ্রহ করে লগইন করুন');
      return;
    }

    const remainingSlots = MAX_CAROUSEL_PHOTOS - pendingMedia.length;
    if (remainingSlots <= 0) {
      showComposerError(`সর্বোচ্চ ${MAX_CAROUSEL_PHOTOS}টি ছবি একসাথে দেওয়া যাবে।`);
      return;
    }

    const chosen = Array.from(files).slice(0, remainingSlots);
    const additions: PendingCommentMedia[] = [];

    for (const file of chosen) {
      if (file.type.startsWith('video/')) {
        try {
          const posterFile = await captureVideoFrameAt(file, 0.25);
          additions.push({
            id: `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            file: posterFile,
            motionFile: file,
            previewUrl: URL.createObjectURL(posterFile),
            type: 'live_photo',
          });
        } catch {
          showComposerError('লাইভ ফটো ক্লিপ প্রসেস করা যায়নি।');
        }
      } else if (file.type.startsWith('image/')) {
        additions.push({
          id: `cm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          type: asLivePhoto ? 'live_photo' : 'image',
        });
      }
    }

    if (additions.length > 0) {
      setPendingMedia((prev) => [...prev, ...additions].slice(0, MAX_CAROUSEL_PHOTOS));
      setActiveDrawer(null);
    }
  };

  const handleVotePoll = async (commentId: string, optionId: string) => {
    if (!currentUser?.uid) {
      onRequireAuth?.('ভোটে অংশ নিতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (!livePost?.id) return;

    const prevOptionId = userPollVotes[commentId];
    if (prevOptionId === optionId) return;

    const prevCommentsSnapshot = comments;
    const prevVotesSnapshot = userPollVotes;

    // Optimistic local state update
    setUserPollVotes((prev) => ({ ...prev, [commentId]: optionId }));
    setComments((prev) =>
      prev.map((c) => {
        if (c.id !== commentId || !c.poll) return c;
        const nextOptions = c.poll.options.map((opt) => {
          let votesCount = opt.votesCount || 0;
          if (opt.id === optionId) votesCount += 1;
          else if (prevOptionId && opt.id === prevOptionId) votesCount = Math.max(0, votesCount - 1);
          return { ...opt, votesCount };
        });
        const totalVotes = nextOptions.reduce((sum, o) => sum + o.votesCount, 0);
        return { ...c, poll: { ...c.poll, options: nextOptions, totalVotes } };
      })
    );

    try {
      const voteDocRef = doc(db, 'commentPollVotes', `${commentId}_${currentUser.uid}`);
      const commentRef = doc(db, 'comments', commentId);

      await runTransaction(db, async (tx) => {
        const [commentSnap, voteSnap] = await Promise.all([
          tx.get(commentRef),
          tx.get(voteDocRef),
        ]);
        if (!commentSnap.exists()) return;
        const cData = commentSnap.data() as Comment;
        if (!cData.poll) return;

        const existingVote = voteSnap.exists() ? (voteSnap.data().optionId as string) : undefined;
        if (existingVote === optionId) return;

        const nextOptions = (cData.poll.options || []).map((opt) => {
          let votesCount = Math.max(0, opt.votesCount || 0);
          if (opt.id === optionId) votesCount += 1;
          else if (existingVote && opt.id === existingVote) votesCount = Math.max(0, votesCount - 1);
          return { ...opt, votesCount };
        });
        const totalVotes = nextOptions.reduce((sum, o) => sum + o.votesCount, 0);

        tx.update(commentRef, {
          'poll.options': nextOptions,
          'poll.totalVotes': totalVotes,
          updatedAt: serverTimestamp(),
        });
        tx.set(voteDocRef, {
          id: `${commentId}_${currentUser.uid}`,
          postId: livePost.id,
          commentId,
          userId: currentUser.uid,
          optionId,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      console.warn('Poll vote error:', err);
      setUserPollVotes(prevVotesSnapshot);
      setComments(prevCommentsSnapshot);
      showComposerError('পোল ভোট সেভ করা যায়নি।');
    }
  };

  const handleSaveEditComment = async (comment: Comment) => {
    const trimmed = editingText.trim();
    if (!trimmed || trimmed === comment.text) {
      setEditingCommentId(null);
      return;
    }

    const prevComment = comment;
    setComments((prev) =>
      prev.map((c) => (c.id === comment.id ? { ...c, text: trimmed, isEdited: true } : c))
    );
    setEditingCommentId(null);

    try {
      await updateDoc(doc(db, 'comments', comment.id), {
        text: trimmed,
        isEdited: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Edit comment error:', err);
      setComments((prev) => prev.map((c) => (c.id === comment.id ? prevComment : c)));
      showComposerError('কমেন্ট এডিট সেভ করা যায়নি।');
    }
  };

  const handleDeleteComment = async (comment: Comment) => {
    if (!currentUser || !livePost?.id) return;
    setDeletingComment(true);
    const childReplies = repliesByParent[comment.id] || [];
    const totalRemoved = 1 + childReplies.length;
    const idsToRemove = new Set([comment.id, ...childReplies.map((r) => r.id)]);
    const prevComments = comments;

    try {
      await deleteDoc(doc(db, 'comments', comment.id));
      for (const child of childReplies) {
        await deleteDoc(doc(db, 'comments', child.id)).catch(() => {});
      }
      setComments((prev) => prev.filter((c) => !idsToRemove.has(c.id)));

      if (comment.voiceMediaMeta?.telegramMessageId || comment.voiceMediaMeta?.uniqueMediaId) {
        deleteTelegramMedia({
          telegramMessageId: comment.voiceMediaMeta.telegramMessageId,
          uniqueMediaId: comment.voiceMediaMeta.uniqueMediaId,
          telegramChatId: comment.voiceMediaMeta.telegramChatId,
        }).catch(() => {});
      }

      if (comment.parentCommentId) {
        const parentRef = doc(db, 'comments', comment.parentCommentId);
        await runTransaction(db, async (tx) => {
          const parentSnap = await tx.get(parentRef);
          if (!parentSnap.exists()) return;
          const cur = Math.max(0, Number(parentSnap.data()?.repliesCount) || 0);
          tx.update(parentRef, { repliesCount: Math.max(0, cur - 1) });
        }).catch(() => {});
      }
      const postRef = doc(db, 'posts', livePost.id);
      await runTransaction(db, async (tx) => {
        const postSnap = await tx.get(postRef);
        if (!postSnap.exists()) return;
        const cur = Math.max(0, Number(postSnap.data()?.commentsCount) || 0);
        tx.update(postRef, {
          commentsCount: Math.max(0, cur - totalRemoved),
          updatedAt: serverTimestamp(),
        });
      }).catch(() => {});
    } catch (err) {
      console.warn('Comment delete error:', err);
      setComments(prevComments);
      showComposerError('কমেন্ট ডিলিট করা যায়নি।');
    }
  };

  const handleTogglePinComment = async (comment: Comment) => {
    if (!isPostOwner || !livePost?.id) return;
    const nextPinned = !comment.isPinned;
    const prevPinned = comments.filter((item) => item.id !== comment.id && item.isPinned);
    const prevComments = comments;

    setComments((prev) =>
      prev.map((item) =>
        item.id === comment.id
          ? { ...item, isPinned: nextPinned }
          : nextPinned
          ? { ...item, isPinned: false }
          : item
      )
    );

    try {
      await updateDoc(doc(db, 'comments', comment.id), {
        isPinned: nextPinned,
        updatedAt: serverTimestamp(),
      });
      if (nextPinned) {
        for (const p of prevPinned) {
          await updateDoc(doc(db, 'comments', p.id), { isPinned: false }).catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Pin comment error:', err);
      setComments(prevComments);
      showComposerError('কমেন্ট পিন আপডেট করা যায়নি।');
    }
  };

  const handleToggleCommentsDisabled = async () => {
    if (!isPostOwner || !livePost?.id) return;
    const prevHide = Boolean(livePost.hideComments);
    const nextHide = !prevHide;
    setLivePost((prev) => (prev ? { ...prev, hideComments: nextHide } : prev));
    try {
      await updateDoc(doc(db, 'posts', livePost.id), {
        hideComments: nextHide,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Toggle comments error:', err);
      setLivePost((prev) => (prev ? { ...prev, hideComments: prevHide } : prev));
      showComposerError('কমেন্ট সেটিংস পরিবর্তন করা যায়নি।');
    }
  };

  const handleToggleLikeComment = async (commentId: string, commentAuthorId?: string) => {
    if (!currentUser?.uid) {
      onRequireAuth?.('কমেন্টে লাইক দিতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (!livePost?.id) return;
    const isLiked = likedCommentIds.includes(commentId);
    const targetState = !isLiked;
    const delta = targetState ? 1 : -1;

    setLikedCommentIds((prev) =>
      targetState ? [...prev, commentId] : prev.filter((id) => id !== commentId)
    );
    if (targetState) {
      setDislikedCommentIds((prev) => prev.filter((id) => id !== commentId));
    }

    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, likesCount: Math.max(0, (c.likesCount || 0) + delta) }
          : c
      )
    );

    try {
      const likeDocId = `${currentUser.uid}_${commentId}`;
      const likeDocRef = doc(db, 'commentLikes', likeDocId);

      if (targetState) {
        await setDoc(likeDocRef, {
          id: likeDocId,
          userId: currentUser.uid,
          commentId,
          postId: livePost.id,
          createdAt: serverTimestamp(),
        });

        await setDoc(
          doc(db, 'comments', commentId),
          {
            likesCount: increment(1),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (commentAuthorId && commentAuthorId !== currentUser.uid) {
          const notifId = `notif_commentlike_${currentUser.uid}_${commentId}`;
          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientId: commentAuthorId,
            senderId: currentUser.uid,
            senderUsername: currentUser.username,
            senderDisplayName: currentUser.displayName,
            senderPhotoURL: currentUser.photoURL,
            senderHasGoldCrown: currentUser.hasGoldCrown || false,
            type: 'like',
            postId: livePost.id,
            postImageUrl: livePost.imageUrl || '',
            read: false,
            isRead: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      } else {
        await deleteDoc(likeDocRef);
        const commentRef = doc(db, 'comments', commentId);
        await runTransaction(db, async (tx) => {
          const commentSnap = await tx.get(commentRef);
          if (!commentSnap.exists()) return;
          const cur = Math.max(0, Number(commentSnap.data()?.likesCount) || 0);
          tx.update(commentRef, {
            likesCount: Math.max(0, cur - 1),
            updatedAt: serverTimestamp(),
          });
        }).catch(() => {});
      }
    } catch (err) {
      console.warn('Comment like sync error:', err);
      setLikedCommentIds((prev) =>
        isLiked ? (prev.includes(commentId) ? prev : [...prev, commentId]) : prev.filter((id) => id !== commentId)
      );
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId
            ? { ...c, likesCount: Math.max(0, (c.likesCount || 0) - delta) }
            : c
        )
      );
    }
  };

  const handleToggleDislikeComment = (commentId: string) => {
    if (!currentUser?.uid) {
      onRequireAuth?.('কমেন্টে রিঅ্যাকশন দিতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    setDislikedCommentIds((prev) =>
      prev.includes(commentId) ? prev.filter((id) => id !== commentId) : [...prev, commentId]
    );
  };

  const renderFormattedText = (text?: string) => {
    if (!text) return null;
    const tokens = text.split(/(\s+)/);
    return tokens.map((token, idx) => {
      if (token.startsWith('#') && token.length > 1) {
        const cleanTag = token.slice(1).replace(/[.,!?;:)'"]+$/, '');
        return (
          <span
            key={`ctag-${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              if (cleanTag && onTagClick) {
                onTagClick(cleanTag);
                onClose();
              }
            }}
            className="font-semibold text-neutral-950 dark:text-white hover:underline cursor-pointer"
          >
            {token}
          </span>
        );
      }
      if (token.startsWith('@') && token.length > 1) {
        const handle = token.slice(1).replace(/[.,!?;:)'"]+$/, '').toLowerCase();
        const matched = allAccounts.find((a) => (a.username || '').toLowerCase().trim() === handle);
        return (
          <span
            key={`cmention-${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              if (matched && onViewProfile) {
                onViewProfile(matched.uid);
                onClose();
              }
            }}
            className="font-semibold text-neutral-950 dark:text-white hover:underline cursor-pointer"
          >
            {token}
          </span>
        );
      }
      return <React.Fragment key={`ctxt-${idx}`}>{token}</React.Fragment>;
    });
  };

  const renderCommentRow = (c: Comment, rootParentId: string, isReply = false) => {
    const isCommentLiked = likedCommentIds.includes(c.id);
    const isCommentDisliked = dislikedCommentIds.includes(c.id);
    const isLikedByCreator = creatorLikedCommentIds.includes(c.id);
    const isPostCreator = c.authorId === livePost.authorId;
    const isFriend = !isPostCreator && c.authorId !== currentUser?.uid && followingIds.includes(c.authorId);
    const isOwner = currentUser?.uid === c.authorId;
    const canDelete = isOwner || currentUser?.uid === livePost.authorId || isAdmin;
    const isEditingThis = editingCommentId === c.id;
    const isMenuOpen = openMenuCommentId === c.id;

    return (
      <div
        key={c.id}
        className={`flex items-start gap-2.5 relative ${isReply ? 'py-1' : 'py-0.5'}`}
      >
        <div className="shrink-0 pt-0.5">
          <Avatar
            src={c.authorPhotoURL}
            size={isReply ? 'sm' : 'md'}
            alt={c.authorUsername}
            hasGoldCrown={c.authorHasGoldCrown}
            onClick={() => onViewProfile && onViewProfile(c.authorId)}
          />
        </div>

        <div className="flex-1 min-w-0">
          {/* Author Row + Top-right 3-dot Menu */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center flex-wrap gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => onViewProfile && onViewProfile(c.authorId)}
                className="font-semibold text-[13px] text-neutral-600 dark:text-neutral-300 hover:underline cursor-pointer truncate max-w-[170px]"
              >
                {c.authorDisplayName || c.authorUsername}
              </button>
              {c.authorIsVerified && <VerifiedBadge size={12} />}
              {c.authorHasGoldCrown && <GoldCrownBadge size={12} />}
              {c.isPinned && !isReply && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-[10px] font-bold leading-tight shrink-0">
                  <Pin size={9} />
                  <span>Pinned</span>
                </span>
              )}
              {isPostCreator && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-neutral-950 dark:bg-white text-white dark:text-black text-[10px] font-bold leading-tight shrink-0">
                  <Crown size={9} className="fill-current" />
                  <span>Creator</span>
                </span>
              )}
              {isFriend && (
                <span className="inline-flex items-center gap-1 text-[11px] text-neutral-400 font-medium shrink-0">
                  <Users size={11} />
                  <span>Friends</span>
                </span>
              )}
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setOpenMenuCommentId(isMenuOpen ? null : c.id)}
                className="p-1 -mr-1 -mt-0.5 rounded-full text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                aria-label="Comment options"
              >
                <MoreVertical size={15} />
              </button>

              {isMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setOpenMenuCommentId(null)}
                  />
                  <div className="absolute right-0 top-6 w-40 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xl py-1 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuCommentId(null);
                        setReplyingTo({
                          id: c.id,
                          parentId: rootParentId,
                          username: c.authorUsername,
                        });
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      <Reply size={13} />
                      <span>Reply</span>
                    </button>
                    {isPostOwner && !isReply && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuCommentId(null);
                          void handleTogglePinComment(c);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <Pin size={13} />
                        <span>{c.isPinned ? 'Unpin comment' : 'Pin comment'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void copyToClipboardSafe(c.text || '');
                        setOpenMenuCommentId(null);
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      <Copy size={13} />
                      <span>Copy</span>
                    </button>
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuCommentId(null);
                          setEditingCommentId(c.id);
                          setEditingText(c.text);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        <Pencil size={13} />
                        <span>Edit</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuCommentId(null);
                          setPendingDeleteComment(c);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        <span>Delete</span>
                      </button>
                    )}
                    {!isOwner && currentUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuCommentId(null);
                          setReportingComment(c);
                        }}
                        className="w-full px-3 py-2 text-left flex items-center gap-2 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Flag size={13} />
                        <span>Report</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Comment Text, Rich Attachments, or Inline Edit */}
          {isEditingThis ? (
            <div className="flex items-center space-x-1.5 pt-1">
              <input
                type="text"
                value={editingText}
                onChange={(e) => setEditingText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEditComment(c);
                  if (e.key === 'Escape') setEditingCommentId(null);
                }}
                autoFocus
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-950 dark:text-white focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => handleSaveEditComment(c)}
                className="p-1.5 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-black cursor-pointer"
                aria-label="Save edit"
              >
                <Check size={12} />
              </button>
              <button
                type="button"
                onClick={() => setEditingCommentId(null)}
                className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-neutral-500 cursor-pointer"
                aria-label="Cancel edit"
              >
                <X size={12} />
              </button>
            </div>
          ) : (
            <>
              {(c.commentType === 'sticker' || c.commentType === 'gif') ? (
                <CommentStickerBubble comment={c} />
              ) : c.text ? (
                <p className="mt-0.5 text-[14px] leading-snug text-neutral-950 dark:text-white break-words select-text">
                  {renderFormattedText(c.text)}
                  {c.isEdited && (
                    <span className="ml-1.5 text-[10px] text-neutral-400 italic">(edited)</span>
                  )}
                </p>
              ) : null}

              {c.voiceUrl && (
                <CommentVoicePlayer
                  commentId={c.id}
                  voiceUrl={c.voiceUrl}
                  duration={c.voiceDuration}
                  waveform={c.voiceWaveform}
                  transcript={c.voiceTranscript}
                />
              )}

              {c.mediaItems && c.mediaItems.length > 0 && (
                <CommentPhotoGallery
                  mediaItems={c.mediaItems}
                  onOpenLightbox={(items, idx) => setLightboxState({ items, index: idx })}
                />
              )}

              {c.poll && (
                <CommentPollCard
                  commentId={c.id}
                  poll={c.poll}
                  userSelectedOptionId={userPollVotes[c.id]}
                  isCreatorViewing={isPostOwner}
                  onVote={handleVotePoll}
                />
              )}
            </>
          )}

          {/* Meta + Like / Dislike Row */}
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3.5 text-xs text-neutral-400">
              <span>{formatRelativeCommentTime(c.createdAt)}</span>
              <button
                type="button"
                onClick={() =>
                  setReplyingTo({
                    id: c.id,
                    parentId: rootParentId,
                    username: c.authorUsername,
                  })
                }
                className="font-semibold text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                Reply
              </button>

              {isLikedByCreator && (
                <div
                  className="relative inline-flex items-center"
                  title="Liked by creator"
                >
                  <Avatar
                    src={livePost.authorPhotoURL}
                    size="xs"
                    alt={livePost.authorUsername}
                    className="!w-5 !h-5"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 flex items-center justify-center ring-1 ring-white dark:ring-black">
                    <Heart size={6} className="fill-white text-white" />
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleLikeComment(c.id, c.authorId)}
                className="flex items-center gap-1 text-neutral-400 hover:text-rose-500 active:scale-90 transition-transform cursor-pointer"
                title={isCommentLiked ? 'Unlike comment' : 'Like comment'}
                aria-label="Like comment"
              >
                <Heart
                  size={15}
                  className={
                    isCommentLiked
                      ? 'fill-rose-500 text-rose-500'
                      : 'stroke-[1.75]'
                  }
                />
                {(c.likesCount || 0) > 0 && (
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      isCommentLiked
                        ? 'text-rose-500'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {formatCountCommas(c.likesCount)}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleToggleDislikeComment(c.id)}
                className={`active:scale-90 transition-transform cursor-pointer ${
                  isCommentDisliked
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                }`}
                title="Dislike comment"
                aria-label="Dislike comment"
              >
                <ThumbsDown
                  size={15}
                  className={isCommentDisliked ? 'fill-current' : 'stroke-[1.75]'}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/35 select-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ y: '100%', opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0.9 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className={`w-full md:max-w-[520px] bg-white dark:bg-black text-neutral-950 dark:text-white rounded-t-[20px] md:rounded-3xl border-t md:border border-neutral-200 dark:border-neutral-800 z-10 flex flex-col shadow-2xl relative overflow-hidden transition-[height] duration-200 ${
            isSheetExpanded ? 'h-[95dvh] md:h-[90dvh]' : 'h-[72dvh] md:h-[84dvh]'
          }`}
        >
          {/* Mobile Drag Handle */}
          <button
            type="button"
            onClick={() => setIsSheetExpanded((v) => !v)}
            onTouchStart={(e) => {
              dragStartYRef.current = e.touches[0].clientY;
            }}
            onTouchEnd={(e) => {
              if (dragStartYRef.current === null) return;
              const dy = e.changedTouches[0].clientY - dragStartYRef.current;
              dragStartYRef.current = null;
              if (dy < -40) {
                setIsSheetExpanded(true);
              } else if (dy > 55) {
                if (isSheetExpanded) setIsSheetExpanded(false);
                else onClose();
              }
            }}
            aria-label={isSheetExpanded ? 'Collapse comments sheet' : 'Expand comments sheet'}
            className="w-full pt-2 pb-1 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="w-9 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 block" />
          </button>

          {/* TikTok Header: Bubble Icon + Comment Count + Close X */}
          <div className="px-4 py-1.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              {/* Custom TikTok 3-dot speech bubble icon */}
              <svg
                viewBox="0 0 24 24"
                className="w-6 h-6 text-neutral-950 dark:text-white shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                <circle cx="9" cy="12" r="0.8" fill="currentColor" stroke="none" />
                <circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" />
                <circle cx="15" cy="12" r="0.8" fill="currentColor" stroke="none" />
              </svg>
              <span className="font-bold text-[15px] tracking-tight tabular-nums">
                {formatCountCommas(visibleCount)} comments
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              aria-label="Close comments"
            >
              <X size={21} />
            </button>
          </div>

          {/* Sub-Tabs Row: Top comments v | Creator videos + Creator comments toggle */}
          <div className="px-4 flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 shrink-0">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => {
                  if (activeHeaderTab === 'comments') {
                    setSortBy((prev) => (prev === 'top' ? 'newest' : 'top'));
                  } else {
                    setActiveHeaderTab('comments');
                  }
                }}
                className={`py-2.5 flex items-center gap-1 text-[13px] font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  activeHeaderTab === 'comments'
                    ? 'border-neutral-950 dark:border-white text-neutral-950 dark:text-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <span>{sortBy === 'top' ? 'Top comments' : 'Newest comments'}</span>
                <ChevronDown size={14} />
              </button>

              <button
                type="button"
                onClick={() => setActiveHeaderTab('creator_videos')}
                className={`py-2.5 flex items-center gap-1 text-[13px] font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  activeHeaderTab === 'creator_videos'
                    ? 'border-neutral-950 dark:border-white text-neutral-950 dark:text-white'
                    : 'border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <span>Creator videos</span>
              </button>
            </div>

            {isPostOwner && (
              <button
                type="button"
                onClick={() => void handleToggleCommentsDisabled()}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                  livePost.hideComments
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
                title={livePost.hideComments ? 'Turn on comments' : 'Turn off comments'}
              >
                <MessageSquareOff size={12} />
                <span>{livePost.hideComments ? 'Comments off' : 'Turn off'}</span>
              </button>
            )}
          </div>

          {/* Body Content */}
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-3 space-y-4">
            {activeHeaderTab === 'creator_videos' ? (
              creatorPosts.length > 0 ? (
                <div className="grid grid-cols-3 gap-1.5">
                  {creatorPosts.map((cp) => {
                    const isVid = cp.isReel || cp.mediaType === 'video' || Boolean(cp.videoUrl);
                    const thumb = cp.coverImageUrl || cp.imageUrl;
                    return (
                      <button
                        key={cp.id}
                        type="button"
                        onClick={() => {
                          onViewProfile?.(livePost.authorId);
                          onClose();
                        }}
                        className="aspect-[3/4] rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 relative group cursor-pointer"
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={cp.caption || 'Creator post'}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : cp.videoUrl ? (
                          <video
                            src={cp.videoUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                        )}
                        <div className="absolute bottom-1 left-1.5 flex items-center gap-1 text-[10px] font-bold text-white drop-shadow">
                          {isVid ? <Play size={10} className="fill-white" /> : <Eye size={10} />}
                          <span>{formatPostLikes(getLogicalPostViews(cp))}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-12 text-center text-neutral-400 space-y-2">
                  <Film size={28} className="mx-auto opacity-50" />
                  <p className="text-xs font-semibold">No creator videos yet</p>
                </div>
              )
            ) : (
              <>
                {/* Creator Caption Pin (if present) */}
                {livePost.caption && (
                  <div className="flex items-start gap-2.5 pb-3 border-b border-neutral-100 dark:border-neutral-900">
                    <Avatar
                      src={livePost.authorPhotoURL}
                      size="md"
                      alt={livePost.authorUsername}
                      hasGoldCrown={livePost.authorHasGoldCrown}
                      onClick={() => onViewProfile && onViewProfile(livePost.authorId)}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[13px] text-neutral-600 dark:text-neutral-300">
                          {livePost.authorDisplayName || livePost.authorUsername}
                        </span>
                        {livePost.authorIsVerified && <VerifiedBadge size={12} />}
                        {livePost.authorHasGoldCrown && <GoldCrownBadge size={12} />}
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded bg-neutral-950 dark:bg-white text-white dark:text-black text-[10px] font-bold">
                          <Crown size={9} className="fill-current" />
                          <span>Creator</span>
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-neutral-800 dark:text-neutral-200 leading-snug select-text">
                        {renderFormattedText(livePost.caption)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Comments List */}
                {topLevelComments.length > 0 ? (
                  <>
                    {topLevelComments.slice(0, visibleLimit).map((c) => {
                      const replies = repliesByParent[c.id] || [];
                      const isExpanded = Boolean(expandedThreads[c.id]);

                      return (
                        <div key={c.id} className="space-y-2">
                          {renderCommentRow(c, c.id, false)}

                          {replies.length > 0 && (
                            <div className="ml-11 space-y-2">
                              {!isExpanded && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedThreads((prev) => ({
                                      ...prev,
                                      [c.id]: true,
                                    }))
                                  }
                                  className="flex items-center gap-1.5 text-xs font-semibold text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                                >
                                  <span className="w-5 h-px bg-neutral-300 dark:bg-neutral-700" />
                                  <span>
                                    View {replies.length}{' '}
                                    {replies.length === 1 ? 'reply' : 'replies'}
                                  </span>
                                  <ChevronDown size={13} />
                                </button>
                              )}

                              {isExpanded && (
                                <div className="space-y-2.5">
                                  {replies.map((reply) => renderCommentRow(reply, c.id, true))}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedThreads((prev) => ({
                                        ...prev,
                                        [c.id]: false,
                                      }))
                                    }
                                    className="flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                                  >
                                    <span>Hide replies</span>
                                    <ChevronUp size={13} />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {topLevelComments.length > visibleLimit && (
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((n) => n + 25)}
                        className="w-full py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 cursor-pointer"
                      >
                        আরও কমেন্ট দেখুন ({topLevelComments.length - visibleLimit} remaining)
                      </button>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-neutral-400 space-y-2">
                    <MessageSquare size={28} className="text-neutral-300 dark:text-neutral-700" />
                    <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      No comments yet
                    </span>
                    <span className="text-[11px] text-neutral-400">
                      Start the conversation.
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Hidden Native Pickers for Photo Carousel (up to 9), Live Photos & Audio Upload Fallback */}
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files, false);
              e.target.value = '';
            }}
          />
          <input
            ref={livePhotoInputRef}
            type="file"
            accept="video/*,image/*"
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files, true);
              e.target.value = '';
            }}
          />

          {/* Official TikTok Bottom Comment Box ("Say More in the Comments") */}
          <div className="shrink-0 bg-white dark:bg-black border-t border-neutral-200 dark:border-neutral-800 pb-safe">
            {commentsDisabledReason ? (
              <div className="p-3.5 text-center">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                  {commentsDisabledReason}
                </span>
              </div>
            ) : !currentUser ? (
              <div className="flex items-center justify-between p-3.5">
                <span className="text-xs text-neutral-600 dark:text-neutral-300 font-medium">
                  কমেন্ট করতে চান? অ্যাকাউন্টে লগইন করুন
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequireAuth?.('কমেন্ট করতে অনুগ্রহ করে লগইন করুন');
                  }}
                  className="px-4 py-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black font-bold text-xs active:scale-95 transition-all cursor-pointer"
                >
                  লগইন / রেজিস্টার
                </button>
              </div>
            ) : (
              <>
                {composerError && (
                  <div className="px-4 py-1.5 bg-rose-500/10 text-rose-500 text-xs font-medium flex items-center justify-between">
                    <span>{composerError}</span>
                    <button
                      type="button"
                      onClick={() => setComposerError(null)}
                      className="p-0.5 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                {/* Replying Banner */}
                {replyingTo && (
                  <div className="flex items-center justify-between text-xs bg-neutral-50 dark:bg-neutral-900 px-4 py-1.5 border-b border-neutral-200/70 dark:border-neutral-800">
                    <span className="text-neutral-500">
                      Replying to{' '}
                      <span className="font-bold text-neutral-950 dark:text-white">
                        @{replyingTo.username}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                      aria-label="Cancel reply"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Pending Photo Carousel / Live Photo Preview Strip */}
                {pendingMedia.length > 0 && (
                  <div className="px-3.5 pt-2.5 pb-1.5 border-b border-neutral-100 dark:border-neutral-900">
                    <div className="flex items-center justify-between mb-1.5 text-[11px] text-neutral-500">
                      <span className="font-semibold tabular-nums">
                        {pendingMedia.length}/{MAX_CAROUSEL_PHOTOS} photos attached
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          pendingMedia.forEach((m) => URL.revokeObjectURL(m.previewUrl));
                          setPendingMedia([]);
                        }}
                        className="text-rose-500 font-semibold cursor-pointer"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {pendingMedia.map((item) => (
                        <div key={item.id} className="relative shrink-0 w-14 h-16 rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                          <img
                            src={item.previewUrl}
                            alt="Selected attachment"
                            className="w-full h-full object-cover"
                          />
                          {item.type === 'live_photo' && (
                            <span className="absolute bottom-1 left-1 px-1 rounded bg-black/75 text-white text-[8px] font-bold">
                              LIVE
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(item.previewUrl);
                              setPendingMedia((prev) => prev.filter((m) => m.id !== item.id));
                            }}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Remove photo"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}

                      {pendingMedia.length < MAX_CAROUSEL_PHOTOS && (
                        <button
                          type="button"
                          onClick={() => photoInputRef.current?.click()}
                          className="shrink-0 w-14 h-16 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 flex flex-col items-center justify-center gap-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                          aria-label="Add more photos"
                        >
                          <Plus size={16} />
                          <span className="text-[9px] font-semibold">Add</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Pending Creator Poll Preview Chip */}
                {pendingPoll && (
                  <div className="px-3.5 py-2 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2 bg-neutral-50/70 dark:bg-neutral-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <BarChart2 size={15} className="text-neutral-950 dark:text-white shrink-0" />
                      <div className="min-w-0 text-xs">
                        <p className="font-bold text-neutral-950 dark:text-white truncate">
                          {pendingPoll.question}
                        </p>
                        <p className="text-[11px] text-neutral-500 tabular-nums">
                          {pendingPoll.options.length} options · {pendingPoll.durationHours}h
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveDrawer('poll')}
                        className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingPoll(null)}
                        className="p-1 text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        aria-label="Remove poll"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Pending Recorded Voice Comment Preview */}
                {voiceMode === 'preview' && recordedVoice && (
                  <div className="px-3.5 py-2 border-b border-neutral-100 dark:border-neutral-900 flex items-center gap-2.5 bg-neutral-50/70 dark:bg-neutral-950">
                    <button
                      type="button"
                      onClick={() => {
                        if (isPreviewPlaying) {
                          voicePlayer.stop();
                          setIsPreviewPlaying(false);
                        } else {
                          setIsPreviewPlaying(true);
                          voicePlayer.play(
                            'voice_preview',
                            recordedVoice.dataUrl,
                            () => setIsPreviewPlaying(false),
                            () => setIsPreviewPlaying(false)
                          );
                        }
                      }}
                      className="w-8 h-8 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label={isPreviewPlaying ? 'Pause voice preview' : 'Play voice preview'}
                    >
                      {isPreviewPlaying ? (
                        <Pause size={13} className="fill-current" />
                      ) : (
                        <Play size={13} className="fill-current ml-0.5" />
                      )}
                    </button>
                    <div className="flex-1 flex items-center gap-[3px] h-5 min-w-0">
                      {recordedVoice.waveform.map((v, idx) => (
                        <span
                          key={idx}
                          className="flex-1 rounded-full bg-neutral-400 dark:bg-neutral-600"
                          style={{ height: `${Math.max(20, Math.min(100, v))}%` }}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-bold tabular-nums text-neutral-700 dark:text-neutral-200 shrink-0">
                      {formatSecondsClock(recordedVoice.durationSeconds)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelVoiceRecording}
                      className="p-1.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Discard voice comment"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}

                {/* Quick Emoji Reaction Strip (TikTok Standard) */}
                {voiceMode !== 'recording' && voiceMode !== 'preparing' && voiceMode !== 'denied' && (
                  <div className="px-3.5 pt-2 pb-1 flex items-center justify-between gap-2">
                    <div className="flex items-center justify-between flex-1 max-w-[340px]">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => handleQuickEmoji(emoji)}
                          className="w-8 h-8 flex items-center justify-center text-[21px] leading-none hover:scale-120 active:scale-90 transition-transform cursor-pointer"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (activeDrawer === 'expression' && expressionTab === 'gif') {
                          setActiveDrawer(null);
                        } else {
                          setExpressionTab('gif');
                          setActiveDrawer('expression');
                        }
                      }}
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-extrabold tracking-tight cursor-pointer transition-colors shrink-0 ${
                        activeDrawer === 'expression' && expressionTab === 'gif'
                          ? 'border-neutral-950 dark:border-white text-neutral-950 dark:text-white'
                          : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-neutral-500'
                      }`}
                    >
                      GIF
                    </button>
                  </div>
                )}

                {/* Opened Voice Option Studio (Preparing / Recording / Denied) OR TikTok Comment Input Pill */}
                {voiceMode === 'preparing' ? (
                  <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCancelVoiceRecording}
                      className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-rose-500 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Cancel voice recording"
                    >
                      <X size={16} />
                    </button>

                    <div className="flex-1 rounded-full bg-neutral-100 dark:bg-[#1C1C1E] px-3.5 py-2 flex items-center gap-2.5 border border-neutral-200 dark:border-neutral-800">
                      <Loader2 size={15} className="text-neutral-950 dark:text-white animate-spin shrink-0" />
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                        মাইক্রোফোন চালু হচ্ছে...
                      </span>
                    </div>
                  </div>
                ) : voiceMode === 'denied' ? (
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={handleCancelVoiceRecording}
                        className="w-8 h-8 rounded-full bg-neutral-200/80 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Close voice panel"
                      >
                        <X size={15} />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                          মাইক্রোফোনের অনুমতি দিন
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {voiceDenyMessage || 'সরাসরি ভয়েস রেকর্ড করতে Allow Mic চাপুন'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleStartVoiceRecording(true)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black text-[11px] font-bold shrink-0 cursor-pointer active:scale-95"
                    >
                      Allow Mic
                    </button>
                  </div>
                ) : voiceMode === 'recording' ? (
                  <div className="px-3.5 py-2.5 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCancelVoiceRecording}
                      className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-rose-500 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Cancel voice recording"
                    >
                      <Trash2 size={16} />
                    </button>

                    <div className="flex-1 rounded-full bg-neutral-100 dark:bg-[#1C1C1E] px-3.5 py-2 flex items-center gap-2.5 border border-neutral-300 dark:border-neutral-700">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                      <div className="flex-1 flex items-center gap-[2px] h-5 min-w-0">
                        {liveWaveBars.map((val, idx) => (
                          <span
                            key={idx}
                            className="flex-1 rounded-full bg-neutral-950/80 dark:bg-white/80 transition-all duration-150"
                            style={{ height: `${Math.max(20, Math.min(100, val))}%` }}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold tabular-nums text-neutral-900 dark:text-white shrink-0">
                        {formatSecondsClock(voiceSeconds)} / 1:00
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleStopVoiceRecording}
                      className="w-9 h-9 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black flex items-center justify-center shrink-0 shadow-sm active:scale-90 transition-transform cursor-pointer"
                      aria-label="Stop and preview voice comment"
                      title="Stop recording"
                    >
                      <Square size={14} className="fill-current" />
                    </button>
                  </div>
                ) : (
                  <div className="px-3 pt-1 pb-2.5 flex items-center gap-2">
                    <div className="shrink-0">
                      <Avatar
                        src={currentUser?.photoURL}
                        size="sm"
                        alt={currentUser?.username}
                        hasGoldCrown={currentUser?.hasGoldCrown}
                      />
                    </div>

                    <div className="flex-1 min-w-0 rounded-full bg-neutral-100 dark:bg-[#1C1C1E] pl-3.5 pr-1.5 py-1 flex items-center gap-0.5 border border-neutral-200/70 dark:border-neutral-800 focus-within:border-neutral-400 dark:focus-within:border-neutral-600">
                      <MentionAutocompleteInput
                        value={inputText}
                        onChange={setInputText}
                        dropdownDirection="up"
                        placeholder={
                          replyingTo
                            ? `Reply to @${replyingTo.username}...`
                            : recordedVoice
                            ? 'Add caption to voice comment...'
                            : pendingMedia.length > 0
                            ? 'Add caption to photos...'
                            : 'Add comment...'
                        }
                        className="w-full bg-transparent text-[13.5px] text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden py-1"
                        onKeyDownExtra={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSubmitComposer();
                          }
                        }}
                      />

                      {/* Photo Carousel / Live Photo Icon */}
                      <button
                        type="button"
                        onClick={() =>
                          setActiveDrawer((prev) => (prev === 'photo' ? null : 'photo'))
                        }
                        className={`p-1.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                          activeDrawer === 'photo' || pendingMedia.length > 0
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                        }`}
                        aria-label="Add photo carousel or live photo"
                        title="Photo & Live Photo"
                      >
                        <ImageIcon size={17} />
                      </button>

                      {/* Voice Comment Mic Icon (up to 60s) */}
                      <button
                        type="button"
                        onClick={() => void handleStartVoiceRecording(true)}
                        className={`p-1.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                          recordedVoice
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                        }`}
                        aria-label="Record voice comment"
                        title="Voice comment (up to 60s)"
                      >
                        <Mic size={17} />
                      </button>

                      {/* Creator Comment Poll Icon (Available when creator comments on own post) */}
                      {isPostOwner && (
                        <button
                          type="button"
                          onClick={() =>
                            setActiveDrawer((prev) => (prev === 'poll' ? null : 'poll'))
                          }
                          className={`p-1.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                            activeDrawer === 'poll' || pendingPoll
                              ? 'text-neutral-950 dark:text-white'
                              : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                          }`}
                          aria-label="Create comment poll"
                          title="Comment Poll"
                        >
                          <BarChart2 size={17} />
                        </button>
                      )}

                      {/* @ Mention Shortcut */}
                      <button
                        type="button"
                        onClick={() =>
                          setInputText((prev) => (prev.endsWith('@') ? prev : `${prev}@`))
                        }
                        className="p-1.5 rounded-full text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
                        aria-label="Mention user"
                        title="Mention"
                      >
                        <AtSign size={17} />
                      </button>

                      {/* Emoji / Stickers / GIF Drawer Toggle */}
                      <button
                        type="button"
                        onClick={() => {
                          if (activeDrawer === 'expression') {
                            setActiveDrawer(null);
                          } else {
                            setExpressionTab('emoji');
                            setActiveDrawer('expression');
                          }
                        }}
                        className={`p-1.5 rounded-full cursor-pointer shrink-0 transition-colors ${
                          activeDrawer === 'expression'
                            ? 'text-neutral-950 dark:text-white'
                            : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                        }`}
                        aria-label="Emoji, stickers, and GIFs"
                        title="Emoji & Stickers"
                      >
                        <Smile size={17} />
                      </button>
                    </div>

                    {/* Send Button */}
                    {(() => {
                      const canSend = Boolean(
                        inputText.trim() ||
                          pendingMedia.length > 0 ||
                          recordedVoice ||
                          pendingPoll
                      );
                      return (
                        <button
                          type="button"
                          onClick={handleSubmitComposer}
                          disabled={!canSend || isSubmittingMedia}
                          className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center transition-all cursor-pointer active:scale-90 disabled:cursor-default ${
                            canSend
                              ? 'bg-neutral-950 dark:bg-white text-white dark:text-black shadow-sm'
                              : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500'
                          }`}
                          aria-label="Send comment"
                        >
                          {isSubmittingMedia ? (
                            <Loader2 size={17} className="animate-spin" />
                          ) : (
                            <ArrowUp size={18} strokeWidth={2.5} />
                          )}
                        </button>
                      );
                    })()}
                  </div>
                )}

                {isSubmittingMedia && uploadStageLabel && (
                  <div className="px-4 pb-2 text-[11px] font-semibold text-neutral-500">
                    {uploadStageLabel}
                  </div>
                )}

                {/* ON-DEMAND PANEL 1: Emoji / Stickers / GIF Drawer (Supports Pull-Up Full View) */}
                {activeDrawer === 'expression' && (
                  <div
                    className={`border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black transition-all duration-200 ${
                      isExpressionExpanded ? 'pb-1' : ''
                    }`}
                  >
                    {/* Pull-Up Drag Handle Bar */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        const next = !isExpressionExpanded;
                        setIsExpressionExpanded(next);
                        if (next) setIsSheetExpanded(true);
                      }}
                      onTouchStart={(e) => {
                        exprDragStartYRef.current = e.touches[0].clientY;
                      }}
                      onTouchEnd={(e) => {
                        if (exprDragStartYRef.current === null) return;
                        const dy = e.changedTouches[0].clientY - exprDragStartYRef.current;
                        exprDragStartYRef.current = null;
                        if (dy < -25) {
                          setIsExpressionExpanded(true);
                          setIsSheetExpanded(true);
                        } else if (dy > 35) {
                          if (isExpressionExpanded) setIsExpressionExpanded(false);
                          else setActiveDrawer(null);
                        }
                      }}
                      onMouseDown={(e) => {
                        exprDragStartYRef.current = e.clientY;
                      }}
                      onMouseUp={(e) => {
                        if (exprDragStartYRef.current === null) return;
                        const dy = e.clientY - exprDragStartYRef.current;
                        exprDragStartYRef.current = null;
                        if (dy < -25) {
                          setIsExpressionExpanded(true);
                          setIsSheetExpanded(true);
                        } else if (dy > 35) {
                          if (isExpressionExpanded) setIsExpressionExpanded(false);
                          else setActiveDrawer(null);
                        }
                      }}
                      className="w-full pt-1.5 pb-1 flex items-center justify-center cursor-ns-resize select-none"
                      title={isExpressionExpanded ? 'নিচে টেনে ছোট করুন' : 'উপরে টেনে সব ইমোজি দেখুন'}
                    >
                      <span className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 block" />
                    </div>

                    <div className="px-3.5 py-1.5 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900">
                      <div className="flex items-center gap-1 p-0.5 rounded-xl bg-neutral-100 dark:bg-neutral-900">
                        {(
                          [
                            { id: 'emoji', label: 'Emoji' },
                            { id: 'stickers', label: 'Stickers' },
                            { id: 'gif', label: 'GIF' },
                          ] as const
                        ).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setExpressionTab(t.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                              expressionTab === t.id
                                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                                : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const next = !isExpressionExpanded;
                            setIsExpressionExpanded(next);
                            if (next) setIsSheetExpanded(true);
                          }}
                          className="p-1.5 rounded-full text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                          aria-label={isExpressionExpanded ? 'Collapse picker' : 'Expand picker'}
                          title={isExpressionExpanded ? 'ছোট করুন' : 'সম্পূর্ণ বড় করুন'}
                        >
                          {isExpressionExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsExpressionExpanded(false);
                            setActiveDrawer(null);
                          }}
                          className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                          aria-label="Close drawer"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    {expressionTab === 'emoji' && (
                      <div className="p-2">
                        <EmojiPickerSheet
                          isOpen={true}
                          expanded={isExpressionExpanded}
                          onSelect={(emoji) => {
                            recordRecentEmoji(emoji);
                            setInputText((prev) => prev + emoji);
                          }}
                        />
                      </div>
                    )}

                    {expressionTab === 'stickers' && (
                      <div className="flex flex-col">
                        {/* Category Filter Row */}
                        <div className="px-3 pt-2 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          {(['All', ...STICKER_CATEGORIES] as const).map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setStickerCategory(cat)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                                stickerCategory === cat
                                  ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>

                        {/* Pure Visual TikTok Die-Cut Sticker Grid (No gray square frames or text captions) */}
                        <div
                          className={`px-3 py-2.5 grid grid-cols-4 gap-2 overflow-y-auto no-scrollbar ${
                            isExpressionExpanded ? 'h-[45dvh] max-h-[400px]' : 'max-h-56'
                          }`}
                        >
                          {STICKER_ITEMS.filter(
                            (st) => stickerCategory === 'All' || st.category === stickerCategory
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                persistComment({
                                  text: st.tag,
                                  commentType: 'sticker',
                                  stickerId: st.id,
                                  stickerLabel: st.title,
                                });
                                setIsExpressionExpanded(false);
                                setActiveDrawer(null);
                              }}
                              className="p-1.5 rounded-2xl hover:bg-neutral-100/80 dark:hover:bg-neutral-900/70 active:scale-90 transition-transform flex items-center justify-center cursor-pointer"
                              title={st.title}
                              aria-label={st.title}
                            >
                              <CommentStickerArtwork id={st.id} size="sm" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {expressionTab === 'gif' && (
                      <div className="px-3 py-2.5 space-y-2">
                        <input
                          type="text"
                          value={gifSearch}
                          onChange={(e) => setGifSearch(e.target.value)}
                          placeholder="Search GIFs..."
                          className="w-full px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                        />

                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          {GIF_CATEGORIES.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setGifCategory(cat)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                                gifCategory === cat
                                  ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>

                        <div
                          className={`grid grid-cols-3 gap-1.5 overflow-y-auto no-scrollbar ${
                            isExpressionExpanded ? 'h-[40dvh] max-h-[360px]' : 'max-h-52'
                          }`}
                        >
                          {GIF_REACTION_ITEMS.filter((g) => {
                            const matchesCat = gifCategory === 'All' || g.category === gifCategory;
                            const q = gifSearch.trim().toLowerCase();
                            const matchesSearch =
                              !q ||
                              g.title.toLowerCase().includes(q) ||
                              g.keywords.includes(q);
                            return matchesCat && matchesSearch;
                          }).map((gif) => (
                            <button
                              key={gif.id}
                              type="button"
                              onClick={() => {
                                persistComment({
                                  text: gif.title,
                                  commentType: 'gif',
                                  gifId: gif.id,
                                  gifUrl: gif.url,
                                  gifTitle: gif.title,
                                });
                                setIsExpressionExpanded(false);
                                setActiveDrawer(null);
                              }}
                              className="active:scale-95 transition-transform cursor-pointer overflow-hidden rounded-xl"
                              title={gif.title}
                              aria-label={gif.title}
                            >
                              <AnimatedReactionGifCard gif={gif} size="sm" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ON-DEMAND PANEL 2: Photo Carousel (up to 9) & Live Photo Picker */}
                {activeDrawer === 'photo' && (
                  <div className="px-3.5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-neutral-950 dark:text-white">
                        Photo Carousel & Live Photo Comments
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer(null)}
                        className="p-1 text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        aria-label="Close photo options"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-black flex items-center justify-center shrink-0">
                          <Images size={18} className="text-neutral-950 dark:text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-neutral-950 dark:text-white">
                            Photo Carousel
                          </p>
                          <p className="text-[11px] text-neutral-500">Up to 9 photos</p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => livePhotoInputRef.current?.click()}
                        className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/80 dark:hover:bg-neutral-800 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-black flex items-center justify-center shrink-0">
                          <Sparkles size={18} className="text-neutral-950 dark:text-white" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-neutral-950 dark:text-white">
                            Live Photo
                          </p>
                          <p className="text-[11px] text-neutral-500">Motion burst preview</p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* ON-DEMAND PANEL 3: Creator Comment Poll Builder (up to 5 options + timeframe) */}
                {activeDrawer === 'poll' && isPostOwner && (
                  <div className="px-3.5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black space-y-2.5 max-h-[45dvh] overflow-y-auto no-scrollbar">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <BarChart2 size={15} className="text-neutral-950 dark:text-white" />
                        <span className="text-xs font-bold text-neutral-950 dark:text-white">
                          Create Comment Poll
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer(null)}
                        className="p-1 text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                        aria-label="Close poll builder"
                      >
                        <X size={15} />
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="Ask viewers a question..."
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      maxLength={140}
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs font-medium text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                    />

                    <div className="space-y-1.5">
                      {pollOptions.map((optVal, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder={`Option ${idx + 1}`}
                            value={optVal}
                            maxLength={60}
                            onChange={(e) => {
                              const next = [...pollOptions];
                              next[idx] = e.target.value;
                              setPollOptions(next);
                            }}
                            className="flex-1 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                          />
                          {pollOptions.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 text-neutral-400 hover:text-rose-500 cursor-pointer"
                              aria-label="Remove option"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>
                      ))}

                      {pollOptions.length < 5 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((prev) => [...prev, ''])}
                          className="w-full py-1.5 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 text-[11px] font-bold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus size={13} />
                          <span>Add option ({pollOptions.length}/5)</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] text-neutral-500">
                        <Clock size={13} />
                        <span>Duration:</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {[
                          { hours: 24, label: '24h' },
                          { hours: 72, label: '3d' },
                          { hours: 168, label: '7d' },
                        ].map((dur) => (
                          <button
                            key={dur.hours}
                            type="button"
                            onClick={() => setPollDurationHours(dur.hours)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                              pollDurationHours === dur.hours
                                ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                                : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'
                            }`}
                          >
                            {dur.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(() => {
                      const validOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
                      const isPollValid = pollQuestion.trim().length > 0 && validOpts.length >= 2;
                      return (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!isPollValid}
                            onClick={() => {
                              const pollObj: CommentPoll = {
                                question: pollQuestion.trim(),
                                options: validOpts.map((text, idx) => ({
                                  id: `opt_${idx + 1}`,
                                  text,
                                  votesCount: 0,
                                })),
                                durationHours: pollDurationHours,
                                expiresAt: new Date(
                                  Date.now() + pollDurationHours * 3600 * 1000
                                ),
                                totalVotes: 0,
                              };
                              setPendingPoll(pollObj);
                              setActiveDrawer(null);
                            }}
                            className="py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white disabled:opacity-40 text-xs font-bold cursor-pointer"
                          >
                            Attach to comment
                          </button>
                          <button
                            type="button"
                            disabled={!isPollValid}
                            onClick={() => {
                              const pollObj: CommentPoll = {
                                question: pollQuestion.trim(),
                                options: validOpts.map((text, idx) => ({
                                  id: `opt_${idx + 1}`,
                                  text,
                                  votesCount: 0,
                                })),
                                durationHours: pollDurationHours,
                                expiresAt: new Date(
                                  Date.now() + pollDurationHours * 3600 * 1000
                                ),
                                totalVotes: 0,
                              };
                              persistComment({
                                text: inputText.trim(),
                                commentType: 'poll',
                                poll: pollObj,
                              });
                              setPollQuestion('');
                              setPollOptions(['', '']);
                              setInputText('');
                              setPendingPoll(null);
                              setActiveDrawer(null);
                            }}
                            className="py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black disabled:opacity-40 text-xs font-bold cursor-pointer"
                          >
                            Post Poll
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>

        {/* Fullscreen Photo Carousel & Live Photo Lightbox */}
        {lightboxState && (
          <CommentMediaLightbox
            items={lightboxState.items}
            initialIndex={lightboxState.index}
            onClose={() => setLightboxState(null)}
          />
        )}

        {/* Report Comment Modal */}
        {reportingComment && (
          <ReportModal
            isOpen={!!reportingComment}
            onClose={() => setReportingComment(null)}
            targetId={reportingComment.id}
            targetType="comment"
            targetAuthorUsername={reportingComment.authorUsername}
            targetContentSummary={reportingComment.text?.slice(0, 80)}
          />
        )}
        <ConfirmDialog
          isOpen={Boolean(pendingDeleteComment)}
          title="কমেন্টটি ডিলিট করতে চান?"
          description={
            pendingDeleteComment && (repliesByParent[pendingDeleteComment.id]?.length || 0) > 0
              ? `এই কমেন্ট এবং এর ${repliesByParent[pendingDeleteComment.id].length}টি রিপ্লাই স্থায়ীভাবে মুছে যাবে।`
              : 'এই কমেন্টটি স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিত?'
          }
          confirmText="হ্যাঁ, ডিলিট করুন"
          cancelText="বাতিল"
          loading={deletingComment}
          onConfirm={async () => {
            if (!pendingDeleteComment) return;
            try {
              await handleDeleteComment(pendingDeleteComment);
            } finally {
              setDeletingComment(false);
              setPendingDeleteComment(null);
            }
          }}
          onCancel={() => setPendingDeleteComment(null)}
        />
      </div>
    </AnimatePresence>
  );
};
