import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Archive,
  QrCode,
  Bookmark,
  Users,
  Star,
  Crown,
  UserPlus,
  LogOut,
  X,
  ArrowLeft,
  ChevronRight,
  Sun,
  Moon,
  HelpCircle,
  Lock,
  Smartphone,
  CreditCard,
  Youtube,
  Send,
  MessageCircle,
  ExternalLink,
  Radio,
  ShoppingBag,
  Search,
  Shield,
  EyeOff,
  MessageSquare,
  AtSign,
  UserX,
  Flag,
  Bell,
  UserCog,
  Settings,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { PrivacyDetailModal, PrivacySectionType } from './PrivacyDetailModal';
import { AccountCenterModal } from './AccountCenterModal';
import { ReportModal } from '../common/ReportModal';
import { sanitizeExternalUrl } from '../../utils/urlUtils';
import { safeLocalStorageSet } from '../../utils/safeStorage';
import { useBackHandler } from '../../utils/backStack';

export interface ProfileThreeLineSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings?: () => void;
  onOpenAccountCenter?: () => void;
  onOpenYourActivity: () => void;
  onOpenArchive: () => void;
  onOpenQrCode: () => void;
  onOpenSaved: () => void;
  onOpenCloseFriends: () => void;
  onOpenFavorites: () => void;
  onOpenDiscoverPeople: () => void;
  onOpenTwoFactor: () => void;
  onOpenDataStorage: () => void;
  onOpenPayments: () => void;
  onOpenBoostOrders?: () => void;
  onOpenCreatorTools: () => void;
  onOpenHelpCenter: () => void;
  onOpenReport?: () => void;
  onOpenPrivacySection?: (section: PrivacySectionType) => void;
  onOpenLive?: () => void;
  onOpenShop?: () => void;
  onOpenSwitchAccounts: () => void;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onOpenLogoutConfirm: (isAll?: boolean) => void;
}

const SheetSwitch: React.FC<{
  checked: boolean;
  onChange: (val: boolean) => void;
  accent?: 'mono' | 'amber';
  label: string;
}> = ({ checked, onChange, accent = 'mono', label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`w-9 h-5 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
      checked
        ? accent === 'amber'
          ? 'bg-amber-500'
          : 'bg-neutral-950 dark:bg-white'
        : 'bg-neutral-300 dark:bg-neutral-700'
    }`}
  >
    <span
      className={`block w-4 h-4 rounded-full shadow-xs transition-transform ${
        checked
          ? accent === 'amber'
            ? 'translate-x-4 bg-white'
            : 'translate-x-4 bg-white dark:bg-black'
          : 'translate-x-0 bg-white'
      }`}
    />
  </button>
);

