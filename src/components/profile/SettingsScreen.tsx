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
  Key,
  CreditCard,
  UserPlus,
  ChevronRight,
  Activity,
  Archive,
  Bookmark,
  Star,
  Shield,
  Smartphone,
  MessageCircle,
  Tag,
  AtSign,
  Download,
  FileText,
  Sliders,
  Youtube,
  Send,
  ExternalLink,
  Flag,
  UserX,
  VolumeX,
  MessageSquare,
  Radio,
  Clock,
  EyeOff,
  UserCog,
  Globe,
  Accessibility
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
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
import { sanitizeExternalUrl } from '../../utils/urlUtils';
import { safeLocalStorageSet } from '../../utils/safeStorage';
import { useBackHandler } from '../../utils/backStack';

interface SettingsScreenProps {
  onBack: () => void;
  onOpenTwoFactor?: () => void;
  onOpenDataStorage?: () => void;
  onOpenPayments?: () => void;
  onOpenFavorites?: () => void;
  onOpenDiscoverPeople?: () => void;
  onOpenReels?: () => void;
}

const SwitchToggle: React.FC<{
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

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBack,
  onOpenTwoFactor,
  onOpenDataStorage,
  onOpenPayments,
  onOpenFavorites,
  onOpenDiscoverPeople,
}) => {
  const { theme, setTheme } = useTheme();
  const { currentUser, updateUserProfile } = useAuth();
  const { platformSettings } = useAdmin();

  const [searchQuery, setSearchQuery] = useState('');

  // Persisted toggles & preferences
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof currentUser?.preferences?.notificationsEnabled === 'boolean') {
      return currentUser.preferences.notificationsEnabled;
    }
    return localStorage.getItem('social_city_notifications_enabled') !== 'false';
  });
  const [isPrivateAccount, setIsPrivateAccount] = useState(currentUser?.isPrivate || false);
  const [isPrivateFollow, setIsPrivateFollow] = useState(currentUser?.isPrivateFollow || false);
  const [saveToArchive, setSaveToArchive] = useState<boolean>(() => {
    if (typeof currentUser?.preferences?.saveStoriesToArchive === 'boolean') {
      return currentUser.preferences.saveStoriesToArchive;
    }
    return localStorage.getItem('social_city_save_stories_archive') !== 'false';
  });
  const [language, setLanguage] = useState<'en' | 'bn'>(() => {
    return currentUser?.preferences?.language || (localStorage.getItem('social_city_lang') as 'en' | 'bn') || 'en';
  });
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof currentUser?.preferences?.reducedMotion === 'boolean') {
      return currentUser.preferences.reducedMotion;
    }
    return localStorage.getItem('social_city_reduced_motion') === 'true';
  });
  const [autoCaptions, setAutoCaptions] = useState<boolean>(() => {
    if (typeof currentUser?.preferences?.autoCaptions === 'boolean') {
      return currentUser.preferences.autoCaptions;
    }
    return localStorage.getItem('social_city_auto_captions') !== 'false';
  });

  React.useEffect(() => {
    if (currentUser) {
      setIsPrivateAccount(currentUser.isPrivate || false);
      setIsPrivateFollow(currentUser.isPrivateFollow || false);
      if (typeof currentUser.preferences?.notificationsEnabled === 'boolean') {
        setNotificationsEnabled(currentUser.preferences.notificationsEnabled);
      }
      if (typeof currentUser.preferences?.saveStoriesToArchive === 'boolean') {
        setSaveToArchive(currentUser.preferences.saveStoriesToArchive);
      }
      if (currentUser.preferences?.language) {
        setLanguage(currentUser.preferences.language);
      }
      if (typeof currentUser.preferences?.reducedMotion === 'boolean') {
        setReducedMotion(currentUser.preferences.reducedMotion);
      }
      if (typeof currentUser.preferences?.autoCaptions === 'boolean') {
        setAutoCaptions(currentUser.preferences.autoCaptions);
      }
    }
  }, [currentUser]);

  // Modals state
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginPrefillEmail, setLoginPrefillEmail] = useState<string | undefined>(undefined);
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
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const hasSettingsSubModal = Boolean(
    showAccountCenter ||
    privacySection ||
    showArchive ||
    showSavedModal ||
    showYourActivity ||
    showCloseFriends ||
    showCreatorTools ||
    showHelpCenter ||
    showReportModal ||
    showLoginModal ||
    showSignupModal ||
    showSwitchModal ||
    showLogoutConfirm
  );

  useBackHandler(hasSettingsSubModal, () => {
    if (showAccountCenter) { setShowAccountCenter(false); return; }
    if (privacySection) { setPrivacySection(null); return; }
    if (showArchive) { setShowArchive(false); return; }
    if (showSavedModal) { setShowSavedModal(false); return; }
    if (showYourActivity) { setShowYourActivity(false); return; }
    if (showCloseFriends) { setShowCloseFriends(false); return; }
    if (showCreatorTools) { setShowCreatorTools(false); return; }
    if (showHelpCenter) { setShowHelpCenter(false); return; }
    if (showReportModal) { setShowReportModal(false); return; }
    if (showLoginModal) { setShowLoginModal(false); return; }
    if (showSignupModal) { setShowSignupModal(false); return; }
    if (showSwitchModal) { setShowSwitchModal(false); return; }
    if (showLogoutConfirm) { setShowLogoutConfirm(false); }
  });

  const persistPreference = async (patch: Record<string, any>) => {
    setSettingsError(null);
    await updateUserProfile({
      preferences: {
        ...(currentUser?.preferences || {}),
        ...patch,
      },
    });
  };

  const handleTogglePrivate = async (val: boolean) => {
    setSettingsError(null);
    const prev = isPrivateAccount;
    setIsPrivateAccount(val);
    try {
      await updateUserProfile({ isPrivate: val });
    } catch (err: any) {
      setIsPrivateAccount(prev);
      setSettingsError(err?.message || 'সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleTogglePrivateFollow = async (val: boolean) => {
    setSettingsError(null);
    const prev = isPrivateFollow;
    setIsPrivateFollow(val);
    try {
      await updateUserProfile({ isPrivateFollow: val });
    } catch (err: any) {
      setIsPrivateFollow(prev);
      setSettingsError(err?.message || 'সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleNotifications = async (val: boolean) => {
    const prev = notificationsEnabled;
    setNotificationsEnabled(val);
    safeLocalStorageSet('social_city_notifications_enabled', String(val));
    try {
      await persistPreference({ notificationsEnabled: val });
    } catch (err: any) {
      setNotificationsEnabled(prev);
      safeLocalStorageSet('social_city_notifications_enabled', String(prev));
      setSettingsError(err?.message || 'নোটিফিকেশন সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleSaveToArchive = async (val: boolean) => {
    const prev = saveToArchive;
    setSaveToArchive(val);
    safeLocalStorageSet('social_city_save_stories_archive', String(val));
    try {
      await persistPreference({
        saveStoriesToArchive: val,
        privacy: {
          ...(currentUser?.preferences?.privacy || {}),
          saveStoryToArchive: val,
        },
      });
    } catch (err: any) {
      setSaveToArchive(prev);
      safeLocalStorageSet('social_city_save_stories_archive', String(prev));
      setSettingsError(err?.message || 'আর্কাইভ সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleLanguage = async () => {
    const prev = language;
    const next = language === 'en' ? 'bn' : 'en';
    setLanguage(next);
    safeLocalStorageSet('social_city_lang', next);
    try {
      await persistPreference({ language: next });
    } catch (err: any) {
      setLanguage(prev);
      safeLocalStorageSet('social_city_lang', prev);
      setSettingsError(err?.message || 'ভাষা সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleReducedMotion = async (val: boolean) => {
    const prev = reducedMotion;
    setReducedMotion(val);
    safeLocalStorageSet('social_city_reduced_motion', String(val));
    document.documentElement.classList.toggle('sc-reduced-motion', val);
    try {
      await persistPreference({ reducedMotion: val });
    } catch (err: any) {
      setReducedMotion(prev);
      safeLocalStorageSet('social_city_reduced_motion', String(prev));
      document.documentElement.classList.toggle('sc-reduced-motion', prev);
      setSettingsError(err?.message || 'মোশন সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const handleToggleAutoCaptions = async (val: boolean) => {
    const prev = autoCaptions;
    setAutoCaptions(val);
    safeLocalStorageSet('social_city_auto_captions', String(val));
    try {
      await persistPreference({ autoCaptions: val });
    } catch (err: any) {
      setAutoCaptions(prev);
      safeLocalStorageSet('social_city_auto_captions', String(prev));
      setSettingsError(err?.message || 'ক্যাপশন সেটিংস সংরক্ষণ করা যায়নি।');
    }
  };

  const mentionsValue = currentUser?.preferences?.privacy?.allowMentionsFrom || 'everyone';
  const mentionsLabel =
    mentionsValue === 'following' ? 'Following' : mentionsValue === 'no_one' ? 'No one' : 'Everyone';
  const limitsActive = currentUser?.preferences?.privacy?.limitsEnabled === true;

  const matchesSearch = (text: string) => {
    if (!searchQuery.trim()) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-white select-none overflow-y-auto no-scrollbar">
      {/* 1. Pure B&W Top Header */}
      <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md text-neutral-950 dark:text-white z-20 shrink-0">
        <button
          onClick={onBack}
          className="p-1 -ml-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
          aria-label="Back"
        >
          <ArrowLeft size={20} />
        </button>
        <span className="font-bold text-sm tracking-tight">Settings and privacy</span>
      </div>

      {/* 2. Clean Flat List Body */}
      <div className="pb-20 divide-y divide-neutral-100 dark:divide-neutral-900 max-w-2xl mx-auto w-full">
        {settingsError && (
          <div className="mx-3.5 mt-2.5 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center justify-between">
            <span>{settingsError}</span>
            <button type="button" onClick={() => setSettingsError(null)} className="ml-2 text-xs font-bold cursor-pointer">
              ✕
            </button>
          </div>
        )}
        {/* Search Input */}
        <div className="px-3.5 py-2.5">
          <div className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-neutral-400" />
            <input
              type="text"
              placeholder="Search settings"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl pl-9 pr-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-neutral-400 dark:focus:ring-neutral-700"
            />
          </div>
        </div>

        {/* Section: Your account */}
        {(matchesSearch('accounts center meta password security personal') ||
          matchesSearch('two factor authentication security 2fa login password') ||
          matchesSearch('orders payments billing transactions bkash nagad rocket')) && (
          <div className="py-2">
            <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
              Your account
            </p>

            {matchesSearch('accounts center meta password security personal') && (
              <button
                type="button"
                onClick={() => setShowAccountCenter(true)}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <UserCog size={18} className="text-neutral-700 dark:text-neutral-300 shrink-0 stroke-[1.7]" />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold block">Accounts Center</span>
                    <span className="text-[10px] text-neutral-400 block truncate">
                      Password, security, personal details
                    </span>
                  </div>
                </div>
                <ChevronRight size={16} className="text-neutral-400 shrink-0" />
              </button>
            )}

            {matchesSearch('two factor authentication security 2fa login password') && (
              <button
                type="button"
                onClick={onOpenTwoFactor}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
              >
                <div className="flex items-center space-x-3">
                  <Key size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <span className="text-xs font-semibold">Two-factor authentication</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>
            )}

            {matchesSearch('orders payments billing transactions bkash nagad rocket') && (
              <button
                type="button"
                onClick={onOpenPayments}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
              >
                <div className="flex items-center space-x-3">
                  <CreditCard size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <span className="text-xs font-semibold">Orders and payments</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>
            )}
          </div>
        )}

        {/* Section: How you use Social City */}
        <div className="py-2">
          <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
            How you use Social City
          </p>

          {matchesSearch('saved bookmarks collections') && (
            <button
              type="button"
              onClick={() => setShowSavedModal(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Bookmark size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Saved</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('archive stories posts') && (
            <button
              type="button"
              onClick={() => setShowArchive(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Archive size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Archive</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('your activity likes comments history time') && (
            <button
              type="button"
              onClick={() => setShowYourActivity(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Activity size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Your activity</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('notifications push sound') && (
            <div className="px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Bell size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Notifications</span>
              </div>
              <SwitchToggle
                checked={notificationsEnabled}
                onChange={handleToggleNotifications}
                label="Notifications"
              />
            </div>
          )}

          {matchesSearch('favorites posts priority starred') && (
            <button
              type="button"
              onClick={onOpenFavorites}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Star size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Favorites</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('discover people follow friends contacts') && (
            <button
              type="button"
              onClick={onOpenDiscoverPeople}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <UserPlus size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Discover people</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}
        </div>

        {/* Section: Who can see your content */}
        {matchesSearch('account privacy private account follow private follow close friends blocked প্রাইভেট ফলো') && (
          <div className="py-2">
            <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
              Who can see your content
            </p>

            <div className="px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0 pr-3">
                <Lock size={18} className="text-neutral-700 dark:text-neutral-300 shrink-0 stroke-[1.7]" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold block">Private account</span>
                  <span className="text-[10px] text-neutral-400 block truncate">
                    Only followers can see your photos and videos
                  </span>
                </div>
              </div>
              <SwitchToggle
                checked={isPrivateAccount}
                onChange={handleTogglePrivate}
                label="Private account"
              />
            </div>

            <div className="px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center space-x-3 min-w-0 pr-3">
                <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300 shrink-0 stroke-[1.7]" />
                <div className="min-w-0">
                  <span className="text-xs font-semibold block">প্রাইভেট ফলো (Private Follow)</span>
                  <span className="text-[10px] text-neutral-400 block leading-snug">
                    ফলোয়ার ও ফলোয়িং তালিকা অন্যদের থেকে গোপন রাখুন
                  </span>
                </div>
              </div>
              <SwitchToggle
                checked={isPrivateFollow}
                onChange={handleTogglePrivateFollow}
                accent="amber"
                label="Private Follow"
              />
            </div>

            {matchesSearch('close friends special list') && (
              <button
                type="button"
                onClick={() => setShowCloseFriends(true)}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
              >
                <div className="flex items-center space-x-3">
                  <Users size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <span className="text-xs font-semibold">Close Friends</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>
            )}

            {matchesSearch('blocked accounts user') && (
              <button
                type="button"
                onClick={() => setPrivacySection('blocked')}
                className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
              >
                <div className="flex items-center space-x-3">
                  <UserX size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <span className="text-xs font-semibold">Blocked</span>
                </div>
                <ChevronRight size={16} className="text-neutral-400" />
              </button>
            )}
          </div>
        )}

        {/* Section: How others can interact with you */}
        <div className="py-2">
          <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
            How others can interact with you
          </p>

          {matchesSearch('messages direct message requests chat') && (
            <button
              type="button"
              onClick={() => setPrivacySection('messages')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Send size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Messages and story replies</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('mentions tag caption story') && (
            <button
              type="button"
              onClick={() => setPrivacySection('mentions')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <AtSign size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Tags and mentions</span>
              </div>
              <div className="flex items-center space-x-1 text-neutral-400 text-xs">
                <span>{mentionsLabel}</span>
                <ChevronRight size={16} />
              </div>
            </button>
          )}

          {matchesSearch('comments allow controls filtering') && (
            <button
              type="button"
              onClick={() => setPrivacySection('comments')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <MessageSquare size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Comments</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('posts allow tag photos of you') && (
            <button
              type="button"
              onClick={() => setPrivacySection('posts')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Tag size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Sharing and posts</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('story sharing archiving') && (
            <button
              type="button"
              onClick={() => setPrivacySection('story')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Clock size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Story</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('live broadcasting video') && (
            <button
              type="button"
              onClick={() => setPrivacySection('live')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Radio size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Live</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('guides recommendations') && (
            <button
              type="button"
              onClick={() => setPrivacySection('guides')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <FileText size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Guides</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('activity status online indicator') && (
            <button
              type="button"
              onClick={() => setPrivacySection('activity_status')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Activity size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Activity status</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('hidden words offensive comments filtering') && (
            <button
              type="button"
              onClick={() => setPrivacySection('hidden_words')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <EyeOff size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Hidden Words</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('limits unwanted comments harassment') && (
            <button
              type="button"
              onClick={() => setPrivacySection('limits')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Sliders size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Limited interactions</span>
              </div>
              <div className="flex items-center space-x-1 text-neutral-400 text-xs">
                <span>{limitsActive ? 'On' : 'Off'}</span>
                <ChevronRight size={16} />
              </div>
            </button>
          )}

          {matchesSearch('restricted accounts protection') && (
            <button
              type="button"
              onClick={() => setPrivacySection('restricted')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Shield size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Restricted</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          {matchesSearch('muted accounts stories posts') && (
            <button
              type="button"
              onClick={() => setPrivacySection('muted')}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <VolumeX size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Muted accounts</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}
        </div>

        {/* Section: Your app and media */}
        <div className="py-2">
          <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
            Your app and media
          </p>

          <div className="px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                {theme === 'dark' ? (
                  <Moon size={18} className="text-neutral-300 stroke-[1.7]" />
                ) : (
                  <Sun size={18} className="text-neutral-700 stroke-[1.7]" />
                )}
                <div>
                  <span className="text-xs font-semibold block">Theme</span>
                  <span className="text-[10px] text-neutral-400">
                    {theme === 'dark' ? 'Pure Black (#000000)' : 'Pure White (#FFFFFF)'}
                  </span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                  theme === 'light'
                    ? 'bg-neutral-950 text-white border-neutral-950 shadow-xs'
                    : 'bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white border border-neutral-300 shrink-0" />
                <span>Pure White</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-center space-x-2 transition-all cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-white text-black border-white shadow-xs'
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border-neutral-200 dark:border-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-black border border-neutral-600 shrink-0" />
                <span>Pure Black</span>
              </button>
            </div>
          </div>

          {matchesSearch('data media storage usage high quality video cellular') && (
            <button
              type="button"
              onClick={onOpenDataStorage}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Smartphone size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Data usage and media quality</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          )}

          <div className="px-4 py-2.5 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Download size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
              <span className="text-xs font-semibold">Save stories to archive</span>
            </div>
            <SwitchToggle
              checked={saveToArchive}
              onChange={handleToggleSaveToArchive}
              label="Save stories to archive"
            />
          </div>

          {matchesSearch('language english bangla বাংলা locale') && (
            <button
              type="button"
              onClick={handleToggleLanguage}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center space-x-3">
                <Globe size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                <span className="text-xs font-semibold">Language</span>
              </div>
              <div className="flex items-center space-x-1 text-xs text-neutral-400">
                <span>{language === 'bn' ? 'বাংলা' : 'English'}</span>
                <ChevronRight size={16} />
              </div>
            </button>
          )}

          {matchesSearch('accessibility reduced motion captions video subtitles') && (
            <>
              <div className="px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Accessibility size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <div>
                    <span className="text-xs font-semibold block">Auto captions</span>
                    <span className="text-[10px] text-neutral-400">Show captions on supported reels & videos</span>
                  </div>
                </div>
                <SwitchToggle
                  checked={autoCaptions}
                  onChange={handleToggleAutoCaptions}
                  label="Auto captions"
                />
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <Sliders size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                  <div>
                    <span className="text-xs font-semibold block">Reduce motion</span>
                    <span className="text-[10px] text-neutral-400">Minimize animations across screens</span>
                  </div>
                </div>
                <SwitchToggle
                  checked={reducedMotion}
                  onChange={handleToggleReducedMotion}
                  label="Reduce motion"
                />
              </div>
            </>
          )}
        </div>

        {/* Section: For professionals */}
        {matchesSearch('creator tools gold crown vip professional verification') && (
          <div className="py-2">
            <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
              For professionals
            </p>
            <button
              type="button"
              onClick={() => setShowCreatorTools(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
            >
              <div className="flex items-center space-x-3">
                <Crown size={18} className="text-amber-500 stroke-[1.8]" />
                <span className="text-xs font-semibold">Creator tools and controls</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>
          </div>
        )}

        {/* Section: More info and support */}
        <div className="py-2">
          <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
            More info and support
          </p>

          <button
            type="button"
            onClick={() => setShowHelpCenter(true)}
            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
          >
            <div className="flex items-center space-x-3">
              <HelpCircle size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
              <span className="text-xs font-semibold">Help</span>
            </div>
            <ChevronRight size={16} className="text-neutral-400" />
          </button>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
          >
            <div className="flex items-center space-x-3">
              <Flag size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
              <span className="text-xs font-semibold">Report a problem</span>
            </div>
            <ChevronRight size={16} className="text-neutral-400" />
          </button>

          <button
            type="button"
            onClick={() => setShowHelpCenter(true)}
            className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left"
          >
            <div className="flex items-center space-x-3">
              <Info size={18} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
              <span className="text-xs font-semibold">About Social City</span>
            </div>
            <ChevronRight size={16} className="text-neutral-400" />
          </button>

          {/* Official Community Channels */}
          {matchesSearch('official youtube telegram whatsapp community') && (() => {
            const safeYoutubeUrl = sanitizeExternalUrl(platformSettings.youtubeUrl) || 'https://youtube.com/@AiSSYMON';
            const safeTelegramUrl = sanitizeExternalUrl(platformSettings.telegramUrl) || 'https://t.me/aissocialcity';
            const safeWhatsappUrl = sanitizeExternalUrl(platformSettings.whatsappUrl) || 'https://wa.me/8801700000000';
            return (
              <>
                <a
                  href={safeYoutubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Youtube size={18} className="text-red-500 stroke-[1.7]" />
                    <span className="text-xs font-semibold">Social City YouTube</span>
                  </div>
                  <ExternalLink size={14} className="text-neutral-400" />
                </a>

                <a
                  href={safeTelegramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Send size={17} className="text-neutral-700 dark:text-neutral-300 stroke-[1.7]" />
                    <span className="text-xs font-semibold">Telegram Community</span>
                  </div>
                  <ExternalLink size={14} className="text-neutral-400" />
                </a>

                <a
                  href={safeWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <MessageCircle size={18} className="text-emerald-500 stroke-[1.7]" />
                    <span className="text-xs font-semibold">WhatsApp Support</span>
                  </div>
                  <ExternalLink size={14} className="text-neutral-400" />
                </a>
              </>
            );
          })()}
        </div>

        {/* Section: Login */}
        {currentUser && matchesSearch('login logout switch accounts sign out session add account') && (
          <div className="py-2">
            <p className="px-4 py-1.5 text-[11px] font-semibold text-neutral-500">
              Login
            </p>

            <button
              type="button"
              onClick={() => setShowLoginModal(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left text-neutral-950 dark:text-white"
            >
              <span className="text-xs font-semibold">Add account</span>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>

            <button
              type="button"
              onClick={() => setShowSwitchModal(true)}
              className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-neutral-50 dark:hover:bg-neutral-900/70 transition-colors text-left text-neutral-950 dark:text-white"
            >
              <span className="text-xs font-semibold">Switch accounts</span>
              <ChevronRight size={16} className="text-neutral-400" />
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLogoutAll(false);
                setShowLogoutConfirm(true);
              }}
              className="w-full px-4 py-2.5 flex items-center space-x-2 hover:bg-rose-500/10 transition-colors text-left text-rose-500"
            >
              <LogOut size={16} className="stroke-[1.8]" />
              <span className="text-xs font-semibold">Log out @{currentUser.username}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLogoutAll(true);
                setShowLogoutConfirm(true);
              }}
              className="w-full px-4 py-2.5 flex items-center space-x-2 hover:bg-rose-500/10 transition-colors text-left text-rose-500"
            >
              <LogOut size={16} className="stroke-[1.8]" />
              <span className="text-xs font-semibold">Log out of all accounts</span>
            </button>
          </div>
        )}
      </div>

      {/* Sub-Modals */}
      <AccountCenterModal
        isOpen={showAccountCenter}
        onClose={() => setShowAccountCenter(false)}
        onOpenTwoFactor={() => {
          setShowAccountCenter(false);
          onOpenTwoFactor?.();
        }}
        onOpenPayments={() => {
          setShowAccountCenter(false);
          onOpenPayments?.();
        }}
      />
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
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => {
          setShowLoginModal(false);
          setLoginPrefillEmail(undefined);
        }}
        initialEmail={loginPrefillEmail}
        onOpenSignup={() => {
          setShowLoginModal(false);
          setLoginPrefillEmail(undefined);
          setShowSignupModal(true);
        }}
      />
      <SignupModal
        isOpen={showSignupModal}
        onClose={() => setShowSignupModal(false)}
        onOpenLogin={() => {
          setShowSignupModal(false);
          setLoginPrefillEmail(undefined);
          setShowLoginModal(true);
        }}
      />
      <SwitchAccountModal
        isOpen={showSwitchModal}
        onClose={() => setShowSwitchModal(false)}
        onOpenLogin={(prefillEmail) => {
          setShowSwitchModal(false);
          setLoginPrefillEmail(prefillEmail);
          setShowLoginModal(true);
        }}
      />
      <LogoutConfirmModal isOpen={showLogoutConfirm} onClose={() => setShowLogoutConfirm(false)} isLogoutAll={isLogoutAll} />
    </div>
  );
};
