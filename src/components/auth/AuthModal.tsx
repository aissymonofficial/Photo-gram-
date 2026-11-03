import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, LogIn, UserPlus, Eye, EyeOff, AlertCircle, 
  CheckCircle2, Camera, Upload, Users, ShieldCheck, ArrowRight
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { getDeviceAccounts, removeDeviceAccount, DeviceAccount } from '../../utils/deviceAccounts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'login' | 'signup';
  promptMessage?: string;
}

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'login',
  promptMessage,
}) => {
  const { 
    loginWithEmail, 
    signupWithEmail, 
    checkUsernameAvailability,
    allAccounts 
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'login' | 'signup'>(initialTab);
  
  // Login Form States
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  
  // Sign Up Form States
  const [signupEmail, setSignupEmail] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupDisplayName, setSignupDisplayName] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_PRESETS[0]);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'unavailable'>('idle');
  
  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, initialTab]);

  // Real-time username check for signup
  useEffect(() => {
    const cleanUser = signupUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (!cleanUser || cleanUser.length < 3) {
      setUsernameStatus('idle');
      return;
    }

    const isTakenLocally = allAccounts.some(acc => acc.username?.toLowerCase().trim() === cleanUser);
    if (isTakenLocally) {
      setUsernameStatus('unavailable');
      return;
    }

    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(cleanUser);
        setUsernameStatus(res.available ? 'available' : 'unavailable');
      } catch {
        setUsernameStatus('idle');
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [signupUsername, checkUsernameAvailability, allAccounts]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setError('Image file size should be less than 2MB');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result) {
          setSelectedAvatar(reader.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = loginEmail.trim().toLowerCase();
    const cleanPass = loginPassword.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail) {
      setError('অনুগ্রহ করে আপনার ইমেইল ঠিকানা দিন');
      return;
    }
    if (!emailRegex.test(cleanEmail)) {
      setError('একটি সঠিক ইমেইল ঠিকানা দিন (যেমন name@gmail.com)');
      return;
    }
    if (!cleanPass) {
      setError('পাসওয়ার্ড দিন');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await loginWithEmail(cleanEmail, cleanPass);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'লগইন ব্যর্থ হয়েছে। অনুগ্রহ করে সঠিক তথ্য দিন।');
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = signupEmail.trim().toLowerCase();
    const cleanUser = signupUsername.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const cleanName = signupDisplayName.trim();
    const cleanPass = signupPassword.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setError('একটি সঠিক ইমেইল ঠিকানা দিন (যেমন name@gmail.com)');
      return;
    }

    const isEmailTaken = allAccounts.some(acc => acc.email?.toLowerCase().trim() === cleanEmail);
    if (isEmailTaken) {
      setLoginEmail(cleanEmail);
      if (cleanPass) setLoginPassword(cleanPass);
      setActiveTab('login');
      setError('এই ইমেইলটি ইতোমধ্যে নিবন্ধিত। অনুগ্রহ করে আপনার পাসওয়ার্ড দিয়ে লগইন করুন।');
      return;
    }

    if (!cleanUser || cleanUser.length < 3) {
      setError('ইউজারনেম কমপক্ষে ৩ অক্ষরের হতে হবে');
      return;
    }

    if (usernameStatus === 'unavailable') {
      setError(`ইউজারনেম @${cleanUser} ইতোমধ্যে নেওয়া হয়ে গেছে! অন্য একটি ইউজারনেম বেছে নিন।`);
      return;
    }

    if (!cleanName) {
      setError('আপনার পূর্ণ নাম লিখুন');
      return;
    }

    if (!cleanPass || cleanPass.length < 8) {
      setError('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে (Password must be at least 8 characters)');
      return;
    }

    if (cleanPass !== signupConfirmPassword.trim()) {
      setError('পাসওয়ার্ড দুটি মিলছে না');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await signupWithEmail(cleanEmail, cleanPass, cleanUser, cleanName, selectedAvatar);
      onClose();
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('already registered')) {
        setLoginEmail(cleanEmail);
        setActiveTab('login');
        setError('এই ইমেইল দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। সরাসরি লগইন করুন।');
      } else {
        setError(msg || 'অ্যাকাউন্ট তৈরি করা যায়নি। পুনরায় চেষ্টা করুন।');
      }
    } finally {
      setLoading(false);
    }
  };

  // Strictly retrieve accounts logged in on THIS specific device
  const [deviceAccounts, setDeviceAccounts] = useState<DeviceAccount[]>(() => getDeviceAccounts());

  useEffect(() => {
    const handleStorageChange = () => {
      setDeviceAccounts(getDeviceAccounts());
    };
    window.addEventListener('aissymon_device_accounts_changed', handleStorageChange);
    return () => window.removeEventListener('aissymon_device_accounts_changed', handleStorageChange);
  }, []);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm select-none p-3.5">
        {/* Backdrop dismiss */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.94, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-3.5 max-h-[92vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="font-serif italic font-extrabold text-xl bg-gradient-to-r from-neutral-900 via-amber-600 to-rose-600 dark:from-white dark:via-amber-400 dark:to-rose-400 bg-clip-text text-transparent">
                AiS SYMON
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block animate-pulse" />
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>

          {/* Friendly Prompt / Intent Banner */}
          {promptMessage && (
            <div className="px-3 py-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center space-x-2">
              <ShieldCheck size={16} className="shrink-0 text-amber-500" />
              <span className="font-medium leading-tight">{promptMessage}</span>
            </div>
          )}

          {/* Tab Selector: Log In vs Sign Up */}
          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-2xl border border-neutral-200/80 dark:border-neutral-700/60">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'login'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              <LogIn size={13} />
              <span>লগইন (Log In)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('signup');
                setError(null);
                setSuccessMsg(null);
              }}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
                activeTab === 'signup'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
              }`}
            >
              <UserPlus size={13} />
              <span>রেজিস্ট্রেশন (Sign Up)</span>
            </button>
          </div>

          {/* Error Message */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-start space-x-2"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span className="leading-snug">{error}</span>
            </motion.div>
          )}

          {/* TAB 1: Log In */}
          {activeTab === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-1">
                  ইমেইল ঠিকানা (Email)
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@gmail.com"
                  value={loginEmail}
                  onChange={e => setLoginEmail(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-1">
                  পাসওয়ার্ড (Password)
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="আপনার পাসওয়ার্ড লিখুন"
                    value={loginPassword}
                    onChange={e => setLoginPassword(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                    tabIndex={-1}
                  >
                    {showLoginPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 mt-1 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>লগইন হচ্ছে...</span>
                  </span>
                ) : (
                  <>
                    <LogIn size={15} />
                    <span>লগইন করুন (Log In)</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* TAB 2: Sign Up */}
          {activeTab === 'signup' && (
            <form onSubmit={handleSignupSubmit} className="space-y-2.5">
              {/* Avatar Selector */}
              <div>
                <div className="flex items-center justify-between px-1 mb-1">
                  <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block">
                    প্রোফাইল ছবি (Photo)
                  </label>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] text-sky-500 hover:text-sky-600 font-semibold flex items-center space-x-1"
                  >
                    <Upload size={11} />
                    <span>আপলোড</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </div>
                <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1">
                  {AVATAR_PRESETS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedAvatar(preset)}
                      className={`relative shrink-0 rounded-full p-0.5 transition-all ${
                        selectedAvatar === preset
                          ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-white dark:ring-offset-neutral-900 scale-105'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <Avatar src={preset} alt={`Preset ${idx + 1}`} size="md" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                  ইমেইল (Gmail / Email)
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@gmail.com"
                  value={signupEmail}
                  onChange={e => setSignupEmail(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                  ইউজারনেম (Username @handle)
                </label>
                <div className="relative flex items-center">
                  <span className="absolute left-3.5 text-xs text-neutral-400 font-bold">@</span>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="unique_username"
                    value={signupUsername}
                    onChange={e => setSignupUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                    className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl pl-8 pr-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                  পূর্ণ নাম (Full Display Name)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="আপনার নাম"
                  value={signupDisplayName}
                  onChange={e => setSignupDisplayName(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                />
              </div>

              <div>
                <div className="flex items-center justify-between px-1 mb-0.5">
                  <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block">
                    পাসওয়ার্ড (Password)
                  </label>
                  <span className={`text-[10px] font-semibold ${signupPassword.length >= 8 ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {signupPassword.length >= 8 ? '✓ ৮+ অক্ষর' : 'কমপক্ষে ৮ অক্ষর'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={showSignupPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড"
                    value={signupPassword}
                    onChange={e => setSignupPassword(e.target.value)}
                    className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl pl-3.5 pr-10 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/70 dark:border-neutral-700/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword(!showSignupPassword)}
                    className="absolute right-3 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                    tabIndex={-1}
                  >
                    {showSignupPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                  পুনরায় পাসওয়ার্ড দিন (Confirm)
                </label>
                <input
                  type={showSignupPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="পুনরায় পাসওয়ার্ড লিখুন"
                  value={signupConfirmPassword}
                  onChange={e => setSignupConfirmPassword(e.target.value)}
                  className={`w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3.5 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 border ${
                    signupConfirmPassword && signupConfirmPassword !== signupPassword
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-neutral-200/70 dark:border-neutral-700/60 focus:ring-sky-500'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={loading || usernameStatus === 'unavailable' || usernameStatus === 'checking'}
                className="w-full py-2.5 mt-1 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <span className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>অ্যাকাউন্ট তৈরি হচ্ছে...</span>
                  </span>
                ) : (
                  <>
                    <UserPlus size={15} />
                    <span>রেজিস্ট্রেশন সম্পন্ন করুন</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Quick switcher for saved accounts on this device - ONLY displayed on login tab */}
          {activeTab === 'login' && deviceAccounts.length > 0 && (
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
              <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1.5 flex items-center space-x-1">
                <Users size={11} />
                <span>এই ডিভাইসের সেভ করা অ্যাকাউন্ট</span>
              </p>
              <div className="space-y-1.5 max-h-32 overflow-y-auto no-scrollbar">
                {deviceAccounts.slice(0, 3).map((account) => (
                  <div
                    key={account.uid}
                    className="w-full flex items-center justify-between p-2 rounded-xl bg-neutral-50 dark:bg-neutral-850 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200/60 dark:border-neutral-800 transition-all text-left"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (account.email) setLoginEmail(account.email);
                      }}
                      className="flex items-center space-x-2.5 min-w-0 flex-1 cursor-pointer"
                    >
                      <Avatar src={account.photoURL} alt={account.username} size="sm" />
                      <div className="truncate">
                        <div className="flex items-center space-x-1 text-xs font-semibold truncate">
                          <span>{account.displayName || account.username}</span>
                          {account.isVerified && <VerifiedBadge size={11} />}
                          {account.hasGoldCrown && <GoldCrownBadge size={11} />}
                        </div>
                        <p className="text-[10px] text-neutral-400 truncate">{account.email || `@${account.username}`}</p>
                      </div>
                    </button>
                    <div className="flex items-center space-x-2 shrink-0 ml-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (account.email) setLoginEmail(account.email);
                        }}
                        className="text-[10px] text-sky-500 hover:text-sky-600 font-semibold cursor-pointer"
                      >
                        ব্যবহার করুন
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDeviceAccount(account.uid);
                        }}
                        title="এই ডিভাইস থেকে সরান"
                        className="p-1 rounded-full text-neutral-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Guest Dismiss button */}
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={onClose}
              className="text-[11px] text-neutral-500 dark:text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 underline cursor-pointer"
            >
              গেস্ট হিসেবে পোস্ট দেখা চালিয়ে যান (Continue Browsing as Guest)
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
