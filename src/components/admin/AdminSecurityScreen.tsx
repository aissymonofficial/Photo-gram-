import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Key, 
  Lock, 
  Smartphone, 
  Fingerprint, 
  Check, 
  AlertTriangle,
  History
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';

export const AdminSecurityScreen: React.FC = () => {
  const { lockAdminSession, hasAdminPin, updateAdminPin } = useAdmin();
  const { currentUser } = useAuth();
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; success: boolean } | null>(null);

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasAdminPin && !/^\d{4}$/.test(currentPin.trim())) {
      setStatusMessage({ text: 'Please enter your current 4-digit PIN.', success: false });
      return;
    }
    if (!/^\d{4}$/.test(newPin.trim())) {
      setStatusMessage({ text: 'New PIN must be exactly 4 numeric digits.', success: false });
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setStatusMessage({ text: 'PINs do not match.', success: false });
      return;
    }

    setSaving(true);
    setStatusMessage(null);
    try {
      await updateAdminPin(currentPin.trim(), newPin.trim());
      setStatusMessage({ text: 'Admin security passcode saved & encrypted successfully!', success: true });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } catch (err: any) {
      setStatusMessage({ text: err?.message || 'Failed to update security PIN.', success: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Security Status Header */}
      <div className="p-4 rounded-3xl bg-neutral-900 text-white border border-neutral-800 space-y-2">
        <div className="flex items-center space-x-2.5">
          <div className="p-2 rounded-2xl bg-amber-500 text-black">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 className="text-sm font-extrabold">Console Security Matrix</h2>
            <span className="text-[11px] text-neutral-400">
              {hasAdminPin ? '4-Digit Salted SHA-256 PIN Protection Active' : 'No Admin PIN configured yet'}
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs">
          <span className="text-neutral-400">Authorized Admin:</span>
          <span className="font-bold text-amber-400">@{currentUser?.username || 'admin'}</span>
        </div>
      </div>

      {/* Change PIN Card */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
          {hasAdminPin ? 'Update Admin Security PIN' : 'Set Admin Security PIN'}
        </span>

        {statusMessage && (
          <div className={`p-2.5 rounded-xl text-xs font-semibold ${
            statusMessage.success
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800'
          }`}>
            {statusMessage.text}
          </div>
        )}

        <form onSubmit={handleUpdatePin} className="space-y-3">
          {hasAdminPin && (
            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Current PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="••••"
                value={currentPin}
                onChange={e => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs tracking-widest text-center font-bold focus:outline-hidden"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                New 4-Digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="••••"
                value={newPin}
                onChange={e => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs tracking-widest text-center font-bold focus:outline-hidden"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Confirm PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="••••"
                value={confirmPin}
                onChange={e => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs tracking-widest text-center font-bold focus:outline-hidden"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 disabled:opacity-60 text-black text-xs font-bold shadow-md active:scale-98 cursor-pointer"
          >
            {saving ? 'Saving PIN...' : hasAdminPin ? 'Update Security PIN' : 'Enable Security PIN'}
          </button>
        </form>
      </div>

      {/* Lock Session Now */}
      <button
        onClick={lockAdminSession}
        className="w-full py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-red-500 text-xs font-bold active:scale-98 flex items-center justify-center space-x-2"
      >
        <Lock size={15} />
        <span>Lock Console Session Now</span>
      </button>
    </div>
  );
};
