import React, { useState } from 'react';
import { 
  Crown, 
  Search, 
  Sparkles, 
  CheckCircle2, 
  History, 
  ShieldCheck, 
  Plus, 
  X,
  Sliders,
  Check,
  AlertCircle,
  Clock,
  Copy,
  CheckCheck,
  Phone,
  CreditCard,
  Save,
  Trash2,
  XCircle,
  Eye,
  Filter
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { HolographicFrame } from '../common/HolographicFrame';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { GoldCrownPurchaseRequest, PaymentGatewaySettings, HologramRingStyle } from '../../types';

export const AdminGoldCrownScreen: React.FC = () => {
  const { 
    users, 
    toggleUserGoldCrown, 
    setUserHologramRing,
    auditLogs,
    goldCrownRequests,
    approveGoldCrownRequest,
    rejectGoldCrownRequest,
    paymentSettings,
    updatePaymentSettings
  } = useAdmin();
  const { currentUser, allAccounts } = useAuth();
  const allAvailableUsers = users.length > 0 ? users : allAccounts;

  const [activeTab, setActiveTab] = useState<'requests' | 'settings' | 'users' | 'rings'>('rings');
  const [requestFilter, setRequestFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Direct Grant Modal State
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [selectedUserForGrant, setSelectedUserForGrant] = useState<string>('');
  const [selectedRingForGrant, setSelectedRingForGrant] = useState<HologramRingStyle>('divine_prism');
  const [grantReason, setGrantReason] = useState<string>('Premium Creator VIP Grant');
  const [tierDuration, setTierDuration] = useState<string>('Lifetime VIP');

  // Quick Ring Assign Modal in Rings Tab
  const [assignRingModalUser, setAssignRingModalUser] = useState<string>('');
  const [assignRingStyle, setAssignRingStyle] = useState<HologramRingStyle>('divine_prism');
  const [assignRingSuccess, setAssignRingSuccess] = useState<string | null>(null);

  // Reject Modal State
  const [rejectModalReq, setRejectModalReq] = useState<GoldCrownPurchaseRequest | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('TrxID বা পেমেন্ট ভেরিফিকেশন মেলেনি। অনুগ্রহ করে সঠিক TrxID দিয়ে পুনরায় চেষ্টা করুন।');

  // Approve Modal State
  const [approveModalReq, setApproveModalReq] = useState<GoldCrownPurchaseRequest | null>(null);
  const [approveRingStyle, setApproveRingStyle] = useState<HologramRingStyle>('divine_prism');
  const [approveNote, setApproveNote] = useState<string>('পেমেন্ট সফলভাবে ভেরিফাই করা হয়েছে। Hologram Ring VIP সক্রিয় হয়েছে।');

  // Payment Settings Form State
  const [formSettings, setFormSettings] = useState<PaymentGatewaySettings>(paymentSettings);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Sync form settings when context changes
  React.useEffect(() => {
    setFormSettings(paymentSettings);
  }, [paymentSettings]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Gold Crown users list
  const goldCrownUsers = users.filter(u => u.hasGoldCrown);
  const nonCrownUsers = users.filter(u => !u.hasGoldCrown);

  const filteredCrownUsers = goldCrownUsers.filter(u =>
    u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.displayName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Filtered requests
  const filteredRequests = goldCrownRequests.filter(req => {
    if (requestFilter !== 'all' && req.status !== requestFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        req.username.toLowerCase().includes(q) ||
        req.displayName.toLowerCase().includes(q) ||
        req.trxId.toLowerCase().includes(q) ||
        req.senderNumber.includes(q)
      );
    }
    return true;
  });

  const pendingCount = goldCrownRequests.filter(r => r.status === 'pending').length;

  const handleGrantCrown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserForGrant) return;
    await toggleUserGoldCrown(selectedUserForGrant, true, `${grantReason} (${tierDuration})`, selectedRingForGrant);
    setShowGrantModal(false);
    setSelectedUserForGrant('');
  };

  const handleRevokeCrown = async (uid: string, username: string) => {
    if (confirm(`Are you sure you want to deactivate Gold Crown for @${username}?`)) {
      await toggleUserGoldCrown(uid, false, 'Administrative Gold Crown deactivation');
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveModalReq) return;
    await approveGoldCrownRequest(approveModalReq.id, approveNote);
    await setUserHologramRing(approveModalReq.userId, approveRingStyle, `Approved purchase request with ${approveRingStyle}`);
    setApproveModalReq(null);
  };

  const handleQuickAssignRing = async (uid: string, ringStyle: HologramRingStyle) => {
    const targetUser = users.find(u => u.uid === uid) || allAccounts.find(u => u.uid === uid);
    await setUserHologramRing(uid, ringStyle, `Admin 1-click assigned ${ringStyle} ring`);
    const name = targetUser ? `@${targetUser.username}` : 'অ্যাকাউন্ট';
    setAssignRingSuccess(`${name}-এর প্রোফাইলে ${getHologramRingInfo(ringStyle).nameBn} সফলভাবে যুক্ত ও সেভ হয়েছে! 👑`);
    setTimeout(() => setAssignRingSuccess(null), 3500);
  };

  const handleConfirmReject = async () => {
    if (!rejectModalReq) return;
    await rejectGoldCrownRequest(rejectModalReq.id, rejectReason);
    setRejectModalReq(null);
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePaymentSettings(formSettings);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/5 border border-amber-500/30 space-y-3 relative overflow-hidden shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-black shadow-md">
              <Crown size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold flex items-center space-x-1.5">
                <span>Gold Crown & Payment Suite</span>
              </h2>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                bKash / Nagad payment gateway & manual VIP approval
              </span>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {pendingCount > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500 text-black text-[11px] font-extrabold animate-pulse">
                {pendingCount} Pending
              </span>
            )}
            <span className="px-2.5 py-1 rounded-full bg-neutral-900/10 dark:bg-white/10 text-neutral-700 dark:text-neutral-300 text-[11px] font-bold">
              {goldCrownUsers.length} VIP Users
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl bg-neutral-200/70 dark:bg-neutral-800/80 p-1 gap-1">
          <button
            onClick={() => setActiveTab('rings')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'rings'
                ? 'bg-gradient-to-r from-pink-500 to-purple-600 text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Sparkles size={14} />
            <span>হোলোগ্রাম রিং স্যুট</span>
          </button>

          <button
            onClick={() => setActiveTab('requests')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'requests'
                ? 'bg-white dark:bg-neutral-900 text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <CreditCard size={14} />
            <span>পেমেন্ট রিকোয়েস্ট</span>
            {pendingCount > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-500 text-black text-[10px] flex items-center justify-center font-black">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'users'
                ? 'bg-white dark:bg-neutral-900 text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Crown size={14} />
            <span>সক্রিয় VIP</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`py-2 px-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center space-x-1.5 ${
              activeTab === 'settings'
                ? 'bg-white dark:bg-neutral-900 text-amber-600 dark:text-amber-400 shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900'
            }`}
          >
            <Sliders size={14} />
            <span>বিকাশ/নগদ কনফিগ</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner for Ring Assignment */}
      {assignRingSuccess && (
        <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center space-x-2 animate-in fade-in duration-200">
          <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
          <span>{assignRingSuccess}</span>
        </div>
      )}

      {/* ================= TAB 0: HOLOGRAM RING SUITE (5 TIERS) ================= */}
      {activeTab === 'rings' && (
        <div className="space-y-4">
          {/* Header Banner */}
          <div className="p-4 rounded-3xl bg-gradient-to-r from-purple-900/30 via-pink-900/20 to-blue-900/30 border border-purple-500/30 backdrop-blur-md space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-pink-500 via-purple-500 to-cyan-400 flex items-center justify-center shadow-md">
                  <Sparkles size={16} className="text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-neutral-900 dark:text-white">
                    হোলোগ্রাফিক প্রোফাইল রিং স্যুট (৫টি প্রিমিয়াম টিয়ার)
                  </h3>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                    প্রতিটি ডিজাইন আগেরটি থেকে আরও উন্নত ও চোখধাঁধানো অ্যানিমেশনে সজ্জিত। এডমিন যে কোনো অ্যাকাউন্টে ১-ক্লিকে যুক্ত করতে পারবেন।
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowGrantModal(true)}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-black shadow-md active:scale-95 shrink-0 flex items-center space-x-1"
              >
                <Plus size={14} />
                <span>অ্যাকাউন্টে যুক্ত করুন</span>
              </button>
            </div>
          </div>

          {/* 5 Hologram Ring Showcase Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {HOLOGRAM_RING_STYLES.map((tier) => (
              <div
                key={tier.id}
                className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-sm space-y-3 relative overflow-hidden transition-all hover:border-purple-400/50"
              >
                {/* Top Badge */}
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black border ${tier.tagClass}`}>
                    {tier.badgeEmoji} {tier.badgeText}
                  </span>
                  <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                    Tier #{tier.tier}
                  </span>
                </div>

                {/* Avatar Preview & Details */}
                <div className="flex items-center space-x-3.5 pt-1">
                  <div className="shrink-0 p-1">
                    <HolographicFrame size="lg" style={tier.id}>
                      <img
                        src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80"
                        alt={tier.nameEn}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </HolographicFrame>
                  </div>

                  <div className="flex flex-col min-w-0 space-y-0.5">
                    <h4 className="text-xs font-black text-neutral-900 dark:text-white truncate">
                      {tier.nameBn}
                    </h4>
                    <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 truncate">
                      {tier.nameEn}
                    </span>
                    <span className="text-[10px] font-medium text-pink-600 dark:text-pink-400">
                      ✨ {tier.subtitleBn}
                    </span>
                  </div>
                </div>

                {/* Technical / Visual Description */}
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-2xl border border-neutral-100 dark:border-neutral-800">
                  {tier.descriptionBn}
                </p>

                {/* Quick 1-Click User Assigner */}
                <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {currentUser && (
                    <button
                      type="button"
                      onClick={() => handleQuickAssignRing(currentUser.uid, tier.id)}
                      className={`px-3 py-2 rounded-xl text-[11px] font-black border transition-all active:scale-95 flex items-center justify-center space-x-1 shrink-0 ${
                        currentUser.hologramRingStyle === tier.id && currentUser.hasGoldCrown
                          ? 'bg-amber-500 text-black border-amber-400 shadow-xs'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20'
                      }`}
                    >
                      <span>👑 আমার আইডিতে দিন</span>
                      {currentUser.hologramRingStyle === tier.id && currentUser.hasGoldCrown && (
                        <span className="text-[9px] bg-black text-white px-1.5 py-0.5 rounded-full">Active</span>
                      )}
                    </button>
                  )}

                  <select
                    id={`quick-assign-${tier.id}`}
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        handleQuickAssignRing(e.target.value, tier.id);
                        e.target.value = '';
                      }
                    }}
                    className="flex-1 px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold text-neutral-800 dark:text-neutral-200 focus:outline-hidden"
                  >
                    <option value="">👤 যে কোনো একাউন্ট সিলেক্ট করে রিং সেভ করুন...</option>
                    {allAvailableUsers.map(u => (
                      <option key={u.uid} value={u.uid}>
                        @{u.username} ({u.displayName}) {u.hologramRingStyle === tier.id && u.hasGoldCrown ? '✓ (বর্তমানে আছে)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ================= TAB 1: PURCHASE REQUESTS ================= */}
      {activeTab === 'requests' && (
        <div className="space-y-3">
          {/* Sub Filters & Search */}
          <div className="flex items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-2.5 text-neutral-400" />
              <input
                type="text"
                placeholder="Search by TrxID, username, phone..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-white dark:bg-neutral-900 rounded-xl pl-8 pr-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-amber-500 border border-neutral-200 dark:border-neutral-800"
              />
            </div>
            <div className="flex rounded-xl bg-neutral-100 dark:bg-neutral-800 p-0.5 border border-neutral-200 dark:border-neutral-700 text-[11px] font-bold">
              {(['pending', 'approved', 'rejected', 'all'] as const).map(filter => (
                <button
                  key={filter}
                  onClick={() => setRequestFilter(filter)}
                  className={`px-2.5 py-1.5 rounded-lg capitalize transition-colors ${
                    requestFilter === filter
                      ? 'bg-amber-500 text-black shadow-xs'
                      : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          {/* Request Cards List */}
          <div className="space-y-2.5">
            {filteredRequests.length === 0 ? (
              <div className="text-center py-12 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 p-6 space-y-2">
                <CheckCircle2 size={32} className="mx-auto text-neutral-400" />
                <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  কোনো {requestFilter !== 'all' ? requestFilter : ''} পেমেন্ট রিকোয়েস্ট পাওয়া যায়নি।
                </p>
                <span className="text-[11px] text-neutral-400 block">
                  ইউজাররা বিকাশ বা নগদ দিয়ে পেমেন্ট করে TrxID পাঠালে এখানে শো করবে।
                </span>
              </div>
            ) : (
              filteredRequests.map(req => {
                const methodColor = 
                  req.method === 'bkash' ? 'bg-pink-600 text-white' :
                  req.method === 'nagad' ? 'bg-orange-600 text-white' : 'bg-purple-600 text-white';

                return (
                  <div
                    key={req.id}
                    className={`p-4 rounded-3xl bg-white dark:bg-neutral-900 border shadow-xs space-y-3 transition-all ${
                      req.status === 'pending'
                        ? 'border-amber-500/50 dark:border-amber-500/40 ring-1 ring-amber-500/20'
                        : req.status === 'approved'
                        ? 'border-emerald-500/30'
                        : 'border-red-500/30 opacity-75'
                    }`}
                  >
                    {/* Header with User Info & Status */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <Avatar
                          src={req.photoURL}
                          alt={req.username}
                          size="md"
                        />
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-extrabold text-xs">@{req.username}</span>
                            <span className="text-[11px] text-neutral-500">({req.displayName})</span>
                          </div>
                          <span className="text-[10px] text-neutral-400">
                            {new Date(req.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${methodColor}`}>
                          {req.method}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                          req.status === 'pending'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                            : req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300'
                        }`}>
                          {req.status}
                        </span>
                      </div>
                    </div>

                    {/* Transaction & Package Details Box */}
                    <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200/70 dark:border-neutral-700/60 space-y-2 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-neutral-400 font-bold block">প্যাকেজ (Package)</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {req.packageName} (৳{req.amount})
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-neutral-400 font-bold block">প্রেরক নাম্বার (Sender No.)</span>
                          <div className="flex items-center space-x-1.5 font-mono font-bold">
                            <span>{req.senderNumber}</span>
                            <button
                              onClick={() => copyToClipboard(req.senderNumber, `phone_${req.id}`)}
                              className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
                              title="Copy Phone"
                            >
                              {copiedId === `phone_${req.id}` ? <CheckCheck size={13} className="text-emerald-500" /> : <Copy size={13} />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="pt-1 border-t border-neutral-200/60 dark:border-neutral-700/60 flex items-center justify-between">
                        <div>
                          <span className="text-[10px] text-neutral-400 font-bold block">ট্রানজেকশন আইডি (TrxID)</span>
                          <span className="font-mono font-black text-neutral-900 dark:text-white text-xs select-all">
                            {req.trxId}
                          </span>
                        </div>
                        <button
                          onClick={() => copyToClipboard(req.trxId, `trx_${req.id}`)}
                          className="px-2.5 py-1 rounded-xl bg-white dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-[11px] font-bold border border-neutral-300 dark:border-neutral-600 flex items-center space-x-1 active:scale-95"
                        >
                          {copiedId === `trx_${req.id}` ? (
                            <>
                              <Check size={12} className="text-emerald-500" />
                              <span>Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy TrxID</span>
                            </>
                          )}
                        </button>
                      </div>

                      {req.adminNote && (
                        <div className="p-2 rounded-xl bg-neutral-200/50 dark:bg-neutral-900/60 text-[11px] text-neutral-600 dark:text-neutral-300">
                          <span className="font-bold text-neutral-400 block text-[9px]">Admin Note:</span>
                          {req.adminNote}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons for Pending Requests */}
                    {req.status === 'pending' && (
                      <div className="flex items-center space-x-2 pt-1">
                        <button
                          onClick={() => setRejectModalReq(req)}
                          className="flex-1 py-2.5 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 text-xs font-extrabold transition-all hover:bg-red-100 active:scale-98 flex items-center justify-center space-x-1.5"
                        >
                          <XCircle size={15} />
                          <span>বাতিল করুন (Reject)</span>
                        </button>

                        <button
                          onClick={() => setApproveModalReq(req)}
                          className="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-black shadow-md shadow-emerald-500/20 active:scale-98 flex items-center justify-center space-x-1.5 hover:opacity-95"
                        >
                          <CheckCircle2 size={16} />
                          <span>অনুমোদন ও VIP প্রদান (Approve)</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: PAYMENT SETTINGS CONFIG ================= */}
      {activeTab === 'settings' && (
        <form onSubmit={handleSavePaymentSettings} className="space-y-4">
          <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2">
                <Sliders size={18} className="text-amber-500" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider text-neutral-600 dark:text-neutral-300">
                  বিকাশ ও নগদ পেমেন্ট সেটিংস কনফিগারেশন
                </h3>
              </div>
              {saveSuccess && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-black text-[11px] font-extrabold animate-bounce">
                  Saved!
                </span>
              )}
            </div>

            {/* bKash Config */}
            <div className="p-3.5 rounded-2xl bg-pink-50/50 dark:bg-pink-950/20 border border-pink-200 dark:border-pink-900/40 space-y-3">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-pink-600" />
                <span className="font-black text-xs text-pink-700 dark:text-pink-300">bKash (বিকাশ) Settings</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    বিকাশ নাম্বার (Phone Number)
                  </label>
                  <input
                    type="text"
                    required
                    value={formSettings.bkashNumber}
                    onChange={e => setFormSettings({ ...formSettings, bkashNumber: e.target.value })}
                    placeholder="e.g. 01700000000"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-pink-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    একাউন্ট টাইপ (Account Type)
                  </label>
                  <select
                    value={formSettings.bkashType}
                    onChange={e => setFormSettings({ ...formSettings, bkashType: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-bold focus:outline-hidden"
                  >
                    <option value="Personal (Send Money)">Personal (Send Money / সেন্ড মানি)</option>
                    <option value="Merchant (Payment)">Merchant (Payment / পেমেন্ট)</option>
                    <option value="Agent (Cash Out)">Agent (Cash Out / ক্যাশ আউট)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Nagad Config */}
            <div className="p-3.5 rounded-2xl bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 space-y-3">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-orange-600" />
                <span className="font-black text-xs text-orange-700 dark:text-orange-300">Nagad (নগদ) Settings</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    নগদ নাম্বার (Phone Number)
                  </label>
                  <input
                    type="text"
                    required
                    value={formSettings.nagadNumber}
                    onChange={e => setFormSettings({ ...formSettings, nagadNumber: e.target.value })}
                    placeholder="e.g. 01800000000"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    একাউন্ট টাইপ (Account Type)
                  </label>
                  <select
                    value={formSettings.nagadType}
                    onChange={e => setFormSettings({ ...formSettings, nagadType: e.target.value })}
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-bold focus:outline-hidden"
                  >
                    <option value="Personal (Send Money)">Personal (Send Money / সেন্ড মানি)</option>
                    <option value="Merchant (Payment)">Merchant (Payment / পেমেন্ট)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Rocket Config */}
            <div className="p-3.5 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/40 space-y-3">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-purple-600" />
                <span className="font-black text-xs text-purple-700 dark:text-purple-300">Rocket (রকেট) Settings</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    রকেট নাম্বার (Phone with Check Digit)
                  </label>
                  <input
                    type="text"
                    value={formSettings.rocketNumber}
                    onChange={e => setFormSettings({ ...formSettings, rocketNumber: e.target.value })}
                    placeholder="e.g. 01900000000-8"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-neutral-500 block mb-1">
                    একাউন্ট টাইপ (Account Type)
                  </label>
                  <input
                    type="text"
                    value={formSettings.rocketType}
                    onChange={e => setFormSettings({ ...formSettings, rocketType: e.target.value })}
                    placeholder="Personal"
                    className="w-full px-3 py-2 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs font-bold focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            {/* Pricing Packages */}
            <div className="space-y-2 pt-2">
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                প্যাকেজ মূল্য তালিকা (Package Pricing in ৳ BDT)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <span className="text-[10px] text-neutral-500 font-bold block">1 Month VIP (৳)</span>
                  <input
                    type="number"
                    min="10"
                    value={formSettings.priceMonthly}
                    onChange={e => setFormSettings({ ...formSettings, priceMonthly: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-white dark:bg-neutral-900 rounded-lg text-xs font-bold"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <span className="text-[10px] text-neutral-500 font-bold block">3 Months VIP (৳)</span>
                  <input
                    type="number"
                    min="10"
                    value={formSettings.priceThreeMonths}
                    onChange={e => setFormSettings({ ...formSettings, priceThreeMonths: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-white dark:bg-neutral-900 rounded-lg text-xs font-bold"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <span className="text-[10px] text-neutral-500 font-bold block">1 Year VIP (৳)</span>
                  <input
                    type="number"
                    min="10"
                    value={formSettings.priceYearly}
                    onChange={e => setFormSettings({ ...formSettings, priceYearly: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-white dark:bg-neutral-900 rounded-lg text-xs font-bold"
                  />
                </div>

                <div className="p-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 space-y-1">
                  <span className="text-[10px] text-neutral-500 font-bold block">Lifetime VIP (৳)</span>
                  <input
                    type="number"
                    min="10"
                    value={formSettings.priceLifetime}
                    onChange={e => setFormSettings({ ...formSettings, priceLifetime: Number(e.target.value) })}
                    className="w-full px-2 py-1 bg-white dark:bg-neutral-900 rounded-lg text-xs font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Payment Instructions Field */}
            <div className="space-y-1 pt-1">
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block">
                পেমেন্ট নির্দেশিকা টেক্সট (Payment Instructions shown to user)
              </label>
              <textarea
                rows={4}
                value={formSettings.paymentInstructions}
                onChange={e => setFormSettings({ ...formSettings, paymentInstructions: e.target.value })}
                className="w-full px-3 py-2 bg-neutral-50 dark:bg-neutral-800/80 border border-neutral-300 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden leading-relaxed"
              />
            </div>

            {/* Save Button */}
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-black shadow-md shadow-amber-500/20 active:scale-98 flex items-center justify-center space-x-2"
            >
              <Save size={16} />
              <span>পেমেন্ট সেটিংস সেভ করুন (Save Settings)</span>
            </button>
          </div>
        </form>
      )}

      {/* ================= TAB 3: ACTIVE USERS & MANUAL GRANT ================= */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {/* Grant New Crown Trigger Button */}
          <button
            onClick={() => setShowGrantModal(true)}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-black shadow-md active:scale-98 flex items-center justify-center space-x-1.5"
          >
            <Plus size={16} />
            <span>সরাসরি Gold Crown VIP প্রদান করুন (Manual Grant)</span>
          </button>

          {/* Search Box */}
          <div className="relative flex items-center">
            <Search size={16} className="absolute left-3 text-neutral-400" />
            <input
              type="text"
              placeholder="Search active Gold Crown creators..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-neutral-900 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 border border-neutral-200 dark:border-neutral-800 shadow-xs"
            />
          </div>

          {/* Gold Crown Users List */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider block">
              Active Gold Crown VIP Profiles ({filteredCrownUsers.length})
            </span>

            {filteredCrownUsers.length === 0 ? (
              <div className="text-center py-8 text-neutral-400 text-xs">
                No Gold Crown profiles match your search.
              </div>
            ) : (
              filteredCrownUsers.map(user => {
                const ringInfo = getHologramRingInfo(user.hologramRingStyle || 'silver_celestial');
                return (
                  <div
                    key={user.uid}
                    className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Avatar
                        src={user.photoURL}
                        alt={user.username}
                        size="md"
                        hasGoldCrown={true}
                        hologramRingStyle={user.hologramRingStyle || 'silver_celestial'}
                      />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center space-x-1.5 flex-wrap">
                          <span className="font-bold text-xs truncate">@{user.username}</span>
                          <GoldCrownBadge size={13} />
                          {user.isVerified && <VerifiedBadge size={13} />}
                        </div>
                        <span className="text-[11px] text-neutral-500 truncate">{user.displayName}</span>
                        <div className="flex items-center space-x-1 mt-0.5">
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${ringInfo.tagClass}`}>
                            {ringInfo.badgeEmoji} {ringInfo.nameBn}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Ring Selector & Revoke Actions */}
                    <div className="flex items-center space-x-2 self-end sm:self-center">
                      <select
                        value={user.hologramRingStyle || 'silver_celestial'}
                        onChange={(e) => handleQuickAssignRing(user.uid, e.target.value as HologramRingStyle)}
                        className="px-2.5 py-1.5 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-[11px] font-bold text-neutral-800 dark:text-neutral-200 focus:outline-hidden"
                      >
                        {HOLOGRAM_RING_STYLES.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.badgeEmoji} {r.nameBn} (T{r.tier})
                          </option>
                        ))}
                      </select>

                      <button
                        onClick={() => handleRevokeCrown(user.uid, user.username)}
                        className="px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[11px] font-bold border border-red-200 dark:border-red-800 active:scale-95"
                      >
                        Deactivate
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Audit History Logs */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center space-x-1.5 text-xs font-bold text-neutral-500 uppercase tracking-wider">
              <History size={14} />
              <span>Gold Crown Audit History</span>
            </div>

            <div className="space-y-1.5">
              {(auditLogs || []).filter(l => l?.action?.includes('GOLD_CROWN')).slice(0, 10).map(log => (
                <div
                  key={log.id}
                  className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className={log.action.includes('APPROVE') || log.action.includes('ACTIVATE') ? 'text-amber-500' : 'text-red-500'}>
                      {log.action.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] text-neutral-400">
                      {new Date(log.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-neutral-700 dark:text-neutral-300 text-[11px]">{log.reason}</p>
                  <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-0.5">
                    <span>Target: @{log.targetName}</span>
                    <span>Admin: @{log.adminUsername}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================= APPROVAL CONFIRMATION MODAL ================= */}
      {approveModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2 text-emerald-500">
                <CheckCircle2 size={20} />
                <span className="font-black text-sm">অনুমোদন নিশ্চিতকরণ</span>
              </div>
              <button onClick={() => setApproveModalReq(null)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 space-y-1 text-xs">
              <p className="font-bold">ইউজার: @{approveModalReq.username} ({approveModalReq.displayName})</p>
              <p className="text-amber-600 dark:text-amber-400 font-bold">প্যাকেজ: {approveModalReq.packageName} (৳{approveModalReq.amount})</p>
              <p className="font-mono">মেথড: {approveModalReq.method.toUpperCase()} | TrxID: {approveModalReq.trxId}</p>
            </div>

            <div>
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                হোলোগ্রাম রিং স্টাইল সিলেক্ট করুন (Hologram Ring Tier)
              </label>
              <select
                value={approveRingStyle}
                onChange={e => setApproveRingStyle(e.target.value as HologramRingStyle)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white focus:outline-hidden mb-2"
              >
                {HOLOGRAM_RING_STYLES.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.badgeEmoji} Tier {r.tier}: {r.nameBn} ({r.nameEn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                অনুমোদন নোট / এসএমএস বার্তা (Approval Note)
              </label>
              <input
                type="text"
                value={approveNote}
                onChange={e => setApproveNote(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setApproveModalReq(null)}
                className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-600 dark:text-neutral-300"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-black shadow-md"
              >
                অনুমোদন করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= REJECT CONFIRMATION MODAL ================= */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2 text-red-500">
                <XCircle size={20} />
                <span className="font-black text-sm">পেমেন্ট বাতিল কারণ</span>
              </div>
              <button onClick={() => setRejectModalReq(null)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 space-y-1 text-xs">
              <p className="font-bold">ইউজার: @{rejectModalReq.username}</p>
              <p className="font-mono">TrxID: {rejectModalReq.trxId} | Method: {rejectModalReq.method.toUpperCase()}</p>
            </div>

            <div>
              <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                বাতিলের কারণ (Rejection Reason shown to user)
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            <div className="flex items-center space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectModalReq(null)}
                className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-600 dark:text-neutral-300"
              >
                ফিরে যান
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-xs font-black shadow-md"
              >
                বাতিল নিশ্চিত করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MANUAL GRANT MODAL ================= */}
      {showGrantModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2">
                <Crown size={18} className="text-amber-500" />
                <span className="font-bold text-sm">Grant Gold Crown</span>
              </div>
              <button onClick={() => setShowGrantModal(false)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleGrantCrown} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Select User
                </label>
                <select
                  required
                  value={selectedUserForGrant}
                  onChange={e => setSelectedUserForGrant(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="">-- ইউজার বেছে নিন --</option>
                  {allAvailableUsers.map(u => (
                    <option key={u.uid} value={u.uid}>
                      @{u.username} ({u.displayName}) {u.hasGoldCrown ? `👑 [VIP: ${getHologramRingInfo(u.hologramRingStyle || 'silver_celestial').nameBn}]` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1.5">
                  হোলোগ্রাম রিং ডিজাইন (Hologram Ring Tier)
                </label>
                <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                  {HOLOGRAM_RING_STYLES.map(r => {
                    const isSelected = selectedRingForGrant === r.id;
                    return (
                      <div
                        key={r.id}
                        onClick={() => setSelectedRingForGrant(r.id)}
                        className={`p-2 rounded-2xl border cursor-pointer flex items-center justify-between transition-all ${
                          isSelected
                            ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-500 ring-2 ring-purple-500/30'
                            : 'bg-neutral-50 dark:bg-neutral-800/60 border-neutral-200 dark:border-neutral-700 hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5">
                          <HolographicFrame size="sm" style={r.id}>
                            <div className="w-full h-full bg-slate-200 dark:bg-slate-700 rounded-full" />
                          </HolographicFrame>
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-neutral-900 dark:text-white">
                              {r.badgeEmoji} {r.nameBn}
                            </span>
                            <span className="text-[10px] text-neutral-500 truncate">{r.nameEn}</span>
                          </div>
                        </div>
                        {isSelected && (
                          <CheckCircle2 size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Tier / Duration
                </label>
                <select
                  value={tierDuration}
                  onChange={e => setTierDuration(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="Lifetime VIP">👑 Lifetime VIP Creator</option>
                  <option value="1 Year VIP">🌟 1-Year VIP</option>
                  <option value="3 Months VIP">⭐ 3-Months VIP</option>
                  <option value="1 Month VIP">💫 1-Month VIP</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Audit Reason
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Creator Ambassador or verified bank transfer"
                  value={grantReason}
                  onChange={e => setGrantReason(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
                />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedUserForGrant}
                  className="flex-1 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black text-xs font-bold shadow-md disabled:opacity-40"
                >
                  Confirm Grant
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
