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
  Layers
} from 'lucide-react';
import { Post } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { formatPostLikes } from '../../utils/metricUtils';

export const AdminPostsScreen: React.FC = () => {
  const { posts, deletePost, toggleFeaturedPost } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const filteredPosts = posts.filter(p =>
    p.caption.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.authorUsername.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleDelete = async () => {
    if (!selectedPost || !deleteReason.trim()) return;
    await deletePost(selectedPost.id, deleteReason.trim());
    setShowDeleteModal(false);
    setSelectedPost(null);
    setDeleteReason('');
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Search Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Post Content Moderator ({posts.length} Live)
          </span>
        </div>

        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search captions, hashtags, authors..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-900 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 border border-neutral-200 dark:border-neutral-800 shadow-xs"
          />
        </div>
      </div>

      {/* Posts Grid & List */}
      <div className="space-y-3">
        {filteredPosts.map(post => (
          <div
            key={post.id}
            className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3"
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
                  <span className="text-[10px] text-neutral-400">Post ID: #{post.id}</span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-1.5">
                <button
                  onClick={() => toggleFeaturedPost(post.id)}
                  className="p-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-500 border border-amber-200 dark:border-amber-800 active:scale-95"
                  title="Feature on Explore"
                >
                  <Star size={14} />
                </button>
                <button
                  onClick={() => {
                    setSelectedPost(post);
                    setShowDeleteModal(true);
                  }}
                  className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-500 border border-red-200 dark:border-red-800 active:scale-95"
                  title="Remove Post"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {/* Post Media Preview */}
            <div className="aspect-video relative rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
              {(post.isReel || post.mediaType === 'video' || post.videoUrl) && !post.coverImageUrl && post.videoUrl ? (
                <video
                  src={post.videoUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={post.coverImageUrl || post.imageUrl}
                  alt={post.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              {(post.isReel || post.mediaType === 'video' || post.videoUrl) && (
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold flex items-center space-x-1">
                  {post.isReel ? <Film size={11} /> : <Play size={11} />}
                  <span>{post.isReel ? 'Reel' : 'Video'}</span>
                </span>
              )}
              {post.mediaItems && post.mediaItems.length > 1 && (
                <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-bold flex items-center space-x-1">
                  <Layers size={11} />
                  <span>{post.mediaItems.length}</span>
                </span>
              )}
            </div>

            {/* Caption */}
            <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
              {post.caption}
            </p>

            {/* Metrics */}
            <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-3">
                <span className="flex items-center space-x-1">
                  <Heart size={12} className="text-rose-500" />
                  <span>{formatPostLikes(post.likesCount)}</span>
                </span>
                <span className="flex items-center space-x-1">
                  <MessageCircle size={12} className="text-sky-500" />
                  <span>{post.commentsCount}</span>
                </span>
              </div>
              <span className="text-[10px] text-neutral-400">
                {new Date(post.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        ))}
      </div>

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

            <div className="flex items-center space-x-2 pt-2">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={!deleteReason.trim()}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold shadow-md disabled:opacity-40"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
