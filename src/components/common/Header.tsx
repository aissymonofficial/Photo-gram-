import React from 'react';
import { 
  Heart, 
  Send, 
  ChevronLeft, 
  Menu, 
  MoreHorizontal,
  LogIn,
  UserPlus,
  Crown
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { UserProfile } from '../../types';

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
  const { currentUser, isAdmin } = useAuth();
  const { openAdminPanel, goldCrownRequests, reports } = useAdmin();

  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = isAdmin || ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);
  const pendingAdminItems =
    goldCrownRequests.filter(r => r.status === 'pending').length +
    reports.filter(r => r.status === 'pending').length;

  // Home Header
  if (currentTab === 'home') {
    return (
      <header id="app-home-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-800/80 bg-neutral-950 text-white z-30 select-none">
        {/* Brand Wordmark */}
        <div id="brand-logo-container" className="flex items-center cursor-pointer">
          <span className="font-extrabold tracking-tight text-lg bg-gradient-to-r from-white via-neutral-100 to-amber-300 bg-clip-text text-transparent">
            Social City
          </span>
        </div>

        {/* Action icons or Guest Buttons */}
        {currentUser ? (
          <div className="flex items-center space-x-1.5 text-neutral-100">
            {isAuthorizedAdmin && (
              <button
                id="header-admin-panel-btn"
                onClick={() => openAdminPanel()}
                className="relative p-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 active:scale-90 transition-transform cursor-pointer"
                aria-label="Admin Control Panel"
                title="Social City Admin Panel"
              >
                <Crown size={17} className="text-amber-400 fill-amber-400/20 stroke-[2]" />
                {pendingAdminItems > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-amber-500 text-black text-[8px] font-black flex items-center justify-center border border-neutral-950 tabular-nums">
                    {pendingAdminItems}
                  </span>
                )}
              </button>
            )}
            <button
              id="header-notifications-btn"
              onClick={onOpenNotifications}
              className="relative p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-transform cursor-pointer"
              aria-label="Activity Notifications"
            >
              <Heart size={19} className="stroke-[1.8]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-500 border border-neutral-950" />
              )}
            </button>

            {/* Direct Messages Icon Button */}
            <button
              id="header-direct-messages-btn"
              onClick={onOpenDirect}
              className="relative p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-transform cursor-pointer"
              aria-label="Direct Messages"
            >
              <Send size={18} className="stroke-[1.8] -rotate-12" />
              {unreadMessages > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center border border-neutral-950 tabular-nums">
                  {unreadMessages}
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-1.5">
            <button
              id="header-guest-login-btn"
              onClick={onOpenLogin}
              className="px-2.5 py-1 text-[11px] font-bold text-white border border-white/25 hover:bg-white/10 rounded-lg transition-all flex items-center space-x-1 cursor-pointer"
              aria-label="লগইন"
            >
              <LogIn size={12} className="text-white" />
              <span>লগইন</span>
            </button>
            <button
              id="header-guest-signup-btn"
              onClick={onOpenSignup}
              className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-neutral-200 active:scale-95 text-neutral-950 rounded-lg transition-all flex items-center space-x-1 cursor-pointer"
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
      <header id="app-profile-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-800/80 bg-neutral-950 text-white z-30 select-none">
        <div className="flex items-center space-x-1.5 min-w-0">
          {onBack ? (
            <button
              id="header-profile-back-btn"
              onClick={onBack}
              className="p-1 -ml-1 rounded-full hover:bg-white/10 active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ChevronLeft size={22} className="text-neutral-100" />
            </button>
          ) : null}

          {/* Normal Name (Can be whatever user wants, no copy button, no verify logo, no owner badge) */}
          <span className="font-extrabold text-sm tracking-tight truncate max-w-[200px] text-white">
            {profileUser.displayName || profileUser.username}
          </span>
        </div>

        <div className="flex items-center space-x-1.5 text-neutral-100">
          {rightAction ? (
            rightAction
          ) : isOwnProfile ? (
            onOpenSettings ? (
              <button
                id="header-three-line-menu-btn"
                onClick={onOpenSettings}
                className="p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-transform"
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
              className="p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-transform"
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
    <header id="app-sub-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-800/80 bg-neutral-950 text-white z-30 select-none">
      <div className="flex items-center space-x-1.5">
        {onBack ? (
          <button
            id="header-back-btn"
            onClick={onBack}
            className="p-1 -ml-1 rounded-full hover:bg-white/10 active:scale-90 transition-transform"
            aria-label="Back"
          >
            <ChevronLeft size={22} className="text-neutral-100" />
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
            className="p-1.5 rounded-full hover:bg-white/10 active:scale-90 transition-transform"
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
