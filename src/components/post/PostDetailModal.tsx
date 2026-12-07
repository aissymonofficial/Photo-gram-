import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { Post } from '../../types';
import { PostCard } from '../feed/PostCard';

interface PostDetailModalProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onOpenOptions: (post: Post) => void;
  onViewProfile: (userId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  isOpen,
  onClose,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onViewProfile,
  onRequireAuth,
}) => {
  if (!isOpen || !post) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-40 bg-white dark:bg-black flex flex-col select-none max-w-[430px] mx-auto overflow-hidden">
        {/* Header */}
        <div className="h-12 px-3 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90"
            >
              <ArrowLeft size={22} />
            </button>
            <h1 className="font-bold text-sm">Post</h1>
          </div>
          <div className="w-8" />
        </div>

        {/* Scrollable Post Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <PostCard
            post={post}
            onOpenComments={onOpenComments}
            onOpenShare={onOpenShare}
            onOpenOptions={onOpenOptions}
            onViewProfile={onViewProfile}
            onRequireAuth={onRequireAuth}
          />
        </div>
      </div>
    </AnimatePresence>
  );
};
