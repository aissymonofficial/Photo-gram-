import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Crown,
  Sparkles, 
  BarChart3, 
  DollarSign, 
  ShieldCheck, 
  CheckCircle2, 
  ChevronRight,
  ChevronDown,
  TrendingUp,
  Award,
  Copy,
  Check,
  CheckCheck,
  Clock,
  AlertCircle,
  HelpCircle,
  CreditCard,
  Send,
  Phone,
  RefreshCw
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { Post } from '../../types';

interface CreatorToolsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreatorToolsModal: React.FC<CreatorToolsModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const { paymentSettings, goldCrownRequests, submitGoldCrownPurchase } = useAdmin();

  // Selected package
  const [selectedPackage, setSelectedPackage] = useState<'monthly' | 'three_months' | 'yearly' | 'lifetime'>('monthly');
  // Selected payment method
  const [selectedMethod, setSelectedMethod] = useState<'bkash' | 'nagad' | 'rocket'>('bkash');
  // Form fields
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(false);
  const [expandedTool, setExpandedTool] = useState<'insights' | 'subscriptions' | null>(null);
  const [creatorStats, setCreatorStats] = useState({ posts: 0, likes: 0, comments: 0, shares: 0 });

  useEffect(() => {
    if (!isOpen || !currentUser?.uid) return;
    getDocs(query(collection(db, 'posts'), where('authorId', '==', currentUser.uid)))
      .then((snap) => {
        let likes = 0;
        let comments = 0;
        let shares = 0;
        snap.docs.forEach((d) => {
          const data = d.data() as Post;
          likes += data.likesCount || 0;
          comments += data.commentsCount || 0;
          shares += data.sharesCount || 0;
        });
        setCreatorStats({ posts: snap.size, likes, comments, shares });
      })
      .catch(() => {});
  }, [isOpen, currentUser?.uid]);

  if (!isOpen || !currentUser) return null;

  // Find existing request for this user
  const userRequests = goldCrownRequests.filter(r => r.userId === currentUser.uid);
  const latestRequest = userRequests[0]; // first is newest

  const packages = [
    {
      id: 'monthly',
      name: '1 Month VIP',
      price: paymentSettings.priceMonthly,
      label: '১ মাস মেয়াদের ভিআইপি',
      badge: 'Starter'
    },
    {
      id: 'three_months',
      name: '3 Months VIP',
      price: paymentSettings.priceThreeMonths,
      label: '৩ মাস মেয়াদের ভিআইপি',
      badge: 'Popular'
    },
    {
      id: 'yearly',
      name: '1 Year VIP',
      price: paymentSettings.priceYearly,
      label: '১ বছর মেয়াদের ভিআইপি',
      badge: 'Best Value'
    },
    {
      id: 'lifetime',
      name: 'Lifetime VIP',
      price: paymentSettings.priceLifetime,
      label: 'আজীবন গোল্ডেন ক্রাউন',
      badge: 'Royal'
    },
  ];

  const currentPkg = packages.find(p => p.id === selectedPackage) || packages[0];

  const copyToClipboard = async (text: string, key: string) => {
    const ok = await copyToClipboardSafe(text);
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!senderNumber.trim() || !trxId.trim()) {
      setFormError('অনুগ্রহ করে আপনার প্রেরক বিকাশ/নগদ নাম্বার এবং TrxID দিন।');
      return;
    }

    setIsSubmitting(true);
    try {
      await submitGoldCrownPurchase({
        userId: currentUser.uid,
        username: currentUser.username,
        displayName: currentUser.displayName,
        photoURL: currentUser.photoURL,
        method: selectedMethod,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim().toUpperCase(),
        packageName: currentPkg.name,
        amount: currentPkg.price,
      });

      setSubmitSuccessMessage('আপনার পেমেন্ট রিকোয়েস্ট সফলভাবে জমা হয়েছে! অ্যাডমিন ভেরিফাই করে অনুমোদন করলেই আপনার প্রোফাইলে গোল্ডেন ক্রাউন যুক্ত হবে।');
      setSenderNumber('');
      setTrxId('');
    } catch {
      setFormError('রিকোয়েস্ট জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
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
          <div className="p-1 rounded-lg bg-gradient-to-tr from-amber-500 to-yellow-400 text-black shadow-xs">
            <Crown size={15} className="stroke-[2.5]" />
          </div>
          <span className="font-bold text-sm tracking-tight">Creator Tools & Gold Crown VIP</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">

          {/* User Already Has Active Gold Crown */}
          {currentUser.hasGoldCrown ? (
            <div className="rounded-3xl p-5 bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-transparent border border-amber-500/40 space-y-3 shadow-xs">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 p-0.5 shadow-md shadow-amber-500/30">
                  <div className="w-full h-full bg-white dark:bg-neutral-900 rounded-full flex items-center justify-center">
                    <Crown size={22} className="text-amber-500 fill-amber-500" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center space-x-1.5">
                    <span className="font-black text-sm text-amber-600 dark:text-amber-300">
                      Social City Gold Crown VIP Active
                    </span>
                    <GoldCrownBadge size={14} />
                  </div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                    সক্রিয় প্রিমিয়াম ক্রিয়েটর মেম্বারশিপ
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 pt-1">
                <div className="flex items-center space-x-2">
                  <Sparkles size={14} className="text-amber-500 shrink-0" />
                  <span>গোল্ডেন রিং হ্যালো ও প্রোফাইল ক্রাউন সক্রিয় আছে</span>
                </div>
                <div className="flex items-center space-x-2">
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span>এক্সপ্লোর ও ফিডে বিশেষ প্রায়োরিটি ডেলিভারি</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Award size={14} className="text-neutral-800 dark:text-neutral-200 shrink-0" />
                  <span>অফিসিয়াল গোল্ডেন ভেরিফায়েড ক্রিয়েটর ব্যাজ</span>
                </div>
              </div>
            </div>
          ) : (
            /* Gold Crown Benefits Presentation */
            <div className="rounded-3xl p-4 bg-gradient-to-br from-amber-500/15 via-yellow-500/5 to-transparent border border-amber-400/30 space-y-2.5">
              <div className="flex items-center space-x-2.5">
                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-300 p-0.5 shadow-md shadow-amber-500/30">
                  <div className="w-full h-full bg-white dark:bg-neutral-900 rounded-full flex items-center justify-center">
                    <Crown size={18} className="text-amber-500 fill-amber-500" />
                  </div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center space-x-1">
                    <span className="font-extrabold text-xs text-amber-600 dark:text-amber-300">
                      Social City Gold Crown VIP Privilege
                    </span>
                  </div>
                  <span className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    ম্যানুয়াল পেমেন্ট ভেরিফিকেশন ও অ্যাডমিন অনুমোদন
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                গোল্ডেন ক্রাউন সক্রিয় করলে প্রোফাইল পিকচারে আকর্ষণীয় গোল্ডেন সার্কেল হ্যালো, স্টোরিতে গোল্ডেন রিং এবং ফিডে ভিআইপি ক্রাউন ব্যাজ দৃশ্যমান হবে।
              </p>
            </div>
          )}

          {/* Pending Request Status Notice (If User Has Already Submitted) */}
          {!currentUser.hasGoldCrown && latestRequest && latestRequest.status === 'pending' && (
            <div className="p-4 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border border-amber-400/50 space-y-2">
              <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400">
                <Clock size={18} className="animate-spin" />
                <span className="font-black text-xs">পেমেন্ট রিকোয়েস্ট পেন্ডিং আছে (Pending Review)</span>
              </div>
              <p className="text-[11px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
                আপনার <strong>{latestRequest.packageName} (৳{latestRequest.amount})</strong> এর পেমেন্ট রিকোয়েস্টটি অ্যাডমিন প্যানেলে অনুমোদনের অপেক্ষায় রয়েছে।
              </p>
              <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-amber-300/40 text-[11px] font-mono space-y-0.5">
                <div>মেথড: <strong>{latestRequest.method.toUpperCase()}</strong></div>
                <div>প্রেরক নাম্বার: <strong>{latestRequest.senderNumber}</strong></div>
                <div>TrxID: <strong>{latestRequest.trxId}</strong></div>
              </div>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block italic">
                * অ্যাডমিন ট্রানজেকশন ভেরিফাই করে অনুমোদন দিলেই স্বয়ংক্রিয়ভাবে গোল্ডেন ক্রাউন চালু হবে।
              </span>
            </div>
          )}

          {/* Rejected Notice (If previous request was rejected) */}
          {!currentUser.hasGoldCrown && latestRequest && latestRequest.status === 'rejected' && (
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 space-y-1.5 text-xs text-red-800 dark:text-red-300">
              <div className="flex items-center space-x-1.5 font-bold">
                <AlertCircle size={15} />
                <span>পূর্ববর্তী রিকোয়েস্ট প্রত্যাখ্যাত হয়েছে</span>
              </div>
              {latestRequest.adminNote && (
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  কারণ: {latestRequest.adminNote}
                </p>
              )}
              <span className="text-[10px] block font-semibold text-neutral-500">
                অনুগ্রহ করে নিচের ফর্মে সঠিক TrxID দিয়ে পুনরায় রিকোয়েস্ট পাঠান।
              </span>
            </div>
          )}

          {/* Success Submission Feedback */}
          {submitSuccessMessage && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400 text-emerald-800 dark:text-emerald-300 text-xs font-semibold flex items-start space-x-2">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-500" />
              <span>{submitSuccessMessage}</span>
            </div>
          )}

          {/* Payment Flow (Visible if user does NOT have gold crown) */}
          {!currentUser.hasGoldCrown && (
            <div className="space-y-4">
              {/* 1. Choose Package */}
              <div className="space-y-2">
                <label className="text-[11px] font-extrabold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block">
                  ১. প্যাকেজ নির্বাচন করুন (Select Plan)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {packages.map(pkg => (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPackage(pkg.id as any)}
                      className={`p-3 rounded-2xl border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
                        selectedPackage === pkg.id
                          ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/20'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50 hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-xs">{pkg.name}</span>
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-black uppercase">
                          {pkg.badge}
                        </span>
                      </div>
                      <div className="mt-1.5">
                        <span className="text-base font-black text-amber-600 dark:text-amber-400">
                          ৳{pkg.price}
                        </span>
                        <span className="text-[10px] text-neutral-500 block truncate">
                          {pkg.label}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Payment Gateway Numbers Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">
                    ২. পেমেন্ট করুন (Send Money to Number)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInstructions(!showInstructions)}
                    className="text-[11px] text-amber-600 dark:text-amber-400 font-bold flex items-center space-x-1"
                  >
                    <HelpCircle size={13} />
                    <span>{showInstructions ? 'লুকান' : 'নির্দেশিকা'}</span>
                  </button>
                </div>

                {/* Gateway Number Cards */}
                <div className="grid grid-cols-1 gap-2">
                  {/* bKash Card */}
                  <div
                    onClick={() => setSelectedMethod('bkash')}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      selectedMethod === 'bkash'
                        ? 'border-pink-500 bg-pink-500/10 ring-1 ring-pink-500/30'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="w-8 h-8 rounded-xl bg-pink-600 flex items-center justify-center text-white font-black text-xs shadow-xs">
                        বিকাশ
                      </div>
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-extrabold text-xs">bKash</span>
                          <span className="px-1.5 py-0.2 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400 font-medium">
                            {paymentSettings.bkashType}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-xs text-neutral-900 dark:text-neutral-100">
                          {paymentSettings.bkashNumber}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyToClipboard(paymentSettings.bkashNumber, 'bkash');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400 border border-pink-200 dark:border-pink-800 text-[11px] font-bold flex items-center space-x-1 active:scale-95"
                    >
                      {copiedKey === 'bkash' ? (
                        <>
                          <CheckCheck size={13} className="text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Nagad Card */}
                  <div
                    onClick={() => setSelectedMethod('nagad')}
                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      selectedMethod === 'nagad'
                        ? 'border-orange-500 bg-orange-500/10 ring-1 ring-orange-500/30'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
                    }`}
                  >
                    <div className="flex items-center space-x-2.5">
                      <div className="w-8 h-8 rounded-xl bg-orange-600 flex items-center justify-center text-white font-black text-xs shadow-xs">
                        নগদ
                      </div>
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className="font-extrabold text-xs">Nagad</span>
                          <span className="px-1.5 py-0.2 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400 font-medium">
                            {paymentSettings.nagadType}
                          </span>
                        </div>
                        <span className="font-mono font-bold text-xs text-neutral-900 dark:text-neutral-100">
                          {paymentSettings.nagadNumber}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyToClipboard(paymentSettings.nagadNumber, 'nagad');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border border-orange-200 dark:border-orange-800 text-[11px] font-bold flex items-center space-x-1 active:scale-95"
                    >
                      {copiedKey === 'nagad' ? (
                        <>
                          <CheckCheck size={13} className="text-emerald-500" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Rocket Card */}
                  {paymentSettings.rocketNumber && (
                    <div
                      onClick={() => setSelectedMethod('rocket')}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                        selectedMethod === 'rocket'
                          ? 'border-neutral-950 dark:border-white bg-neutral-100 dark:bg-neutral-800/80 ring-1 ring-neutral-950/20 dark:ring-white/20'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5">
                        <div className="w-8 h-8 rounded-xl bg-neutral-900 dark:bg-white flex items-center justify-center text-white dark:text-black font-black text-xs shadow-xs">
                          রকেট
                        </div>
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-extrabold text-xs">Rocket</span>
                            <span className="px-1.5 py-0.2 rounded-md bg-neutral-200 dark:bg-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-400 font-medium">
                              {paymentSettings.rocketType}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-xs text-neutral-900 dark:text-neutral-100">
                            {paymentSettings.rocketNumber}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          copyToClipboard(paymentSettings.rocketNumber, 'rocket');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold flex items-center space-x-1 active:scale-95"
                      >
                        {copiedKey === 'rocket' ? (
                          <>
                            <CheckCheck size={13} className="text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Instructions Collapsible */}
                {showInstructions && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3.5 rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-700 dark:text-neutral-300 space-y-1.5 leading-relaxed"
                  >
                    <p className="font-bold text-amber-600 dark:text-amber-400">পেমেন্ট করার নিয়মাবলী:</p>
                    <p className="whitespace-pre-line text-[11px]">{paymentSettings.paymentInstructions}</p>
                  </motion.div>
                )}
              </div>

              {/* 3. Transaction Form */}
              <form onSubmit={handleSubmit} className="space-y-3 pt-1">
                <label className="text-[11px] font-extrabold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider block">
                  ৩. ট্রানজেকশন তথ্য পূরণ করুন (Submit Proof)
                </label>

                <div className="space-y-2.5 p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-200 dark:border-neutral-700/80">
                  <div>
                    <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                      আপনার প্রেরক নাম্বার (Sender Mobile Number)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="যে নাম্বার থেকে টাকা পাঠিয়েছেন (যেমন: 017xxxxxxxx)"
                      value={senderNumber}
                      onChange={e => setSenderNumber(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                      ট্রানজেকশন আইডি (Transaction ID / TrxID)
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="যেমন: 9J4K8L2M বা BLK4928"
                      value={trxId}
                      onChange={e => setTrxId(e.target.value)}
                      className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-mono font-bold uppercase focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 text-neutral-500">
                    <span>নির্বাচিত মেথড: <strong className="uppercase text-neutral-800 dark:text-neutral-200">{selectedMethod}</strong></span>
                    <span>মোট টাকা: <strong className="text-amber-600 dark:text-amber-400">৳{currentPkg.price}</strong></span>
                  </div>
                </div>

                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || !senderNumber.trim() || !trxId.trim()}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-black shadow-lg shadow-amber-500/20 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>জমা হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>পেমেন্ট ভেরিফিকেশন জমা দিন (Submit Request)</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* Professional Tools Section */}
          <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
              Creator Insights &amp; Monetization
            </label>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              <div>
                <button
                  type="button"
                  onClick={() => setExpandedTool(prev => (prev === 'insights' ? null : 'insights'))}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <BarChart3 size={18} className="text-neutral-800 dark:text-neutral-200" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Creator Account Insights</span>
                      <span className="text-[10px] text-neutral-400">
                        {creatorStats.posts} posts • {creatorStats.likes} likes • {currentUser.followersCount || 0} followers
                      </span>
                    </div>
                  </div>
                  {expandedTool === 'insights' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {expandedTool === 'insights' && (
                  <div className="px-4 pb-3 pt-1 grid grid-cols-3 gap-2 text-center border-t border-neutral-200/50 dark:border-neutral-800">
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900">
                      <span className="text-xs font-extrabold block">{creatorStats.likes}</span>
                      <span className="text-[10px] text-neutral-400">Likes</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900">
                      <span className="text-xs font-extrabold block">{creatorStats.comments}</span>
                      <span className="text-[10px] text-neutral-400">Comments</span>
                    </div>
                    <div className="p-2 rounded-xl bg-white dark:bg-neutral-900">
                      <span className="text-xs font-extrabold block">{creatorStats.shares}</span>
                      <span className="text-[10px] text-neutral-400">Shares</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setExpandedTool(prev => (prev === 'subscriptions' ? null : 'subscriptions'))}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <DollarSign size={18} className="text-emerald-500" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Creator Subscriptions</span>
                      <span className="text-[10px] text-neutral-400">
                        {currentUser.hasGoldCrown ? 'Active Gold Crown VIP Creator Tier' : 'Available with Gold Crown VIP tier'}
                      </span>
                    </div>
                  </div>
                  {expandedTool === 'subscriptions' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {expandedTool === 'subscriptions' && (
                  <div className="px-4 pb-3 pt-1 text-[11px] text-neutral-600 dark:text-neutral-300 border-t border-neutral-200/50 dark:border-neutral-800">
                    {currentUser.hasGoldCrown
                      ? 'Your VIP badge, golden ring, and priority shop/explore visibility are enabled on your profile.'
                      : 'Select any Gold Crown VIP plan above to unlock creator monetization tools and priority discovery.'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-xs font-bold transition-colors cursor-pointer"
          >
            বন্ধ করুন (Close)
          </button>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
