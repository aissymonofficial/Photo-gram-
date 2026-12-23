import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Send,
  Check,
  X,
  Link2,
  PlusCircle,
  Loader2,
  Share2,
  MessageCircle,
  MessageSquare,
  Repeat2,
  Bookmark,
  Download,
  Flag,
  EyeOff,
  Sparkles,
  MoreHorizontal,
} from 'lucide-react';
import { Post, Story } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, setDoc, updateDoc, increment, serverTimestamp } from 'firebase/firestore';
import {
  addPostToStory,
  getRepostedPostIds,
  hidePostFromFeed,
  toggleRepostPost,
} from '../../utils/reelActions';
import { downloadPostMedia, resolveDownloadableMedia } from '../../utils/mediaDownload';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { useBackHandler } from '../../utils/backStack';

interface ShareModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToStory?: (story: Story) => void;
  onOpenMoreOptions?: (post: Post) => void;
  onReport?: (post: Post) => void;
  onRemix?: (post: Post) => void;
  onHidePost?: (postId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  post,
  isOpen,
  onClose,
  onAddToStory,
  onOpenMoreOptions,
  onReport,
  onRemix,
  onHidePost,
  onRequireAuth,
}) => {
  const { currentUser, allAccounts, followingIds, savedPostIds, toggleSavePost } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [sentUids, setSentUids] = useState<string[]>([]);
  const [noteText, setNoteText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [addingStory, setAddingStory] = useState(false);
  const [storyAdded, setStoryAdded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isReposted, setIsReposted] = useState<boolean>(() =>
    post ? getRepostedPostIds(currentUser?.uid).has(post.id) : false
  );

  useBackHandler(isOpen, onClose);

  useEffect(() => {
    setSearch('');
    setSelectedUids([]);
    setSentUids([]);
    setNoteText('');
    setIsSending(false);
    setStoryAdded(false);
    setAddingStory(false);
    setIsDownloading(false);
    setDownloaded(false);
    setActionError(null);
    setCopied(false);
    setIsReposted(post ? getRepostedPostIds(currentUser?.uid).has(post.id) : false);
  }, [post?.id, isOpen, currentUser?.uid]);

  useEffect(() => {
    if (!post?.id) return;
    const sync = () => setIsReposted(getRepostedPostIds(currentUser?.uid).has(post.id));
    window.addEventListener('sc_repost_sync', sync);
    return () => window.removeEventListener('sc_repost_sync', sync);
  }, [currentUser?.uid, post?.id]);

  const users = useMemo(() => {
    const q = search.trim().toLowerCase();
    const followingSet = new Set(followingIds || []);
    return allAccounts
      .filter((u) => {
        if (u.uid === currentUser?.uid) return false;
        if (!q) return true;
        return (
          (u.username || '').toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aFol = followingSet.has(a.uid) ? 1 : 0;
        const bFol = followingSet.has(b.uid) ? 1 : 0;
        return bFol - aFol;
      });
  }, [allAccounts, currentUser?.uid, followingIds, search]);

  if (!isOpen || !post) return null;

  const isOwnPost = Boolean(currentUser?.uid && post.authorId === currentUser.uid);
  const isSaved = savedPostIds.includes(post.id);
  const canDownload = Boolean(resolveDownloadableMedia(post));
  const isVideoOrReel = Boolean(post.isReel || post.mediaType === 'video' || post.videoUrl);
  const shareUrl =
    post.coverImageUrl ||
    post.imageUrl ||
    post.videoUrl ||
    (typeof window !== 'undefined' ? window.location.href : '');
  const shareLabel = post.isReel ? 'Reel' : post.videoUrl ? 'video' : 'photo';

  const toggleSelectRecipient = (uid: string) => {
    if (!currentUser?.uid) {
      onRequireAuth?.('পোস্ট শেয়ার করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (sentUids.includes(uid) || isSending) return;
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSendSelected = async () => {
    if (!currentUser?.uid) {
      onRequireAuth?.('পোস্ট শেয়ার করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (!post?.id || selectedUids.length === 0 || isSending) return;

    setIsSending(true);
    setActionError(null);
    const targets = [...selectedUids];
    const customNote = noteText.trim();

    try {
      const previewImg = post.coverImageUrl || post.imageUrl || '';
      const previewVideo = !previewImg && post.videoUrl ? post.videoUrl : '';
      const resolvedMsgType = previewImg ? 'image' : previewVideo ? 'video' : 'text';

      await Promise.all(
        targets.map(async (uid) => {
          const convKey = [currentUser.uid, uid].sort().join('_');
          const convRef = doc(db, 'conversations', convKey);
          await setDoc(
            convRef,
            {
              id: convKey,
              participants: [currentUser.uid, uid],
              lastMessage: customNote || `Shared a ${shareLabel} by @${post.authorUsername}`,
              lastMessageSenderId: currentUser.uid,
              lastMessageAt: serverTimestamp(),
              unreadBy: [uid],
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );

          const msgId = `msg_share_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          const msgRef = doc(db, 'conversations', convKey, 'messages', msgId);
          const sharedLine = `Shared ${shareLabel} by @${post.authorUsername}${post.caption ? `: ${post.caption}` : ''}`;
          await setDoc(msgRef, {
            id: msgId,
            conversationId: convKey,
            senderId: currentUser.uid,
            senderUsername: currentUser.username,
            postId: post.id,
            text: customNote ? `${customNote}\n\n${sharedLine}` : sharedLine,
            ...(previewImg ? { imageUrl: previewImg } : {}),
            ...(previewVideo ? { videoUrl: previewVideo } : {}),
            messageType: resolvedMsgType,
            createdAt: serverTimestamp(),
          });
        })
      );

      await updateDoc(doc(db, 'posts', post.id), {
        sharesCount: increment(targets.length),
      }).catch(() => {});

      setSentUids((prev) => Array.from(new Set([...prev, ...targets])));
      setSelectedUids([]);
      setNoteText('');
    } catch (e: any) {
      console.warn('Share message note:', e);
      setActionError(e?.message || 'মেসেজ পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsSending(false);
    }
  };

  const handleAddPostToStory = async () => {
    if (!currentUser) {
      onRequireAuth?.('স্টোরিতে শেয়ার করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (post.allowStorySharing === false) {
      setActionError('ক্রিয়েটর এই পোস্ট স্টোরিতে শেয়ার করা বন্ধ রেখেছেন।');
      return;
    }
    if (addingStory || storyAdded) return;
    setAddingStory(true);
    setActionError(null);
    try {
      await addPostToStory(post, currentUser, onAddToStory);
      setStoryAdded(true);
      updateDoc(doc(db, 'posts', post.id), { sharesCount: increment(1) }).catch(() => {});
    } catch (err: any) {
      console.warn('Add to story failed:', err);
      setActionError(err?.message || 'স্টোরিতে শেয়ার করা যায়নি।');
    } finally {
      setAddingStory(false);
    }
  };

  const handleCopy = async () => {
    await copyToClipboardSafe(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    const result = await downloadPostMedia(post);
    setIsDownloading(false);
    if (result.ok) {
      setDownloaded(true);
      setTimeout(() => setDownloaded(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Post by @${post.authorUsername}`,
          text: post.caption || `Shared from Social City`,
          url: window.location.href,
        });
        updateDoc(doc(db, 'posts', post.id), { sharesCount: increment(1) }).catch(() => {});
      } catch {
        // User cancelled
      }
    } else {
      await handleCopy();
    }
  };

  const handleRepostToggle = () => {
    if (!currentUser) {
      onRequireAuth?.('রিপোস্ট করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (isOwnPost) return;
    void toggleRepostPost(post.id, currentUser.uid, post.authorId);
  };

  const handleSaveToggle = () => {
    if (!currentUser) {
      onRequireAuth?.('পোস্ট সেভ করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    toggleSavePost(post.id);
  };

  const shareTextEncoded = encodeURIComponent(
    `${post.caption ? `${post.caption} — ` : ''}@${post.authorUsername}: ${shareUrl}`
  );
  const whatsappHref = `https://wa.me/?text=${shareTextEncoded}`;
  const smsHref = `sms:?body=${shareTextEncoded}`;

  const renderFriendItem = (user: (typeof users)[number], gridMode = false) => {
    const isSelected = selectedUids.includes(user.uid);
    const isSent = sentUids.includes(user.uid);
    return (
      <button
        key={user.uid}
        type="button"
        onClick={() => toggleSelectRecipient(user.uid)}
        className={`flex flex-col items-center text-center group cursor-pointer active:scale-95 transition-transform ${
          gridMode ? 'w-full' : 'w-[68px] shrink-0'
        }`}
      >
        <div
          className={`relative rounded-full p-[2px] transition-all ${
            isSelected
              ? 'ring-2 ring-neutral-950 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-[#121212]'
              : ''
          }`}
        >
          <Avatar
            src={user.photoURL}
            size="lg"
            alt={user.username}
            hasGoldCrown={user.hasGoldCrown}
            hologramRingStyle={user.hologramRingStyle}
          />
          {(isSelected || isSent) && (
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2 border-white dark:border-[#121212] ${
                isSent
                  ? 'bg-emerald-500 text-white'
                  : 'bg-neutral-950 dark:bg-white text-white dark:text-black'
              }`}
            >
              <Check size={11} className="stroke-[3]" />
            </span>
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-center gap-0.5 max-w-full px-0.5">
          <span className="text-[11px] font-medium text-neutral-900 dark:text-neutral-100 truncate">
            {isSent ? 'Sent' : user.displayName || user.username}
          </span>
          {!isSent && user.isVerified && <VerifiedBadge size={11} />}
          {!isSent && user.hasGoldCrown && <GoldCrownBadge size={11} />}
        </div>
        <span className="text-[10px] text-neutral-400 truncate max-w-full">
          @{user.username}
        </span>
      </button>
    );
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] select-none">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="w-full md:max-w-md bg-white dark:bg-[#121212] text-neutral-900 dark:text-neutral-100 rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-200 dark:border-neutral-800 pt-2.5 pb-5 z-10 flex flex-col max-h-[85vh] shadow-2xl overflow-hidden"
        >
          {/* Drag Handle + TikTok/Instagram Share Title */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-2 shrink-0" />
          <div className="px-4 pb-2 flex items-center justify-between shrink-0">
            <div className="w-10" />
            <h3 className="text-sm font-extrabold tracking-tight text-neutral-950 dark:text-white">
              Send to
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] -mr-2 rounded-full flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 active:scale-90 transition-all cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={19} />
            </button>
          </div>

          {/* Compact Search Bar */}
          <div className="px-4 pb-3 shrink-0">
            <div className="w-full px-3 py-2 bg-neutral-100 dark:bg-[#262626] rounded-xl flex items-center space-x-2">
              <Search size={15} className="text-neutral-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friends..."
                className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white text-xs px-1 cursor-pointer"
                  aria-label="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {actionError && (
            <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-[11px] font-semibold">
              {actionError}
            </div>
          )}

          {/* Layer 1: Send to Friends (Horizontal carousel by default like TikTok, grid when searching) */}
          <div className="overflow-y-auto no-scrollbar shrink-0 max-h-[220px]">
            {users.length > 0 ? (
              search.trim() ? (
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5 px-4 pb-3">
                  {users.map((user) => renderFriendItem(user, true))}
                </div>
              ) : (
                <div className="flex items-start gap-3 overflow-x-auto no-scrollbar px-4 pb-3">
                  {users.map((user) => renderFriendItem(user, false))}
                </div>
              )
            ) : (
              <div className="text-center py-6 text-neutral-400 text-xs">
                No matching accounts found
              </div>
            )}
          </div>

          {/* Selected Friends Quick Send Composer OR TikTok Dual-Layer Share Actions */}
          {selectedUids.length > 0 ? (
            <div className="px-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5 shrink-0 bg-white dark:bg-[#121212]">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendSelected();
                }}
                placeholder="Write a message..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-[#262626] text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={() => void handleSendSelected()}
                disabled={isSending}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-98 transition-all disabled:opacity-60 cursor-pointer"
              >
                {isSending ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Send size={14} className="-rotate-12" />
                )}
                <span>
                  {isSending
                    ? 'Sending...'
                    : selectedUids.length === 1
                    ? 'Send'
                    : `Send to ${selectedUids.length} people`}
                </span>
              </button>
            </div>
          ) : (
            <div className="border-t border-neutral-100 dark:border-neutral-800/90 shrink-0 bg-white dark:bg-[#121212] divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {/* Layer 2: Primary Share Destinations (Repost, Add to Story, WhatsApp, Copy Link, Messages, Share) */}
              <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar px-4 py-3">
                {/* Repost (hidden on own post/reel) */}
                {!isOwnPost && (
                  <button
                    type="button"
                    onClick={handleRepostToggle}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                        isReposted
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-500/15 text-amber-500 border border-amber-500/25'
                      }`}
                    >
                      <Repeat2 size={21} />
                    </div>
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                      {isReposted ? 'Reposted' : 'Repost'}
                    </span>
                  </button>
                )}

                {/* Add to story */}
                <button
                  type="button"
                  onClick={handleAddPostToStory}
                  disabled={addingStory || storyAdded}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-80"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                    {addingStory ? (
                      <Loader2 size={20} className="animate-spin" />
                    ) : storyAdded ? (
                      <Check size={20} className="text-emerald-500 stroke-[2.5]" />
                    ) : (
                      <PlusCircle size={20} />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    {storyAdded ? 'Added' : 'Add to story'}
                  </span>
                </button>

                {/* Copy link */}
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <div className="w-12 h-12 rounded-full bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-600 dark:text-sky-400">
                    {copied ? (
                      <Check size={20} className="text-emerald-500 stroke-[2.5]" />
                    ) : (
                      <Link2 size={20} />
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    {copied ? 'Copied' : 'Copy link'}
                  </span>
                </button>

                {/* WhatsApp */}
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    updateDoc(doc(db, 'posts', post.id), {
                      sharesCount: increment(1),
                    }).catch(() => {});
                  }}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <MessageCircle size={20} />
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    WhatsApp
                  </span>
                </a>

                {/* Messages / SMS */}
                <a
                  href={smsHref}
                  onClick={() => {
                    updateDoc(doc(db, 'posts', post.id), {
                      sharesCount: increment(1),
                    }).catch(() => {});
                  }}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                    <MessageSquare size={19} />
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    Messages
                  </span>
                </a>

                {/* Native Share */}
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                    <Share2 size={19} />
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    Share
                  </span>
                </button>
              </div>

              {/* Layer 3: Lower Utility Actions (Download, Save, Remix, Not interested, Report, More/3-dots) */}
              <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar px-4 py-3">
                {/* Download / Save video */}
                {canDownload && (
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={isDownloading}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform disabled:opacity-80"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                      {isDownloading ? (
                        <Loader2 size={19} className="animate-spin" />
                      ) : downloaded ? (
                        <Check size={20} className="text-emerald-500 stroke-[2.5]" />
                      ) : (
                        <Download size={19} />
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                      {downloaded ? 'Saved file' : 'Save video'}
                    </span>
                  </button>
                )}

                {/* Bookmark / Favorites */}
                <button
                  type="button"
                  onClick={handleSaveToggle}
                  className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                    <Bookmark
                      size={19}
                      className={isSaved ? 'fill-neutral-900 dark:fill-white' : ''}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                    {isSaved ? 'Saved' : 'Save'}
                  </span>
                </button>

                {/* Remix (Videos / Reels) */}
                {isVideoOrReel && onRemix && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = post;
                      onClose();
                      onRemix(target);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                      <Sparkles size={19} />
                    </div>
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                      Remix
                    </span>
                  </button>
                )}

                {/* Not interested (non-own content) */}
                {!isOwnPost && (
                  <button
                    type="button"
                    onClick={() => {
                      hidePostFromFeed(post.id);
                      onHidePost?.(post.id);
                      onClose();
                    }}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                      <EyeOff size={19} />
                    </div>
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                      Not interested
                    </span>
                  </button>
                )}

                {/* Report (non-own content) */}
                {!isOwnPost && onReport && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = post;
                      onClose();
                      if (!currentUser) {
                        onRequireAuth?.('রিপোর্ট করতে অনুগ্রহ করে লগইন করুন।');
                        return;
                      }
                      onReport(target);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-12 h-12 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-500">
                      <Flag size={18} />
                    </div>
                    <span className="text-[11px] font-medium text-rose-500 text-center leading-tight">
                      Report
                    </span>
                  </button>
                )}

                {/* More / Three Dots (opens full PostOptionsMenu) */}
                {onOpenMoreOptions && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = post;
                      onClose();
                      onOpenMoreOptions(target);
                    }}
                    className="flex flex-col items-center gap-1.5 w-[58px] shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-[#262626] flex items-center justify-center text-neutral-900 dark:text-white">
                      <MoreHorizontal size={20} />
                    </div>
                    <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 text-center leading-tight">
                      More
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
