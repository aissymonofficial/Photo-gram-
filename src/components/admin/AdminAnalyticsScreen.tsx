import React, { useState } from 'react';
import { 
  TrendingUp, 
  Users, 
  Heart, 
  MessageCircle, 
  Radio, 
  Crown, 
  Activity,
  ArrowUpRight,
  Sparkles
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

export const AdminAnalyticsScreen: React.FC = () => {
  const { getStats, users, posts, stories, comments } = useAdmin();
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d' | 'all'>('7d');
  const stats = getStats();

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Time Filter */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
          Platform Growth & Analytics
        </span>
        <div className="flex items-center space-x-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl text-xs font-bold">
          {(['24h', '7d', '30d', 'all'] as const).map(range => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-2.5 py-1 rounded-lg uppercase text-[10px] transition-all ${
                timeRange === range
                  ? 'bg-amber-500 text-black shadow-xs'
                  : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {range}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[11px] font-bold">User Velocity</span>
            <span className="text-emerald-500 text-xs font-bold flex items-center">
              +18.4% <ArrowUpRight size={12} />
            </span>
          </div>
          <span className="text-xl font-extrabold block">{stats.totalUsers}</span>
          <span className="text-[10px] text-neutral-400">Active accounts</span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[11px] font-bold">Engagement Rate</span>
            <span className="text-emerald-500 text-xs font-bold flex items-center">
              84.2% <ArrowUpRight size={12} />
            </span>
          </div>
          <span className="text-xl font-extrabold block">{(stats.totalLikes / Math.max(1, stats.totalPosts)).toFixed(1)}</span>
          <span className="text-[10px] text-neutral-400">Avg likes / post</span>
        </div>
      </div>

      {/* Growth Breakdown Bar */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider block">
          Platform Activity Distribution
        </span>

        <div className="h-3 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 flex overflow-hidden">
          <div style={{ width: '45%' }} className="bg-amber-500 h-full" title="Likes" />
          <div style={{ width: '25%' }} className="bg-sky-500 h-full" title="Posts" />
          <div style={{ width: '20%' }} className="bg-purple-500 h-full" title="Stories" />
          <div style={{ width: '10%' }} className="bg-pink-500 h-full" title="Comments" />
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs pt-1">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-neutral-500">Likes:</span>
            <span className="font-bold">{stats.totalLikes}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
            <span className="text-neutral-500">Posts:</span>
            <span className="font-bold">{stats.totalPosts}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
            <span className="text-neutral-500">Stories:</span>
            <span className="font-bold">{stats.totalStories}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
            <span className="text-neutral-500">Comments:</span>
            <span className="font-bold">{stats.totalComments}</span>
          </div>
        </div>
      </div>

      {/* Top Creators Ranking */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider block">
            Top Performing Creators
          </span>
          <Crown size={15} className="text-amber-500" />
        </div>

        <div className="space-y-2.5">
          {[...(users || [])]
            .sort((a, b) => (b.followersCount || 0) - (a.followersCount || 0))
            .slice(0, 4)
            .map((creator, idx) => (
              <div key={creator.uid} className="flex items-center justify-between text-xs">
                <div className="flex items-center space-x-2.5">
                  <span className="font-bold text-neutral-400 w-4 text-center">#{idx + 1}</span>
                  <span className="font-bold truncate">@{creator.username}</span>
                </div>
                <span className="font-semibold text-neutral-500">
                  {creator.followersCount?.toLocaleString() || 0} followers
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
