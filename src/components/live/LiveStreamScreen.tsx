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
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const commentsEndRef = useRef<HTMLDivElement>(null);

  // Initialize broadcaster camera if user chooses broadcast mode
  useEffect(() => {
    if (!isBroadcaster) {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
        localStreamRef.current = null;
      }
      return;
    }

    let isMounted = true;
    async function startCamera() {
      try {
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach(t => t.stop());
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: micEnabled,
        });
        if (isMounted) {
          localStreamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        }
      } catch (err) {
        console.warn('Camera access note:', err);
      }
    }

    startCamera();

    return () => {
      isMounted = false;
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, [isBroadcaster, facingMode, micEnabled]);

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

    return () => {
      unsubViewers();
      deleteDoc(viewerDocRef).catch(() => {});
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

  const triggerReaction = async (emoji: string) => {
    if (!currentUser) return;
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
    } catch (e) {}
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || !currentUser) return;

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
      triggerReaction('❤️');
    } catch (err) {
      console.warn('Live comment write note:', err);
    }
  };

  const toggleMic = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !micEnabled;
      });
    }
    setMicEnabled(!micEnabled);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none font-sans overflow-hidden">
      {/* Strict Android Container */}
      <div className="w-full max-w-[430px] h-full bg-black text-white flex flex-col relative overflow-hidden shadow-2xl border-x border-neutral-800">
        
        {/* Main Live Stream Media */}
        <div className="absolute inset-0 bg-neutral-950 flex items-center justify-center overflow-hidden">
          {isBroadcaster ? (
            <video 
              ref={videoRef} 
              autoPlay 
              playsInline 
              muted 
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`} 
            />
          ) : (
            <img 
              src="https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1080&q=85" 
              alt="Live Stream"
              className="w-full h-full object-cover"
            />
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
                src={currentUser?.photoURL || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80'} 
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
              onClick={() => setIsBroadcaster(!isBroadcaster)}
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
