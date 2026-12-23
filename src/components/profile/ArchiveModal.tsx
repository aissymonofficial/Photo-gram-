import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, Archive, Calendar, RotateCcw } from 'lucide-react';
import { Post, Story } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, doc, updateDoc } from 'firebase/firestore';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

interface ArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPost?: (post: Post) => void;
}

export const ArchiveModal: React.FC<ArchiveModalProps> = ({ isOpen, onClose, onOpenPost }) => {
  const { currentUser } = useAuth();
  const [archiveType, setArchiveType] = useState<'stories' | 'posts'>('posts');
  const [archivedPosts, setArchivedPosts] = useState<Post[]>([]);
  const [archivedStories, setArchivedStories] = useState<Story[]>([]);

  // Real-time Firestore sync for current user's archived posts
  useEffect(() => {
    if (!isOpen || !currentUser?.uid) return;
    try {
      const q = query(
        collection(db, 'posts'),
        where('authorId', '==', currentUser.uid),
        where('isArchived', '==', true)
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: Post[] = snapshot.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              ...d,
              id: docSnap.id,
              createdAt: parseFirestoreDate(d.createdAt),
            } as Post;
          });
          setArchivedPosts(list);
        },
        (err) => {
          console.warn('Archived posts sync note:', err);
        }
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentUser?.uid]);

  // Real-time Firestore sync for current user's expired/archived stories
  useEffect(() => {
    if (!isOpen || !currentUser?.uid) return;
    try {
      const q = query(
        collection(db, 'stories'),
        where('authorId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const now = Date.now();
          const list: Story[] = [];
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            const expiresAt = parseFirestoreDate(d.expiresAt).getTime();
            if (d.isArchived || (d.expiresAt && expiresAt <= now)) {
              list.push({
                ...d,
                id: docSnap.id,
                createdAt: parseFirestoreDate(d.createdAt),
              } as Story);
            }
          });
          list.sort(
            (a, b) =>
              parseFirestoreDate(b.createdAt).getTime() -
              parseFirestoreDate(a.createdAt).getTime()
          );
          setArchivedStories(list);
        },
        (err) => {
          console.warn('Archived stories sync note:', err);
        }
      );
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

  const handleReShareStory = async (story: Story, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const nextExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      await updateDoc(doc(db, 'stories', story.id), {
        expiresAt: nextExpiry,
        isArchived: false,
      });
    } catch (err) {
      console.warn('Restore story note:', err);
    }
  };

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
          <Archive size={18} className="text-neutral-950 dark:text-white" />
          <span className="font-bold text-sm tracking-tight">Archive</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
            {/* Toggle Type */}
            <div className="flex bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setArchiveType('posts')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  archiveType === 'posts'
                    ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Posts Archive ({archivedPosts.length})
              </button>
              <button
                type="button"
                onClick={() => setArchiveType('stories')}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  archiveType === 'stories'
                    ? 'bg-white dark:bg-black text-neutral-900 dark:text-white shadow-xs'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                Stories Archive ({archivedStories.length})
              </button>
            </div>

            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Only you can see the items in your archive. Posts and expired stories can be restored anytime.
            </p>

            {archiveType === 'posts' && archivedPosts.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {archivedPosts.map((post) => (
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
                    {(post.coverImageUrl || post.imageUrl) ? (
                      <img
                        src={post.coverImageUrl || post.imageUrl}
                        alt={post.caption || 'Archived post'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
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
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-1 space-y-1">
                      <button
                        type="button"
                        onClick={(e) => handleUnarchive(post, e)}
                        className="px-2 py-1 rounded-lg bg-white/90 text-black text-[9px] font-bold shadow-xs hover:bg-white active:scale-90 flex items-center space-x-1 cursor-pointer"
                        title="Show on profile"
                      >
                        <RotateCcw size={10} />
                        <span>Restore</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : archiveType === 'stories' && archivedStories.length > 0 ? (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {archivedStories.map((story) => (
                  <div
                    key={story.id}
                    className="aspect-[9/16] bg-neutral-100 dark:bg-neutral-800 rounded-xl overflow-hidden relative group"
                  >
                    {(story.coverImageUrl || story.imageUrl) ? (
                      <img
                        src={story.coverImageUrl || story.imageUrl}
                        alt={story.caption || 'Archived story'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : story.videoUrl ? (
                      <video
                        src={story.videoUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                    )}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-bold">
                      {parseFirestoreDate(story.createdAt).toLocaleDateString()}
                    </span>
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-1">
                      <button
                        type="button"
                        onClick={(e) => handleReShareStory(story, e)}
                        className="px-2 py-1 rounded-lg bg-white/90 text-black text-[9px] font-bold shadow-xs hover:bg-white flex items-center space-x-1 cursor-pointer"
                      >
                        <RotateCcw size={10} />
                        <span>Reshare</span>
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
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
