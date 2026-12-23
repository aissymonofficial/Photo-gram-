import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Heart,
  Eye,
  Repeat2,
  Send,
  Bookmark,
  FileText,
  X,
  RefreshCw,
  Zap,
} from 'lucide-react';
import { Post } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { formatPostLikes, getLogicalPostViews, parseMetricInput } from '../../utils/metricUtils';

export interface PostBoostResult {
  likesCount: number;
  viewsCount: number;
  repostsCount: number;
  sharesCount: number;
  savesCount: number;
}

interface AdminPostBoostModalProps {
  post: Post | null;
  onClose: () => void;
  onSuccess?: (result: PostBoostResult, likeDiff: number, targetPost: Post) => void;
  onError?: (message: string) => void;
}

const LIKE_PRESETS = [
  { label: '+50', val: 50 },
  { label: '+100', val: 100 },
  { label: '+500', val: 500 },
  { label: '+1K', val: 1000 },
  { label: '+5K', val: 5000 },
  { label: '+10K', val: 10000 },
];

const ENGAGEMENT_PRESETS = [
  { label: '+10', val: 10 },
  { label: '+50', val: 50 },
  { label: '+100', val: 100 },
  { label: '+500', val: 500 },
  { label: '+1K', val: 1000 },
  { label: '+5K', val: 5000 },
];

