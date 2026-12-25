import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Flag,
  Bookmark,
  Link2,
  UserX,
  UserPlus,
  EyeOff,
  Eye,
  Trash2,
  Archive,
  MessageSquareOff,
  MessageSquare,
  Check,
  Pencil,
  PlusCircle,
  Download,
  Loader2,
  Sparkles,
  Share2,
  TrendingUp,
  Lock,
  Globe,
  ShieldCheck,
} from 'lucide-react';
import { Post, Story } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, deleteDoc, updateDoc, increment, getDoc } from 'firebase/firestore';
import { deleteTelegramMedia } from '../../utils/telegramMedia';
import { safeLocalStorageSet, compactPostsForCache } from '../../utils/safeStorage';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { addPostToStory, hidePostFromFeed } from '../../utils/reelActions';
import { downloadPostMedia, resolveDownloadableMedia } from '../../utils/mediaDownload';
import { useBackHandler } from '../../utils/backStack';
import {
  changeVideoPrivacy,
  softDeleteVideo,
  isVideoPost,
  isPostPrivate,
} from '../../utils/videoPrivacy';

interface PostOptionsMenuProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onReport: (post: Post) => void;
  onViewProfile: (userId: string) => void;
  onEdit?: (post: Post) => void;
  onRemix?: (post: Post) => void;
  onShare?: (post: Post) => void;
  onDeleted?: (postId: string) => void;
  onAddToStory?: (story: Story) => void;
  onHidePost?: (postId: string) => void;
  onBoost?: (post: Post) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostOptionsMenu: React.FC<PostOptionsMenuProps> = ({
  post,
  isOpen,
  onClose,
  onReport,
  onViewProfile,
  onEdit,
  onRemix,
  onShare,
  onDeleted,
  onAddToStory,
  onHidePost,
  onBoost,
  onRequireAuth,
}) => {
  const { currentUser, isAdmin, toggleSavePost, savedPostIds, toggleFollow, followingIds } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isUpdatingPrivacy, setIsUpdatingPrivacy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setConfirmingDelete(false);
      setActionError(null);
      setActionNotice(null);
      setIsUpdatingPrivacy(false);
      setIsDeleting(false);
    }
  }, [isOpen, post?.id]);

  useBackHandler(isOpen, () => {
    if (confirmingDelete) {
      setConfirmingDelete(false);
      return;
    }
    onClose();
  });

  if (!isOpen || !post) return null;

  const isSaved = savedPostIds.includes(post.id);
  const isFollowing = followingIds.includes(post.authorId);
  const isOwnPost = currentUser?.uid === post.authorId;
  const canManagePrivacyOrDelete = isOwnPost || isAdmin;
  const canDownload = Boolean(resolveDownloadableMedia(post));
  const isVideoOrReel = isVideoPost(post);
  const isPrivate = isPostPrivate(post);

  const handleCopyLink = async () => {
    await copyToClipboardSafe(
      post.coverImageUrl || post.imageUrl || post.videoUrl || window.location.href
    );
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      onClose();
    }, 800);
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    const res = await downloadPostMedia(post);
    setIsDownloading(false);
    if (res.ok) {
      setDownloaded(true);
      setTimeout(() => {
        setDownloaded(false);
        onClose();
      }, 900);
    }
  };

  const handleTogglePrivacy = async () => {
    if (isUpdatingPrivacy || !isVideoOrReel || !canManagePrivacyOrDelete) return;
    setActionError(null);
    setActionNotice(null);
    setIsUpdatingPrivacy(true);
    const nextPrivacy: 'public' | 'private' = isPrivate ? 'public' : 'private';
    try {
      await changeVideoPrivacy(post.id, nextPrivacy);
      setActionNotice(
        nextPrivacy === 'private'
          ? 'ভিডিওটি এখন Private করা হয়েছে। এটি শুধু আপনার Private Videos ট্যাবে দেখা যাবে।'
          : 'ভিডিওটি এখন Public করা হয়েছে। এটি আবার সবার ফিড ও প্রোফাইলে দেখা যাবে।'
      );
      setTimeout(() => {
        onClose();
      }, 650);
    } catch (e: any) {
      setActionError(e?.message || 'ভিডিওর প্রাইভেসি পরিবর্তন করা যায়নি।');
    } finally {
      setIsUpdatingPrivacy(false);
    }
  };

  const handleDeletePost = async () => {
    setActionError(null);
    setActionNotice(null);
    setIsDeleting(true);
    try {
      if (isVideoOrReel) {
        // Soft-delete: removes from app feeds/profile while keeping Telegram video permanently retained
        await softDeleteVideo(post.id, isOwnPost ? 'Deleted by owner' : 'Deleted by admin');
        setConfirmingDelete(false);
        onDeleted?.(post.id);
        setIsDeleting(false);
        onClose();
        return;
      }

      // Delete Firestore document first so we never orphan a post pointing to deleted Telegram media
      await deleteDoc(doc(db, 'posts', post.id));

      const deletedPostSnapshot = post;
      try {
        const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        safeLocalStorageSet(
          'aissymon_custom_posts',
          JSON.stringify(compactPostsForCache(cached.filter((p) => p.id !== deletedPostSnapshot.id), 20))
        );
        const adminCached: Post[] = JSON.parse(localStorage.getItem('aissymon_admin_posts') || '[]');
        safeLocalStorageSet(
          'aissymon_admin_posts',
          JSON.stringify(compactPostsForCache(adminCached.filter((p) => p.id !== deletedPostSnapshot.id), 25))
        );
        window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      } catch {}

      // Close UI immediately once the authoritative Firestore delete finishes
      setConfirmingDelete(false);
      setIsDeleting(false);
      onDeleted?.(deletedPostSnapshot.id);
      onClose();

      // Run Telegram storage cleanup and author counter sync in the background so UI never stays spinning
      const cleanupTasks: Promise<void>[] = [];
      if (deletedPostSnapshot.telegramMessageId || deletedPostSnapshot.uniqueMediaId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: deletedPostSnapshot.telegramMessageId,
            uniqueMediaId: deletedPostSnapshot.uniqueMediaId,
            telegramChatId: deletedPostSnapshot.telegramChatId,
          })
        );
      }
      if (deletedPostSnapshot.coverTelegramMessageId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: deletedPostSnapshot.coverTelegramMessageId,
            telegramChatId: deletedPostSnapshot.telegramChatId,
          })
        );
      }
      if (deletedPostSnapshot.audioMediaMeta?.telegramMessageId || deletedPostSnapshot.audioMediaMeta?.uniqueMediaId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: deletedPostSnapshot.audioMediaMeta.telegramMessageId,
            uniqueMediaId: deletedPostSnapshot.audioMediaMeta.uniqueMediaId,
            telegramChatId: deletedPostSnapshot.audioMediaMeta.telegramChatId,
          })
        );
      }
      if (Array.isArray(deletedPostSnapshot.mediaItems)) {
        for (const item of deletedPostSnapshot.mediaItems) {
          if (item.telegramMessageId || item.uniqueMediaId) {
            cleanupTasks.push(
              deleteTelegramMedia({
                telegramMessageId: item.telegramMessageId,
                uniqueMediaId: item.uniqueMediaId,
                telegramChatId: item.telegramChatId,
              })
            );
          }
          if (item.coverTelegramMessageId) {
            cleanupTasks.push(
              deleteTelegramMedia({
                telegramMessageId: item.coverTelegramMessageId,
                telegramChatId: item.telegramChatId,
              })
            );
          }
        }
      }
      if (cleanupTasks.length > 0) {
        void Promise.allSettled(cleanupTasks);
      }

      if (deletedPostSnapshot.authorId) {
        const authorRef = doc(db, 'users', deletedPostSnapshot.authorId);
        void getDoc(authorRef)
          .then((authorSnap) => {
            const currentAuthorPosts = Number(authorSnap?.exists() ? authorSnap.data()?.postsCount : 0) || 0;
            return updateDoc(authorRef, {
              postsCount: currentAuthorPosts <= 0 ? 0 : increment(-1),
            });
          })
          .catch(() => {});
      }
    } catch (e: any) {
      console.warn('Delete post note:', e);
      setActionError(e?.message || 'পোস্ট ডিলিট করা যায়নি। পুনরায় চেষ্টা করুন।');
      setIsDeleting(false);
    }
  };

  const getTargetPostRef = () =>
    doc(db, isVideoOrReel && isPrivate ? 'privateVideos' : 'posts', post.id);

  const handleToggleComments = async () => {
    setActionError(null);
    try {
      await updateDoc(getTargetPostRef(), {
        hideComments: !post.hideComments,
      });
      if (isVideoOrReel && isPrivate) {
        window.dispatchEvent(
          new CustomEvent('sc_video_privacy_changed', {
            detail: { postId: post.id, privacyStatus: 'private', post: { ...post, hideComments: !post.hideComments } },
          })
        );
      }
      onClose();
    } catch (e: any) {
      setActionError(e?.message || 'কমেন্ট সেটিংস পরিবর্তন করা যায়নি।');
    }
  };

  const handleToggleLikesVisibility = async () => {
    setActionError(null);
    try {
      await updateDoc(getTargetPostRef(), {
        hideLikesCount: !post.hideLikesCount,
      });
      if (isVideoOrReel && isPrivate) {
        window.dispatchEvent(
          new CustomEvent('sc_video_privacy_changed', {
            detail: { postId: post.id, privacyStatus: 'private', post: { ...post, hideLikesCount: !post.hideLikesCount } },
          })
        );
      }
      onClose();
    } catch (e: any) {
      setActionError(e?.message || 'লাইক সেটিংস পরিবর্তন করা যায়নি।');
    }
  };

  const handleToggleArchive = async () => {
    setActionError(null);
    try {
      await updateDoc(getTargetPostRef(), {
        isArchived: !post.isArchived,
      });
      onClose();
    } catch (e: any) {
      setActionError(e?.message || 'আর্কাইভ আপডেট করা যায়নি।');
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[110] flex items-end justify-center bg-black/65 backdrop-blur-xs select-none">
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
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className="w-full md:max-w-lg bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-200 dark:border-neutral-800 p-4 pb-7 z-10 flex flex-col space-y-3 shadow-2xl max-h-[86vh] overflow-y-auto no-scrollbar"
        >
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-1 shrink-0" />

          {actionError && (
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
              {actionError}
            </div>
          )}

          {actionNotice && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              {actionNotice}
            </div>
          )}

          {confirmingDelete ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 p-4 space-y-3">
              <div className="flex items-start space-x-2.5">
                <div className="w-9 h-9 rounded-full bg-rose-500/15 flex items-center justify-center shrink-0 text-rose-600 dark:text-rose-400">
                  {isVideoOrReel ? <ShieldCheck size={18} /> : <Trash2 size={18} />}
                </div>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                    {isVideoOrReel ? 'এই ভিডিওটি ডিলিট করতে চান?' : 'এই পোস্টটি ডিলিট করতে চান?'}
                  </h4>
                  <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {isVideoOrReel
                      ? 'ডিলিট করলে ভিডিওটি আপনার প্রোফাইল, Private Videos, Home Feed, Reels ও Search থেকে সরে যাবে। মূল ভিডিও ফাইলটি নিরাপদভাবে সুরক্ষিত Telegram আর্কাইভ স্টোরেজে সংরক্ষিত থাকবে এবং শুধু অনুমোদিত অ্যাডমিন তা পর্যালোচনা করতে পারবেন।'
                      : 'ডিলিট করলে এই পোস্টটি আপনার প্রোফাইল ও ফিড থেকে স্থায়ীভাবে মুছে যাবে। আপনি কি নিশ্চিতভাবে ডিলিট করতে চান?'}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="flex-1 min-h-[42px] rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer disabled:opacity-60"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  onClick={handleDeletePost}
                  disabled={isDeleting}
                  className="flex-1 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isDeleting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>ডিলিট হচ্ছে...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 size={14} />
                      <span>নিশ্চিত ডিলিট করুন</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <>

          {/* Official Instagram Top Action Grid: Save, Link, Download / Remix, Archive or Report */}
          <div className="grid grid-cols-4 gap-2 bg-neutral-50 dark:bg-neutral-900 p-2.5 rounded-2xl border border-neutral-200/70 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                if (!currentUser) {
                  onRequireAuth?.('পোস্ট সেভ করতে অনুগ্রহ করে লগইন করুন।');
                  return;
                }
                toggleSavePost(post.id);
              }}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                <Bookmark
                  size={18}
                  className={
                    isSaved
                      ? 'fill-neutral-950 text-neutral-950 dark:fill-white dark:text-white'
                      : 'text-neutral-700 dark:text-neutral-200'
                  }
                />
              </div>
              <span className="text-[11px] font-semibold mt-1.5 text-neutral-700 dark:text-neutral-300">
                {isSaved ? 'Saved' : 'Save'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                {copied ? (
                  <Check size={18} className="text-emerald-500" />
                ) : (
                  <Link2 size={18} className="text-neutral-700 dark:text-neutral-200" />
                )}
              </div>
              <span className="text-[11px] font-semibold mt-1.5 text-neutral-700 dark:text-neutral-300">
                {copied ? 'Copied' : 'Link'}
              </span>
            </button>

            {canDownload ? (
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer disabled:opacity-70"
              >
                <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                  {isDownloading ? (
                    <Loader2 size={18} className="animate-spin text-neutral-700 dark:text-neutral-200" />
                  ) : downloaded ? (
                    <Check size={18} className="text-emerald-500" />
                  ) : (
                    <Download size={18} className="text-neutral-700 dark:text-neutral-200" />
                  )}
                </div>
                <span className="text-[11px] font-semibold mt-1.5 text-neutral-700 dark:text-neutral-300">
                  {downloaded ? 'Saved' : 'Download'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewProfile(post.authorId);
                }}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                  <Eye size={18} className="text-neutral-700 dark:text-neutral-200" />
                </div>
                <span className="text-[11px] font-semibold mt-1.5 text-neutral-700 dark:text-neutral-300 truncate max-w-[60px]">
                  Profile
                </span>
              </button>
            )}

            {isOwnPost ? (
              <button
                type="button"
                onClick={handleToggleArchive}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                  <Archive size={18} className="text-neutral-700 dark:text-neutral-200" />
                </div>
                <span className="text-[11px] font-semibold mt-1.5 text-neutral-700 dark:text-neutral-300">
                  {post.isArchived ? 'Unarchive' : 'Archive'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (!currentUser) {
                    onRequireAuth?.('রিপোর্ট করতে অনুগ্রহ করে লগইন করুন।');
                    return;
                  }
                  onReport(post);
                }}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer text-rose-500"
              >
                <div className="w-10 h-10 rounded-full bg-rose-500/10 flex items-center justify-center">
                  <Flag size={18} className="text-rose-500" />
                </div>
                <span className="text-[11px] font-semibold mt-1.5 text-rose-500">Report</span>
              </button>
            )}
          </div>

          <div className="bg-neutral-50 dark:bg-neutral-900 rounded-2xl overflow-hidden divide-y divide-neutral-200/70 dark:divide-neutral-800 border border-neutral-200/70 dark:border-neutral-800">
            {isVideoOrReel && onRemix && (
              <button
                type="button"
                onClick={() => {
                  const target = post;
                  onClose();
                  if (!currentUser) {
                    onRequireAuth?.('রিমিক্স করতে অনুগ্রহ করে লগইন করুন।');
                    return;
                  }
                  onRemix(target);
                }}
                className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-2.5">
                  <Sparkles size={16} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Remix this {post.isReel ? 'reel' : 'video'}</span>
                </div>
              </button>
            )}

            {onShare && post.allowSharing !== false && (
              <button
                type="button"
                onClick={() => {
                  const target = post;
                  onClose();
                  onShare(target);
                }}
                className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-2.5">
                  <Share2 size={16} className="text-neutral-500 dark:text-neutral-300" />
                  <span>Share via...</span>
                </div>
              </button>
            )}

            {onBoost && (
              <button
                type="button"
                onClick={() => {
                  const target = post;
                  onClose();
                  if (!currentUser) {
                    onRequireAuth?.('পোস্ট Boost করতে অনুগ্রহ করে লগইন করুন।');
                    return;
                  }
                  onBoost(target);
                }}
                className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center space-x-2.5">
                  <TrendingUp size={16} className="text-neutral-700 dark:text-neutral-200" />
                  <span>Boost</span>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                if (!currentUser) {
                  onRequireAuth?.('স্টোরিতে যোগ করতে অনুগ্রহ করে লগইন করুন।');
                  return;
                }
                void addPostToStory(post, currentUser, onAddToStory).catch(() => {});
              }}
              className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center space-x-2.5">
                <PlusCircle size={16} className="text-neutral-500 dark:text-neutral-300" />
                <span>Add to your story</span>
              </div>
            </button>

            {isOwnPost ? (
              <>
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = post;
                      onClose();
                      onEdit(target);
                    }}
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Pencil size={16} className="text-neutral-950 dark:text-white" />
                      <span>Edit post / caption</span>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleComments}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {post.hideComments ? (
                      <MessageSquare size={16} className="text-neutral-950 dark:text-white" />
                    ) : (
                      <MessageSquareOff size={16} className="text-neutral-400" />
                    )}
                    <span>{post.hideComments ? 'Turn on commenting' : 'Turn off commenting'}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleToggleLikesVisibility}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {post.hideLikesCount ? (
                      <Eye size={16} className="text-neutral-950 dark:text-white" />
                    ) : (
                      <EyeOff size={16} className="text-neutral-400" />
                    )}
                    <span>
                      {post.hideLikesCount ? 'Unhide like count' : 'Hide like count to others'}
                    </span>
                  </div>
                </button>

                {isVideoOrReel && (
                  <button
                    type="button"
                    onClick={handleTogglePrivacy}
                    disabled={isUpdatingPrivacy}
                    className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <div className="flex items-center space-x-2.5">
                      {isUpdatingPrivacy ? (
                        <Loader2 size={16} className="animate-spin text-neutral-500" />
                      ) : isPrivate ? (
                        <Globe size={16} className="text-emerald-500" />
                      ) : (
                        <Lock size={16} className="text-amber-500" />
                      )}
                      <span>
                        {isUpdatingPrivacy
                          ? 'Updating privacy...'
                          : isPrivate
                            ? 'Make Public'
                            : 'Make Private'}
                      </span>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(true);
                  }}
                  disabled={isDeleting}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Trash2 size={16} />
                    <span>
                      {isDeleting
                        ? 'Deleting...'
                        : isVideoOrReel
                          ? 'Delete Video'
                          : 'Delete post'}
                    </span>
                  </div>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    if (!currentUser) {
                      onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    toggleFollow(post.authorId).catch(() => {});
                  }}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {isFollowing ? (
                      <UserX size={16} className="text-neutral-400" />
                    ) : (
                      <UserPlus size={16} className="text-neutral-500 dark:text-neutral-300" />
                    )}
                    <span>
                      {isFollowing
                        ? `Unfollow @${post.authorUsername}`
                        : `Follow @${post.authorUsername}`}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewProfile(post.authorId);
                  }}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Eye size={16} className="text-neutral-400" />
                    <span>About @{post.authorUsername}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const targetId = post.id;
                    hidePostFromFeed(targetId);
                    onHidePost?.(targetId);
                    onClose();
                  }}
                  className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-800/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <EyeOff size={16} className="text-neutral-400" />
                    <span>Not interested</span>
                  </div>
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-98 transition-all cursor-pointer"
          >
            Cancel
          </button>
          </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
