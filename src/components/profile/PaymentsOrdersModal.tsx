import React, { useState } from 'react';
import { 
  CreditCard, 
  X, 
  Crown, 
  CheckCircle2, 
  Clock, 
  Receipt, 
  ArrowUpRight,
  ShieldCheck
} from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';

interface PaymentsOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PaymentsOrdersModal: React.FC<PaymentsOrdersModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const { paymentGatewaySettings } = useAdmin();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 shadow-2xl border border-neutral-200 dark:border-neutral-800 space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar"
      >
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
              <CreditCard size={20} />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-neutral-900 dark:text-white">
                Orders and Payments
              </h3>
              <span className="text-[10px] text-neutral-400">Manage VIP billing & receipts</span>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white">
            <X size={18} />
          </button>
        </div>

        {/* Current VIP Status Card */}
        <div className="p-4 rounded-2xl bg-gradient-to-tr from-amber-500/20 via-yellow-500/10 to-transparent border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Crown size={20} className="text-amber-500 fill-amber-500" />
              <span className="font-bold text-xs">Gold Crown VIP Membership</span>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
              currentUser?.hasGoldCrown ? 'bg-amber-500 text-black' : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
            }`}>
              {currentUser?.hasGoldCrown ? 'Active VIP' : 'Free Tier'}
            </span>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
            {currentUser?.hasGoldCrown
              ? 'Your Golden Profile Ring & VIP Creator Badge are active!'
              : 'Upgrade to Gold Crown VIP to unlock the royal profile ring and priority creator visibility.'}
          </p>
        </div>

        {/* Payment Gateways Info */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
            Integrated Payment Gateways
          </span>

          <div className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-pink-500/10 border border-pink-500/20 text-pink-600 dark:text-pink-400 font-bold">
              <span>bKash Personal Send Money</span>
              <span className="font-mono text-xs">{paymentGatewaySettings?.bkashNumber || '01700000000'}</span>
            </div>
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 font-bold">
              <span>Nagad Personal Send Money</span>
              <span className="font-mono text-xs">{paymentGatewaySettings?.nagadNumber || '01800000000'}</span>
            </div>
          </div>
        </div>

        {/* Recent Transactions / Receipts */}
        <div className="space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
            Billing History
          </span>

          <div className="space-y-2">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800/60 text-xs">
              <div className="flex items-center space-x-2">
                <Receipt size={16} className="text-neutral-400" />
                <div>
                  <span className="font-bold block">Account Registration</span>
                  <span className="text-[10px] text-neutral-400">Android Photo Ecosystem</span>
                </div>
              </div>
              <span className="font-bold text-emerald-500">Free</span>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold"
        >
          Close
        </button>
      </motion.div>
    </div>
  );
};