export const AdminPostBoostModal: React.FC<AdminPostBoostModalProps> = ({
  post,
  onClose,
  onSuccess,
  onError,
}) => {
  const { posts, updatePostMetrics } = useAdmin();
  const liveTarget = post ? posts.find((p) => p.id === post.id) || post : null;

  const [likesInput, setLikesInput] = useState('0');
  const [viewsInput, setViewsInput] = useState('0');
  const [repostsInput, setRepostsInput] = useState('0');
  const [sharesInput, setSharesInput] = useState('0');
  const [savesInput, setSavesInput] = useState('0');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!post) return;
    const current = posts.find((p) => p.id === post.id) || post;
    setLikesInput(String(Math.max(0, current.likesCount || 0)));
    setViewsInput(String(getLogicalPostViews(current)));
    setRepostsInput(String(Math.max(0, current.repostsCount || 0)));
    setSharesInput(String(Math.max(0, current.sharesCount || 0)));
    setSavesInput(String(Math.max(0, current.savesCount || 0)));
  }, [post?.id]);

  const handleLikesChange = (nextVal: string) => {
    setLikesInput(nextVal);
    if (!liveTarget) return;
    const baseLikes = Math.max(0, liveTarget.likesCount || 0);
    const baseViews = getLogicalPostViews(liveTarget);
    const parsedLikes = Math.max(0, parseMetricInput(nextVal, baseLikes).numeric);
    const diff = parsedLikes - baseLikes;
    const syncedViews =
      diff > 0 ? Math.max(parsedLikes, baseViews + diff) : Math.max(parsedLikes, baseViews);
    setViewsInput(String(syncedViews));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTarget || isSaving) return;

    setIsSaving(true);
    try {
      const baseLikes = Math.max(0, liveTarget.likesCount || 0);
      const baseViews = getLogicalPostViews(liveTarget);
      const baseReposts = Math.max(0, liveTarget.repostsCount || 0);
      const baseShares = Math.max(0, liveTarget.sharesCount || 0);
      const baseSaves = Math.max(0, liveTarget.savesCount || 0);

      const parsedLikes = Math.max(0, parseMetricInput(likesInput, baseLikes).numeric);
      const diff = parsedLikes - baseLikes;
      const parsedViews = Math.max(0, parseMetricInput(viewsInput, baseViews).numeric);
      const nextViews =
        diff > 0
          ? Math.max(parsedLikes, baseViews + diff, parsedViews)
          : Math.max(parsedLikes, parsedViews);
      const parsedReposts = Math.max(0, parseMetricInput(repostsInput, baseReposts).numeric);
      const parsedShares = Math.max(0, parseMetricInput(sharesInput, baseShares).numeric);
      const parsedSaves = Math.max(0, parseMetricInput(savesInput, baseSaves).numeric);

      await updatePostMetrics(liveTarget.id, {
        likesCount: parsedLikes,
        viewsCount: nextViews,
        repostsCount: parsedReposts,
        sharesCount: parsedShares,
        savesCount: parsedSaves,
      });

      onSuccess?.(
        {
          likesCount: parsedLikes,
          viewsCount: nextViews,
          repostsCount: parsedReposts,
          sharesCount: parsedShares,
          savesCount: parsedSaves,
        },
        diff,
        liveTarget
      );
      onClose();
    } catch (err: any) {
      onError?.(err?.message || 'এনগেজমেন্ট আপডেটে সমস্যা হয়েছে');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {liveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="w-full max-w-md max-h-[88vh] overflow-y-auto no-scrollbar rounded-3xl bg-neutral-900 border border-neutral-700 p-4 space-y-3.5 shadow-2xl text-white"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2.5">
              <span className="font-extrabold text-sm text-amber-400 flex items-center space-x-1.5">
                <Zap size={16} className="fill-amber-400 text-amber-400" />
                <span>পোস্ট এনগেজমেন্ট বুস্টার</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>

            {/* Post Summary */}
            <div className="flex items-center space-x-3 p-2.5 rounded-2xl bg-black/40 border border-neutral-800">
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-black shrink-0 border border-neutral-700">
                {liveTarget.coverImageUrl || liveTarget.imageUrl ? (
                  <img
                    src={liveTarget.coverImageUrl || liveTarget.imageUrl}
                    alt="Post Preview"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-neutral-600">
                    <FileText size={18} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <span className="text-xs font-bold text-neutral-200 block truncate">
                  {liveTarget.title || liveTarget.caption || 'No Caption'}
                </span>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-neutral-400">
                  <span>❤️ {formatPostLikes(liveTarget.likesCount || 0)}</span>
                  <span>🔁 {formatPostLikes(liveTarget.repostsCount || 0)}</span>
                  <span>📤 {formatPostLikes(liveTarget.sharesCount || 0)}</span>
                  <span>🔖 {formatPostLikes(liveTarget.savesCount || 0)}</span>
                  <span>👁️ {formatPostLikes(getLogicalPostViews(liveTarget))}</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {/* 1. Likes */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-rose-400 flex items-center space-x-1.5">
                    <Heart size={13} className="fill-rose-500 text-rose-500" />
                    <span>লাইক (Likes)</span>
                  </label>
                  <span className="text-[10px] text-neutral-400">ভিউ অটো-সিঙ্ক হবে</span>
                </div>
                <input
                  type="text"
                  value={likesInput}
                  onChange={(e) => handleLikesChange(e.target.value)}
                  placeholder="e.g. 5000 বা 10K"
                  className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-rose-500 outline-hidden"
                />
                <div className="flex items-center flex-wrap gap-1.5">
                  {LIKE_PRESETS.map((btn) => (
                    <button
                      key={`like-${btn.label}`}
                      type="button"
                      onClick={() => {
                        const curr = parseMetricInput(likesInput, Math.max(0, liveTarget.likesCount || 0)).numeric;
                        handleLikesChange(String(curr + btn.val));
                      }}
                      className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-rose-300 text-[11px] font-mono border border-neutral-700 cursor-pointer"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Reposts */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-emerald-400 flex items-center space-x-1.5">
                    <Repeat2 size={14} />
                    <span>রিপোস্ট (Reposts)</span>
                  </label>
                  <span className="text-[10px] text-neutral-400 tabular-nums">
                    বর্তমান: {formatPostLikes(liveTarget.repostsCount || 0)}
                  </span>
                </div>
                <input
                  type="text"
                  value={repostsInput}
                  onChange={(e) => setRepostsInput(e.target.value)}
                  placeholder="e.g. 500 বা 2.5K"
                  className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-emerald-500 outline-hidden"
                />
                <div className="flex items-center flex-wrap gap-1.5">
                  {ENGAGEMENT_PRESETS.map((btn) => (
                    <button
                      key={`repost-${btn.label}`}
                      type="button"
                      onClick={() => {
                        const curr = parseMetricInput(repostsInput, Math.max(0, liveTarget.repostsCount || 0)).numeric;
                        setRepostsInput(String(curr + btn.val));
                      }}
                      className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-emerald-300 text-[11px] font-mono border border-neutral-700 cursor-pointer"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Shares */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-sky-400 flex items-center space-x-1.5">
                    <Send size={13} />
                    <span>শেয়ার (Shares)</span>
                  </label>
                  <span className="text-[10px] text-neutral-400 tabular-nums">
                    বর্তমান: {formatPostLikes(liveTarget.sharesCount || 0)}
                  </span>
                </div>
                <input
                  type="text"
                  value={sharesInput}
                  onChange={(e) => setSharesInput(e.target.value)}
                  placeholder="e.g. 1200 বা 5K"
                  className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-sky-500 outline-hidden"
                />
                <div className="flex items-center flex-wrap gap-1.5">
                  {ENGAGEMENT_PRESETS.map((btn) => (
                    <button
                      key={`share-${btn.label}`}
                      type="button"
                      onClick={() => {
                        const curr = parseMetricInput(sharesInput, Math.max(0, liveTarget.sharesCount || 0)).numeric;
                        setSharesInput(String(curr + btn.val));
                      }}
                      className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-sky-300 text-[11px] font-mono border border-neutral-700 cursor-pointer"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Saves */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-400 flex items-center space-x-1.5">
                    <Bookmark size={13} />
                    <span>সেভ (Saves / Bookmarks)</span>
                  </label>
                  <span className="text-[10px] text-neutral-400 tabular-nums">
                    বর্তমান: {formatPostLikes(liveTarget.savesCount || 0)}
                  </span>
                </div>
                <input
                  type="text"
                  value={savesInput}
                  onChange={(e) => setSavesInput(e.target.value)}
                  placeholder="e.g. 800 বা 3K"
                  className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-amber-500 outline-hidden"
                />
                <div className="flex items-center flex-wrap gap-1.5">
                  {ENGAGEMENT_PRESETS.map((btn) => (
                    <button
                      key={`save-${btn.label}`}
                      type="button"
                      onClick={() => {
                        const curr = parseMetricInput(savesInput, Math.max(0, liveTarget.savesCount || 0)).numeric;
                        setSavesInput(String(curr + btn.val));
                      }}
                      className="px-2 py-0.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-[11px] font-mono border border-neutral-700 cursor-pointer"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Views */}
              <div className="p-3 rounded-2xl bg-black/40 border border-neutral-800 space-y-1.5">
                <label className="text-xs font-bold text-neutral-300 flex items-center justify-between">
                  <span className="flex items-center space-x-1.5">
                    <Eye size={13} className="text-neutral-400" />
                    <span>ভিউ সংখ্যা (Views Count)</span>
                  </span>
                  <span className="text-[10px] text-emerald-400 font-semibold">Auto-Synced</span>
                </label>
                <input
                  type="text"
                  value={viewsInput}
                  onChange={(e) => setViewsInput(e.target.value)}
                  placeholder="Auto synced with likes"
                  className="w-full bg-black border border-neutral-700 rounded-xl px-3 py-2 text-white font-mono text-sm focus:border-neutral-400 outline-hidden"
                />
              </div>

              {/* Submit Actions */}
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSaving}
                  className="flex-1 py-2.5 rounded-xl bg-neutral-800 text-neutral-300 text-xs font-bold hover:bg-neutral-700 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-black text-xs font-black shadow-md flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" />
                      <span>আপডেট হচ্ছে...</span>
                    </>
                  ) : (
                    <span>সবগুলো আপডেট করুন</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
