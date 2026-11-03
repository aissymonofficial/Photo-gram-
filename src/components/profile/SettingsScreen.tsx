import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Search,
  Moon, 
  Sun, 
  ShieldCheck, 
  Crown, 
  Lock, 
  Bell, 
  HelpCircle, 
  Info, 
  LogOut, 
  Users, 
  Check,
  Eye,
  Key,
  CreditCard,
  UserPlus,
  LogIn,
  ChevronRight,
  Activity,
  Archive,
  Bookmark,
  Star,
  Shield,
  Smartphone,
  Globe,
  MessageCircle,
  Tag,
  AtSign,
  Download,
  Share2,
  FileText,
  Sparkles,
  Sliders,
  Volume2,
  Youtube,
  Send,
  ExternalLink,
  ShieldAlert,
  Flag,
  UserX,
  VolumeX,
  MessageSquare,
  Radio,
  Clock,
  EyeOff
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallGuideModal } from '../common/PWAInstallButton';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { LoginModal } from '../auth/LoginModal';
import { SignupModal } from '../auth/SignupModal';
import { SwitchAccountModal } from '../auth/SwitchAccountModal';
import { LogoutConfirmModal } from '../auth/LogoutConfirmModal';
import { AccountCenterModal } from './AccountCenterModal';
import { YourActivityModal } from './YourActivityModal';
import { ArchiveModal } from './ArchiveModal';
import { CloseFriendsModal } from './CloseFriendsModal';
import { CreatorToolsModal } from './CreatorToolsModal';
import { HelpCenterModal } from './HelpCenterModal';
import { SavedPostsModal } from './SavedPostsModal';
import { PrivacyDetailModal, PrivacySectionType } from './PrivacyDetailModal';
import { ReportModal } from '../common/ReportModal';

