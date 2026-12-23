import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  TrendingUp,
  Heart,
  MessageCircle,
  Users,
  Bookmark,
  Repeat2,
  Check,
  Copy,
  Upload,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Film,
  Image as ImageIcon,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import {
  BoostOrder,
  BoostPaymentMethodKey,
  BoostServiceType,
  Post,
} from '../../types';
import {
  BOOST_SERVICES_META,
  calculateBoostServiceSelection,
  calculatePackagePrice,
  formatMoney,
  getEnabledPaymentMethods,
  isValidNormalizedTrxId,
  normalizeTrxId,
  roundMoney,
} from '../../utils/boostPricing';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { uploadMediaToTelegram } from '../../utils/telegramMedia';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import { useBackHandler } from '../../utils/backStack';

interface BoostOrderModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: (orderNumber: string) => void;
  onRequireAuth?: (message?: string) => void;
}

type ServiceSelectionState = {
  enabled: boolean;
  packageId: string | null;
  customQuantity: string;
};

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024;

const SERVICE_ICONS: Record<BoostServiceType, React.FC<{ size?: number; className?: string }>> = {
  likes: Heart,
  comments: MessageCircle,
  followers: Users,
  saves: Bookmark,
  reposts: Repeat2,
};

const INITIAL_SELECTIONS: Record<BoostServiceType, ServiceSelectionState> = {
  likes: { enabled: false, packageId: null, customQuantity: '' },
  comments: { enabled: false, packageId: null, customQuantity: '' },
  followers: { enabled: false, packageId: null, customQuantity: '' },
  saves: { enabled: false, packageId: null, customQuantity: '' },
  reposts: { enabled: false, packageId: null, customQuantity: '' },
};

