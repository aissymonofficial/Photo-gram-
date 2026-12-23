import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  X,
  Send,
  Loader2,
  Image as ImageIcon,
  Film,
  AlertCircle,
  Heart,
  MessageCircle,
  Users,
  Bookmark,
  Repeat2,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { BoostOrder, BoostServiceType } from '../../types';
import {
  BOOST_PAYMENT_METHODS,
  formatMoney,
  getFulfillmentStatusTone,
  getPaymentStatusTone,
} from '../../utils/boostPricing';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

interface MyBoostOrdersSectionProps {
  onOpenPost?: (postId: string) => void;
}

const getServiceIcon = (service: BoostServiceType) => {
  if (service === 'likes') return Heart;
  if (service === 'comments') return MessageCircle;
  if (service === 'followers') return Users;
  if (service === 'saves') return Bookmark;
  return Repeat2;
};

const formatDateTime = (value: unknown): string => {
  if (!value) return '—';
  const d = parseFirestoreDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const MyBoostOrdersSection: React.FC<MyBoostOrdersSectionProps> = ({ onOpenPost }) => {
  const { currentUser, firebaseUser } = useAuth();
  const [orders, setOrders] = useState<BoostOrder[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setOrders([]);
      return;
    }

    const q = query(
      collection(db, 'boostOrders'),
      where('customerId', '==', currentUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as BoostOrder[];
        list.sort(
          (a, b) =>
            parseFirestoreDate(b.createdAt).getTime() -
            parseFirestoreDate(a.createdAt).getTime()
        );
        setOrders(list);
      },
      (err) => {
        console.warn('My boost orders sync note:', err);
      }
    );

    return () => unsub();
  }, [currentUser?.uid, firebaseUser?.uid, firebaseUser?.isAnonymous]);

  const handleSendReply = async (order: BoostOrder) => {
    if (!currentUser?.uid || sendingReplyId) return;
    const text = (replyDrafts[order.id] || '').trim();
    if (!text) return;
    setErrorMsg(null);
    setSendingReplyId(order.id);
    try {
      const nextHistory = [
        ...(Array.isArray(order.history) ? order.history : []),
        {
          timestamp: new Date().toISOString(),
          actorId: currentUser.uid,
          actorUsername: currentUser.username || 'user',
          actorRole: 'customer' as const,
          action: 'Customer Provided Additional Info',
          note: text,
        },
      ];
      await updateDoc(doc(db, 'boostOrders', order.id), {
        customerResponseNote: text,
        paymentStatus: 'Payment Verification Pending',
        history: nextHistory,
        updatedAt: serverTimestamp(),
      });
      setReplyDrafts((prev) => ({ ...prev, [order.id]: '' }));
      setSuccessMsg(`Additional info sent for Order ${order.orderNumber}.`);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'তথ্য পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSendingReplyId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
          <TrendingUp size={12} className="text-neutral-700 dark:text-neutral-300" />
          <span>My Boost Orders ({orders.length})</span>
        </span>
      </div>

      {successMsg && (
        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-1.5">
          <AlertCircle size={13} />
          <span>{errorMsg}</span>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800 text-center text-xs text-neutral-400 space-y-1">
          <TrendingUp size={20} className="mx-auto opacity-50" />
          <p>No boost orders placed yet. Open any eligible post menu and tap Boost.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((order) => {
            const isExpanded = expandedId === order.id;
            const methodMeta = BOOST_PAYMENT_METHODS.find((m) => m.key === order.paymentMethod);

            return (
              <div
                key={order.id}
                className="rounded-2xl bg-neutral-50 dark:bg-neutral-900/70 border border-neutral-200/80 dark:border-neutral-800 overflow-hidden text-xs"
              >
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  className="w-full p-3 flex items-start justify-between gap-2.5 text-left cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0 flex items-center justify-center">
                    {order.targetPostThumbnailUrl ? (
                      <img
                        src={order.targetPostThumbnailUrl}
                        alt="Target post"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : order.targetPostMediaType === 'video' ? (
                      <Film size={16} className="text-neutral-500" />
                    ) : (
                      <ImageIcon size={16} className="text-neutral-500" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="font-mono font-extrabold text-[11px]">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getPaymentStatusTone(
                          order.paymentStatus
                        )}`}
                      >
                        {order.paymentStatus}
                      </span>
                    </div>

                    <div className="flex items-center flex-wrap gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getFulfillmentStatusTone(
                          order.fulfillmentStatus
                        )}`}
                      >
                        Fulfillment: {order.fulfillmentStatus}
                      </span>
                      <span className="text-[10px] font-mono text-neutral-500">
                        {methodMeta?.label || order.paymentMethod.toUpperCase()} • {order.trxId}
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        {formatDateTime(order.createdAt)}
                      </span>
                    </div>

                    {Array.isArray(order.services) && order.services.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-neutral-600 dark:text-neutral-300">
                        <span>
                          {order.services
                            .map((s) => `${s.requestedQuantity.toLocaleString()} ${s.label || s.serviceType}`)
                            .join(' • ')}
                        </span>
                        {(() => {
                          const reqSum = order.services.reduce(
                            (acc, s) => acc + (Number(s.requestedQuantity) || 0),
                            0
                          );
                          const delSum = order.services.reduce(
                            (acc, s) => acc + (Number(s.deliveredQuantity) || 0),
                            0
                          );
                          if (reqSum <= 0 || delSum <= 0) return null;
                          const pct = Math.min(100, Math.round((delSum / reqSum) * 100));
                          return (
                            <span className="font-mono font-bold text-neutral-900 dark:text-white">
                              {pct}%
                            </span>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end shrink-0 space-y-1">
                    <span className="font-black text-neutral-950 dark:text-white tabular-nums">
                      {formatMoney(order.totalAmount, order.currency)}
                    </span>
                    {isExpanded ? (
                      <ChevronUp size={15} className="text-neutral-400" />
                    ) : (
                      <ChevronDown size={15} className="text-neutral-400" />
                    )}
                  </div>
                </button>

                {/* Inline Additional Info Request Prompt */}
                {order.paymentStatus === 'Additional Info Requested' && (
                  <div className="mx-3 mb-3 p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 space-y-2">
                    <p className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                      Admin requested info:{' '}
                      {order.additionalInfoRequest || 'Please provide clearer payment details.'}
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Reply with TrxID / sender number / clarification..."
                        value={replyDrafts[order.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-sky-500/30 text-[11px] focus:outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={sendingReplyId === order.id || !(replyDrafts[order.id] || '').trim()}
                        onClick={() => handleSendReply(order)}
                        className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {sendingReplyId === order.id ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Send size={12} />
                        )}
                        <span>Send</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-neutral-200 dark:border-neutral-800 p-3 space-y-3 bg-white/60 dark:bg-neutral-950/60">
                    {/* Per-service Progress */}
                    <div className="space-y-2">
                      {(order.services || []).map((svc) => {
                        const Icon = getServiceIcon(svc.serviceType);
                        const pct =
                          svc.requestedQuantity > 0
                            ? Math.min(100, Math.round((svc.deliveredQuantity / svc.requestedQuantity) * 100))
                            : 0;
                        return (
                          <div
                            key={svc.serviceType}
                            className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold capitalize flex items-center gap-1.5 text-[11px]">
                                <Icon size={12} className="text-neutral-700 dark:text-neutral-300" />
                                <span>{svc.label || svc.serviceType}</span>
                                {svc.packageLabel && (
                                  <span className="text-[9px] font-normal text-neutral-400">
                                    ({svc.packageLabel})
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] font-mono font-bold text-neutral-900 dark:text-white tabular-nums">
                                  {pct}%
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold border ${getFulfillmentStatusTone(
                                    svc.fulfillmentStatus
                                  )}`}
                                >
                                  {svc.fulfillmentStatus}
                                </span>
                              </div>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                              <div
                                className="h-full bg-neutral-950 dark:bg-white transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-neutral-500 font-mono">
                              <span>
                                Req: {svc.requestedQuantity.toLocaleString()} • Del:{' '}
                                {svc.deliveredQuantity.toLocaleString()}
                              </span>
                              <span>Rem: {svc.remainingQuantity.toLocaleString()}</span>
                            </div>
                            {svc.adminNote && (
                              <p className="text-[10px] text-neutral-500">Update: {svc.adminNote}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Rejection / Admin / Refund notes */}
                    {order.rejectionReason && (
                      <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-[11px] text-rose-500">
                        <strong>Rejection Reason:</strong> {order.rejectionReason}
                      </div>
                    )}
                    {order.adminNotes && (
                      <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px]">
                        <strong>Admin Note:</strong> {order.adminNotes}
                      </div>
                    )}
                    {order.refundNote && (
                      <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-700 dark:text-neutral-300">
                        <strong>Refund / Cancel Note:</strong> {order.refundNote}
                      </div>
                    )}

                    {/* Quick actions: Open post & Inspect screenshot */}
                    <div className="flex flex-wrap gap-2">
                      {onOpenPost && order.targetPostId && (
                        <button
                          type="button"
                          onClick={() => onOpenPost(order.targetPostId)}
                          className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} />
                          <span>View Target Post</span>
                        </button>
                      )}
                      {order.screenshotUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(order.screenshotUrl)}
                          className="px-3 py-1.5 rounded-lg bg-neutral-200 dark:bg-neutral-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon size={12} />
                          <span>View Screenshot</span>
                        </button>
                      )}
                    </div>

                    {/* History */}
                    {Array.isArray(order.history) && order.history.length > 0 && (
                      <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1">
                          <Clock size={10} />
                          <span>History</span>
                        </span>
                        {[...order.history].reverse().map((h, i) => (
                          <div
                            key={`${h.timestamp}_${i}`}
                            className="flex items-start justify-between gap-2 text-[10px]"
                          >
                            <div>
                              <span className="font-bold">{h.action}</span>
                              {h.note && <p className="text-neutral-500">{h.note}</p>}
                            </div>
                            <span className="text-[9px] text-neutral-400 shrink-0">
                              {formatDateTime(h.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white cursor-pointer"
            aria-label="Close screenshot"
          >
            <X size={20} />
          </button>
          <img
            src={lightboxUrl}
            alt="Payment screenshot"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
};
