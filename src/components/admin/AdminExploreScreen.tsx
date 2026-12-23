import React, { useMemo, useState } from 'react';
import { Sparkles, Star, Flame } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

export const AdminExploreScreen: React.FC = () => {
  const { posts, toggleFeaturedPost } = useAdmin();
  const [activeTab, setActiveTab] = useState<'featured' | 'all' | 'topics'>('featured');

  const featuredPosts = posts.filter((p) => (p as any).featuredInExplore || (p as any).isFeatured);

  const trendingTopics = useMemo(() => {
    const tagMap = new Map<string, { posts: number; engagement: number }>();
    posts.forEach((post) => {
      const foundTags = new Set<string>();
      if (Array.isArray(post.hashtags)) {
        post.hashtags.forEach((t) => {
          const normalized = t.trim().toLowerCase().replace(/^#/, '');
          if (normalized) foundTags.add(`#${normalized}`);
        });
      }
      if (typeof post.caption === 'string') {
        const matches = post.caption.match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g) || [];
        matches.forEach((m) => foundTags.add(m.toLowerCase()));
      }

      const postEngagement = (post.likesCount || 0) + (post.commentsCount || 0) * 2;
      foundTags.forEach((tag) => {
        const cur = tagMap.get(tag) || { posts: 0, engagement: 0 };
        tagMap.set(tag, {
          posts: cur.posts + 1,
          engagement: cur.engagement + postEngagement,
        });
      });
    });

    return Array.from(tagMap.entries())
      .map(([tag, data]) => ({
        tag,
        posts: data.posts,
        engagement: data.engagement,
      }))
      .sort((a, b) => b.posts - a.posts || b.engagement - a.engagement)
      .slice(0, 15);
  }, [posts]);

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-3xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-black shadow-md">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">Explore Feed Curation</h2>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Manage featured spotlight &amp; live trending tags
              </span>
            </div>
          </div>
          <span className="text-lg font-black text-amber-500">{featuredPosts.length}</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-neutral-100 dark:border-neutral-800 text-xs font-bold">
        {[
          { id: 'featured', label: `⭐ Featured (${featuredPosts.length})` },
          { id: 'all', label: `All Posts (${posts.length})` },
          { id: 'topics', label: `🔥 Trending Topics (${trendingTopics.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 pb-2 text-center border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-amber-500 text-amber-500'
                : 'border-transparent text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'topics' ? (
        trendingTopics.length === 0 ? (
          <div className="p-6 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-center text-xs text-neutral-400">
            No hashtags found across published posts yet.
          </div>
        ) : (
          <div className="space-y-2">
            {trendingTopics.map((topic) => (
              <div
                key={topic.tag}
                className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between shadow-xs"
              >
                <div className="flex items-center space-x-2.5">
                  <Flame size={16} className="text-amber-500" />
                  <span className="font-bold text-xs">{topic.tag}</span>
                </div>
                <div className="flex items-center space-x-3 text-xs">
                  <span className="text-neutral-400">
                    {topic.posts} {topic.posts === 1 ? 'post' : 'posts'}
                  </span>
                  <span className="text-emerald-500 font-bold">{topic.engagement} eng</span>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {(activeTab === 'featured' ? featuredPosts : posts).map((post) => (
            <div
              key={post.id}
              className="p-2.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2 flex flex-col justify-between"
            >
              <div className="aspect-square relative rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
                {(post.coverImageUrl || post.imageUrl) ? (
                  <img
                    src={post.coverImageUrl || post.imageUrl}
                    alt={post.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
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
                  <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                )}
                {((post as any).featuredInExplore || (post as any).isFeatured) && (
                  <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-black text-[9px] font-bold shadow-xs">
                    FEATURED
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold truncate">@{post.authorUsername}</span>
                <button
                  type="button"
                  onClick={() => toggleFeaturedPost(post.id)}
                  className={`p-1.5 rounded-xl border text-[10px] font-bold active:scale-95 transition-all cursor-pointer ${
                    ((post as any).featuredInExplore || (post as any).isFeatured)
                      ? 'bg-amber-500 text-black border-amber-500'
                      : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  <Star size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
