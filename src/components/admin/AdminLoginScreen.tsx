import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Shield, Lock, Crown, ShieldAlert, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';

export const AdminLoginScreen: React.FC = () => {
  const { authenticateAdmin, closeAdminPanel } = useAdmin();
  const { currentUser } = useAuth();
  const [error, setError] = useState<string | null>(null);

  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isSuperAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  const handleAuthorize = () => {
    if (!currentUser) {
      setError('Please log in with your registered admin account first.');
      return;
    }

    if (!isSuperAdmin) {
      setError('Access Denied: Your account does not have Admin privileges assigned in the database.');
      return;
    }

    const success = authenticateAdmin();
    if (!success) {
      setError('Authorization failed. Admin role could not be verified in the database.');
    }
  };

  return (
    <div className="w-full h-full flex flex-col items-center justify-between p-6 bg-neutral-950 text-white select-none overflow-y-auto no-scrollbar">
      {/* Top Header */}
      <div className="w-full flex items-center justify-between pt-2">
        <button
          onClick={closeAdminPanel}
          className="text-xs font-bold text-neutral-400 hover:text-white px-3 py-1.5 rounded-full bg-neutral-900 border border-neutral-800"
        >
          ← Return to App
        </button>
        <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold">
          <Crown size={14} />
          <span>AiS SYMON</span>
        </div>
      </div>

      {/* Center Shield & Title */}
      <div className="flex flex-col items-center text-center space-y-4 my-auto max-w-[320px]">
        <div className="w-20 h-20 rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center shadow-2xl shadow-amber-500/20">
          <Shield size={38} className="text-black" />
        </div>

        <div>
          <h1 className="text-xl font-bold tracking-tight text-white flex items-center justify-center space-x-2">
            <span>Admin Authorization</span>
          </h1>
          <p className="text-xs text-neutral-400 mt-1">
            Access strictly restricted to verified Super Admins registered in the database.
          </p>
        </div>

        {/* User Account Info Card */}
        <div className="w-full p-3.5 rounded-2xl bg-neutral-900/80 border border-neutral-800 text-left space-y-2">
          <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
            Connected Account Identity
          </div>
          <div className="flex items-center space-x-3">
            <img 
              src={currentUser?.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=100&q=80'} 
              alt={currentUser?.username || 'User'} 
              className="w-10 h-10 rounded-full object-cover border border-neutral-700"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">
                {currentUser?.displayName || 'Unknown User'}
              </div>
              <div className="text-[11px] text-neutral-400 truncate">
                @{currentUser?.username || 'unknown'} • {currentUser?.email || 'No email'}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-neutral-800/80 text-[11px]">
            <span className="text-neutral-400">Database Role:</span>
            <span className={`font-bold px-2 py-0.5 rounded-md text-[10px] uppercase ${
              isSuperAdmin ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'
            }`}>
              {currentUser?.role || 'user'}
            </span>
          </div>
        </div>

        {error && (
          <div className="flex items-center space-x-2 text-xs text-red-400 bg-red-500/10 border border-red-500/30 p-2.5 rounded-xl text-left">
            <ShieldAlert size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Bottom Action */}
      <div className="w-full max-w-[320px] pb-4">
        {isSuperAdmin ? (
          <button
            onClick={handleAuthorize}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-sm font-bold shadow-lg shadow-amber-500/20 active:scale-98 flex items-center justify-center space-x-2 transition-all hover:brightness-105"
          >
            <CheckCircle2 size={18} />
            <span>Enter Admin Dashboard</span>
          </button>
        ) : (
          <button
            onClick={closeAdminPanel}
            className="w-full py-3 rounded-2xl bg-neutral-900 border border-neutral-800 text-neutral-400 text-sm font-bold active:scale-98 flex items-center justify-center space-x-2"
          >
            <Lock size={16} />
            <span>Access Blocked (Admin Role Required)</span>
          </button>
        )}
      </div>
    </div>
  );
};
