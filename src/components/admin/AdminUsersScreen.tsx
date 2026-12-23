import React, { useState } from 'react';
import { 
  Search, 
  Filter, 
  Crown, 
  CheckCircle2, 
  ShieldAlert, 
  Ban, 
  Sliders, 
  MoreVertical, 
  ChevronRight,
  UserCheck,
  UserX,
  Sparkles,
  Shield,
  ArrowUpDown
} from 'lucide-react';
import { UserProfile } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { AdminUserProfileModal } from './AdminUserProfileModal';
import { formatUserMetric } from '../../utils/metricUtils';

export const AdminUsersScreen: React.FC = () => {
  const { users, toggleUserGoldCrown, toggleUserVerification, updateUserStatus } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'gold_crown' | 'verified' | 'suspended' | 'banned' | 'admins'>('all');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);

  // Filtered users
  const filteredUsers = users.filter(u => {
    const matchesSearch = 
      u.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'gold_crown') return u.hasGoldCrown;
    if (filterType === 'verified') return u.isVerified;
    if (filterType === 'suspended') return u.accountStatus === 'suspended';
    if (filterType === 'banned') return u.accountStatus === 'banned';
    if (filterType === 'admins') return ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(u.role?.toLowerCase()?.trim() || '');
    return true;
  });

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Search & Filter Header */}
      <div className="space-y-2">
        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search username, name, email..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-950 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-neutral-900 dark:focus:ring-white border border-neutral-200 dark:border-neutral-800"
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {[
            { id: 'all', label: `সব (${users.length})` },
            { id: 'gold_crown', label: `VIP (${users.filter(u => u.hasGoldCrown).length})` },
            { id: 'verified', label: `ভেরিফাইড (${users.filter(u => u.isVerified).length})` },
            { id: 'suspended', label: `সাসপেন্ড (${users.filter(u => u.accountStatus === 'suspended').length})` },
            { id: 'banned', label: `ব্যান (${users.filter(u => u.accountStatus === 'banned').length})` },
            { id: 'admins', label: `এডমিন (${users.filter(u => ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(u.role?.toLowerCase()?.trim() || '')).length})` },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id as any)}
              className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap transition-all text-[11px] shrink-0 ${
                filterType === tab.id
                  ? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
                  : 'bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* User Cards List */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
        {filteredUsers.length === 0 ? (
          <div className="col-span-full text-center py-12 text-neutral-400 text-xs">
            No users match the search criteria.
          </div>
        ) : (
          filteredUsers.map(user => (
            <div
              key={user.uid}
              onClick={() => setSelectedUser(user)}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between cursor-pointer active:scale-98 hover:border-neutral-400 dark:hover:border-neutral-600 transition-all"
            >
              <div className="flex items-center space-x-3 min-w-0">
                <Avatar
                  src={user.photoURL}
                  alt={user.username}
                  size="md"
                  hasGoldCrown={user.hasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center space-x-1.5 flex-wrap">
                    <span className="font-bold text-xs truncate">@{user.username}</span>
                    {user.isVerified && <VerifiedBadge size={13} />}
                    {user.hasGoldCrown && <GoldCrownBadge size={13} />}
                  </div>
                  <span className="text-[11px] text-neutral-500 truncate">{user.displayName}</span>
                  <div className="flex items-center space-x-2 text-[10px] text-neutral-400 mt-0.5">
                    <span>{formatUserMetric(user.customFollowersDisplay, user.followersCount)} followers</span>
                    <span>•</span>
                    <span>{formatUserMetric(user.customPostsDisplay, user.postsCount || 0)} posts</span>
                  </div>
                </div>
              </div>

              {/* Status & Action */}
              <div className="flex items-center space-x-2 shrink-0">
                {['admin', 'superadmin', 'super-admin', 'super_admin'].includes(user.role?.toLowerCase()?.trim() || '') && (
                  <span className="px-1.5 py-0.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-black text-[9px] font-extrabold uppercase">
                    ADMIN
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                  user.accountStatus === 'active'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                    : user.accountStatus === 'banned'
                    ? 'bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400'
                    : 'bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                }`}>
                  {user.accountStatus}
                </span>
                <ChevronRight size={16} className="text-neutral-400" />
              </div>
            </div>
          ))
        )}
      </div>

      {/* User Profile Deep Inspector Modal */}
      <AdminUserProfileModal
        user={users.find(u => u.uid === selectedUser?.uid) || selectedUser}
        isOpen={!!selectedUser}
        onClose={() => setSelectedUser(null)}
      />
    </div>
  );
};
