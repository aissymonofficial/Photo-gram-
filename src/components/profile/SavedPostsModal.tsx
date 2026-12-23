import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, Bookmark, Eye, Play } from 'lucide-react';
import { Post } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, documentId, onSnapshot } from 'firebase/firestore';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import { formatPostLikes, getLogicalPostViews } from '../../utils/metricUtils';
import { useBackHandler } from '../../utils/backStack';

interface SavedPostsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPost: (post: Post) => void;
}

export const SavedPostsModal: React.FC<SavedPostsModalProps> = ({
  isOpen,
  onClose,
  onOpenPost,
}) => {
  const { savedPostIds } = useAuth();
  const [savedPosts, setSavedPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useBackHandler(isOpen, onClose);

  // Real-time chunked listeners so edits, deletions, likes, and views update live while open
  useEffect(() => {
    if (!isOpen) return;
    const ids: string[] = Array.from(
      new Set<string>((savedPostIds || []).filter((id): id is string => typeof id === 'string' && Boolean(id)))
    );
    if (ids.length === 0) {
      setSavedPosts([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 10) {
      chunks.push(ids.slice(i, i + 10));
    }

    const chunkResults = new Map<number, Post[]>();
    const orderIndex = new Map(ids.map((id, idx) => [id, idx]));

    const rebuild = () => {
      const merged: Post[] = [];
      chunkResults.forEach((arr) => merged.push(...arr));
      merged.sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
      setSavedPosts(merged);
      setIsLoading(false);
    };

    const unsubs = chunks.map((chunk, chunkIdx) =>
      onSnapshot(
        query(collection(db, 'posts'), where(documentId(), 'in', chunk)),
        (snap) => {
          const list: Post[] = [];
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            if (d?.isArchived) return;
            list.push({
              ...d,
              id: docSnap.id,
              likesCount: Math.max(0, Number(d.likesCount) || 0),
              commentsCount: Math.max(0, Number(d.commentsCount) || 0),
              viewsCount: Math.max(0, Number(d.viewsCount) || 0),
              createdAt: parseFirestoreDate(d.createdAt),
            } as Post);
          });
          chunkResults.set(chunkIdx, list);
          rebuild();
        },
        (err) => {
          console.warn('SavedPostsModal live sync note:', err);
          setIsLoading(false);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isOpen, savedPostIds]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Full-Screen Top Header */}
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={21} />
          </button>
          <Bookmark size={18} className="text-neutral-950 dark:text-white" />
          <span className="font-bold text-sm tracking-tight">Saved Posts &amp; Collections</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Only you can see what you&apos;ve saved. When you save a photo or reel, it appears here.
            </p>

            {/* Grid of Saved Posts */}
            {isLoading && savedPosts.length === 0 ? (
              <div className="text-center py-12 text-xs text-neutral-400">Loading...</div>
            ) : savedPosts.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5 pt-2">
                {savedPosts.map((post) => {
                  const isVid = Boolean(
                    post.isReel ||
                      post.mediaType === 'video' ||
                      post.videoUrl ||
                      post.mediaItems?.some((m) => m.type === 'video')
                  );
                  return (
                    <div
                      key={post.id}
                      onClick={() => {
                        onOpenPost(post);
                        onClose();
                      }}
                      className="aspect-square bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden cursor-pointer relative group"
                    >
                      {(post.coverImageUrl || post.imageUrl) ? (
                        <img
                          src={post.coverImageUrl || post.imageUrl}
                          alt={post.caption || 'Saved post'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : post.videoUrl ? (
                        <video
                          src={post.videoUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                      )}
                      {isVid && (
                        <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                          <Play size={11} className="fill-white ml-0.5" />
                        </div>
                      )}
                      <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                        <Eye size={10} />
                        <span>{formatPostLikes(getLogicalPostViews(post))}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-400 space-y-2">
                <div className="w-12 h-12 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center">
                  <Bookmark size={20} className="text-neutral-400" />
                </div>
                <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                  No saved posts yet
                </span>
                <span className="text-[11px] text-neutral-400 max-w-xs">
                  Save photos and videos that you want to see again.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
