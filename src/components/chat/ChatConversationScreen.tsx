import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Phone,
  Video,
  Image as ImageIcon,
  Send,
  Heart,
  Info,
  X,
  Mic,
  Play,
  Pause,
  Maximize2,
  CheckCheck,
  Camera,
  Check,
  Crop,
  Loader2,
  Trash2,
  Reply,
  Smile,
  ChevronUp,
  ChevronDown,
  Clock,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { UserProfile, ChatMessage } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { EmojiPickerSheet } from '../common/EmojiPickerSheet';
import { ConfirmDialog } from '../common/ConfirmDialog';
import {
  STICKER_CATEGORIES,
  STICKER_ITEMS,
  GIF_CATEGORIES,
  GIF_REACTION_ITEMS,
  CommentStickerArtwork,
  AnimatedReactionGifCard,
  StickerDefinition,
  GifReactionDefinition,
  StickerCategory,
  GifCategory,
} from '../post/CommentExpressions';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { uploadMediaToTelegram } from '../../utils/telegramMedia';
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  collection,
  query,
  orderBy,
  limit,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import { isUserOnline, formatUserPresence } from '../../utils/presenceUtils';
import {
  startAudioRecording,
  stopAudioRecording,
  cancelAudioRecording,
  getLastMicError,
  getLastRecordingPeakLevel,
  voicePlayer,
} from '../../utils/audioUtils';
import { subscribeMediaPermissionChange } from '../../utils/mediaPermissions';
import { useBackHandler } from '../../utils/backStack';

interface ChatConversationScreenProps {
  targetUser: UserProfile;
  onBack: () => void;
  onViewProfile: (userId: string) => void;
}

interface PendingChatMedia {
  id: string;
  file: File;
  mediaType: 'image' | 'video';
  previewUrl: string;
}

const QUICK_REACTION_EMOJIS = ['❤️', '😂', '😮', '😢', '👏', '🔥'];

