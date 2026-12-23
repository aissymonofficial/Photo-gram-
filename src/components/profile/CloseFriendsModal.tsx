import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Star, Check, Search } from 'lucide-react';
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
      const fromUser = currentUser?.closeFriendIds;
      if (Array.isArray(fromUser) && fromUser.length > 0) return fromUser;
      const stored = localStorage.getItem('aissymon_close_friends');
      if (stored) return JSON.parse(stored);
    } catch {}
    return [];
  });
  const [search, setSearch] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSaveError(null);
    if (Array.isArray(currentUser?.closeFriendIds)) {
      setSelectedIds(currentUser.closeFriendIds);
      try {
        localStorage.setItem('aissymon_close_friends', JSON.stringify(currentUser.closeFriendIds));
      } catch {}
    }
  }, [isOpen, currentUser?.closeFriendIds]);

  if (!isOpen) return null;

  const toggleFriend = async (uid: string) => {
    setSaveError(null);
    const prev = selectedIds;
    const next = prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid];
    setSelectedIds(next);
    try {
      localStorage.setItem('aissymon_close_friends', JSON.stringify(next));
    } catch {}

    if (currentUser?.uid) {
      try {
        await setDoc(doc(db, 'users', currentUser.uid), { closeFriendIds: next }, { merge: true });
      } catch (err: any) {
        setSelectedIds(prev);
        try {
          localStorage.setItem('aissymon_close_friends', JSON.stringify(prev));
        } catch {}
        setSaveError(err?.message || 'Close Friends তালিকা সংরক্ষণ করা যায়নি।');
      }
    }
  };

  const filteredUsers = allAccounts
    .filter(u => u.uid !== currentUser?.uid)
    .filter(u =>
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.displayName.toLowerCase().includes(search.toLowerCase())
    );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Full-Screen Top Header */}
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={21} />
          </button>
          <Star size={18} className="text-emerald-500 fill-emerald-500" />
          <span className="font-bold text-sm tracking-tight">Close Friends</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              We don&apos;t send notifications when you edit your Close Friends list.
            </p>
            {saveError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                {saveError}
              </div>
            )}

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
            className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white font-bold text-xs shadow-md transition-all shrink-0 cursor-pointer"
          >
            Done ({selectedIds.length} Selected)
          </button>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
