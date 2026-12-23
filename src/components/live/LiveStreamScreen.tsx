import React, { useState, useEffect, useRef } from 'react';
import { 
  Radio, 
  X, 
  Heart, 
  Send, 
  Users, 
  Sparkles, 
  Share2, 
  FlipHorizontal, 
  Mic, 
  MicOff, 
  Video, 
  VideoOff,
  Flame,
  Crown,
  Smile,
  Camera
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  limit, 
  serverTimestamp 
} from 'firebase/firestore';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import {
  requestCameraPreviewStream,
  attachAudioForVideoRecording,
  attachTrackEndedListener,
  primeCameraPreviewStream,
  discardPrimedCameraStream,
  queryMediaPermission,
  subscribeMediaPermissionChange,
  stopMediaStream,
  MediaAccessErrorKind,
} from '../../utils/mediaPermissions';
import { DEFAULT_AVATAR_URL } from '../../utils/defaultAvatars';

interface LiveComment {
  id: string;
  userId?: string;
  username: string;
  avatar: string;
  text: string;
  hasGoldCrown?: boolean;
  isVerified?: boolean;
  createdAt?: any;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  x: number;
}

interface LiveStreamScreenProps {
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
  streamRoomId?: string;
}

export const LiveStreamScreen: React.FC<LiveStreamScreenProps> = ({ 
  onClose, 
  onViewProfile,
  streamRoomId = 'main_creator_stream' 
}) => {
  const { currentUser } = useAuth();
  const [isBroadcaster, setIsBroadcaster] = useState<boolean>(false);
  const [activeViewers, setActiveViewers] = useState<number>(1);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [inputText, setInputText] = useState('');
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraErrorKind, setCameraErrorKind] = useState<MediaAccessErrorKind | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const extraAudioRef = useRef<MediaStream | null>(null);
  const commentsEndRef = useRef<HTMLDivElement>(null);
  const streamReqSeqRef = useRef<number>(0);
  const detachVideoEndedRef = useRef<(() => void) | null>(null);
  const isBroadcasterRef = useRef<boolean>(false);
  isBroadcasterRef.current = isBroadcaster;
  const micEnabledRef = useRef<boolean>(true);
  micEnabledRef.current = micEnabled;

  const stopAllLiveStreams = () => {
    streamReqSeqRef.current += 1;
    if (detachVideoEndedRef.current) {
      detachVideoEndedRef.current();
      detachVideoEndedRef.current = null;
    }
    if (extraAudioRef.current) {
      stopMediaStream(extraAudioRef.current);
      extraAudioRef.current = null;
    }
    if (localStreamRef.current) {
      stopMediaStream(localStreamRef.current);
      localStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const handleUnexpectedVideoEnd = async (endedStream: MediaStream, reqSeq: number) => {
    if (!isBroadcasterRef.current || reqSeq !== streamReqSeqRef.current || localStreamRef.current !== endedStream) {
      return;
    }
    stopAllLiveStreams();
    const state = await queryMediaPermission('camera');
    if (!isBroadcasterRef.current) return;
    if (state === 'denied') {
      setCameraErrorKind('denied');
      setCameraError('ক্যামেরার অনুমতি বাতিল করা হয়েছে। ব্রাউজার সেটিংস থেকে Allow করে আবার চেষ্টা করুন।');
    } else {
      setCameraErrorKind('revoked');
      setCameraError('ক্যামেরা সংযোগ বিচ্ছিন্ন হয়েছে। পুনরায় চেষ্টা করুন।');
    }
  };

  const startLiveBroadcasterCamera = async (
    targetFacing: 'user' | 'environment',
    forceRetry = false
  ) => {
    stopAllLiveStreams();
    const mySeq = ++streamReqSeqRef.current;
    setCameraError(null);
    setCameraErrorKind(null);
    try {
      const camRes = await requestCameraPreviewStream(targetFacing, { forceRetry });
      if (!isBroadcasterRef.current || mySeq !== streamReqSeqRef.current) {
        stopMediaStream(camRes.stream);
        return;
      }
      if (!camRes.stream) {
        setCameraErrorKind(camRes.errorKind || 'error');
        setCameraError(camRes.error || 'ক্যামেরা চালু করা যায়নি। অনুমতি প্রদান করে আবার চেষ্টা করুন।');
        return;
      }
      let finalStream = camRes.stream;
      if (micEnabledRef.current) {
        const audioRes = await attachAudioForVideoRecording(camRes.stream);
        if (!isBroadcasterRef.current || mySeq !== streamReqSeqRef.current) {
          stopMediaStream(audioRes.audioStream);
          stopMediaStream(camRes.stream);
          return;
        }
        finalStream = audioRes.combinedStream;
        extraAudioRef.current = audioRes.audioStream;
        if (audioRes.micDenied) {
          setMicEnabled(false);
          showLiveNotice('মাইক্রোফোন অনুমতি না থাকায় শুধু ভিডিও লাইভ চালু হয়েছে।');
        }
      }
      localStreamRef.current = finalStream;
      detachVideoEndedRef.current = attachTrackEndedListener(finalStream, 'video', () => {
        void handleUnexpectedVideoEnd(finalStream, mySeq);
      });
      if (videoRef.current) {
        videoRef.current.srcObject = finalStream;
        void videoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      if (mySeq !== streamReqSeqRef.current) return;
      setCameraErrorKind('error');
      setCameraError(err?.message || 'ক্যামেরা ও মাইক্রোফোন সংযোগ ব্যর্থ হয়েছে।');
    }
  };

  // Re-attach live stream if <video> ref mounts/updates after clearing cameraError
  useEffect(() => {
    if (!isBroadcaster || cameraError || !localStreamRef.current || !videoRef.current) return;
    if (videoRef.current.srcObject !== localStreamRef.current) {
      videoRef.current.srcObject = localStreamRef.current;
    }
    void videoRef.current.play().catch(() => {});
  }, [isBroadcaster, cameraError]);

  // Cleanup on broadcaster exit or facing change (single authoritative stream owner)
  useEffect(() => {
    if (!isBroadcaster) {
      discardPrimedCameraStream();
      setCameraError(null);
      setCameraErrorKind(null);
      stopAllLiveStreams();
      return;
    }

    void startLiveBroadcasterCamera(facingMode, false);

    return () => {
      stopAllLiveStreams();
    };
  }, [isBroadcaster, facingMode]);

  // Auto-recover Live camera immediately if user grants permission in browser settings
  useEffect(() => {
    if (!isBroadcaster || !cameraError || (cameraErrorKind !== 'denied' && cameraErrorKind !== 'iframe-blocked' && cameraErrorKind !== 'revoked')) return;
    return subscribeMediaPermissionChange('camera', () => {
      void startLiveBroadcasterCamera(facingMode, true);
    });
  }, [isBroadcaster, cameraError, cameraErrorKind, facingMode]);

  // Real-time Firestore viewer registration & presence count
  useEffect(() => {
    if (!currentUser?.uid) return;

    const viewerDocRef = doc(db, 'live_streams', streamRoomId, 'viewers', currentUser.uid);
    setDoc(viewerDocRef, sanitizeFirestoreData({
      uid: currentUser.uid,
      username: currentUser.username,
      displayName: currentUser.displayName,
      photoURL: currentUser.photoURL || '',
      joinedAt: serverTimestamp(),
    })).catch(() => {});

    // Listen to all active viewers in this room
    const viewersCol = collection(db, 'live_streams', streamRoomId, 'viewers');
    const unsubViewers = onSnapshot(viewersCol, (snap) => {
      setActiveViewers(Math.max(1, snap.size));
    }, (err) => {
      console.warn('Live viewers sync note:', err);
    });

    const removeViewer = () => {
      deleteDoc(viewerDocRef).catch(() => {});
    };
    window.addEventListener('beforeunload', removeViewer);
    window.addEventListener('pagehide', removeViewer);

    return () => {
      window.removeEventListener('beforeunload', removeViewer);
      window.removeEventListener('pagehide', removeViewer);
      unsubViewers();
      removeViewer();
    };
  }, [currentUser?.uid, streamRoomId]);

  // Real-time Firestore Comments listener
  useEffect(() => {
    try {
      const commentsCol = collection(db, 'live_streams', streamRoomId, 'comments');
      const q = query(commentsCol, orderBy('createdAt', 'asc'), limit(50));
      const unsubComments = onSnapshot(q, (snap) => {
        const liveItems: LiveComment[] = [];
        snap.forEach(d => {
          liveItems.push({ ...d.data(), id: d.id } as LiveComment);
        });
        setComments(liveItems);
        setTimeout(() => {
          commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }, (err) => {
        console.warn('Live comments sync note:', err);
      });

      return () => unsubComments();
    } catch (e) {
      console.warn(e);
    }
  }, [streamRoomId]);

  // Real-time Firestore Reactions listener
  useEffect(() => {
    try {
      const reactionsCol = collection(db, 'live_streams', streamRoomId, 'reactions');
      const q = query(reactionsCol, orderBy('createdAt', 'desc'), limit(15));
      const unsubReactions = onSnapshot(q, (snap) => {
        snap.docChanges().forEach(change => {
          if (change.type === 'added') {
            const data = change.doc.data();
            const newR: FloatingReaction = {
              id: change.doc.id,
              emoji: data.emoji || '❤️',
              x: data.x || (Math.random() * 80 + 10),
            };
            setReactions(prev => prev.some(r => r.id === newR.id) ? prev : [...prev.slice(-12), newR]);
            setTimeout(() => {
              setReactions(prev => prev.filter(r => r.id !== newR.id));
            }, 2200);
          }
        });
      }, (err) => {
        console.warn('Live reactions sync note:', err);
      });

      return () => unsubReactions();
    } catch (e) {
      console.warn(e);
    }
  }, [streamRoomId]);

  const showLiveNotice = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => {
      setActionNotice((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const triggerReaction = async (emoji: string) => {
    if (!currentUser?.uid) {
      showLiveNotice('রিঅ্যাকশন দিতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    const xPos = Math.random() * 80 + 10;
    const reactId = `react_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    
    setReactions(prev => prev.some(r => r.id === reactId) ? prev : [...prev, { id: reactId, emoji, x: xPos }]);
    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== reactId));
    }, 2200);

    try {
      await setDoc(doc(db, 'live_streams', streamRoomId, 'reactions', reactId), {
        id: reactId,
        userId: currentUser.uid,
        emoji,
        x: xPos,
        createdAt: serverTimestamp(),
      });
    } catch {
      setReactions(prev => prev.filter(r => r.id !== reactId));
      showLiveNotice('রিঅ্যাকশন পাঠানো যায়নি।');
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    if (!currentUser?.uid) {
      showLiveNotice('লাইভ কমেন্ট করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }

    const commentText = inputText.trim();
    const commentId = `live_c_${Date.now()}_${currentUser.uid}`;

    const newC: LiveComment = {
      id: commentId,
      userId: currentUser.uid,
      username: currentUser.username,
      avatar: currentUser.photoURL || '',
      text: commentText,
      hasGoldCrown: currentUser.hasGoldCrown,
      isVerified: currentUser.isVerified,
      createdAt: new Date(),
    };

    setComments(prev => prev.some(c => c.id === commentId) ? prev : [...prev, newC]);
    setInputText('');

    try {
      await setDoc(doc(db, 'live_streams', streamRoomId, 'comments', commentId), sanitizeFirestoreData({
        ...newC,
        createdAt: serverTimestamp(),
      }));
      void triggerReaction('❤️');
    } catch {
      setComments(prev => prev.filter(c => c.id !== commentId));
      setInputText(commentText);
      showLiveNotice('কমেন্ট পাঠানো যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const toggleMic = async () => {
    const nextEnabled = !micEnabled;
    const stream = localStreamRef.current;
    if (nextEnabled && stream && stream.getAudioTracks().filter(t => t.readyState === 'live').length === 0) {
      const reqSeq = streamReqSeqRef.current;
      const audioRes = await attachAudioForVideoRecording(stream);
      if (!isBroadcasterRef.current || reqSeq !== streamReqSeqRef.current || localStreamRef.current !== stream) {
        stopMediaStream(audioRes.audioStream);
        return;
      }
      if (!audioRes.hasAudio || !audioRes.audioStream) {
        showLiveNotice(audioRes.error || 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি।');
        return;
      }
      if (detachVideoEndedRef.current) {
        detachVideoEndedRef.current();
      }
      extraAudioRef.current = audioRes.audioStream;
      localStreamRef.current = audioRes.combinedStream;
      detachVideoEndedRef.current = attachTrackEndedListener(audioRes.combinedStream, 'video', () => {
        void handleUnexpectedVideoEnd(audioRes.combinedStream, reqSeq);
      });
      if (videoRef.current) {
        videoRef.current.srcObject = audioRes.combinedStream;
      }
      setMicEnabled(true);
      return;
    }
    if (stream) {
      stream.getAudioTracks().forEach(track => {
        track.enabled = nextEnabled;
      });
    }
    setMicEnabled(nextEnabled);
  };

  const toggleCamera = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(track => {
        track.enabled = !cameraEnabled;
      });
    }
    setCameraEnabled(!cameraEnabled);
  };

  const switchCameraFacing = () => {
    setFacingMode(prev => prev === 'user' ? 'environment' : 'user');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 md:p-4 select-none font-sans overflow-hidden">
      <div className="w-full md:max-w-[480px] h-[100dvh] md:h-[92dvh] md:rounded-3xl bg-black text-white flex flex-col relative overflow-hidden shadow-2xl border border-neutral-800">
        
        {/* Main Live Stream Media */}
        <div className="absolute inset-0 bg-black flex items-center justify-center overflow-hidden">
          {isBroadcaster ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-contain bg-black ${facingMode === 'user' ? 'scale-x-[-1]' : ''} ${
                  cameraError ? 'hidden' : ''
                }`}
              />
              {cameraError && (
                <div className="w-full h-full flex flex-col items-center justify-center bg-neutral-950 p-6 text-center space-y-3 z-20">
                  <div className="w-14 h-14 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white">
                    <Camera size={24} />
                  </div>
                  <h3 className="text-sm font-extrabold text-white">
                    {cameraErrorKind === 'unavailable'
                      ? 'ক্যামেরা পাওয়া যায়নি'
                      : cameraErrorKind === 'busy'
                      ? 'ক্যামেরা ব্যস্ত আছে'
                      : cameraErrorKind === 'unsupported' || cameraErrorKind === 'insecure-context'
                      ? 'ক্যামেরা সমর্থিত নয়'
                      : 'ক্যামেরার অনুমতি প্রয়োজন'}
                  </h3>
                  <p className="text-xs text-rose-300 font-semibold max-w-xs leading-relaxed">
                    {cameraError}
                  </p>
                  <div className="flex items-center space-x-2">
                    {cameraErrorKind !== 'unavailable' &&
                      cameraErrorKind !== 'unsupported' &&
                      cameraErrorKind !== 'insecure-context' && (
                        <button
                          type="button"
                          onClick={() => void startLiveBroadcasterCamera(facingMode, true)}
                          className="px-4 py-2 rounded-full bg-white text-black text-xs font-extrabold active:scale-95 transition-transform cursor-pointer"
                        >
                          পুনরায় চেষ্টা
                        </button>
                      )}
                    <button
                      type="button"
                      onClick={() => {
                        discardPrimedCameraStream();
                        setIsBroadcaster(false);
                      }}
                      className="px-4 py-2 rounded-full bg-neutral-800 text-neutral-200 text-xs font-bold active:scale-95 transition-transform cursor-pointer"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-neutral-900 via-black to-neutral-950 p-6 text-center space-y-4 z-10">
              <Avatar
                src={currentUser?.photoURL || DEFAULT_AVATAR_URL}
                size="2xl"
                alt={currentUser?.username || 'Live Host'}
                hasGoldCrown={currentUser?.hasGoldCrown}
              />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-white">
                  {currentUser?.displayName || currentUser?.username || 'Social City Live'}
                </p>
                <p className="text-xs text-neutral-400">
                  লাইভ সম্প্রচার শুরু করতে নিচের বাটনে ট্যাপ করুন
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  primeCameraPreviewStream(facingMode);
                  setIsBroadcaster(true);
                }}
                className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white text-xs font-extrabold flex items-center space-x-2 shadow-lg transition-all cursor-pointer"
              >
                <Camera size={15} />
                <span>ক্যামেরা চালু করে Live শুরু করুন</span>
              </button>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/90 pointer-events-none" />
        </div>

        {/* Top Header Controls */}
        <div className="relative z-20 px-3.5 pt-3 pb-2 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {/* Host Avatar & Info */}
            <div 
              onClick={() => onViewProfile && onViewProfile(currentUser?.uid || 'admin')}
              className="flex items-center space-x-2 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 cursor-pointer"
            >
              <Avatar 
                src={currentUser?.photoURL || DEFAULT_AVATAR_URL} 
                size="xs" 
                alt="host" 
                hasGoldCrown={currentUser?.hasGoldCrown}
              />
              <div className="flex flex-col">
                <div className="flex items-center space-x-1">
                  <span className="text-xs font-black text-white">{currentUser?.username || 'live_creator'}</span>
                </div>
                <span className="text-[9px] text-neutral-300">Live Stream Room</span>
              </div>
            </div>

            {/* LIVE Badge */}
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white shadow-md animate-pulse">
              <Radio size={12} className="animate-spin" />
              <span className="text-[10px] font-black tracking-wider uppercase">LIVE</span>
            </div>

            {/* Viewers Count */}
            <div className="flex items-center space-x-1 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/10 text-[10px] font-bold">
              <Users size={12} className="text-neutral-300" />
              <span>{activeViewers.toLocaleString()}</span>
            </div>
          </div>

          {/* Top Right Actions */}
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => {
                if (!isBroadcaster) {
                  primeCameraPreviewStream(facingMode);
                } else {
                  discardPrimedCameraStream();
                }
                setIsBroadcaster(!isBroadcaster);
              }}
              className={`p-2 rounded-full backdrop-blur-md border text-xs font-bold transition-all ${
                isBroadcaster 
                  ? 'bg-rose-600 text-white border-rose-500 shadow-md' 
                  : 'bg-black/50 text-neutral-300 hover:text-white border-white/10'
              }`}
              title={isBroadcaster ? 'Switch to Viewer Mode' : 'Go Live / Broadcast Camera'}
            >
              <Camera size={16} />
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-full bg-black/60 hover:bg-black/90 text-white backdrop-blur-md border border-white/10 active:scale-90 transition-all"
              title="Leave Live Stream"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Broadcaster Quick Controls */}
        {isBroadcaster && (
          <div className="relative z-20 px-3.5 flex items-center space-x-2">
            <button
              onClick={toggleMic}
              className={`p-2 rounded-full backdrop-blur-md border text-xs ${
                micEnabled ? 'bg-black/60 text-white border-white/20' : 'bg-rose-600/80 text-white border-rose-500'
              }`}
            >
              {micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
            </button>
            <button
              onClick={toggleCamera}
              className={`p-2 rounded-full backdrop-blur-md border text-xs ${
                cameraEnabled ? 'bg-black/60 text-white border-white/20' : 'bg-rose-600/80 text-white border-rose-500'
              }`}
            >
              {cameraEnabled ? <Video size={14} /> : <VideoOff size={14} />}
            </button>
            <button
              onClick={switchCameraFacing}
              className="p-2 rounded-full bg-black/60 text-white border border-white/20 backdrop-blur-md"
            >
              <FlipHorizontal size={14} />
            </button>
          </div>
        )}

        {/* Floating Heart Reactions Rising */}
        <div className="absolute right-4 bottom-28 top-20 w-24 pointer-events-none z-30 overflow-hidden">
          <AnimatePresence>
            {reactions.map(r => (
              <motion.div
                key={r.id}
                initial={{ y: 220, opacity: 1, scale: 0.6, x: r.x }}
                animate={{ y: -80, opacity: 0, scale: 1.4, x: r.x + (Math.random() * 20 - 10) }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.0, ease: 'easeOut' }}
                className="absolute bottom-0 text-3xl drop-shadow-lg"
              >
                {r.emoji}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Bottom Live Comments & Actions Area */}
        <div className="relative z-20 px-3 pb-3 space-y-2">
          {/* Real-time Rising Comment Stream */}
          <div className="h-44 overflow-y-auto no-scrollbar flex flex-col justify-end space-y-2 pb-1">
            {comments.slice(-8).map((c) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-start space-x-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-2xl w-fit max-w-[85%] border border-white/10"
              >
                <div className="shrink-0 mt-0.5">
                  <Avatar src={c.avatar} size="xs" alt={c.username} hasGoldCrown={c.hasGoldCrown} />
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center space-x-1">
                    <span className="text-[11px] font-extrabold text-neutral-300">
                      {c.username}
                    </span>
                    {c.isVerified && <span className="text-sky-400 text-[10px]">✓</span>}
                  </div>
                  <span className="text-xs text-white font-medium leading-tight">
                    {c.text}
                  </span>
                </div>
              </motion.div>
            ))}
            <div ref={commentsEndRef} />
          </div>

          {actionNotice && (
            <div className="px-3 py-1.5 rounded-xl bg-rose-500/85 text-white text-[11px] font-bold shadow-md w-fit">
              {actionNotice}
            </div>
          )}

          {/* Quick Reaction Emoji Bar */}
          <div className="flex items-center space-x-2 pt-1">
            {['❤️', '🔥', '👑', '👏', '😍', '✨'].map(emoji => (
              <button
                key={emoji}
                onClick={() => triggerReaction(emoji)}
                className="p-1.5 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md text-base active:scale-125 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Input Form & Action Bar */}
          <form onSubmit={handleSendComment} className="flex items-center space-x-2 pt-1">
            <div className="flex-1 flex items-center bg-black/60 backdrop-blur-lg border border-white/20 rounded-full px-3 py-1.5">
              <input
                type="text"
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                placeholder="Comment on live..."
                className="flex-1 bg-transparent text-xs text-white placeholder-neutral-400 focus:outline-none"
              />
              <button 
                type="button" 
                onClick={() => triggerReaction('❤️')}
                className="text-rose-500 hover:scale-110 active:scale-95 transition-all ml-1"
              >
                <Heart size={18} className="fill-rose-500" />
              </button>
            </div>

            {inputText.trim() ? (
              <button
                type="submit"
                className="p-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white active:scale-95 transition-all shrink-0 shadow-lg"
              >
                <Send size={16} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => triggerReaction('🔥')}
                className="p-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-black active:scale-95 transition-all shrink-0 shadow-lg"
                title="Send Fire"
              >
                <Flame size={16} />
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
