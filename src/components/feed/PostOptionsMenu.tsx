import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Flag, Bookmark, Link2, UserX, EyeOff, Eye, Trash2, 
  Archive, MessageSquareOff, MessageSquare, Check, X 
} from 'lucide-react';
import { Post } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { doc, deleteDoc, updateDoc, increment } from 'firebase/firestore';

interface PostOptionsMenuProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onReport: (post: Post) => void;
  onViewProfile: (userId: string) => void;
}

export const PostOptionsMenu: React.FC<PostOptionsMenuProps> = ({
  post,
  isOpen,
  onClose,
  onReport,
  onViewProfile,
}) => {
  const { currentUser, toggleSavePost, savedPostIds, toggleFollow, followingIds } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
      try {
        const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        localStorage.setItem('aissymon_custom_posts', JSON.stringify(cached.filter(p => p.id !== post.id)));
        const adminCached: Post[] = JSON.parse(localStorage.getItem('aissymon_admin_posts') || '[]');
        localStorage.setItem('aissymon_admin_posts', JSON.stringify(adminCached.filter(p => p.id !== post.id)));
        window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      } catch {}

      await deleteDoc(doc(db, 'posts', post.id));
      if (currentUser?.uid) {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          postsCount: increment(-1),
        }).catch(() => {});
      }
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
    } catch (e) {
      console.warn('Update comment setting note:', e);
    }
    onClose();
  };

  const handleToggleLikesVisibility = async () => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        hideLikesCount: !post.hideLikesCount,
      });
    } catch (e) {
      console.warn('Update like count visibility note:', e);
    }
    onClose();
  };

  const handleToggleArchive = async () => {
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        isArchived: !post.isArchived,
      });
    } catch (e) {
      console.warn('Toggle archive note:', e);
    }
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
          className="w-full max-w-[430px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 p-4 pb-8 z-10 flex flex-col space-y-2 shadow-2xl"
        >
          {/* Top Grab Bar */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-2" />

          {/* Action List */}
          <div className="bg-neutral-50 dark:bg-neutral-800/80 rounded-2xl overflow-hidden divide-y divide-neutral-200 dark:divide-neutral-700/60 border border-neutral-200 dark:border-neutral-700/50">
            {/* If Own Post: Delete, Archive, Turn Off Comments, Hide Likes */}
            {isOwnPost ? (
              <>
                <button
                  onClick={handleDeletePost}
                  disabled={isDeleting}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-bold text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
                >
                  <span>{isDeleting ? 'Deleting...' : 'Delete Post'}</span>
                  <Trash2 size={17} />
                </button>

                <button
                  onClick={handleToggleArchive}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
                >
                  <span>{post.isArchived ? 'Show on Profile (Unarchive)' : 'Archive Post'}</span>
                  <Archive size={17} />
                </button>

                <button
                  onClick={handleToggleComments}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
                >
                  <span>{post.hideComments ? 'Turn On Commenting' : 'Turn Off Commenting'}</span>
                  {post.hideComments ? <MessageSquare size={17} /> : <MessageSquareOff size={17} />}
                </button>

                <button
                  onClick={handleToggleLikesVisibility}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
                >
                  <span>{post.hideLikesCount ? 'Unhide Like Count' : 'Hide Like Count to Others'}</span>
                  {post.hideLikesCount ? <Eye size={17} /> : <EyeOff size={17} />}
                </button>
              </>
            ) : null}

            {/* Save / Bookmark */}
            <button
              onClick={() => {
                toggleSavePost(post.id);
                onClose();
              }}
              className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
            >
              <span>{isSaved ? 'Remove from Saved' : 'Save Post'}</span>
              <Bookmark size={17} className={isSaved ? 'fill-sky-500 text-sky-500' : ''} />
            </button>

            {/* Copy Link */}
            <button
              onClick={handleCopyLink}
              className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
            >
              <span>{copied ? 'Link Copied!' : 'Copy Link'}</span>
              {copied ? <Check size={17} className="text-emerald-500" /> : <Link2 size={17} />}
            </button>

            {/* Unfollow / Follow if not own */}
            {!isOwnPost && (
              <button
                onClick={() => {
                  toggleFollow(post.authorId).catch(err => console.warn('Toggle follow note:', err));
                  onClose();
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
              >
                <span>{isFollowing ? `Unfollow @${post.authorUsername}` : `Follow @${post.authorUsername}`}</span>
                <UserX size={17} />
              </button>
            )}

            {/* Report */}
            {!isOwnPost && (
              <button
                onClick={() => {
                  onClose();
                  onReport(post);
                }}
                className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-bold text-rose-500 hover:bg-neutral-100 dark:hover:bg-neutral-700/50 active:bg-neutral-200 dark:active:bg-neutral-700 transition-colors"
              >
                <span>Report Content</span>
                <Flag size={17} />
              </button>
            )}
          </div>

          {/* Cancel button */}
          <button
            onClick={onClose}
            className="w-full py-3.5 rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 active:scale-98 transition-all mt-1"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
