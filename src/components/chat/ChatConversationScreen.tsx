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
} from 'lucide-react';
import { UserProfile, ChatMessage } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { uploadMediaToTelegram } from '../../utils/telegramMedia';
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';
import { doc, setDoc, getDoc, updateDoc, onSnapshot, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import { isUserOnline, formatUserPresence } from '../../utils/presenceUtils';
import {
  startAudioRecording,
  stopAudioRecording,
  cancelAudioRecording,
  voicePlayer,
} from '../../utils/audioUtils';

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

export const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({
  targetUser,
  onBack,
  onViewProfile,
}) => {
  const { currentUser, allAccounts } = useAuth();
  const { startCall } = useCall();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();

  // Real-time live presence tracking for target user
  const [liveTargetUser, setLiveTargetUser] = useState<UserProfile>(() => {
    return (allAccounts || []).find((u) => u.uid === targetUser.uid) || targetUser;
  });

  // Periodic presence ticker to re-evaluate isTargetOnline live every 2.5 seconds
  const [, setPresenceTicker] = useState<number>(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceTicker((t) => t + 1);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!targetUser?.uid) return;
    try {
      const userRef = doc(db, 'users', targetUser.uid);
      const unsub = onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          setLiveTargetUser({ ...targetUser, ...snap.data() } as UserProfile);
        }
      });
      return () => unsub();
    } catch {}
  }, [targetUser?.uid]);

  const isTargetOnline = isUserOnline(liveTargetUser);

  // Stop voice player on unmount
  useEffect(() => {
    return () => {
      voicePlayer.stop();
      cancelAudioRecording();
    };
  }, []);

  // Create deterministic conversation key
  const convKey = currentUser?.uid
    ? [currentUser.uid, targetUser.uid].sort().join('_')
    : `conv_${targetUser.uid}`;

  const storageKey = `aissymon_chat_${convKey}`;

  // Initial messages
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
  const [lightboxMedia, setLightboxMedia] = useState<{ type: 'image' | 'video'; url: string } | null>(null);

  // Direct device media & camera states
  const [pendingMedia, setPendingMedia] = useState<PendingChatMedia[]>([]);
  const [mediaCaption, setMediaCaption] = useState<string>('');
  const [showCameraModal, setShowCameraModal] = useState<boolean>(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Voice note state
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceSeconds, setVoiceSeconds] = useState<number>(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const voiceTimerRef = useRef<any>(null);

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
  }, [messages]);

  // Mark conversation as read on opening
  useEffect(() => {
    if (!convKey || !currentUser) return;
    try {
      const parentRef = doc(db, 'conversations', convKey);
      getDoc(parentRef)
        .then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            if (data.unreadBy && Array.isArray(data.unreadBy) && data.unreadBy.includes(currentUser.uid)) {
              const updatedUnread = data.unreadBy.filter((uid: string) => uid !== currentUser.uid);
              updateDoc(parentRef, { unreadBy: updatedUnread }).catch(() => {});
            }
          }
        })
        .catch(() => {});
    } catch {}
  }, [convKey, currentUser?.uid]);

  // Real-time Firestore sync for messages
  useEffect(() => {
    if (!convKey) return;
    try {
      const messagesRef = collection(db, 'conversations', convKey, 'messages');
      const unsub = onSnapshot(
        messagesRef,
        (snapshot) => {
          // Automatically mark incoming messages from targetUser as seen
          if (currentUser?.uid) {
            snapshot.docs.forEach((d) => {
              const m = d.data();
              if (m.senderId === targetUser.uid && (!m.readBy || !m.readBy.includes(currentUser.uid))) {
                updateDoc(d.ref, {
                  status: 'seen',
                  readBy: [...(m.readBy || []), currentUser.uid],
                }).catch(() => {});
              }
            });
          }

          const remoteMsgs: ChatMessage[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              ...data,
              id: d.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            } as ChatMessage;
          });
          setMessages((prev) => {
            const map = new Map<string, ChatMessage>();
            const remoteIds = new Set(remoteMsgs.map((m) => m.id));
            prev
              .filter((m) => !remoteIds.has(m.id) && Date.now() - new Date(m.createdAt).getTime() < 12000)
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
  }, [convKey]);

  // When targetUser is online, mark pending sent messages as delivered immediately
  useEffect(() => {
    if (!convKey || !isTargetOnline || !currentUser?.uid) return;
    const toMark: string[] = [];
    setMessages((prev) =>
      prev.map((m) => {
        if (m.senderId === currentUser.uid && m.status === 'sent') {
          toMark.push(m.id);
          return { ...m, status: 'delivered', deliveredTo: [targetUser.uid] };
        }
        return m;
      })
    );
    if (toMark.length > 0) {
      toMark.forEach((msgId) => {
        const msgDoc = doc(db, 'conversations', convKey, 'messages', msgId);
        updateDoc(msgDoc, {
          status: 'delivered',
          deliveredTo: [targetUser.uid],
        }).catch(() => {});
      });
    }
  }, [isTargetOnline, convKey, currentUser?.uid, targetUser.uid]);

  // Persist messages to local storage cache for instant resumption
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
      }
    } catch {}
  }, [messages, storageKey]);

  const syncConversationParent = async (lastText: string) => {
    if (!convKey || !currentUser || !targetUser) return;
    try {
      const parentRef = doc(db, 'conversations', convKey);
      await setDoc(
        parentRef,
        {
          id: convKey,
          participants: [currentUser.uid, targetUser.uid],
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
          unreadBy: [targetUser.uid],
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    } catch (err) {
      console.warn('Sync conversation note:', err);
    }
  };

  // Voice recording timer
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

  const handleSendText = async () => {
    if (!inputText.trim() || !currentUser) return;
    const text = inputText.trim();
    const isRecipientOnline = isUserOnline(liveTargetUser);

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      text: text,
      messageType: 'text',
      status: isRecipientOnline ? 'delivered' : 'sent',
      deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
    setInputText('');

    try {
      const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
      await setDoc(msgDoc, sanitizeFirestoreData({
        ...newMsg,
        createdAt: serverTimestamp(),
      })).catch(() => {});
      await syncConversationParent(text);
    } catch {}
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
    startUpload('প্রসেসিং...');

    const captionText = mediaCaption.trim();
    const isRecipientOnline = isUserOnline(liveTargetUser);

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
            updateProgress(Math.min(95, basePct + Math.round((pct / 100) * spanPct)), 'প্রসেসিং...');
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
          status: isRecipientOnline ? 'delivered' : 'sent',
          deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
          readBy: [currentUser.uid],
          createdAt: new Date(),
        };

        setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));

        const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
        await setDoc(msgDoc, sanitizeFirestoreData({
          ...newMsg,
          createdAt: serverTimestamp(),
        })).catch(() => {});

        await syncConversationParent(item.mediaType === 'video' ? '🎬 Video' : '📷 Photo');
      }

      finishUpload('সম্পন্ন ✓');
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

  const handleStartVoiceRecording = async () => {
    setIsRecordingVoice(true);
    setVoiceSeconds(0);
    await startAudioRecording();
  };

  const handleCancelVoiceRecording = () => {
    cancelAudioRecording();
    setIsRecordingVoice(false);
    setVoiceSeconds(0);
  };

  const handleSendVoiceNote = async () => {
    if (!currentUser) return;
    setIsRecordingVoice(false);
    const recorded = await stopAudioRecording(voiceSeconds);
    const duration = recorded.durationSeconds || (voiceSeconds > 0 ? voiceSeconds : 3);
    const isRecipientOnline = isUserOnline(liveTargetUser);
    setVoiceSeconds(0);

    let voiceBlob = recorded.blob;
    if ((!voiceBlob || voiceBlob.size === 0) && recorded.dataUrl) {
      try {
        const resp = await fetch(recorded.dataUrl);
        voiceBlob = await resp.blob();
      } catch {}
    }
    if (!voiceBlob || voiceBlob.size === 0) {
      setUploadError('ভয়েস নোট রেকর্ড করা যায়নি। আবার চেষ্টা করুন।');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }

    const rawMime = (recorded.mimeType || voiceBlob.type || 'audio/webm').split(';')[0].trim();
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
      status: isRecipientOnline ? 'delivered' : 'sent',
      deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages((prev) => (prev.some((m) => m.id === msgId) ? prev : [...prev, optimisticMsg]));
    startUpload('প্রসেসিং...');

    try {
      const uploaded = await uploadMediaToTelegram(voiceFile, {
        category: 'voice_notes',
        username: currentUser.username,
        caption: `Voice note (${duration}s)`,
        mediaType: 'audio',
        duration,
        onProgress: (pct) => {
          updateProgress(pct, 'প্রসেসিং...');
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

      const msgDoc = doc(db, 'conversations', convKey, 'messages', msgId);
      await setDoc(
        msgDoc,
        sanitizeFirestoreData({
          ...persistedMsg,
          createdAt: serverTimestamp(),
        })
      );
      await syncConversationParent('🎵 Voice note');
      finishUpload('সম্পন্ন ✓');
    } catch (err: any) {
      resetUpload();
      URL.revokeObjectURL(localPreviewUrl);
      setMessages((prev) => prev.filter((m) => m.id !== msgId));
      setUploadError(err?.message || 'ভয়েস নোট পাঠানো যায়নি।');
      setTimeout(() => setUploadError(null), 4000);
    }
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
        () => setPlayingAudioId(null)
      );
    }
  };

  const toggleMessageLike = (msgId: string) => {
    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, liked: !m.liked } : m)));
  };

  const editingTarget = editingItemId ? pendingMedia.find((m) => m.id === editingItemId) || null : null;

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-hidden relative">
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
      <div className="h-11 px-2.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between shrink-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20">
        <div className="flex items-center space-x-1.5 min-w-0">
          <button
            onClick={onBack}
            className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
            aria-label="Back"
          >
            <ArrowLeft size={20} />
          </button>
          <div
            onClick={() => onViewProfile(targetUser.uid)}
            className="flex items-center space-x-2 cursor-pointer min-w-0"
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
                <span className="font-semibold text-xs text-neutral-900 dark:text-neutral-100 truncate">
                  {liveTargetUser.displayName || liveTargetUser.username}
                </span>
                {liveTargetUser.isVerified && <VerifiedBadge size={11} />}
                {liveTargetUser.hasGoldCrown && <GoldCrownBadge size={12} />}
              </div>
              <span className={`text-[9px] truncate ${isTargetOnline ? 'text-emerald-500 font-semibold' : 'text-neutral-400'}`}>
                {isTargetOnline ? 'Active now • Online' : formatUserPresence(liveTargetUser)}
              </span>
            </div>
          </div>
        </div>

        {/* Call Action Buttons */}
        <div className="flex items-center space-x-1.5 text-neutral-800 dark:text-neutral-200">
          <button
            onClick={() => startCall(targetUser, 'audio')}
            title="Start Real Audio Call"
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-neutral-700 dark:text-neutral-200"
          >
            <Phone size={18} className="stroke-[2]" />
          </button>

          <button
            onClick={() => startCall(targetUser, 'video')}
            title="Start Real Video Call"
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-sky-500"
          >
            <Video size={19} className="stroke-[2]" />
          </button>

          <button
            onClick={() => onViewProfile(targetUser.uid)}
            className="p-1.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
          >
            <Info size={18} />
          </button>
        </div>
      </div>

      {/* 2. Messages Stream List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 no-scrollbar">
        {/* Profile Card at Top of Stream */}
        <div className="py-6 flex flex-col items-center justify-center text-center space-y-2 border-b border-neutral-100 dark:border-neutral-900">
          <Avatar
            src={targetUser.photoURL}
            alt={targetUser.username}
            size="xl"
            hasGoldCrown={targetUser.hasGoldCrown}
          />
          <div className="flex items-center space-x-1.5">
            <span className="font-bold text-sm text-neutral-900 dark:text-neutral-100">
              {targetUser.displayName || targetUser.username}
            </span>
            {targetUser.isVerified && <VerifiedBadge size={14} />}
            {targetUser.hasGoldCrown && <GoldCrownBadge size={15} />}
          </div>
          <span className="text-xs text-neutral-500">@{targetUser.username} • Social City Direct</span>
          <button
            onClick={() => onViewProfile(targetUser.uid)}
            className="px-3.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-95 transition-all"
          >
            View Profile
          </button>
        </div>

        {/* Message Items */}
        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser?.uid;
          const isPlaying = playingAudioId === msg.id;

          return (
            <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
              {/* Text Message */}
              {msg.messageType === 'text' && (
                <div
                  onDoubleClick={() => toggleMessageLike(msg.id)}
                  className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words shadow-xs select-text ${
                    isMe
                      ? 'bg-sky-500 text-white rounded-br-xs'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 rounded-bl-xs'
                  }`}
                >
                  {msg.text}
                </div>
              )}

              {/* Photo / Image Message */}
              {msg.messageType === 'image' && msg.imageUrl && (
                <div
                  className={`max-w-[80%] rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-sm ${
                    isMe ? 'rounded-br-xs' : 'rounded-bl-xs'
                  }`}
                >
                  <div
                    onClick={() => setLightboxMedia({ type: 'image', url: msg.imageUrl! })}
                    className="relative cursor-pointer group/img overflow-hidden bg-neutral-900"
                  >
                    <img
                      src={msg.imageUrl}
                      alt="Shared attachment"
                      className="w-full max-h-64 object-cover group-hover/img:scale-102 transition-transform duration-300"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-2 right-2 p-1 rounded-full bg-black/50 text-white opacity-0 group-hover/img:opacity-100 transition-opacity">
                      <Maximize2 size={12} />
                    </div>
                  </div>
                  {msg.text && (
                    <div className="p-2 bg-neutral-100 dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300 font-medium">
                      {msg.text}
                    </div>
                  )}
                </div>
              )}

              {/* Video Message */}
              {msg.messageType === 'video' && msg.videoUrl && (
                <div
                  className={`max-w-[80%] rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-sm bg-black ${
                    isMe ? 'rounded-br-xs' : 'rounded-bl-xs'
                  }`}
                >
                  <div className="relative">
                    <video
                      src={msg.videoUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-64 bg-black"
                    />
                    <button
                      type="button"
                      onClick={() => setLightboxMedia({ type: 'video', url: msg.videoUrl! })}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80"
                      title="Fullscreen"
                    >
                      <Maximize2 size={12} />
                    </button>
                  </div>
                  {msg.text && (
                    <div className="p-2 bg-neutral-100 dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300 font-medium">
                      {msg.text}
                    </div>
                  )}
                </div>
              )}

              {/* Voice Note Message */}
              {msg.messageType === 'voice' && (
                <div
                  className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl flex items-center space-x-3 text-xs shadow-xs ${
                    isMe
                      ? 'bg-sky-500 text-white rounded-br-xs'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-neutral-100 rounded-bl-xs'
                  }`}
                >
                  <button
                    onClick={() => handleTogglePlayAudio(msg)}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-90 transition-transform cursor-pointer ${
                      isMe ? 'bg-white text-sky-500' : 'bg-sky-500 text-white'
                    }`}
                    title={isPlaying ? 'Pause' : 'Play Voice Note'}
                  >
                    {isPlaying ? <Pause size={14} className="fill-current" /> : <Play size={14} className="ml-0.5 fill-current" />}
                  </button>

                  <div className="flex flex-col flex-1 min-w-[120px]">
                    <div className="flex items-center space-x-0.5 h-4">
                      {[40, 70, 90, 60, 30, 80, 100, 50, 65, 85, 45, 95, 60, 40].map((h, i) => (
                        <span
                          key={i}
                          style={{
                            height: isPlaying
                              ? `${Math.max(25, h * (0.4 + 0.6 * Math.sin(i + Date.now() / 200)))}%`
                              : `${h * 0.45}%`,
                          }}
                          className={`w-1 rounded-full transition-all duration-150 ${
                            isPlaying
                              ? isMe
                                ? 'bg-white animate-pulse'
                                : 'bg-sky-500 animate-pulse'
                              : isMe
                              ? 'bg-white/70'
                              : 'bg-sky-500/70'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[9px] opacity-85 pt-1">
                      <span>0:0{msg.audioDuration || 3}</span>
                      <span className="font-semibold">{isPlaying ? 'Playing...' : 'Voice note'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Heart reaction badge */}
              {msg.liked && (
                <div
                  onClick={() => toggleMessageLike(msg.id)}
                  className={`-mt-2 px-1.5 py-0.5 rounded-full bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 shadow-xs flex items-center space-x-0.5 cursor-pointer z-10 ${
                    isMe ? 'self-end mr-2' : 'self-start ml-2'
                  }`}
                >
                  <Heart size={11} className="fill-rose-500 text-rose-500" />
                </div>
              )}

              <div className="flex items-center space-x-1 mt-0.5 px-1">
                <span className="text-[9px] text-neutral-400">
                  {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                {isMe && (
                  <span className="inline-flex items-center space-x-0.5 text-[9px]">
                    {msg.status === 'seen' || (msg.readBy && msg.readBy.includes(targetUser.uid)) ? (
                      <span className="text-sky-500 font-bold flex items-center space-x-0.5" title="Seen">
                        <CheckCheck size={12} className="stroke-[2.5]" />
                        <span>Seen</span>
                      </span>
                    ) : msg.status === 'delivered' || (msg.deliveredTo && msg.deliveredTo.includes(targetUser.uid)) || isTargetOnline ? (
                      <span className="text-neutral-400 font-medium flex items-center space-x-0.5" title="Delivered">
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
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {uploadError && (
        <div className="px-4 py-2 bg-rose-500 text-white text-xs font-semibold text-center shrink-0">
          {uploadError}
        </div>
      )}

      {/* 3. Bottom Chat Input Bar */}
      <div className="p-2 border-t border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md flex items-center space-x-1.5 shrink-0 z-10">
        {/* Live Camera Capture Button */}
        <button
          onClick={() => setShowCameraModal(true)}
          disabled={isUploadingMedia}
          title="ক্যামেরা দিয়ে ছবি বা ভিডিও তুলুন"
          className="p-1.5 rounded-full text-sky-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform disabled:opacity-50 cursor-pointer"
        >
          <Camera size={19} className="stroke-[2]" />
        </button>

        {/* Device Gallery Photo/Video Picker */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploadingMedia}
          title="গ্যালারি থেকে ছবি বা ভিডিও পাঠান"
          className="p-1.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-sky-500 active:scale-90 transition-transform disabled:opacity-50 cursor-pointer"
        >
          <ImageIcon size={19} className="stroke-[2]" />
        </button>

        {/* Text Input / Voice Recorder Active State */}
        {isRecordingVoice ? (
          <div className="flex-1 h-9 px-2.5 bg-rose-500/10 border border-rose-500/30 rounded-full flex items-center justify-between text-rose-500">
            <div className="flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span className="text-[11px] font-semibold">Recording... 0:0{voiceSeconds}</span>
            </div>
            <button
              onClick={handleCancelVoiceRecording}
              className="text-neutral-400 hover:text-neutral-600 dark:hover:text-white text-[11px] font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex-1 h-9 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-full flex items-center space-x-1.5 border border-transparent focus-within:border-neutral-400 dark:focus-within:border-neutral-700">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSendText();
              }}
              placeholder="Message..."
              className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
            />
          </div>
        )}

        {/* Action Controls: Send or Mic or Heart */}
        {inputText.trim() ? (
          <button
            onClick={handleSendText}
            className="p-1.5 rounded-full text-sky-500 hover:text-sky-600 active:scale-90 font-bold transition-transform cursor-pointer"
          >
            <Send size={18} />
          </button>
        ) : isRecordingVoice ? (
          <button
            onClick={handleSendVoiceNote}
            className="p-2 rounded-full bg-rose-500 text-white active:scale-90 font-bold transition-transform shadow-md cursor-pointer"
          >
            <Send size={18} />
          </button>
        ) : (
          <div className="flex items-center space-x-1">
            <button
              onClick={handleStartVoiceRecording}
              title="Record Voice Note"
              className="p-2 rounded-full text-neutral-500 hover:text-neutral-700 dark:hover:text-white active:scale-90 cursor-pointer"
            >
              <Mic size={20} />
            </button>
            <button
              onClick={() => {
                setInputText('❤️');
              }}
              className="p-2 text-rose-500 active:scale-90 transition-transform cursor-pointer"
            >
              <Heart size={22} className="fill-rose-500" />
            </button>
          </div>
        )}
      </div>

      {/* 4. Device Media Preview & Send Sheet */}
      {pendingMedia.length > 0 && (
        <div className="fixed inset-0 bg-black/80 z-50 p-4 flex items-center justify-center backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-xs font-bold">
                মিডিয়া প্রিভিউ ({pendingMedia.length}টি নির্বাচিত)
              </span>
              <button
                type="button"
                onClick={clearPendingMedia}
                disabled={isUploadingMedia}
                className="text-neutral-400 hover:text-neutral-600 dark:hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto no-scrollbar">
              {pendingMedia.map((item) => (
                <div
                  key={item.id}
                  className="relative aspect-square rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                >
                  {item.mediaType === 'video' ? (
                    <video src={item.previewUrl} muted playsInline controls className="w-full h-full object-cover" />
                  ) : (
                    <img src={item.previewUrl} alt="Preview" className="w-full h-full object-cover" />
                  )}

                  {!isUploadingMedia && (
                    <div className="absolute top-1.5 right-1.5 flex items-center space-x-1">
                      {item.mediaType === 'image' && (
                        <button
                          type="button"
                          onClick={() => setEditingItemId(item.id)}
                          className="p-1.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                          title="Crop / Edit"
                        >
                          <Crop size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePendingItem(item.id)}
                        className="p-1.5 rounded-full bg-rose-600/85 text-white hover:bg-rose-700 cursor-pointer"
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
              className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden focus:border-sky-500"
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
                className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                {isUploadingMedia ? 'বাতিল করুন' : 'ফিরে যান'}
              </button>
              <button
                type="button"
                onClick={handleSendPendingMedia}
                disabled={isUploadingMedia || pendingMedia.length === 0}
                className="flex-1 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-xs font-bold text-white disabled:opacity-50 flex items-center justify-center space-x-1.5 cursor-pointer"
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
            onClick={() => setLightboxMedia(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-neutral-800/80 text-white hover:bg-neutral-700 cursor-pointer"
          >
            <X size={24} />
          </button>
          {lightboxMedia.type === 'video' ? (
            <video
              src={lightboxMedia.url}
              controls
              autoPlay
              playsInline
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl"
            />
          ) : (
            <img
              src={lightboxMedia.url}
              alt="Full view"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
              referrerPolicy="no-referrer"
            />
          )}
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
    </div>
  );
};
