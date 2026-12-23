import React, { useState } from 'react';
import { 
  Film, 
  Trash2, 
  Eye, 
  Clock, 
  AlertTriangle, 
  Sparkles,
  ShieldAlert,
  Play,
  Loader2
} from 'lucide-react';
import { Story } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';

export const AdminStoriesScreen: React.FC = () => {
  const { stories, deleteStory } = useAdmin();
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!selectedStory || !deleteReason.trim() || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteStory(selectedStory.id, deleteReason.trim());
      setShowDeleteModal(false);
      setSelectedStory(null);
      setDeleteReason('');
    } catch (err: any) {
      setDeleteError(err?.message || 'স্টোরিটি ডিলিট করা যায়নি। পুনরায় চেষ্টা করুন।');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
          Active Ephemeral Stories ({stories.length})
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {stories.map(story => (
          <div
            key={story.id}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5 flex flex-col justify-between"
          >
            {/* Story Author */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 min-w-0">
                <Avatar
                  src={story.authorPhotoURL}
                  alt={story.authorUsername}
                  size="sm"
                  hasGoldCrown={story.authorHasGoldCrown}
                />
                <span className="font-bold text-xs truncate">@{story.authorUsername}</span>
              </div>
              <button
                onClick={() => {
                  setSelectedStory(story);
                  setShowDeleteModal(true);
                }}
                className="p-1 text-neutral-400 hover:text-red-500 active:scale-90"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {/* Media Image / Video */}
            <div className="aspect-[9/16] relative rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
              {story.mediaType === 'video' && !story.coverImageUrl && story.videoUrl ? (
                <video
                  src={story.videoUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                />
              ) : (story.coverImageUrl || story.imageUrl) ? (
                <img
                  src={story.coverImageUrl || story.imageUrl}
                  alt={story.caption || 'Story'}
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
                <div className="w-full h-full bg-neutral-900" />
              )}
              {story.mediaType === 'video' && (
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-black/65 text-white text-[9px] font-bold flex items-center space-x-1">
                  <Play size={10} className="fill-white" />
                  <span>Video</span>
                </span>
              )}
              {(story.textOverlay || story.caption) && (
                <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent text-white text-[10px] line-clamp-2">
                  {story.textOverlay || story.caption}
                </div>
              )}
            </div>

            {/* Stats */}
            <div className="flex items-center justify-between text-[10px] text-neutral-400">
              <span className="flex items-center space-x-1">
                <Eye size={12} className="text-neutral-700 dark:text-neutral-300" />
                <span>{story.viewsCount} views</span>
              </span>
              <span className="flex items-center space-x-1">
                <Clock size={12} />
                <span>24h loop</span>
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Delete Story Modal */}
      {showDeleteModal && selectedStory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center space-x-2 text-red-500 font-bold text-sm">
              <ShieldAlert size={18} />
              <span>Remove Story #{selectedStory.id}</span>
            </div>

            <p className="text-xs text-neutral-500">
              Removing this story will immediately remove it from all users' stories tray.
            </p>

            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Reason for Removal
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Inappropriate content"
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
                <span>{isDeleting ? 'Deleting...' : 'Delete Story'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
