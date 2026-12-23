import React, { useState } from 'react';
import { 
  CheckCircle2, 
  Search, 
  Check, 
  X, 
  ExternalLink, 
  FileText, 
  History, 
  ShieldCheck, 
  Plus, 
  UserCheck, 
  UserX 
} from 'lucide-react';
import { VerificationRequest } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { sanitizeExternalUrl } from '../../utils/urlUtils';

export const AdminVerificationScreen: React.FC = () => {
  const { 
    verificationRequests, 
    reviewVerificationRequest, 
    toggleUserVerification, 
    users, 
    auditLogs 
  } = useAdmin();

  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'all'>('pending');
  const [selectedReq, setSelectedReq] = useState<VerificationRequest | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [showDirectVerifyModal, setShowDirectVerifyModal] = useState(false);
  const [directUserUid, setDirectUserUid] = useState('');

  const filteredRequests = verificationRequests.filter(r => {
    if (activeTab === 'pending') return r.status === 'pending';
    if (activeTab === 'approved') return r.status === 'approved';
    return true;
  });

  const verifiedUsers = users.filter(u => u.isVerified);
  const unverifiedUsers = users.filter(u => !u.isVerified);

  const handleReview = async (approved: boolean) => {
    if (!selectedReq) return;
    await reviewVerificationRequest(selectedReq.id, approved, reviewNote);
    setSelectedReq(null);
    setReviewNote('');
  };

  const handleDirectGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directUserUid) return;
    await toggleUserVerification(directUserUid, true, 'Direct admin verification badge grant');
    setShowDirectVerifyModal(false);
    setDirectUserUid('');
  };

  const handleRevoke = async (uid: string, username: string) => {
    await toggleUserVerification(uid, false, 'Administrative verification revoked');
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black shrink-0">
            <CheckCircle2 size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold truncate">ভেরিফিকেশন কন্ট্রোল</h2>
            <span className="text-[10px] text-neutral-500 block truncate">
              {verifiedUsers.length} জন ভেরিফাইড ইউজার
            </span>
          </div>
        </div>

        <button
          onClick={() => setShowDirectVerifyModal(true)}
          className="px-3 py-1.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-[11px] font-bold active:scale-95 flex items-center space-x-1 shrink-0 cursor-pointer"
        >
          <Plus size={13} />
          <span>ব্যাজ দিন</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-bold">
        {[
          { id: 'pending', label: `পেন্ডিং (${verificationRequests.filter(r => r.status === 'pending').length})` },
          { id: 'approved', label: `ভেরিফাইড (${verifiedUsers.length})` },
          { id: 'all', label: `সব (${verificationRequests.length})` },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 pb-2 text-center border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-neutral-950 dark:border-white text-neutral-950 dark:text-white'
                : 'border-transparent text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Requests / Verified List */}
      {activeTab === 'approved' ? (
        <div className="space-y-2">
          {verifiedUsers.map(user => (
            <div
              key={user.uid}
              className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between"
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={user.photoURL}
                  alt={user.username}
                  size="sm"
                  hasGoldCrown={user.hasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center space-x-1">
                    <span className="font-bold text-xs truncate">@{user.username}</span>
                    <VerifiedBadge size={12} />
                  </div>
                  <span className="text-[10px] text-neutral-500 truncate">{user.displayName}</span>
                </div>
              </div>

              <button
                onClick={() => handleRevoke(user.uid, user.username)}
                className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[11px] font-bold border border-red-200 dark:border-red-800 active:scale-95 shrink-0"
              >
                বাতিল
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRequests.length === 0 ? (
            <div className="text-center py-10 text-neutral-400 text-xs">
              No verification requests in this queue.
            </div>
          ) : (
            filteredRequests.map(req => (
              <div
                key={req.id}
                onClick={() => setSelectedReq(req)}
                className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2 cursor-pointer active:scale-98"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs">@{req.username}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                    req.status === 'pending'
                      ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white border border-neutral-300 dark:border-neutral-700'
                      : req.status === 'approved'
                      ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-500'
                      : 'bg-red-50 dark:bg-red-950 text-red-500'
                  }`}>
                    {req.status}
                  </span>
                </div>

                <div className="text-xs space-y-0.5">
                  <span className="text-neutral-500 font-medium">Category: </span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-200">{req.category}</span>
                </div>

                {req.reason && (
                  <p className="text-[11px] text-neutral-500 line-clamp-2">"{req.reason}"</p>
                )}

                <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                  <span>Name: {req.fullName}</span>
                  <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Review Request Modal */}
      {selectedReq && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-1.5 font-bold text-sm">
                <VerifiedBadge size={16} />
                <span>Review Request: @{selectedReq.username}</span>
              </div>
              <button onClick={() => setSelectedReq(null)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-900 text-xs space-y-1.5">
              <div>
                <span className="text-[10px] text-neutral-400 block font-bold uppercase">Full Name</span>
                <span className="font-semibold">{selectedReq.fullName}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 block font-bold uppercase">Category</span>
                <span className="font-semibold">{selectedReq.category}</span>
              </div>
              <div>
                <span className="text-[10px] text-neutral-400 block font-bold uppercase">Submitted Proof / Portfolio</span>
                {(() => {
                  const safeProofHref = sanitizeExternalUrl(selectedReq.documentProofUrl);
                  return safeProofHref ? (
                    <a
                      href={safeProofHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-neutral-950 dark:text-white underline font-bold flex items-center space-x-1 pt-0.5 truncate"
                    >
                      <span className="truncate">{selectedReq.documentProofUrl}</span>
                      <ExternalLink size={12} className="shrink-0" />
                    </a>
                  ) : (
                    <span className="text-neutral-500 text-xs block pt-0.5 truncate">
                      {selectedReq.documentProofUrl || 'Invalid proof link'}
                    </span>
                  );
                })()}
              </div>
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Feedback / Decision Note
              </label>
              <input
                type="text"
                placeholder="Reason or criteria status..."
                value={reviewNote}
                onChange={e => setReviewNote(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            <div className="flex items-center space-x-2 pt-2">
              <button
                onClick={() => handleReview(false)}
                className="flex-1 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold border border-red-200 dark:border-red-800 active:scale-95"
              >
                Reject Request
              </button>
              <button
                onClick={() => handleReview(true)}
                className="flex-1 py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold shadow-md active:scale-95 flex items-center justify-center space-x-1"
              >
                <Check size={14} />
                <span>Approve & Verify</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Grant Modal */}
      {showDirectVerifyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <span className="font-bold text-sm">Direct Grant Verified Badge</span>
              <button onClick={() => setShowDirectVerifyModal(false)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDirectGrant} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Select User
                </label>
                <select
                  required
                  value={directUserUid}
                  onChange={e => setDirectUserUid(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="">-- Choose User --</option>
                  {unverifiedUsers.map(u => (
                    <option key={u.uid} value={u.uid}>
                      @{u.username} ({u.displayName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDirectVerifyModal(false)}
                  className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!directUserUid}
                  className="flex-1 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold shadow-md disabled:opacity-40"
                >
                  Grant Badge
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
