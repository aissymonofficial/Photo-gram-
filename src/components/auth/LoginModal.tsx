import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Lock, LogIn, ArrowRight, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSignup: () => void;
  initialEmail?: string;
}

export const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose, onOpenSignup, initialEmail }) => {
  const { loginWithEmail, resetPassword } = useAuth();
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
    if (isOpen) {
      setError(null);
      setResetNotice(null);
    }
  }, [initialEmail, isOpen]);

  if (!isOpen) return null;

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setError('পাসওয়ার্ড রিসেট করতে উপরে আপনার সঠিক ইমেইল ঠিকানা লিখুন।');
      setResetNotice(null);
      return;
    }
    setError(null);
    setResetNotice(null);
    setResetting(true);
    try {
      await resetPassword(cleanEmail, '');
      setResetNotice(`পাসওয়ার্ড রিসেট লিংক ${cleanEmail} ঠিকানায় পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার দেখুন।`);
    } catch (err: any) {
      setError(err?.message || 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি।');
    } finally {
      setResetting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    // Strict Email Validation (reject username or invalid formats)
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail) {
      setError('Please enter your email address');
      return;
    }
    if (!emailRegex.test(cleanEmail)) {
      setError('Please enter a valid email address (e.g. name@gmail.com). Logging in with a username is not allowed.');
      return;
    }
    if (!cleanPass) {
      setError('Please enter your password');
      return;
    }

    setError(null);
    setResetNotice(null);
    setLoading(true);

    try {
      await loginWithEmail(cleanEmail, cleanPass);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Login failed. Please verify your email and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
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
            <h2 className="font-bold text-base text-neutral-950 dark:text-white">Log In to Account</h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Access your photos, stories, reels, messages, and creator tools.
            </p>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs space-y-1.5">
              <div className="flex items-start space-x-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span className="leading-snug">{error}</span>
              </div>
            </div>
          )}

          {resetNotice && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-xs leading-snug">
              {resetNotice}
            </div>
          )}

          {/* Login Form: Strictly Email & Password */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 block mb-1">
                Email Address
              </label>
              <div className="relative flex items-center">
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@gmail.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full bg-neutral-50 dark:bg-neutral-900 rounded-xl px-3.5 py-2.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Password
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetting}
                  className="text-[11px] font-semibold text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white hover:underline cursor-pointer disabled:opacity-50"
                >
                  {resetting ? 'Sending...' : 'Forgot Password?'}
                </button>
              </div>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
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

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span className="flex items-center space-x-2">
                  <span className="w-3 h-3 border-2 border-white dark:border-neutral-950 border-t-transparent rounded-full animate-spin" />
                  <span>Logging in...</span>
                </span>
              ) : (
                <>
                  <span>Log In</span>
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </form>

          {/* Switch to Signup */}
          <div className="pt-2.5 text-center text-xs text-neutral-500 dark:text-neutral-400 border-t border-neutral-200 dark:border-neutral-800">
            <span>Don't have an account? </span>
            <button
              onClick={() => {
                onClose();
                onOpenSignup();
              }}
              className="text-neutral-950 dark:text-white font-bold hover:underline underline-offset-2 cursor-pointer"
            >
              Sign up
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
