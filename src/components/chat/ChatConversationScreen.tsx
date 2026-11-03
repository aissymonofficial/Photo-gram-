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
  Link as LinkIcon,
  Sparkles,
  Mic,
  Play,
  Pause,
  Maximize2,
  CheckCheck,
  Smile,
  Volume2,
  Camera,
  UploadCloud,
  Check
} from 'lucide-react';
import { UserProfile, ChatMessage } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { resolvePhotoLink, readGalleryFileAsBase64, isValidImageUrl } from '../../utils/imageUtils';
import { doc, setDoc, getDoc, updateDoc, onSnapshot, collection, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { isUserOnline, formatUserPresence } from '../../utils/presenceUtils';
import { 
  startAudioRecording, 
  stopAudioRecording, 
  cancelAudioRecording, 
  voicePlayer 
} from '../../utils/audioUtils';

interface ChatConversationScreenProps {
  targetUser: UserProfile;
  onBack: () => void;
  onViewProfile: (userId: string) => void;
}

const PRESET_PHOTO_LINKS = [
  {
    title: 'Tokyo Cyberpunk Neon',
    url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Sunset Golden Hour',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Leica 35mm Monochrome',
    url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Aesthetic Cafe',
    url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Minimalist Architecture',
    url: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80',
  },
  {
    title: 'Nordic Mountain Vista',
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=800&q=80',
  },
];

export const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({
  targetUser,
  onBack,
  onViewProfile,
}) => {
  const { currentUser, allAccounts } = useAuth();
  const { startCall } = useCall();
  const { startUpload, updateProgress, finishUpload } = useUploadProgress();

  // Real-time live presence tracking for target user
  const [liveTargetUser, setLiveTargetUser] = useState<UserProfile>(() => {
    return (allAccounts || []).find(u => u.uid === targetUser.uid) || targetUser;
  });

  // Periodic presence ticker to re-evaluate isTargetOnline live every 2.5 seconds
  const [, setPresenceTicker] = useState<number>(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setPresenceTicker(t => t + 1);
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
    } catch (e) {}

    return [];
  });

  const [inputText, setInputText] = useState<string>('');
  const [showImageModal, setShowImageModal] = useState<boolean>(false);
  const [imageUrlInput, setImageUrlInput] = useState<string>('');
  const [imageCaption, setImageCaption] = useState<string>('');
  const [imagePreviewError, setImagePreviewError] = useState<boolean>(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  // File upload state
  const [isUploadingGallery, setIsUploadingGallery] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Voice note state
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceSeconds, setVoiceSeconds] = useState<number>(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const voiceTimerRef = useRef<any>(null);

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
      getDoc(parentRef).then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.unreadBy && Array.isArray(data.unreadBy) && data.unreadBy.includes(currentUser.uid)) {
            const updatedUnread = data.unreadBy.filter((uid: string) => uid !== currentUser.uid);
            updateDoc(parentRef, { unreadBy: updatedUnread }).catch(() => {});
          }
        }
      }).catch(() => {});
    } catch (e) {}
  }, [convKey, currentUser?.uid]);

  // Real-time Firestore sync for messages
  useEffect(() => {
    if (!convKey) return;
    try {
      const messagesRef = collection(db, 'conversations', convKey, 'messages');
      const unsub = onSnapshot(messagesRef, (snapshot) => {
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

        const remoteMsgs: ChatMessage[] = snapshot.docs.map(d => {
          const data = d.data();
          return {
            ...data,
            id: d.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
          } as ChatMessage;
        });
        setMessages(prev => {
          const map = new Map<string, ChatMessage>();
          const remoteIds = new Set(remoteMsgs.map(m => m.id));
          // Retain recent optimistic messages not yet confirmed by Firestore
          prev
            .filter(m => !remoteIds.has(m.id) && (Date.now() - new Date(m.createdAt).getTime() < 12000))
            .forEach(m => map.set(m.id, m));
          remoteMsgs.forEach(m => map.set(m.id, m));
          const list = Array.from(map.values());
          list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          return list;
        });
      }, (e) => {
        console.warn('Chat Firestore sync note:', e);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [convKey]);

  // When targetUser is online, mark pending sent messages as delivered immediately
  useEffect(() => {
    if (!convKey || !isTargetOnline || !currentUser?.uid) return;
    setMessages(prev =>
      prev.map(m => {
        if (m.senderId === currentUser.uid && m.status === 'sent') {
          return { ...m, status: 'delivered', deliveredTo: [targetUser.uid] };
        }
        return m;
      })
    );
    try {
      messages.forEach((m) => {
        if (m.senderId === currentUser.uid && m.status === 'sent') {
          const msgDoc = doc(db, 'conversations', convKey, 'messages', m.id);
          updateDoc(msgDoc, {
            status: 'delivered',
            deliveredTo: [targetUser.uid],
          }).catch(() => {});
        }
      });
    } catch {}
  }, [isTargetOnline, convKey]);

  // Persist messages to local storage cache for instant resumption
  useEffect(() => {
    try {
      if (messages.length > 0) {
        localStorage.setItem(storageKey, JSON.stringify(messages.slice(-60)));
      }
    } catch (e) {}
  }, [messages, storageKey]);

  const syncConversationParent = async (lastText: string) => {
    if (!convKey || !currentUser || !targetUser) return;
    try {
      const parentRef = doc(db, 'conversations', convKey);
      await setDoc(parentRef, {
        id: convKey,
        participants: [currentUser.uid, targetUser.uid],
        participantUsers: {
          [currentUser.uid]: {
            uid: currentUser.uid,
            username: currentUser.username,
            displayName: currentUser.displayName,
            photoURL: currentUser.photoURL || '',
            hasGoldCrown: !!currentUser.hasGoldCrown,
            isVerified: !!currentUser.isVerified
          },
          [targetUser.uid]: {
            uid: targetUser.uid,
            username: targetUser.username,
            displayName: targetUser.displayName,
            photoURL: targetUser.photoURL || '',
            hasGoldCrown: !!targetUser.hasGoldCrown,
            isVerified: !!targetUser.isVerified
          }
        },
        lastMessage: lastText,
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        unreadBy: [targetUser.uid],
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (err) {
      console.warn('Sync conversation note:', err);
    }
  };

  // Voice recording timer
  useEffect(() => {
    if (isRecordingVoice) {
      setVoiceSeconds(0);
      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds(prev => prev + 1);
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

    setMessages(prev => [...prev, newMsg]);
    setInputText('');

    try {
      const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
      await setDoc(msgDoc, {
        ...newMsg,
        createdAt: serverTimestamp()
      }).catch(() => {});
      await syncConversationParent(text);
    } catch (e) {}
  };

  const handleSendImage = async (customUrl?: string, caption?: string) => {
    const rawUrl = customUrl || imageUrlInput.trim();
    if (!rawUrl || imagePreviewError || !currentUser) return;

    const resolved = resolvePhotoLink(rawUrl);
    const text = caption || imageCaption.trim() || 'Shared a photo';
    const isRecipientOnline = isUserOnline(liveTargetUser);

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      imageUrl: resolved,
      text: text,
      messageType: 'image',
      status: isRecipientOnline ? 'delivered' : 'sent',
      deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages(prev => [...prev, newMsg]);
    setImageUrlInput('');
    setImageCaption('');
    setShowImageModal(false);

    try {
      const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
      await setDoc(msgDoc, {
        ...newMsg,
        createdAt: serverTimestamp()
      }).catch(() => {});
      await syncConversationParent('📷 Photo');
    } catch (e) {}
  };

  const handleGalleryFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !currentUser) return;

    const file = files[0];
    setIsUploadingGallery(true);
    startUpload('চ্যাটে ছবি আপলোড হচ্ছে...');
    updateProgress(45, 'ছবি প্রসেস হচ্ছে...');

    try {
      const base64 = await readGalleryFileAsBase64(file);
      const text = file.name ? `📷 ${file.name}` : 'Shared from gallery';
      const isRecipientOnline = isUserOnline(liveTargetUser);

      const newMsg: ChatMessage = {
        id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        conversationId: convKey,
        senderId: currentUser.uid,
        senderUsername: currentUser.username,
        imageUrl: base64,
        text: text,
        messageType: 'image',
        status: isRecipientOnline ? 'delivered' : 'sent',
        deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
        readBy: [currentUser.uid],
        createdAt: new Date(),
      };

      setMessages(prev => [...prev, newMsg]);

      try {
        updateProgress(80, 'মেসেজ সেন্ড হচ্ছে...');
        const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
        await setDoc(msgDoc, {
          ...newMsg,
          createdAt: serverTimestamp()
        }).catch(() => {});
        await syncConversationParent('📷 Photo');
      } catch (e) {}
      finishUpload('✓ ছবি সফলভাবে পাঠানো হয়েছে!');
    } catch (err: any) {
      setUploadError(`Could not process photo: ${err?.message || 'Please try another image'}`);
      setTimeout(() => setUploadError(null), 3500);
    } finally {
      setIsUploadingGallery(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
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

    const newMsg: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      conversationId: convKey,
      senderId: currentUser.uid,
      senderUsername: currentUser.username,
      audioUrl: recorded.dataUrl,
      audioDuration: duration,
      messageType: 'voice',
      status: isRecipientOnline ? 'delivered' : 'sent',
      deliveredTo: isRecipientOnline ? [targetUser.uid] : [],
      readBy: [currentUser.uid],
      createdAt: new Date(),
    };

    setMessages(prev => [...prev, newMsg]);
    setVoiceSeconds(0);

    try {
      const msgDoc = doc(db, 'conversations', convKey, 'messages', newMsg.id);
      await setDoc(msgDoc, {
        ...newMsg,
        createdAt: serverTimestamp()
      }).catch(() => {});
      await syncConversationParent('🎵 Voice note');
    } catch (e) {}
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
    setMessages(prev =>
      prev.map(m => (m.id === msgId ? { ...m, liked: !m.liked } : m))
    );
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-hidden relative">
      {/* Hidden File Input for Device Gallery / Camera Photo Upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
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
          {/* Audio Call */}
          <button
            onClick={() => startCall(targetUser, 'audio')}
            title="Start Real Audio Call"
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-neutral-700 dark:text-neutral-200"
          >
            <Phone size={18} className="stroke-[2]" />
          </button>

          {/* Video Call */}
          <button
            onClick={() => startCall(targetUser, 'video')}
            title="Start Real Video Call"
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-sky-500"
          >
            <Video size={19} className="stroke-[2]" />
          </button>

          {/* User Info / Profile */}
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
          <span className="text-xs text-neutral-500">@{targetUser.username} • Instagram Direct</span>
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
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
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
                    onClick={() => setLightboxImage(msg.imageUrl || null)}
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
                              ? `${Math.max(25, (h * (0.4 + 0.6 * Math.sin((i + Date.now()/200)))))}%` 
                              : `${h * 0.45}%`
                          }}
                          className={`w-1 rounded-full transition-all duration-150 ${
                            isPlaying
                              ? (isMe ? 'bg-white animate-pulse' : 'bg-sky-500 animate-pulse')
                              : (isMe ? 'bg-white/70' : 'bg-sky-500/70')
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
        <div className="px-4 py-2 bg-rose-500 text-white text-xs font-semibold text-center shrink-0 animate-in fade-in">
          {uploadError}
        </div>
      )}

      {/* 3. Bottom Chat Input Bar */}
      <div className="p-2 border-t border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md flex items-center space-x-1.5 shrink-0 z-10">
        {/* Gallery Pick / Camera Button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploadingGallery}
          title="Upload / Pick Photo from Gallery"
          className="p-1.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-sky-500 disabled:opacity-50"
        >
          <Camera size={19} className="stroke-[2]" />
        </button>

        {/* Photo Link & Preset Modal trigger */}
        <button
          onClick={() => setShowImageModal(true)}
          title="Send Photo via Link / Presets"
          className="p-1.5 rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform text-neutral-500 dark:text-neutral-400 hover:text-sky-500"
        >
          <LinkIcon size={18} className="stroke-[2]" />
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
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => {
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

      {/* 4. Photo Link & Presets Sender Modal */}
      {showImageModal && (
        <div className="fixed inset-0 bg-black/75 z-50 p-4 flex items-center justify-center backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-1.5">
                <LinkIcon size={16} className="text-sky-500" />
                <span className="text-xs font-bold">Share Photo Link (Google Photos / Web)</span>
              </div>
              <button
                onClick={() => setShowImageModal(false)}
                className="text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Custom URL Input with resolver */}
            <div className="space-y-2">
              <input
                type="url"
                value={imageUrlInput}
                onChange={e => {
                  const val = e.target.value;
                  const resolved = resolvePhotoLink(val);
                  setImageUrlInput(resolved);
                  setImagePreviewError(false);
                }}
                placeholder="Paste photo link (Google Photos, Imgur, Drive, etc.)..."
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden focus:border-sky-500"
              />

              <input
                type="text"
                value={imageCaption}
                onChange={e => setImageCaption(e.target.value)}
                placeholder="Add caption (optional)..."
                className="w-full px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden focus:border-sky-500"
              />
            </div>

            {/* Curated 1-Tap Presets Gallery */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                Or tap a photo preset to send instantly:
              </span>
              <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto no-scrollbar">
                {PRESET_PHOTO_LINKS.map(preset => (
                  <div
                    key={preset.title}
                    onClick={() => {
                      setImageUrlInput(preset.url);
                      setImageCaption(preset.title);
                      setImagePreviewError(false);
                    }}
                    className={`aspect-square rounded-xl overflow-hidden cursor-pointer border-2 transition-all relative group ${
                      imageUrlInput === preset.url
                        ? 'border-sky-500 scale-95'
                        : 'border-transparent hover:border-neutral-400'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <span className="absolute bottom-0 inset-x-0 bg-black/60 text-[8px] text-white p-0.5 text-center truncate">
                      {preset.title.split(' ')[0]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Preview */}
            <div className="h-28 w-full bg-neutral-100 dark:bg-neutral-950 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 flex items-center justify-center">
              {imageUrlInput && !imagePreviewError ? (
                <img
                  src={resolvePhotoLink(imageUrlInput)}
                  alt="Preview"
                  onError={() => setImagePreviewError(true)}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[11px] text-neutral-400">
                  {imagePreviewError ? 'Invalid image link' : 'Photo preview'}
                </span>
              )}
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <button
                onClick={() => setShowImageModal(false)}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSendImage()}
                disabled={!imageUrlInput.trim() || imagePreviewError}
                className="flex-1 py-2 rounded-xl bg-sky-500 text-xs font-bold text-white disabled:opacity-40"
              >
                Send Photo Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Fullscreen Photo Lightbox Modal */}
      {lightboxImage && (
        <div 
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 backdrop-blur-md select-none"
        >
          <button 
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-neutral-800/80 text-white hover:bg-neutral-700"
          >
            <X size={24} />
          </button>
          <img
            src={lightboxImage}
            alt="Full view"
            className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </div>
  );
};
