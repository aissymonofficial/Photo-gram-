import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Smartphone,
  Key,
  MessageSquare,
  Check,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface TwoFactorAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TwoFactorAuthModal: React.FC<TwoFactorAuthModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateUserProfile } = useAuth();
  const [authAppEnabled, setAuthAppEnabled] = useState(false);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [whatsappEnabled, setWhatsappEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const saved = currentUser?.preferences?.twoFactor;
    setAuthAppEnabled(Boolean(saved?.authAppEnabled ?? false));
    setSmsEnabled(Boolean(saved?.smsEnabled ?? true));
    setWhatsappEnabled(Boolean(saved?.whatsappEnabled ?? false));
    setSaveError(null);
    setSavedSuccess(false);
  }, [isOpen, currentUser?.uid, currentUser?.preferences?.twoFactor]);

  if (!isOpen) return null;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateUserProfile({
        preferences: {
          ...(currentUser?.preferences || {}),
          twoFactor: {
            authAppEnabled,
            smsEnabled,
            whatsappEnabled,
            updatedAt: new Date().toISOString(),
          },
        },
      });
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 900);
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save 2FA settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
      {/* Full-Screen Top Header */}
      <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
          aria-label="Back"
        >
          <ArrowLeft size={21} />
        </button>
        <span className="font-bold text-sm tracking-tight">Two-Factor Authentication (2FA)</span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
          {/* Security Notice */}
          <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/60 flex items-start space-x-2.5 text-xs text-neutral-600 dark:text-neutral-300">
            <AlertCircle size={16} className="text-amber-500 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              Your verification preferences are synced to your account security profile.
            </p>
          </div>

          {saveError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
              {saveError}
            </div>
          )}

          {/* Methods List */}
          <div className="space-y-2.5">
            {/* Method 1: Authentication App */}
            <label className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 cursor-pointer">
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
                onChange={(e) => setAuthAppEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 accent-amber-500"
              />
            </label>

            {/* Method 2: Text Message SMS */}
            <label className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 cursor-pointer">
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
                onChange={(e) => setSmsEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 accent-amber-500"
              />
            </label>

            {/* Method 3: WhatsApp */}
            <label className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-200/60 dark:border-neutral-800 cursor-pointer">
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
                onChange={(e) => setWhatsappEnabled(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 accent-amber-500"
              />
            </label>
          </div>

          {/* Action Button */}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold active:scale-95 transition-all flex items-center justify-center space-x-1.5 shadow-md disabled:opacity-60 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : savedSuccess ? (
              <>
                <Check size={14} className="text-emerald-500" />
                <span>Saved Successfully!</span>
              </>
            ) : (
              <span>Save 2FA Settings</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
