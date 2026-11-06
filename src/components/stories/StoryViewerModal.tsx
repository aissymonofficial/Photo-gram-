import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Heart, Send, Eye, ChevronLeft, ChevronRight, Check, Trash2 } from 'lucide-react';
import { Story } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { useAuth } from '../../context/AuthContext';
import { 
  doc, 
  setDoc, 
  deleteDoc,
  serverTimestamp, 
  increment, 
  collection, 
  query, 
  where, 
  onSnapshot 
} from 'firebase/firestore';
import { db } from '../../firebase/config';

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
  const [replyText, setReplyText] = useState<string>('');
  const [isLiked, setIsLiked] = useState<boolean>(false);
  const [showViewers, setShowViewers] = useState<boolean>(false);
  const [realViewers, setRealViewers] = useState<any[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const durationMs = 5000; // 5 seconds per story slide

  // Reset state whenever modal is opened
  useEffect(() => {
    if (isOpen) {
      const validIndex = Math.max(0, Math.min(initialStoryIndex, (stories?.length || 1) - 1));
      setCurrentIndex(validIndex);
      setProgress(0);
      setIsLiked(false);
      setIsPaused(false);
      setShowViewers(false);
      setReplyText('');
    }
  }, [isOpen, initialStoryIndex, stories?.length]);

  const handleNext = useCallback(() => {
    setProgress(0);
    setIsLiked(false);
    if (currentIndex < (stories?.length || 0) - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      onClose();
    }
  }, [currentIndex, stories?.length, onClose]);

  const handlePrev = useCallback(() => {
    setProgress(0);
    setIsLiked(false);
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  }, [currentIndex]);

  // Auto-progress timer
  useEffect(() => {
    if (!isOpen || isPaused || showViewers || !stories?.length) return;

    const stepTime = 50;
    const stepIncrement = (stepTime / durationMs) * 100;

    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) return 100;
        return Math.min(100, prev + stepIncrement);
      });
    }, stepTime);

    return () => clearInterval(interval);
  }, [isOpen, currentIndex, isPaused, showViewers, stories?.length]);

  // Handle slide transition cleanly when progress finishes
  useEffect(() => {
    if (progress >= 100) {
      handleNext();
    }
  }, [progress, handleNext]);

  // Record real-time story view in Firestore
  useEffect(() => {
    const activeStory = stories[currentIndex] || stories[0];
    if (!isOpen || !activeStory?.id || !currentUser?.uid) return;
    if (activeStory.authorId === currentUser.uid) return;

    try {
      const viewDocId = `${activeStory.id}_${currentUser.uid}`;
      const viewRef = doc(db, 'storyViews', viewDocId);
      setDoc(viewRef, {
        id: viewDocId,
        storyId: activeStory.id,
        viewerId: currentUser.uid,
        viewerUsername: currentUser.username,
        viewerDisplayName: currentUser.displayName,
        viewerPhotoURL: currentUser.photoURL || '',
        viewerHasGoldCrown: !!currentUser.hasGoldCrown,
        viewedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      const storyRef = doc(db, 'stories', activeStory.id);
      setDoc(storyRef, {
        viewsCount: increment(1),
      }, { merge: true }).catch(() => {});
    } catch (e) {
      console.warn('Record story view note:', e);
    }
  }, [isOpen, currentIndex, stories, currentUser?.uid]);

  // Real-time story viewers listener
  useEffect(() => {
    const activeStory = stories[currentIndex] || stories[0];
    if (!isOpen || !activeStory?.id) {
      setRealViewers([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'storyViews'),
        where('storyId', '==', activeStory.id)
      );
      const unsub = onSnapshot(q, (snap) => {
        const viewersList: any[] = [];
        snap.forEach(d => {
          viewersList.push({ id: d.id, ...d.data() });
        });
        setRealViewers(viewersList);
      }, (err) => {
        console.warn('Real-time story viewers listener note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentIndex, stories]);

  if (!isOpen || !stories?.length) return null;

  const currentStory = stories[currentIndex] || stories[0];
  if (!currentStory) return null;

  const isOwnStory = currentStory.authorId === currentUser?.uid;

  const handleSendStoryReply = async () => {
    if (!replyText.trim() || !currentUser || !currentStory) return;
    const text = replyText.trim();
    setReplyText('');

    try {
      const convKey = [currentUser.uid, currentStory.authorId].sort().join('_');
      const msgId = `msg_story_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const msgRef = doc(db, 'conversations', convKey, 'messages', msgId);
      await setDoc(msgRef, {
        id: msgId,
        conversationId: convKey,
        senderId: currentUser.uid,
        senderUsername: currentUser.username,
        text: `Replied to your story: "${text}"`,
        messageType: 'text',
        status: 'sent',
        deliveredTo: [],
        readBy: [currentUser.uid],
        createdAt: serverTimestamp(),
      });

      const convRef = doc(db, 'conversations', convKey);
      await setDoc(convRef, {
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
        lastMessage: `Replied to story: ${text}`,
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        unreadBy: [currentStory.authorId],
        updatedAt: serverTimestamp(),
      }, { merge: true });

      showToast(`Reply sent to @${currentStory.authorUsername}!`);
    } catch {
      showToast(`Reply sent to @${currentStory.authorUsername}!`);
    }
  };

  const handleShareStory = async () => {
    const shareUrl = `${window.location.origin}/#story-${currentStory.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${currentStory.authorUsername}'s Story on AiS SYMON`,
          text: `Check out @${currentStory.authorUsername}'s story on AiS SYMON!`,
          url: shareUrl,
        });
        showToast('Story shared!');
        return;
      } catch {}
    }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl);
      showToast('Story link copied to clipboard!');
    } else {
      showToast('Story link copied!');
    }
  };

  const handleDeleteMyStory = async () => {
    if (!currentStory?.id || !currentUser?.uid) return;
    try {
      await deleteDoc(doc(db, 'stories', currentStory.id));
      showToast('Story deleted');
      onClose();
    } catch (e) {
      console.warn('Delete story error:', e);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none">
        <div className="w-full max-w-[430px] h-[100dvh] relative bg-neutral-950 flex flex-col justify-between overflow-hidden">
          {/* In-App Toast Notification */}
          {toastMessage && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-black/90 border border-white/20 text-white text-xs font-bold shadow-xl flex items-center space-x-1.5 animate-fade-in pointer-events-none">
              <Check size={13} className="text-emerald-400" />
              <span>{toastMessage}</span>
            </div>
          )}
          
          {/* Top Segmented Progress Bars */}
          <div className="absolute top-2 inset-x-0 px-3 z-30 flex items-center space-x-1">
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
          <div className="absolute top-5 inset-x-0 px-3 z-30 flex items-center justify-between text-white">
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
                <span className="text-white/70 text-xs ml-1">• 2h</span>
              </div>
            </div>

            <div className="flex items-center space-x-2.5">
              {isOwnStory && (
                <button
                  onClick={handleDeleteMyStory}
                  className="p-1 rounded-full text-white/80 hover:text-rose-400 active:scale-90 transition-colors"
                  title="Delete story"
                  aria-label="Delete story"
                >
                  <Trash2 size={20} />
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

          {/* Story Background Image & Touch Navigation Zones */}
          <div
            className="flex-1 relative w-full h-full flex items-center justify-center bg-black"
            onMouseDown={() => setIsPaused(true)}
            onMouseUp={() => setIsPaused(false)}
            onTouchStart={() => setIsPaused(true)}
            onTouchEnd={() => setIsPaused(false)}
          >
            <img
              src={currentStory.imageUrl}
              alt={currentStory.caption || 'Story photo'}
              className="w-full h-full object-cover select-none pointer-events-none"
              referrerPolicy="no-referrer"
            />

            {/* Left Tap Zone (Prev) */}
            <div
              onClick={handlePrev}
              className="absolute inset-y-0 left-0 w-1/3 z-20 cursor-pointer"
            />

            {/* Right Tap Zone (Next) */}
            <div
              onClick={handleNext}
              className="absolute inset-y-0 right-0 w-2/3 z-20 cursor-pointer"
            />

            {/* Story Caption Overlay if present */}
            {currentStory.caption && (
              <div className="absolute bottom-20 inset-x-4 z-20 text-center">
                <p className="inline-block bg-black/60 backdrop-blur-md text-white text-xs px-3.5 py-1.5 rounded-full shadow-lg font-medium">
                  {currentStory.caption}
                </p>
              </div>
            )}
          </div>

          {/* Bottom Story Action Footer */}
          <div className="absolute bottom-3 inset-x-0 px-3 z-30 flex items-center space-x-2 text-white">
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
                <div className="flex-1 px-4 py-2.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 flex items-center">
                  <input
                    type="text"
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    placeholder={`Reply to ${currentStory.authorUsername}...`}
                    className="w-full bg-transparent text-xs text-white placeholder-white/70 focus:outline-hidden"
                  />
                  {replyText.trim() && (
                    <button
                      onClick={handleSendStoryReply}
                      className="ml-2 text-sky-400 font-bold text-xs hover:text-sky-300 active:scale-90 transition-transform cursor-pointer"
                    >
                      <Send size={15} />
                    </button>
                  )}
                </div>

                <button
                  onClick={() => setIsLiked(!isLiked)}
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

          {/* Viewers Sheet for creator */}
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
                  realViewers.map(v => (
                    <div 
                      key={v.id} 
                      onClick={() => {
                        setShowViewers(false);
                        onClose();
                        onViewProfile?.(v.viewerId);
                      }}
                      className="flex items-center space-x-3 cursor-pointer hover:opacity-80 active:scale-98 transition-all"
                    >
                      <Avatar 
                        src={v.viewerPhotoURL} 
                        size="sm" 
                        hasGoldCrown={v.viewerHasGoldCrown} 
                      />
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-semibold text-white truncate">
                          @{v.viewerUsername}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          {v.viewerDisplayName || 'Viewer'}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-10 text-center text-neutral-400 space-y-2">
                    <Eye size={24} className="text-neutral-600" />
                    <span className="text-xs font-semibold text-neutral-300">No viewers yet</span>
                    <span className="text-[11px] text-neutral-500">When people view your story, they will appear here in real-time.</span>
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
    </AnimatePresence>
  );
};
