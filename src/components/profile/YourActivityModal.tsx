import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  Clock,
  Heart,
  MessageCircle,
  Bookmark,
  Trash2,
  History,
  ChevronRight,
  ChevronDown,
} from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuth } from '../../context/AuthContext';
import { Comment, Post } from '../../types';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

interface YourActivityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const YourActivityModal: React.FC<YourActivityModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, likedPostIds, savedPostIds, followingIds } = useAuth();
  const [selectedSubTab, setSelectedSubTab] = useState<string | null>(null);
  const [myPosts, setMyPosts] = useState<Post[]>([]);
  const [myComments, setMyComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !currentUser?.uid) return;
    let active = true;
    setLoading(true);

    Promise.all([
      getDocs(query(collection(db, 'posts'), where('authorId', '==', currentUser.uid))),
      getDocs(query(collection(db, 'comments'), where('authorId', '==', currentUser.uid))),
    ])
      .then(([postsSnap, commentsSnap]) => {
        if (!active) return;
        const pList: Post[] = postsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Post));
        const cList: Comment[] = commentsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Comment));
        cList.sort(
          (a, b) =>
            parseFirestoreDate(b.createdAt).getTime() -
            parseFirestoreDate(a.createdAt).getTime()
        );
        setMyPosts(pList);
        setMyComments(cList);
      })
      .catch((err) => {
        console.warn('YourActivity fetch note:', err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, currentUser?.uid]);

  const weeklyHistogram = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const counts = new Array(7).fill(0);
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    [...myPosts, ...myComments].forEach((entry) => {
      const dt = parseFirestoreDate(entry.createdAt);
      if (dt.getTime() >= weekAgo) {
        counts[dt.getDay()] += 1;
      }
    });

    const maxCount = Math.max(1, ...counts);
    const ordered = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return ordered.map((day) => {
      const idx = days.indexOf(day);
      const count = counts[idx] || 0;
      const pct = count === 0 ? 12 : Math.max(20, Math.round((count / maxCount) * 100));
      return { day, count, height: `${pct}%` };
    });
  }, [myPosts, myComments]);

  if (!isOpen || !currentUser) return null;

  const archivedPosts = myPosts.filter((p) => p.isArchived);
  const totalWeeklyActions = weeklyHistogram.reduce((acc, d) => acc + d.count, 0);
  const memberSince = parseFirestoreDate(currentUser.createdAt).toLocaleDateString();

  const toggleSubTab = (key: string) => {
    setSelectedSubTab((prev) => (prev === key ? null : key));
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
          <span className="font-bold text-sm tracking-tight">Your activity</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Real activity overview for @{currentUser.username}: posts, comments, likes, and saved collections.
            </p>

            {/* Weekly Activity Card */}
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl p-3.5 border border-neutral-200/70 dark:border-neutral-800 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Clock size={16} className="text-neutral-900 dark:text-white" />
                  <span className="text-xs font-bold">7-Day Activity</span>
                </div>
                <span className="text-xs font-bold text-neutral-900 dark:text-white">
                  {loading ? 'Loading...' : `${totalWeeklyActions} actions (7d)`}
                </span>
              </div>

              <div className="flex items-end justify-between h-14 pt-2 px-1">
                {weeklyHistogram.map((item) => (
                  <div key={item.day} className="flex flex-col items-center space-y-1">
                    <div
                      className="w-5 bg-neutral-200 dark:bg-neutral-700 rounded-t-md relative overflow-hidden h-9 flex items-end"
                      title={`${item.day}: ${item.count} actions`}
                    >
                      <div
                        className="w-full bg-neutral-950 dark:bg-white rounded-t-md transition-all"
                        style={{ height: item.height }}
                      />
                    </div>
                    <span className="text-[9px] text-neutral-400 font-semibold">{item.day}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Activity Sections */}
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              <div>
                <button
                  type="button"
                  onClick={() => toggleSubTab('likes')}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <Heart size={18} className="text-rose-500" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Likes ({likedPostIds.length})</span>
                      <span className="text-[10px] text-neutral-400">Posts &amp; reels you&apos;ve liked</span>
                    </div>
                  </div>
                  {selectedSubTab === 'likes' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {selectedSubTab === 'likes' && (
                  <div className="px-4 pb-3 text-[11px] text-neutral-500">
                    You have liked <strong>{likedPostIds.length}</strong> posts and your own content received{' '}
                    <strong>{myPosts.reduce((s, p) => s + (p.likesCount || 0), 0)}</strong> total likes.
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => toggleSubTab('comments')}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <MessageCircle size={18} className="text-neutral-900 dark:text-white" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Comments ({myComments.length})</span>
                      <span className="text-[10px] text-neutral-400">Comments left across posts</span>
                    </div>
                  </div>
                  {selectedSubTab === 'comments' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {selectedSubTab === 'comments' && (
                  <div className="px-4 pb-3 space-y-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
                    {myComments.length === 0 ? (
                      <p className="text-neutral-400">No comments posted yet.</p>
                    ) : (
                      myComments.slice(0, 5).map((c) => (
                        <div key={c.id} className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800 truncate">
                          {c.text || `[${c.commentType || 'media'} comment]`}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => toggleSubTab('saved')}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <Bookmark size={18} className="text-amber-500" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Saved &amp; Following</span>
                      <span className="text-[10px] text-neutral-400">
                        {savedPostIds.length} saved items • {followingIds.length} following
                      </span>
                    </div>
                  </div>
                  {selectedSubTab === 'saved' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {selectedSubTab === 'saved' && (
                  <div className="px-4 pb-3 text-[11px] text-neutral-500">
                    Saved items: <strong>{savedPostIds.length}</strong> • Accounts followed: <strong>{followingIds.length}</strong>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => toggleSubTab('history')}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <History size={18} className="text-neutral-900 dark:text-white" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Account history</span>
                      <span className="text-[10px] text-neutral-400">Account created &amp; status log</span>
                    </div>
                  </div>
                  {selectedSubTab === 'history' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {selectedSubTab === 'history' && (
                  <div className="px-4 pb-3 text-[11px] text-neutral-500 space-y-1">
                    <div>Joined: <strong>{memberSince}</strong></div>
                    <div>Status: <strong className="uppercase">{currentUser.accountStatus || 'active'}</strong></div>
                    <div>Posts published: <strong>{myPosts.length}</strong></div>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => toggleSubTab('archived')}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <Trash2 size={18} className="text-neutral-500" />
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold">Archived media ({archivedPosts.length})</span>
                      <span className="text-[10px] text-neutral-400">Hidden posts stored in your archive</span>
                    </div>
                  </div>
                  {selectedSubTab === 'archived' ? <ChevronDown size={16} className="text-neutral-400" /> : <ChevronRight size={16} className="text-neutral-400" />}
                </button>
                {selectedSubTab === 'archived' && (
                  <div className="px-4 pb-3 text-[11px] text-neutral-500">
                    You currently have <strong>{archivedPosts.length}</strong> archived posts. Open Profile → Archive to restore them anytime.
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-xs font-bold transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
