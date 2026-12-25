import React from 'react';
import { Home, Search, Send } from 'lucide-react';
import { Avatar } from './Avatar';
import { ReelsIcon } from './ReelsIcon';
import { useAuth } from '../../context/AuthContext';

interface BottomNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  isMessagesActive?: boolean;
  unreadMessages?: number;
  onOpenMessages: () => void;
  unreadActivity?: boolean;
  onRequireAuth?: (message?: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  onTabChange,
  isMessagesActive = false,
  unreadMessages = 0,
  onOpenMessages,
  onRequireAuth,
}) => {
  const { currentUser } = useAuth();

  return (
    <nav
      aria-label="Primary Navigation"
      className="md:hidden w-full h-11 shrink-0 px-1.5 bg-white/95 dark:bg-black/95 backdrop-blur-lg border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-around z-30 select-none pb-safe"
    >
      {/* 1. Home */}
      <button
        type="button"
        onClick={() => onTabChange('home')}
        className="flex items-center justify-center min-w-[38px] min-h-[38px] rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Home Feed"
      >
        <Home
          size={19}
          className={`transition-all ${
            !isMessagesActive && currentTab === 'home'
              ? 'stroke-[2.5] fill-neutral-900 dark:fill-white text-neutral-900 dark:text-white'
              : 'stroke-[1.85] text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 2. Reels (2nd Position in Modern Instagram Nav) */}
      <button
        type="button"
        onClick={() => onTabChange('reels')}
        className="flex items-center justify-center min-w-[38px] min-h-[38px] rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Reels"
        title="Reels"
      >
        <ReelsIcon
          active={!isMessagesActive && currentTab === 'reels'}
          size={19}
          className={`transition-all ${
            !isMessagesActive && currentTab === 'reels'
              ? 'text-neutral-900 dark:text-white scale-105'
              : 'text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 3. Direct Messages / Share (Center Position in Modern 2025/2026 Instagram Nav) */}
      <button
        type="button"
        onClick={() => {
          if (!currentUser) {
            onRequireAuth?.('মেসেজ পাঠাতে অনুগ্রহ করে লগইন করুন');
            return;
          }
          onOpenMessages();
        }}
        className="relative flex items-center justify-center min-w-[38px] min-h-[38px] rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Direct Messages"
        title="Messages"
      >
        <Send
          size={18}
          className={`-rotate-12 transition-all ${
            isMessagesActive
              ? 'stroke-[2.5] text-neutral-950 dark:text-white scale-105'
              : 'stroke-[1.85] text-neutral-700 dark:text-neutral-300'
          }`}
        />
        {unreadMessages > 0 && (
          <span className="absolute top-1 right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center border border-white dark:border-black tabular-nums">
            {unreadMessages > 99 ? '99+' : unreadMessages}
          </span>
        )}
      </button>

      {/* 4. Explore / Search */}
      <button
        type="button"
        onClick={() => onTabChange('explore')}
        className="flex items-center justify-center min-w-[38px] min-h-[38px] rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Explore & Search"
      >
        <Search
          size={19}
          className={`transition-all ${
            !isMessagesActive && currentTab === 'explore'
              ? 'stroke-[2.9] text-neutral-900 dark:text-white scale-105'
              : 'stroke-[1.85] text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 5. Profile */}
      <button
        type="button"
        onClick={() => {
          if (!currentUser) {
            onRequireAuth?.('নিজের প্রোফাইল দেখতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
            return;
          }
          onTabChange('profile');
        }}
        className="flex items-center justify-center min-w-[38px] min-h-[38px] rounded-full active:scale-90 transition-transform cursor-pointer"
        aria-label="Your Profile"
      >
        <div
          className={`rounded-full transition-all ${
            !isMessagesActive && currentTab === 'profile'
              ? 'ring-[1.5px] ring-neutral-900 dark:ring-white p-[1px]'
              : 'opacity-90'
          }`}
        >
          <Avatar
            src={currentUser?.photoURL}
            alt={currentUser?.username || 'Guest'}
            size="xs"
            hasGoldCrown={currentUser?.hasGoldCrown}
            hologramRingStyle={currentUser?.hologramRingStyle}
            showCrownCorner={false}
          />
        </div>
      </button>
    </nav>
  );
};
