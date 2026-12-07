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
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';
import { uploadMediaToTelegram } from '../../utils/telegramMedia';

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
    resetPassword,
    loginWithGoogle,
    checkUsernameAvailability,
    updateUserProfile,
    allAccounts 
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'login' | 'signup'>(initialTab);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetIdentifier, setResetIdentifier] = useState('');
  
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
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<string | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [editorFile, setEditorFile] = useState<File | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'unavailable'>('idle');
  
  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (pendingAvatarPreview) URL.revokeObjectURL(pendingAvatarPreview);
    };
  }, [pendingAvatarPreview]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setShowForgotPassword(false);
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

  // Strictly retrieve accounts logged in on THIS specific device
  const [deviceAccounts, setDeviceAccounts] = useState<DeviceAccount[]>(() => getDeviceAccounts());

  useEffect(() => {
    const handleStorageChange = () => {
      setDeviceAccounts(getDeviceAccounts());
    };
    window.addEventListener('aissymon_device_accounts_changed', handleStorageChange);
    return () => window.removeEventListener('aissymon_device_accounts_changed', handleStorageChange);
  }, []);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('অনুগ্রহ করে একটি সঠিক ছবি নির্বাচন করুন।');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('ছবির সাইজ ১৫ MB-এর কম হতে হবে।');
      return;
    }
    setEditorFile(file);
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
    setSuccessMsg(null);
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

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = (resetIdentifier || loginEmail).trim();
    if (!target) {
      setError('পাসওয়ার্ড রিসেট করতে আপনার নিবন্ধিত ইমেইল বা ইউজারনেম দিন।');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await resetPassword(target, '');
      setSuccessMsg('পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে! ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।');
    } catch (err: any) {
      setError(err?.message || 'পাসওয়ার্ড রিসেট লিংক পাঠানো যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await loginWithGoogle();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Google দিয়ে লগইন করা যায়নি।');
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
      const initialAvatar = pendingAvatarFile ? AVATAR_PRESETS[0] : selectedAvatar;
      await signupWithEmail(cleanEmail, cleanPass, cleanUser, cleanName, initialAvatar);
      if (pendingAvatarFile) {
        try {
          const uploaded = await uploadMediaToTelegram(pendingAvatarFile, {
            category: 'profile_picture',
            username: cleanUser,
            mediaType: 'image',
          });
          await updateUserProfile({
            photoURL: uploaded.url,
            profileMediaMeta: uploaded,
          });
        } catch (uploadErr) {
          console.warn('Profile picture Telegram upload skipped after signup:', uploadErr);
        }
      }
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

  return (
    <>
      <AnimatePresence>
        <div key="auth-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm select-none p-3.5">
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
            className="w-full max-w-sm bg-white dark:bg-neutral-950 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-3.5 max-h-[92vh] overflow-y-auto no-scrollbar text-neutral-950 dark:text-white"
          >
            {/* Header */}
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-lg tracking-tight text-neutral-950 dark:text-white">
                Social City
              </span>
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </div>

            {/* Prompt / Intent Banner */}
            {promptMessage && (
              <div className="px-3 py-2.5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs flex items-center space-x-2">
                <ShieldCheck size={16} className="shrink-0 text-neutral-900 dark:text-white" />
                <span className="font-medium leading-tight">{promptMessage}</span>
              </div>
            )}

            {/* Tab Selector: Log In vs Sign Up */}
            <div className="flex bg-neutral-100 dark:bg-neutral-900 p-1 rounded-2xl border border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('login');
                  setError(null);
                  setSuccessMsg(null);
                }}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                  activeTab === 'login'
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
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
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 cursor-pointer ${
                  activeTab === 'signup'
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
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
                className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs space-y-2"
              >
                <div className="flex items-start space-x-2">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span className="leading-snug">{error}</span>
                </div>
                {activeTab === 'login' && !showForgotPassword && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setResetIdentifier(loginEmail.trim());
                        setShowForgotPassword(true);
                        setError(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 font-semibold text-[11px] cursor-pointer"
                    >
                      পাসওয়ার্ড রিসেট করুন
                    </button>
                    {loginEmail.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setSignupEmail(loginEmail.trim().toLowerCase());
                          setActiveTab('signup');
                          setError(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white font-semibold text-[11px] cursor-pointer"
                      >
                        নতুন অ্যাকাউন্ট খুলুন
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {/* Success Message */}
            {successMsg && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-start space-x-2"
              >
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span className="leading-snug">{successMsg}</span>
              </motion.div>
            )}

            {/* TAB 1: Log In */}
            {activeTab === 'login' && !showForgotPassword && (
              <form onSubmit={handleLoginSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-1">
                    ইমেইল ঠিকানা (Email)
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@gmail.com"
                    value={loginEmail}
                    onChange={e => setLoginEmail(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between px-1 mb-1">
                    <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block">
                      পাসওয়ার্ড (Password)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetIdentifier(loginEmail.trim());
                        setShowForgotPassword(true);
                        setError(null);
                        setSuccessMsg(null);
                      }}
                      className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:underline underline-offset-2 cursor-pointer"
                    >
                      পাসওয়ার্ড ভুলে গেছেন?
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showLoginPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="আপনার পাসওয়ার্ড লিখুন"
                      value={loginPassword}
                      onChange={e => setLoginPassword(e.target.value)}
                      className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      className="absolute right-3 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      tabIndex={-1}
                    >
                      {showLoginPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 mt-1 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center space-x-2">
                      <span className="w-3.5 h-3.5 border-2 border-white dark:border-neutral-950 border-t-transparent rounded-full animate-spin" />
                      <span>লগইন হচ্ছে...</span>
                    </span>
                  ) : (
                    <>
                      <LogIn size={15} />
                      <span>লগইন করুন (Log In)</span>
                    </>
                  )}
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
                  <span className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">অথবা</span>
                  <div className="flex-1 border-t border-neutral-200 dark:border-neutral-800" />
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-800 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                >
                  <span>Google দিয়ে লগইন করুন (Continue with Google)</span>
                  <ArrowRight size={13} />
                </button>
              </form>
            )}

            {/* Forgot Password View */}
            {activeTab === 'login' && showForgotPassword && (
              <form onSubmit={handleForgotPasswordSubmit} className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-1">
                    নিবন্ধিত ইমেইল বা ইউজারনেম
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="name@gmail.com"
                    value={resetIdentifier}
                    onChange={e => setResetIdentifier(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <span>{loading ? 'লিংক পাঠানো হচ্ছে...' : 'রিসেট লিংক পাঠান (Send Reset Link)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPassword(false);
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full py-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                >
                  লগইন ফর্মে ফিরে যান
                </button>
              </form>
            )}

            {/* TAB 2: Sign Up */}
            {activeTab === 'signup' && (
              <form onSubmit={handleSignupSubmit} className="space-y-2.5">
                {/* Avatar Selector */}
                <div>
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block">
                      প্রোফাইল ছবি (Photo)
                    </label>
                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setShowCameraModal(true)}
                        className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                      >
                        <Camera size={11} />
                        <span>ক্যামেরা</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                      >
                        <Upload size={11} />
                        <span>গ্যালারি</span>
                      </button>
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </div>
                  <div className="flex items-center space-x-2 overflow-x-auto no-scrollbar py-1 px-0.5">
                    {pendingAvatarPreview && (
                      <button
                        type="button"
                        onClick={() => setSelectedAvatar(pendingAvatarPreview)}
                        className="relative shrink-0 rounded-full p-0.5 ring-2 ring-neutral-950 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-neutral-950 scale-105"
                      >
                        <Avatar src={pendingAvatarPreview} alt="Custom avatar" size="md" />
                      </button>
                    )}
                    {AVATAR_PRESETS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (pendingAvatarPreview) URL.revokeObjectURL(pendingAvatarPreview);
                          setPendingAvatarFile(null);
                          setPendingAvatarPreview(null);
                          setSelectedAvatar(preset);
                        }}
                        className={`relative shrink-0 rounded-full p-0.5 transition-all ${
                          !pendingAvatarPreview && selectedAvatar === preset
                            ? 'ring-2 ring-neutral-950 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-neutral-950 scale-105'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <Avatar src={preset} alt={`Preset ${idx + 1}`} size="md" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                    ইমেইল (Gmail / Email)
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@gmail.com"
                    value={signupEmail}
                    onChange={e => setSignupEmail(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between px-1 mb-0.5">
                    <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block">
                      ইউজারনেম (Username @handle)
                    </label>
                    {usernameStatus === 'available' && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Available</span>
                    )}
                    {usernameStatus === 'unavailable' && (
                      <span className="text-[10px] text-rose-500 font-bold">Taken</span>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-xs text-neutral-400 font-bold">@</span>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      placeholder="unique_username"
                      value={signupUsername}
                      onChange={e => setSignupUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                      className={`w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 border ${
                        usernameStatus === 'unavailable'
                          ? 'border-rose-500 focus:ring-rose-500'
                          : 'border-neutral-200 dark:border-neutral-800 focus:ring-neutral-950 dark:focus:ring-white'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
                    পূর্ণ নাম (Full Display Name)
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="আপনার নাম"
                    value={signupDisplayName}
                    onChange={e => setSignupDisplayName(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between px-1 mb-0.5">
                    <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block">
                      পাসওয়ার্ড (Password)
                    </label>
                    <span className={`text-[10px] font-semibold ${signupPassword.length >= 8 ? 'text-emerald-500' : 'text-neutral-500 dark:text-neutral-400'}`}>
                      {signupPassword.length >= 8 ? '৮+ অক্ষর সম্পন্ন' : 'কমপক্ষে ৮ অক্ষর'}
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
                      className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      className="absolute right-3 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                      tabIndex={-1}
                    >
                      {showSignupPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-400 uppercase tracking-wider block px-1 mb-0.5">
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
                    className={`w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 border ${
                      signupConfirmPassword && signupConfirmPassword !== signupPassword
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-neutral-200 dark:border-neutral-800 focus:ring-neutral-950 dark:focus:ring-white'
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || usernameStatus === 'unavailable' || usernameStatus === 'checking'}
                  className="w-full py-3 mt-1 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center space-x-2">
                      <span className="w-3.5 h-3.5 border-2 border-white dark:border-neutral-950 border-t-transparent rounded-full animate-spin" />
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
              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1.5 flex items-center space-x-1">
                  <Users size={11} />
                  <span>এই ডিভাইসের সেভ করা অ্যাকাউন্ট</span>
                </p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto no-scrollbar">
                  {deviceAccounts.slice(0, 3).map((account) => (
                    <div
                      key={account.uid}
                      className="w-full flex items-center justify-between p-2 rounded-xl bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 transition-all text-left"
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
                          className="text-[10px] text-neutral-950 dark:text-white underline underline-offset-2 font-semibold cursor-pointer"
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

      <CameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        mode="photo"
        onCapture={(res) => {
          setShowCameraModal(false);
          setEditorFile(res.file);
        }}
        onFallbackGallery={(files) => {
          const f = files?.[0];
          if (f) {
            setShowCameraModal(false);
            setEditorFile(f);
          }
        }}
      />

      <ImageEditorModal
        isOpen={!!editorFile}
        file={editorFile}
        circularMask={true}
        defaultAspectRatio="1:1"
        lockAspectRatio={true}
        onClose={() => setEditorFile(null)}
        onApply={(edited) => {
          if (pendingAvatarPreview) URL.revokeObjectURL(pendingAvatarPreview);
          setPendingAvatarFile(edited.file);
          setPendingAvatarPreview(edited.previewUrl);
          setSelectedAvatar(edited.previewUrl);
          setEditorFile(null);
        }}
      />
    </>
  );
};
