import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  CheckCircle2,
  XCircle,
  MessageSquareMore,
  Clock,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  Save,
  Loader2,
  AlertCircle,
  Image as ImageIcon,
  Film,
  Heart,
  MessageCircle,
  Users,
  Bookmark,
  Repeat2,
  Copy,
  Check,
  ShieldCheck,
  Lock,
  RotateCcw,
  Play,
  Pause,
} from 'lucide-react';
import {
  BoostFulfillmentStatus,
  BoostOrder,
  BoostOrderServiceItem,
  BoostServiceType,
  Post,
  UserProfile,
} from '../../types';
import { useAdmin } from '../../context/AdminContext';
import {
  BOOST_PAYMENT_METHODS,
  formatMoney,
  getFulfillmentStatusTone,
  getPaymentStatusTone,
} from '../../utils/boostPricing';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';

interface AdminUserBoostOrdersSectionProps {
  user: UserProfile;
  darkSurface?: boolean;
  onNotify?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const FULFILLMENT_STATUS_OPTIONS: BoostFulfillmentStatus[] = [
  'Pending',
  'In Progress',
  'Paused',
  'Partially Completed',
  'Completed',
  'Cancelled',
];

const getServiceIcon = (service: BoostServiceType) => {
  if (service === 'likes') return Heart;
  if (service === 'comments') return MessageCircle;
  if (service === 'followers') return Users;
  if (service === 'saves') return Bookmark;
  return Repeat2;
};

const formatOrderTimestamp = (value: unknown): string => {
  if (!value) return '—';
  const d = parseFirestoreDate(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const AdminUserBoostOrdersSection: React.FC<AdminUserBoostOrdersSectionProps> = ({
  user,
  darkSurface = false,
  onNotify,
}) => {
  const {
    boostOrders,
    posts,
    verifyBoostOrderPayment,
    updateBoostOrderFulfillment,
    getBoostOrderInternalNote,
    saveBoostOrderInternalNote,
  } = useAdmin();

  const userOrders = useMemo(() => {
    return (boostOrders || [])
      .filter((o) => o.customerId === user.uid)
      .sort(
        (a, b) =>
          parseFirestoreDate(b.createdAt).getTime() -
          parseFirestoreDate(a.createdAt).getTime()
      );
  }, [boostOrders, user.uid]);

  const pendingCount = useMemo(
    () =>
      userOrders.filter(
        (o) =>
          o.paymentStatus === 'Payment Verification Pending' ||
          o.paymentStatus === 'Additional Info Requested'
      ).length,
    [userOrders]
  );

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [screenshotModalUrl, setScreenshotModalUrl] = useState<string | null>(null);
  const [previewPost, setPreviewPost] = useState<Post | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localToast, setLocalToast] = useState<{ text: string; type: 'success' | 'error' } | null>(
    null
  );

  // Per-order verification form state
  const [verifyNotes, setVerifyNotes] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});
  const [infoRequests, setInfoRequests] = useState<Record<string, string>>({});
  const [verifyMode, setVerifyMode] = useState<
    Record<string, 'none' | 'reject' | 'request_info' | 'refund'>
  >({});
  const [submittingVerifyId, setSubmittingVerifyId] = useState<string | null>(null);

  // Per-order private internal admin notes (stored in admin-only boostInternalNotes collection)
  const [internalNotes, setInternalNotes] = useState<Record<string, string>>({});
  const [savingInternalNoteId, setSavingInternalNoteId] = useState<string | null>(null);