export const BoostOrderModal: React.FC<BoostOrderModalProps> = ({
  post,
  isOpen,
  onClose,
  onOrderCreated,
  onRequireAuth,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const { boostPaymentSettings, boostPricingSettings } = useAdmin();

  const [step, setStep] = useState<'services' | 'payment' | 'success'>('services');
  const [selections, setSelections] =
    useState<Record<BoostServiceType, ServiceSelectionState>>(INITIAL_SELECTIONS);
  const [selectedMethod, setSelectedMethod] = useState<BoostPaymentMethodKey | null>(null);
  const [trxId, setTrxId] = useState('');
  const [amountPaid, setAmountPaid] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedMethod, setCopiedMethod] = useState<string | null>(null);
  const [createdOrderNumber, setCreatedOrderNumber] = useState<string>('');
  const [createdOrderSummary, setCreatedOrderSummary] = useState<{
    orderNumber: string;
    createdAtIso: string;
    targetCaption: string;
    targetThumb: string;
    targetHandle: string;
    paymentMethodLabel: string;
    trxId: string;
    totalAmount: number;
    currency: 'BDT' | 'USD';
    screenshotUrl: string;
    services: Array<{
      serviceType: string;
      label: string;
      packageLabel?: string;
      quantity: number;
      subtotal: number;
    }>;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submitMutexRef = useRef(false);

  useBackHandler(isOpen, () => {
    if (isSubmitting) return;
    if (step === 'payment') {
      setStep('services');
      return;
    }
    onClose();
  });

  // Reset modal state on open/post change
  useEffect(() => {
    if (!isOpen) return;
    setStep('services');
    setSelections(INITIAL_SELECTIONS);
    setTrxId('');
    setAmountPaid('');
    setScreenshotFile(null);
    setScreenshotPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setUploadProgress(0);
    setErrorMsg(null);
    setSubmitStage('');
    setCreatedOrderNumber('');
    setCreatedOrderSummary(null);
    submitMutexRef.current = false;
  }, [isOpen, post?.id]);

  // Revoke preview object URL on unmount
  useEffect(() => {
    return () => {
      if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    };
  }, [screenshotPreview]);

  const enabledMethods = useMemo(
    () => getEnabledPaymentMethods(boostPaymentSettings),
    [boostPaymentSettings]
  );

  // Auto-select first enabled method when payment step opens
  useEffect(() => {
    if (enabledMethods.length === 0) {
      setSelectedMethod(null);
    } else if (!selectedMethod || !enabledMethods.some((m) => m.key === selectedMethod)) {
      setSelectedMethod(enabledMethods[0].key);
    }
  }, [enabledMethods, selectedMethod]);

  const calculatedServices = useMemo(() => {
    return BOOST_SERVICES_META.map((meta) => {
      const cfg = boostPricingSettings.services[meta.key];
      const sel = selections[meta.key];
      const rawCustom = sel.customQuantity.trim();
      const parsedCustom =
        rawCustom === '' ? NaN : Number(rawCustom);
      const result = sel.enabled
        ? calculateBoostServiceSelection(cfg, boostPricingSettings.discountMultiplier, {
            packageId: sel.packageId,
            customQuantity: sel.packageId ? null : parsedCustom,
          })
        : null;
      return { meta, cfg, sel, result };
    }).filter((item) => item.cfg && item.cfg.enabled);
  }, [boostPricingSettings, selections]);

  const activeItems = useMemo(
    () => calculatedServices.filter((x) => x.sel.enabled),
    [calculatedServices]
  );

  const summary = useMemo(() => {
    let refTotal = 0;
    let total = 0;
    let allValid = activeItems.length > 0;
    let firstError: string | undefined;

    for (const item of activeItems) {
      if (!item.result?.valid) {
        allValid = false;
        if (!firstError) firstError = item.result?.error;
      } else {
        refTotal = roundMoney(refTotal + item.result.referenceTotal);
        total = roundMoney(total + item.result.totalPrice);
      }
    }

    return {
      refTotal,
      total,
      allValid: allValid && total > 0,
      firstError,
      discountPct: Math.round((1 - boostPricingSettings.discountMultiplier) * 100),
    };
  }, [activeItems, boostPricingSettings.discountMultiplier]);

  useEffect(() => {
    if (step === 'payment' && summary.total > 0 && !amountPaid) {
      setAmountPaid(String(summary.total));
    }
  }, [step, summary.total, amountPaid]);

  if (!isOpen || !post) return null;

  const isOwnPost = Boolean(currentUser?.uid && post.authorId === currentUser.uid);
  const canPromotePost = isOwnPost || isAdmin || boostPricingSettings.allowPromotionOnOtherUsersPosts;
  const currency = boostPricingSettings.currency;

  const toggleService = (key: BoostServiceType) => {
    setErrorMsg(null);
    setSelections((prev) => {
      const nextEnabled = !prev[key].enabled;
      if (!nextEnabled) {
        return { ...prev, [key]: { ...prev[key], enabled: false } };
      }
      const next = boostPricingSettings.allowMultipleServicesPerOrder
        ? { ...prev }
        : { ...INITIAL_SELECTIONS };
      next[key] = { ...prev[key], enabled: true };
      return next;
    });
  };

  const selectPackage = (key: BoostServiceType, pkgId: string) => {
    setErrorMsg(null);
    setSelections((prev) => ({
      ...prev,
      [key]: {
        enabled: true,
        packageId: prev[key].packageId === pkgId ? null : pkgId,
        customQuantity: '',
      },
    }));
  };

  const setCustomQty = (key: BoostServiceType, value: string) => {
    setErrorMsg(null);
    setSelections((prev) => ({
      ...prev,
      [key]: {
        enabled: true,
        packageId: null,
        customQuantity: value,
      },
    }));
  };

  const handleCopyNumber = async (num: string, key: string) => {
    await copyToClipboardSafe(num);
    setCopiedMethod(key);
    setTimeout(() => setCopiedMethod(null), 1600);
  };

  const handlePickScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const mime = (file.type || '').toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const extOk = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
    if (!ALLOWED_MIME_TYPES.has(mime) && !extOk) {
      setErrorMsg('শুধুমাত্র JPG, JPEG, PNG অথবা WEBP ফরম্যাটের স্ক্রিনশট আপলোড করুন।');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_SCREENSHOT_BYTES) {
      setErrorMsg('স্ক্রিনশট ফাইলের সাইজ সর্বোচ্চ 10MB হতে পারবে।');
      e.target.value = '';
      return;
    }

    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
    setUploadProgress(0);
  };

  const handleContinueToPayment = () => {
    setErrorMsg(null);
    if (!currentUser) {
      onRequireAuth?.('Boost অর্ডার করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (!canPromotePost) {
      setErrorMsg('আপনি শুধুমাত্র আপনার নিজের পোস্ট বা ভিডিও Boost করতে পারবেন।');
      return;
    }
    if (!summary.allValid) {
      setErrorMsg(summary.firstError || 'অনুগ্রহ করে অন্তত একটি সঠিক Boost সার্ভিস ও পরিমাণ নির্বাচন করুন।');
      return;
    }
    setAmountPaid(String(summary.total));
    setStep('payment');
  };

  const handleSubmitOrder = async () => {
    if (submitMutexRef.current || isSubmitting) return;
    setErrorMsg(null);

    if (!currentUser || !auth.currentUser) {
      onRequireAuth?.('অর্ডার জমা দিতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (!selectedMethod) {
      setErrorMsg('কোনো সক্রিয় পেমেন্ট মেথড নির্বাচন করা হয়নি।');
      return;
    }
    const cleanTrxId = trxId.trim();
    const trxIdUpper = normalizeTrxId(cleanTrxId);
    if (!isValidNormalizedTrxId(trxIdUpper)) {
      setErrorMsg('সঠিক Transaction ID লিখুন (৪–৬৪ অক্ষর; শুধুমাত্র A-Z, 0-9, _ বা -)।');
      return;
    }
    const paidNum = Number(amountPaid);
    if (!Number.isFinite(paidNum) || paidNum <= 0) {
      setErrorMsg('সঠিক প্রদেয় টাকার পরিমাণ লিখুন।');
      return;
    }
    if (!screenshotFile) {
      setErrorMsg('পেমেন্টের স্ক্রিনশট গ্যালারি থেকে আপলোড করা আবশ্যক।');
      return;
    }

    submitMutexRef.current = true;
    setIsSubmitting(true);
    try {
      // 1. Upload payment screenshot via existing Telegram media storage
      setSubmitStage('স্ক্রিনশট আপলোড হচ্ছে...');
      const uploadRes = await uploadMediaToTelegram(screenshotFile, {
        category: 'other_uploads',
        mediaType: 'image',
        preserveOriginalQuality: true,
        onProgress: (pct) => setUploadProgress(Math.round(pct)),
      });

      const screenshotUrl = uploadRes.url;
      if (!screenshotUrl) {
        throw new Error('স্ক্রিনশট আপলোড সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }

      // 2. Authoritative server-side price & eligibility validation
      setSubmitStage('অর্ডার এবং মূল্য সার্ভার থেকে যাচাই হচ্ছে...');
      const idToken = await auth.currentUser.getIdToken(true);
      const payload = {
        targetPostId: post.id,
        paymentMethod: selectedMethod,
        trxId: cleanTrxId,
        amountPaidReported: paidNum,
        screenshotUrl,
        screenshotMimeType: screenshotFile.type || 'image/jpeg',
        screenshotFileSize: screenshotFile.size,
        services: activeItems.map((item) => ({
          serviceType: item.meta.key,
          packageId: item.sel.packageId || null,
          quantity: item.result?.quantity || 0,
        })),
      };

      const resp = await fetch('/api/boost/validate-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok || !data?.validated) {
        throw new Error(data?.error || 'অর্ডার যাচাই করা যায়নি। আবার চেষ্টা করুন।');
      }

      const v = data.validated;

      // 3. Atomic Firestore transaction writing trx registry + boost order
      setSubmitStage('অর্ডার সংরক্ষণ করা হচ্ছে...');
      const orderRef = doc(collection(db, 'boostOrders'));
      const trxKey = `${selectedMethod}_${v.trxIdUpper}`;
      const trxRef = doc(db, 'boostTrxRegistry', trxKey);
      const orderNumber = `BST-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

      const orderDoc: Omit<BoostOrder, 'id'> = {
        orderNumber,
        customerId: currentUser.uid,
        customerUsername: currentUser.username || 'user',
        customerDisplayName: currentUser.displayName || currentUser.username || 'User',
        customerEmail: currentUser.email || '',
        customerPhotoURL: currentUser.photoURL || '',
        targetPostId: post.id,
        targetPostOwnerId: v.targetPostOwnerId || post.authorId,
        targetPostOwnerUsername: v.targetPostOwnerUsername || post.authorUsername || '',
        targetPostMediaType:
          v.targetPostMediaType === 'video' || v.targetPostMediaType === 'carousel'
            ? v.targetPostMediaType
            : 'image',
        targetPostIsReel: Boolean(v.targetPostIsReel),
        targetPostThumbnailUrl: v.targetPostThumbnailUrl || post.coverImageUrl || post.imageUrl || '',
        targetPostCaption: v.targetPostCaption || post.caption || '',
        services: v.services,
        serviceTypes: v.services.map((s: any) => s.serviceType),
        currency: v.currency,
        discountMultiplierSnapshot: v.discountMultiplierSnapshot,
        referenceTotalAmount: v.referenceTotalAmount,
        totalAmount: v.totalAmount,
        amountPaidReported: roundMoney(paidNum),
        paymentMethod: selectedMethod,
        paymentDestinationNumber: v.paymentDestinationNumber,
        paymentAccountType: v.paymentAccountType || 'Personal',
        trxId: cleanTrxId,
        trxIdUpper: v.trxIdUpper,
        screenshotUrl,
        screenshotMediaId: uploadRes.uniqueMediaId || '',
        screenshotTelegramMessageId: uploadRes.telegramMessageId || undefined,
        screenshotFileName: screenshotFile.name,
        screenshotMimeType: screenshotFile.type || 'image/jpeg',
        screenshotFileSize: screenshotFile.size,
        paymentStatus: 'Payment Verification Pending',
        fulfillmentStatus: 'Pending',
        history: [
          {
            timestamp: new Date().toISOString(),
            actorId: currentUser.uid,
            actorUsername: currentUser.username || 'user',
            actorRole: 'customer',
            action: 'Order Submitted',
            note: `Payment via ${selectedMethod.toUpperCase()} • TrxID: ${cleanTrxId}`,
          },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await runTransaction(db, async (tx) => {
        const existingTrx = await tx.get(trxRef);
        if (existingTrx.exists()) {
          throw new Error('এই Transaction ID ইতিমধ্যে ব্যবহৃত হয়েছে। অনুগ্রহ করে সঠিক নতুন TrxID দিন।');
        }
        tx.set(trxRef, {
          customerId: currentUser.uid,
          orderId: orderRef.id,
          paymentMethod: selectedMethod,
          trxIdUpper: v.trxIdUpper,
          createdAt: serverTimestamp(),
        });
        tx.set(orderRef, sanitizeFirestoreData(orderDoc));
      });

      setCreatedOrderNumber(orderNumber);
      setCreatedOrderSummary({
        orderNumber,
        createdAtIso: new Date().toISOString(),
        targetCaption: orderDoc.targetPostCaption || 'No caption',
        targetThumb: orderDoc.targetPostThumbnailUrl || '',
        targetHandle: orderDoc.targetPostOwnerUsername || post.authorUsername || '',
        paymentMethodLabel: selectedMethod.toUpperCase(),
        trxId: cleanTrxId,
        totalAmount: v.totalAmount,
        currency: v.currency,
        screenshotUrl,
        services: (v.services || []).map((s: any) => ({
          serviceType: String(s.serviceType || ''),
          label: String(s.label || s.serviceType || ''),
          packageLabel: s.packageLabel ? String(s.packageLabel) : undefined,
          quantity: Number(s.requestedQuantity || 0),
          subtotal: Number(s.subtotal || 0),
        })),
      });
      setStep('success');
      onOrderCreated?.(orderNumber);
    } catch (err: any) {
      setErrorMsg(err?.message || 'অর্ডার জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
      setSubmitStage('');
      submitMutexRef.current = false;
    }
  };

  const activeMethodObj = enabledMethods.find((m) => m.key === selectedMethod) || null;
  const targetThumb = post.coverImageUrl || post.imageUrl || '';

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !isSubmitting && onClose()}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="relative z-10 w-full h-[100dvh] md:h-auto md:max-w-lg md:max-h-[90dvh] bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white rounded-none md:rounded-3xl border-0 md:border md:border-neutral-200 dark:md:border-neutral-800 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 pt-3 pb-2.5 pt-safe border-b border-neutral-200 dark:border-neutral-800 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                {step === 'payment' && !isSubmitting && (
                  <button
                    type="button"
                    onClick={() => setStep('services')}
                    className="p-1.5 -ml-1 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                    aria-label="Back to services"
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                <div className="p-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-800 shrink-0">
                  <TrendingUp size={16} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold truncate">
                    {step === 'services'
                      ? 'Boost Post / Video'
                      : step === 'payment'
                      ? 'Payment & Screenshot'
                      : 'Order Submitted'}
                  </h2>
                  <p className="text-[10.5px] text-neutral-500 truncate">
                    {step === 'services'
                      ? 'প্যাকেজ বাছুন অথবা নিজের মতো পরিমাণ লিখুন'
                      : step === 'payment'
                      ? 'পেমেন্ট করে TrxID ও স্ক্রিনশট আপলোড করুন'
                      : 'Payment Verification Pending'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-500 cursor-pointer disabled:opacity-40"
                aria-label="Close"
              >
                <X size={19} />
              </button>
            </div>

            {/* Clean 3-step indicator */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'services', label: '1. সার্ভিস' },
                { id: 'payment', label: '2. পেমেন্ট' },
                { id: 'success', label: '3. সম্পন্ন' },
              ].map((s, idx) => {
                const activeIdx = step === 'services' ? 0 : step === 'payment' ? 1 : 2;
                const doneOrActive = idx <= activeIdx;
                return (
                  <div key={s.id} className="space-y-1">
                    <div
                      className={`h-1 rounded-full transition-colors ${
                        doneOrActive
                          ? 'bg-neutral-950 dark:bg-white'
                          : 'bg-neutral-200 dark:bg-neutral-800'
                      }`}
                    />
                    <span
                      className={`block text-[10px] font-bold text-center ${
                        idx === activeIdx
                          ? 'text-neutral-950 dark:text-white'
                          : 'text-neutral-400'
                      }`}
                    >
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
            {/* Target Post Preview */}
            {step !== 'success' && (
              <div className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0 flex items-center justify-center">
                  {targetThumb ? (
                    <img
                      src={targetThumb}
                      alt="Target post"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : post.videoUrl ? (
                    <Film size={18} className="text-neutral-500" />
                  ) : (
                    <ImageIcon size={18} className="text-neutral-500" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold block truncate">
                    @{post.authorUsername}
                    {post.isReel ? ' • Reel' : post.mediaType === 'video' ? ' • Video' : ' • Post'}
                  </span>
                  <span className="text-[11px] text-neutral-500 line-clamp-1">
                    {post.caption || 'No caption'}
                  </span>
                  <span className="text-[9px] text-neutral-400 font-mono block truncate mt-0.5">
                    {(post.likesCount || 0).toLocaleString()} likes • {(post.viewsCount || 0).toLocaleString()} views • ID: {post.id.slice(0, 12)}
                  </span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* STEP 1: Services & Packages */}
            {step === 'services' && (
              <>
                {!canPromotePost ? (
                  <div className="p-5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center space-y-1.5">
                    <AlertCircle size={22} className="mx-auto text-neutral-500" />
                    <p className="text-xs font-bold">
                      আপনি শুধুমাত্র আপনার নিজের পোস্ট বা ভিডিও Boost করতে পারবেন।
                    </p>
                  </div>
                ) : calculatedServices.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center space-y-1.5">
                    <AlertCircle size={22} className="mx-auto text-neutral-400" />
                    <p className="text-xs font-bold">
                      বর্তমানে কোনো Boost সার্ভিস সক্রিয় নেই। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {calculatedServices.map(({ meta, cfg, sel, result }) => {
                      const Icon = SERVICE_ICONS[meta.key];
                      const enabledPkgs = (cfg.packages || []).filter((p) => p.enabled);
                      const unitCustomerRate =
                        cfg.referencePricePerUnit > 0
                          ? roundMoney(cfg.referencePricePerUnit * boostPricingSettings.discountMultiplier)
                          : 0;
                      const per1kRate = unitCustomerRate > 0 ? roundMoney(unitCustomerRate * 1000) : 0;

                      return (
                        <div
                          key={meta.key}
                          className={`rounded-2xl border transition-colors overflow-hidden ${
                            sel.enabled
                              ? 'border-neutral-900 dark:border-white bg-neutral-50 dark:bg-neutral-900'
                              : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleService(meta.key)}
                            className="w-full px-3.5 py-3 flex items-center justify-between cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                                  sel.enabled
                                    ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'
                                }`}
                              >
                                <Icon size={16} />
                              </div>
                              <div className="text-left min-w-0">
                                <span className="text-xs font-extrabold block">{meta.labelBn}</span>
                                <span className="text-[10.5px] text-neutral-500 block">
                                  {per1kRate > 0
                                    ? `প্রতি ১,০০০: ${formatMoney(per1kRate, currency)}`
                                    : 'মূল্য এডমিন প্যানেল থেকে সেট করা হয়'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {sel.enabled && result?.valid && (
                                <span className="text-xs font-black text-neutral-950 dark:text-white tabular-nums">
                                  {formatMoney(result.totalPrice, currency)}
                                </span>
                              )}
                              <div
                                className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                                  sel.enabled
                                    ? 'bg-neutral-950 border-neutral-950 text-white dark:bg-white dark:border-white dark:text-black'
                                    : 'border-neutral-300 dark:border-neutral-700'
                                }`}
                              >
                                {sel.enabled && <Check size={12} strokeWidth={3} />}
                              </div>
                            </div>
                          </button>

                          {sel.enabled && (
                            <div className="px-3.5 pb-3.5 space-y-3 border-t border-neutral-200/80 dark:border-neutral-800 pt-3">
                              {/* Clean 4 Preset Quantity Cards (2x2) */}
                              {enabledPkgs.length > 0 && (
                                <div className="space-y-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                    প্যাকেজ নির্বাচন করুন
                                  </span>
                                  <div className="grid grid-cols-2 gap-2">
                                    {enabledPkgs.slice(0, 4).map((pkg) => {
                                      const pricing = calculatePackagePrice(
                                        pkg.referencePrice,
                                        boostPricingSettings.discountMultiplier,
                                        pkg.fixedPrice,
                                        cfg.referencePricePerUnit,
                                        pkg.quantity
                                      );
                                      const isSelected = sel.packageId === pkg.id;
                                      const unavailable = pricing.customerTotal <= 0;
                                      return (
                                        <button
                                          key={pkg.id}
                                          type="button"
                                          disabled={unavailable}
                                          onClick={() => selectPackage(meta.key, pkg.id)}
                                          className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-45 flex items-center justify-between gap-2 ${
                                            isSelected
                                              ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                                              : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-neutral-400 dark:hover:border-neutral-600'
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <span className="text-sm font-black tabular-nums block leading-tight">
                                              {pkg.quantity.toLocaleString()}
                                            </span>
                                            <span
                                              className={`text-[10px] block truncate ${
                                                isSelected
                                                  ? 'text-white/75 dark:text-black/70'
                                                  : 'text-neutral-500'
                                              }`}
                                            >
                                              {meta.label}
                                            </span>
                                          </div>
                                          <span
                                            className={`text-xs font-extrabold tabular-nums shrink-0 ${
                                              isSelected
                                                ? 'text-white dark:text-black'
                                                : 'text-neutral-900 dark:text-neutral-100'
                                            }`}
                                          >
                                            {unavailable
                                              ? '—'
                                              : formatMoney(pricing.customerTotal, currency)}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {/* Unlimited Custom Quantity */}
                              {cfg.customEnabled && (
                                <div className="space-y-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 block">
                                    কাস্টম পরিমাণ (যত খুশি লিখুন — লিমিট নেই)
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      inputMode="numeric"
                                      step="1"
                                      min={1}
                                      placeholder="যেমন: 250, 7500, 100000"
                                      value={sel.customQuantity}
                                      onChange={(e) => {
                                        const cleaned = e.target.value.replace(/[^\d]/g, '');
                                        setCustomQty(meta.key, cleaned);
                                      }}
                                      className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-bold focus:outline-hidden focus:border-neutral-950 dark:focus:border-white"
                                    />
                                    {!sel.packageId && result?.valid && (
                                      <span className="text-xs font-black text-neutral-950 dark:text-white tabular-nums shrink-0 px-2.5 py-2 rounded-xl bg-neutral-200/70 dark:bg-neutral-800">
                                        {formatMoney(result.totalPrice, currency)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}

                              {result && !result.valid && result.error && (
                                <p className="text-[11px] text-rose-500 font-semibold">
                                  {result.error}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Clean Live Order Summary */}
                    <div className="p-3.5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1.5 text-xs">
                      {activeItems.filter((i) => i.result?.valid).length === 0 ? (
                        <p className="text-[11px] text-neutral-500 text-center py-1">
                          প্যাকেজ বা কাস্টম পরিমাণ সিলেক্ট করলে নিচে মোট টাকা দেখাবে।
                        </p>
                      ) : (
                        <>
                          {activeItems
                            .filter((i) => i.result?.valid)
                            .map((item) => (
                              <div key={item.meta.key} className="flex items-center justify-between text-[11px]">
                                <span className="text-neutral-600 dark:text-neutral-300 font-medium">
                                  {item.meta.label} × {item.result?.quantity.toLocaleString()}
                                </span>
                                <span className="font-bold tabular-nums">
                                  {formatMoney(item.result?.totalPrice || 0, currency)}
                                </span>
                              </div>
                            ))}
                          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between font-black text-sm">
                            <span>মোট প্রদেয় (Total)</span>
                            <span className="tabular-nums">
                              {formatMoney(summary.total, currency)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* STEP 2: Payment & Screenshot */}
            {step === 'payment' && (
              <div className="space-y-4">
                {enabledMethods.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center space-y-1.5">
                    <AlertCircle size={22} className="mx-auto text-neutral-500" />
                    <p className="text-xs font-bold">
                      এডমিন এখনো কোনো পেমেন্ট মেথড সক্রিয় করেননি। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Payment Method Tabs */}
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                        Select Payment Method
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {enabledMethods.map((m) => {
                          const isActive = selectedMethod === m.key;
                          return (
                            <button
                              key={m.key}
                              type="button"
                              onClick={() => setSelectedMethod(m.key)}
                              className={`py-2.5 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                                isActive
                                  ? `${m.badgeClass} ${m.borderClass} ring-1 ring-current/30`
                                  : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected Payment Account Box */}
                    {activeMethodObj && (
                      <div
                        className={`p-3.5 rounded-2xl border space-y-2 ${activeMethodObj.borderClass} bg-neutral-50 dark:bg-neutral-900`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className={`text-xs font-black block ${activeMethodObj.accentClass}`}>
                              {activeMethodObj.labelBn} • {activeMethodObj.config.accountType}
                            </span>
                            <span className="text-base font-mono font-black tracking-wide block mt-0.5">
                              {activeMethodObj.config.number}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyNumber(activeMethodObj.config.number, activeMethodObj.key)
                            }
                            className="px-3 py-1.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedMethod === activeMethodObj.key ? (
                              <>
                                <Check size={12} className="text-emerald-400 dark:text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-xs">
                          <span className="text-neutral-500 font-semibold">Exact Amount to Pay</span>
                          <button
                            type="button"
                            onClick={() => handleCopyNumber(String(summary.total), 'amount')}
                            className="inline-flex items-center gap-1.5 font-black text-neutral-950 dark:text-white tabular-nums cursor-pointer"
                          >
                            <span>{formatMoney(summary.total, currency)}</span>
                            {copiedMethod === 'amount' ? (
                              <Check size={12} className="text-emerald-500" />
                            ) : (
                              <Copy size={11} />
                            )}
                          </button>
                        </div>

                        {activeMethodObj.config.instructions && (
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                            {activeMethodObj.config.instructions}
                          </p>
                        )}
                      </div>
                    )}

                    {boostPaymentSettings.generalInstructions && (
                      <p className="text-[11px] text-neutral-500 px-1">
                        {boostPaymentSettings.generalInstructions}
                      </p>
                    )}

                    {/* Payment Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold uppercase text-neutral-500 block mb-1">
                          Transaction ID (TrxID) *
                        </label>
                        <input
                          type="text"
                          value={trxId}
                          onChange={(e) => setTrxId(e.target.value)}
                          placeholder="যেমন: 9X7A2B1C3D"
                          className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono focus:outline-hidden focus:border-neutral-950 dark:focus:border-white"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-bold uppercase text-neutral-500 block">
                            Amount Paid ({currency}) *
                          </label>
                          {summary.total > 0 && Number(amountPaid) !== summary.total && (
                            <button
                              type="button"
                              onClick={() => setAmountPaid(String(summary.total))}
                              className="text-[9px] font-bold text-neutral-950 dark:text-white underline cursor-pointer"
                            >
                              Use exact
                            </button>
                          )}
                        </div>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={amountPaid}
                          onChange={(e) => setAmountPaid(e.target.value)}
                          placeholder={String(summary.total)}
                          className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono focus:outline-hidden focus:border-neutral-950 dark:focus:border-white"
                        />
                      </div>
                    </div>

                    {/* Screenshot Upload */}
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase text-neutral-500 block">
                        Payment Screenshot (JPG, PNG, WEBP • max 10MB) *
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePickScreenshot}
                        className="hidden"
                      />

                      {screenshotPreview ? (
                        <div className="p-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
                          <img
                            src={screenshotPreview}
                            alt="Selected payment screenshot"
                            className="w-full max-h-56 object-contain rounded-xl bg-black/5 dark:bg-black"
                          />
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="truncate text-neutral-500 max-w-[200px]">
                              {screenshotFile?.name}
                            </span>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 font-bold text-neutral-950 dark:text-white underline cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw size={12} />
                              <span>Replace Screenshot</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="w-full py-6 rounded-2xl border-2 border-dashed border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white bg-neutral-50 dark:bg-neutral-900/50 flex flex-col items-center justify-center gap-1.5 text-neutral-500 transition-colors cursor-pointer"
                        >
                          <Upload size={22} className="text-neutral-700 dark:text-neutral-200" />
                          <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                            Select Screenshot from Gallery
                          </span>
                          <span className="text-[10px]">JPG, JPEG, PNG or WEBP (max 10MB)</span>
                        </button>
                      )}

                      {isSubmitting && (
                        <div className="space-y-1.5 p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700">
                          <div className="flex items-center justify-between text-[11px] font-bold text-neutral-900 dark:text-white">
                            <span className="flex items-center gap-1.5">
                              <Loader2 size={12} className="animate-spin" />
                              <span>{submitStage || 'Submitting...'}</span>
                            </span>
                            {uploadProgress > 0 && uploadProgress < 100 && (
                              <span className="font-mono">{uploadProgress}%</span>
                            )}
                          </div>
                          {uploadProgress > 0 && (
                            <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                              <div
                                className="h-full bg-neutral-950 dark:bg-white transition-all"
                                style={{ width: `${Math.min(100, uploadProgress)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Final Order Summary */}
                    <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1 text-[11px]">
                      {activeItems.map((item) => (
                        <div key={item.meta.key} className="flex items-center justify-between">
                          <span className="text-neutral-500">
                            {item.meta.label} × {item.result?.quantity.toLocaleString()}
                          </span>
                          <span className="font-bold tabular-nums">
                            {formatMoney(item.result?.totalPrice || 0, currency)}
                          </span>
                        </div>
                      ))}
                      <div className="pt-1.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs font-black">
                        <span>Total Payable</span>
                        <span className="text-neutral-950 dark:text-white tabular-nums">
                          {formatMoney(summary.total, currency)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-500 px-1">
                      <ShieldCheck size={13} className="text-emerald-500 shrink-0" />
                      <span>
                        সকল অর্ডার প্রথমে <strong>Payment Verification Pending</strong> হিসেবে জমা
                        হবে। এডমিন যাচাইয়ের পর ফুলফিলমেন্ট শুরু হবে।
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* STEP 3: Success / Full Confirmation Summary */}
            {step === 'success' && (
              <div className="py-3 space-y-3.5">
                <div className="text-center space-y-1.5">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                    <CheckCircle2 size={28} />
                  </div>
                  <h3 className="text-base font-black">Boost অর্ডার জমা হয়েছে!</h3>
                  <p className="text-xs font-mono font-bold text-neutral-700 dark:text-neutral-300">
                    Order ID: {createdOrderNumber}
                  </p>
                </div>

                {createdOrderSummary && (
                  <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-200/70 dark:border-neutral-800">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shrink-0 flex items-center justify-center">
                        {createdOrderSummary.targetThumb ? (
                          <img
                            src={createdOrderSummary.targetThumb}
                            alt="Boosted video"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film size={16} className="text-neutral-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="font-bold block truncate">
                          @{createdOrderSummary.targetHandle}
                        </span>
                        <span className="text-[11px] text-neutral-500 line-clamp-1">
                          {createdOrderSummary.targetCaption}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {createdOrderSummary.services.map((s) => (
                        <div key={s.serviceType} className="flex justify-between text-[11px]">
                          <span className="text-neutral-600 dark:text-neutral-300">
                            {s.label}
                            {s.packageLabel ? ` (${s.packageLabel})` : ''} ×{' '}
                            {s.quantity.toLocaleString()}
                          </span>
                          <span className="font-bold tabular-nums">
                            {formatMoney(s.subtotal, createdOrderSummary.currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Total Payable</span>
                        <span className="font-black text-neutral-950 dark:text-white tabular-nums">
                          {formatMoney(createdOrderSummary.totalAmount, createdOrderSummary.currency)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Payment</span>
                        <span className="font-mono font-semibold">
                          {createdOrderSummary.paymentMethodLabel} • {createdOrderSummary.trxId}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Order Date</span>
                        <span className="font-semibold">
                          {new Date(createdOrderSummary.createdAtIso).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Payment Status</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">Verification Pending</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-neutral-500">Fulfillment Status</span>
                        <span className="font-bold text-neutral-600 dark:text-neutral-300">Pending</span>
                      </div>
                    </div>

                    {createdOrderSummary.screenshotUrl && (
                      <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 space-y-1">
                        <span className="text-[10px] font-bold uppercase text-neutral-400 block">
                          Payment Screenshot Submitted
                        </span>
                        <img
                          src={createdOrderSummary.screenshotUrl}
                          alt="Submitted payment screenshot"
                          className="w-full max-h-36 object-contain rounded-xl bg-black/5 dark:bg-black"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-700 dark:text-neutral-200 text-center">
                  এডমিন পেমেন্ট যাচাই করার সাথে সাথে আপনি নোটিফিকেশন ও{' '}
                  <strong>My Boost Orders</strong>-এ লাইভ আপডেট দেখতে পাবেন।
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 shrink-0 bg-white dark:bg-neutral-950">
            {step === 'services' && canPromotePost && (
              <button
                type="button"
                disabled={!summary.allValid}
                onClick={handleContinueToPayment}
                className="w-full py-3 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 transition-all"
              >
                <span>
                  Continue to Payment
                  {summary.total > 0 ? ` • ${formatMoney(summary.total, currency)}` : ''}
                </span>
                <ArrowRight size={15} />
              </button>
            )}

            {step === 'payment' && (
              <button
                type="button"
                disabled={isSubmitting || enabledMethods.length === 0}
                onClick={handleSubmitOrder}
                className="w-full py-3 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 transition-all"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>{submitStage || 'Submitting Order...'}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Submit Boost Order</span>
                  </>
                )}
              </button>
            )}

            {step === 'success' && (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-black cursor-pointer"
              >
                Done
              </button>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
