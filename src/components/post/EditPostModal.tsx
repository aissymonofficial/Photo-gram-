import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, MapPin, Check, Loader2, Globe, Users, Star, Lock } from 'lucide-react';
import { Post } from '../../types';
import { db } from '../../firebase/config';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { MentionAutocompleteInput } from '../common/MentionAutocompleteInput';

interface EditPostModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onPostUpdated?: (updated: Post) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  post,
  isOpen,
  onClose,
  onPostUpdated,
}) => {
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [audience, setAudience] = useState<'public' | 'followers' | 'close_friends' | 'private'>('public');
  const [hideComments, setHideComments] = useState(false);
  const [hideLikesCount, setHideLikesCount] = useState(false);
  const [allowSharing, setAllowSharing] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (post && isOpen) {
      setTitle(post.title || '');
      setCaption(post.caption || '');
      setLocation(post.location || '');
      setAudience(post.audience || 'public');
      setHideComments(Boolean(post.hideComments));
      setHideLikesCount(Boolean(post.hideLikesCount));
      setAllowSharing(post.allowSharing !== false);
      setErrorMsg(null);
    }
  }, [post, isOpen]);

  if (!isOpen || !post) return null;

  const extractHashtags = (text: string) => {
    const matches = text.match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g);
    return matches ? matches.map((m) => m.slice(1)) : [];
  };

  const handleSave = async () => {
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const hashtags = extractHashtags(`${title} ${caption}`);
      const cleanTitle = title.trim();
      const patch = {
        title: cleanTitle || null,
        caption: caption.trim(),
        location: location.trim() || null,
        audience,
        hideComments,
        hideLikesCount,
        allowSharing,
        hashtags: hashtags.length > 0 ? hashtags : post.hashtags || ['SocialCity'],
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'posts', post.id), patch);
      onPostUpdated?.({
        ...post,
        title: cleanTitle || undefined,
        caption: caption.trim(),
        location: location.trim() || undefined,
        audience,
        hideComments,
        hideLikesCount,
        allowSharing,
        hashtags: hashtags.length > 0 ? hashtags : post.hashtags,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'পোস্ট আপডেট করা যায়নি।');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="w-full max-w-md bg-white dark:bg-black rounded-3xl p-4 border border-neutral-200 dark:border-neutral-800 shadow-2xl space-y-3 text-neutral-950 dark:text-white max-h-[90vh] overflow-y-auto no-scrollbar"
        >
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
            <h2 className="text-sm font-extrabold">পোস্ট এডিট করুন</h2>
            <button onClick={onClose} className="p-1 text-neutral-400 hover:text-neutral-600">
              <X size={18} />
            </button>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center space-x-3 p-2 rounded-xl bg-neutral-50 dark:bg-neutral-800/60">
            {(post.coverImageUrl || post.imageUrl) ? (
              <img
                src={post.coverImageUrl || post.imageUrl}
                alt="Post thumb"
                className="w-12 h-12 rounded-lg object-cover shrink-0"
              />
            ) : post.videoUrl ? (
              <video
                src={post.videoUrl}
                muted
                playsInline
                preload="metadata"
                className="w-12 h-12 rounded-lg object-cover shrink-0 bg-black"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-neutral-200 dark:bg-neutral-800 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">@{post.authorUsername}</p>
              <p className="text-[10px] text-neutral-400">
                {post.isReel || post.mediaType === 'video' ? 'Reel / Video' : 'Photo Post'}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-500">টাইটেল (Title)</label>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="টাইটেল..."
              className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold focus:outline-hidden"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-500">ক্যাপশন, হ্যাশট্যাগ ও মেনশন</label>
            <MentionAutocompleteInput
              multiline
              rows={3}
              value={caption}
              onChange={setCaption}
              placeholder="ক্যাপশন লিখুন (@username দিয়ে মেনশন করুন)..."
              className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-950 dark:text-white focus:outline-hidden resize-none"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-500">অডিয়েন্স ও প্রাইভেসি</label>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'public', label: 'Public', icon: Globe },
                { id: 'followers', label: 'Followers', icon: Users },
                { id: 'close_friends', label: 'Close Friends', icon: Star },
                { id: 'private', label: 'Only Me', icon: Lock },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = audience === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAudience(opt.id as any)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold flex items-center space-x-1.5 ${
                      active
                        ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800'
                    }`}
                  >
                    <Icon size={12} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-500 flex items-center space-x-1">
              <MapPin size={12} className="text-rose-500" />
              <span>লোকেশন</span>
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location..."
              className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-hidden"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setHideComments((v) => !v)}
              className="py-2 px-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 font-semibold text-[11px] flex items-center justify-between"
            >
              <span>কমেন্ট</span>
              <span className={hideComments ? 'text-rose-500' : 'text-emerald-500'}>
                {hideComments ? 'বন্ধ' : 'চালু'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setHideLikesCount((v) => !v)}
              className="py-2 px-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 font-semibold text-[11px] flex items-center justify-between"
            >
              <span>লাইক কাউন্ট</span>
              <span className={hideLikesCount ? 'text-amber-500' : 'text-emerald-500'}>
                {hideLikesCount ? 'গোপন' : 'দৃশ্যমান'}
              </span>
            </button>
          </div>

          <div className="flex items-center space-x-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex-1 py-2.5 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-bold flex items-center justify-center space-x-1.5"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>সেভ করুন</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
