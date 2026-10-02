import React, { useState } from 'react';
import { Star, X, Search, Check, Trash2, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface FavoritesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectUser?: (user: UserProfile) => void;
}

export const FavoritesModal: React.FC<FavoritesModalProps> = ({ isOpen, onClose, onSelectUser }) => {
  const { allAccounts, currentUser } = useAuth();
  const [favoriteUids, setFavoriteUids] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_favorite_uids');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return [];
  });
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const toggleFav = (uid: string) => {
    setFavoriteUids(prev => {
      const next = prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid];
      try {
        localStorage.setItem('aissymon_favorite_uids', JSON.stringify(next));
      } catch (e) {}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4 max-h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <Star size={20} className="fill-amber-500" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                Favorites ({favoriteUids.length})
              </h3>
              <span className="text-[10px] text-neutral-400">Posts from favorites appear higher</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Search */}
        <div className="flex items-center space-x-2 bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 rounded-xl text-xs shrink-0">
          <Search size={14} className="text-neutral-400" />
          <input
            type="text"
            placeholder="Search accounts"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-transparent outline-hidden text-neutral-800 dark:text-white"
          />
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 py-1">
          {filteredUsers.length > 0 ? (
            filteredUsers.map(user => {
              const isFav = favoriteUids.includes(user.uid);
              return (
                <div 
                  key={user.uid}
                  className="flex items-center justify-between p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-100 dark:border-neutral-800/60"
                >
                  <div 
                    onClick={() => {
                      if (onSelectUser) onSelectUser(user);
                      onClose();
                    }}
                    className="flex items-center space-x-3 cursor-pointer min-w-0"
                  >
                    <Avatar src={user.photoURL} size="md" alt={user.username} hasGoldCrown={user.hasGoldCrown} />
                    <div className="min-w-0">
                      <div className="flex items-center space-x-1">
                        <span className="font-bold text-xs text-neutral-900 dark:text-white truncate">
                          {user.username}
                        </span>
                        {user.isVerified && <VerifiedBadge size={12} />}
                        {user.hasGoldCrown && <GoldCrownBadge size={12} />}
                      </div>
                      <p className="text-[10px] text-neutral-400 truncate">
                        {user.displayName}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => toggleFav(user.uid)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1 shrink-0 ${
                      isFav 
                        ? 'bg-amber-500/10 text-amber-500 border border-amber-500/30' 
                        : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    <Star size={12} className={isFav ? 'fill-amber-500' : ''} />
                    <span>{isFav ? 'Favorited' : 'Add'}</span>
                  </button>
                </div>
              );
            })
          ) : (
            <div className="text-center py-10 text-neutral-400 text-xs space-y-2">
              <Users size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
              <p>No accounts to display</p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
