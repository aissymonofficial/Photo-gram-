import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, MapPin, Check, Loader2, Globe, Users, Star, Lock } from 'lucide-react';
import { Post } from '../../types';
import { db } from '../../firebase/config';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { MentionAutocompleteInput } from '../common/MentionAutocompleteInput';
import { useBackHandler } from '../../utils/backStack';
import { changeVideoPrivacy, isVideoPost, isPostPrivate } from '../../utils/videoPrivacy';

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

  useBackHandler(isOpen, () => {
    if (!isSaving) onClose();
  });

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
    if (isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const hashtags = extractHashtags(`${title} ${caption}`);
      const cleanTitle = title.trim();
      const cleanCaption = caption.trim();
      const cleanLocation = location.trim();
      const isVideo = isVideoPost(post);
      const wasPrivate = isPostPrivate(post);
      const wantsPrivate = audience === 'private';

      let targetCollection: 'posts' | 'privateVideos' = wasPrivate && isVideo ? 'privateVideos' : 'posts';
      let privacyChangedPost: Post | null = null;

      // Sync public <-> private video collection moves via the authoritative backend endpoint
      if (isVideo && wasPrivate !== wantsPrivate) {
        const moveRes = await changeVideoPrivacy(post.id, wantsPrivate ? 'private' : 'public');
        targetCollection = wantsPrivate ? 'privateVideos' : 'posts';
        privacyChangedPost = moveRes.post;
      }

      const patch = {
        title: cleanTitle || null,
        caption: cleanCaption,
        location: cleanLocation || null,
        audience,
        ...(isVideo ? { privacyStatus: wantsPrivate ? 'private' : 'public' } : {}),
        hideComments,
        hideLikesCount,
        allowSharing,
        hashtags: hashtags.length > 0 ? hashtags : post.hashtags || ['SocialCity'],
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, targetCollection, post.id), patch);

      const updatedLocal: Post = {
        ...(privacyChangedPost || post),
        title: cleanTitle || undefined,
        caption: cleanCaption,
        location: cleanLocation || undefined,
        audience,
        ...(isVideo ? { privacyStatus: wantsPrivate ? 'private' : 'public' } : {}),
        hideComments,
        hideLikesCount,
        allowSharing,
        hashtags: hashtags.length > 0 ? hashtags : post.hashtags,
      };
      if (isVideo && wantsPrivate) {
        window.dispatchEvent(
          new CustomEvent('sc_video_privacy_changed', {
            detail: { postId: post.id, privacyStatus: 'private', post: updatedLocal },
          })
        );
      }
      onPostUpdated?.(updatedLocal);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'পোস্ট আপডেট করা যায়নি।');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 24 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="fixed inset-0 z-[120] w-screen h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none"
      >
        {/* Full-Width TikTok-Style Top Bar */}
        <header className="w-full h-14 px-4 md:px-6 border-b border-neutral-200/80 dark:border-neutral-800/80 flex items-center justify-between shrink-0 bg-white dark:bg-black pt-safe">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="p-2 -ml-2 rounded-full text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 disabled:opacity-40 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft size={22} strokeWidth={2.2} />
            </button>
            <h1 className="font-extrabold text-base tracking-tight truncate">
              {post.isReel || post.mediaType === 'video' ? 'ভিডিও এডিট করুন' : 'পোস্ট এডিট করুন'}
            </h1>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-1.5 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black font-bold text-xs hover:opacity-85 disabled:opacity-40 active:scale-95 flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            <span>{isSaving ? 'সেভ হচ্ছে...' : 'সেভ'}</span>
          </button>
        </header>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 w-full overflow-y-auto no-scrollbar pb-24">
          <div className="w-full max-w-2xl mx-auto px-4 md:px-6 py-4 space-y-5">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {/* TikTok-Style Media Preview + Caption Row */}
            <div className="flex items-start gap-3 pb-4 border-b border-neutral-200/70 dark:border-neutral-800/70">
              <div className="w-24 h-32 rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-900 shrink-0 border border-neutral-200/60 dark:border-neutral-800">
                {post.coverImageUrl || post.imageUrl ? (
                  <img
                    src={post.coverImageUrl || post.imageUrl}
                    alt="Post preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : post.videoUrl ? (
                  <video
                    src={post.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover bg-black"
                  />
                ) : (
                  <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold truncate">@{post.authorUsername}</span>
                  <span className="text-[10px] font-semibold text-neutral-500 shrink-0">
                    {post.isReel || post.mediaType === 'video' ? 'Reel / Video' : 'Photo Post'}
                  </span>
                </div>
                <MentionAutocompleteInput
                  multiline
                  rows={5}
                  value={caption}
                  onChange={setCaption}
                  placeholder="ক্যাপশন লিখুন (@username দিয়ে মেনশন ও #hashtag যোগ করুন)..."
                  className="w-full px-3 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-950 dark:text-white focus:outline-hidden focus:border-neutral-900 dark:focus:border-white resize-none"
                />
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 block">
                টাইটেল (Title)
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="একটি সংক্ষিপ্ত টাইটেল লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            {/* Location */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 flex items-center gap-1.5">
                <MapPin size={14} className="text-rose-500" />
                <span>লোকেশন (Location)</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            {/* Audience & Privacy */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 block">
                কে দেখতে পারবে (Audience &amp; Privacy)
              </label>
              <div className="grid grid-cols-2 gap-2">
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
                      className={`py-3 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:border-neutral-400 dark:hover:border-neutral-600'
                      }`}
                    >
                      <Icon size={14} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interaction Settings */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300 block">
                ইন্টারঅ্যাকশন সেটিংস
              </label>
              <div className="rounded-2xl bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200/70 dark:divide-neutral-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setHideComments((v) => !v)}
                  className="w-full px-4 py-3.5 text-xs font-semibold flex items-center justify-between cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/50 transition-colors"
                >
                  <span>কমেন্ট করার অনুমতি</span>
                  <span className={`font-bold ${hideComments ? 'text-rose-500' : 'text-emerald-500'}`}>
                    {hideComments ? 'বন্ধ' : 'চালু'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHideLikesCount((v) => !v)}
                  className="w-full px-4 py-3.5 text-xs font-semibold flex items-center justify-between cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/50 transition-colors"
                >
                  <span>লাইক সংখ্যা দেখানো</span>
                  <span
                    className={`font-bold ${
                      hideLikesCount ? 'text-neutral-500 dark:text-neutral-400' : 'text-emerald-500'
                    }`}
                  >
                    {hideLikesCount ? 'গোপন' : 'দৃশ্যমান'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAllowSharing((v) => !v)}
                  className="w-full px-4 py-3.5 text-xs font-semibold flex items-center justify-between cursor-pointer hover:bg-neutral-100/70 dark:hover:bg-neutral-800/50 transition-colors"
                >
                  <span>শেয়ার করার অনুমতি</span>
                  <span className={`font-bold ${allowSharing ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {allowSharing ? 'চালু' : 'বন্ধ'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="shrink-0 w-full border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black px-4 py-3 pb-safe">
          <div className="w-full max-w-2xl mx-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="flex-1 min-h-[44px] rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="flex-1 min-h-[44px] rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>{isSaving ? 'সেভ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
