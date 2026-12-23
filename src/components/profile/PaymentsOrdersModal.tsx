import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  Receipt,
  ShoppingBag,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { ShopOrder } from '../../types';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import { MyBoostOrdersSection } from '../boost/MyBoostOrdersSection';

interface PaymentsOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: 'all' | 'boost';
  onOpenPost?: (postId: string) => void;
}

export const PaymentsOrdersModal: React.FC<PaymentsOrdersModalProps> = ({
  isOpen,
  onClose,
  initialSection = 'all',
  onOpenPost,
}) => {
  const { currentUser } = useAuth();
  const { paymentSettings, goldCrownRequests } = useAdmin();
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);

  useEffect(() => {
    if (!isOpen || !currentUser?.uid) {
      setShopOrders([]);
      return;
    }

    const q = query(
      collection(db, 'shopOrders'),
      where('buyerUid', '==', currentUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list: ShopOrder[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as ShopOrder[];
        list.sort(
          (a, b) =>
            parseFirestoreDate(b.createdAt).getTime() -
            parseFirestoreDate(a.createdAt).getTime()
        );
        setShopOrders(list);
      },
      (err) => {
        console.warn('Orders sync note:', err);
      }
    );

    return () => unsub();
  }, [isOpen, currentUser?.uid]);

  if (!isOpen) return null;

  const myCrownRequests = (goldCrownRequests || []).filter(
    (r) => r.userId === currentUser?.uid
  );

  const renderStatusBadge = (status: string) => {
    if (status === 'approved' || status === 'delivered' || status === 'confirmed') {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[10px] font-bold uppercase">
          <CheckCircle2 size={10} />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'rejected' || status === 'cancelled') {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10px] font-bold uppercase">
          <XCircle size={10} />
          <span>{status}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-bold uppercase">
        <Clock size={10} />
        <span>{status}</span>
      </span>
    );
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
        <span className="font-bold text-sm tracking-tight">
          {initialSection === 'boost' ? 'My Boost Orders' : 'Orders and Payments'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
          {/* Real-time Boost Orders History */}
          {initialSection === 'boost' && (
            <MyBoostOrdersSection onOpenPost={onOpenPost} />
          )}

          {/* Current VIP Status Card */}
          <div className="p-4 rounded-2xl bg-gradient-to-tr from-amber-500/20 via-yellow-500/10 to-transparent border border-amber-500/30 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Crown size={20} className="text-amber-500 fill-amber-500" />
                <span className="font-bold text-xs">Gold Crown VIP Membership</span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  currentUser?.hasGoldCrown
                    ? 'bg-amber-500 text-black'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                }`}
              >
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
              {paymentSettings?.bkashNumber && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-pink-500/10 border border-pink-500/20 text-pink-600 dark:text-pink-400 font-bold">
                  <span>bKash ({paymentSettings.bkashType || 'Personal'})</span>
                  <span className="font-mono text-xs">{paymentSettings.bkashNumber}</span>
                </div>
              )}
              {paymentSettings?.nagadNumber && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/20 text-orange-600 dark:text-orange-400 font-bold">
                  <span>Nagad ({paymentSettings.nagadType || 'Personal'})</span>
                  <span className="font-mono text-xs">{paymentSettings.nagadNumber}</span>
                </div>
              )}
            </div>
          </div>

          {/* Real-time Boost Orders History (default view) */}
          {initialSection !== 'boost' && (
            <MyBoostOrdersSection onOpenPost={onOpenPost} />
          )}

          {/* Shop Orders */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
              Shop Orders ({shopOrders.length})
            </span>

            {shopOrders.length === 0 ? (
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 text-center text-xs text-neutral-400 space-y-1">
                <ShoppingBag size={20} className="mx-auto opacity-50" />
                <p>No marketplace orders placed yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {shopOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold truncate max-w-[190px]">
                        {order.items?.[0]?.title || `Order #${order.id.slice(-6).toUpperCase()}`}
                        {order.items && order.items.length > 1 ? ` +${order.items.length - 1}` : ''}
                      </span>
                      {renderStatusBadge(order.status)}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-neutral-500">
                      <span className="font-mono">
                        {order.paymentMethod.toUpperCase()} • {order.trxId}
                      </span>
                      <span className="font-extrabold text-amber-500">
                        {order.currency === 'USD' ? `$${order.totalAmount}` : `৳${order.totalAmount}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Gold Crown Billing History */}
          <div className="space-y-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-1">
              Membership Requests ({myCrownRequests.length})
            </span>

            {myCrownRequests.length === 0 ? (
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 text-center text-xs text-neutral-400 space-y-1">
                <Receipt size={20} className="mx-auto opacity-50" />
                <p>No Gold Crown payment receipts submitted.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {myCrownRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 text-xs"
                  >
                    <div>
                      <span className="font-bold block">{req.packageName}</span>
                      <span className="text-[10px] font-mono text-neutral-400">
                        {req.method.toUpperCase()} • TrxID: {req.trxId}
                      </span>
                    </div>
                    <div className="text-right space-y-1">
                      <span className="font-extrabold text-amber-500 block">৳{req.amount}</span>
                      {renderStatusBadge(req.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
