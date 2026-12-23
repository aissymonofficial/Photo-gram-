import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import { Post } from '../../types';
import { PostCard } from '../feed/PostCard';

interface PostDetailModalProps {
  post: Post | null;
  isOpen: boolean;
  isOverlayPaused?: boolean;
  onClose: () => void;
  onOpenComments: (post: Post) => void;
  onOpenShare: (post: Post) => void;
  onOpenOptions: (post: Post) => void;
  onOpenBoost?: (post: Post) => void;
  boostStartingPrice?: number | null;
  boostCurrency?: 'BDT' | 'USD';
  hasActiveBoost?: boolean;
  onViewProfile: (userId: string) => void;
  onTagClick?: (tag: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  isOpen,
  isOverlayPaused = false,
  onClose,
  onOpenComments,
  onOpenShare,
  onOpenOptions,
  onOpenBoost,
  boostStartingPrice,
  boostCurrency,
  hasActiveBoost,
  onViewProfile,
  onTagClick,
  onRequireAuth,
}) => {
  if (!isOpen || !post) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center md:p-4 select-none">
        <div className="w-full h-[100dvh] md:h-[90dvh] md:max-w-[560px] md:rounded-3xl md:border md:border-neutral-200 dark:md:border-neutral-800 bg-white dark:bg-black flex flex-col overflow-hidden shadow-2xl">
          {/* Header */}
          <div className="h-12 px-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
            <div className="flex items-center space-x-2">
              <button
                onClick={onClose}
                className="p-1 rounded-full text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90"
              >
                <ArrowLeft size={22} />
              </button>
              <h1 className="font-bold text-sm text-neutral-950 dark:text-white">Post</h1>
            </div>
            <div className="w-8" />
          </div>

          {/* Scrollable Post Content */}
          <div className="flex-1 overflow-y-auto no-scrollbar">
            <PostCard
              post={post}
              forceActive={true}
              externalPaused={isOverlayPaused}
              onOpenComments={onOpenComments}
              onOpenShare={onOpenShare}
              onOpenOptions={onOpenOptions}
              onOpenBoost={onOpenBoost}
              boostStartingPrice={boostStartingPrice}
              boostCurrency={boostCurrency}
              hasActiveBoost={hasActiveBoost}
              onViewProfile={onViewProfile}
              onTagClick={(tag) => {
                onClose();
                onTagClick?.(tag);
              }}
              onRequireAuth={onRequireAuth}
            />
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
