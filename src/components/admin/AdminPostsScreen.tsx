import React, { useState } from 'react';
import { 
  FileText, 
  Search, 
  Trash2, 
  Sparkles, 
  Heart, 
  MessageCircle, 
  Eye, 
  ExternalLink,
  ShieldAlert,
  Star,
  Play,
  Film,
  Layers,
  Repeat2,
  Send,
  Bookmark,
  Zap,
  Loader2
} from 'lucide-react';
import { Post } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { formatPostLikes, getLogicalPostViews } from '../../utils/metricUtils';
import { AdminPostBoostModal } from './AdminPostBoostModal';

export const AdminPostsScreen: React.FC = () => {
  const { posts, deletePost, toggleFeaturedPost } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'posts' | 'reels'>('all');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [boostPost, setBoostPost] = useState<Post | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filteredPosts = posts.filter((p) => {
    const isReelItem = Boolean(p.isReel || p.mediaType === 'video' || p.videoUrl);
    if (mediaFilter === 'reels' && !isReelItem) return false;
    if (mediaFilter === 'posts' && isReelItem) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (p.caption || '').toLowerCase().includes(q) ||
      (p.title || '').toLowerCase().includes(q) ||
      (p.authorUsername || '').toLowerCase().includes(q)
    );
  });

  const handleDelete = async () => {
    if (!selectedPost || !deleteReason.trim() || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deletePost(selectedPost.id, deleteReason.trim());
      setShowDeleteModal(false);
      setSelectedPost(null);
      setDeleteReason('');
    } catch (err: any) {
      setDeleteError(err?.message || 'পোস্টটি ডিলিট করা যায়নি। পুনরায় চেষ্টা করুন।');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Search Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Post & Reels Moderator ({filteredPosts.length} / {posts.length})
          </span>
          <div className="flex items-center space-x-1 bg-neutral-100 dark:bg-neutral-900 p-0.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
            {([
              { id: 'all', label: 'All' },
              { id: 'posts', label: 'Posts' },
              { id: 'reels', label: 'Reels' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  mediaFilter === tab.id
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search captions, hashtags, authors..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-950 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
          />
        </div>
      </div>

      {/* Posts Grid & List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filteredPosts.map(post => (
          <div
            key={post.id}
            className="p-3.5 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3 flex flex-col justify-between"
          >
            {/* Author Bar */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={post.authorPhotoURL}
                  alt={post.authorUsername}
                  size="sm"
                  hasGoldCrown={post.authorHasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs truncate">@{post.authorUsername}</span>
                  <span className="text-[10px] text-neutral-400 truncate">Post ID: #{post.id}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => setBoostPost(post)}
                  className="p-1.5 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 active:scale-95 cursor-pointer"
                  title="Boost Likes, Reposts, Shares & Saves"
                >
                  <Zap size={14} className="fill-amber-500/40" />
                </button>
                <button
                  onClick={() => toggleFeaturedPost(post.id)}
                  className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 border border-amber-200 dark:border-amber-800 active:scale-95 cursor-pointer"
                  title="Feature on Explore"
                >
                  <Star size={14} />
                </button>
                <button
                  onClick={() => {
                    setSelectedPost(post);
                    setShowDeleteModal(true);
                  }}
                  className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-500 border border-red-200 dark:border-red-800 active:scale-95 cursor-pointer"
                  title="Remove Post"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {/* Post Media Preview */}
            <div className="aspect-video relative rounded-xl overflow-hidden bg-black">
              {(post.isReel || post.mediaType === 'video' || post.videoUrl) && !post.coverImageUrl && post.videoUrl ? (
                <video
                  src={post.videoUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-black"
                />
              ) : (post.coverImageUrl || post.imageUrl) ? (
                <img
                  src={post.coverImageUrl || post.imageUrl}
                  alt={post.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain bg-black"
                />
              ) : post.videoUrl ? (
                <video
                  src={post.videoUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-black"
                />
              ) : (
                <div className="w-full h-full bg-neutral-900" />
              )}
              {(post.isReel || post.mediaType === 'video' || post.videoUrl) && (
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center space-x-1">
                  {post.isReel ? <Film size={11} /> : <Play size={11} />}
                  <span>{post.isReel ? 'Reel' : 'Video'}</span>
                </span>
              )}
              {post.mediaItems && post.mediaItems.length > 1 && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center space-x-1">
                  <Layers size={11} />
                  <span>{post.mediaItems.length}</span>
                </span>
              )}
            </div>

            {/* Caption */}
            <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed line-clamp-2">
              {post.caption}
            </p>

            {/* Metrics */}
            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800 gap-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="flex items-center space-x-1">
                  <Heart size={12} className="text-rose-500" />
                  <span>{formatPostLikes(post.likesCount)}</span>
                </span>
                <span className="flex items-center space-x-1">
                  <MessageCircle size={12} className="text-neutral-600 dark:text-neutral-300" />
                  <span>{post.commentsCount}</span>
                </span>
                <span className="flex items-center space-x-1 text-emerald-500">
                  <Repeat2 size={12} />
                  <span>{formatPostLikes(post.repostsCount || 0)}</span>
                </span>
                <span className="flex items-center space-x-1 text-sky-500">
                  <Send size={11} />
                  <span>{formatPostLikes(post.sharesCount || 0)}</span>
                </span>
                <span className="flex items-center space-x-1 text-amber-500">
                  <Bookmark size={11} />
                  <span>{formatPostLikes(post.savesCount || 0)}</span>
                </span>
                <span className="flex items-center space-x-1">
                  <Eye size={12} className="text-neutral-500" />
                  <span>{formatPostLikes(getLogicalPostViews(post))}</span>
                </span>
              </div>
              <span className="text-[10px] text-neutral-400 shrink-0">
                {new Date(post.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Post Engagement Boost Modal */}
      <AdminPostBoostModal
        post={boostPost}
        onClose={() => setBoostPost(null)}
      />

      {/* Delete Post Modal */}
      {showDeleteModal && selectedPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center space-x-2 text-red-500 font-bold text-sm">
              <ShieldAlert size={18} />
              <span>Confirm Post Removal</span>
            </div>

            <p className="text-xs text-neutral-500 leading-relaxed">
              Removing post #{selectedPost.id} will delete it from public feeds and explore tabs. An audit log will be recorded.
            </p>

            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Reason for Removal
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Copyright violation / prohibited content"
                value={deleteReason}
                onChange={e => setDeleteReason(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                {deleteError}
              </div>
            )}

            <div className="flex items-center space-x-2 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteError(null);
                }}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={!deleteReason.trim() || isDeleting}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold shadow-md disabled:opacity-40 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeleting && <Loader2 size={13} className="animate-spin" />}
                <span>{isDeleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
