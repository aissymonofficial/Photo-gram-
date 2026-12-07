import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Star, Check, Search } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, setDoc } from 'firebase/firestore';

interface CloseFriendsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CloseFriendsModal: React.FC<CloseFriendsModalProps> = ({ isOpen, onClose }) => {
  const { allAccounts, currentUser } = useAuth();
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    try {
      const fromUser = (currentUser as any)?.closeFriendIds;
      if (Array.isArray(fromUser) && fromUser.length > 0) return fromUser;
      const stored = localStorage.getItem('aissymon_close_friends');
      if (stored) return JSON.parse(stored);
    } catch {}
    return [];
  });
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const toggleFriend = (uid: string) => {
    setSelectedIds(prev => {
      const next = prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid];
      try {
        localStorage.setItem('aissymon_close_friends', JSON.stringify(next));
      } catch {}
      if (currentUser?.uid) {
        setDoc(doc(db, 'users', currentUser.uid), { closeFriendIds: next }, { merge: true }).catch(() => {});
      }
      return next;
    });
  };

  const filteredUsers = allAccounts
    .filter(u => u.uid !== currentUser?.uid)
    .filter(u =>
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.displayName.toLowerCase().includes(search.toLowerCase())
    );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Star size={20} className="text-emerald-500 fill-emerald-500" />
              <h2 className="font-bold text-base">Close Friends</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            We don&apos;t send notifications when you edit your Close Friends list.
          </p>

          {/* Search */}
          <div className="h-9 px-3 bg-neutral-100 dark:bg-neutral-800 rounded-xl flex items-center space-x-2">
            <Search size={15} className="text-neutral-400" />
            <input
              type="text"
              placeholder="Search..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
            />
          </div>

          {/* Users List */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 py-1">
            {filteredUsers.length > 0 ? (
              filteredUsers.map(user => {
                const isSelected = selectedIds.includes(user.uid);
                return (
                  <div
                    key={user.uid}
                    onClick={() => toggleFriend(user.uid)}
                    className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/50 cursor-pointer"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Avatar
                        src={user.photoURL}
                        size="md"
                        alt={user.username}
                        hasGoldCrown={user.hasGoldCrown}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center space-x-1">
                          <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                            {user.username}
                          </span>
                          {user.isVerified && <VerifiedBadge size={12} />}
                          {user.hasGoldCrown && <GoldCrownBadge size={12} />}
                        </div>
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate block">
                          {user.displayName}
                        </span>
                      </div>
                    </div>

                    <div
                      className={`w-6 h-6 rounded-full border flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-neutral-300 dark:border-neutral-700'
                      }`}
                    >
                      {isSelected && <Check size={14} className="stroke-[3]" />}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 text-neutral-400 text-xs">
                No users found
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-xs shadow-md transition-all shrink-0"
          >
            Done ({selectedIds.length} Selected)
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