export const ProfileThreeLineSheet: React.FC<ProfileThreeLineSheetProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  onOpenYourActivity,
  onOpenArchive,
  onOpenQrCode,
  onOpenSaved,
  onOpenCloseFriends,
  onOpenFavorites,
  onOpenDiscoverPeople,
  onOpenTwoFactor,
  onOpenDataStorage,
  onOpenPayments,
  onOpenBoostOrders,
  onOpenCreatorTools,
  onOpenHelpCenter,
  onOpenLive,
  onOpenShop,
  onOpenSwitchAccounts,
  onOpenLogin,
  onOpenLogoutConfirm,
}) => {
  const { currentUser, updateUserProfile, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openAdminPanel, goldCrownRequests, platformSettings } = useAdmin();

  const [searchQuery, setSearchQuery] = useState('');
  const [isPrivateAccount, setIsPrivateAccount] = useState(currentUser?.isPrivate || false);
  const [isPrivateFollow, setIsPrivateFollow] = useState(currentUser?.isPrivateFollow || false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof currentUser?.preferences?.notificationsEnabled === 'boolean') {
      return currentUser.preferences.notificationsEnabled;
    }
    return localStorage.getItem('social_city_notifications_enabled') !== 'false';
  });

  const [privacySection, setPrivacySection] = useState<PrivacySectionType | null>(null);
  const [showAccountCenter, setShowAccountCenter] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const hasLocalSubScreen = Boolean(showAccountCenter || privacySection || showReportModal);
  useBackHandler(isOpen && hasLocalSubScreen, () => {
    if (showAccountCenter) { setShowAccountCenter(false); return; }
    if (privacySection) { setPrivacySection(null); return; }
    if (showReportModal) { setShowReportModal(false); }
  });

  React.useEffect(() => {
    if (currentUser) {
      setIsPrivateAccount(currentUser.isPrivate || false);
      setIsPrivateFollow(currentUser.isPrivateFollow || false);
      if (typeof currentUser.preferences?.notificationsEnabled === 'boolean') {
        setNotificationsEnabled(currentUser.preferences.notificationsEnabled);
      }
    }
  }, [currentUser]);

  const isAuthorizedAdmin = isAdmin;
  const pendingCrownRequests = isAuthorizedAdmin
    ? goldCrownRequests.filter(r => r.status === 'pending').length
    : 0;

  const handleTogglePrivate = async (val: boolean) => {
    setSheetError(null);
    const prev = isPrivateAccount;
    setIsPrivateAccount(val);
    try {
      await updateUserProfile({ isPrivate: val });
    } catch (err: any) {
      setIsPrivateAccount(prev);
      setSheetError(err?.message || 'প্রাইভেসি সেটিংস আপডেট করা যায়নি।');
    }
  };

  const handleTogglePrivateFollow = async (val: boolean) => {
    setSheetError(null);
    const prev = isPrivateFollow;
    setIsPrivateFollow(val);
    try {
      await updateUserProfile({ isPrivateFollow: val });
    } catch (err: any) {
      setIsPrivateFollow(prev);
      setSheetError(err?.message || 'প্রাইভেট ফলো সেটিংস আপডেট করা যায়নি।');
    }
  };

  const handleToggleNotifications = async (val: boolean) => {
    setSheetError(null);
    const prev = notificationsEnabled;
    setNotificationsEnabled(val);
    safeLocalStorageSet('social_city_notifications_enabled', String(val));
    try {
      await updateUserProfile({
        preferences: {
          ...(currentUser?.preferences || {}),
          notificationsEnabled: val,
        },
      });
    } catch (err: any) {
      setNotificationsEnabled(prev);
      safeLocalStorageSet('social_city_notifications_enabled', String(prev));
      setSheetError(err?.message || 'নোটিফিকেশন সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const matchesSearch = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  if (!isOpen || !currentUser) return null;

  return (
    <>
      <AnimatePresence>
        <div
          id="profile-three-line-backdrop"
          className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/65 backdrop-blur-xs select-none"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 cursor-pointer"
          />

          <motion.div
            id="profile-three-line-sheet"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="w-full md:max-w-[440px] bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 h-full md:border-l border-neutral-200 dark:border-neutral-800 z-10 flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Pure B&W Top Bar */}
            <div className="h-12 px-3.5 bg-white dark:bg-black text-neutral-950 dark:text-white border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[38px] min-h-[38px] -ml-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                  aria-label="Back"
                >
                  <ArrowLeft size={20} />
                </button>
                <span className="font-bold text-sm tracking-tight">
                  Settings and activity
                </span>
              </div>
              <div className="flex items-center space-x-1">
                <button
                  id="sheet-theme-toggle-btn"
                  onClick={toggleTheme}
                  title="Toggle Theme"
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-700 dark:text-neutral-200 transition-colors active:scale-95 cursor-pointer"
                  aria-label="Toggle Theme"
                >
                  {theme === 'dark' ? (
                    <Sun size={16} className="text-amber-400" />
                  ) : (
                    <Moon size={16} className="text-neutral-700" />
                  )}
                </button>
                <button
                  id="sheet-close-btn"
                  onClick={onClose}
                  className="hidden md:flex p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white active:scale-95 transition-all cursor-pointer"
                  aria-label="Close Menu"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Scrollable Flat List Body */}
            <div className="flex-1 overflow-y-auto no-scrollbar pb-14 divide-y divide-neutral-100 dark:divide-neutral-900">
              {sheetError && (
                <div className="mx-3.5 mt-2.5 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center justify-between">
                  <span>{sheetError}</span>
                  <button type="button" onClick={() => setSheetError(null)} className="ml-2 font-bold cursor-pointer">
                    ✕
                  </button>
                </div>
              )}
              {/* Compact Profile Strip & Search */}
              <div className="px-3.5 py-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <Avatar
                      src={currentUser.photoURL}
                      alt={currentUser.username}
                      size="sm"
                      hasGoldCrown={currentUser.hasGoldCrown}
                    />
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center space-x-1">
                        <span className="font-bold text-xs tracking-tight truncate max-w-[170px] text-neutral-900 dark:text-white">
                          @{currentUser.username}
                        </span>
                        {currentUser.isVerified && <VerifiedBadge size={12} />}
                        {currentUser.hasGoldCrown && <GoldCrownBadge size={12} />}
                      </div>
                      <span className="text-[10px] text-neutral-400 truncate max-w-[170px]">
                        {currentUser.displayName || 'Member'}
                      </span>
                    </div>
                  </div>
                  {isAuthorizedAdmin && (
                    <span className="text-[10px] font-bold text-amber-500 flex items-center space-x-1 shrink-0">
                      <Crown size={12} />
                      <span>Admin</span>
                    </span>
                  )}
                </div>

                {/* Quick Search */}
                <div className="relative flex items-center">
                  <Search size={14} className="absolute left-3 text-neutral-400" />
                  <input
                    type="text"
                    placeholder="Search settings"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl pl-8.5 pr-7 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-700"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 text-xs p-1"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* 1. ADMIN SUITE (STRICTLY FOR AUTHORIZED ADMINS ONLY) */}
              {isAuthorizedAdmin && matchesSearch('admin suite control panel crown users all management অল ম্যানেজমেন্ট') && (
                <div id="admin-suite-section" className="px-3.5 py-2.5 space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500 block">
                    Admin Control
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      id="open-admin-suite-btn"
                      onClick={() => {
                        onClose();
                        openAdminPanel('/admin/dashboard');
                      }}
                      className="py-2 px-2.5 rounded-xl bg-amber-500 text-black hover:bg-amber-400 flex items-center justify-center space-x-1.5 text-[11px] font-extrabold transition-all active:scale-95"
                    >
                      <Crown size={14} className="stroke-[2.3] shrink-0" />
                      <span className="truncate">এডমিন প্যানেল</span>
                      {pendingCrownRequests > 0 && (
                        <span className="px-1 rounded-full bg-black text-amber-400 text-[9px] font-black shrink-0">
                          {pendingCrownRequests}
                        </span>
                      )}
                    </button>

                    <button
                      id="open-admin-all-management-btn"
                      onClick={() => {
                        onClose();
                        openAdminPanel('/admin/all-user-management');
                      }}
                      className="py-2 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-600 dark:text-amber-300 flex items-center justify-center space-x-1.5 text-[11px] font-extrabold transition-all active:scale-95"
                    >
                      <Users size={14} className="stroke-[2.2] shrink-0" />
                      <span className="truncate">অল ম্যানেজমেন্ট</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 2. YOUR ACCOUNT */}
              {matchesSearch('accounts center settings privacy password security personal 2fa') && (
                <div className="py-1.5">
                  <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                    Your account
                  </span>

                  <button
                    id="menu-accounts-center-btn"
                    onClick={() => setShowAccountCenter(true)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <UserCog size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold block">Accounts Center</span>
                        <span className="text-[10px] text-neutral-400 block truncate">
                          Password, security, personal details
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400 shrink-0" />
                  </button>

                  {onOpenSettings && (
                    <button
                      id="menu-full-settings-btn"
                      onClick={() => {
                        onClose();
                        onOpenSettings();
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Settings size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                        <span className="text-xs font-semibold">Settings and privacy</span>
                      </div>
                      <ChevronRight size={15} className="text-neutral-400" />
                    </button>
                  )}

                  <button
                    id="menu-two-factor-btn"
                    onClick={() => {
                      onClose();
                      onOpenTwoFactor();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Shield size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Two-factor authentication</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                </div>
              )}

              {/* 3. HOW YOU USE SOCIAL CITY */}
              <div className="py-1.5">
                <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                  How you use Social City
                </span>

                {matchesSearch('saved bookmarks collections posts') && (
                  <button
                    id="menu-saved-btn"
                    onClick={() => {
                      onClose();
                      onOpenSaved();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Bookmark size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Saved</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('archive stories posts live') && (
                  <button
                    id="menu-archive-btn"
                    onClick={() => {
                      onClose();
                      onOpenArchive();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Archive size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Archive</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('your activity likes comments history time interactions') && (
                  <button
                    id="menu-activity-btn"
                    onClick={() => {
                      onClose();
                      onOpenYourActivity();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Activity size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Your activity</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('notifications push sound alerts') && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <Bell size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Notifications</span>
                    </div>
                    <SheetSwitch
                      checked={notificationsEnabled}
                      onChange={handleToggleNotifications}
                      label="Notifications"
                    />
                  </div>
                )}

                {matchesSearch('favorites starred priority posts feed') && (
                  <button
                    id="menu-favorites-btn"
                    onClick={() => {
                      onClose();
                      onOpenFavorites();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Star size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Favorites</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('discover people follow friends suggestions contacts') && (
                  <button
                    id="menu-discover-people-btn"
                    onClick={() => {
                      onClose();
                      onOpenDiscoverPeople();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <UserPlus size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Discover people</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('qr code share profile link') && (
                  <button
                    id="menu-qrcode-btn"
                    onClick={() => {
                      onClose();
                      onOpenQrCode();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <QrCode size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">QR code</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}
              </div>

              {/* 4. WHO CAN SEE YOUR CONTENT */}
              <div className="py-1.5">
                <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                  Who can see your content
                </span>

                {matchesSearch('private account privacy lock photos followers') && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center space-x-3 min-w-0 pr-2">
                      <Lock size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold block">Private account</span>
                        <span className="text-[10px] text-neutral-400 block truncate">
                          Only followers can see photos & videos
                        </span>
                      </div>
                    </div>
                    <SheetSwitch
                      checked={isPrivateAccount}
                      onChange={handleTogglePrivate}
                      label="Private account"
                    />
                  </div>
                )}

                {matchesSearch('private follow privacy lock followers following প্রাইভেট ফলো') && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between">
                    <div className="flex items-center space-x-3 min-w-0 pr-2">
                      <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-xs font-semibold block">প্রাইভেট ফলো (Private Follow)</span>
                        <span className="text-[10px] text-neutral-400 block truncate">
                          ফলোয়ার ও ফলোয়িং তালিকা গোপন রাখা
                        </span>
                      </div>
                    </div>
                    <SheetSwitch
                      checked={isPrivateFollow}
                      onChange={handleTogglePrivateFollow}
                      accent="amber"
                      label="Private Follow"
                    />
                  </div>
                )}

                {matchesSearch('close friends stories list green') && (
                  <button
                    id="menu-close-friends-btn"
                    onClick={() => {
                      onClose();
                      onOpenCloseFriends();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Users size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Close Friends</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('blocked accounts users ban blacklist') && (
                  <button
                    onClick={() => setPrivacySection('blocked')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <UserX size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Blocked</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}
              </div>

              {/* 5. HOW OTHERS CAN INTERACT WITH YOU */}
              <div className="py-1.5">
                <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                  How others can interact with you
                </span>

                {matchesSearch('messages direct message requests chat') && (
                  <button
                    onClick={() => setPrivacySection('messages')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Send size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Messages and story replies</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('mentions tags caption story allow') && (
                  <button
                    onClick={() => setPrivacySection('mentions')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <AtSign size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Tags and mentions</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('comments controls allow replies filtering') && (
                  <button
                    onClick={() => setPrivacySection('comments')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <MessageSquare size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Comments</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('hidden words offensive comments filtering spam') && (
                  <button
                    onClick={() => setPrivacySection('hidden_words')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Hidden Words</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('restricted accounts protection safe') && (
                  <button
                    onClick={() => setPrivacySection('restricted')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Shield size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Restricted</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('activity status online green dot last active') && (
                  <button
                    onClick={() => setPrivacySection('activity_status')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Activity size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Activity status</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}
              </div>

              {/* 6. YOUR APP AND MEDIA & CREATORS */}
              <div className="py-1.5">
                <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                  App, media & creators
                </span>

                {matchesSearch('dark theme light mode display appearance') && (
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      {theme === 'dark' ? (
                        <Moon size={18} className="text-neutral-300 stroke-[1.7]" />
                      ) : (
                        <Sun size={18} className="text-neutral-700 stroke-[1.7]" />
                      )}
                      <span className="text-xs font-semibold">Theme</span>
                    </div>
                    <span className="text-xs text-neutral-400 capitalize">{theme}</span>
                  </button>
                )}

                {matchesSearch('data usage media quality storage cellular high resolution upload') && (
                  <button
                    id="menu-data-storage-btn"
                    onClick={() => {
                      onClose();
                      onOpenDataStorage();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Smartphone size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Data usage and media quality</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('gold crown vip creator tools verification premium badge') && (
                  <button
                    id="menu-creator-tools-btn"
                    onClick={() => {
                      onClose();
                      onOpenCreatorTools();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Crown size={18} className="text-amber-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Creator tools (Gold Crown)</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('orders and payments billing transactions bkash nagad rocket') && (
                  <button
                    id="menu-payments-btn"
                    onClick={() => {
                      onClose();
                      onOpenPayments();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <CreditCard size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Orders and payments</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {onOpenBoostOrders &&
                  matchesSearch('boost promote orders likes followers saves reposts bkash nagad rocket') && (
                    <button
                      id="menu-boost-orders-btn"
                      onClick={() => {
                        onClose();
                        onOpenBoostOrders();
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <TrendingUp size={18} className="text-amber-500 stroke-[1.8]" />
                        <span className="text-xs font-semibold">My Boost Orders</span>
                      </div>
                      <ChevronRight size={15} className="text-neutral-400" />
                    </button>
                  )}

                {(onOpenLive || onOpenShop) && matchesSearch('live studio shop market products broadcast stream') && (
                  <>
                    {onOpenLive && (
                      <button
                        id="menu-shortcut-live-btn"
                        onClick={() => {
                          onClose();
                          onOpenLive();
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <Radio size={18} className="text-rose-500 stroke-[1.8]" />
                          <span className="text-xs font-semibold">Live Studio</span>
                        </div>
                        <ChevronRight size={15} className="text-neutral-400" />
                      </button>
                    )}

                    {onOpenShop && (
                      <button
                        id="menu-shortcut-shop-btn"
                        onClick={() => {
                          onClose();
                          onOpenShop();
                        }}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <ShoppingBag size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                          <span className="text-xs font-semibold">Shop & Market</span>
                        </div>
                        <ChevronRight size={15} className="text-neutral-400" />
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* 7. MORE INFO & SUPPORT */}
              <div className="py-1.5">
                <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                  More info and support
                </span>

                {matchesSearch('help center support faq guides supervision') && (
                  <button
                    id="menu-help-center-btn"
                    onClick={() => {
                      onClose();
                      onOpenHelpCenter();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <HelpCircle size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Help</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('report a problem bug issue safety') && (
                  <button
                    id="menu-report-problem-btn"
                    onClick={() => setShowReportModal(true)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-3">
                      <Flag size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                      <span className="text-xs font-semibold">Report a problem</span>
                    </div>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>
                )}

                {matchesSearch('official youtube telegram whatsapp community social channels') && (() => {
                  const safeYoutubeUrl = sanitizeExternalUrl(platformSettings.youtubeUrl) || 'https://youtube.com/@AiSSYMON';
                  const safeTelegramUrl = sanitizeExternalUrl(platformSettings.telegramUrl) || 'https://t.me/aissocialcity';
                  const safeWhatsappUrl = sanitizeExternalUrl(platformSettings.whatsappUrl) || 'https://wa.me/8801700000000';
                  return (
                    <>
                      <a
                        id="link-official-youtube"
                        href={safeYoutubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <Youtube size={18} className="text-red-500 stroke-[1.7]" />
                          <span className="text-xs font-semibold">Official YouTube</span>
                        </div>
                        <ExternalLink size={13} className="text-neutral-400" />
                      </a>

                      <a
                        id="link-official-telegram"
                        href={safeTelegramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <Send size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                          <span className="text-xs font-semibold">Telegram Community</span>
                        </div>
                        <ExternalLink size={13} className="text-neutral-400" />
                      </a>

                      <a
                        id="link-official-whatsapp"
                        href={safeWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <MessageCircle size={18} className="text-emerald-500 stroke-[1.7]" />
                          <span className="text-xs font-semibold">WhatsApp Support</span>
                        </div>
                        <ExternalLink size={13} className="text-neutral-400" />
                      </a>
                    </>
                  );
                })()}
              </div>

              {/* 8. LOGIN */}
              {matchesSearch('login logout switch accounts sign out session') && (
                <div className="py-1.5">
                  <span className="px-3.5 py-1 text-[11px] font-semibold text-neutral-500 block">
                    Login
                  </span>

                  <button
                    id="menu-switch-accounts-btn"
                    onClick={() => {
                      onClose();
                      onOpenSwitchAccounts();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors text-neutral-950 dark:text-white cursor-pointer"
                  >
                    <span className="text-xs font-semibold">Switch accounts</span>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>

                  <button
                    id="menu-add-account-btn"
                    onClick={() => {
                      onClose();
                      onOpenLogin();
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 text-left transition-colors text-neutral-950 dark:text-white cursor-pointer"
                  >
                    <span className="text-xs font-semibold">Add account</span>
                    <ChevronRight size={15} className="text-neutral-400" />
                  </button>

                  <button
                    id="menu-logout-btn"
                    onClick={() => {
                      onClose();
                      onOpenLogoutConfirm(false);
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center space-x-2 hover:bg-rose-500/10 text-left transition-colors text-rose-500"
                  >
                    <LogOut size={16} className="stroke-[1.8]" />
                    <span className="text-xs font-semibold">Log out @{currentUser.username}</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </AnimatePresence>

      {/* Embedded Sub-Modals */}
      {showAccountCenter && (
        <AccountCenterModal
          isOpen={showAccountCenter}
          onClose={() => setShowAccountCenter(false)}
          onOpenTwoFactor={() => {
            setShowAccountCenter(false);
            onClose();
            onOpenTwoFactor();
          }}
          onOpenPayments={() => {
            setShowAccountCenter(false);
            onClose();
            onOpenPayments();
          }}
        />
      )}

      {privacySection && (
        <PrivacyDetailModal
          isOpen={!!privacySection}
          section={privacySection}
          onClose={() => setPrivacySection(null)}
        />
      )}

      {showReportModal && (
        <ReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          targetId={currentUser.uid}
          targetType="user"
          targetAuthorUsername={currentUser.username}
          targetContentSummary="Feedback / Bug Report from Settings"
        />
      )}
    </>
  );
};
