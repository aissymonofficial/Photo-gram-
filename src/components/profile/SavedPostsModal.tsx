import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Bookmark, Image as ImageIcon } from 'lucide-react';
import { Post } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, onSnapshot } from 'firebase/firestore';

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
  const [allPosts, setAllPosts] = useState<Post[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const q = query(collection(db, 'posts'));
      const unsub = onSnapshot(q, (snapshot) => {
        const list: Post[] = [];
        snapshot.forEach(docSnap => {
          const d = docSnap.data();
          list.push({
            ...d,
            id: docSnap.id,
            createdAt: d.createdAt?.toDate ? d.createdAt.toDate() : new Date(d.createdAt || Date.now()),
          } as Post);
        });
        setAllPosts(list);
      }, (err) => {
        console.warn('SavedPostsModal onSnapshot note (handled):', err);
      });
      return () => unsub();
    } catch (e) {}
  }, [isOpen]);

  if (!isOpen) return null;

  const savedPosts = allPosts.filter(p => (savedPostIds || []).includes(p.id));

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Bookmark size={20} className="text-neutral-800 dark:text-neutral-200 fill-neutral-800 dark:fill-neutral-200" />
              <h2 className="font-bold text-base">Saved Posts & Collections</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Only you can see what you&apos;ve saved. When you save a photo or reel, it appears here.
          </p>

          {/* Grid of Saved Posts */}
          {savedPosts.length > 0 ? (
            <div className="grid grid-cols-3 gap-1.5 pt-2">
              {savedPosts.map(post => (
                <div
                  key={post.id}
                  onClick={() => {
                    onOpenPost(post);
                    onClose();
                  }}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden cursor-pointer relative group"
                >
                  <img
                    src={post.imageUrl}
                    alt={post.caption || 'Saved post'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <Bookmark size={16} className="fill-white" />
                  </div>
                </div>
              ))}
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
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