  // Per-order fulfillment drafts
  const [fulfillmentDrafts, setFulfillmentDrafts] = useState<
    Record<
      string,
      {
        services: BoostOrderServiceItem[];
        adminNotes: string;
        refundNote: string;
      }
    >
  >({});
  const [savingFulfillmentId, setSavingFulfillmentId] = useState<string | null>(null);

  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    if (onNotify) {
      onNotify(text, type);
    } else {
      setLocalToast({ text, type });
      setTimeout(() => setLocalToast(null), 3200);
    }
  };

  const ensureDraft = (order: BoostOrder) => {
    if (fulfillmentDrafts[order.id]) return fulfillmentDrafts[order.id];
    return {
      services: (order.services || []).map((s) => ({
        ...s,
        deliveredQuantity: Number(s.deliveredQuantity) || 0,
        remainingQuantity: Math.max(0, (s.requestedQuantity || 0) - (Number(s.deliveredQuantity) || 0)),
        fulfillmentStatus: s.fulfillmentStatus || 'Pending',
        adminNote: s.adminNote || '',
      })),
      adminNotes: order.adminNotes || '',
      refundNote: order.refundNote || '',
    };
  };

  const updateServiceDraft = (
    order: BoostOrder,
    serviceType: BoostServiceType,
    patch: Partial<{
      deliveredQuantity: number;
      fulfillmentStatus: BoostFulfillmentStatus;
      adminNote: string;
    }>
  ) => {
    const current = ensureDraft(order);
    const updated = current.services.map((s) => {
      if (s.serviceType !== serviceType) return s;
      const nextDelivered =
        patch.deliveredQuantity !== undefined
          ? Math.max(0, Math.min(s.requestedQuantity, Math.floor(Number(patch.deliveredQuantity) || 0)))
          : s.deliveredQuantity;
      return {
        ...s,
        ...patch,
        deliveredQuantity: nextDelivered,
        remainingQuantity: Math.max(0, s.requestedQuantity - nextDelivered),
      };
    });
    setFulfillmentDrafts((prev) => ({
      ...prev,
      [order.id]: { ...current, services: updated },
    }));
  };

  const updateOrderNoteDraft = (
    order: BoostOrder,
    field: 'adminNotes' | 'refundNote',
    value: string
  ) => {
    const current = ensureDraft(order);
    setFulfillmentDrafts((prev) => ({
      ...prev,
      [order.id]: { ...current, [field]: value },
    }));
  };

  const handleCopy = async (text: string, key: string) => {
    await copyToClipboardSafe(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleToggleExpand = async (orderId: string) => {
    const nextId = expandedOrderId === orderId ? null : orderId;
    setExpandedOrderId(nextId);
    if (nextId && internalNotes[nextId] === undefined) {
      const loaded = await getBoostOrderInternalNote(nextId);
      setInternalNotes((prev) => ({ ...prev, [nextId]: loaded }));
    }
  };

  const handleSaveInternalNote = async (order: BoostOrder) => {
    if (savingInternalNoteId) return;
    setSavingInternalNoteId(order.id);
    try {
      await saveBoostOrderInternalNote(order.id, internalNotes[order.id] || '');
      notify(`Private internal note saved for Order ${order.orderNumber}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to save internal note.', 'error');
    } finally {
      setSavingInternalNoteId(null);
    }
  };

  const handleVerifyAction = async (
    order: BoostOrder,
    action: 'approve' | 'reject' | 'request_info' | 'refund'
  ) => {
    if (submittingVerifyId) return;
    if (action === 'reject' && !(rejectReasons[order.id] || '').trim()) {
      notify('Please enter a rejection reason before rejecting payment.', 'error');
      return;
    }
    if (action === 'refund' && !(refundReasons[order.id] || '').trim()) {
      notify('Please enter a refund note or reference before marking refunded.', 'error');
      return;
    }
    if (action === 'request_info' && !(infoRequests[order.id] || '').trim()) {
      notify('Please specify what additional information is required.', 'error');
      return;
    }

    setSubmittingVerifyId(order.id);
    try {
      await verifyBoostOrderPayment(order.id, action, {
        adminNotes: (verifyNotes[order.id] ?? order.adminNotes ?? '').trim(),
        reason: (rejectReasons[order.id] || '').trim(),
        refundNote: (refundReasons[order.id] || '').trim(),
        infoRequest: (infoRequests[order.id] || '').trim(),
      });
      setVerifyMode((prev) => ({ ...prev, [order.id]: 'none' }));
      notify(
        action === 'approve'
          ? `Order ${order.orderNumber} payment verified.`
          : action === 'reject'
          ? `Order ${order.orderNumber} payment rejected.`
          : action === 'refund'
          ? `Order ${order.orderNumber} marked as refunded.`
          : `Additional information requested for Order ${order.orderNumber}.`
      );
    } catch (err: any) {
      notify(err?.message || 'Failed to update verification status.', 'error');
    } finally {
      setSubmittingVerifyId(null);
    }
  };

  const handleBulkFulfillmentStatus = (order: BoostOrder, nextStatus: BoostFulfillmentStatus) => {
    const current = ensureDraft(order);
    const updated = current.services.map((s) => {
      const nextDelivered = nextStatus === 'Completed' ? s.requestedQuantity : s.deliveredQuantity;
      return {
        ...s,
        deliveredQuantity: nextDelivered,
        remainingQuantity: Math.max(0, s.requestedQuantity - nextDelivered),
        fulfillmentStatus: nextStatus,
      };
    });
    setFulfillmentDrafts((prev) => ({
      ...prev,
      [order.id]: { ...current, services: updated },
    }));
  };

  const handleSaveFulfillment = async (order: BoostOrder) => {
    if (savingFulfillmentId) return;
    const draft = ensureDraft(order);
    setSavingFulfillmentId(order.id);
    try {
      await updateBoostOrderFulfillment(
        order.id,
        draft.services,
        draft.adminNotes.trim(),
        draft.refundNote.trim()
      );
      setFulfillmentDrafts((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      notify(`Fulfillment progress saved for Order ${order.orderNumber}.`);
    } catch (err: any) {
      notify(err?.message || 'Failed to save fulfillment update.', 'error');
    } finally {
      setSavingFulfillmentId(null);
    }
  };

  const cardSurface = darkSurface
    ? 'bg-neutral-800/80 border-neutral-700/60 text-white'
    : 'bg-neutral-50 dark:bg-neutral-900/70 border-neutral-200/80 dark:border-neutral-800 text-neutral-900 dark:text-white';
  const itemSurface = darkSurface
    ? 'bg-black/40 border-neutral-700 text-neutral-100'
    : 'bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-neutral-100';
  const subText = darkSurface ? 'text-neutral-400' : 'text-neutral-500 dark:text-neutral-400';
  const inputClass = darkSurface
    ? 'bg-neutral-900 border-neutral-700 text-white placeholder-neutral-500'
    : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white placeholder-neutral-400';

  const getRealPost = (order: BoostOrder): Post | null => {
    const found = posts.find((p) => p.id === order.targetPostId);
    return found || null;
  };

  return (
    <div className={`p-3 rounded-2xl border space-y-2.5 ${cardSurface}`}>
      {/* Header */}
      <div
        className={`flex items-center justify-between border-b pb-2 ${
          darkSurface ? 'border-neutral-700/60' : 'border-neutral-200 dark:border-neutral-800'
        }`}
      >
        <div className="flex items-center space-x-2 min-w-0">
          <div
            className={`p-1.5 rounded-xl shrink-0 ${
              darkSurface
                ? 'bg-white/10 text-white'
                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white'
            }`}
          >
            <TrendingUp size={15} />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-black uppercase tracking-wider block truncate">
              Boost Orders
            </span>
            <span className={`text-[10px] block truncate ${subText}`}>
              Payment verification &amp; real fulfillment tracking
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {pendingCount > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                darkSurface
                  ? 'bg-white/10 text-white border-white/20'
                  : 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-black dark:border-white'
              }`}
            >
              {pendingCount} Pending
            </span>
          )}
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              darkSurface
                ? 'bg-neutral-700 text-neutral-200'
                : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            {userOrders.length} Total
          </span>
        </div>
      </div>

      {localToast && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            localToast.type === 'error'
              ? 'bg-rose-500/15 border border-rose-500/30 text-rose-500'
              : 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-500'
          }`}
        >
          {localToast.type === 'error' ? <AlertCircle size={14} /> : <CheckCircle2 size={14} />}
          <span>{localToast.text}</span>
        </div>
      )}

      {userOrders.length === 0 ? (
        <div
          className={`p-5 text-center rounded-2xl border ${
            darkSurface
              ? 'bg-black/30 border-neutral-800'
              : 'bg-white dark:bg-neutral-950 border-neutral-200/70 dark:border-neutral-800'
          }`}
        >
          <TrendingUp size={24} className="mx-auto text-neutral-500 opacity-50 mb-1.5" />
          <p className={`text-xs font-semibold ${subText}`}>
            No boost orders submitted by @{user.username} yet.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {userOrders.map((order) => {
            const isExpanded = expandedOrderId === order.id;
            const draft = ensureDraft(order);
            const methodMeta = BOOST_PAYMENT_METHODS.find((m) => m.key === order.paymentMethod);
            const realPost = getRealPost(order);
            const targetThumb =
              realPost?.coverImageUrl ||
              realPost?.imageUrl ||
              order.targetPostThumbnailUrl ||
              '';
            const mode = verifyMode[order.id] || 'none';
            const isVideo =
              order.targetPostMediaType === 'video' || Boolean(realPost?.videoUrl);

            return (
              <div key={order.id} className={`rounded-2xl border overflow-hidden ${itemSurface}`}>
                {/* Summary Header */}
                <button
                  type="button"
                  onClick={() => void handleToggleExpand(order.id)}
                  className="w-full p-3 text-left flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-xs font-black font-mono">{order.orderNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getPaymentStatusTone(
                          order.paymentStatus
                        )}`}
                      >
                        {order.paymentStatus}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${getFulfillmentStatusTone(
                          order.fulfillmentStatus
                        )}`}
                      >
                        {order.fulfillmentStatus}
                      </span>
                    </div>

                    <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] ${subText}`}>
                      <span>{formatOrderTimestamp(order.createdAt)}</span>
                      <span className="font-mono uppercase">
                        {methodMeta?.label || order.paymentMethod} • {order.trxId}
                      </span>
                      {(() => {
                        const reqSum = (order.services || []).reduce(
                          (acc, s) => acc + (Number(s.requestedQuantity) || 0),
                          0
                        );
                        const delSum = (order.services || []).reduce(
                          (acc, s) => acc + (Number(s.deliveredQuantity) || 0),
                          0
                        );
                        if (reqSum <= 0 || delSum <= 0) return null;
                        const pct = Math.min(100, Math.round((delSum / reqSum) * 100));
                        return (
                          <span className="font-mono font-bold text-neutral-900 dark:text-white">
                            {pct}% delivered
                          </span>
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {(order.services || []).map((svc) => {
                        const Icon = getServiceIcon(svc.serviceType);
                        return (
                          <span
                            key={svc.serviceType}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                              darkSurface
                                ? 'bg-neutral-800 text-neutral-200'
                                : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            <Icon size={10} />
                            <span className="capitalize">
                              {svc.requestedQuantity.toLocaleString()} {svc.serviceType}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col items-end shrink-0 space-y-1">
                    <span
                      className={`text-sm font-black tabular-nums ${
                        darkSurface ? 'text-white' : 'text-neutral-950 dark:text-white'
                      }`}
                    >
                      {formatMoney(order.totalAmount, order.currency)}
                    </span>
                    <span className={`text-[10px] ${subText}`}>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </span>
                  </div>
                </button>

                {/* Expanded Order Details */}
                {isExpanded && (
                  <div
                    className={`border-t p-3 space-y-3 ${
                      darkSurface
                        ? 'border-neutral-800 bg-neutral-950/60'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40'
                    }`}
                  >
                    {/* Target Post & Screenshot Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Target Post */}
                      <div className={`p-2.5 rounded-xl border space-y-2 ${itemSurface}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${subText}`}>
                          Target Post / Video
                        </span>
                        <div className="flex items-center gap-2.5">
                          <div className="w-14 h-14 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0 relative flex items-center justify-center">
                            {targetThumb ? (
                              <img
                                src={targetThumb}
                                alt="Target post"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : isVideo ? (
                              <Film size={18} className="text-neutral-500" />
                            ) : (
                              <ImageIcon size={18} className="text-neutral-500" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-[11px] font-semibold line-clamp-2">
                              {realPost?.caption || order.targetPostCaption || 'No caption'}
                            </p>
                            <p className={`text-[10px] truncate ${subText}`}>
                              Owner: @{order.targetPostOwnerUsername || user.username}
                            </p>
                            <p className={`text-[9px] font-mono truncate ${subText}`}>
                              ID: {order.targetPostId}
                            </p>
                          </div>
                        </div>
                        {realPost ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPost(realPost)}
                            className="w-full py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Eye size={12} />
                            <span>View Real Post / Video</span>
                          </button>
                        ) : (
                          <p className="text-[10px] text-amber-500 font-semibold">
                            Post is no longer loaded in current feed or was deleted.
                          </p>
                        )}
                      </div>

                      {/* Payment Proof */}
                      <div className={`p-2.5 rounded-xl border space-y-2 ${itemSurface}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${subText}`}>
                          Payment Proof
                        </span>
                        <div className="flex items-start gap-2.5">
                          {order.screenshotUrl ? (
                            <button
                              type="button"
                              onClick={() => setScreenshotModalUrl(order.screenshotUrl)}
                              className="w-16 h-16 rounded-xl overflow-hidden border border-neutral-300 dark:border-neutral-700 shrink-0 relative group cursor-pointer"
                              title="Click to inspect screenshot"
                            >
                              <img
                                src={order.screenshotUrl}
                                alt="Payment screenshot"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                                <Eye size={14} />
                              </span>
                            </button>
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center shrink-0">
                              <ImageIcon size={18} className="text-neutral-500" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-1 text-[10px]">
                            <div className="flex items-center justify-between gap-1">
                              <span className={subText}>Method</span>
                              <span className="font-bold">
                                {methodMeta?.label || order.paymentMethod.toUpperCase()}
                                {order.paymentAccountType ? ` (${order.paymentAccountType})` : ''}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className={subText}>Receiver</span>
                              <span className="font-mono font-semibold truncate">
                                {order.paymentDestinationNumber || '—'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className={subText}>TrxID</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(order.trxId, `trx_${order.id}`)}
                                className="font-mono font-bold inline-flex items-center gap-1 hover:opacity-75 cursor-pointer"
                              >
                                <span className="truncate max-w-[100px]">{order.trxId}</span>
                                {copiedKey === `trx_${order.id}` ? (
                                  <Check size={10} className="text-emerald-500" />
                                ) : (
                                  <Copy size={10} />
                                )}
                              </button>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className={subText}>Expected / Paid</span>
                              <span
                                className={`font-bold tabular-nums ${
                                  darkSurface ? 'text-white' : 'text-neutral-950 dark:text-white'
                                }`}
                              >
                                {formatMoney(order.totalAmount, order.currency)} /{' '}
                                {formatMoney(order.amountPaidReported, order.currency)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Customer reply notice if any */}
                    {order.customerResponseNote && (
                      <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-[11px] space-y-0.5">
                        <span className="font-bold text-sky-500 block">
                          Customer Reply / Additional Info
                        </span>
                        <p>{order.customerResponseNote}</p>
                      </div>
                    )}

                    {/* Payment Verification Controls */}
                    <div className={`p-2.5 rounded-xl border space-y-2.5 ${itemSurface}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
                          <ShieldCheck
                            size={13}
                            className={darkSurface ? 'text-neutral-200' : 'text-neutral-700 dark:text-neutral-200'}
                          />
                          <span>Payment Verification</span>
                        </span>
                        {order.verifiedAt && (
                          <span className={`text-[10px] ${subText}`}>
                            Updated {formatOrderTimestamp(order.verifiedAt)}
                          </span>
                        )}
                      </div>

                      {order.rejectionReason && order.paymentStatus === 'Payment Rejected' && (
                        <p className="text-[11px] text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-2.5 py-1.5">
                          Rejection reason: {order.rejectionReason}
                        </p>
                      )}
                      {order.additionalInfoRequest &&
                        order.paymentStatus === 'Additional Info Requested' && (
                          <p className="text-[11px] text-sky-500 bg-sky-500/10 border border-sky-500/20 rounded-lg px-2.5 py-1.5">
                            Info requested: {order.additionalInfoRequest}
                          </p>
                        )}

                      <textarea
                        rows={2}
                        placeholder="Optional internal / customer verification note..."
                        value={verifyNotes[order.id] ?? order.adminNotes ?? ''}
                        onChange={(e) =>
                          setVerifyNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                      />

                      {mode === 'reject' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            placeholder="Required: Why is this payment rejected?"
                            value={rejectReasons[order.id] || ''}
                            onChange={(e) =>
                              setRejectReasons((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] focus:outline-hidden border-rose-500/40 ${inputClass}`}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setVerifyMode((p) => ({ ...p, [order.id]: 'none' }))}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-neutral-200 dark:bg-neutral-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submittingVerifyId === order.id}
                              onClick={() => handleVerifyAction(order, 'reject')}
                              className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {submittingVerifyId === order.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <XCircle size={12} />
                              )}
                              <span>Confirm Rejection</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {mode === 'request_info' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            placeholder="Ask customer for clearer screenshot, TrxID, sender number..."
                            value={infoRequests[order.id] || ''}
                            onChange={(e) =>
                              setInfoRequests((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] focus:outline-hidden border-sky-500/40 ${inputClass}`}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setVerifyMode((p) => ({ ...p, [order.id]: 'none' }))}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-neutral-200 dark:bg-neutral-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submittingVerifyId === order.id}
                              onClick={() => handleVerifyAction(order, 'request_info')}
                              className="flex-1 py-1.5 rounded-lg bg-sky-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {submittingVerifyId === order.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <MessageSquareMore size={12} />
                              )}
                              <span>Send Info Request</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {mode === 'refund' && (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            placeholder="Required: Refund reference / reason..."
                            value={refundReasons[order.id] || ''}
                            onChange={(e) =>
                              setRefundReasons((prev) => ({ ...prev, [order.id]: e.target.value }))
                            }
                            className={`w-full px-2.5 py-1.5 rounded-lg border text-[11px] focus:outline-hidden border-violet-500/40 ${inputClass}`}
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setVerifyMode((p) => ({ ...p, [order.id]: 'none' }))}
                              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-neutral-200 dark:bg-neutral-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={submittingVerifyId === order.id}
                              onClick={() => handleVerifyAction(order, 'refund')}
                              className="flex-1 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                            >
                              {submittingVerifyId === order.id ? (
                                <Loader2 size={12} className="animate-spin" />
                              ) : (
                                <RotateCcw size={12} />
                              )}
                              <span>Confirm Refund</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {mode === 'none' && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          <button
                            type="button"
                            disabled={submittingVerifyId === order.id}
                            onClick={() => handleVerifyAction(order, 'approve')}
                            className="py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            {submittingVerifyId === order.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <CheckCircle2 size={12} />
                            )}
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={submittingVerifyId === order.id}
                            onClick={() =>
                              setVerifyMode((p) => ({ ...p, [order.id]: 'request_info' }))
                            }
                            className="py-2 rounded-lg bg-sky-600/90 hover:bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <MessageSquareMore size={12} />
                            <span>Info Req</span>
                          </button>
                          <button
                            type="button"
                            disabled={submittingVerifyId === order.id}
                            onClick={() => setVerifyMode((p) => ({ ...p, [order.id]: 'reject' }))}
                            className="py-2 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <XCircle size={12} />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            disabled={submittingVerifyId === order.id}
                            onClick={() => setVerifyMode((p) => ({ ...p, [order.id]: 'refund' }))}
                            className="py-2 rounded-lg bg-violet-600/90 hover:bg-violet-600 text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <RotateCcw size={12} />
                            <span>Refund</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Fulfillment Management (Locked until payment is Approved) */}
                    {(() => {
                      const isApproved =
                        order.paymentStatus === 'Payment Verified — Awaiting Fulfillment';
                      return (
                        <div className={`p-2.5 rounded-xl border space-y-2.5 ${itemSurface}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
                              {!isApproved && <Lock size={12} className="text-amber-500" />}
                              <span>Fulfillment Progress</span>
                            </span>
                            <span className={`text-[10px] ${subText}`}>
                              Real delivery tracking only (no fake bots/counters)
                            </span>
                          </div>

                          {!isApproved ? (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-start gap-2">
                              <Lock size={14} className="shrink-0 mt-0.5" />
                              <span>
                                Only an <strong>Approved</strong> payment can move to fulfillment.
                                Approve the payment above to unlock Start, Pause, Progress, and
                                Completion controls.
                              </span>
                            </div>
                          ) : (
                            <>
                              {/* Quick Lifecycle Actions */}
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleBulkFulfillmentStatus(order, 'In Progress')}
                                  className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Play size={10} />
                                  <span>Start / Resume</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBulkFulfillmentStatus(order, 'Paused')}
                                  className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Pause size={10} />
                                  <span>Pause</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBulkFulfillmentStatus(order, 'Completed')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 size={10} />
                                  <span>Mark Completed</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBulkFulfillmentStatus(order, 'Cancelled')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle size={10} />
                                  <span>Cancel</span>
                                </button>
                              </div>

                              <div className="space-y-2">
                                {draft.services.map((row) => {
                                  const Icon = getServiceIcon(row.serviceType);
                                  const pct =
                                    row.requestedQuantity > 0
                                      ? Math.min(
                                          100,
                                          Math.round(
                                            (row.deliveredQuantity / row.requestedQuantity) * 100
                                          )
                                        )
                                      : 0;
                                  return (
                                    <div
                                      key={row.serviceType}
                                      className={`p-2 rounded-xl border space-y-2 ${
                                        darkSurface
                                          ? 'bg-neutral-900/70 border-neutral-800'
                                          : 'bg-neutral-50 dark:bg-neutral-900/60 border-neutral-200 dark:border-neutral-800'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold capitalize flex items-center gap-1.5">
                                          <Icon
                                            size={12}
                                            className={darkSurface ? 'text-neutral-200' : 'text-neutral-700 dark:text-neutral-200'}
                                          />
                                          <span>{row.label || row.serviceType}</span>
                                          {row.packageLabel && (
                                            <span className={`text-[9px] font-normal ${subText}`}>
                                              ({row.packageLabel})
                                            </span>
                                          )}
                                        </span>
                                        <span
                                          className={`text-[10px] font-mono font-bold tabular-nums ${
                                            darkSurface ? 'text-white' : 'text-neutral-900 dark:text-white'
                                          }`}
                                        >
                                          {pct}% • Req {row.requestedQuantity.toLocaleString()} • Rem{' '}
                                          {row.remainingQuantity.toLocaleString()}
                                        </span>
                                      </div>

                                      <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                                        <div
                                          className={`h-full transition-all ${
                                            darkSurface ? 'bg-white' : 'bg-neutral-950 dark:bg-white'
                                          }`}
                                          style={{ width: `${pct}%` }}
                                        />
                                      </div>

                                      <div className="grid grid-cols-2 gap-2">
                                        <div>
                                          <label
                                            className={`text-[9px] font-bold uppercase block mb-0.5 ${subText}`}
                                          >
                                            Delivered
                                          </label>
                                          <input
                                            type="number"
                                            min={0}
                                            max={row.requestedQuantity}
                                            value={row.deliveredQuantity}
                                            onChange={(e) =>
                                              updateServiceDraft(order, row.serviceType, {
                                                deliveredQuantity: Number(e.target.value),
                                              })
                                            }
                                            className={`w-full px-2 py-1 rounded-lg border text-[11px] font-mono focus:outline-hidden ${inputClass}`}
                                          />
                                        </div>
                                        <div>
                                          <label
                                            className={`text-[9px] font-bold uppercase block mb-0.5 ${subText}`}
                                          >
                                            Status
                                          </label>
                                          <select
                                            value={row.fulfillmentStatus}
                                            onChange={(e) =>
                                              updateServiceDraft(order, row.serviceType, {
                                                fulfillmentStatus: e.target
                                                  .value as BoostFulfillmentStatus,
                                              })
                                            }
                                            className={`w-full px-2 py-1 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                                          >
                                            {FULFILLMENT_STATUS_OPTIONS.map((st) => (
                                              <option key={st} value={st}>
                                                {st}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      </div>

                                      <input
                                        type="text"
                                        placeholder="Customer-visible service note (optional)..."
                                        value={row.adminNote || ''}
                                        onChange={(e) =>
                                          updateServiceDraft(order, row.serviceType, {
                                            adminNote: e.target.value,
                                          })
                                        }
                                        className={`w-full px-2 py-1 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                                      />
                                    </div>
                                  );
                                })}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div>
                                  <label
                                    className={`text-[9px] font-bold uppercase block mb-0.5 ${subText}`}
                                  >
                                    Customer-Visible Status Update
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.adminNotes}
                                    onChange={(e) =>
                                      updateOrderNoteDraft(order, 'adminNotes', e.target.value)
                                    }
                                    placeholder="Shown to customer in My Boost Orders..."
                                    className={`w-full px-2 py-1.5 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                                  />
                                </div>
                                <div>
                                  <label
                                    className={`text-[9px] font-bold uppercase block mb-0.5 ${subText}`}
                                  >
                                    Refund / Cancel Note
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.refundNote}
                                    onChange={(e) =>
                                      updateOrderNoteDraft(order, 'refundNote', e.target.value)
                                    }
                                    placeholder="Refund reference or cancellation reason..."
                                    className={`w-full px-2 py-1.5 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                                  />
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={savingFulfillmentId === order.id}
                                onClick={() => handleSaveFulfillment(order)}
                                className={`w-full py-2 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 ${
                                  darkSurface
                                    ? 'bg-white hover:bg-neutral-200 text-black'
                                    : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black'
                                }`}
                              >
                                {savingFulfillmentId === order.id ? (
                                  <Loader2 size={13} className="animate-spin" />
                                ) : (
                                  <Save size={13} />
                                )}
                                <span>Save Fulfillment Update</span>
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* Private Internal Admin Note (Admin-only collection; hidden from customer) */}
                    <div className={`p-2.5 rounded-xl border space-y-2 ${itemSurface}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                          <Lock size={11} className="text-neutral-400" />
                          <span>Private Internal Admin Note</span>
                        </span>
                        <span className={`text-[9px] ${subText}`}>Hidden from customer</span>
                      </div>
                      <textarea
                        rows={2}
                        value={internalNotes[order.id] ?? ''}
                        onChange={(e) =>
                          setInternalNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                        }
                        placeholder="Private staff notes, provider references, reconciliation details..."
                        className={`w-full px-2 py-1.5 rounded-lg border text-[11px] focus:outline-hidden ${inputClass}`}
                      />
                      <button
                        type="button"
                        disabled={savingInternalNoteId === order.id}
                        onClick={() => handleSaveInternalNote(order)}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        {savingInternalNoteId === order.id ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : (
                          <Save size={11} />
                        )}
                        <span>Save Private Note</span>
                      </button>
                    </div>

                    {/* History Timeline */}
                    {Array.isArray(order.history) && order.history.length > 0 && (
                      <div className={`p-2.5 rounded-xl border space-y-1.5 ${itemSurface}`}>
                        <span className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${subText}`}>
                          <Clock size={11} />
                          <span>Order History</span>
                        </span>
                        <div className="space-y-1.5">
                          {[...order.history].reverse().map((entry, idx) => (
                            <div
                              key={`${entry.timestamp}_${idx}`}
                              className={`text-[10px] flex items-start justify-between gap-2 pb-1 border-b last:border-b-0 ${
                                darkSurface ? 'border-neutral-800' : 'border-neutral-100 dark:border-neutral-900'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-bold">{entry.action}</span>
                                {entry.note && <p className={subText}>{entry.note}</p>}
                                <span className={`text-[9px] ${subText}`}>
                                  by @{entry.actorUsername || entry.actorRole}
                                </span>
                              </div>
                              <span className={`text-[9px] shrink-0 ${subText}`}>
                                {formatOrderTimestamp(entry.timestamp)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Payment Screenshot Lightbox */}
      {screenshotModalUrl && (
        <div
          className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setScreenshotModalUrl(null)}
        >
          <button
            type="button"
            onClick={() => setScreenshotModalUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            aria-label="Close screenshot preview"
          >
            <X size={20} />
          </button>
          <img
            src={screenshotModalUrl}
            alt="Payment screenshot full view"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Real Target Post / Video Preview Lightbox */}
      {previewPost && (
        <div
          className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewPost(null)}
        >
          <div
            className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 py-2.5 border-b border-neutral-800 flex items-center justify-between">
              <span className="text-xs font-bold">
                @{previewPost.authorUsername} • Target Post
              </span>
              <button
                type="button"
                onClick={() => setPreviewPost(null)}
                className="p-1 rounded-full hover:bg-neutral-800 cursor-pointer"
                aria-label="Close post preview"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[65vh]">
              {previewPost.videoUrl ? (
                <video
                  src={previewPost.videoUrl}
                  poster={previewPost.coverImageUrl || previewPost.imageUrl}
                  controls
                  playsInline
                  className="w-full max-h-[65vh] object-contain"
                />
              ) : previewPost.imageUrl || previewPost.coverImageUrl ? (
                <img
                  src={previewPost.imageUrl || previewPost.coverImageUrl}
                  alt={previewPost.caption || 'Target post'}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[65vh] object-contain"
                />
              ) : (
                <div className="p-12 text-neutral-500 text-xs">No media available</div>
              )}
            </div>
            <div className="p-3 space-y-1 text-xs">
              <p className="text-neutral-200">{previewPost.caption || 'No caption'}</p>
              <p className="text-[10px] text-neutral-500 font-mono">
                Post ID: {previewPost.id} • Likes: {previewPost.likesCount || 0} • Saves:{' '}
                {previewPost.savesCount || 0} • Reposts: {previewPost.repostsCount || 0}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
