import React from 'react';
import { Plus } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { Story, UserProfile } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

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
  const { currentUser, allAccounts } = useAuth();

  // Filter active (non-expired) stories: created within last 24 hours or expiresAt > now
  const activeStories = React.useMemo(() => {
    const now = Date.now();
    return (stories || []).filter(s => {
      if (!s) return false;
      const createdTime = s.createdAt ? parseFirestoreDate(s.createdAt, 0).getTime() : 0;
      const expiresTime = s.expiresAt ? parseFirestoreDate(s.expiresAt, createdTime + 86400000).getTime() : createdTime + 86400000;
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
    <div className="w-full py-2 px-2.5 border-b border-neutral-100 dark:border-neutral-900 overflow-x-auto no-scrollbar flex items-center space-x-2 bg-white dark:bg-black select-none shrink-0">
      {/* 1. Current User's Story Item */}
      <div className="flex flex-col items-center space-y-0.5 shrink-0 w-[58px]">
        <div className="relative overflow-visible">
          <Avatar
            src={currentUser?.photoURL}
            alt={currentUser?.username || 'Your story'}
            size="lg"
            hasGoldCrown={currentUser?.hasGoldCrown}
            hologramRingStyle={currentUser?.hologramRingStyle}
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
            className="absolute bottom-0.5 right-0.5 z-30 w-3.5 h-3.5 rounded-full bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black flex items-center justify-center border-[1.5px] border-white dark:border-black shadow-xs active:scale-90 transition-transform cursor-pointer"
            aria-label="Add to Story"
            title="Add to Story"
          >
            <Plus size={9} className="stroke-[3]" />
          </button>
        </div>
        <span className="text-[9.5px] font-normal tracking-tight text-neutral-600 dark:text-neutral-400 truncate w-full text-center">
          Your story
        </span>
      </div>

      {/* 2. Other Users' Stories */}
      {otherStories.map((story) => {
        const liveAuthor = allAccounts.find(u => u.uid === story.authorId);
        return (
          <div
            key={story.id}
            onClick={() => onOpenStory(story)}
            className="flex flex-col items-center space-y-0.5 shrink-0 w-[58px] cursor-pointer group"
          >
            <div className="transform group-active:scale-95 transition-transform overflow-visible">
              <Avatar
                src={liveAuthor?.photoURL || story.authorPhotoURL}
                alt={liveAuthor?.username || story.authorUsername}
                size="lg"
                hasGoldCrown={liveAuthor?.hasGoldCrown ?? story.authorHasGoldCrown}
                hologramRingStyle={liveAuthor?.hologramRingStyle}
                hasStory={true}
                isStorySeen={false}
              />
            </div>
            <span className="text-[9.5px] font-normal tracking-tight text-neutral-800 dark:text-neutral-300 truncate w-full text-center">
              {liveAuthor?.username || story.authorUsername}
            </span>
          </div>
        );
      })}
    </div>
  );
};
