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
  ShieldCheck, 
  UserPlus, 
  LogOut, 
  X, 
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
  Key,
  Shield,
  EyeOff,
  MessageSquare,
  AtSign,
  UserX,
  Flag,
  Bell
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
  onOpenLive,
  onOpenShop,
  onOpenSwitchAccounts,
  onOpenLogin,
  onOpenSignup,
  onOpenLogoutConfirm,
}) => {
  const { currentUser, updateUserProfile, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openAdminPanel, goldCrownRequests, platformSettings } = useAdmin();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [isPrivateAccount, setIsPrivateAccount] = useState(currentUser?.isPrivate || false);
  const [isPrivateFollow, setIsPrivateFollow] = useState(currentUser?.isPrivateFollow || false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  // Sub-modal states to ensure 100% of all functions work directly inside the menu
  const [privacySection, setPrivacySection] = useState<PrivacySectionType | null>(null);
  const [showAccountCenter, setShowAccountCenter] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);

  React.useEffect(() => {
    if (currentUser) {
      setIsPrivateAccount(currentUser.isPrivate || false);
      setIsPrivateFollow(currentUser.isPrivateFollow || false);
    }
  }, [currentUser]);

  // STRICT ADMIN CHECK: Standard users will NEVER have admin options rendered unless assigned in database!
  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = isAdmin || ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  const pendingCrownRequests = goldCrownRequests.filter(r => r.status === 'pending').length;

  const handleTogglePrivate = async (val: boolean) => {
    setIsPrivateAccount(val);
    await updateUserProfile({ isPrivate: val });
  };

  const handleTogglePrivateFollow = async (val: boolean) => {
    setIsPrivateFollow(val);
    await updateUserProfile({ isPrivateFollow: val });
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
            className="w-full max-w-[340px] sm:max-w-[380px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 h-full border-l border-neutral-200 dark:border-neutral-800 p-4 pb-14 z-10 flex flex-col space-y-3.5 shadow-2xl overflow-y-auto no-scrollbar"
          >
            {/* Top Bar with Title and Close (X) */}
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2">
                <span className="font-extrabold text-sm tracking-tight text-neutral-900 dark:text-white">
                  Settings and activity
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
            <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800/80 px-1">
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={currentUser.photoURL}
                  alt={currentUser.username}
                  size="sm"
                  hasGoldCrown={currentUser.hasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center space-x-1 flex-wrap">
                    <span className="font-bold text-xs tracking-tight truncate max-w-[130px]">@{currentUser.username}</span>
                    {currentUser.isVerified && <VerifiedBadge size={13} />}
                    {currentUser.hasGoldCrown && <GoldCrownBadge size={13} />}
                  </div>
                  <span className={`text-[10px] truncate max-w-[130px] ${isAuthorizedAdmin ? 'text-amber-500 font-bold' : 'text-neutral-400'}`}>
                    {isAuthorizedAdmin ? 'Administrator' : (currentUser.displayName || 'Member')}
                  </span>
                </div>
              </div>

              {/* Quick Theme Switcher */}
              <button
                id="sheet-theme-toggle-btn"
                onClick={toggleTheme}
                title="Toggle Theme"
                className="px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 transition-colors flex items-center space-x-1.5 text-[11px] font-bold shrink-0"
              >
                {theme === 'dark' ? <Moon size={14} className="text-sky-400" /> : <Sun size={14} className="text-amber-500" />}
                <span className="capitalize">{theme}</span>
              </button>
            </div>

            {/* Quick Instant Search in Settings */}
            <div className="relative flex items-center">
              <Search size={14} className="absolute left-3 text-neutral-400" />
              <input
                type="text"
                placeholder="Search settings..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-neutral-100 dark:bg-neutral-800/80 rounded-xl pl-8.5 pr-7 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1.5 focus:ring-sky-500 border border-neutral-200/60 dark:border-neutral-700/60"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="absolute right-2.5 text-neutral-400 text-xs">
                  ✕
                </button>
              )}
            </div>

            {/* 1. ADMIN SUITE (STRICTLY FOR AUTHORIZED ADMINS ONLY) */}
            {isAuthorizedAdmin && matchesSearch('admin suite control panel crown users all management অল ম্যানেজমেন্ট') && (
              <div id="admin-suite-section" className="rounded-2xl p-2 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-500/10 border border-amber-500/40 shadow-xs space-y-1.5">
                <button
                  id="open-admin-suite-btn"
                  onClick={() => {
                    onClose();
                    openAdminPanel('/admin/dashboard');
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/85 dark:bg-neutral-900/90 hover:bg-white dark:hover:bg-neutral-900 flex items-center justify-between text-left transition-all active:scale-98"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-gradient-to-tr from-amber-500 to-yellow-400 text-black shadow-xs shrink-0">
                      <Crown size={16} className="stroke-[2.5]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-black text-amber-700 dark:text-amber-300 truncate">
                          Admin Control Suite
                        </span>
                        {pendingCrownRequests > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-black text-[9px] font-black animate-pulse shrink-0">
                            {pendingCrownRequests}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                        ড্যাশবোর্ড, প্ল্যাটফর্ম সেটিংস ও অডিট
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-amber-500 shrink-0" />
                </button>

                <button
                  id="open-admin-all-management-btn"
                  onClick={() => {
                    onClose();
                    openAdminPanel('/admin/all-user-management');
                  }}
                  className="w-full p-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 flex items-center justify-between text-left transition-all active:scale-98"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-amber-500 text-black shadow-xs shrink-0">
                      <Users size={16} className="stroke-[2.5]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-black text-amber-800 dark:text-amber-300 truncate">
                        👥 অল ম্যানেজমেন্ট (All Management)
                      </span>
                      <span className="text-[10px] text-neutral-600 dark:text-neutral-400 truncate">
                        ইউজার কন্ট্রোল ও ফলোয়ার/লাইক সমন্বয়
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-amber-500 shrink-0" />
                </button>
              </div>
            )}

            {/* 2. META / AIS ACCOUNTS CENTER CARD */}
            {matchesSearch('accounts center meta password security personal 2fa') && (
              <div
                id="menu-accounts-center-btn"
                onClick={() => setShowAccountCenter(true)}
                className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-800 cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 transition-colors space-y-1.5 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-1.5">
                    <span className="font-extrabold text-[11px] tracking-wider uppercase text-sky-500">AiS SYMON</span>
                    <span className="text-[11px] font-bold text-neutral-400">• Accounts Center</span>
                  </div>
                  <ChevronRight size={15} className="text-neutral-400" />
                </div>
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-snug">
                  Password, security, 2-factor authentication & personal details.
                </p>
                <div className="flex items-center space-x-3 pt-0.5 text-[10px] text-neutral-400 font-medium">
                  <span className="flex items-center space-x-1">
                    <Key size={11} />
                    <span>Password & Security</span>
                  </span>
                  <span>•</span>
                  <span className="flex items-center space-x-1">
                    <ShieldCheck size={11} />
                    <span>Verification</span>
                  </span>
                </div>
              </div>
            )}

            {/* 3. HOW YOU USE AIS SYMON */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                How you use AiS SYMON
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Saved collections */}
                {matchesSearch('saved bookmarks collections posts') && (
                  <button
                    id="menu-saved-btn"
                    onClick={() => {
                      onClose();
                      onOpenSaved();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Bookmark size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Saved</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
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
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Archive size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Archive</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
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
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Activity size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Your activity</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Notifications toggle */}
                {matchesSearch('notifications push sound alerts') && (
                  <div className="p-2.5 px-3 flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <Bell size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Notifications</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={notificationsEnabled}
                      onChange={e => setNotificationsEnabled(e.target.checked)}
                      className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                    />
                  </div>
                )}

                {/* Favorites */}
                {matchesSearch('favorites starred priority posts feed') && (
                  <button
                    id="menu-favorites-btn"
                    onClick={() => {
                      onClose();
                      onOpenFavorites();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Star size={17} className="text-amber-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Favorites</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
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
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <UserPlus size={17} className="text-sky-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Discover people</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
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
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <QrCode size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">QR code</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 4. WHO CAN SEE YOUR CONTENT */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                Who can see your content
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Private Account */}
                {matchesSearch('private account privacy lock photos followers') && (
                  <div className="p-2.5 px-3 flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <Lock size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold">Private account</span>
                        <span className="text-[10px] text-neutral-400">Only followers can see photos & videos</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPrivateAccount}
                      onChange={e => handleTogglePrivate(e.target.checked)}
                      className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer ml-2"
                    />
                  </div>
                )}

                {/* Private Follow (প্রাইভেট ফলো) */}
                {matchesSearch('private follow privacy lock followers following প্রাইভেট ফলো') && (
                  <div className="p-2.5 px-3 flex items-center justify-between bg-amber-500/5 dark:bg-amber-500/10">
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <EyeOff size={17} className="text-amber-500 shrink-0" />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                            প্রাইভেট ফলো (Private Follow)
                          </span>
                          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-extrabold">
                            নতুন
                          </span>
                        </div>
                        <span className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-tight mt-0.5 truncate max-w-[220px]">
                          ফলোয়ার ও ফলোয়িং তালিকা অন্যদের থেকে গোপন রাখা
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPrivateFollow}
                      onChange={e => handleTogglePrivateFollow(e.target.checked)}
                      className="w-4 h-4 accent-amber-500 rounded-md cursor-pointer shrink-0 ml-2"
                    />
                  </div>
                )}

                {/* Close Friends */}
                {matchesSearch('close friends stories list green') && (
                  <button
                    id="menu-close-friends-btn"
                    onClick={() => {
                      onClose();
                      onOpenCloseFriends();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Users size={17} className="text-emerald-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Close Friends</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Blocked Accounts */}
                {matchesSearch('blocked accounts users ban blacklist') && (
                  <button
                    onClick={() => setPrivacySection('blocked')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <UserX size={17} className="text-rose-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Blocked accounts</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 5. HOW OTHERS CAN INTERACT WITH YOU */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                How others can interact with you
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Hidden Words */}
                {matchesSearch('hidden words offensive comments filtering spam') && (
                  <button
                    onClick={() => setPrivacySection('hidden_words')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <EyeOff size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Hidden Words</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Comments */}
                {matchesSearch('comments controls allow replies filtering') && (
                  <button
                    onClick={() => setPrivacySection('comments')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <MessageSquare size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Comments</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Mentions & Tags */}
                {matchesSearch('mentions tags caption story allow') && (
                  <button
                    onClick={() => setPrivacySection('mentions')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <AtSign size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Tags and mentions</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Restricted Accounts */}
                {matchesSearch('restricted accounts protection safe') && (
                  <button
                    onClick={() => setPrivacySection('restricted')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Shield size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Restricted accounts</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Activity Status */}
                {matchesSearch('activity status online green dot last active') && (
                  <button
                    onClick={() => setPrivacySection('activity_status')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Activity size={17} className="text-emerald-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Activity status</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Messages & Direct Requests */}
                {matchesSearch('messages direct message requests chat') && (
                  <button
                    onClick={() => setPrivacySection('messages')}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Send size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Messages and story replies</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 6. YOUR APP AND MEDIA */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                Your app and media
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Dark Theme Row */}
                {matchesSearch('dark theme light mode display appearance') && (
                  <div
                    onClick={toggleTheme}
                    className="p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      {theme === 'dark' ? <Moon size={17} className="text-sky-400 stroke-[1.8]" /> : <Sun size={17} className="text-amber-500 stroke-[1.8]" />}
                      <span className="text-xs font-semibold">Dark theme</span>
                    </div>
                    <span className="text-xs font-bold text-sky-500 capitalize">{theme}</span>
                  </div>
                )}

                {/* Data Usage & Media Quality */}
                {matchesSearch('data usage media quality storage cellular high resolution upload') && (
                  <button
                    id="menu-data-storage-btn"
                    onClick={() => {
                      onClose();
                      onOpenDataStorage();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Smartphone size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Data usage and media quality</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 7. FOR PROFESSIONALS & CREATORS */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                For professionals
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Gold Crown VIP & Creator Tools */}
                {matchesSearch('gold crown vip creator tools verification premium badge') && (
                  <button
                    id="menu-creator-tools-btn"
                    onClick={() => {
                      onClose();
                      onOpenCreatorTools();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-amber-500/10 text-left transition-colors group"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <div className="p-1 rounded-lg bg-amber-500/20 text-amber-500 shrink-0">
                        <Crown size={16} className="fill-amber-500/30 stroke-[2]" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400 truncate">
                            Creator tools (Gold Crown VIP)
                          </span>
                          {currentUser.hasGoldCrown && (
                            <span className="px-1.5 py-0.2 rounded-md bg-amber-500 text-black text-[9px] font-black shrink-0">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-400 truncate">
                          {currentUser.hasGoldCrown ? 'সক্রিয় প্রিমিয়াম গোল্ডেন ক্রাউন' : 'বিকাশ/নগদ পেমেন্ট দিয়ে ভিআইপি ভেরিফিকেশন'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-amber-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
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
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <CreditCard size={17} className="text-emerald-500 stroke-[1.8]" />
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold">Orders and payments</span>
                        <span className="text-[10px] text-neutral-400">bKash, Nagad & VIP billing</span>
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 8. MORE INFO AND SUPPORT */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                More info and support
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                {/* Help Center */}
                {matchesSearch('help center support faq guides supervision') && (
                  <button
                    id="menu-help-center-btn"
                    onClick={() => {
                      onClose();
                      onOpenHelpCenter();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100/70 dark:hover:bg-neutral-800/80 text-left transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <HelpCircle size={17} className="text-sky-500 stroke-[1.8]" />
                      <span className="text-xs font-semibold">Help Center</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>
                )}

                {/* Report a Problem */}
                {matchesSearch('report a problem bug issue safety') && (
                  <button
                    id="menu-report-problem-btn"
                    onClick={() => setShowReportModal(true)}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-rose-500/10 text-left transition-colors text-rose-500"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Flag size={17} className="stroke-[1.8]" />
                      <span className="text-xs font-semibold">Report a problem</span>
                    </div>
                    <ChevronRight size={14} className="text-rose-400" />
                  </button>
                )}
              </div>
            </div>

            {/* 9. EXPLORE HUB (Live, Shop) */}
            {(onOpenLive || onOpenShop) && matchesSearch('live studio shop market products broadcast stream') && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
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
                      className="p-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center space-x-1.5 transition-all active:scale-95 shadow-xs"
                    >
                      <Radio size={16} />
                      <span className="text-xs font-bold">Live Studio</span>
                    </button>
                  )}

                  {onOpenShop && (
                    <button
                      id="menu-shortcut-shop-btn"
                      onClick={() => {
                        onClose();
                        onOpenShop();
                      }}
                      className="p-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center space-x-1.5 transition-all active:scale-95 border border-emerald-500/20"
                    >
                      <ShoppingBag size={16} />
                      <span className="text-xs font-bold">Shop & Market</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 10. OFFICIAL COMMUNITY & SOCIAL LINKS */}
            {matchesSearch('official youtube telegram whatsapp community social channels') && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                  Official Community & Safety
                </span>
                <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                  {/* YouTube Channel */}
                  <a
                    id="link-official-youtube"
                    href={platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-red-500/10 text-left transition-colors group"
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="p-1 rounded-lg bg-red-500/15 text-red-500 group-hover:scale-105 transition-transform">
                        <Youtube size={15} />
                      </div>
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        Official YouTube
                      </span>
                    </div>
                    <ExternalLink size={13} className="text-red-500" />
                  </a>

                  {/* Telegram Channel */}
                  <a
                    id="link-official-telegram"
                    href={platformSettings.telegramUrl || 'https://t.me/AiSSYMON_Official'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-sky-500/10 text-left transition-colors group"
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="p-1 rounded-lg bg-sky-500/15 text-sky-400 group-hover:scale-105 transition-transform">
                        <Send size={14} />
                      </div>
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        Telegram Community
                      </span>
                    </div>
                    <ExternalLink size={13} className="text-sky-400" />
                  </a>

                  {/* WhatsApp Support */}
                  <a
                    id="link-official-whatsapp"
                    href={platformSettings.whatsappUrl || 'https://wa.me/8801700000000'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-emerald-500/10 text-left transition-colors group"
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="p-1 rounded-lg bg-emerald-500/15 text-emerald-500 group-hover:scale-105 transition-transform">
                        <MessageCircle size={15} />
                      </div>
                      <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        WhatsApp Support 24/7
                      </span>
                    </div>
                    <ExternalLink size={13} className="text-emerald-500" />
                  </a>
                </div>
              </div>
            )}

            {/* 11. ACCOUNT SWITCH & LOGOUT */}
            {matchesSearch('login logout switch accounts sign out session') && (
              <div className="space-y-1 pt-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 px-2 block">
                  Login & Session
                </span>
                <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-2xs">
                  {/* Switch Accounts */}
                  <button
                    id="menu-switch-accounts-btn"
                    onClick={() => {
                      onClose();
                      onOpenSwitchAccounts();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-sky-500/10 text-left transition-colors text-sky-600 dark:text-sky-400 font-semibold"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Users size={17} className="stroke-[1.8]" />
                      <span className="text-xs font-bold">Switch accounts</span>
                    </div>
                    <ChevronRight size={14} />
                  </button>

                  {/* Add Account */}
                  <button
                    id="menu-add-account-btn"
                    onClick={() => {
                      onClose();
                      onOpenLogin();
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-750 text-left transition-colors font-semibold"
                  >
                    <div className="flex items-center space-x-2.5">
                      <UserPlus size={17} className="stroke-[1.8] text-neutral-500" />
                      <span className="text-xs">Add account</span>
                    </div>
                    <ChevronRight size={14} className="text-neutral-400" />
                  </button>

                  {/* Log Out Current Account */}
                  <button
                    id="menu-logout-btn"
                    onClick={() => {
                      onClose();
                      onOpenLogoutConfirm(false);
                    }}
                    className="w-full p-2.5 px-3 flex items-center justify-between hover:bg-red-500/10 text-left transition-colors text-red-600 dark:text-red-400 font-bold"
                  >
                    <div className="flex items-center space-x-2.5">
                      <LogOut size={17} className="stroke-[1.8]" />
                      <span className="text-xs">Log out @{currentUser.username}</span>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </AnimatePresence>

      {/* Embedded Sub-Modals so that 100% of Settings & Privacy features work inside the menu */}
      {showAccountCenter && (
        <AccountCenterModal
          isOpen={showAccountCenter}
          onClose={() => setShowAccountCenter(false)}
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
