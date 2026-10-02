import React, { useState } from 'react';
import { 
  ShieldCheck, 
  X, 
  Smartphone, 
  Key, 
  MessageSquare, 
  Check, 
  ChevronRight, 
  AlertCircle 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface TwoFactorAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TwoFactorAuthModal: React.FC<TwoFactorAuthModalProps> = ({ isOpen, onClose }) => {
  const [authAppEnabled, setAuthAppEnabled] = useState(false);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSave = () => {
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                Two-Factor Authentication (2FA)
              </h3>
              <span className="text-[10px] text-neutral-400">Choose your security method</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Security Notice */}
        <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/60 flex items-start space-x-2.5 text-xs text-neutral-600 dark:text-neutral-300">
          <AlertCircle size={16} className="text-amber-500 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-relaxed">
            We will ask for a security code whenever you log in on a new device.
          </p>
        </div>

        {/* Methods List */}
        <div className="space-y-2.5">
          {/* Method 1: Authentication App */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <Key size={18} className="text-neutral-500" />
              <div>
                <span className="text-xs font-bold block">Authentication App (Recommended)</span>
                <span className="text-[10px] text-neutral-400">Google Authenticator or Duo Mobile</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={authAppEnabled}
              onChange={e => setAuthAppEnabled(e.target.checked)}
              className="w-4 h-4 rounded text-amber-500 accent-amber-500"
            />
          </div>

          {/* Method 2: Text Message SMS */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <Smartphone size={18} className="text-neutral-500" />
              <div>
                <span className="text-xs font-bold block">Text Message (SMS)</span>
                <span className="text-[10px] text-neutral-400">Receive 6-digit OTP on phone</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={smsEnabled}
              onChange={e => setSmsEnabled(e.target.checked)}
              className="w-4 h-4 rounded text-amber-500 accent-amber-500"
            />
          </div>

          {/* Method 3: WhatsApp */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800">
            <div className="flex items-center space-x-3">
              <MessageSquare size={18} className="text-neutral-500" />
              <div>
                <span className="text-xs font-bold block">WhatsApp</span>
                <span className="text-[10px] text-neutral-400">Receive code via official bot</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={whatsappEnabled}
              onChange={e => setWhatsappEnabled(e.target.checked)}
              className="w-4 h-4 rounded text-amber-500 accent-amber-500"
            />
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={handleSave}
          className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold active:scale-95 transition-all flex items-center justify-center space-x-1.5 shadow-md"
        >
          {savedSuccess ? (
            <>
              <Check size={14} className="text-emerald-500" />
              <span>Saved Successfully!</span>
            </>
          ) : (
            <span>Save 2FA Settings</span>
          )}
        </button>
      </motion.div>
    </div>
  );
};
