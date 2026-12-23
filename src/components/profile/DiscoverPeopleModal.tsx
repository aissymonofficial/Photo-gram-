import React from 'react';
import { UserPlus, ArrowLeft, Check, Users } from 'lucide-react';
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
        <span className="font-bold text-sm tracking-tight">Discover People</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-3">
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
                        : 'bg-neutral-950 dark:bg-white hover:opacity-90 text-white dark:text-black'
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
      </div>
    </div>
  );
};
