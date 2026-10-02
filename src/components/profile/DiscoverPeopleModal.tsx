import React from 'react';
import { UserPlus, X, Check, Users } from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';

interface DiscoverPeopleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectUser?: (userId: string) => void;
}

export const DiscoverPeopleModal: React.FC<DiscoverPeopleModalProps> = ({ isOpen, onClose, onSelectUser }) => {
  const { toggleFollow, followingIds, allAccounts, currentUser } = useAuth();

  if (!isOpen) return null;

  const discoverableUsers = allAccounts.filter(u => u.uid !== currentUser?.uid);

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
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500">
              <UserPlus size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                Discover People
              </h3>
              <span className="text-[10px] text-neutral-400">Community creators</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar space-y-3 py-1">
          {discoverableUsers.length > 0 ? (
            discoverableUsers.map(user => {
              const isFollowing = followingIds.includes(user.uid);
              return (
                <div 
                  key={user.uid} 
                  className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800"
                >
                  <div 
                    onClick={() => {
                      if (onSelectUser) onSelectUser(user.uid);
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
                    onClick={() => toggleFollow(user.uid)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ml-2 ${
                      isFollowing
                        ? 'bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-white'
                        : 'bg-sky-500 hover:bg-sky-600 text-white shadow-xs'
                    }`}
                  >
                    {isFollowing ? (
                      <span className="flex items-center space-x-1">
                        <Check size={13} />
                        <span>Following</span>
                      </span>
                    ) : (
                      'Follow'
                    )}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="text-center py-10 text-neutral-400 text-xs space-y-2">
              <Users size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
              <p>No new members to discover right now.</p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
