import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, User, Mail, Lock, UserPlus, Sparkles, Check, AlertCircle, Eye, EyeOff, Upload, LogIn, Camera } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';
import { uploadMediaToTelegram } from '../../utils/telegramMedia';

interface SignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogin: (prefillEmail?: string) => void;
}

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=400&q=80',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=80',
];

export const SignupModal: React.FC<SignupModalProps> = ({ isOpen, onClose, onOpenLogin }) => {
  const { signupWithEmail, loginWithEmail, checkUsernameAvailability, updateUserProfile, allAccounts } = useAuth();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState(AVATAR_PRESETS[0]);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarPreview, setPendingAvatarPreview] = useState<string | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [editorFile, setEditorFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isEmailRegistered, setIsEmailRegistered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'unavailable' | 'too_short'>('idle');
  const [usernameMessage, setUsernameMessage] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (pendingAvatarPreview) URL.revokeObjectURL(pendingAvatarPreview);
    };
  }, [pendingAvatarPreview]);

  useEffect(() => {
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (!cleanUser) {
      setUsernameStatus('idle');
      setUsernameMessage('');
      return;
    }
    if (cleanUser.length < 3) {
      setUsernameStatus('too_short');
      setUsernameMessage('Min 3 characters required');
      return;
    }

    // Instant local registered accounts check
    const isTakenLocally = allAccounts.some(acc => acc.username?.toLowerCase().trim() === cleanUser);
    if (isTakenLocally) {
      setUsernameStatus('unavailable');
      setUsernameMessage(`@${cleanUser} is not available`);
      return;
    }

    setUsernameStatus('checking');
    setUsernameMessage('Checking availability...');

    const timer = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(cleanUser);
        if (res.available) {
          setUsernameStatus('available');
          setUsernameMessage(`@${cleanUser} is available`);
        } else {
          setUsernameStatus('unavailable');
          setUsernameMessage(`@${cleanUser} is not available`);
        }
      } catch (err) {
        setUsernameStatus('idle');
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [username, checkUsernameAvailability, allAccounts]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('অনুগ্রহ করে একটি সঠিক ছবি (Image) নির্বাচন করুন।');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('প্রোফাইল ছবির সাইজ ১৫ MB-এর কম হতে হবে।');
      return;
    }
    setEditorFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanUser = username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const cleanName = displayName.trim();
    const cleanPass = password.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address (e.g. name@example.com)');
      return;
    }

    // Check duplicate email
    const normEmail = cleanEmail.toLowerCase();
    const isEmailTaken = allAccounts.some(acc => acc.email?.toLowerCase().trim() === normEmail);
    if (isEmailTaken) {
      if (cleanPass) {
        setLoading(true);
        try {
          await loginWithEmail(cleanEmail, cleanPass);
          onClose();
          return;
        } catch (loginErr: any) {
          setError('এই ইমেইলটি ইতোমধ্যে নিবন্ধিত। অনুগ্রহ করে সঠিক পাসওয়ার্ড দিয়ে লগইন করুন।');
          setIsEmailRegistered(true);
          setLoading(false);
          return;
        }
      }
      setError('এই ইমেইল দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। আপনি কি সরাসরি লগইন করতে চান?');
      setIsEmailRegistered(true);
      return;
    }

    if (!cleanUser || cleanUser.length < 3) {
      setError('Username must be at least 3 characters (letters, numbers, underscores)');
      return;
    }
    if (usernameStatus === 'unavailable') {
      setError(`ইউজারনেম @${cleanUser} ইতোমধ্যে নেওয়া হয়ে গেছে! অন্য একটি ইউনিক ইউজারনেম দিন।`);
      return;
    }

    // Explicit real-time check to ensure uniqueness
    const isAvailable = await checkUsernameAvailability(cleanUser);
    if (!isAvailable.available) {
      setError(`ইউজারনেম @${cleanUser} ইতোমধ্যে অন্য কেউ ব্যবহার করছে! একই ইউজারনেম একাধিক ব্যক্তি দিতে পারবে না।`);
      return;
    }

    if (!cleanName) {
      setError('Please enter your full name');
      return;
    }
    if (!cleanPass || cleanPass.length < 8) {
      setError('Password must be at least 8 characters long (পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে)');
      return;
    }
    if (cleanPass !== confirmPassword.trim()) {
      setError('Passwords do not match');
      return;
    }

    setError(null);
    setIsEmailRegistered(false);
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
      const msg = err.message || '';
      if (msg.includes('already registered')) {
        setError('এই ইমেইল দিয়ে ইতোমধ্যে একটি অ্যাকাউন্ট রয়েছে। অনুগ্রহ করে আপনার পাসওয়ার্ড দিয়ে লগইন করুন।');
        setIsEmailRegistered(true);
      } else {
        setError(msg || 'Signup failed. Please try another username or email.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        <div key="signup-modal-backdrop" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0"
          />

          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 15 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="w-full max-w-sm bg-white dark:bg-neutral-950 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-950 dark:text-white"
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

            <div className="space-y-0.5">
              <h2 className="font-bold text-base text-neutral-950 dark:text-white">Create New Account</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Join the photography & storytelling community on Social City.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-2xl text-xs space-y-2.5 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400">
                <div className="flex items-start space-x-2">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-500" />
                  <span className="leading-snug">{error}</span>
                </div>
                {isEmailRegistered && (
                  <button
                    type="button"
                    onClick={() => onOpenLogin(email.trim())}
                    className="w-full py-2 px-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 active:scale-98 text-white dark:text-neutral-950 font-semibold text-xs flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
                  >
                    <LogIn size={14} />
                    <span>সরাসরি লগইন করুন (Log In to This Account)</span>
                  </button>
                )}
              </div>
            )}

            {/* Avatar Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                  Choose Profile Picture
                </label>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={() => setShowCameraModal(true)}
                    className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                  >
                    <Camera size={11} />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-900 dark:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                  >
                    <Upload size={11} />
                    <span>Gallery</span>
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
                    <img
                      src={pendingAvatarPreview}
                      alt="Uploaded avatar"
                      className="w-9 h-9 rounded-full object-cover"
                    />
                    <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center">
                      <Check size={8} className="stroke-[3]" />
                    </span>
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
                    <img
                      src={preset}
                      alt="Preset"
                      className="w-9 h-9 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    {!pendingAvatarPreview && selectedAvatar === preset && (
                      <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 flex items-center justify-center">
                        <Check size={8} className="stroke-[3]" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="your.email@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full mt-1 bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                    Username (@handle)
                  </label>
                  {usernameStatus === 'checking' && (
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-300 font-medium flex items-center space-x-1">
                      <span className="w-2.5 h-2.5 border border-neutral-900 dark:border-white border-t-transparent rounded-full animate-spin inline-block" />
                      <span>Checking...</span>
                    </span>
                  )}
                  {usernameStatus === 'available' && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center space-x-1">
                      <Check size={11} className="stroke-[3]" />
                      <span>Available</span>
                    </span>
                  )}
                  {usernameStatus === 'unavailable' && (
                    <span className="text-[10px] text-rose-500 font-bold flex items-center space-x-1">
                      <AlertCircle size={11} />
                      <span>Unavailable</span>
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="creative_artist (min 3 chars)"
                  value={username}
                  onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''))}
                  className={`w-full mt-1 bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 transition-all border ${
                    usernameStatus === 'unavailable'
                      ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:ring-rose-500'
                      : usernameStatus === 'available'
                      ? 'border-emerald-500/80 focus:ring-emerald-500'
                      : 'border-neutral-200 dark:border-neutral-800 focus:ring-neutral-950 dark:focus:ring-white'
                  }`}
                />
                {usernameStatus === 'unavailable' && (
                  <p className="mt-1 text-[11px] text-rose-500 font-semibold flex items-center space-x-1">
                    <AlertCircle size={12} className="shrink-0" />
                    <span>@{username} is not available (এই ইউজারনেম নেওয়া যাবে না)</span>
                  </p>
                )}
                {usernameStatus === 'available' && (
                  <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium flex items-center space-x-1">
                    <Check size={12} className="shrink-0" />
                    <span>@{username} is available</span>
                  </p>
                )}
                {usernameStatus === 'too_short' && (
                  <p className="mt-1 text-[10px] text-neutral-400">
                    Must be at least 3 characters
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Full Display Name
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  className="w-full mt-1 bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                    Password (min 8 chars)
                  </label>
                  <span className={`text-[10px] font-semibold ${password.length >= 8 ? 'text-emerald-500' : 'text-neutral-500 dark:text-neutral-400'}`}>
                    {password.length >= 8 ? '8+ chars ready' : 'Min 8 chars required'}
                  </span>
                </div>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Create secure password (min. 8 characters)"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Confirm Password
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Repeat password (min. 8 characters)"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className={`w-full mt-1 bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 border ${
                    confirmPassword && confirmPassword !== password
                      ? 'border-rose-500 focus:ring-rose-500'
                      : 'border-neutral-200 dark:border-neutral-800 focus:ring-neutral-950 dark:focus:ring-white'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={loading || usernameStatus === 'unavailable' || usernameStatus === 'checking'}
                className="w-full mt-2 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center space-x-2">
                    <span className="w-3.5 h-3.5 border-2 border-white dark:border-neutral-950 border-t-transparent rounded-full animate-spin" />
                    <span>Creating Account...</span>
                  </span>
                ) : (
                  <>
                    <UserPlus size={14} />
                    <span>Sign Up & Continue</span>
                  </>
                )}
              </button>
            </form>

            {/* Switch to Login */}
            <div className="pt-2.5 text-center text-xs text-neutral-500 dark:text-neutral-400 border-t border-neutral-200 dark:border-neutral-800">
              <span>Already have an account? </span>
              <button
                onClick={() => {
                  onClose();
                  onOpenLogin();
                }}
                className="text-neutral-950 dark:text-white font-bold hover:underline underline-offset-2 cursor-pointer"
              >
                Log in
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
