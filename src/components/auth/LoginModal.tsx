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
  const { loginWithEmail } = useAuth();
  const [email, setEmail] = useState(initialEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail, isOpen]);

  if (!isOpen) return null;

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
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="font-serif italic font-extrabold text-xl bg-gradient-to-r from-neutral-900 to-amber-600 dark:from-white dark:to-amber-400 bg-clip-text text-transparent">
                AiS SYMON
              </span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          <div className="space-y-1">
            <h2 className="font-bold text-base">Log In to Account</h2>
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

          {/* Login Form: Strictly Email & Password */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block mb-1">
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
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/60 dark:border-neutral-700/50"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 block mb-1">
                Password
              </label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl pl-3.5 pr-10 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 border border-neutral-200/60 dark:border-neutral-700/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs active:scale-98 transition-all flex items-center justify-center space-x-1.5 shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span className="flex items-center space-x-2">
                  <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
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
          <div className="pt-2 text-center text-xs text-neutral-500 dark:text-neutral-400 border-t border-neutral-100 dark:border-neutral-800">
            <span>Don't have an account? </span>
            <button
              onClick={() => {
                onClose();
                onOpenSignup();
              }}
              className="text-sky-500 font-bold hover:underline cursor-pointer"
            >
              Sign up
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
