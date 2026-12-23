import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, X, ArrowLeft, Hash, Clock, Trash2, Users, UserCheck, UserPlus, Sparkles } from 'lucide-react';
import { UserProfile, Post } from '../../types';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { useAuth } from '../../context/AuthContext';
import { formatPostLikes } from '../../utils/metricUtils';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectUser: (user: UserProfile) => void;
  onSelectTag: (tag: string) => void;
  posts?: Post[];
}

interface RecentSearchItem {
  id: string;
  type: 'user' | 'tag';
  user?: UserProfile;
  tag?: string;
  timestamp: number;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onSelectUser,
  onSelectTag,
  posts = [],
}) => {
  const { allAccounts, currentUser, searchUsersByUsername, followingIds, toggleFollow } = useAuth();
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'top' | 'accounts' | 'tags'>('top');
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState<UserProfile[]>([]);

  // Local storage for recent searches
  const [recentItems, setRecentItems] = useState<RecentSearchItem[]>(() => {
    try {
      const saved = localStorage.getItem('aissymon_recent_searches_v2');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {}
    return [
      { id: 'tag-photography', type: 'tag', tag: 'photography', timestamp: Date.now() - 300000 },
      { id: 'tag-cinematic', type: 'tag', tag: 'cinematic', timestamp: Date.now() - 600000 },
      { id: 'tag-street', type: 'tag', tag: 'street', timestamp: Date.now() - 900000 },
    ];
  });

  const saveRecentItems = (items: RecentSearchItem[]) => {
    setRecentItems(items);
    try {
      localStorage.setItem('aissymon_recent_searches_v2', JSON.stringify(items));
    } catch (e) {}
  };

  const cleanQuery = query.trim().toLowerCase().replace(/^@/, '');

  // Debounced real-time Firestore search fallback
  useEffect(() => {
    if (!cleanQuery) {
      setRemoteUsers([]);
      setIsSearchingRemote(false);
      return;
    }

    setIsSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const found = await searchUsersByUsername(cleanQuery);
        setRemoteUsers(found);
      } catch (e) {
        console.warn('Search query error:', e);
      } finally {
        setIsSearchingRemote(false);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [cleanQuery, searchUsersByUsername]);

  // Combine and deduplicate users: local allAccounts + remote results
  const matchingUsers = useMemo(() => {
    if (!cleanQuery) return [];

    const map = new Map<string, UserProfile>();

    // 1. Local matching accounts
    allAccounts.forEach(u => {
      const uName = (u.username || '').toLowerCase();
      const dName = (u.displayName || '').toLowerCase();
      if (uName.includes(cleanQuery) || dName.includes(cleanQuery)) {
        map.set(u.uid, u);
      }
    });

    // 2. Remote matching accounts from Firestore
    remoteUsers.forEach(u => {
      if (u && u.uid) {
        map.set(u.uid, u);
      }
    });

    // Sort: Exact username matches first, then prefix matches, then follower count
    return Array.from(map.values()).sort((a, b) => {
      const aName = (a.username || '').toLowerCase();
      const bName = (b.username || '').toLowerCase();
      if (aName === cleanQuery && bName !== cleanQuery) return -1;
      if (bName === cleanQuery && aName !== cleanQuery) return 1;
      if (aName.startsWith(cleanQuery) && !bName.startsWith(cleanQuery)) return -1;
      if (!aName.startsWith(cleanQuery) && bName.startsWith(cleanQuery)) return 1;
      return (b.followersCount || 0) - (a.followersCount || 0);
    });
  }, [cleanQuery, allAccounts, remoteUsers]);

  const sampleTags = useMemo(() => {
    const tagMap = new Map<string, { tag: string; count: number; subtitle?: string }>();

    posts.forEach(p => {
      if (
        !p ||
        p.isArchived ||
        p.deletionStatus === 'deleted' ||
        (p as any).deletion_status === 'deleted' ||
        p.audience === 'private' ||
        p.privacyStatus === 'private'
      ) return;
      const seenInPost = new Set<string>();
      (p.hashtags || []).forEach(raw => {
        const clean = raw.replace(/^#/, '').trim();
        if (clean) seenInPost.add(clean);
      });
      const captionMatches = (p.caption || '').match(/#([a-zA-Z0-9_\u0980-\u09FF]+)/g) || [];
      captionMatches.forEach(m => {
        const clean = m.slice(1).trim();
        if (clean) seenInPost.add(clean);
      });
      seenInPost.forEach(clean => {
        const key = clean.toLowerCase();
        const existing = tagMap.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          tagMap.set(key, { tag: clean, count: 1 });
        }
      });
    });

    const defaultTags = [
      { tag: 'SocialCity', subtitle: 'Featured community' },
      { tag: 'Photography', subtitle: 'Artistic showcase' },
      { tag: 'StreetStyle', subtitle: 'Urban culture' },
      { tag: 'Cinematic', subtitle: 'Moody frames' },
      { tag: 'Portraits', subtitle: 'Faces of vision' },
      { tag: 'Design', subtitle: 'Creative visual craft' },
      { tag: 'Travel', subtitle: 'Places & stories' },
    ];

    defaultTags.forEach(d => {
      const key = d.tag.toLowerCase();
      if (!tagMap.has(key)) {
        tagMap.set(key, { tag: d.tag, count: 0, subtitle: d.subtitle });
      }
    });

    const allTags = Array.from(tagMap.values())
      .sort((a, b) => b.count - a.count)
      .map(t => ({
        tag: t.tag,
        postsCount: t.count > 0 ? `${formatPostLikes(t.count)} ${t.count === 1 ? 'post' : 'posts'}` : t.subtitle || 'Explore topic',
      }));

    const tagFilterQuery = cleanQuery.replace(/^#/, '');
    if (!tagFilterQuery) return allTags;

    const matching = allTags.filter(t => t.tag.toLowerCase().includes(tagFilterQuery));
    if (tagFilterQuery && !matching.some(t => t.tag.toLowerCase() === tagFilterQuery)) {
      matching.unshift({ tag: tagFilterQuery, postsCount: 'Search hashtag in Explore' });
    }
    return matching;
  }, [cleanQuery, posts]);

  if (!isOpen) return null;

  const handleUserClick = (user: UserProfile) => {
    // Add to recent searches
    const updated = [
      {
        id: `user-${user.uid}`,
        type: 'user' as const,
        user,
        timestamp: Date.now(),
      },
      ...recentItems.filter(item => item.user?.uid !== user.uid),
    ].slice(0, 15);
    saveRecentItems(updated);

    onSelectUser(user);
    onClose();
  };

  const handleTagClick = (tag: string) => {
    const updated = [
      {
        id: `tag-${tag}`,
        type: 'tag' as const,
        tag,
        timestamp: Date.now(),
      },
      ...recentItems.filter(item => item.tag !== tag),
    ].slice(0, 15);
    saveRecentItems(updated);

    onSelectTag(tag);
    onClose();
  };

  const removeRecent = (id: string) => {
    saveRecentItems(recentItems.filter(i => i.id !== id));
  };

  const clearAllRecents = () => {
    saveRecentItems([]);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center md:p-4 select-none">
        <div className="w-full h-[100dvh] md:h-[85dvh] md:max-w-[560px] md:rounded-3xl md:border md:border-neutral-200 dark:md:border-neutral-800 bg-white dark:bg-black flex flex-col overflow-hidden shadow-2xl">
        {/* Top Search Header */}
        <div className="p-2.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center space-x-1.5 shrink-0">
          <button
            onClick={onClose}
            className="p-1 rounded-full text-neutral-800 dark:text-neutral-200 active:scale-90 transition-transform cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="flex-1 h-8.5 px-3 bg-neutral-100 dark:bg-neutral-900 rounded-xl flex items-center space-x-2 border border-transparent focus-within:border-neutral-400 dark:focus-within:border-neutral-700 transition-colors">
            <Search size={15} className="text-neutral-500 shrink-0" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search username, @handle, accounts, #tags..."
              className="w-full bg-transparent text-xs text-neutral-900 dark:text-white placeholder-neutral-500 focus:outline-hidden"
            />
            {isSearchingRemote && (
              <span className="w-3 h-3 border-2 border-neutral-950 dark:border-white border-t-transparent rounded-full animate-spin shrink-0" />
            )}
            {query && (
              <button
                onClick={() => setQuery('')}
                className="p-0.5 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Tab Filters */}
        <div className="px-4 py-2 flex items-center space-x-6 border-b border-neutral-100 dark:border-neutral-900 text-xs font-semibold shrink-0">
          {(['top', 'accounts', 'tags'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-1.5 capitalize transition-colors relative ${
                activeTab === tab
                  ? 'text-neutral-900 dark:text-white font-bold'
                  : 'text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200'
              }`}
            >
              {tab === 'accounts' ? `Accounts (${matchingUsers.length})` : tab}
              {activeTab === tab && (
                <motion.div
                  layoutId="searchTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-neutral-900 dark:bg-white rounded-full"
                />
              )}
            </button>
          ))}
        </div>

        {/* Search Results / Recents Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-4">
          {!query ? (
            /* Recents View */
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  Recent Searches
                </span>
                {recentItems.length > 0 && (
                  <button
                    onClick={clearAllRecents}
                    className="text-[11px] font-bold text-neutral-950 dark:text-white hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {recentItems.length === 0 ? (
                <div className="text-center py-12 text-neutral-400 text-xs space-y-2">
                  <Search size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
                  <p className="font-semibold text-neutral-600 dark:text-neutral-300">No Recent Searches</p>
                  <p className="text-[11px] text-neutral-400">
                    Search for creators by @username to view their profiles and visual stories.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {recentItems.map(item => {
                    if (item.type === 'user' && item.user) {
                      const u = item.user;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer group transition-colors"
                          onClick={() => handleUserClick(u)}
                        >
                          <div className="flex items-center space-x-3 min-w-0">
                            <Avatar
                              src={u.photoURL}
                              size="md"
                              alt={u.username}
                              hasGoldCrown={u.hasGoldCrown}
                              hologramRingStyle={u.hologramRingStyle}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center space-x-1">
                                <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                  @{u.username}
                                </span>
                                {u.isVerified && <VerifiedBadge size={12} />}
                                {u.hasGoldCrown && <GoldCrownBadge size={12} />}
                              </div>
                              <p className="text-[10px] text-neutral-400 truncate">
                                {u.displayName}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              removeRecent(item.id);
                            }}
                            className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      );
                    }

                    if (item.type === 'tag' && item.tag) {
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer"
                          onClick={() => handleTagClick(item.tag!)}
                        >
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-500">
                              <Hash size={15} />
                            </div>
                            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                              #{item.tag}
                            </span>
                          </div>
                          <button
                            onClick={e => {
                              e.stopPropagation();
                              removeRecent(item.id);
                            }}
                            className="p-1 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      );
                    }

                    return null;
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Active Search Results */
            <div className="space-y-4">
              {/* Accounts Section */}
              {(activeTab === 'top' || activeTab === 'accounts') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Accounts ({matchingUsers.length})
                    </span>
                  </div>

                  {matchingUsers.length > 0 ? (
                    <div className="space-y-1.5">
                      {matchingUsers.map(user => {
                        const isSelf = currentUser?.uid === user.uid;
                        const isFollowing = followingIds.includes(user.uid);

                        return (
                          <div
                            key={user.uid}
                            onClick={() => handleUserClick(user)}
                            className="flex items-center justify-between p-2.5 rounded-2xl bg-neutral-50/50 dark:bg-neutral-900/40 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 border border-neutral-100 dark:border-neutral-800/60 cursor-pointer transition-all active:scale-[0.99]"
                          >
                            <div className="flex items-center space-x-3 min-w-0">
                              <Avatar
                                src={user.photoURL}
                                size="md"
                                alt={user.username}
                                hasGoldCrown={user.hasGoldCrown}
                                hologramRingStyle={user.hologramRingStyle}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center space-x-1">
                                  <span className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                                    @{user.username}
                                  </span>
                                  {user.isVerified && <VerifiedBadge size={12} />}
                                  {user.hasGoldCrown && <GoldCrownBadge size={12} />}
                                  {isSelf && (
                                    <span className="px-1.5 py-0.2 rounded-full bg-neutral-200 dark:bg-neutral-800 text-[9px] font-semibold text-neutral-600 dark:text-neutral-400">
                                      You
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                                  {user.displayName}
                                </p>
                                <p className="text-[10px] text-neutral-400 truncate tabular-nums">
                                  {(() => {
                                    const livePostCount = posts.filter(p => p && p.authorId === user.uid && !p.isArchived).length;
                                    const displayPosts = Math.max(livePostCount, 0);
                                    return `${formatPostLikes(user.followersCount || 0)} followers${displayPosts > 0 ? ` • ${formatPostLikes(displayPosts)} posts` : ''}`;
                                  })()}
                                </p>
                              </div>
                            </div>

                            {/* Action Button: Follow/Following or View */}
                            {!isSelf ? (
                              <button
                                onClick={e => {
                                  e.stopPropagation();
                                  toggleFollow(user.uid);
                                }}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ml-2 ${
                                  isFollowing
                                    ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white hover:bg-neutral-300 dark:hover:bg-neutral-700'
                                    : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black shadow-xs'
                                }`}
                              >
                                {isFollowing ? (
                                  <span className="flex items-center space-x-1">
                                    <UserCheck size={12} />
                                    <span>Following</span>
                                  </span>
                                ) : (
                                  <span className="flex items-center space-x-1">
                                    <UserPlus size={12} />
                                    <span>Follow</span>
                                  </span>
                                )}
                              </button>
                            ) : (
                              <span className="text-[10px] font-semibold text-neutral-950 dark:text-white px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                                Profile
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    activeTab === 'accounts' && (
                      <div className="text-center py-10 text-neutral-400 text-xs space-y-2">
                        <Users size={28} className="mx-auto text-neutral-300 dark:text-neutral-700" />
                        <p className="font-semibold text-neutral-600 dark:text-neutral-300">
                          No accounts found for &ldquo;{query}&rdquo;
                        </p>
                        <p className="text-[11px] text-neutral-400">
                          Check for spelling errors or try searching for another username.
                        </p>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Tags Section */}
              {(activeTab === 'top' || activeTab === 'tags') && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Tags & Topics
                    </span>
                  </div>
                  <div className="space-y-1">
                    {sampleTags.map(t => (
                      <div
                        key={t.tag}
                        onClick={() => handleTagClick(t.tag)}
                        className="flex items-center justify-between p-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-900 border border-transparent hover:border-neutral-100 dark:hover:border-neutral-800 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center text-neutral-700 dark:text-neutral-300">
                            <Hash size={16} />
                          </div>
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-neutral-900 dark:text-white">
                              #{t.tag}
                            </span>
                            <span className="text-[10px] text-neutral-400">
                              {t.postsCount}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
