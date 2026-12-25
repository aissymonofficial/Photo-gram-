import React, { useState, useEffect, useMemo } from 'react';
import { Search, Play, Layers, X } from 'lucide-react';
import { Post } from '../../types';

const EXPLORE_CATEGORIES = ['For You', 'Reels', 'Photography', 'Design', 'Architecture', 'Travel', 'Art'];

interface ExploreGridProps {
  posts: Post[];
  onOpenPost: (post: Post) => void;
  onOpenSearch: () => void;
  onCategorySelect?: (cat: string) => void;
  selectedTag?: string | null;
  onClearTag?: () => void;
}

export const ExploreGrid: React.FC<ExploreGridProps> = ({
  posts,
  onOpenPost,
  onOpenSearch,
  selectedTag,
  onClearTag,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('For You');

  useEffect(() => {
    if (selectedTag && selectedTag.trim()) {
      const normalized = `#${selectedTag.trim().replace(/^#/, '')}`;
      setSelectedCategory(normalized);
    }
  }, [selectedTag]);

  const categories = useMemo(() => {
    if (
      selectedCategory !== 'For You' &&
      !EXPLORE_CATEGORIES.some((c) => c.toLowerCase() === selectedCategory.toLowerCase())
    ) {
      return ['For You', selectedCategory, ...EXPLORE_CATEGORIES.slice(1)];
    }
    return EXPLORE_CATEGORIES;
  }, [selectedCategory]);

  const safePosts = (posts || []).filter(
    (p) =>
      p &&
      !p.isArchived &&
      p.deletionStatus !== 'deleted' &&
      (p as any).deletion_status !== 'deleted' &&
      p.audience !== 'private' &&
      p.privacyStatus !== 'private'
  );

  const normalizedTerm = selectedCategory.replace(/^#/, '').toLowerCase();

  const filteredPosts =
    selectedCategory === 'For You'
      ? safePosts
      : selectedCategory === 'Reels'
      ? safePosts.filter((p) => p && (p.isReel || p.mediaType === 'video' || Boolean(p.videoUrl)))
      : safePosts.filter(
          (p) =>
            p &&
            (p.caption?.toLowerCase().includes(normalizedTerm) ||
              p.title?.toLowerCase().includes(normalizedTerm) ||
              p.location?.toLowerCase().includes(normalizedTerm) ||
              p.hashtags?.some((h) => h.replace(/^#/, '').toLowerCase().includes(normalizedTerm)))
        );

  const displayPosts = selectedCategory === 'For You' ? safePosts : filteredPosts;

  const handleSelectCat = (cat: string) => {
    setSelectedCategory(cat);
    if (cat === 'For You' || EXPLORE_CATEGORIES.includes(cat)) {
      onClearTag?.();
    }
  };

  return (
    <div className="w-full flex-1 flex flex-col overflow-y-auto no-scrollbar bg-white dark:bg-black select-none">
      {/* 1. Top Search Bar */}
      <div className="px-2.5 pt-2.5 pb-1.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20">
        <div
          onClick={onOpenSearch}
          className="w-full h-8.5 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-lg flex items-center space-x-2 text-neutral-500 dark:text-neutral-400 cursor-pointer active:scale-99 transition-transform border border-transparent dark:border-neutral-800"
        >
          <Search size={14} />
          <span className="text-[11.5px] font-normal">Search photos, reels, accounts, #hashtags...</span>
        </div>
      </div>

      {/* 2. Horizontal Category Buttons */}
      <div className="px-2.5 pb-1.5 overflow-x-auto no-scrollbar flex items-center space-x-1.5 shrink-0">
        {categories.map((cat) => {
          const isCustomTag = cat.startsWith('#') && !EXPLORE_CATEGORIES.includes(cat);
          return (
            <button
              key={cat}
              onClick={() => handleSelectCat(cat)}
              className={`min-h-[28px] px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold whitespace-nowrap transition-all flex items-center space-x-1 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-black'
                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
              }`}
            >
              <span>{cat}</span>
              {isCustomTag && selectedCategory === cat && (
                <X
                  size={12}
                  className="ml-0.5 opacity-80"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectCat('For You');
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Instagram-style 3-Column Explore Grid */}
      {displayPosts.length > 0 ? (
        <div className="grid grid-cols-3 gap-0.5 pb-16">
          {displayPosts.map((post, idx) => {
            const isExplicitlyFeatured = Boolean((post as any).featuredInExplore || (post as any).isFeatured);
            const isFeatured = isExplicitlyFeatured || idx % 6 === 1;
            const isVideo = Boolean(post.isReel || post.mediaType === 'video' || post.videoUrl);
            const isCarousel = (post.mediaItems?.length || 0) > 1;
            const thumbSrc = post.coverImageUrl || post.imageUrl;

            return (
              <div
                key={`explore-${post.id || 'idx'}-${idx}`}
                onClick={() => onOpenPost(post)}
                className={`relative overflow-hidden bg-neutral-100 dark:bg-neutral-900 cursor-pointer group ${
                  isFeatured ? 'col-span-2 row-span-2 aspect-square' : 'aspect-square'
                }`}
              >
                {thumbSrc ? (
                  <img
                    src={thumbSrc}
                    alt={post.caption || 'Explore item'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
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
                  <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                )}

                {isVideo && (
                  <span className="absolute top-2 right-2 p-1 rounded-full bg-black/55 text-white backdrop-blur-xs">
                    <Play size={12} className="fill-white" />
                  </span>
                )}

                {!isVideo && isCarousel && (
                  <span className="absolute top-2 right-2 p-1 rounded-full bg-black/55 text-white backdrop-blur-xs">
                    <Layers size={12} />
                  </span>
                )}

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
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-neutral-400 space-y-2.5">
          <Search size={32} className="text-neutral-300 dark:text-neutral-700" />
          <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
            {selectedCategory === 'For You'
              ? 'No Posts in Explore'
              : `No Posts in ${selectedCategory}`}
          </p>
          <p className="text-[11px] text-neutral-400 max-w-xs">
            {selectedCategory === 'For You'
              ? 'When users register and publish photos or reels, they will appear right here in real-time.'
              : `No posts or #hashtags match "${selectedCategory}" yet.`}
          </p>
          {selectedCategory !== 'For You' && (
            <button
              type="button"
              onClick={() => handleSelectCat('For You')}
              className="px-3.5 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-semibold cursor-pointer active:scale-95 transition-transform"
            >
              Show All (For You)
            </button>
          )}
        </div>
      )}
    </div>
  );
};
