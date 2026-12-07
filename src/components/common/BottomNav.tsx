import React from 'react';
import { Home, Search, PlusSquare } from 'lucide-react';
import { Avatar } from './Avatar';
import { ReelsIcon } from './ReelsIcon';
import { useAuth } from '../../context/AuthContext';

interface BottomNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  unreadActivity?: boolean;
  onRequireAuth?: (message?: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ 
  currentTab, 
  onTabChange, 
  onRequireAuth,
}) => {
  const { currentUser } = useAuth();

  return (
    <nav
      aria-label="Primary Navigation"
      className="w-full h-11.5 shrink-0 px-2 bg-white/95 dark:bg-black/95 backdrop-blur-lg border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-around z-30 select-none pb-0.5"
    >
      {/* 1. Home */}
      <button
        type="button"
        onClick={() => onTabChange('home')}
        className="flex items-center justify-center p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Home Feed"
      >
        <Home
          size={21}
          className={`transition-all ${
            currentTab === 'home'
              ? 'stroke-[2.5] fill-neutral-900 dark:fill-white text-neutral-900 dark:text-white'
              : 'stroke-[1.8] text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 2. Explore / Search */}
      <button
        type="button"
        onClick={() => onTabChange('explore')}
        className="flex items-center justify-center p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Explore & Search"
      >
        <Search
          size={21}
          className={`transition-all ${
            currentTab === 'explore'
              ? 'stroke-[3] text-neutral-900 dark:text-white scale-105'
              : 'stroke-[1.8] text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 3. Create / Post */}
      <button
        type="button"
        onClick={() => {
          if (!currentUser) {
            onRequireAuth?.('নতুন পোস্ট তৈরি বা ছবি শেয়ার করতে অনুগ্রহ করে লগইন করুন');
            return;
          }
          onTabChange('create');
        }}
        className="flex items-center justify-center p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Create Post"
      >
        <PlusSquare
          size={21}
          className={`transition-all ${
            currentTab === 'create'
              ? 'stroke-[2.5] fill-neutral-900 dark:fill-white text-neutral-900 dark:text-white'
              : 'stroke-[1.8] text-neutral-700 dark:text-neutral-300'
          }`}
        />
      </button>

      {/* 4. Reels (Instagram Reels position & logo) */}
      <button
        type="button"
        onClick={() => onTabChange('reels')}
        className="flex items-center justify-center p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Reels"
        title="Reels"
      >
        <ReelsIcon
          active={currentTab === 'reels'}
          size={21}
          className={`transition-all ${
            currentTab === 'reels'
              ? 'text-neutral-900 dark:text-white scale-105'
              : 'text-neutral-700 dark:text-neutral-300'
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
        className="flex items-center justify-center p-1 rounded-full active:scale-90 transition-transform cursor-pointer"
        aria-label="Your Profile"
      >
        <div
          className={`rounded-full transition-all ${
            currentTab === 'profile'
              ? 'ring-2 ring-neutral-900 dark:ring-white p-[1px]'
              : 'opacity-90'
          }`}
        >
          <Avatar
            src={currentUser?.photoURL}
            alt={currentUser?.username || 'Guest'}
            size="xs"
            hasGoldCrown={currentUser?.hasGoldCrown}
            showCrownCorner={false}
          />
        </div>
      </button>
    </nav>
  );
};

