import React, { useState, useRef, useEffect } from 'react';
import {
  Heart,
  ChevronLeft,
  ChevronDown,
  Menu,
  MoreHorizontal,
  LogIn,
  UserPlus,
  Crown,
  Plus,
  Users,
  Sparkles,
  Footprints,
  Download,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { UserProfile } from '../../types';
import { triggerApkDownload } from '../../utils/appDownload';

interface HeaderProps {
  currentTab: string;
  title?: string;
  profileUser?: UserProfile | null;
  homeFeedFilter?: 'for_you' | 'following';
  onChangeHomeFeedFilter?: (filter: 'for_you' | 'following') => void;
  onBack?: () => void;
  onOpenCreate?: () => void;
  onOpenDirect?: () => void;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenOtherUserOptions?: () => void;
  onSwitchAccount?: () => void;
  onOpenLogin?: () => void;
  onOpenSignup?: () => void;
  onOpenProfileVisitors?: () => void;
  unreadProfileVisitorsCount?: number;
  rightAction?: React.ReactNode;
  unreadNotifications?: number;
  unreadMessages?: number;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  title,
  profileUser,
  homeFeedFilter = 'for_you',
  onChangeHomeFeedFilter,
  onBack,
  onOpenCreate,
  onOpenNotifications,
  onOpenSettings,
  onOpenOtherUserOptions,
  onOpenLogin,
  onOpenSignup,
  onOpenProfileVisitors,
  unreadProfileVisitorsCount = 0,
  rightAction,
  unreadNotifications = 0,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const { openAdminPanel, goldCrownRequests, reports } = useAdmin();
  const [feedMenuOpen, setFeedMenuOpen] = useState(false);
  const [isDownloadingApp, setIsDownloadingApp] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const showDownloadNotice = (message: string) => {
    setDownloadNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setDownloadNotice(null);
      noticeTimerRef.current = null;
    }, 3500);
  };

  const handleDownloadApp = async () => {
    if (isDownloadingApp) return;
    setIsDownloadingApp(true);
    try {
      const result = await triggerApkDownload();
      if (!result.started && result.message) {
        showDownloadNotice(result.message);
      }
    } finally {
      setIsDownloadingApp(false);
    }
  };

  const isAuthorizedAdmin = isAdmin;
  const pendingAdminItems = isAuthorizedAdmin
    ? goldCrownRequests.filter(r => r.status === 'pending').length +
      reports.filter(r => r.status === 'pending').length
    : 0;

  // Modern 2025/2026 Instagram Mobile Home Header:
  // Left: Clean '+' Create button | Center: Social City + Feed Switcher | Right: Admin Crown (if admin) + Heart Activity (DM lives in BottomNav)
  if (currentTab === 'home') {
    return (
      <header
        id="app-home-header"
        className="md:hidden w-full h-11 px-2 shrink-0 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-black/95 backdrop-blur-md text-neutral-950 dark:text-white z-30 select-none relative"
      >
        {/* Left: Create (+) Icon + Brand for Guest or Centered Brand for Signed-in */}
        <div className="flex items-center space-x-0.5 min-w-0">
          {onOpenCreate && (
            <button
              id="header-home-create-btn"
              type="button"
              onClick={onOpenCreate}
              className="min-w-[34px] min-h-[34px] -ml-0.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Create post, story or reel"
              title="তৈরি করুন (Post / Story / Reel)"
            >
              <Plus size={19} strokeWidth={2.2} />
            </button>
          )}

          {!currentUser && (
            <span className="font-black tracking-tight text-[15px] text-neutral-950 dark:text-white truncate">
              Social City
            </span>
          )}
        </div>

        {/* Center Wordmark + Modern Instagram For You / Following Dropdown when Signed In */}
        {currentUser && (
          <div className="relative flex items-center justify-center">
            <button
              id="brand-logo-container"
              type="button"
              onClick={() => setFeedMenuOpen(v => !v)}
              className="flex items-center space-x-0.5 px-1.5 py-0.5 rounded-lg hover:bg-neutral-100/80 dark:hover:bg-neutral-900/80 active:scale-95 transition-all cursor-pointer"
            >
              <span className="font-black tracking-tight text-[16px] text-neutral-950 dark:text-white">
                {homeFeedFilter === 'following' ? 'Following' : 'Social City'}
              </span>
              <ChevronDown size={13} className="text-neutral-500 mt-0.5" />
            </button>

            {feedMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setFeedMenuOpen(false)}
                />
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1.5 w-44 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden z-40 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeHomeFeedFilter?.('for_you');
                      setFeedMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-900 ${
                      homeFeedFilter === 'for_you' ? 'font-extrabold text-neutral-950 dark:text-white' : 'font-medium text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    <span className="flex items-center space-x-2">
                      <Sparkles size={14} />
                      <span>For You</span>
                    </span>
                    {homeFeedFilter === 'for_you' && <span className="w-1.5 h-1.5 rounded-full bg-neutral-950 dark:bg-white" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeHomeFeedFilter?.('following');
                      setFeedMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-900 ${
                      homeFeedFilter === 'following' ? 'font-extrabold text-neutral-950 dark:text-white' : 'font-medium text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    <span className="flex items-center space-x-2">
                      <Users size={14} />
                      <span>Following</span>
                    </span>
                    {homeFeedFilter === 'following' && <span className="w-1.5 h-1.5 rounded-full bg-neutral-950 dark:bg-white" />}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Right: Download App + Notifications Heart + Admin Crown (or Guest Auth Buttons) */}
        {currentUser ? (
          <div className="flex items-center space-x-0.5 text-neutral-950 dark:text-white shrink-0">
            <button
              id="header-download-app-btn"
              type="button"
              onClick={handleDownloadApp}
              disabled={isDownloadingApp}
              className="px-1.5 py-0.5 rounded-md border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-all text-[9.5px] font-bold flex items-center space-x-1 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
              aria-label="Download App"
              title="Android App (APK) ডাউনলোড করুন"
            >
              {isDownloadingApp ? (
                <Loader2 size={10} className="animate-spin shrink-0" />
              ) : (
                <Download size={10} className="shrink-0" />
              )}
              <span className="min-[420px]:hidden">App</span>
              <span className="hidden min-[420px]:inline">Download App</span>
            </button>
            {isAuthorizedAdmin && (
              <button
                id="header-admin-panel-btn"
                type="button"
                onClick={() => openAdminPanel()}
                className="relative min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 active:scale-90 transition-transform cursor-pointer"
                aria-label="Admin Control Panel"
                title="Social City Admin Panel"
              >
                <Crown size={14} className="text-amber-500 fill-amber-500/20 stroke-[2]" />
                {pendingAdminItems > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-amber-500 text-black text-[7.5px] font-black flex items-center justify-center border border-white dark:border-black tabular-nums">
                    {pendingAdminItems}
                  </span>
                )}
              </button>
            )}
            <button
              id="header-notifications-btn"
              type="button"
              onClick={onOpenNotifications}
              className="relative min-w-[34px] min-h-[34px] -mr-0.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="Activity Notifications"
            >
              <Heart size={18.5} className="stroke-[2]" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500 border border-white dark:border-black" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center space-x-1 shrink-0">
            <button
              id="header-download-app-btn"
              type="button"
              onClick={handleDownloadApp}
              disabled={isDownloadingApp}
              className="px-1.5 py-0.5 text-[9.5px] font-bold text-neutral-950 dark:text-white border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 rounded-md transition-all flex items-center space-x-0.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
              aria-label="Download App"
              title="Android App (APK) ডাউনলোড করুন"
            >
              {isDownloadingApp ? (
                <Loader2 size={10} className="animate-spin shrink-0" />
              ) : (
                <Download size={10} className="shrink-0" />
              )}
              <span className="min-[460px]:hidden">App</span>
              <span className="hidden min-[460px]:inline">Download App</span>
            </button>
            <button
              id="header-guest-login-btn"
              type="button"
              onClick={onOpenLogin}
              className="px-1.5 py-0.5 text-[10px] font-bold text-neutral-950 dark:text-white border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 rounded-md transition-all flex items-center space-x-0.5 cursor-pointer whitespace-nowrap"
              aria-label="লগইন"
            >
              <LogIn size={10} />
              <span>লগইন</span>
            </button>
            <button
              id="header-guest-signup-btn"
              type="button"
              onClick={onOpenSignup}
              className="px-1.5 py-0.5 text-[10px] font-bold bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 active:scale-95 text-white dark:text-black rounded-md transition-all flex items-center space-x-0.5 cursor-pointer whitespace-nowrap"
              aria-label="রেজিস্ট্রেশন"
            >
              <UserPlus size={10} />
              <span>রেজিস্ট্রেশন</span>
            </button>
          </div>
        )}

        {downloadNotice && (
          <div
            role="status"
            aria-live="polite"
            className="absolute top-full right-2.5 mt-1.5 z-50 max-w-[280px] px-3 py-2 rounded-xl bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-950 text-[11px] font-semibold shadow-xl border border-neutral-700 dark:border-neutral-300"
          >
            {downloadNotice}
          </div>
        )}
      </header>
    );
  }

  // Profile Header (Modern Instagram: Username + [+ Create] + [≡ Menu])
  if (currentTab === 'profile' && profileUser) {
    const isOwnProfile = Boolean(currentUser && currentUser.uid === profileUser.uid);

    return (
      <header
        id="app-profile-header"
        className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-black/95 backdrop-blur-md text-neutral-950 dark:text-white z-30 select-none"
      >
        <div className="flex items-center space-x-1 min-w-0">
          {onBack ? (
            <button
              id="header-profile-back-btn"
              type="button"
              onClick={onBack}
              className="min-w-[34px] min-h-[34px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
              aria-label="Back"
            >
              <ChevronLeft size={19} />
            </button>
          ) : null}

          <span className="font-extrabold text-[13px] tracking-tight truncate max-w-[230px]">
            {profileUser.displayName || profileUser.username}
          </span>
        </div>

        <div className="flex items-center space-x-0.5">
          {rightAction ? (
            rightAction
          ) : isOwnProfile ? (
            <>
              {onOpenProfileVisitors && (
                <button
                  id="header-profile-visitors-btn"
                  type="button"
                  onClick={onOpenProfileVisitors}
                  className="relative min-w-[34px] min-h-[34px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
                  aria-label="Profile views"
                  title="কে প্রোফাইল ভিজিট করেছে দেখুন"
                >
                  <Footprints size={16.5} strokeWidth={2.1} />
                  {unreadProfileVisitorsCount > 0 && (
                    <span className="absolute top-1 right-0.5 min-w-[14px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[8px] font-extrabold flex items-center justify-center border border-white dark:border-black tabular-nums leading-none">
                      {unreadProfileVisitorsCount > 99 ? '99+' : unreadProfileVisitorsCount}
                    </span>
                  )}
                </button>
              )}
              {onOpenSettings && (
                <button
                  id="header-three-line-menu-btn"
                  type="button"
                  onClick={onOpenSettings}
                  className="min-w-[36px] min-h-[36px] -mr-1 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
                  aria-label="Options Menu"
                  title="Options"
                >
                  <Menu size={18} className="stroke-[2]" />
                </button>
              )}
            </>
          ) : onOpenOtherUserOptions ? (
            <button
              id="header-other-user-options-btn"
              type="button"
              onClick={onOpenOtherUserOptions}
              className="min-w-[36px] min-h-[36px] -mr-1 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
              aria-label="User Options"
              title="Options"
            >
              <MoreHorizontal size={18} />
            </button>
          ) : (
            <div className="w-4" />
          )}
        </div>
      </header>
    );
  }

  // Generic Sub-screen header
  return (
    <header
      id="app-sub-header"
      className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-black/95 backdrop-blur-md text-neutral-950 dark:text-white z-30 select-none"
    >
      <div className="flex items-center space-x-1">
        {onBack ? (
          <button
            id="header-back-btn"
            type="button"
            onClick={onBack}
            className="min-w-[34px] min-h-[34px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
            aria-label="Back"
          >
            <ChevronLeft size={19} />
          </button>
        ) : null}
        <h1 className="font-bold text-[13px] tracking-tight truncate max-w-[240px]">
          {title || 'Social City'}
        </h1>
      </div>

      <div className="flex items-center space-x-0.5">
        {rightAction ? (
          rightAction
        ) : onOpenSettings ? (
          <button
            id="header-menu-btn"
            type="button"
            onClick={onOpenSettings}
            className="min-w-[36px] min-h-[36px] -mr-1 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Menu"
          >
            <Menu size={18} className="stroke-[2]" />
          </button>
        ) : (
          <div className="w-4" />
        )}
      </div>
    </header>
  );
};
