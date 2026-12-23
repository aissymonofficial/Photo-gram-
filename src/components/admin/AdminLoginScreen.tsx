import React, { useState } from 'react';
import { Shield, Lock, Crown, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';

export const AdminLoginScreen: React.FC = () => {
  const { authenticateAdmin, hasAdminPin, closeAdminPanel } = useAdmin();
  const { currentUser } = useAuth();
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isSuperAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  const handleAuthorize = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!currentUser) {
      setError('Please log in with your registered admin account first.');
      return;
    }

    if (!isSuperAdmin) {
      setError('Access Denied: Your account does not have Admin privileges assigned in the database.');
      return;
    }

    if (hasAdminPin && !/^\d{4}$/.test(pin.trim())) {
      setError('অনুগ্রহ করে আপনার ৪ ডিজিটের Admin Security PIN দিন।');
      return;
    }

    setError(null);
    setVerifying(true);
    try {
      const success = await authenticateAdmin(pin.trim());
      if (!success) {
        setError(
          hasAdminPin
            ? 'Security PIN সঠিক নয়। অনুগ্রহ করে সঠিক ৪ ডিজিটের PIN দিন।'
            : 'Authorization failed. Admin role could not be verified in the database.'
        );
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <form
      onSubmit={handleAuthorize}
      className="w-full h-full flex flex-col items-center justify-between p-5 bg-white dark:bg-black text-neutral-950 dark:text-white select-none overflow-y-auto no-scrollbar"
    >
      {/* Top Header */}
      <div className="w-full flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={closeAdminPanel}
          className="text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 cursor-pointer"
        >
          ← ফিরে যান
        </button>
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[11px] font-bold">
          <Crown size={13} />
          <span>Social City</span>
        </div>
      </div>

      {/* Center Shield & Title */}
      <div className="flex flex-col items-center text-center space-y-3.5 my-auto max-w-[310px] w-full">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center shadow-lg shadow-amber-500/20">
          <Shield size={32} className="text-black" />
        </div>

        <div>
          <h1 className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
            Admin Authorization
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            {hasAdminPin
              ? 'ড্যাশবোর্ড আনলক করতে আপনার ৪ ডিজিটের Security PIN দিন।'
              : 'শুধুমাত্র অনুমোদিত এডমিন একাউন্টের জন্য সংরক্ষিত।'}
          </p>
        </div>

        {/* User Account Info Card */}
        <div className="w-full p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/80 border border-neutral-200 dark:border-neutral-800 text-left space-y-2">
          <div className="text-[10px] font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
            সংযুক্ত একাউন্ট
          </div>
          <div className="flex items-center space-x-2.5">
            <Avatar
              src={currentUser?.photoURL}
              alt={currentUser?.username || 'User'}
              size="md"
              hasGoldCrown={currentUser?.hasGoldCrown}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-neutral-950 dark:text-white truncate">
                {currentUser?.displayName || 'Unknown User'}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                @{currentUser?.username || 'unknown'} • {currentUser?.email || 'No email'}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-neutral-200 dark:border-neutral-800/80 text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">Role:</span>
            <span className={`font-bold px-2 py-0.5 rounded-md text-[10px] uppercase ${
              isSuperAdmin ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30'
            }`}>
              {currentUser?.role || 'user'}
            </span>
          </div>
        </div>

        {isSuperAdmin && hasAdminPin && (
          <div className="w-full text-left space-y-1">
            <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
              Security PIN (4 Digits)
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full px-3 py-2.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl text-sm tracking-[0.6em] text-center font-extrabold focus:outline-hidden focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        )}

        {error && (
          <div className="flex items-center space-x-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl text-left w-full">
            <ShieldAlert size={15} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Bottom Action */}
      <div className="w-full max-w-[310px] pb-3">
        {isSuperAdmin ? (
          <button
            type="submit"
            disabled={verifying}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black text-xs font-extrabold active:scale-95 flex items-center justify-center space-x-1.5 transition-all cursor-pointer"
          >
            <CheckCircle2 size={15} />
            <span>{verifying ? 'যাচাই হচ্ছে...' : 'ড্যাশবোর্ডে প্রবেশ করুন'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={closeAdminPanel}
            className="w-full py-2.5 px-4 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400 text-xs font-bold active:scale-95 flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <Lock size={14} />
            <span>অনুমোদন নেই</span>
          </button>
        )}
      </div>
    </form>
  );
};
