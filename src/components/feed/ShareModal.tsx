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
      (u.username.toLowerCase().includes(search.toLowerCase()) ||
        u.displayName.toLowerCase().includes(search.toLowerCase()))
  );

  const handleSend = async (uid: string) => {
    setSentUids(prev => [...prev, uid]);
    if (!currentUser?.uid || !post?.id) return;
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

  const handleCopy = () => {
    navigator.clipboard?.writeText(post.imageUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
          className="w-full max-w-[430px] bg-neutral-900 text-neutral-100 rounded-t-3xl border-t border-neutral-800 p-4 pb-8 z-10 flex flex-col max-h-[80vh] shadow-2xl"
        >
          <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto mb-3 shrink-0" />

          {/* Header */}
          <div className="flex items-center justify-between pb-3 border-b border-neutral-800 shrink-0">
            <span className="font-bold text-sm">Share</span>
            <button onClick={onClose} className="p-1 text-neutral-400 hover:text-white">
              <X size={18} />
            </button>
          </div>

          {/* Search input */}
          <div className="my-3 px-3 py-2 bg-neutral-800 rounded-xl flex items-center space-x-2 shrink-0">
            <Search size={16} className="text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search people..."
              className="w-full bg-transparent text-xs text-white placeholder-neutral-500 focus:outline-hidden"
            />
          </div>

          {/* Users List */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 py-1">
            {users.length > 0 ? (
              users.map(user => {
                const isSent = sentUids.includes(user.uid);
                return (
                  <div
                    key={user.uid}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-800/50"
                  >
                    <div className="flex items-center space-x-3">
                      <Avatar
                        src={user.photoURL}
                        size="md"
                        alt={user.username}
                        hasGoldCrown={user.hasGoldCrown}
                      />
                      <div className="flex flex-col">
                        <div className="flex items-center space-x-1">
                          <span className="text-xs font-bold text-white">
                            {user.username}
                          </span>
                          {user.isVerified && <VerifiedBadge size={12} />}
                          {user.hasGoldCrown && <GoldCrownBadge size={12} />}
                        </div>
                        <span className="text-[11px] text-neutral-400">
                          {user.displayName}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleSend(user.uid)}
                      disabled={isSent}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-all ${
                        isSent
                          ? 'bg-neutral-800 text-neutral-500'
                          : 'bg-sky-500 hover:bg-sky-600 text-white'
                      }`}
                    >
                      {isSent ? 'Sent' : 'Send'}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-6 text-neutral-500 text-xs">
                No contacts available
              </div>
            )}
          </div>

          {/* Quick Share options */}
          <div className="pt-3 mt-2 border-t border-neutral-800 flex items-center justify-around shrink-0">
            <button
              onClick={handleCopy}
              className="flex flex-col items-center space-y-1 text-neutral-400 hover:text-white"
            >
              <div className="w-10 h-10 rounded-full bg-neutral-800 flex items-center justify-center text-white">
                {copied ? <Check size={18} className="text-emerald-400" /> : <Copy size={18} />}
              </div>
              <span className="text-[10px]">{copied ? 'Copied' : 'Copy link'}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
