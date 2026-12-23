import React, { useEffect, useState } from 'react';
import { Star, ArrowLeft, Search, Users } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { safeLocalStorageSet } from '../../utils/safeStorage';

interface FavoritesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectUser?: (user: UserProfile) => void;
}

export const FavoritesModal: React.FC<FavoritesModalProps> = ({ isOpen, onClose, onSelectUser }) => {
  const { allAccounts, currentUser, updateUserProfile } = useAuth();
  const [favoriteUids, setFavoriteUids] = useState<string[]>(() => {
    if (Array.isArray(currentUser?.favoriteUserIds)) {
      return currentUser.favoriteUserIds;
    }
    try {
      const stored = localStorage.getItem('aissymon_favorite_uids');
      if (stored) {
        const parsed = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (Array.isArray(currentUser?.favoriteUserIds)) {
      setFavoriteUids(currentUser.favoriteUserIds);
      safeLocalStorageSet('aissymon_favorite_uids', JSON.stringify(currentUser.favoriteUserIds));
    }
  }, [isOpen, currentUser?.uid, currentUser?.favoriteUserIds]);

  if (!isOpen) return null;

  const toggleFav = async (uid: string) => {
    const next = favoriteUids.includes(uid)
      ? favoriteUids.filter((id) => id !== uid)
      : [...favoriteUids, uid];
    setFavoriteUids(next);
    safeLocalStorageSet('aissymon_favorite_uids', JSON.stringify(next));
    if (currentUser?.uid) {
      updateUserProfile({ favoriteUserIds: next }).catch((err) => {
        console.warn('Favorites Firestore sync note:', err);
      });
    }
  };

  const filteredUsers = allAccounts
    .filter((u) => u.uid !== currentUser?.uid)
    .filter(
      (u) =>
        u.username.toLowerCase().includes(search.toLowerCase()) ||
        u.displayName.toLowerCase().includes(search.toLowerCase())
    );

  return (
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
        <Star size={18} className="text-amber-500 fill-amber-500" />
        <span className="font-bold text-sm tracking-tight">Favorites ({favoriteUids.length})</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Posts from favorites appear higher in your feed and sync across your devices.
          </p>

          {/* Search */}
          <div className="flex items-center space-x-2 bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 rounded-xl text-xs shrink-0">
            <Search size={14} className="text-neutral-400" />
            <input
              type="text"
              placeholder="Search accounts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-transparent outline-hidden text-neutral-800 dark:text-white"
            />
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 py-1">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((user) => {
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
                      type="button"
                      onClick={() => toggleFav(user.uid)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center space-x-1 shrink-0 cursor-pointer ${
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
        </div>
      </div>
    </div>
  );
};
