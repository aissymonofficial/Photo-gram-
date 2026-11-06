import React from 'react';
import { Plus } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { Story, UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';

interface StoriesTrayProps {
  stories: Story[];
  onOpenStory: (story: Story) => void;
  onCreateStory: () => void;
  onViewProfile?: (userId: string) => void;
}

export const StoriesTray: React.FC<StoriesTrayProps> = ({
  stories,
  onOpenStory,
  onCreateStory,
  onViewProfile,
}) => {
  const { currentUser } = useAuth();

  // Filter active (non-expired) stories: created within last 24 hours or expiresAt > now
  const activeStories = React.useMemo(() => {
    const now = Date.now();
    return (stories || []).filter(s => {
      if (!s) return false;
      const createdTime = s.createdAt ? new Date(s.createdAt).getTime() : 0;
      const expiresTime = s.expiresAt ? new Date(s.expiresAt).getTime() : createdTime + 86400000;
      return expiresTime > now || (now - createdTime < 86400000);
    });
  }, [stories]);

  // Find if current user has an active story
  const myStory = activeStories.find(s => s.authorId === currentUser?.uid);

  // Group other users' stories by author so each author has one clean circle
  const otherStories = React.useMemo(() => {
    const authorMap = new Map<string, Story>();
    activeStories.forEach(s => {
      if (s && s.authorId && s.authorId !== currentUser?.uid) {
        if (!authorMap.has(s.authorId)) {
          authorMap.set(s.authorId, s);
        }
      }
    });
    return Array.from(authorMap.values());
  }, [activeStories, currentUser?.uid]);

  return (
    <div className="w-full py-2 px-2.5 border-b border-neutral-100 dark:border-neutral-900 overflow-x-auto no-scrollbar flex items-center space-x-2.5 bg-white dark:bg-black select-none shrink-0">
      {/* 1. Current User's Story Item */}
      <div className="flex flex-col items-center space-y-1 shrink-0 w-[56px]">
        <div className="relative">
          <Avatar
            src={currentUser?.photoURL}
            alt={currentUser?.username || 'Your story'}
            size="lg"
            hasGoldCrown={currentUser?.hasGoldCrown}
            hasStory={!!myStory}
            isStorySeen={false}
            onClick={() => {
              if (myStory) {
                onOpenStory(myStory);
              } else {
                onCreateStory();
              }
            }}
          />
          {/* Add story plus button badge */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCreateStory();
            }}
            className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center border-2 border-white dark:border-black shadow-xs active:scale-90 transition-transform cursor-pointer"
            aria-label="Add to Story"
            title="Add to Story"
          >
            <Plus size={10} className="stroke-[3]" />
          </button>
        </div>
        <span className="text-[10px] font-normal tracking-tight text-neutral-600 dark:text-neutral-400 truncate w-full text-center">
          Your story
        </span>
      </div>

      {/* 2. Other Users' Stories */}
      {otherStories.map((story) => (
        <div
          key={story.id}
          onClick={() => onOpenStory(story)}
          className="flex flex-col items-center space-y-1 shrink-0 w-[56px] cursor-pointer group"
        >
          <div className="transform group-active:scale-95 transition-transform">
            <Avatar
              src={story.authorPhotoURL}
              alt={story.authorUsername}
              size="lg"
              hasGoldCrown={story.authorHasGoldCrown}
              hasStory={true}
              isStorySeen={false}
            />
          </div>
          <span className="text-[10px] font-normal tracking-tight text-neutral-800 dark:text-neutral-300 truncate w-full text-center">
            {story.authorUsername}
          </span>
        </div>
      ))}
    </div>
  );
};
