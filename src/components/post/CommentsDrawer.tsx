import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Heart, Send, CornerDownRight, MoreHorizontal, MessageSquare, Trash2 } from 'lucide-react';
import { Post, Comment } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase/config';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  setDoc, 
  deleteDoc,
  serverTimestamp, 
  increment 
} from 'firebase/firestore';
import { formatPostLikes } from '../../utils/metricUtils';

interface CommentsDrawerProps {
  post: Post | null;
  isOpen: boolean;
  onClose: () => void;
  onViewProfile?: (userId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

const QUICK_EMOJIS = ['❤️', '🔥', '👏', '📸', '😍', '✨', '⚡'];

export const CommentsDrawer: React.FC<CommentsDrawerProps> = ({
  post,
  isOpen,
  onClose,
  onViewProfile,
  onRequireAuth,
}) => {
  const { currentUser, isAdmin } = useAuth();
  const [livePost, setLivePost] = useState<Post | null>(post);
  const [comments, setComments] = useState<Comment[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [replyingTo, setReplyingTo] = useState<{ id: string; username: string } | null>(null);
  const [likedCommentIds, setLikedCommentIds] = useState<string[]>([]);

  // Sync post prop to livePost
  useEffect(() => {
    setLivePost(post);
  }, [post]);

  // Real-time listener for user's liked comments on this post
  useEffect(() => {
    if (!isOpen || !currentUser?.uid) {
      setLikedCommentIds([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'commentLikes'),
        where('userId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(q, (snapshot) => {
        const ids = new Set<string>();
        snapshot.forEach(docSnap => {
          const data = docSnap.data();
          if (data && data.commentId) {
            ids.add(data.commentId);
          }
        });
        setLikedCommentIds(Array.from(ids));
      }, (err) => {
        console.warn('Comment likes listener note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, currentUser?.uid]);

  // Real-time document listener on the individual post document
  useEffect(() => {
    if (!isOpen || !post?.id) return;
    try {
      const postRef = doc(db, 'posts', post.id);
      const unsubPost = onSnapshot(postRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setLivePost(prev => prev ? ({
            ...prev,
            ...data,
            id: docSnap.id,
            likesCount: Math.max(0, data.likesCount ?? prev.likesCount ?? 0),
            commentsCount: Math.max(0, data.commentsCount ?? prev.commentsCount ?? 0),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || prev.createdAt),
          } as Post) : null);
        }
      }, (err) => {
        console.warn('CommentsDrawer livePost listener note:', err);
      });

      return () => unsubPost();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, post?.id]);

  // Real-time Firestore comments listener for the current post
  useEffect(() => {
    if (!isOpen || !post?.id) {
      setComments([]);
      return;
    }

    try {
      const q = query(
        collection(db, 'comments'),
        where('postId', '==', post.id)
      );

      const unsub = onSnapshot(q, (snapshot) => {
        const commentsMap = new Map<string, Comment>();
        snapshot.forEach(docSnap => {
          const d = docSnap.data();
          commentsMap.set(docSnap.id, {
            ...d,
            id: docSnap.id,
            createdAt: d.createdAt?.toDate ? d.createdAt.toDate() : new Date(d.createdAt || Date.now()),
          } as Comment);
        });

        const liveComments = Array.from(commentsMap.values());
        // Sort by timestamp desc
        liveComments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setComments(liveComments);
      }, (err) => {
        console.warn('Comments listener note:', err);
      });

      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [isOpen, post?.id]);

  if (!isOpen || !livePost) return null;

  const handlePostComment = async () => {
    if (!currentUser) {
      onRequireAuth?.('কমেন্ট করতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (!inputText.trim()) return;

    const rawText = inputText.trim();
    const commentText = replyingTo && !rawText.startsWith(`@${replyingTo.username}`)
      ? `@${replyingTo.username} ${rawText}`
      : rawText;
    const commentId = `comment_${Date.now()}_${currentUser.uid}`;

    const newComment: Comment = {
      id: commentId,
      postId: livePost.id,
      authorId: currentUser.uid,
      authorUsername: currentUser.username,
      authorDisplayName: currentUser.displayName,
      authorPhotoURL: currentUser.photoURL,
      authorIsVerified: currentUser.isVerified,
      authorHasGoldCrown: currentUser.hasGoldCrown,
      text: commentText,
      likesCount: 0,
      repliesCount: 0,
      createdAt: new Date(),
    };

    setComments(prev => [newComment, ...prev.filter(c => c.id !== newComment.id)]);
    setInputText('');
    setReplyingTo(null);

    try {
      // 1. Save to Firestore
      await setDoc(doc(db, 'comments', commentId), {
        ...newComment,
        createdAt: serverTimestamp(),
      });

      // 2. Increment comment count on post using atomic FieldValue increment
      await setDoc(doc(db, 'posts', livePost.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      // 3. Create real notification if not commenting on own post
      if (livePost.authorId && livePost.authorId !== currentUser.uid) {
        const notifId = `notif_comment_${currentUser.uid}_${Date.now()}`;
        await setDoc(doc(db, 'notifications', notifId), {
          id: notifId,
          recipientId: livePost.authorId,
          senderId: currentUser.uid,
          senderUsername: currentUser.username,
          senderDisplayName: currentUser.displayName,
          senderPhotoURL: currentUser.photoURL,
          senderHasGoldCrown: currentUser.hasGoldCrown || false,
          type: 'comment',
          postId: livePost.id,
          postImageUrl: livePost.imageUrl,
          commentText: commentText,
          read: false,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch (err) {
      console.warn('Comment post error:', err);
    }
  };

  const handleQuickEmoji = (emoji: string) => {
    setInputText(prev => prev + emoji);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!currentUser || !livePost?.id) return;
    setComments(prev => prev.filter(c => c.id !== commentId));
    try {
      await deleteDoc(doc(db, 'comments', commentId));
      await setDoc(doc(db, 'posts', livePost.id), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (err) {
      console.warn('Comment delete error:', err);
    }
  };

  const handleToggleLikeComment = async (commentId: string, commentAuthorId?: string) => {
    if (!currentUser?.uid) {
      onRequireAuth?.('কমেন্টে লাইক দিতে অনুগ্রহ করে লগইন করুন');
      return;
    }
    if (!livePost?.id) return;
    const isLiked = likedCommentIds.includes(commentId);
    const targetState = !isLiked;
    const delta = targetState ? 1 : -1;

    setLikedCommentIds(prev =>
      targetState ? [...prev, commentId] : prev.filter(id => id !== commentId)
    );

    setComments(prev =>
      prev.map(c => {
        if (c.id === commentId) {
          return {
            ...c,
            likesCount: Math.max(0, (c.likesCount || 0) + delta),
          };
        }
        return c;
      })
    );

    try {
      const likeDocId = `${currentUser.uid}_${commentId}`;
      const likeDocRef = doc(db, 'commentLikes', likeDocId);

      if (targetState) {
        await setDoc(likeDocRef, {
          id: likeDocId,
          userId: currentUser.uid,
          commentId,
          postId: livePost.id,
          createdAt: serverTimestamp(),
        });

        await setDoc(
          doc(db, 'comments', commentId),
          {
            likesCount: increment(1),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});

        // Send notification to comment author if not liking own comment
        if (commentAuthorId && commentAuthorId !== currentUser.uid) {
          const notifId = `notif_commentlike_${currentUser.uid}_${commentId}`;
          await setDoc(doc(db, 'notifications', notifId), {
            id: notifId,
            recipientId: commentAuthorId,
            senderId: currentUser.uid,
            senderUsername: currentUser.username,
            senderDisplayName: currentUser.displayName,
            senderPhotoURL: currentUser.photoURL,
            senderHasGoldCrown: currentUser.hasGoldCrown || false,
            type: 'like',
            postId: livePost.id,
            postImageUrl: livePost.imageUrl || '',
            read: false,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      } else {
        await deleteDoc(likeDocRef);
        await setDoc(
          doc(db, 'comments', commentId),
          {
            likesCount: increment(-1),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
    } catch (err) {
      console.warn('Comment like sync error:', err);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-xs select-none">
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
          className="w-full max-w-[430px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 p-3 pb-5 z-10 flex flex-col h-[75vh] shadow-2xl"
        >
          {/* Top handle */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto mb-1.5 shrink-0" />

          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
            <span className="font-bold text-xs">Comments</span>
            <button
              onClick={onClose}
              className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-white cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Comments List */}
          <div className="flex-1 overflow-y-auto no-scrollbar py-3 space-y-4">
            {/* Post Author Caption */}
            {livePost.caption && (
              <div className="flex space-x-3 pb-3 border-b border-neutral-100 dark:border-neutral-800/60">
                <Avatar
                  src={livePost.authorPhotoURL}
                  size="md"
                  alt={livePost.authorUsername}
                  hasGoldCrown={livePost.authorHasGoldCrown}
                  onClick={() => onViewProfile && onViewProfile(livePost.authorId)}
                />
                <div className="flex-1 text-xs">
                  <div className="flex items-center space-x-1 font-bold">
                    <span>{livePost.authorUsername}</span>
                    {livePost.authorIsVerified && <VerifiedBadge size={12} />}
                    {livePost.authorHasGoldCrown && <GoldCrownBadge size={12} />}
                  </div>
                  <p className="mt-1 text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {livePost.caption}
                  </p>
                </div>
              </div>
            )}

            {/* List of comments */}
            {comments.length > 0 ? (
              comments.map(c => {
                const isCommentLiked = likedCommentIds.includes(c.id);
                return (
                  <div key={c.id} className="flex space-x-3 group justify-between items-start">
                    <div className="flex space-x-3 flex-1 min-w-0">
                      <Avatar
                        src={c.authorPhotoURL}
                        size="sm"
                        alt={c.authorUsername}
                        hasGoldCrown={c.authorHasGoldCrown}
                        onClick={() => onViewProfile && onViewProfile(c.authorId)}
                      />
                      <div className="flex-1 text-xs space-y-1 min-w-0">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-bold">{c.authorUsername}</span>
                          {c.authorIsVerified && <VerifiedBadge size={11} />}
                          {c.authorHasGoldCrown && <GoldCrownBadge size={11} />}
                        </div>
                        <p className="text-neutral-700 dark:text-neutral-300 leading-normal break-words">
                          {c.text}
                        </p>
                        <div className="flex items-center space-x-3 text-[10px] text-neutral-400 font-semibold pt-0.5">
                          <button
                            onClick={() => setReplyingTo({ id: c.id, username: c.authorUsername })}
                            className="hover:text-neutral-600 dark:hover:text-neutral-200"
                          >
                            Reply
                          </button>
                          {(currentUser?.uid === c.authorId || currentUser?.uid === post.authorId || isAdmin) && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="hover:text-rose-500 transition-colors"
                              title="Delete comment"
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Real-time Comment Like Action */}
                    <button
                      onClick={() => handleToggleLikeComment(c.id, c.authorId)}
                      className="p-1 text-neutral-400 hover:text-rose-500 active:scale-90 transition-transform flex flex-col items-center shrink-0 self-start"
                      title={isCommentLiked ? 'Unlike comment' : 'Like comment'}
                      aria-label="Like comment"
                    >
                      <Heart
                        size={12}
                        className={
                          isCommentLiked
                            ? 'fill-rose-500 text-rose-500 stroke-none'
                            : 'stroke-[1.8]'
                        }
                      />
                      {(c.likesCount || 0) > 0 && (
                        <span className="text-[9px] text-neutral-400 mt-0.5 font-bold">
                          {formatPostLikes(c.likesCount)}
                        </span>
                      )}
                    </button>
                  </div>
                );
              })
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center text-neutral-400 space-y-2">
                <MessageSquare size={28} className="text-neutral-300 dark:text-neutral-700" />
                <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  No comments yet
                </span>
                <span className="text-[11px] text-neutral-400">
                  Start the conversation.
                </span>
              </div>
            )}
          </div>

          {/* Quick emoji tray */}
          <div className="flex items-center justify-between py-2 border-t border-neutral-100 dark:border-neutral-800 shrink-0 px-1">
            {QUICK_EMOJIS.map(emoji => (
              <button
                key={emoji}
                onClick={() => handleQuickEmoji(emoji)}
                className="text-base hover:scale-125 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Replying banner */}
          {replyingTo && !post.hideComments && (
            <div className="flex items-center justify-between text-[11px] bg-neutral-100 dark:bg-neutral-800 px-3 py-1.5 rounded-lg mb-2">
              <span className="text-neutral-500">
                Replying to <span className="font-bold text-neutral-800 dark:text-white">@{replyingTo.username}</span>
              </span>
              <button onClick={() => setReplyingTo(null)} className="text-neutral-400 hover:text-neutral-600">
                <X size={13} />
              </button>
            </div>
          )}

          {/* Input field or Disabled state or Guest Login CTA */}
          {post.hideComments ? (
            <div className="p-3 bg-neutral-100 dark:bg-neutral-800/80 rounded-2xl text-center">
              <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium">
                Comments are turned off for this post.
              </span>
            </div>
          ) : !currentUser ? (
            <div className="flex items-center justify-between p-3 bg-neutral-100 dark:bg-neutral-800 rounded-2xl">
              <span className="text-xs text-neutral-600 dark:text-neutral-300 font-medium">
                কমেন্ট করতে চান? অ্যাকাউন্টে লগইন করুন
              </span>
              <button
                onClick={() => {
                  onClose();
                  onRequireAuth?.('কমেন্ট করতে অনুগ্রহ করে লগইন করুন');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs active:scale-95 transition-all cursor-pointer shadow-xs"
              >
                লগইন / রেজিস্টার
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-2 pt-1 shrink-0">
              <Avatar src={currentUser?.photoURL} size="sm" alt={currentUser?.username} hasGoldCrown={currentUser?.hasGoldCrown} />
              <div className="flex-1 bg-neutral-100 dark:bg-neutral-800 rounded-2xl px-3 py-2 flex items-center space-x-2 border border-transparent focus-within:border-neutral-300 dark:focus-within:border-neutral-700">
                <input
                  type="text"
                  value={inputText}
                  onChange={e => setInputText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handlePostComment();
                    }
                  }}
                  placeholder={replyingTo ? `Reply to @${replyingTo.username}...` : "Add a comment..."}
                  className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
                />
                {inputText.trim() && (
                  <button
                    onClick={handlePostComment}
                    className="text-sky-500 font-bold text-xs hover:text-sky-600 active:scale-90"
                  >
                    <Send size={15} />
                  </button>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
