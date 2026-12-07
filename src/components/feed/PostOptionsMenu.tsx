import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Flag,
  Bookmark,
  Link2,
  UserX,
  EyeOff,
  Eye,
  Trash2,
  Archive,
  MessageSquareOff,
  MessageSquare,
  Check,
  Pencil,
} from 'lucide-react';
import { Post } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, deleteDoc, updateDoc, increment } from 'firebase/firestore';
import { deleteTelegramMedia } from '../../utils/telegramMedia';

interface PostOptionsMenuProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onReport: (post: Post) => void;
  onViewProfile: (userId: string) => void;
  onEdit?: (post: Post) => void;
  onDeleted?: (postId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostOptionsMenu: React.FC<PostOptionsMenuProps> = ({
  post,
  isOpen,
  onClose,
  onReport,
  onViewProfile,
  onEdit,
  onDeleted,
  onRequireAuth,
}) => {
  const { currentUser, toggleSavePost, savedPostIds, toggleFollow, followingIds } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!isOpen || !post) return null;

  const isSaved = savedPostIds.includes(post.id);
  const isFollowing = followingIds.includes(post.authorId);
  const isOwnPost = currentUser?.uid === post.authorId;

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      onClose();
    }, 800);
  };

  const handleDeletePost = async () => {
    setIsDeleting(true);
    try {
      // Clean up Telegram channel messages for single or carousel post
      const cleanupTasks: Promise<void>[] = [];
      if (post.telegramMessageId || post.uniqueMediaId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: post.telegramMessageId,
            uniqueMediaId: post.uniqueMediaId,
            telegramChatId: post.telegramChatId,
          })
        );
      }
      if (post.coverTelegramMessageId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: post.coverTelegramMessageId,
            telegramChatId: post.telegramChatId,
          })
        );
      }
      if (post.audioMediaMeta?.telegramMessageId || post.audioMediaMeta?.uniqueMediaId) {
        cleanupTasks.push(
          deleteTelegramMedia({
            telegramMessageId: post.audioMediaMeta.telegramMessageId,
            uniqueMediaId: post.audioMediaMeta.uniqueMediaId,
            telegramChatId: post.audioMediaMeta.telegramChatId,
          })
        );
      }
      if (Array.isArray(post.mediaItems)) {
        for (const item of post.mediaItems) {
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
      await Promise.allSettled(cleanupTasks);

      try {
        const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        localStorage.setItem('aissymon_custom_posts', JSON.stringify(cached.filter((p) => p.id !== post.id)));
        const adminCached: Post[] = JSON.parse(localStorage.getItem('aissymon_admin_posts') || '[]');
        localStorage.setItem('aissymon_admin_posts', JSON.stringify(adminCached.filter((p) => p.id !== post.id)));
        window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      } catch {}

      await deleteDoc(doc(db, 'posts', post.id));
      if (currentUser?.uid) {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          postsCount: increment(-1),
        }).catch(() => {});
      }
      onDeleted?.(post.id);
    } catch (e) {
      console.warn('Delete post note:', e);
    }
    setIsDeleting(false);
    onClose();
  };

  const handleToggleComments = async () => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        hideComments: !post.hideComments,
      });
    } catch {}
    onClose();
  };

  const handleToggleLikesVisibility = async () => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        hideLikesCount: !post.hideLikesCount,
      });
    } catch {}
    onClose();
  };

  const handleToggleArchive = async () => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        isArchived: !post.isArchived,
      });
    } catch {}
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-xs select-none">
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
          className="w-full max-w-[430px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 p-4 pb-7 z-10 flex flex-col space-y-3 shadow-2xl"
        >
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-1 shrink-0" />

          <div className="grid grid-cols-4 gap-2 bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-2xl border border-neutral-200/70 dark:border-neutral-700/60">
            <button
              onClick={() => {
                onClose();
                if (!currentUser) {
                  onRequireAuth?.('পোস্ট সেভ করতে অনুগ্রহ করে লগইন করুন।');
                  return;
                }
                toggleSavePost(post.id);
              }}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-700/70 flex items-center justify-center">
                <Bookmark size={18} className={isSaved ? 'fill-sky-500 text-sky-500' : 'text-neutral-700 dark:text-neutral-200'} />
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-600 dark:text-neutral-300">
                {isSaved ? 'Saved' : 'Save'}
              </span>
            </button>

            <button
              onClick={handleCopyLink}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-700/70 flex items-center justify-center">
                {copied ? <Check size={18} className="text-emerald-500" /> : <Link2 size={18} className="text-neutral-700 dark:text-neutral-200" />}
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-600 dark:text-neutral-300">
                {copied ? 'Copied' : 'Link'}
              </span>
            </button>

            <button
              onClick={() => {
                onClose();
                onViewProfile(post.authorId);
              }}
              className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-700/70 flex items-center justify-center">
                <Eye size={18} className="text-neutral-700 dark:text-neutral-200" />
              </div>
              <span className="text-[10px] font-semibold mt-1 text-neutral-600 dark:text-neutral-300 truncate max-w-[60px]">
                Profile
              </span>
            </button>

            {isOwnPost ? (
              <button
                onClick={handleToggleArchive}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-full bg-neutral-100 dark:bg-neutral-700/70 flex items-center justify-center">
                  <Archive size={18} className="text-neutral-700 dark:text-neutral-200" />
                </div>
                <span className="text-[10px] font-semibold mt-1 text-neutral-600 dark:text-neutral-300">
                  {post.isArchived ? 'Unarchive' : 'Archive'}
                </span>
              </button>
            ) : (
              <button
                onClick={() => {
                  onClose();
                  if (!currentUser) {
                    onRequireAuth?.('রিপোর্ট করতে অনুগ্রহ করে লগইন করুন।');
                    return;
                  }
                  onReport(post);
                }}
                className="flex flex-col items-center justify-center p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-700/50 transition-colors cursor-pointer group text-rose-500"
              >
                <div className="w-9 h-9 rounded-full bg-rose-500/10 flex items-center justify-center">
                  <Flag size={18} className="text-rose-500" />
                </div>
                <span className="text-[10px] font-semibold mt-1 text-rose-500">Report</span>
              </button>
            )}
          </div>

          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl overflow-hidden divide-y divide-neutral-200/70 dark:divide-neutral-700/60 border border-neutral-200/70 dark:border-neutral-700/60">
            {isOwnPost ? (
              <>
                {onEdit && (
                  <button
                    onClick={() => {
                      const target = post;
                      onClose();
                      onEdit(target);
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center space-x-2.5">
                      <Pencil size={16} className="text-sky-500" />
                      <span>Edit post / caption</span>
                    </div>
                  </button>
                )}

                <button
                  onClick={handleToggleComments}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {post.hideComments ? <MessageSquare size={16} className="text-sky-500" /> : <MessageSquareOff size={16} className="text-neutral-400" />}
                    <span>{post.hideComments ? 'Turn on commenting' : 'Turn off commenting'}</span>
                  </div>
                </button>

                <button
                  onClick={handleToggleLikesVisibility}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    {post.hideLikesCount ? <Eye size={16} className="text-sky-500" /> : <EyeOff size={16} className="text-neutral-400" />}
                    <span>{post.hideLikesCount ? 'Unhide like count' : 'Hide like count to others'}</span>
                  </div>
                </button>

                <button
                  onClick={handleDeletePost}
                  disabled={isDeleting}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Trash2 size={16} />
                    <span>{isDeleting ? 'Deleting post & media...' : 'Delete post'}</span>
                  </div>
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    onClose();
                    if (!currentUser) {
                      onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    toggleFollow(post.authorId).catch(() => {});
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <UserX size={16} className="text-neutral-400" />
                    <span>{isFollowing ? `Unfollow @${post.authorUsername}` : `Follow @${post.authorUsername}`}</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    onClose();
                    onViewProfile(post.authorId);
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100/70 dark:hover:bg-neutral-700/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center space-x-2.5">
                    <Eye size={16} className="text-neutral-400" />
                    <span>About @{post.authorUsername}</span>
                  </div>
                </button>
              </>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-98 transition-all cursor-pointer"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
