import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Archive, Calendar, Eye, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { Post } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPost?: (post: Post) => void;
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({ isOpen, onClose, onOpenPost }) => {
  const { currentUser } = useAuth();
  const [archiveType, setArchiveType] = useState<'stories' | 'posts'>('posts');
  const [archivedPosts, setArchivedPosts] = useState<Post[]>([]);

  // Real-time Firestore sync for current user's archived posts
  useEffect(() => {
    if (!isOpen || !currentUser?.uid) return;
    try {
      const q = query(
        collection(db, 'posts'),
        where('authorId', '==', currentUser.uid),
        where('isArchived', '==', true)
      );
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
        setArchivedPosts(list);
      }, (err) => {
        console.warn('Archived posts sync note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentUser?.uid]);

  if (!isOpen) return null;

  const handleUnarchive = async (post: Post, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        isArchived: false,
      });
    } catch (err) {
      console.warn('Unarchive note:', err);
    }
  };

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
              <Archive size={18} className="text-neutral-700 dark:text-neutral-200" />
              <h2 className="font-bold text-base">Archive</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          {/* Toggle Type */}
          <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
            <button
              onClick={() => setArchiveType('posts')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                archiveType === 'posts'
                  ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Posts Archive ({archivedPosts.length})
            </button>
            <button
              onClick={() => setArchiveType('stories')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${
                archiveType === 'stories'
                  ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Stories Archive
            </button>
          </div>

          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Only you can see the items in your archive. Posts can be restored to your profile anytime.
          </p>

          {archiveType === 'posts' && archivedPosts.length > 0 ? (
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {archivedPosts.map(post => (
                <div
                  key={post.id}
                  onClick={() => {
                    if (onOpenPost) {
                      onOpenPost(post);
                      onClose();
                    }
                  }}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden cursor-pointer relative group"
                >
                  <img
                    src={post.imageUrl}
                    alt={post.caption || 'Archived post'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-1 space-y-1">
                    <button
                      onClick={(e) => handleUnarchive(post, e)}
                      className="px-2 py-1 rounded-lg bg-white/90 text-black text-[9px] font-bold shadow-xs hover:bg-white active:scale-90 flex items-center space-x-1"
                      title="Show on profile"
                    >
                      <RotateCcw size={10} />
                      <span>Restore</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-400 space-y-2">
              <div className="w-12 h-12 rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center">
                <Calendar size={20} className="text-neutral-400" />
              </div>
              <span className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                No archived {archiveType}
              </span>
              <span className="text-[11px] text-neutral-400 max-w-xs">
                When you archive {archiveType}, they will be saved privately here and can be restored anytime.
              </span>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
