import React, { useMemo, useState } from 'react';
import { Crown, ArrowUpRight } from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { parseFirestoreDate } from '../../utils/firestoreUtils';

export const AdminAnalyticsScreen: React.FC = () => {
  const { users, posts, stories, comments } = useAdmin();
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d' | 'all'>('7d');

  const analytics = useMemo(() => {
    const now = Date.now();
    const windowMs =
      timeRange === '24h'
        ? 24 * 60 * 60 * 1000
        : timeRange === '7d'
        ? 7 * 24 * 60 * 60 * 1000
        : timeRange === '30d'
        ? 30 * 24 * 60 * 60 * 1000
        : null;

    const cutoff = windowMs ? now - windowMs : 0;
    const prevCutoff = windowMs ? now - windowMs * 2 : 0;

    const inWindow = (dateVal: any) => {
      if (!windowMs) return true;
      const ms = parseFirestoreDate(dateVal).getTime();
      return ms >= cutoff;
    };

    const inPrevWindow = (dateVal: any) => {
      if (!windowMs) return false;
      const ms = parseFirestoreDate(dateVal).getTime();
      return ms >= prevCutoff && ms < cutoff;
    };

    const filteredUsers = (users || []).filter((u) => inWindow(u.createdAt));
    const prevUsersCount = (users || []).filter((u) => inPrevWindow(u.createdAt)).length;
    const filteredPosts = (posts || []).filter((p) => inWindow(p.createdAt));
    const filteredStories = (stories || []).filter((s) => inWindow(s.createdAt));
    const filteredComments = (comments || []).filter((c) => inWindow(c.createdAt));

    const totalLikes = filteredPosts.reduce((sum, p) => sum + Math.max(0, p.likesCount || 0), 0);
    const totalPosts = filteredPosts.length;
    const totalStories = filteredStories.length;
    const totalComments = filteredComments.length;
    const totalUsers = timeRange === 'all' ? (users || []).length : filteredUsers.length;
    const activeUsers = (users || []).filter((u) => u.accountStatus === 'active').length;

    let userGrowthPct: string;
    if (!windowMs) {
      const activeRatio = (users || []).length > 0 ? Math.round((activeUsers / users.length) * 100) : 0;
      userGrowthPct = `${activeRatio}% active`;
    } else if (prevUsersCount === 0) {
      userGrowthPct = filteredUsers.length > 0 ? `+${filteredUsers.length} new` : '0%';
    } else {
      const pct = (((filteredUsers.length - prevUsersCount) / prevUsersCount) * 100).toFixed(1);
      userGrowthPct = `${Number(pct) >= 0 ? '+' : ''}${pct}%`;
    }

    const avgLikesPerPost = totalPosts > 0 ? (totalLikes / totalPosts).toFixed(1) : '0.0';
    const engagedPosts = filteredPosts.filter((p) => (p.likesCount || 0) + (p.commentsCount || 0) > 0).length;
    const engagementPct = totalPosts > 0 ? Math.round((engagedPosts / totalPosts) * 100) : 0;

    const activityTotal = Math.max(1, totalLikes + totalPosts + totalStories + totalComments);
    const likesPct = Math.round((totalLikes / activityTotal) * 100);
    const postsPct = Math.round((totalPosts / activityTotal) * 100);
    const storiesPct = Math.round((totalStories / activityTotal) * 100);
    const commentsPct = Math.max(0, 100 - likesPct - postsPct - storiesPct);

    return {
      totalUsers,
      activeUsers,
      totalPosts,
      totalStories,
      totalComments,
      totalLikes,
      userGrowthPct,
      avgLikesPerPost,
      engagementPct,
      likesPct,
      postsPct,
      storiesPct,
      commentsPct,
    };
  }, [users, posts, stories, comments, timeRange]);

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Time Filter */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
          Platform Growth &amp; Analytics
        </span>
        <div className="flex items-center space-x-1 bg-neutral-100 dark:bg-neutral-800 p-1 rounded-xl text-xs font-bold">
          {(['24h', '7d', '30d', 'all'] as const).map((range) => (
            <button
              key={range}
              type="button"
              onClick={() => setTimeRange(range)}
              className={`px-2.5 py-1 rounded-lg uppercase text-[10px] transition-all cursor-pointer ${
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
              {analytics.userGrowthPct} <ArrowUpRight size={12} />
            </span>
          </div>
          <span className="text-xl font-extrabold block">{analytics.totalUsers}</span>
          <span className="text-[10px] text-neutral-400">
            {timeRange === 'all' ? `${analytics.activeUsers} active accounts` : `New in ${timeRange}`}
          </span>
        </div>

        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-1">
          <div className="flex items-center justify-between text-neutral-400">
            <span className="text-[11px] font-bold">Engagement Rate</span>
            <span className="text-emerald-500 text-xs font-bold flex items-center">
              {analytics.engagementPct}% <ArrowUpRight size={12} />
            </span>
          </div>
          <span className="text-xl font-extrabold block">{analytics.avgLikesPerPost}</span>
          <span className="text-[10px] text-neutral-400">Avg likes / post ({timeRange})</span>
        </div>
      </div>

      {/* Growth Breakdown Bar */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider block">
          Platform Activity Distribution ({timeRange.toUpperCase()})
        </span>

        <div className="h-3 w-full rounded-full bg-neutral-100 dark:bg-neutral-900 flex overflow-hidden">
          <div style={{ width: `${analytics.likesPct}%` }} className="bg-amber-500 h-full transition-all" title="Likes" />
          <div style={{ width: `${analytics.postsPct}%` }} className="bg-neutral-950 dark:bg-white h-full transition-all" title="Posts" />
          <div style={{ width: `${analytics.storiesPct}%` }} className="bg-neutral-500 h-full transition-all" title="Stories" />
          <div style={{ width: `${analytics.commentsPct}%` }} className="bg-neutral-300 dark:bg-neutral-700 h-full transition-all" title="Comments" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-neutral-500">Likes:</span>
            <span className="font-bold">{analytics.totalLikes}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-950 dark:bg-white" />
            <span className="text-neutral-500">Posts:</span>
            <span className="font-bold">{analytics.totalPosts}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-500" />
            <span className="text-neutral-500">Stories:</span>
            <span className="font-bold">{analytics.totalStories}</span>
          </div>
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-300 dark:bg-neutral-700" />
            <span className="text-neutral-500">Comments:</span>
            <span className="font-bold">{analytics.totalComments}</span>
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
