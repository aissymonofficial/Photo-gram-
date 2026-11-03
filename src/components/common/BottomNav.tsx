import React from 'react';
import { Home, Search, PlusSquare, Heart, Shield, Crown } from 'lucide-react';
import { Avatar } from './Avatar';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';

interface BottomNavProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  unreadActivity?: boolean;
  onRequireAuth?: (message?: string) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ 
  currentTab, 
  onTabChange, 
  unreadActivity = false,
  onRequireAuth,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const { openAdminPanel, goldCrownRequests, reports } = useAdmin();

  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = isAdmin || ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  const pendingAdminItems = 
    goldCrownRequests.filter(r => r.status === 'pending').length +
    reports.filter(r => r.status === 'pending').length;

  return (
    <nav className="w-full h-11.5 shrink-0 px-2 bg-white/95 dark:bg-black/95 backdrop-blur-lg border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-around z-30 select-none pb-0.5">
      {/* 1. Home */}
      <button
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

      {/* 2.5 Admin Panel Shield (EXCLUSIVELY FOR AUTHORIZED ADMINS - Next to Search) */}
      {isAuthorizedAdmin && (
        <button
          onClick={() => openAdminPanel()}
          className="relative flex items-center justify-center p-1.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 active:scale-90 transition-transform border border-amber-500/30 cursor-pointer"
          aria-label="Admin Control Panel"
          title="AiS SYMON Admin Panel"
        >
          <Crown
            size={19}
            className="text-amber-500 fill-amber-500/30 stroke-[2.2] animate-pulse"
          />
          {pendingAdminItems > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-500 text-black text-[8px] font-black flex items-center justify-center ring-2 ring-white dark:ring-black">
              {pendingAdminItems}
            </span>
          )}
        </button>
      )}

      {/* 3. Create / Post */}
      <button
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

      {/* 4. Activity */}
      <button
        onClick={() => {
          if (!currentUser) {
            onRequireAuth?.('অ্যাক্টিভিটি ও নোটিফিকেশন দেখতে অনুগ্রহ করে লগইন করুন');
            return;
          }
          onTabChange('activity');
        }}
        className="relative flex items-center justify-center p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
        aria-label="Activity"
      >
        <Heart
          size={21}
          className={`transition-all ${
            currentTab === 'activity'
              ? 'stroke-[2.5] fill-rose-500 text-rose-500'
              : 'stroke-[1.8] text-neutral-700 dark:text-neutral-300'
          }`}
        />
        {unreadActivity && (
          <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-black" />
        )}
      </button>

      {/* 5. Profile */}
      <button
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