export const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({
  targetUser,
  onBack,
  onViewProfile,
}) => {
  const { currentUser, firebaseUser, allAccounts } = useAuth();
  const { startCall } = useCall();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();

  // Real-time live presence tracking for target user
  const [liveTargetUser, setLiveTargetUser] = useState<UserProfile>(() => {
    return (allAccounts || []).find((u) => u.uid === targetUser.uid) || targetUser;
  });

  // Periodic presence ticker
  const [, setPresenceTicker] = useState<number>(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceTicker((t) => t + 1);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!targetUser?.uid || !firebaseUser?.uid) return;
    try {
      const userRef = doc(db, 'users', targetUser.uid);
      const unsub = onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          setLiveTargetUser({ ...targetUser, ...snap.data() } as UserProfile);
        }
      });
      return () => unsub();
    } catch {}
  }, [targetUser?.uid, firebaseUser?.uid]);

  const isTargetOnline = isUserOnline(liveTargetUser);

  const convKey = currentUser?.uid
    ? [currentUser.uid, targetUser.uid].sort().join('_')
    : `conv_${targetUser.uid}`;

  const storageKey = `aissymon_chat_${convKey}`;

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return [];
  });

  const [inputText, setInputText] = useState<string>('');
  const [lightboxMedia, setLightboxMedia] = useState<{ type: 'image' | 'video'; url: string } | null>(
    null
  );

  // Interactive upgrades: typing, reply-to-message, reaction bar, emoji picker
  const [isPartnerTyping, setIsPartnerTyping] = useState<boolean>(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [pendingUnsendMsg, setPendingUnsendMsg] = useState<ChatMessage | null>(null);
  const [unsendingMsg, setUnsendingMsg] = useState(false);
  const [reactionMenuMsgId, setReactionMenuMsgId] = useState<string | null>(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState<boolean>(false);
  const [chatExprTab, setChatExprTab] = useState<'emoji' | 'stickers' | 'gif'>('emoji');
  const [isExprExpanded, setIsExprExpanded] = useState<boolean>(false);
  const [chatStickerCategory, setChatStickerCategory] = useState<'All' | StickerCategory>('All');
  const [chatGifCategory, setChatGifCategory] = useState<GifCategory>('All');
  const [chatGifSearch, setChatGifSearch] = useState<string>('');
  const chatExprDragYRef = useRef<number | null>(null);
  const lastTypingWriteRef = useRef<number>(0);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const markedDeliveredIdsRef = useRef<Set<string>>(new Set());

  // Direct device media & camera states
  const [pendingMedia, setPendingMedia] = useState<PendingChatMedia[]>([]);
  const [mediaCaption, setMediaCaption] = useState<string>('');
  const [showCameraModal, setShowCameraModal] = useState<boolean>(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useBackHandler(
    !showCameraModal &&
      editingItemId === null &&
      Boolean(lightboxMedia || showEmojiPicker || pendingMedia.length > 0),
    () => {
      if (lightboxMedia) { setLightboxMedia(null); return; }
      if (showEmojiPicker) { setShowEmojiPicker(false); setIsExprExpanded(false); return; }
      if (pendingMedia.length > 0) {
        pendingMedia.forEach((m) => URL.revokeObjectURL(m.previewUrl));
        setPendingMedia([]);
        setMediaCaption('');
      }
    }
  );

  // Voice note state
  const [voiceState, setVoiceState] = useState<'idle' | 'preparing' | 'recording' | 'denied'>('idle');
  const [voiceSeconds, setVoiceSeconds] = useState<number>(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [voiceDenyMessage, setVoiceDenyMessage] = useState<string>('');
  const [liveWaveBars, setLiveWaveBars] = useState<number[]>(() => Array.from({ length: 14 }, () => 18));

  const isRecordingVoice = voiceState === 'recording';

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const voiceTimerRef = useRef<any>(null);

  useEffect(() => {
    if (voiceState !== 'denied') return;
    return subscribeMediaPermissionChange('microphone', () => {
      void handleStartVoiceRecording(true);
    });
  }, [voiceState]);

  const publishTypingStatus = (isTyping: boolean) => {
    if (!convKey || !currentUser?.uid) return;
    const now = Date.now();
    if (isTyping && now - lastTypingWriteRef.current < 1600) return;
    lastTypingWriteRef.current = isTyping ? now : 0;
    setDoc(
      doc(db, 'conversations', convKey),
      {
        typingUsers: {
          [currentUser.uid]: isTyping ? now : 0,
        },
      },
      { merge: true }
    ).catch(() => {});
  };

  useEffect(() => {
    return () => {
      voicePlayer.stop();
      cancelAudioRecording();
      if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      if (convKey && currentUser?.uid) {
        setDoc(
          doc(db, 'conversations', convKey),
          { typingUsers: { [currentUser.uid]: 0 } },
          { merge: true }
        ).catch(() => {});
      }
    };
  }, [convKey, currentUser?.uid]);

  useEffect(() => {
    return () => {
      pendingMedia.forEach((m) => URL.revokeObjectURL(m.previewUrl));
    };
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isPartnerTyping]);

  // Listen to conversation parent doc for typingUsers & auto-clear unread
  useEffect(() => {
    if (!convKey || !currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) return;
    const parentRef = doc(db, 'conversations', convKey);

    getDoc(parentRef)
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.unreadBy && Array.isArray(data.unreadBy) && data.unreadBy.includes(currentUser.uid)) {
            clearOwnUnreadAtomic();
          }
        }
      })
      .catch(() => {});

    const unsub = onSnapshot(
      parentRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        const partnerTs = data?.typingUsers?.[targetUser.uid];
        const active =
          typeof partnerTs === 'number' && partnerTs > 0 && Date.now() - partnerTs < 6000;
        setIsPartnerTyping(active);

        if (
          data.unreadBy &&
          Array.isArray(data.unreadBy) &&
          data.unreadBy.includes(currentUser.uid)
        ) {
          clearOwnUnreadAtomic();
        }
      },
      () => {}
    );

    return () => unsub();
  }, [convKey, currentUser?.uid, targetUser.uid, firebaseUser?.uid]);

  // Real-time Firestore sync for messages (bounded last 80, atomic arrayUnion read receipts)
  useEffect(() => {
    if (!convKey || !firebaseUser?.uid || firebaseUser.isAnonymous) return;
    try {
      const messagesRef = query(
        collection(db, 'conversations', convKey, 'messages'),
        orderBy('createdAt', 'desc'),
        limit(80)
      );
      const unsub = onSnapshot(
        messagesRef,
        (snapshot) => {
          if (currentUser?.uid) {
            snapshot.docs.forEach((d) => {
              const m = d.data();
              if (
                m.senderId === targetUser.uid &&
                !markedReadIdsRef.current.has(d.id) &&
                (!Array.isArray(m.readBy) || !m.readBy.includes(currentUser.uid))
              ) {
                markedReadIdsRef.current.add(d.id);
                updateDoc(d.ref, {
                  status: 'seen',
                  readBy: arrayUnion(currentUser.uid),
                }).catch(() => {
                  markedReadIdsRef.current.delete(d.id);
                });
              }
            });
          }

          const remoteMsgs: ChatMessage[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              ...data,
              id: d.id,
              createdAt: data.createdAt?.toDate
                ? data.createdAt.toDate()
                : new Date(data.createdAt || Date.now()),
            } as ChatMessage;
          });
          setMessages((prev) => {
            const map = new Map<string, ChatMessage>();
            const remoteIds = new Set(remoteMsgs.map((m) => m.id));
            prev
              .filter(
                (m) =>
                  !remoteIds.has(m.id) &&
                  (m.status === 'sending' ||
                    m.status === 'failed' ||
                    Date.now() - new Date(m.createdAt).getTime() < 15000)
              )
              .forEach((m) => map.set(m.id, m));
            remoteMsgs.forEach((m) => map.set(m.id, m));
            const list = Array.from(map.values());
            list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
            return list;
          });
        },
        (e) => {
          console.warn('Chat Firestore sync note:', e);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [convKey, currentUser?.uid, targetUser.uid, firebaseUser?.uid]);

  // Mark server-acknowledged 'sent' messages as 'delivered' once partner is online (deduplicated)
  useEffect(() => {
    if (!convKey || !isTargetOnline || !currentUser?.uid) return;
    const toMark: string[] = [];
    setMessages((prev) =>
      prev.map((m) => {
        if (
          m.senderId === currentUser.uid &&
          m.status === 'sent' &&
          !markedDeliveredIdsRef.current.has(m.id)
        ) {
          markedDeliveredIdsRef.current.add(m.id);
          toMark.push(m.id);
          return {
            ...m,
            status: 'delivered',
            deliveredTo: Array.from(new Set([...(m.deliveredTo || []), targetUser.uid])),
          };
        }
        return m;
      })
    );
    if (toMark.length > 0) {
      toMark.forEach((msgId) => {
        const msgDoc = doc(db, 'conversations', convKey, 'messages', msgId);
        updateDoc(msgDoc, {
          status: 'delivered',
          deliveredTo: arrayUnion(targetUser.uid),
        }).catch(() => {
          markedDeliveredIdsRef.current.delete(msgId);
        });
      });
    }
  }, [isTargetOnline, convKey, currentUser?.uid, targetUser.uid, messages.length]);

  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
      }
    } catch {}
  }, [messages, storageKey]);

  const isBlockedChat = Boolean(
    currentUser?.uid &&
      ((currentUser.blockedUsers || []).includes(targetUser.uid) ||
        (liveTargetUser?.blockedUsers || []).includes(currentUser.uid))
  );

  const syncConversationParent = async (lastText: string) => {
    if (!convKey || !currentUser || !targetUser) return;
    const parentRef = doc(db, 'conversations', convKey);
    await setDoc(
      parentRef,
      {
        id: convKey,
        participants: [currentUser.uid, targetUser.uid].sort(),
        participantUsers: {
          [currentUser.uid]: {
            uid: currentUser.uid,
            username: currentUser.username,
            displayName: currentUser.displayName,
            photoURL: currentUser.photoURL || '',
            hasGoldCrown: !!currentUser.hasGoldCrown,
            isVerified: !!currentUser.isVerified,
          },
          [targetUser.uid]: {
            uid: targetUser.uid,
            username: targetUser.username,
            displayName: targetUser.displayName,
            photoURL: targetUser.photoURL || '',
            hasGoldCrown: !!targetUser.hasGoldCrown,
            isVerified: !!targetUser.isVerified,
          },
        },
        lastMessage: lastText,
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        unreadBy: arrayUnion(targetUser.uid),
        typingUsers: { [currentUser.uid]: 0 },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  };

  // Clears only current user's unread marker atomically when viewing conversation
  const clearOwnUnreadAtomic = () => {
    if (!convKey || !currentUser?.uid) return;
    updateDoc(doc(db, 'conversations', convKey), {
      unreadBy: arrayRemove(currentUser.uid),
    }).catch(() => {});
  };

  const persistMessageWithLifecycle = async (msg: ChatMessage, summaryText: string) => {
    try {
      await syncConversationParent(summaryText);
      const isRecipientOnlineNow = isUserOnline(liveTargetUser);
      const ackStatus: 'sent' | 'delivered' = isRecipientOnlineNow ? 'delivered' : 'sent';
      const ackDeliveredTo = isRecipientOnlineNow ? [targetUser.uid] : [];
      const payload = sanitizeFirestoreData({
        ...msg,
        status: ackStatus,
        deliveredTo: ackDeliveredTo,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'conversations', convKey, 'messages', msg.id), payload);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, status: m.status === 'seen' ? 'seen' : ackStatus, deliveredTo: ackDeliveredTo }
            : m
        )
      );
      if (isRecipientOnlineNow) {
        markedDeliveredIdsRef.current.add(msg.id);
      }
    } catch (err) {
      console.warn('Message send failed:', err);
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, status: 'failed' } : m))
      );
    }
  };

  const handleRetryFailedMessage = async (msg: ChatMessage) => {
    if (!currentUser || isBlockedChat) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, status: 'sending' } : m))
    );
    const summary =
      msg.text ||
      (msg.messageType === 'image'
        ? '📷 Photo'
        : msg.messageType === 'video'
        ? '🎬 Video'
        : msg.messageType === 'sticker'
        ? `✨ ${msg.stickerLabel || 'Sticker'}`
        : msg.messageType === 'gif'
        ? `🎞️ ${msg.gifTitle || 'GIF'}`
        : '🎵 Voice note');
    await persistMessageWithLifecycle(msg, summary);
  };

  useEffect(() => {
    if (isRecordingVoice) {
      setVoiceSeconds(0);
      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    }
    return () => {
      if (voiceTimerRef.current) clearInterval(voiceTimerRef.current);
    };
  }, [isRecordingVoice]);

  const buildReplyPayload = (target: ChatMessage | null) => {
    if (!target) return undefined;
    const summaryText =
      target.text?.trim() ||
      (target.messageType === 'image'
        ? '📷 Photo'
        : target.messageType === 'video'
        ? '🎬 Video'
        : target.messageType === 'voice'
        ? '🎵 Voice note'
        : target.messageType === 'sticker'
        ? `✨ ${target.stickerLabel || 'Sticker'}`
        : target.messageType === 'gif'
        ? `🎞️ ${target.gifTitle || 'GIF'}`
        : 'Message');
    return {
      id: target.id,
      senderUsername: target.senderUsername,
      text: summaryText.slice(0, 80),
      messageType: target.messageType,
    };
  };

  const handleInputChange = (val: string) => {
    setInputText(val);
    if (val.trim()) {
      publishTypingStatus(true);
      if (typingIdleTimerRef.current) clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = setTimeout(() => {
        publishTypingStatus(false);
      }, 2500);
    } else {
      publishTypingStatus(false);
    }
  };

  const handleSendText = async () => {
    if (!inputText.trim() || !currentUser) return;
    if (isBlockedChat) {
      setUploadError('এই ব্যবহারকারীর সাথে মেসেজ আদান-প্রদান বন্ধ রয়েছে।');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }
    const text = inputText.trim();
    const replyPayload = buildReplyPayload(replyTarget);

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      text,
      messageType: 'text',
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      status: 'sending',
      deliveredTo: [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
    setInputText('');
    setReplyTarget(null);
    setShowEmojiPicker(false);
    setIsExprExpanded(false);
    publishTypingStatus(false);

    await persistMessageWithLifecycle(newMsg, text);
  };

  const handleSendSticker = async (sticker: StickerDefinition) => {
    if (!currentUser || isBlockedChat) return;
    const replyPayload = buildReplyPayload(replyTarget);

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      text: sticker.tag,
      messageType: 'sticker',
      stickerId: sticker.id,
      stickerLabel: sticker.title,
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      status: 'sending',
      deliveredTo: [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
    setReplyTarget(null);
    setShowEmojiPicker(false);
    setIsExprExpanded(false);

    await persistMessageWithLifecycle(newMsg, `✨ ${sticker.title}`);
  };

  const handleSendGif = async (gif: GifReactionDefinition) => {
    if (!currentUser || isBlockedChat) return;
    const replyPayload = buildReplyPayload(replyTarget);

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      text: gif.title,
      messageType: 'gif',
      gifId: gif.id,
      gifUrl: gif.url,
      gifTitle: gif.title,
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      status: 'sending',
      deliveredTo: [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
    setReplyTarget(null);
    setShowEmojiPicker(false);
    setIsExprExpanded(false);

    await persistMessageWithLifecycle(newMsg, `🎞️ ${gif.title}`);
  };

  const addSelectedFilesToQueue = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const items: PendingChatMedia[] = [];
    for (let i = 0; i < files.length && i < 8; i++) {
      const f = files[i];
      if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) continue;
      const mediaType: 'image' | 'video' = f.type.startsWith('video/') ? 'video' : 'image';
      items.push({
        id: `chat_med_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        file: f,
        mediaType,
        previewUrl: URL.createObjectURL(f),
      });
    }
    if (items.length === 0) {
      setUploadError('অনুগ্রহ করে সঠিক ছবি বা ভিডিও ফাইল নির্বাচন করুন।');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }
    setPendingMedia((prev) => [...prev, ...items]);
  };

  const handleGalleryFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    addSelectedFilesToQueue(e.target.files);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const clearPendingMedia = () => {
    pendingMedia.forEach((m) => URL.revokeObjectURL(m.previewUrl));
    setPendingMedia([]);
    setMediaCaption('');
    setEditingItemId(null);
  };

  const handleRemovePendingItem = (id: string) => {
    setPendingMedia((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((m) => m.id !== id);
    });
  };

  const handleSendPendingMedia = async () => {
    if (pendingMedia.length === 0 || !currentUser || isUploadingMedia) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsUploadingMedia(true);
    setUploadError(null);
    startUpload('আপলোড হচ্ছে');

    const captionText = mediaCaption.trim();
    const replyPayload = buildReplyPayload(replyTarget);

    try {
      for (let i = 0; i < pendingMedia.length; i++) {
        const item = pendingMedia[i];
        const basePct = Math.round((i / pendingMedia.length) * 100);
        const spanPct = Math.round(100 / pendingMedia.length);

        const uploaded = await uploadMediaToTelegram(item.file, {
          category: 'chat_media',
          username: currentUser.username,
          caption: i === 0 ? captionText : '',
          mediaType: item.mediaType,
          signal: controller.signal,
          onProgress: (pct) => {
            const total = Math.min(96, basePct + Math.round((pct / 100) * spanPct));
            updateProgress(total, total >= 85 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে');
          },
        });

        const newMsg: ChatMessage = {
          id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          conversationId: convKey,
          senderId: currentUser.uid,
          senderUsername: currentUser.username,
          ...(item.mediaType === 'video' ? { videoUrl: uploaded.url } : { imageUrl: uploaded.url }),
          text: i === 0 && captionText ? captionText : '',
          mediaMeta: uploaded,
          messageType: item.mediaType,
          ...(i === 0 && replyPayload ? { replyTo: replyPayload } : {}),
          status: 'sending',
          deliveredTo: [],
          readBy: [currentUser.uid],
          createdAt: new Date(),
        };

        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));

        await persistMessageWithLifecycle(
          newMsg,
          item.mediaType === 'video' ? '🎬 Video' : '📷 Photo'
        );
      }

      finishUpload('সম্পন্ন ✓');
      setReplyTarget(null);
      clearPendingMedia();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        resetUpload();
        setUploadError('আপলোড বাতিল করা হয়েছে।');
      } else {
        resetUpload();
        setUploadError(err?.message || 'মিডিয়া আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
      }
      setTimeout(() => setUploadError(null), 4000);
    } finally {
      setIsUploadingMedia(false);
      abortControllerRef.current = null;
    }
  };

  const handleStartVoiceRecording = async (forceRetry = false) => {
    setUploadError(null);
    setVoiceDenyMessage('');
    setLiveWaveBars(Array.from({ length: 14 }, () => 18));
    // Open voice recording option bar immediately on Mic click
    setVoiceState('preparing');

    const started = await startAudioRecording({
      forceRetry,
      onLevel: (lvl) => {
        setLiveWaveBars((prev) => [...prev.slice(1), lvl]);
      },
    });
    if (!started) {
      setVoiceState('denied');
      setVoiceDenyMessage(
        getLastMicError() || 'ভয়েস রেকর্ড করতে মাইক্রোফোন চালু করুন'
      );
      return;
    }
    setVoiceSeconds(0);
    setVoiceState('recording');
  };

  const handleCancelVoiceRecording = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    cancelAudioRecording();
    setVoiceState('idle');
    setVoiceDenyMessage('');
    setVoiceSeconds(0);
  };

  const uploadVoiceBlobToChat = async (voiceBlob: Blob, rawMime: string, duration: number) => {
    if (!currentUser) return;
    const isRecipientOnline = isUserOnline(liveTargetUser);
    const replyPayload = buildReplyPayload(replyTarget);
    const ext = rawMime.includes('wav')
      ? 'wav'
      : rawMime.includes('ogg') || rawMime.includes('opus')
      ? 'ogg'
      : rawMime.includes('mp4') || rawMime.includes('m4a')
      ? 'm4a'
      : rawMime.includes('mpeg')
      ? 'mp3'
      : 'webm';
    const voiceFile = new File([voiceBlob], `voice_${Date.now()}.${ext}`, { type: rawMime });
    const localPreviewUrl = URL.createObjectURL(voiceFile);
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const optimisticMsg: ChatMessage = {
      id: msgId,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      audioUrl: localPreviewUrl,
      audioDuration: duration,
      messageType: 'voice',
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      status: 'sending',
      deliveredTo: [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === msgId) ? prev : [...prev, optimisticMsg]));
    setReplyTarget(null);
    startUpload('আপলোড হচ্ছে');

    try {
      const uploaded = await uploadMediaToTelegram(voiceFile, {
        category: 'voice_notes',
        username: currentUser.username,
        caption: `Voice note (${duration}s)`,
        mediaType: 'audio',
        duration,
        onProgress: (pct) => {
          updateProgress(pct, pct >= 85 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে');
        },
      });

      const persistedMsg: ChatMessage = {
        ...optimisticMsg,
        audioUrl: uploaded.url,
        audioMediaMeta: uploaded,
        mediaMeta: uploaded,
      };

      setMessages((prev) => prev.map((m) => (m.id === msgId ? persistedMsg : m)));
      URL.revokeObjectURL(localPreviewUrl);

      await persistMessageWithLifecycle(persistedMsg, '🎵 Voice note');
      finishUpload('সম্পন্ন ✓');
    } catch (err: any) {
      resetUpload();
      URL.revokeObjectURL(localPreviewUrl);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setUploadError(err?.message || 'ভয়েস নোট পাঠানো যায়নি।');
      setTimeout(() => setUploadError(null), 4000);
    }
  };

  const handleSendVoiceNote = async () => {
    if (!currentUser) return;
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    const elapsed = voiceSeconds;
    setVoiceState('idle');
    const recorded = await stopAudioRecording(elapsed || 1);
    const duration = recorded.durationSeconds || (elapsed > 0 ? elapsed : 1);
    setVoiceSeconds(0);

    let voiceBlob = recorded.blob;
    if ((!voiceBlob || voiceBlob.size === 0) && recorded.dataUrl) {
      try {
        const resp = await fetch(recorded.dataUrl);
        voiceBlob = await resp.blob();
      } catch {}
    }
    if (!voiceBlob || voiceBlob.size < 64) {
      setUploadError('ভয়েস নোট রেকর্ড করা যায়নি। আবার চেষ্টা করুন।');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }

    if (elapsed >= 2 && getLastRecordingPeakLevel() < 14) {
      setUploadError('ভয়েস খুবই ক্ষীণ শোনা যাচ্ছে — মাইক্রোফোন মিউট আছে কিনা দেখে নিন।');
      setTimeout(() => setUploadError(null), 3500);
    }

    const rawMime = (recorded.mimeType || voiceBlob.type || 'audio/webm').split(';')[0].trim();
    await uploadVoiceBlobToChat(voiceBlob, rawMime, duration);
  };

  const handleTogglePlayAudio = (msg: ChatMessage) => {
    if (playingAudioId === msg.id) {
      voicePlayer.stop();
      setPlayingAudioId(null);
    } else {
      setPlayingAudioId(msg.id);
      voicePlayer.play(
        msg.id,
        msg.audioUrl || '',
        () => setPlayingAudioId(null),
        (errMsg) => {
          setPlayingAudioId(null);
          if (errMsg) {
            setUploadError(errMsg);
            setTimeout(() => setUploadError(null), 3500);
          }
        }
      );
    }
  };

  const toggleMessageReaction = async (msg: ChatMessage, emoji: string) => {
    if (!currentUser?.uid || !convKey) return;
    setReactionMenuMsgId(null);

    const existingReactions: Record<string, string[]> = { ...(msg.reactions || {}) };
    const currentReactors = existingReactions[emoji] || [];
    const hasReacted = currentReactors.includes(currentUser.uid);

    if (hasReacted) {
      const updated = currentReactors.filter((uid) => uid !== currentUser.uid);
      if (updated.length > 0) existingReactions[emoji] = updated;
      else delete existingReactions[emoji];
    } else {
      existingReactions[emoji] = [...currentReactors, currentUser.uid];
    }

    const nextLiked = Boolean(existingReactions['❤️']?.length);

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id ? { ...m, reactions: existingReactions, liked: nextLiked } : m
      )
    );

    try {
      await updateDoc(doc(db, 'conversations', convKey, 'messages', msg.id), {
        reactions: existingReactions,
        liked: nextLiked,
      });
    } catch {}
  };

  const handleUnsendMessage = async (msg: ChatMessage) => {
    if (!currentUser?.uid || msg.senderId !== currentUser.uid || !convKey) return;
    const prevMessages = messages;
    const isLatest = messages[messages.length - 1]?.id === msg.id;
    const remaining = messages.filter((m) => m.id !== msg.id);
    setMessages(remaining);
    setReactionMenuMsgId(null);

    try {
      await deleteDoc(doc(db, 'conversations', convKey, 'messages', msg.id));
      if (isLatest) {
        const prevMsg = remaining[remaining.length - 1];
        const nextSummary = prevMsg
          ? prevMsg.text ||
            (prevMsg.messageType === 'image'
              ? '📷 Photo'
              : prevMsg.messageType === 'video'
              ? '🎬 Video'
              : prevMsg.messageType === 'sticker'
              ? `✨ ${prevMsg.stickerLabel || 'Sticker'}`
              : prevMsg.messageType === 'gif'
              ? `🎞️ ${prevMsg.gifTitle || 'GIF'}`
              : '🎵 Voice note')
          : 'Message unsent';
        await setDoc(
          doc(db, 'conversations', convKey),
          { lastMessage: nextSummary, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
    } catch (err) {
      console.warn('Unsend message failed:', err);
      setMessages(prevMessages);
    }
  };

  const editingTarget = editingItemId
    ? pendingMedia.find((m) => m.id === editingItemId) || null
    : null;

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-white select-none overflow-hidden">
      <div className="w-full max-w-3xl mx-auto flex-1 flex flex-col md:border-x border-neutral-100 dark:border-neutral-900 overflow-hidden relative">
        {/* Hidden File Input for Device Gallery Photo & Video Upload */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*"
          onChange={handleGalleryFileSelect}
          className="hidden"
        />

        {/* 1. Chat Header */}
        <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between shrink-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20">
          <div className="flex items-center space-x-1.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center -ml-1.5 rounded-full text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft size={20} />
            </button>
            <div
              onClick={() => onViewProfile(targetUser.uid)}
              className="flex items-center space-x-2.5 cursor-pointer min-w-0"
            >
              <div className="relative">
                <Avatar
                  src={liveTargetUser.photoURL}
                  alt={liveTargetUser.username}
                  size="sm"
                  hasGoldCrown={liveTargetUser.hasGoldCrown}
                />
                {isTargetOnline && (
                  <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-emerald-500 border border-white dark:border-black" />
                )}
              </div>
              <div className="flex flex-col min-w-0">
                <div className="flex items-center space-x-1">
                  <span className="font-bold text-xs text-neutral-950 dark:text-white truncate">
                    {liveTargetUser.displayName || liveTargetUser.username}
                  </span>
                  {liveTargetUser.isVerified && <VerifiedBadge size={11} />}
                  {liveTargetUser.hasGoldCrown && <GoldCrownBadge size={12} />}
                </div>
                <span
                  className={`text-[10px] truncate ${
                    isPartnerTyping || isTargetOnline
                      ? 'text-emerald-500 font-semibold'
                      : 'text-neutral-400'
                  }`}
                >
                  {isPartnerTyping
                    ? 'Typing...'
                    : isTargetOnline
                    ? 'Active now • Online'
                    : formatUserPresence(liveTargetUser)}
                </span>
              </div>
            </div>
          </div>

          {/* Call Action Buttons */}
          <div className="flex items-center space-x-0.5 text-neutral-950 dark:text-white">
            <button
              type="button"
              onClick={() => startCall(targetUser, 'audio')}
              title="Start Audio Call"
              aria-label="Start Audio Call"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            >
              <Phone size={18} className="stroke-[2]" />
            </button>

            <button
              type="button"
              onClick={() => startCall(targetUser, 'video')}
              title="Start Video Call"
              aria-label="Start Video Call"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            >
              <Video size={19} className="stroke-[2]" />
            </button>

            <button
              type="button"
              onClick={() => onViewProfile(targetUser.uid)}
              aria-label="Chat Info"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <Info size={18} />
            </button>
          </div>
        </div>

        {/* 2. Messages Stream List */}
        <div
          onClick={() => reactionMenuMsgId && setReactionMenuMsgId(null)}
          className="flex-1 overflow-y-auto p-3.5 space-y-3 no-scrollbar"
        >
          {/* Profile Card at Top of Stream */}
          <div className="py-6 flex flex-col items-center justify-center text-center space-y-2 border-b border-neutral-100 dark:border-neutral-900">
            <Avatar
              src={targetUser.photoURL}
              alt={targetUser.username}
              size="xl"
              hasGoldCrown={targetUser.hasGoldCrown}
            />
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-sm text-neutral-950 dark:text-white">
                {targetUser.displayName || targetUser.username}
              </span>
              {targetUser.isVerified && <VerifiedBadge size={14} />}
              {targetUser.hasGoldCrown && <GoldCrownBadge size={15} />}
            </div>
            <span className="text-xs text-neutral-500">
              @{targetUser.username} • Social City Direct
            </span>
            <button
              type="button"
              onClick={() => onViewProfile(targetUser.uid)}
              className="px-4 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold hover:bg-neutral-200 dark:hover:bg-neutral-800 active:scale-95 transition-all cursor-pointer"
            >
              View Profile
            </button>
          </div>

          {/* Message Items */}
          {messages.map((msg, idx) => {
            const msgDate = parseFirestoreDate(msg.createdAt);
            const prevDate = idx > 0 ? parseFirestoreDate(messages[idx - 1].createdAt) : null;
            const showDateDivider =
              !prevDate ||
              msgDate.getFullYear() !== prevDate.getFullYear() ||
              msgDate.getMonth() !== prevDate.getMonth() ||
              msgDate.getDate() !== prevDate.getDate();

            const formatDateLabel = (d: Date) => {
              const now = new Date();
              const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
              const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
              const diffDays = Math.round((todayStart - targetStart) / 86400000);
              if (diffDays === 0) return 'Today';
              if (diffDays === 1) return 'Yesterday';
              return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
            };

            const isMe = msg.senderId === currentUser?.uid;
            const isPlaying = playingAudioId === msg.id;
            const reactionEntries: [string, string[]][] = msg.reactions
              ? (Object.entries(msg.reactions) as [string, string[]][]).filter(
                  ([, uids]) => Array.isArray(uids) && uids.length > 0
                )
              : msg.liked
              ? [['❤️', ['legacy']]]
              : [];

            return (
              <React.Fragment key={msg.id}>
                {showDateDivider && (
                  <div className="flex items-center justify-center py-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-900 text-[10px] font-semibold text-neutral-500 dark:text-neutral-400">
                      {formatDateLabel(msgDate)}
                    </span>
                  </div>
                )}
              <div className={`flex flex-col group ${isMe ? 'items-end' : 'items-start'}`}>
                {/* Inline Multi-Emoji Reaction Bar */}
                {reactionMenuMsgId === msg.id && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className={`mb-1.5 px-2 py-1 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-lg flex items-center space-x-1.5 z-20 ${
                      isMe ? 'self-end' : 'self-start'
                    }`}
                  >
                    {QUICK_REACTION_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => toggleMessageReaction(msg, em)}
                        className="text-base hover:scale-125 active:scale-95 transition-transform cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  className={`flex items-center gap-1.5 max-w-full ${
                    isMe ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {/* Bubble Content */}
                  <div className="flex flex-col max-w-[78vw] sm:max-w-[420px]">
                    {/* Reply-to quote block */}
                    {msg.replyTo && (
                      <div
                        className={`mb-1 px-2.5 py-1.5 rounded-xl text-[10px] border-l-2 border-neutral-400 dark:border-neutral-500 bg-neutral-100/80 dark:bg-neutral-900/80 text-neutral-600 dark:text-neutral-300 ${
                          isMe ? 'self-end text-right' : 'self-start'
                        }`}
                      >
                        <span className="font-bold block">@{msg.replyTo.senderUsername}</span>
                        <span className="truncate block max-w-[200px]">{msg.replyTo.text}</span>
                      </div>
                    )}

                    {/* Text Message */}
                    {msg.messageType === 'text' && (
                      <div
                        onDoubleClick={() => toggleMessageReaction(msg, '❤️')}
                        className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words shadow-xs select-text ${
                          isMe
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-black rounded-br-xs'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white rounded-bl-xs border border-neutral-200/70 dark:border-neutral-800'
                        }`}
                      >
                        {msg.text}
                      </div>
                    )}

                    {/* Die-Cut Sticker Message */}
                    {msg.messageType === 'sticker' && (
                      <div
                        onDoubleClick={() => toggleMessageReaction(msg, '❤️')}
                        className="py-1 px-1 flex items-center justify-center"
                      >
                        <CommentStickerArtwork
                          id={msg.stickerId || 'lol_cry'}
                          size="lg"
                        />
                      </div>
                    )}

                    {/* Animated GIF Message */}
                    {msg.messageType === 'gif' && (
                      <div
                        onDoubleClick={() => toggleMessageReaction(msg, '❤️')}
                        className="rounded-2xl overflow-hidden shadow-xs"
                      >
                        <AnimatedReactionGifCard
                          url={msg.gifUrl}
                          title={msg.gifTitle}
                          size="lg"
                        />
                      </div>
                    )}

                    {/* Photo / Image Message (or fallback text if thumbnail unavailable) */}
                    {msg.messageType === 'image' && msg.imageUrl ? (
                      <div
                        className={`rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-sm bg-black ${
                          isMe ? 'rounded-br-xs' : 'rounded-bl-xs'
                        }`}
                      >
                        <div
                          onClick={() => setLightboxMedia({ type: 'image', url: msg.imageUrl! })}
                          className="relative cursor-pointer group/img overflow-hidden bg-black"
                        >
                          <img
                            src={msg.imageUrl}
                            alt="Shared attachment"
                            className="w-full max-h-72 object-contain bg-black"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute top-2 right-2 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover/img:opacity-100 transition-opacity">
                            <Maximize2 size={12} />
                          </div>
                        </div>
                        {msg.text && (
                          <div className="p-2.5 bg-neutral-100 dark:bg-neutral-900 text-[11px] text-neutral-800 dark:text-neutral-200 font-medium">
                            {msg.text}
                          </div>
                        )}
                      </div>
                    ) : msg.messageType === 'image' && msg.text ? (
                      <div
                        onDoubleClick={() => toggleMessageReaction(msg, '❤️')}
                        className={`px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words shadow-xs select-text ${
                          isMe
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-black rounded-br-xs'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white rounded-bl-xs border border-neutral-200/70 dark:border-neutral-800'
                        }`}
                      >
                        {msg.text}
                      </div>
                    ) : null}

                    {/* Video Message */}
                    {msg.messageType === 'video' && msg.videoUrl && (
                      <div
                        className={`rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-sm bg-black ${
                          isMe ? 'rounded-br-xs' : 'rounded-bl-xs'
                        }`}
                      >
                        <div className="relative bg-black">
                          <video
                            src={msg.videoUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full max-h-72 object-contain bg-black"
                          />
                          <button
                            type="button"
                            onClick={() => setLightboxMedia({ type: 'video', url: msg.videoUrl! })}
                            className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                            title="Fullscreen"
                          >
                            <Maximize2 size={12} />
                          </button>
                        </div>
                        {msg.text && (
                          <div className="p-2.5 bg-neutral-100 dark:bg-neutral-900 text-[11px] text-neutral-800 dark:text-neutral-200 font-medium">
                            {msg.text}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Voice Note Message */}
                    {msg.messageType === 'voice' && (
                      <div
                        className={`px-3.5 py-2.5 rounded-2xl flex items-center space-x-3 text-xs shadow-xs ${
                          isMe
                            ? 'bg-neutral-950 text-white dark:bg-white dark:text-black rounded-br-xs'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white rounded-bl-xs border border-neutral-200/70 dark:border-neutral-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleTogglePlayAudio(msg)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform cursor-pointer ${
                            isMe
                              ? 'bg-white text-black dark:bg-black dark:text-white'
                              : 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                          }`}
                          title={isPlaying ? 'Pause' : 'Play Voice Note'}
                        >
                          {isPlaying ? (
                            <Pause size={14} className="fill-current" />
                          ) : (
                            <Play size={14} className="ml-0.5 fill-current" />
                          )}
                        </button>

                        <div className="flex flex-col flex-1 min-w-[120px]">
                          <div className="flex items-center space-x-0.5 h-4">
                            {[40, 70, 90, 60, 30, 80, 100, 50, 65, 85, 45, 95, 60, 40].map(
                              (h, i) => (
                                <span
                                  key={i}
                                  style={{
                                    height: isPlaying
                                      ? `${Math.max(25, h * (0.4 + 0.6 * Math.sin(i + Date.now() / 200)))}%`
                                      : `${h * 0.45}%`,
                                  }}
                                  className={`w-1 rounded-full transition-all duration-150 ${
                                    isPlaying ? 'animate-pulse opacity-100' : 'opacity-70'
                                  } ${
                                    isMe
                                      ? 'bg-white dark:bg-black'
                                      : 'bg-neutral-900 dark:bg-white'
                                  }`}
                                />
                              )
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[9px] opacity-80 pt-1">
                            <span>
                              {(() => {
                                const totalSec = Math.max(0, Math.round(msg.audioDuration || 3));
                                const mins = Math.floor(totalSec / 60);
                                const secs = (totalSec % 60).toString().padStart(2, '0');
                                return `${mins}:${secs}`;
                              })()}
                            </span>
                            <span className="font-semibold">
                              {isPlaying ? 'Playing...' : 'Voice note'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Hover/Tap Message Actions: React, Reply, Unsend */}
                  <div className="flex items-center space-x-0.5 opacity-60 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReactionMenuMsgId((prev) => (prev === msg.id ? null : msg.id));
                      }}
                      className="p-1 rounded-full text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                      title="React"
                    >
                      <Smile size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(msg)}
                      className="p-1 rounded-full text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                      title="Reply"
                    >
                      <Reply size={13} />
                    </button>
                    {isMe && (
                      <button
                        type="button"
                        onClick={() => setPendingUnsendMsg(msg)}
                        className="p-1 rounded-full text-neutral-400 hover:text-rose-500 cursor-pointer"
                        title="Unsend"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Reaction Badges */}
                {reactionEntries.length > 0 && (
                  <div
                    className={`-mt-1.5 flex items-center space-x-1 z-10 ${
                      isMe ? 'self-end mr-8' : 'self-start ml-2'
                    }`}
                  >
                    {reactionEntries.map(([emoji, uids]) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => toggleMessageReaction(msg, emoji)}
                        className="px-1.5 py-0.5 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs text-[11px] flex items-center space-x-0.5 cursor-pointer"
                      >
                        <span>{emoji}</span>
                        {uids.length > 1 && (
                          <span className="text-[9px] font-bold text-neutral-500 tabular-nums">
                            {uids.length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center space-x-1 mt-0.5 px-1">
                  <span className="text-[9px] text-neutral-400">
                    {parseFirestoreDate(msg.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {isMe && (
                    <span className="inline-flex items-center space-x-0.5 text-[9px]">
                      {msg.status === 'failed' ? (
                        <button
                          type="button"
                          onClick={() => void handleRetryFailedMessage(msg)}
                          className="text-red-500 font-semibold flex items-center space-x-0.5 cursor-pointer hover:underline"
                          title="Tap to retry"
                        >
                          <AlertCircle size={11} />
                          <span>Failed</span>
                          <RotateCcw size={9} />
                        </button>
                      ) : msg.status === 'sending' ? (
                        <span className="text-neutral-400 flex items-center space-x-0.5" title="Sending">
                          <Clock size={10} />
                          <span>Sending</span>
                        </span>
                      ) : msg.status === 'seen' ||
                        (msg.readBy && msg.readBy.includes(targetUser.uid)) ? (
                        <span
                          className="text-neutral-950 dark:text-white font-bold flex items-center space-x-0.5"
                          title="Seen"
                        >
                          <CheckCheck size={12} className="stroke-[2.5]" />
                          <span>Seen</span>
                        </span>
                      ) : msg.status === 'delivered' ||
                        (msg.deliveredTo && msg.deliveredTo.includes(targetUser.uid)) ? (
                        <span
                          className="text-neutral-400 font-medium flex items-center space-x-0.5"
                          title="Delivered"
                        >
                          <CheckCheck size={12} className="stroke-[2]" />
                          <span>Delivered</span>
                        </span>
                      ) : (
                        <span className="text-neutral-400 flex items-center space-x-0.5" title="Sent">
                          <Check size={11} className="stroke-[2]" />
                          <span>Sent</span>
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
              </React.Fragment>
            );
          })}

          {/* Real-time Typing Indicator Bubble */}
          {isPartnerTyping && (
            <div className="flex items-center space-x-2">
              <Avatar src={liveTargetUser.photoURL} alt={liveTargetUser.username} size="xs" />
              <div className="px-3 py-2 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center space-x-1">
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-500 animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-500 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-neutral-500 animate-bounce [animation-delay:300ms]" />
              </div>
              <span className="text-[10px] text-neutral-500">
                @{liveTargetUser.username} লিখছেন...
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {uploadError && (
          <div className="px-4 py-2 bg-rose-500 text-white text-xs font-semibold text-center shrink-0">
            {uploadError}
          </div>
        )}

        {/* Expandable 3-Tab Expression Sheet (Emoji | Stickers | GIF) */}
        {showEmojiPicker && (
          <div className="border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black shrink-0 z-20 transition-all duration-200">
            {/* Pull-Up Drag Handle Bar */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsExprExpanded((prev) => !prev)}
              onTouchStart={(e) => {
                chatExprDragYRef.current = e.touches[0].clientY;
              }}
              onTouchEnd={(e) => {
                if (chatExprDragYRef.current === null) return;
                const dy = e.changedTouches[0].clientY - chatExprDragYRef.current;
                chatExprDragYRef.current = null;
                if (dy < -25) setIsExprExpanded(true);
                else if (dy > 35) {
                  if (isExprExpanded) setIsExprExpanded(false);
                  else setShowEmojiPicker(false);
                }
              }}
              className="w-full pt-1.5 pb-1 flex items-center justify-center cursor-ns-resize select-none"
              title={isExprExpanded ? 'নিচে টেনে ছোট করুন' : 'উপরে টেনে বড় করুন'}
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
                    onClick={() => setChatExprTab(t.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      chatExprTab === t.id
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
                  onClick={() => setIsExprExpanded((prev) => !prev)}
                  className="p-1.5 rounded-full text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  aria-label={isExprExpanded ? 'Collapse picker' : 'Expand picker'}
                >
                  {isExprExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsExprExpanded(false);
                    setShowEmojiPicker(false);
                  }}
                  className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                  aria-label="Close picker"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {chatExprTab === 'emoji' && (
              <div className="p-2">
                <EmojiPickerSheet
                  isOpen={true}
                  expanded={isExprExpanded}
                  onSelect={(emoji) => handleInputChange(inputText + emoji)}
                />
              </div>
            )}

            {chatExprTab === 'stickers' && (
              <div className="flex flex-col">
                <div className="px-3 pt-2 pb-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {(['All', ...STICKER_CATEGORIES] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setChatStickerCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                        chatStickerCategory === cat
                          ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                          : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div
                  className={`px-3 py-2.5 grid grid-cols-4 gap-2 overflow-y-auto no-scrollbar ${
                    isExprExpanded ? 'h-[45dvh] max-h-[380px]' : 'max-h-56'
                  }`}
                >
                  {STICKER_ITEMS.filter(
                    (st) => chatStickerCategory === 'All' || st.category === chatStickerCategory
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => void handleSendSticker(st)}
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

            {chatExprTab === 'gif' && (
              <div className="px-3 py-2.5 space-y-2">
                <input
                  type="text"
                  value={chatGifSearch}
                  onChange={(e) => setChatGifSearch(e.target.value)}
                  placeholder="Search GIFs..."
                  className="w-full px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                />

                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {GIF_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setChatGifCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer transition-colors ${
                        chatGifCategory === cat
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
                    isExprExpanded ? 'h-[40dvh] max-h-[340px]' : 'max-h-52'
                  }`}
                >
                  {GIF_REACTION_ITEMS.filter((g) => {
                    const matchesCat = chatGifCategory === 'All' || g.category === chatGifCategory;
                    const q = chatGifSearch.trim().toLowerCase();
                    const matchesSearch =
                      !q || g.title.toLowerCase().includes(q) || g.keywords.includes(q);
                    return matchesCat && matchesSearch;
                  }).map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => void handleSendGif(gif)}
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

        {/* Reply Preview Banner */}
        {replyTarget && (
          <div className="mx-3 mb-1.5 px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[11px] shrink-0">
            <div className="min-w-0 pr-2">
              <span className="text-neutral-500 font-semibold block">
                Replying to @{replyTarget.senderUsername}
              </span>
              <span className="text-neutral-900 dark:text-neutral-200 truncate block">
                {replyTarget.text ||
                  (replyTarget.messageType === 'image'
                    ? '📷 Photo'
                    : replyTarget.messageType === 'video'
                    ? '🎬 Video'
                    : replyTarget.messageType === 'sticker'
                    ? `✨ ${replyTarget.stickerLabel || 'Sticker'}`
                    : replyTarget.messageType === 'gif'
                    ? `🎞️ ${replyTarget.gifTitle || 'GIF'}`
                    : '🎵 Voice note')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReplyTarget(null)}
              className="p-1 text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* 3. Bottom Chat Input Bar */}
        <div className="p-2.5 pb-safe border-t border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md flex items-center space-x-1.5 shrink-0 z-10">
          <button
            type="button"
            onClick={() => setShowCameraModal(true)}
            disabled={isUploadingMedia}
            title="ক্যামেরা দিয়ে ছবি বা ভিডিও তুলুন"
            className="p-1.5 rounded-full text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform disabled:opacity-50 cursor-pointer"
          >
            <Camera size={19} className="stroke-[2]" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingMedia}
            title="গ্যালারি থেকে ছবি বা ভিডিও পাঠান"
            className="p-1.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white active:scale-90 transition-transform disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon size={19} className="stroke-[2]" />
          </button>

          {voiceState === 'preparing' ? (
            <div className="flex-1 h-9 px-3 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 size={14} className="text-rose-500 animate-spin shrink-0" />
                <span className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 truncate">
                  মাইক্রোফোন চালু হচ্ছে...
                </span>
              </div>
              <button
                type="button"
                onClick={handleCancelVoiceRecording}
                className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                বাতিল
              </button>
            </div>
          ) : voiceState === 'denied' ? (
            <div className="flex-1 h-9 px-2.5 bg-neutral-100 dark:bg-neutral-900 border border-rose-500/30 rounded-full flex items-center justify-between gap-1.5 min-w-0">
              <button
                type="button"
                onClick={handleCancelVoiceRecording}
                className="p-1 rounded-full text-neutral-500 hover:text-neutral-950 dark:hover:text-white shrink-0 cursor-pointer"
                aria-label="Close voice bar"
              >
                <X size={14} />
              </button>
              <span
                className="text-[10.5px] font-semibold text-neutral-700 dark:text-neutral-300 truncate flex-1"
                title={voiceDenyMessage}
              >
                {voiceDenyMessage || 'মাইক্রোফোনের অনুমতি দিন'}
              </span>
              <button
                type="button"
                onClick={() => void handleStartVoiceRecording(true)}
                className="px-3 py-1 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black text-[10.5px] font-bold shrink-0 cursor-pointer active:scale-95"
              >
                Allow Mic
              </button>
            </div>
          ) : isRecordingVoice ? (
            <div className="flex-1 h-9 px-3 bg-rose-500/10 border border-rose-500/30 rounded-full flex items-center justify-between gap-2 text-rose-500">
              <div className="flex items-center space-x-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-[11px] font-bold tabular-nums">
                  {Math.floor(voiceSeconds / 60)}:{String(voiceSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <div className="flex-1 flex items-center gap-[2px] h-4 min-w-0">
                {liveWaveBars.map((val, idx) => (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-rose-500/80 transition-all duration-100"
                    style={{ height: `${Math.max(20, Math.min(100, val))}%` }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handleCancelVoiceRecording}
                className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex-1 h-9 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-full flex items-center space-x-1.5 border border-transparent focus-within:border-neutral-400 dark:focus-within:border-neutral-700">
              <input
                type="text"
                value={inputText}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendText();
                }}
                placeholder="Message..."
                className="w-full bg-transparent text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                className="text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                aria-label="Emoji"
              >
                <Smile size={16} />
              </button>
            </div>
          )}

          {inputText.trim() && voiceState === 'idle' ? (
            <button
              type="button"
              onClick={handleSendText}
              className="p-2 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black active:scale-90 transition-transform cursor-pointer"
            >
              <Send size={15} />
            </button>
          ) : isRecordingVoice ? (
            <button
              type="button"
              onClick={handleSendVoiceNote}
              className="p-2 rounded-full bg-rose-500 text-white active:scale-90 font-bold transition-transform shadow-md cursor-pointer"
            >
              <Send size={17} />
            </button>
          ) : voiceState === 'idle' ? (
            <div className="flex items-center space-x-0.5">
              <button
                type="button"
                onClick={() => void handleStartVoiceRecording(true)}
                title="Record Voice Note"
                className="p-2 rounded-full text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white active:scale-90 cursor-pointer"
              >
                <Mic size={19} />
              </button>
              <button
                type="button"
                onClick={() => handleInputChange('❤️')}
                className="p-1.5 text-rose-500 active:scale-90 transition-transform cursor-pointer"
              >
                <Heart size={20} className="fill-rose-500" />
              </button>
            </div>
          ) : null}
        </div>

        {/* 4. Device Media Preview & Send Sheet */}
        {pendingMedia.length > 0 && (
          <div className="fixed inset-0 bg-black/80 z-50 p-4 flex items-center justify-center backdrop-blur-xs">
            <div className="w-full max-w-sm bg-white dark:bg-black text-neutral-950 dark:text-white rounded-3xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-900">
                <span className="text-xs font-bold">
                  মিডিয়া প্রিভিউ ({pendingMedia.length}টি নির্বাচিত)
                </span>
                <button
                  type="button"
                  onClick={clearPendingMedia}
                  disabled={isUploadingMedia}
                  className="text-neutral-400 hover:text-neutral-950 dark:hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto no-scrollbar">
                {pendingMedia.map((item) => (
                  <div
                    key={item.id}
                    className="relative aspect-square rounded-xl overflow-hidden bg-black border border-neutral-200 dark:border-neutral-800"
                  >
                    {item.mediaType === 'video' && item.previewUrl ? (
                      <video
                        src={item.previewUrl}
                        muted
                        playsInline
                        controls
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt="Preview"
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <div className="w-full h-full bg-neutral-900" />
                    )}

                    {!isUploadingMedia && (
                      <div className="absolute top-1.5 right-1.5 flex items-center space-x-1">
                        {item.mediaType === 'image' && (
                          <button
                            type="button"
                            onClick={() => setEditingItemId(item.id)}
                            className="p-1.5 rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                            title="Crop / Edit"
                          >
                            <Crop size={12} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePendingItem(item.id)}
                          className="p-1.5 rounded-full bg-rose-600/90 text-white hover:bg-rose-700 cursor-pointer"
                          title="সরান"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <input
                type="text"
                value={mediaCaption}
                onChange={(e) => setMediaCaption(e.target.value)}
                placeholder="ক্যাপশন যোগ করুন (ঐচ্ছিক)..."
                disabled={isUploadingMedia}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-xs focus:outline-hidden focus:border-neutral-500"
              />

              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (isUploadingMedia) {
                      abortControllerRef.current?.abort();
                    } else {
                      clearPendingMedia();
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  {isUploadingMedia ? 'বাতিল করুন' : 'ফিরে যান'}
                </button>
                <button
                  type="button"
                  onClick={handleSendPendingMedia}
                  disabled={isUploadingMedia || pendingMedia.length === 0}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold disabled:opacity-50 flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  {isUploadingMedia ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>পাঠানো হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Send size={13} />
                      <span>পাঠান</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 5. Fullscreen Photo / Video Lightbox Modal */}
        {lightboxMedia && (
          <div
            onClick={() => setLightboxMedia(null)}
            className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-md select-none"
          >
            <button
              type="button"
              onClick={() => setLightboxMedia(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-neutral-900 text-white hover:bg-neutral-800 cursor-pointer"
            >
              <X size={24} />
            </button>
            {lightboxMedia.url && (lightboxMedia.type === 'video' ? (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                playsInline
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[85dvh] object-contain bg-black rounded-2xl shadow-2xl"
              />
            ) : (
              <img
                src={lightboxMedia.url}
                alt="Full view"
                className="max-w-full max-h-[85dvh] object-contain bg-black rounded-2xl shadow-2xl"
                referrerPolicy="no-referrer"
              />
            ))}
          </div>
        )}

        <CameraCaptureModal
          isOpen={showCameraModal}
          onClose={() => setShowCameraModal(false)}
          mode="both"
          onCapture={(res) => {
            setShowCameraModal(false);
            setPendingMedia((prev) => [
              ...prev,
              {
                id: `cam_${Date.now()}`,
                file: res.file,
                mediaType: res.mediaType,
                previewUrl: res.previewUrl,
              },
            ]);
          }}
          onFallbackGallery={(files) => {
            setShowCameraModal(false);
            addSelectedFilesToQueue(files);
          }}
        />

        <ImageEditorModal
          isOpen={!!editingTarget}
          file={editingTarget?.file || null}
          defaultAspectRatio="1:1"
          onClose={() => setEditingItemId(null)}
          onApply={(edited) => {
            if (!editingItemId) return;
            setPendingMedia((prev) =>
              prev.map((item) => {
                if (item.id !== editingItemId) return item;
                URL.revokeObjectURL(item.previewUrl);
                return {
                  ...item,
                  file: edited.file,
                  previewUrl: edited.previewUrl,
                };
              })
            );
            setEditingItemId(null);
          }}
        />
        <ConfirmDialog
          isOpen={Boolean(pendingUnsendMsg)}
          title="মেসেজটি ডিলিট (Unsend) করতে চান?"
          description="এটি চ্যাট থেকে সবার জন্য স্থায়ীভাবে মুছে যাবে।"
          confirmText="হ্যাঁ, ডিলিট করুন"
          cancelText="বাতিল"
          loading={unsendingMsg}
          onConfirm={async () => {
            if (!pendingUnsendMsg) return;
            setUnsendingMsg(true);
            try {
              await handleUnsendMessage(pendingUnsendMsg);
            } finally {
              setUnsendingMsg(false);
              setPendingUnsendMsg(null);
            }
          }}
          onCancel={() => setPendingUnsendMsg(null)}
        />
      </div>
    </div>
  );
};
