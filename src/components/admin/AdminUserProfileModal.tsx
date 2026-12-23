import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Crown, 
  CheckCircle2, 
  ShieldAlert, 
  Ban, 
  AlertTriangle, 
  Sliders, 
  FileText, 
  Clock, 
  Activity, 
  Calendar,
  Lock,
  UserCheck,
  UserX,
  ExternalLink,
  Shield,
  EyeOff
} from 'lucide-react';
import { UserProfile, HologramRingStyle } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { HolographicFrame } from '../common/HolographicFrame';
import { HOLOGRAM_RING_STYLES, getHologramRingInfo } from '../common/HologramRingInfo';
import { AdminCountCorrectionModal } from './AdminCountCorrectionModal';
import { AdminUserBoostOrdersSection } from './AdminUserBoostOrdersSection';
import { formatUserMetric, formatPostLikes } from '../../utils/metricUtils';
import { sanitizeExternalUrl } from '../../utils/urlUtils';

interface AdminUserProfileModalProps {
  user: UserProfile | null;
  isOpen: boolean;
  onClose: () => void;
}

export const AdminUserProfileModal: React.FC<AdminUserProfileModalProps> = ({
  user: propUser,
  isOpen,
  onClose,
}) => {
  const { 
    users,
    toggleUserGoldCrown, 
    setUserHologramRing,
    toggleUserVerification, 
    updateUserStatus, 
    warnUser,
    auditLogs,
    moderationActions,
    reports,
    posts,
    boostOrders
  } = useAdmin();

  // Always resolve the latest live user from AdminContext users
  const user = users.find(u => u.uid === propUser?.uid) || propUser;

  const [activeTab, setActiveTab] = useState<'overview' | 'moderation' | 'posts' | 'boost_orders' | 'audit'>('overview');
  const [showCountModal, setShowCountModal] = useState(false);
  const [warnReason, setWarnReason] = useState('');
  const [showWarnInput, setShowWarnInput] = useState(false);
  const [statusReason, setStatusReason] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  if (!isOpen || !user) return null;

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const userReports = reports.filter(r => r.targetId === user.uid || (r.targetType === 'user' && r.targetId === user.uid));
  const userAuditLogs = auditLogs.filter(l => l.targetId === user.uid || l.targetName?.includes(user.username));
  const userModerations = moderationActions.filter(m => m.targetId === user.uid);
  const userPosts = posts.filter(p => p.authorId === user.uid);
  const userBoostOrders = (boostOrders || []).filter(o => o.customerId === user.uid);

  const handleStatusChange = async (newStatus: 'active' | 'restricted' | 'suspended' | 'banned') => {
    const reason = statusReason.trim() || `Administrative status change to ${newStatus}`;
    await updateUserStatus(user.uid, newStatus, reason);
    setStatusReason('');
    setSelectedStatus('');
    showToast(`Status updated to ${newStatus.toUpperCase()}`);
  };

  const handleSendWarning = async () => {
    if (!warnReason.trim()) return;
    await warnUser(user.uid, warnReason.trim(), 'medium');
    setWarnReason('');
    setShowWarnInput(false);
    showToast(`Warning issued to @${user.username}`);
  };

  return (
    <>
      <AnimatePresence>
        <div key="admin-user-profile-backdrop" className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-xs select-none">
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 26, stiffness: 280 }}
          className="w-full md:max-w-lg bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 rounded-t-3xl md:rounded-3xl md:mb-6 border-t md:border border-neutral-200 dark:border-neutral-800 p-4 pb-8 shadow-2xl max-h-[90vh] flex flex-col space-y-3.5 overflow-hidden"
        >
          {/* Grab Bar & Header */}
          <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto shrink-0" />
          
          <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
            <div className="flex items-center space-x-2">
              <Shield size={18} className="text-amber-500" />
              <span className="font-bold text-sm">Admin Profile Inspector</span>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="px-3 py-2 rounded-xl bg-neutral-950 dark:bg-white border border-neutral-800 dark:border-neutral-200 text-white dark:text-black text-xs font-semibold flex items-center space-x-2 shrink-0"
            >
              <CheckCircle2 size={15} className="shrink-0 text-emerald-400 dark:text-emerald-600" />
              <span>{toastMessage}</span>
            </motion.div>
          )}

          {/* User Hero Header */}
          <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-3 min-w-0">
              <Avatar
                src={user.photoURL}
                alt={user.username}
                size="lg"
                hasGoldCrown={user.hasGoldCrown}
                hologramRingStyle={user.hologramRingStyle || 'silver_celestial'}
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center space-x-1.5 flex-wrap">
                  <span className="font-bold text-sm truncate">@{user.username}</span>
                  {user.isVerified && <VerifiedBadge size={14} />}
                  {user.hasGoldCrown && <GoldCrownBadge size={14} />}
                </div>
                <span className="text-xs text-neutral-500 truncate">{user.displayName}</span>
                <span className="text-[10px] text-neutral-400 truncate">{user.email}</span>
              </div>
            </div>

            {/* Status Badge */}
            <div className="flex flex-col items-end space-y-1">
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                user.accountStatus === 'active'
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                  : user.accountStatus === 'banned'
                  ? 'bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 border border-red-300 dark:border-red-800'
                  : 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-800'
              }`}>
                {user.accountStatus}
              </span>
              {['admin', 'superadmin', 'super-admin', 'super_admin'].includes(user.role?.toLowerCase()?.trim() || '') && (
                <span className="px-1.5 py-0.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-black text-[9px] font-bold">
                  ADMIN
                </span>
              )}
            </div>
          </div>

          {/* Sub Navigation Tabs */}
          <div className="flex border-b border-neutral-100 dark:border-neutral-800 text-[11px] font-bold shrink-0 overflow-x-auto no-scrollbar">
            {[
              { id: 'overview', label: 'Overview' },
              { id: 'boost_orders', label: `Boost (${userBoostOrders.length})` },
              { id: 'moderation', label: `Reports (${userReports.length})` },
              { id: 'posts', label: `Posts (${userPosts.length})` },
              { id: 'audit', label: `Audit (${userAuditLogs.length})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex-1 whitespace-nowrap px-2 pb-2 text-center border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-amber-500 text-amber-500'
                    : 'border-transparent text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto no-scrollbar space-y-3.5 pr-0.5">
            {activeTab === 'overview' && (
              <div className="space-y-3.5">
                {/* 4 Stats Grid with Count Adjustment Trigger */}
                <div className="grid grid-cols-4 gap-1.5">
                  <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-center">
                    <span className="text-[10px] text-neutral-400 block">Posts</span>
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {formatUserMetric(user.customPostsDisplay, user.postsCount || userPosts.length)}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-center">
                    <span className="text-[10px] text-neutral-400 block">Followers</span>
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {formatUserMetric(user.customFollowersDisplay, user.followersCount)}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-center">
                    <span className="text-[10px] text-neutral-400 block">Following</span>
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {formatUserMetric(user.customFollowingDisplay, user.followingCount)}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800/80 text-center">
                    <span className="text-[10px] text-neutral-400 block">Likes</span>
                    <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                      {formatUserMetric(user.customLikesDisplay, user.totalLikesCount || 0)}
                    </span>
                  </div>
                </div>

                {/* Safe Count Correction Button */}
                <button
                  onClick={() => setShowCountModal(true)}
                  className="w-full py-2 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center justify-center space-x-2 active:scale-98"
                >
                  <Sliders size={14} className="text-amber-500" />
                  <span>Adjust Counts (Safe Count Tool)</span>
                </button>

                {/* Quick Toggle Controls */}
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 space-y-3">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                    Account Role & Administrative Privileges
                  </span>

                  {/* Role Display (Database Managed Only) */}
                  <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-700/60 flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <Shield size={18} className={['admin', 'superadmin', 'super-admin', 'super_admin'].includes(user.role?.toLowerCase()?.trim() || '') ? 'text-neutral-900 dark:text-white' : 'text-neutral-400'} />
                      <div>
                        <span className="text-xs font-bold block">Account Authority (Role)</span>
                        <span className="text-[10px] text-neutral-400">
                          Current: <strong className="text-neutral-900 dark:text-white uppercase">{user.role || 'user'}</strong>
                        </span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-xl border border-amber-500/20 flex items-center space-x-1">
                      <Lock size={10} />
                      <span>Firebase DB Only</span>
                    </span>
                  </div>

                  {/* Gold Crown Toggle */}
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center space-x-2">
                      <Crown size={16} className="text-amber-500" />
                      <div>
                        <span className="text-xs font-bold block">Gold Crown Profile</span>
                        <span className="text-[10px] text-neutral-400">Golden ring + royal crown badge</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleUserGoldCrown(user.uid, !user.hasGoldCrown)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 ${
                        user.hasGoldCrown
                          ? 'bg-amber-500 text-black'
                          : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {user.hasGoldCrown ? 'চালু' : 'VIP দিন'}
                    </button>
                  </div>

                  {/* 5-Tier Hologram Ring Selector */}
                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5">
                        <span className="text-xs font-bold block">💎 Hologram Profile Ring Tier</span>
                      </div>
                      <span className="text-[10px] font-bold text-neutral-400">
                        Active: {getHologramRingInfo(user.hologramRingStyle || 'silver_celestial').nameBn}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5">
                      {HOLOGRAM_RING_STYLES.map(r => {
                        const isCurrent = (user.hologramRingStyle || 'silver_celestial') === r.id;
                        return (
                          <div
                            key={r.id}
                            onClick={async () => {
                              await setUserHologramRing(user.uid, r.id, `Admin switched ring tier to ${r.nameEn}`);
                              showToast(`💎 Hologram ring set to: ${r.nameBn}`);
                            }}
                            className={`p-2 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                              isCurrent
                                ? 'bg-neutral-100 dark:bg-neutral-800 border-neutral-900 dark:border-white ring-1 ring-neutral-900/20 dark:ring-white/20'
                                : 'bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-700 hover:border-neutral-400'
                            }`}
                          >
                            <div className="flex items-center space-x-2 min-w-0">
                              <HolographicFrame size="sm" style={r.id}>
                                {user.photoURL ? (
                                  <img
                                    src={user.photoURL}
                                    alt={user.username}
                                    className="w-full h-full rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full rounded-full bg-neutral-700 text-white text-[10px] font-bold flex items-center justify-center uppercase">
                                    {(user.username || 'U')[0]}
                                  </div>
                                )}
                              </HolographicFrame>
                              <div className="flex flex-col min-w-0">
                                <div className="flex items-center space-x-1">
                                  <span className="text-[11px] font-black truncate">{r.nameBn}</span>
                                  <span className={`px-1.5 py-0.2 rounded-full text-[8px] font-bold border ${r.tagClass}`}>
                                    Level {r.tier}
                                  </span>
                                </div>
                                <span className="text-[9px] text-neutral-400 truncate">{r.nameEn}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 ${
                                isCurrent
                                  ? 'bg-neutral-950 dark:bg-white text-white dark:text-black shadow-xs'
                                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                              }`}
                            >
                              {isCurrent ? 'Active ✓' : 'Assign'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Verified Badge Toggle */}
                  <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-800">
                    <div className="flex items-center space-x-2">
                      <VerifiedBadge size={16} />
                      <div>
                        <span className="text-xs font-bold block">Verified Badge</span>
                        <span className="text-[10px] text-neutral-400">Official authentic identity tick</span>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleUserVerification(user.uid, !user.isVerified)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all shrink-0 ${
                        user.isVerified
                          ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                          : 'bg-neutral-200 dark:bg-neutral-700 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      {user.isVerified ? 'ভেরিফাইড' : 'ভেরিফাই'}
                    </button>
                  </div>
                </div>

                {/* Account Status Manager */}
                <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/50 border border-neutral-100 dark:border-neutral-800 space-y-2">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                    Account Status & Moderation
                  </span>
                  
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['active', 'restricted', 'suspended', 'banned'] as const).map(st => (
                      <button
                        key={st}
                        onClick={() => handleStatusChange(st)}
                        className={`py-1.5 rounded-xl text-[11px] font-bold capitalize transition-all ${
                          user.accountStatus === st
                            ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-md'
                            : 'bg-neutral-200/80 dark:bg-neutral-700/60 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  {/* Warn Button */}
                  <div className="pt-1.5">
                    {!showWarnInput ? (
                      <button
                        onClick={() => setShowWarnInput(true)}
                        className="w-full py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center justify-center space-x-1.5"
                      >
                        <AlertTriangle size={13} />
                        <span>Issue Direct Warning</span>
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <input
                          type="text"
                          placeholder="Reason for warning..."
                          value={warnReason}
                          onChange={e => setWarnReason(e.target.value)}
                          className="w-full px-3 py-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-xl text-xs border border-neutral-200 dark:border-neutral-700 focus:outline-hidden"
                        />
                        <div className="flex space-x-2">
                          <button
                            onClick={() => setShowWarnInput(false)}
                            className="flex-1 py-1 rounded-lg bg-neutral-200 dark:bg-neutral-700 text-xs text-neutral-600 dark:text-neutral-300"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={handleSendWarning}
                            className="flex-1 py-1 rounded-lg bg-amber-500 text-white text-xs font-bold"
                          >
                            Send Warning
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Profile Bio & Details */}
                <div className="p-3 rounded-2xl bg-neutral-100 dark:bg-neutral-800/40 text-xs space-y-1">
                  <span className="font-bold text-neutral-500 text-[10px] block uppercase">Bio</span>
                  <p className="text-neutral-700 dark:text-neutral-300">{user.bio || 'No bio provided.'}</p>
                  {user.website && (() => {
                    const safeWebsite = sanitizeExternalUrl(user.website);
                    return safeWebsite ? (
                      <a href={safeWebsite} target="_blank" rel="noopener noreferrer" className="text-neutral-900 dark:text-white hover:underline flex items-center space-x-1 text-[11px] pt-1 font-semibold">
                        <span>{user.website}</span>
                        <ExternalLink size={10} />
                      </a>
                    ) : (
                      <span className="text-neutral-400 text-[11px] pt-1 block truncate">{user.website}</span>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Moderation & Reports Tab */}
            {activeTab === 'moderation' && (
              <div className="space-y-3">
                <span className="text-xs font-bold text-neutral-500 block">Reports Involving This User</span>
                {userReports.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-6">No reports filed against this user.</p>
                ) : (
                  userReports.map(rep => (
                    <div key={rep.id} className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase text-[10px] text-amber-500">{rep.targetType} report</span>
                        <span className="text-[10px] text-neutral-400">{new Date(rep.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="font-semibold text-neutral-800 dark:text-neutral-200">{rep.reason}</p>
                      {rep.details && <p className="text-neutral-500 text-[11px]">{rep.details}</p>}
                    </div>
                  ))
                )}

                <span className="text-xs font-bold text-neutral-500 block pt-2">Active Moderation Penalties</span>
                {userModerations.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-4">No active moderation penalties.</p>
                ) : (
                  userModerations.map(mod => (
                    <div key={mod.id} className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-red-600 dark:text-red-400 uppercase text-[10px]">
                        <span>{mod.actionType} ({mod.severity})</span>
                        <span>{new Date(mod.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-neutral-700 dark:text-neutral-300">{mod.reason}</p>
                      <span className="text-[10px] text-neutral-400">By admin: @{mod.adminUsername}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Posts Tab */}
            {activeTab === 'posts' && (
              <div className="grid grid-cols-3 gap-1.5">
                {userPosts.map(post => (
                  <div key={post.id} className="aspect-square relative rounded-xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 group">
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
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-bold transition-opacity">
                      ❤️ {formatPostLikes(post.likesCount)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Boost Orders Tab */}
            {activeTab === 'boost_orders' && (
              <AdminUserBoostOrdersSection
                user={user}
                onNotify={(msg) => showToast(msg)}
              />
            )}

            {/* Audit Logs Tab */}
            {activeTab === 'audit' && (
              <div className="space-y-2">
                {userAuditLogs.length === 0 ? (
                  <p className="text-xs text-neutral-400 text-center py-6">No administrative audit records found.</p>
                ) : (
                  userAuditLogs.map(log => (
                    <div key={log.id} className="p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/40 border border-neutral-100 dark:border-neutral-800 text-[11px] space-y-1">
                      <div className="flex items-center justify-between font-bold">
                        <span className="text-amber-500">{log.action}</span>
                        <span className="text-[9px] text-neutral-400">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-neutral-600 dark:text-neutral-300">{log.reason}</p>
                      <span className="text-[9px] text-neutral-400 block">by @{log.adminUsername} ({log.adminRole})</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>

    <AdminCountCorrectionModal
      user={user}
      isOpen={showCountModal}
      onClose={() => setShowCountModal(false)}
    />
  </>
  );
};
