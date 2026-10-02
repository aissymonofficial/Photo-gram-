import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Settings, 
  Activity, 
  Archive, 
  QrCode, 
  Bookmark, 
  Users, 
  Star, 
  Crown, 
  ShieldCheck, 
  LogIn, 
  UserPlus, 
  LogOut, 
  X, 
  ChevronRight,
  Sun,
  Moon,
  Sparkles,
  HelpCircle,
  Lock,
  Smartphone,
  CreditCard,
  UserCheck,
  ExternalLink,
  Youtube,
  Send,
  MessageCircle,
  Radio,
  ShoppingBag,
  Search,
  Key,
  Shield,
  EyeOff,
  Sliders,
  MessageSquare,
  Tag,
  AtSign,
  Clock,
  FileText,
  UserX,
  VolumeX,
  Download,
  Flag,
  Info,
  Bell
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { PrivacySectionType } from './PrivacyDetailModal';

export interface ProfileThreeLineSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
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

export const ProfileThreeLineSheet: React.FC<ProfileThreeLineSheetProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  onOpenAccountCenter,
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
  onOpenCreatorTools,
  onOpenHelpCenter,
  onOpenReport,
  onOpenPrivacySection,
  onOpenLive,
  onOpenShop,
  onOpenSwitchAccounts,
  onOpenLogin,
  onOpenSignup,
  onOpenLogoutConfirm,
}) => {
  const { currentUser, updateUserProfile } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openAdminPanel, goldCrownRequests, platformSettings } = useAdmin();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [isPrivateAccount, setIsPrivateAccount] = useState(currentUser?.isPrivate || false);

  // STRICT ADMIN CHECK: Standard users will NEVER have admin options rendered unless assigned in database!
  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  const pendingCrownRequests = goldCrownRequests.filter(r => r.status === 'pending').length;

  const handleTogglePrivate = async (val: boolean) => {
    setIsPrivateAccount(val);
    await updateUserProfile({ isPrivate: val });
  };

  const matchesSearch = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  if (!isOpen || !currentUser) return null;

  return (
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
          className="w-full max-w-[340px] sm:max-w-[380px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 h-full border-l border-neutral-200 dark:border-neutral-800 p-4 pb-12 z-10 flex flex-col space-y-3.5 shadow-2xl overflow-y-auto no-scrollbar"
        >
          {/* Top Bar with Title and Close (X) */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
            <div className="flex items-center space-x-2">
              <span className="font-extrabold text-sm tracking-tight text-neutral-900 dark:text-white">
                Menu & Settings
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-white active:scale-95 transition-all"
              aria-label="Close Menu"
            >
              <X size={20} />
            </button>
          </div>

          {/* User Profile Mini Header */}
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800/80 px-1">
            <div className="flex items-center space-x-3">
              <Avatar
                src={currentUser.photoURL}
                alt={currentUser.username}
                size="md"
                hasGoldCrown={currentUser.hasGoldCrown}
              />
              <div className="flex flex-col">
                <div className="flex items-center space-x-1.5 flex-wrap">
                  <span className="font-extrabold text-sm tracking-tight">@{currentUser.username}</span>
                  {currentUser.isVerified && <VerifiedBadge size={14} />}
                  {currentUser.hasGoldCrown && <GoldCrownBadge size={14} />}
                </div>
                <div className="flex items-center space-x-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  <span className="truncate max-w-[140px]">{currentUser.displayName}</span>
                  <span>•</span>
                  <span className={isAuthorizedAdmin ? 'text-amber-500 font-bold' : 'text-neutral-400'}>
                    {isAuthorizedAdmin ? 'Administrator' : 'Member'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Theme Switcher */}
            <button
              id="sheet-theme-toggle-btn"
              onClick={toggleTheme}
              title="Toggle Theme"
              className="p-2 rounded-2xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 transition-colors flex items-center space-x-1.5 text-xs font-bold"
            >
              {theme === 'dark' ? <Moon size={15} className="text-sky-400" /> : <Sun size={15} className="text-amber-500" />}
              <span className="capitalize">{theme}</span>
            </button>
          </div>

          {/* Quick Instant Search in Menu */}
          <div className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-neutral-400" />
            <input
              type="text"
              placeholder="Search settings & menu..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-neutral-100 dark:bg-neutral-800/80 rounded-xl pl-8.5 pr-3.5 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 border border-neutral-200/60 dark:border-neutral-700/60"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="absolute right-3 text-neutral-400 text-xs">
                ✕
              </button>
            )}
          </div>

          {/* 1. ADMIN SUITE (STRICTLY FOR AUTHORIZED ADMINS ONLY) */}
          {isAuthorizedAdmin && matchesSearch('admin suite control panel crown users all management অল ম্যানেজমেন্ট') && (
            <div id="admin-suite-section" className="rounded-2xl p-2 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/10 border border-amber-500/40 shadow-xs space-y-2">
              <button
                id="open-admin-suite-btn"
                onClick={() => {
                  onClose();
                  openAdminPanel('/admin/dashboard');
                }}
                className="w-full p-2.5 rounded-xl bg-white/85 dark:bg-neutral-900/90 hover:bg-white dark:hover:bg-neutral-900 flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-black shadow-xs">
                    <Crown size={18} className="stroke-[2.5]" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-black text-amber-700 dark:text-amber-300">
                        AiS SYMON Admin Control Suite
                      </span>
                      {pendingCrownRequests > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[9px] font-black animate-pulse">
                          {pendingCrownRequests} New
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">
                      এডমিন ড্যাশবোর্ড, সিস্টেম সেটিংস ও অ্যানালিটিক্স
                    </span>
                  </div>
                </div>
                <div className="flex items-center space-x-1 text-amber-600 dark:text-amber-400 font-extrabold text-xs">
                  <span>ড্যাশবোর্ড</span>
                  <ChevronRight size={16} />
                </div>
              </button>

              {/* Direct All Management Link requested by Admin */}
              <button
                id="open-admin-all-management-btn"
                onClick={() => {
                  onClose();
                  openAdminPanel('/admin/all-user-management');
                }}
                className="w-full p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 flex items-center justify-between text-left transition-all active:scale-98"
              >
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-xl bg-amber-500 text-black shadow-xs">
                    <Users size={17} className="stroke-[2.5]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-black text-amber-800 dark:text-amber-300">
                      👥 অল ম্যানেজমেন্ট (All Management)
                    </span>
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-400 font-medium">
                      ইউজার তালিকা, কিবোর্ড থেকে ফলোয়ার/লাইক বৃদ্ধি ও একাউন্ট রিমুভ
                    </span>
                  </div>
                </div>
                <div className="flex items-center space-x-1 text-amber-600 dark:text-amber-400 font-extrabold text-xs">
                  <span>ওপেন</span>
                  <ChevronRight size={16} />
                </div>
              </button>
            </div>
          )}

          {/* 2. META / AIS ACCOUNTS CENTER */}
          {matchesSearch('accounts center meta password security personal info') && (
            <div
              id="menu-accounts-center-btn"
              onClick={() => {
                onClose();
                if (onOpenAccountCenter) onOpenAccountCenter();
                else onOpenSettings();
              }}
              className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-800 cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 transition-colors space-y-2 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="font-extrabold text-[11px] tracking-wider uppercase text-sky-500">AiS SYMON</span>
                  <span className="text-[11px] font-bold text-neutral-400">• Accounts Center</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Password, security, personal details, 2FA and verification.
              </p>
              <div className="flex items-center space-x-3 pt-0.5 text-[11px] text-neutral-400">
                <span className="flex items-center space-x-1">
                  <Key size={12} />
                  <span>Password & Security</span>
                </span>
                <span>•</span>
                <span className="flex items-center space-x-1">
                  <ShieldCheck size={12} />
                  <span>Personal Details</span>
                </span>
              </div>
            </div>
          )}

          {/* 3. CORE SETTINGS & ACTIVITY */}
          <div className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
              Settings & Activity
            </span>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {/* Settings and privacy */}
              {matchesSearch('settings and privacy full preferences') && (
                <button
                  id="menu-settings-btn"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Settings size={19} className="text-neutral-700 dark:text-neutral-200 stroke-[2]" />
                    <span className="text-xs font-bold">Settings and privacy</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Your activity */}
              {matchesSearch('your activity likes comments history time interactions') && (
                <button
                  id="menu-activity-btn"
                  onClick={() => {
                    onClose();
                    onOpenYourActivity();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Activity size={19} className="text-neutral-700 dark:text-neutral-200 stroke-[2]" />
                    <span className="text-xs font-semibold">Your activity</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Archive */}
              {matchesSearch('archive stories posts live') && (
                <button
                  id="menu-archive-btn"
                  onClick={() => {
                    onClose();
                    onOpenArchive();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Archive size={19} className="text-neutral-700 dark:text-neutral-200 stroke-[2]" />
                    <span className="text-xs font-semibold">Archive</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* QR Code */}
              {matchesSearch('qr code share profile link') && (
                <button
                  id="menu-qrcode-btn"
                  onClick={() => {
                    onClose();
                    onOpenQrCode();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <QrCode size={19} className="text-neutral-700 dark:text-neutral-200 stroke-[2]" />
                    <span className="text-xs font-semibold">QR code</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Saved collections */}
              {matchesSearch('saved bookmarks collections posts') && (
                <button
                  id="menu-saved-btn"
                  onClick={() => {
                    onClose();
                    onOpenSaved();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Bookmark size={19} className="text-neutral-700 dark:text-neutral-200 stroke-[2]" />
                    <span className="text-xs font-semibold">Saved collections</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Close Friends */}
              {matchesSearch('close friends stories list green') && (
                <button
                  id="menu-close-friends-btn"
                  onClick={() => {
                    onClose();
                    onOpenCloseFriends();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Users size={19} className="text-emerald-500 stroke-[2]" />
                    <span className="text-xs font-semibold">Close Friends</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Favorites */}
              {matchesSearch('favorites starred priority posts feed') && (
                <button
                  id="menu-favorites-btn"
                  onClick={() => {
                    onClose();
                    onOpenFavorites();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Star size={19} className="text-amber-500 stroke-[2]" />
                    <span className="text-xs font-semibold">Favorites</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Discover People */}
              {matchesSearch('discover people follow friends suggestions contacts') && (
                <button
                  id="menu-discover-people-btn"
                  onClick={() => {
                    onClose();
                    onOpenDiscoverPeople();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <UserPlus size={19} className="text-sky-500 stroke-[2]" />
                    <span className="text-xs font-semibold">Discover People</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}
            </div>
          </div>

          {/* 4. PRIVACY, INTERACTIONS & CONNECTIONS */}
          <div className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
              Privacy & Interactions
            </span>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {/* Private Account Direct Toggle */}
              {matchesSearch('private account privacy lock photos followers') && (
                <div className="p-3.5 flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <Lock size={18} className="text-neutral-700 dark:text-neutral-300" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Private account</span>
                      <span className="text-[10px] text-neutral-400">Only followers see your photos & videos</span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPrivateAccount}
                    onChange={e => handleTogglePrivate(e.target.checked)}
                    className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                  />
                </div>
              )}

              {/* Hidden Words */}
              {matchesSearch('hidden words offensive comments filtering spam') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('hidden_words');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Hidden Words</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Comments */}
              {matchesSearch('comments controls allow replies filtering') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('comments');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <MessageSquare size={18} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Comments</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Mentions */}
              {matchesSearch('mentions tag caption story allow') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('mentions');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <AtSign size={18} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Mentions & Tags</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Blocked Accounts */}
              {matchesSearch('blocked accounts users ban blacklist') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('blocked');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <UserX size={18} className="text-rose-500" />
                    <span className="text-xs font-semibold">Blocked accounts</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Restricted Accounts */}
              {matchesSearch('restricted accounts protection safe') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('restricted');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Shield size={18} className="text-neutral-700 dark:text-neutral-300" />
                    <span className="text-xs font-semibold">Restricted accounts</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Activity Status */}
              {matchesSearch('activity status online green dot last active') && onOpenPrivacySection && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPrivacySection('activity_status');
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Activity size={18} className="text-emerald-500" />
                    <span className="text-xs font-semibold">Activity Status</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}
            </div>
          </div>

          {/* 5. PREFERENCES, BILLING & VIP STUDIO */}
          <div className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
              Preferences, Billing & Security
            </span>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {/* Two-Factor Authentication (2FA) */}
              {matchesSearch('two factor authentication 2fa security password sms otp') && (
                <button
                  id="menu-2fa-btn"
                  onClick={() => {
                    onClose();
                    onOpenTwoFactor();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Lock size={19} className="text-blue-500 stroke-[2]" />
                    <span className="text-xs font-semibold">Two-factor authentication (2FA)</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Data Usage & Media Quality */}
              {matchesSearch('data usage media quality storage cellular high resolution upload') && (
                <button
                  id="menu-data-storage-btn"
                  onClick={() => {
                    onClose();
                    onOpenDataStorage();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Smartphone size={19} className="text-neutral-700 dark:text-neutral-300 stroke-[2]" />
                    <span className="text-xs font-semibold">Data usage and media quality</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Orders and Payments */}
              {matchesSearch('orders and payments billing transactions bkash nagad rocket') && (
                <button
                  id="menu-payments-btn"
                  onClick={() => {
                    onClose();
                    onOpenPayments();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <CreditCard size={19} className="text-emerald-500 stroke-[2]" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Orders and payments</span>
                      <span className="text-[10px] text-neutral-400">bKash, Nagad & VIP billing</span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Gold Crown VIP & Creator Tools */}
              {matchesSearch('gold crown vip creator tools verification premium badge') && (
                <button
                  id="menu-creator-tools-btn"
                  onClick={() => {
                    onClose();
                    onOpenCreatorTools();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-amber-500/10 text-left transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1 rounded-lg bg-amber-500/20 text-amber-500">
                      <Crown size={18} className="fill-amber-500/30 stroke-[2]" />
                    </div>
                    <div className="flex flex-col">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          Gold Crown VIP & Creator Studio
                        </span>
                        {currentUser.hasGoldCrown && (
                          <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-black text-[9px] font-black">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-400">
                        {currentUser.hasGoldCrown ? 'সক্রিয় প্রিমিয়াম গোল্ডেন প্রোফাইল' : 'বিকাশ/নগদ পেমেন্ট দিয়ে ভিআইপি গ্রহণ'}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-amber-500 group-hover:translate-x-0.5 transition-transform" />
                </button>
              )}

              {/* Supervision & Help Center */}
              {matchesSearch('supervision help center support faq guides') && (
                <button
                  id="menu-help-center-btn"
                  onClick={() => {
                    onClose();
                    onOpenHelpCenter();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <HelpCircle size={19} className="text-sky-500 stroke-[2]" />
                    <span className="text-xs font-semibold">Help Center & Support</span>
                  </div>
                  <ChevronRight size={16} className="text-neutral-400" />
                </button>
              )}

              {/* Report a Problem */}
              {matchesSearch('report a problem bug issue safety') && onOpenReport && (
                <button
                  id="menu-report-problem-btn"
                  onClick={() => {
                    onClose();
                    onOpenReport();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-rose-500/10 text-left transition-colors text-rose-500"
                >
                  <div className="flex items-center space-x-3">
                    <Flag size={18} />
                    <span className="text-xs font-semibold">Report a Problem</span>
                  </div>
                  <ChevronRight size={16} className="text-rose-400" />
                </button>
              )}
            </div>
          </div>

          {/* 6. EXPLORE HUB (Live, Shop) */}
          {(onOpenLive || onOpenShop) && matchesSearch('live studio shop market products broadcast stream') && (
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
                Explore Hub
              </span>
              <div className="grid grid-cols-2 gap-2">
                {onOpenLive && (
                  <button
                    id="menu-shortcut-live-btn"
                    onClick={() => {
                      onClose();
                      onOpenLive();
                    }}
                    className="p-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center space-x-2 transition-all active:scale-95 shadow-xs"
                  >
                    <Radio size={18} />
                    <span className="text-xs font-bold">((•)) Live Studio</span>
                  </button>
                )}

                {onOpenShop && (
                  <button
                    id="menu-shortcut-shop-btn"
                    onClick={() => {
                      onClose();
                      onOpenShop();
                    }}
                    className="p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center space-x-2 transition-all active:scale-95 border border-emerald-500/20"
                  >
                    <ShoppingBag size={18} />
                    <span className="text-xs font-bold">Shop & Market</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 7. OFFICIAL COMMUNITY & SOCIAL LINKS */}
          {matchesSearch('official youtube telegram whatsapp community social channels') && (
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
                Official Community & Safety
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
                {/* YouTube Channel */}
                <a
                  id="link-official-youtube"
                  href={platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full p-3 flex items-center justify-between hover:bg-red-500/10 text-left transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-red-500/15 text-red-500 group-hover:scale-105 transition-transform">
                      <Youtube size={17} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        Official YouTube
                      </span>
                      <span className="text-[10px] text-neutral-400">ভিডিও টিউটোরিয়াল ও ফিচার গাইড</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-red-500" />
                </a>

                {/* Telegram Channel */}
                <a
                  id="link-official-telegram"
                  href={platformSettings.telegramUrl || 'https://t.me/AiSSYMON_Official'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full p-3 flex items-center justify-between hover:bg-sky-500/10 text-left transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-sky-500/15 text-sky-400 group-hover:scale-105 transition-transform">
                      <Send size={15} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        Telegram Community
                      </span>
                      <span className="text-[10px] text-neutral-400">লাইভ আপডেট ও মেম্বার আড্ডা</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-sky-400" />
                </a>

                {/* WhatsApp Support */}
                <a
                  id="link-official-whatsapp"
                  href={platformSettings.whatsappUrl || 'https://wa.me/8801700000000'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full p-3 flex items-center justify-between hover:bg-emerald-500/10 text-left transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-emerald-500/15 text-emerald-500 group-hover:scale-105 transition-transform">
                      <MessageCircle size={16} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        WhatsApp Support 24/7
                      </span>
                      <span className="text-[10px] text-neutral-400">ডিরেক্ট পেমেন্ট ও সিকিউরিটি হেল্প</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-emerald-500" />
                </a>
              </div>
            </div>
          )}

          {/* 8. ACCOUNT SWITCH & LOGOUT */}
          {matchesSearch('login logout switch accounts sign out session') && (
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-2 block">
                Login & Session
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
                {/* Switch Accounts */}
                <button
                  id="menu-switch-accounts-btn"
                  onClick={() => {
                    onClose();
                    onOpenSwitchAccounts();
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-sky-500/10 text-left transition-colors text-sky-600 dark:text-sky-400 font-semibold"
                >
                  <div className="flex items-center space-x-3">
                    <Users size={18} />
                    <span className="text-xs font-bold">Switch accounts</span>
                  </div>
                  <ChevronRight size={16} />
                </button>

                {/* Log Out Current Account */}
                <button
                  id="menu-logout-btn"
                  onClick={() => {
                    onClose();
                    onOpenLogoutConfirm(false);
                  }}
                  className="w-full p-3.5 flex items-center justify-between hover:bg-red-500/10 text-left transition-colors text-red-600 dark:text-red-400 font-bold"
                >
                  <div className="flex items-center space-x-3">
                    <LogOut size={18} />
                    <span className="text-xs">Log out @{currentUser.username}</span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

