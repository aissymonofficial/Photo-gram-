import React from 'react';
import { 
  Heart, 
  Send, 
  ChevronLeft, 
  Menu, 
  MoreHorizontal,
  LogIn,
  UserPlus
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserProfile } from '../../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  currentTab: string;
  title?: string;
  profileUser?: UserProfile | null;
  onBack?: () => void;
  onOpenDirect?: () => void;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenOtherUserOptions?: () => void;
  onSwitchAccount?: () => void;
  onOpenLogin?: () => void;
  onOpenSignup?: () => void;
  rightAction?: React.ReactNode;
  unreadNotifications?: number;
  unreadMessages?: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  title,
  profileUser,
  onBack,
  onOpenDirect,
  onOpenNotifications,
  onOpenSettings,
  onOpenOtherUserOptions,
  onSwitchAccount,
  onOpenLogin,
  onOpenSignup,
  rightAction,
  unreadNotifications = 0,
  unreadMessages = 0,
}) => {
  const { currentUser } = useAuth();

  // Home Header
  if (currentTab === 'home') {
    return (
      <header id="app-home-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30 select-none">
        {/* Brand Wordmark */}
        <div id="brand-logo-container" className="flex items-center space-x-1.5 cursor-pointer">
          <span className="font-extrabold tracking-tight text-xl font-serif italic bg-gradient-to-r from-neutral-900 via-neutral-800 to-amber-600 dark:from-white dark:via-neutral-100 dark:to-amber-400 bg-clip-text text-transparent">
            AiSGRAM
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block animate-pulse" />
        </div>

        {/* Action icons or Guest Buttons */}
        {currentUser ? (
          <div className="flex items-center space-x-1.5 text-neutral-800 dark:text-neutral-200">
            {/* Small Elegant PWA Install with Hologram Golden Eagle */}
            <PWAInstallButton />

            <button
              id="header-notifications-btn"
              onClick={onOpenNotifications}
              className="relative p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Activity Notifications"
            >
              <Heart size={19} className="stroke-[1.8]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 border border-white dark:border-black" />
              )}
            </button>

            {/* Direct Messages Icon Button */}
            <button
              id="header-direct-messages-btn"
              onClick={onOpenDirect}
              className="relative p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Direct Messages"
            >
              <Send size={18} className="stroke-[1.8] -rotate-12" />
              {unreadMessages > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center border border-white dark:border-black">
                  {unreadMessages}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-1">
            <PWAInstallButton />
            <button
              id="header-guest-login-btn"
              onClick={onOpenLogin}
              className="px-2 py-0.5 text-[11px] font-bold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-850 rounded-lg transition-all flex items-center space-x-1 cursor-pointer"
              aria-label="লগইন"
            >
              <LogIn size={12} className="text-sky-500" />
              <span>লগইন</span>
            </button>
            <button
              id="header-guest-signup-btn"
              onClick={onOpenSignup}
              className="px-2 py-0.5 text-[11px] font-bold bg-sky-500 hover:bg-sky-600 active:scale-95 text-white rounded-lg shadow-2xs shadow-sky-500/20 transition-all flex items-center space-x-1 cursor-pointer"
              aria-label="রেজিস্ট্রেশন"
            >
              <UserPlus size={12} />
              <span>রেজিস্ট্রেশন</span>
            </button>
          </div>
        )}
      </header>
    );
  }

  // Profile Header (Clean single top bar - displays normal name without verify badge, copy button, or owner badge)
  if (currentTab === 'profile' && profileUser) {
    const isOwnProfile = Boolean(currentUser && currentUser.uid === profileUser.uid);

    return (
      <header id="app-profile-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30 select-none">
        <div className="flex items-center space-x-1.5 min-w-0">
          {onBack ? (
            <button
              id="header-profile-back-btn"
              onClick={onBack}
              className="p-1 -ml-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ChevronLeft size={22} className="text-neutral-800 dark:text-neutral-200" />
            </button>
          ) : null}

          {/* Normal Name (Can be whatever user wants, no copy button, no verify logo, no owner badge) */}
          <span className="font-extrabold text-sm tracking-tight truncate max-w-[200px] text-neutral-900 dark:text-white">
            {profileUser.displayName || profileUser.username}
          </span>
        </div>

        <div className="flex items-center space-x-1.5 text-neutral-800 dark:text-neutral-200">
          {rightAction ? (
            rightAction
          ) : isOwnProfile ? (
            onOpenSettings ? (
              <button
                id="header-three-line-menu-btn"
                onClick={onOpenSettings}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
                aria-label="Options Menu"
                title="Options"
              >
                <Menu size={20} className="stroke-[2]" />
              </button>
            ) : null
          ) : onOpenOtherUserOptions ? (
            <button
              id="header-other-user-options-btn"
              onClick={onOpenOtherUserOptions}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
              aria-label="User Options"
              title="Options"
            >
              <MoreHorizontal size={19} />
            </button>
          ) : (
            <div className="w-5" />
          )}
        </div>
      </header>
    );
  }

  // Generic Sub-screen header
  return (
    <header id="app-sub-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30 select-none">
      <div className="flex items-center space-x-1.5">
        {onBack ? (
          <button
            id="header-back-btn"
            onClick={onBack}
            className="p-1 -ml-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
            aria-label="Back"
          >
            <ChevronLeft size={22} className="text-neutral-800 dark:text-neutral-200" />
          </button>
        ) : (
          <span className="w-5" />
        )}
        <h1 className="font-bold text-sm tracking-tight truncate max-w-[200px]">
          {title}
        </h1>
      </div>

      <div className="flex items-center space-x-1.5">
        {rightAction ? (
          rightAction
        ) : onOpenSettings ? (
          <button
            id="header-menu-btn"
            onClick={onOpenSettings}
            className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
            aria-label="Menu"
          >
            <Menu size={20} className="stroke-[2]" />
          </button>
        ) : (
          <div className="w-5" />
        )}
      </div>
    </header>
  );
};
