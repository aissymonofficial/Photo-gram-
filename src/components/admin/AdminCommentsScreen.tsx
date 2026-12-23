import React, { useState } from 'react';
import { 
  MessageSquare, 
  Search, 
  Trash2, 
  AlertTriangle, 
  Heart, 
  UserCheck 
} from 'lucide-react';
import { Comment } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { formatPostLikes } from '../../utils/metricUtils';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const AdminCommentsScreen: React.FC = () => {
  const { comments, deleteComment, warnUser } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingDeleteComment, setPendingDeleteComment] = useState<Comment | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const filteredComments = comments.filter(c =>
    (c.text || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (c.authorUsername || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (c.poll?.question || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDelete = async (commentId: string) => {
    setDeletingComment(true);
    try {
      await deleteComment(commentId, 'Administrative removal of comment');
      showToast('🗑️ মন্তব্যটি সফলভাবে রিমুভ করা হয়েছে');
    } finally {
      setDeletingComment(false);
      setPendingDeleteComment(null);
    }
  };

  const handleWarnAuthor = async (authorId: string, authorUsername: string) => {
    await warnUser(authorId, 'Inappropriate comment conduct', 'medium');
    showToast(`⚠️ @${authorUsername} কে সতর্কবার্তা পাঠানো হয়েছে`);
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Comment Moderation ({comments.length})
          </span>
        </div>

        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search comment text or author..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-900 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 border border-neutral-200 dark:border-neutral-800 shadow-xs"
          />
        </div>

        {toastMessage && (
          <div className="p-3 rounded-2xl bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold shadow-lg animate-in fade-in">
            {toastMessage}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {filteredComments.map(comment => (
          <div
            key={comment.id}
            className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={comment.authorPhotoURL}
                  alt={comment.authorUsername}
                  size="sm"
                  hasGoldCrown={comment.authorHasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs truncate">@{comment.authorUsername}</span>
                  <span className="text-[10px] text-neutral-400">Post ID: #{comment.postId}</span>
                </div>
              </div>

              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => handleWarnAuthor(comment.authorId, comment.authorUsername)}
                  className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 border border-amber-200 dark:border-amber-800 active:scale-95"
                  title="Warn Author"
                >
                  <AlertTriangle size={13} />
                </button>
                <button
                  onClick={() => setPendingDeleteComment(comment)}
                  className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-500 border border-red-200 dark:border-red-800 active:scale-95 cursor-pointer"
                  title="Delete Comment"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <p className="text-xs text-neutral-800 dark:text-neutral-200 bg-neutral-50 dark:bg-neutral-800/40 p-2.5 rounded-xl border border-neutral-100 dark:border-neutral-800">
              {comment.text
                ? `"${comment.text}"`
                : comment.voiceUrl
                ? `[Voice Comment · ${comment.voiceDuration || 0}s]`
                : comment.poll
                ? `[Poll: ${comment.poll.question}]`
                : comment.mediaItems?.length
                ? `[Photo Comment · ${comment.mediaItems.length} items]`
                : '[Media Comment]'}
            </p>

            <div className="flex items-center justify-between text-[10px] text-neutral-400">
              <span className="flex items-center space-x-1">
                <Heart size={11} className="text-rose-500" />
                <span>{formatPostLikes(comment.likesCount)} likes</span>
              </span>
              <span>{new Date(comment.createdAt).toLocaleDateString()}</span>
            </div>
          </div>
        ))}
      </div>
      <ConfirmDialog
        isOpen={Boolean(pendingDeleteComment)}
        title="মন্তব্যটি ডিলিট করতে চান?"
        description={`@${pendingDeleteComment?.authorUsername || ''}-এর এই মন্তব্যটি স্থায়ীভাবে মুছে যাবে।`}
        confirmText="হ্যাঁ, ডিলিট করুন"
        cancelText="বাতিল"
        loading={deletingComment}
        onConfirm={() => {
          if (pendingDeleteComment) return handleDelete(pendingDeleteComment.id);
        }}
        onCancel={() => setPendingDeleteComment(null)}
      />
    </div>
  );
};
