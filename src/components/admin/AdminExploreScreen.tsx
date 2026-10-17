import React, { useState } from 'react';
import { 
  Sparkles, 
  Search, 
  Star, 
  Flame, 
  TrendingUp, 
  Check, 
  Layers, 
  Plus 
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';

export const AdminExploreScreen: React.FC = () => {
  const { posts, toggleFeaturedPost } = useAdmin();
  const [activeTab, setActiveTab] = useState<'featured' | 'all' | 'topics'>('featured');

  const featuredPosts = posts.filter(p => p.featuredInExplore || (p as any).isFeatured);

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/20 via-pink-500/10 to-purple-500/10 border border-amber-500/30 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-2xl bg-gradient-to-tr from-amber-500 to-pink-500 text-white shadow-md">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">Explore Feed Curation</h2>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Manage algorithm weights & featured spotlight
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
          { id: 'topics', label: '🔥 Trending Topics' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 pb-2 text-center border-b-2 transition-colors ${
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
        <div className="space-y-2">
          {[
            { tag: '#creator', posts: 1420, velocity: '+45%' },
            { tag: '#goldcrown', posts: 980, velocity: '+120%' },
            { tag: '#design', posts: 840, velocity: '+30%' },
            { tag: '#aesthetic', posts: 610, velocity: '+15%' },
            { tag: '#bangladesh', posts: 520, velocity: '+50%' },
          ].map(topic => (
            <div
              key={topic.tag}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center justify-between shadow-xs"
            >
              <div className="flex items-center space-x-2.5">
                <Flame size={16} className="text-amber-500" />
                <span className="font-bold text-xs">{topic.tag}</span>
              </div>
              <div className="flex items-center space-x-3 text-xs">
                <span className="text-neutral-400">{topic.posts} posts</span>
                <span className="text-emerald-500 font-bold">{topic.velocity}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {(activeTab === 'featured' ? featuredPosts : posts).map(post => (
            <div
              key={post.id}
              className="p-2.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2 flex flex-col justify-between"
            >
              <div className="aspect-square relative rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-800">
                <img
                  src={post.imageUrl}
                  alt={post.caption}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {(post.featuredInExplore || (post as any).isFeatured) && (
                  <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-black text-[9px] font-bold shadow-xs">
                    FEATURED
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-bold truncate">@{post.authorUsername}</span>
                <button
                  onClick={() => toggleFeaturedPost(post.id)}
                  className={`p-1.5 rounded-xl border text-[10px] font-bold active:scale-95 transition-all ${
                    (post.featuredInExplore || (post as any).isFeatured)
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