interface SettingsScreenProps {
  onBack: () => void;
  onOpenTwoFactor?: () => void;
  onOpenDataStorage?: () => void;
  onOpenPayments?: () => void;
  onOpenFavorites?: () => void;
  onOpenDiscoverPeople?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ 
  onBack,
  onOpenTwoFactor,
  onOpenDataStorage,
  onOpenPayments,
  onOpenFavorites,
  onOpenDiscoverPeople
}) => {
  const { theme, toggleTheme } = useTheme();
  const { currentUser, allAccounts, switchUserAccount, updateUserProfile } = useAuth();
  const { platformSettings } = useAdmin();
  const { isInstalled, triggerInstall, isIOS } = usePWAInstall();
  
  const [searchQuery, setSearchQuery] = useState('');
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  // Toggles
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [isPrivateAccount, setIsPrivateAccount] = useState(currentUser?.isPrivate || false);
  const [isPrivateFollow, setIsPrivateFollow] = useState(currentUser?.isPrivateFollow || false);
  const [saveToArchive, setSaveToArchive] = useState(true);

  React.useEffect(() => {
    if (currentUser) {
      setIsPrivateAccount(currentUser.isPrivate || false);
      setIsPrivateFollow(currentUser.isPrivateFollow || false);
    }
  }, [currentUser]);

  // Modals state
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showSignupModal, setShowSignupModal] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLogoutAll, setIsLogoutAll] = useState(false);
  
  const [showAccountCenter, setShowAccountCenter] = useState(false);
  const [showYourActivity, setShowYourActivity] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showCloseFriends, setShowCloseFriends] = useState(false);
  const [showCreatorTools, setShowCreatorTools] = useState(false);
  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [privacySection, setPrivacySection] = useState<PrivacySectionType | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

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

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-y-auto no-scrollbar">
      {/* 1. Top Header */}
      <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center space-x-3 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
        <button
          onClick={onBack}
          className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
        >
          <ArrowLeft size={22} />
        </button>
        <span className="font-bold text-base">Settings and privacy</span>
      </div>

      {/* 2. Content */}
      <div className="p-4 space-y-5 pb-20">
        {/* Search Box */}
        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search settings..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl pl-9 pr-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-sky-500 border border-neutral-200/60 dark:border-neutral-800"
          />
        </div>

        {/* Meta / AiS Accounts Center Card */}
        {matchesSearch('accounts center meta password security personal') && (
          <div
            onClick={() => setShowAccountCenter(true)}
            className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200/70 dark:border-neutral-800 cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors space-y-2 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-[11px] tracking-wider uppercase text-sky-500">AiS SYMON</span>
                <span className="text-[11px] font-bold text-neutral-400">• Accounts Center</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Manage your connected accounts, personal details, password security, and 2-factor authentication.
            </p>

            <div className="flex items-center space-x-3 pt-1 text-[11px] text-neutral-400">
              <span className="flex items-center space-x-1">
                <Key size={12} />
                <span>Password & Security</span>
              </span>
              <span>•</span>
              <span className="flex items-center space-x-1">
                <ShieldCheck size={12} />
                <span>Verification</span>
              </span>
            </div>
          </div>
        )}

        {/* Section 1: Account Privacy & Private Follow */}
        {matchesSearch('account privacy private account follow private follow প্রাইভেট ফলো') && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
              Account privacy
            </label>
            <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {/* Private Account */}
              <div className="p-3.5 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Lock size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold">Private account</span>
                    <span className="text-[10px] text-neutral-400">When your account is private, only followers can see photos</span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={isPrivateAccount}
                  onChange={e => handleTogglePrivate(e.target.checked)}
                  className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
                />
              </div>

              {/* Private Follow (প্রাইভেট ফলো) */}
              <div className="p-3.5 flex items-center justify-between bg-amber-500/5 dark:bg-amber-500/10">
                <div className="flex items-center space-x-3">
                  <EyeOff size={18} className="text-amber-500 shrink-0" />
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                        প্রাইভেট ফলো (Private Follow)
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-extrabold tracking-wide">
                        নতুন
                      </span>
                    </div>
                    <span className="text-[10px] text-neutral-500 dark:text-neutral-400 leading-snug mt-0.5 max-w-[270px]">
                      এটি অন রাখলে আপনার ফলোয়ার ও ফলোয়িং তালিকায় অন্যরা ক্লিক করলেও দেখতে পাবে না। অফ রাখলে সবাই দেখতে পাবে।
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
            </div>
          </div>
        )}

        {/* Section 2: Interactions (Instagram Exact Match) */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
            Interactions
          </label>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Hidden Words */}
            {matchesSearch('hidden words offensive comments filtering') && (
              <div
                onClick={() => setPrivacySection('hidden_words')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Hidden Words</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Limits */}
            {matchesSearch('limits unwanted comments harassment') && (
              <div
                onClick={() => setPrivacySection('limits')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Sliders size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Limits</span>
                </div>
                <div className="flex items-center space-x-1 text-neutral-400 text-xs">
                  <span>Off</span>
                  <ChevronRight size={16} />
                </div>
              </div>
            )}

            {/* Comments */}
            {matchesSearch('comments allow controls filtering') && (
              <div
                onClick={() => setPrivacySection('comments')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <MessageSquare size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Comments</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Posts */}
            {matchesSearch('posts allow tag photos of you') && (
              <div
                onClick={() => setPrivacySection('posts')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Tag size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Posts</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Mentions */}
            {matchesSearch('mentions tag caption story') && (
              <div
                onClick={() => setPrivacySection('mentions')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <AtSign size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Mentions</span>
                </div>
                <div className="flex items-center space-x-1 text-neutral-400 text-xs">
                  <span>Everyone</span>
                  <ChevronRight size={16} />
                </div>
              </div>
            )}

            {/* Story */}
            {matchesSearch('story sharing archiving') && (
              <div
                onClick={() => setPrivacySection('story')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Clock size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Story</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Live */}
            {matchesSearch('live broadcasting video') && (
              <div
                onClick={() => setPrivacySection('live')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Radio size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Live</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Guides */}
            {matchesSearch('guides recommendations') && (
              <div
                onClick={() => setPrivacySection('guides')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <FileText size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Guides</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Activity Status */}
            {matchesSearch('activity status online indicator') && (
              <div
                onClick={() => setPrivacySection('activity_status')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Activity size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Activity Status</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Messages */}
            {matchesSearch('messages direct message requests chat') && (
              <div
                onClick={() => setPrivacySection('messages')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Send size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Messages</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Connections */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
            Connections
          </label>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Restricted accounts */}
            {matchesSearch('restricted accounts protection') && (
              <div
                onClick={() => setPrivacySection('restricted')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Shield size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Restricted accounts</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Blocked accounts */}
            {matchesSearch('blocked accounts user') && (
              <div
                onClick={() => setPrivacySection('blocked')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <UserX size={18} className="text-rose-500" />
                  <span className="text-xs font-semibold">Blocked accounts</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Muted accounts */}
            {matchesSearch('muted accounts stories posts') && (
              <div
                onClick={() => setPrivacySection('muted')}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <VolumeX size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Muted accounts</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Close Friends */}
            {matchesSearch('close friends special list') && (
              <div
                onClick={() => setShowCloseFriends(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Star size={18} className="text-emerald-500" />
                  <span className="text-xs font-semibold">Close Friends</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}
          </div>
        </div>

        {/* Section 4: How you use AiS SYMON */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
            How you use AiS SYMON
          </label>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Favorites */}
            {matchesSearch('favorites posts priority starred') && (
              <div
                onClick={onOpenFavorites}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Star size={18} className="text-amber-500" />
                  <span className="text-xs font-semibold">Favorites</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Saved */}
            {matchesSearch('saved bookmarks collections') && (
              <div
                onClick={() => setShowSavedModal(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Bookmark size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Saved</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Archive */}
            {matchesSearch('archive stories posts') && (
              <div
                onClick={() => setShowArchive(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Archive size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Archive</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Discover People */}
            {matchesSearch('discover people follow friends contacts') && (
              <div
                onClick={onOpenDiscoverPeople}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <UserPlus size={18} className="text-sky-500" />
                  <span className="text-xs font-semibold">Discover people</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Your Activity */}
            {matchesSearch('your activity likes comments history time') && (
              <div
                onClick={() => setShowYourActivity(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Activity size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Your activity</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Notifications */}
            {matchesSearch('notifications push sound') && (
              <div className="p-3.5 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Bell size={18} className="text-neutral-700 dark:text-neutral-300" />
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
          </div>
        </div>

        {/* Section 5: For professionals & Creator */}
        {matchesSearch('creator tools gold crown vip professional verification') && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
              For professionals
            </label>
            <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              <div
                onClick={() => setShowCreatorTools(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Crown size={18} className="text-amber-500 fill-amber-500/20" />
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Creator tools and controls (Gold Crown VIP)
                  </span>
                </div>
                <ChevronRight size={16} className="text-amber-500" />
              </div>
            </div>
          </div>
        )}

        {/* Section 6: Your app and media */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
            Your app and media
          </label>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Theme Toggle */}
            <div
              onClick={toggleTheme}
              className="p-3.5 flex items-center justify-between cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800/50 transition-colors"
            >
              <div className="flex items-center space-x-3">
                {theme === 'dark' ? <Moon size={18} className="text-sky-400" /> : <Sun size={18} className="text-amber-500" />}
                <span className="text-xs font-semibold">Dark theme</span>
              </div>
              <span className="text-xs font-bold text-sky-500 capitalize">{theme}</span>
            </div>

            {/* Install AiSGRAM PWA Option */}
            {!isInstalled && matchesSearch('install app aisgram photogram download home screen pwa android') && (
              <div
                onClick={async () => {
                  if (isIOS) {
                    setShowInstallGuide(true);
                    return;
                  }
                  const res = await triggerInstall();
                  if (res === 'unsupported' || res === 'dismissed') {
                    setShowInstallGuide(true);
                  }
                }}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-amber-500 via-amber-400 to-yellow-400 flex items-center justify-center text-black shadow-xs shrink-0">
                    <Download size={11} className="stroke-[2.5]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100">Install AiSGRAM App</span>
                    <span className="text-[10px] text-neutral-500">হোমস্ক্রিনে সরাসরি অ্যাপ হিসেবে ইনস্টল করুন</span>
                  </div>
                </div>
                <div className="flex items-center space-x-1.5">
                  <span className="text-[10px] font-bold text-amber-500 px-2 py-0.5 rounded-full bg-amber-500/10">Install</span>
                  <ChevronRight size={16} className="text-neutral-400" />
                </div>
              </div>
            )}

            {/* Data & Storage */}
            {matchesSearch('data media storage usage high quality video cellular') && (
              <div
                onClick={onOpenDataStorage}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Smartphone size={18} className="text-neutral-700 dark:text-neutral-300" />
                  <span className="text-xs font-semibold">Data usage and media quality</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Orders & Payments */}
            {matchesSearch('orders payments billing transactions bkash nagad rocket') && (
              <div
                onClick={onOpenPayments}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <CreditCard size={18} className="text-emerald-500" />
                  <span className="text-xs font-semibold">Orders and payments</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Two-Factor Authentication */}
            {matchesSearch('two factor authentication security 2fa login password') && (
              <div
                onClick={onOpenTwoFactor}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3">
                  <Lock size={18} className="text-blue-500" />
                  <span className="text-xs font-semibold">Two-factor authentication (2FA)</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            )}

            {/* Archiving and downloading */}
            <div className="p-3.5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Download size={18} className="text-neutral-700 dark:text-neutral-300" />
                <span className="text-xs font-semibold">Save stories to archive</span>
              </div>
              <input
                type="checkbox"
                checked={saveToArchive}
                onChange={e => setSaveToArchive(e.target.checked)}
                className="w-4 h-4 accent-sky-500 rounded-md cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Section 7: Security, Safety & Official Community Channels */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider flex items-center space-x-1.5">
              <ShieldCheck size={14} className="text-emerald-500" />
              <span>Official Community & Channels</span>
            </label>
            <span className="text-[10px] text-emerald-500 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded-full">
              VERIFIED
            </span>
          </div>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Official YouTube Channel */}
            <a
              href={platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON'}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Youtube size={18} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center space-x-1">
                    <span>AiS SYMON Official YouTube</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    টিউটোরিয়াল, ফিচার ডেমো ও নতুন আপডেট
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-1 text-red-500 text-xs font-bold">
                <span>Join</span>
                <ExternalLink size={14} />
              </div>
            </a>

            {/* Official Telegram Channel */}
            <a
              href={platformSettings.telegramUrl || 'https://t.me/AiSSYMON_Official'}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-sky-500/10 text-sky-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Send size={16} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center space-x-1">
                    <span>Telegram Official Community</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    লাইভ সাপোর্ট, নোটিস ও ইনস্ট্যান্ট কমিউনিটি
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-1 text-sky-500 text-xs font-bold">
                <span>Join</span>
                <ExternalLink size={14} />
              </div>
            </a>

            {/* Official WhatsApp Direct Support */}
            <a
              href={platformSettings.whatsappUrl || 'https://wa.me/8801700000000'}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors group"
            >
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <MessageCircle size={17} />
                </div>
                <div className="flex flex-col">
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 flex items-center space-x-1">
                    <span>WhatsApp Direct Support</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">
                    ২৪/৭ ডিরেক্ট সিকিউরিটি ও পেমেন্ট হেল্পলাইন
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-1 text-emerald-500 text-xs font-bold">
                <span>Chat</span>
                <ExternalLink size={14} />
              </div>
            </a>
          </div>
        </div>

        {/* Section 8: More info and support */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
            More info and support
          </label>
          <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
            {/* Help & Support */}
            <div
              onClick={() => setShowHelpCenter(true)}
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
            >
              <div className="flex items-center space-x-3">
                <HelpCircle size={18} className="text-neutral-700 dark:text-neutral-300" />
                <span className="text-xs font-semibold">Help & Support</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            {/* Report a Problem */}
            <div
              onClick={() => setShowReportModal(true)}
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
            >
              <div className="flex items-center space-x-3">
                <Flag size={18} className="text-rose-500" />
                <span className="text-xs font-semibold">Report a problem</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            {/* About */}
            <div
              onClick={() => setShowHelpCenter(true)}
              className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
            >
              <div className="flex items-center space-x-3">
                <Info size={18} className="text-neutral-700 dark:text-neutral-300" />
                <span className="text-xs font-semibold">About AiS SYMON</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>
          </div>
        </div>

        {/* Section 9: Login & Session */}
        {currentUser && matchesSearch('login logout switch accounts sign out session add account') && (
          <div className="space-y-1.5 pt-2">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider px-1">
              Login & Session
            </label>
            <div className="bg-neutral-50 dark:bg-neutral-900/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden shadow-xs">
              {/* Add Account */}
              <div
                onClick={() => setShowLoginModal(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3 text-sky-600 dark:text-sky-400">
                  <UserPlus size={18} />
                  <span className="text-xs font-semibold">Add account</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>

              {/* Switch Accounts */}
              <div
                onClick={() => setShowSwitchModal(true)}
                className="p-3.5 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800/50 cursor-pointer transition-colors"
              >
                <div className="flex items-center space-x-3 text-sky-600 dark:text-sky-400">
                  <Users size={18} />
                  <span className="text-xs font-semibold">Switch accounts</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>

              {/* Log Out Current */}
              <div
                onClick={() => {
                  setIsLogoutAll(false);
                  setShowLogoutConfirm(true);
                }}
                className="p-3.5 flex items-center justify-between hover:bg-red-500/10 cursor-pointer transition-colors text-red-600 dark:text-red-400"
              >
                <div className="flex items-center space-x-3">
                  <LogOut size={18} />
                  <span className="text-xs font-bold">Log out @{currentUser.username}</span>
                </div>
              </div>

              {/* Log Out All Accounts */}
              <div
                onClick={() => {
                  setIsLogoutAll(true);
                  setShowLogoutConfirm(true);
                }}
                className="p-3.5 flex items-center justify-between hover:bg-red-500/10 cursor-pointer transition-colors text-red-600 dark:text-red-400"
              >
                <div className="flex items-center space-x-3">
                  <LogOut size={18} />
                  <span className="text-xs font-bold">Log out of all accounts</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Modals */}
      <AccountCenterModal isOpen={showAccountCenter} onClose={() => setShowAccountCenter(false)} />
      <YourActivityModal isOpen={showYourActivity} onClose={() => setShowYourActivity(false)} />
      <ArchiveModal isOpen={showArchive} onClose={() => setShowArchive(false)} />
      <CloseFriendsModal isOpen={showCloseFriends} onClose={() => setShowCloseFriends(false)} />
      <CreatorToolsModal isOpen={showCreatorTools} onClose={() => setShowCreatorTools(false)} />
      <HelpCenterModal isOpen={showHelpCenter} onClose={() => setShowHelpCenter(false)} />
      <SavedPostsModal isOpen={showSavedModal} onClose={() => setShowSavedModal(false)} onOpenPost={() => setShowSavedModal(false)} />
      
      {/* Privacy Sub-Sections Modal */}
      <PrivacyDetailModal
        isOpen={Boolean(privacySection)}
        section={privacySection}
        onClose={() => setPrivacySection(null)}
      />

      {/* Report Modal */}
      <ReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        targetId={currentUser?.uid || 'general'}
        targetType="user"
        targetAuthorUsername={currentUser?.username}
        targetContentSummary="General account / platform issue"
      />

      {/* Auth Modals */}
      <LoginModal isOpen={showLoginModal} onClose={() => setShowLoginModal(false)} onOpenSignup={() => { setShowLoginModal(false); setShowSignupModal(true); }} />
      <SignupModal isOpen={showSignupModal} onClose={() => setShowSignupModal(false)} onOpenLogin={() => { setShowSignupModal(false); setShowLoginModal(true); }} />
      <SwitchAccountModal isOpen={showSwitchModal} onClose={() => setShowSwitchModal(false)} onOpenLogin={() => { setShowSwitchModal(false); setShowLoginModal(true); }} />
      <LogoutConfirmModal isOpen={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} isLogoutAll={isLogoutAll} />

      {/* PWA Mobile Bottom Sheet Guide Modal */}
      <PWAInstallGuideModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
      />
    </div>
  );
};
