import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Send, Check, X, Copy, Users } from 'lucide-react';
import { Post, UserProfile } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';

interface ShareModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({ post, isOpen, onClose }) => {
  const { currentUser, allAccounts } = useAuth();
  const [search, setSearch] = useState('');
  const [sentUids, setSentUids] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !post) return null;

  const users = allAccounts.filter(
    u =>
      u.uid !== currentUser?.uid &&
      ((u.username || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.displayName || '').toLowerCase().includes(search.toLowerCase()))
  );

  const handleSend = async (uid: string) => {
    if (!currentUser?.uid || !post?.id) return;
    setSentUids(prev => [...prev, uid]);
    try {
      const convKey = [currentUser.uid, uid].sort().join('_');
      const msgId = `msg_share_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const msgRef = doc(db, 'conversations', convKey, 'messages', msgId);
      await setDoc(msgRef, {
        id: msgId,
        conversationId: convKey,
        senderId: currentUser.uid,
        senderUsername: currentUser.username,
        text: `Shared post by @${post.authorUsername}: ${post.caption || 'Photo'}`,
        imageUrl: post.imageUrl,
        messageType: 'image',
        createdAt: serverTimestamp(),
      });

      const convRef = doc(db, 'conversations', convKey);
      await setDoc(convRef, {
        id: convKey,
        participants: [currentUser.uid, uid],
        lastMessage: `Shared a photo by @${post.authorUsername}`,
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        unreadBy: [uid],
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('Share message note:', e);
    }
  };

  const handleCopy = async () => {
    const urlToCopy = post.imageUrl || window.location.href;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlToCopy);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = urlToCopy;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Post by @${post.authorUsername}`,
          text: post.caption || `Shared photo on Social City`,
          url: window.location.href,
        });
      } catch (err) {
        // User cancelled or unsupported
      }
    } else {
      handleCopy();
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className="w-full max-w-[430px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 p-4 pb-8 z-10 flex flex-col max-h-[80vh] shadow-2xl"
        >
          {/* Drag Handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-2.5 shrink-0" />

          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
            <span className="font-extrabold text-sm text-neutral-900 dark:text-white">Share Post</span>
            <button 
              onClick={onClose} 
              className="p-1 rounded-full text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-90 transition-all"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          {/* Search input */}
          <div className="my-2.5 px-3 py-2 bg-neutral-100 dark:bg-neutral-800/80 rounded-xl flex items-center space-x-2 border border-neutral-200/50 dark:border-neutral-700/50 shrink-0">
            <Search size={15} className="text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search people to share with..."
              className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden"
            />
            {search && (
              <button onClick={() => setSearch('')} className="text-neutral-400 text-xs px-1">
                ✕
              </button>
            )}
          </div>

          {/* Users List */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-1.5 py-1 min-h-[140px]">
            {users.length > 0 ? (
              users.map(user => {
                const isSent = sentUids.includes(user.uid);
                return (
                  <div
                    key={user.uid}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/60 transition-colors"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <Avatar
                        src={user.photoURL}
                        size="md"
                        alt={user.username}
                        hasGoldCrown={user.hasGoldCrown}
                      />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center space-x-1">
                          <span className="text-xs font-bold truncate max-w-[170px] text-neutral-900 dark:text-white">
                            {user.username}
                          </span>
                          {user.isVerified && <VerifiedBadge size={12} />}
                          {user.hasGoldCrown && <GoldCrownBadge size={12} />}
                        </div>
                        <span className="text-[10px] text-neutral-400 truncate max-w-[170px]">
                          {user.displayName || `@${user.username}`}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleSend(user.uid)}
                      disabled={isSent}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 shrink-0 ${
                        isSent
                          ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500'
                          : 'bg-sky-500 hover:bg-sky-600 active:bg-sky-700 text-white shadow-2xs shadow-sky-500/20'
                      }`}
                    >
                      {isSent ? (
                        <span className="flex items-center space-x-1">
                          <Check size={12} className="stroke-[2.5]" />
                          <span>Sent</span>
                        </span>
                      ) : (
                        'Send'
                      )}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 text-neutral-400 text-xs">
                No matching contacts found
              </div>
            )}
          </div>

          {/* Quick Share Actions */}
          <div className="pt-3 mt-1.5 border-t border-neutral-100 dark:border-neutral-800 grid grid-cols-2 gap-2 shrink-0">
            <button
              onClick={handleCopy}
              className="py-2.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/70 dark:hover:bg-neutral-750 flex items-center justify-center space-x-2 text-neutral-800 dark:text-neutral-200 active:scale-98 transition-all"
            >
              {copied ? <Check size={16} className="text-emerald-500 stroke-[2.5]" /> : <Copy size={16} />}
              <span className="text-xs font-bold">{copied ? 'Link Copied!' : 'Copy Link'}</span>
            </button>

            <button
              onClick={handleNativeShare}
              className="py-2.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200/70 dark:hover:bg-neutral-750 flex items-center justify-center space-x-2 text-neutral-800 dark:text-neutral-200 active:scale-98 transition-all"
            >
              <Send size={15} className="-rotate-12" />
              <span className="text-xs font-bold">Share via...</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
