import React, { useState } from 'react';
import { Search } from 'lucide-react';
import { Post } from '../../types';

const EXPLORE_CATEGORIES = ['For You', 'Photography', 'Design', 'Architecture', 'Travel', 'Art', 'Portraits'];

interface ExploreGridProps {
  posts: Post[];
  onOpenPost: (post: Post) => void;
  onOpenSearch: () => void;
  onCategorySelect?: (cat: string) => void;
}

export const ExploreGrid: React.FC<ExploreGridProps> = ({
  posts,
  onOpenPost,
  onOpenSearch,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('For You');

  const safePosts = posts || [];

  // Filter posts based on category
  const filteredPosts = selectedCategory === 'For You'
    ? safePosts
    : safePosts.filter(p => 
        p && (
          p.caption?.toLowerCase().includes(selectedCategory.toLowerCase()) ||
          p.hashtags?.some(h => h.toLowerCase().includes(selectedCategory.toLowerCase()))
        )
      );

  const displayPosts = (filteredPosts && filteredPosts.length > 0) ? filteredPosts : safePosts;

  return (
    <div className="w-full flex-1 flex flex-col overflow-y-auto no-scrollbar bg-white dark:bg-black select-none">
      {/* 1. Top Search Bar */}
      <div className="p-3 pb-2 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20">
        <div
          onClick={onOpenSearch}
          className="w-full h-9 px-3.5 bg-neutral-100 dark:bg-neutral-900 rounded-xl flex items-center space-x-2.5 text-neutral-500 dark:text-neutral-400 cursor-pointer active:scale-99 transition-transform border border-transparent dark:border-neutral-800"
        >
          <Search size={16} />
          <span className="text-xs font-normal">Search photos, accounts, #hashtags...</span>
        </div>
      </div>

      {/* 2. Horizontal Category Pills */}
      <div className="px-3 pb-2.5 overflow-x-auto no-scrollbar flex items-center space-x-2 shrink-0">
        {(EXPLORE_CATEGORIES || []).map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              selectedCategory === cat
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-black shadow-xs'
                : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* 3. Instagram-style 3-Column Staggered Explore Grid */}
      {displayPosts.length > 0 ? (
        <div className="grid grid-cols-3 gap-0.5 pb-16">
          {displayPosts.map((post, idx) => {
            const isExplicitlyFeatured = Boolean(post.featuredInExplore || (post as any).isFeatured);
            const isFeatured = isExplicitlyFeatured || (idx % 6 === 1);

            return (
              <div
                key={`explore-${post.id || 'idx'}-${idx}`}
                onClick={() => onOpenPost(post)}
                className={`relative overflow-hidden bg-neutral-100 dark:bg-neutral-900 cursor-pointer group ${
                  isFeatured ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'
                }`}
              >
                <img
                  src={post.imageUrl}
                  alt={post.caption || 'Explore item'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />

                {/* Hover/Touch subtle gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2 text-white">
                  <span className="text-[11px] font-semibold truncate drop-shadow-md">
                    @{post.authorUsername}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-neutral-400 space-y-2">
          <Search size={32} className="text-neutral-300 dark:text-neutral-700" />
          <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">No Posts in Explore</p>
          <p className="text-[11px] text-neutral-400 max-w-xs">
            When users register and publish photos, they will appear right here in real-time.
          </p>
        </div>
      )}
    </div>
  );
};
