import React from 'react';
import {
  Users,
  Crown,
  CheckCircle2,
  FileText,
  Film,
  Heart,
  ShieldAlert,
  Radio,
  Activity,
  ChevronRight,
  Shield,
  MessageSquare,
  Sparkles,
  Settings,
  Lock,
  TrendingUp,
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { formatUserMetric } from '../../utils/metricUtils';

interface AdminDashboardScreenProps {
  onNavigate: (route: string) => void;
}

export const AdminDashboardScreen: React.FC<AdminDashboardScreenProps> = ({ onNavigate }) => {
  const { getStats, auditLogs, autoFollowConfig, platformSettings } = useAdmin();
  const { currentUser } = useAuth();
  const stats = getStats();

  const controlItems = [
    {
      route: '/admin/all-user-management',
      label: 'ইউজার ম্যানেজমেন্ট',
      icon: Users,
      highlight: true,
    },
    {
      route: '/admin/gold-crown',
      label: 'Gold Crown ও রিং',
      icon: Crown,
      count: stats.pendingGoldCrownRequests > 0 ? stats.pendingGoldCrownRequests : undefined,
      alert: stats.pendingGoldCrownRequests > 0,
      amberIcon: true,
    },
    {
      route: '/admin/verification',
      label: 'ব্লু ব্যাজ ভেরিফাই',
      icon: CheckCircle2,
      count: stats.pendingVerifications > 0 ? stats.pendingVerifications : undefined,
      alert: stats.pendingVerifications > 0,
    },
    {
      route: '/admin/users',
      label: 'ইউজার ডিরেক্টরি',
      icon: Users,
      count: stats.totalUsers,
    },
    {
      route: '/admin/automatic-follow',
      label: 'অটো-ফলো লক',
      icon: Radio,
    },
    {
      route: '/admin/admins',
      label: 'এডমিন অফিসার্স',
      icon: Shield,
    },
    {
      route: '/admin/moderation',
      label: 'ব্যান ও শাস্তি',
      icon: ShieldAlert,
      count: stats.bannedUsers > 0 ? stats.bannedUsers : undefined,
    },
    {
      route: '/admin/reports',
      label: 'রিপোর্টস',
      icon: ShieldAlert,
      count: stats.pendingReports > 0 ? stats.pendingReports : undefined,
      alert: stats.pendingReports > 0,
    },
    {
      route: '/admin/posts',
      label: 'পোস্টস',
      icon: FileText,
      count: stats.totalPosts,
    },
    {
      route: '/admin/stories',
      label: 'স্টোরিজ',
      icon: Film,
      count: stats.totalStories,
    },
    {
      route: '/admin/comments',
      label: 'কমেন্টস',
      icon: MessageSquare,
    },
    {
      route: '/admin/explore',
      label: 'এক্সপ্লোর',
      icon: Sparkles,
    },
    {
      route: '/admin/analytics',
      label: 'অ্যানালিটিক্স',
      icon: TrendingUp,
    },
    {
      route: '/admin/audit-logs',
      label: 'অডিট লগ',
      icon: Activity,
    },
    {
      route: '/admin/security',
      label: 'সিকিউরিটি',
      icon: Lock,
    },
    {
      route: '/admin/settings',
      label: 'সেটিংস',
      icon: Settings,
    },
  ];

  return (
    <div className="w-full flex-1 p-3.5 md:p-6 space-y-5 overflow-y-auto no-scrollbar pb-20 text-neutral-950 dark:text-white">
      {/* 1. Admin Summary Header */}
      <div className="p-4 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-3 min-w-0">
            <Avatar
              src={currentUser?.photoURL}
              alt={currentUser?.username || 'Admin'}
              size="md"
              hasGoldCrown={true}
            />
            <div className="min-w-0">
              <div className="flex items-center space-x-1.5">
                <span className="font-extrabold text-sm text-neutral-950 dark:text-white truncate">
                  {currentUser?.displayName || 'Social City Console'}
                </span>
                <Crown size={14} className="text-amber-500 shrink-0" />
              </div>
              <span className="text-[11px] text-neutral-500 block truncate">
                @{currentUser?.username || 'aissymon_official'} · Super Admin
              </span>
            </div>
          </div>

          <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
            ● Live
          </span>
        </div>

        <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-900 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
          <span>
            অটো-ফলো:{' '}
            <strong
              className={
                autoFollowConfig.enabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-neutral-500'
              }
            >
              {autoFollowConfig.enabled ? 'চালু' : 'বন্ধ'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            মেইনটেন্যান্স:{' '}
            <strong
              className={
                platformSettings.maintenanceMode
                  ? 'text-amber-500'
                  : 'text-emerald-600 dark:text-emerald-400'
              }
            >
              {platformSettings.maintenanceMode ? 'চালু' : 'স্বাভাবিক'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            সাইন-আপ:{' '}
            <strong
              className={
                platformSettings.userRegistrationOpen
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500'
              }
            >
              {platformSettings.userRegistrationOpen ? 'খোলা' : 'সীমিত'}
            </strong>
          </span>
        </div>
      </div>

      {/* 2. Pending Quick Action Bar */}
      {(stats.pendingGoldCrownRequests > 0 ||
        stats.pendingVerifications > 0 ||
        stats.pendingReports > 0) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {stats.pendingGoldCrownRequests > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('/admin/gold-crown')}
              className="px-3.5 py-2 rounded-xl bg-amber-500 text-black text-xs font-extrabold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <Crown size={14} />
              <span>পেমেন্ট ({stats.pendingGoldCrownRequests})</span>
            </button>
          )}
          {stats.pendingVerifications > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('/admin/verification')}
              className="px-3.5 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-extrabold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <CheckCircle2 size={14} />
              <span>ভেরিফিকেশন ({stats.pendingVerifications})</span>
            </button>
          )}
          {stats.pendingReports > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('/admin/reports')}
              className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <ShieldAlert size={14} />
              <span>রিপোর্ট ({stats.pendingReports})</span>
            </button>
          )}
        </div>
      )}

      {/* 3. Platform Metrics Overview */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            প্ল্যাটফর্ম পরিসংখ্যান
          </span>
          <button
            type="button"
            onClick={() => onNavigate('/admin/analytics')}
            className="text-xs font-bold text-neutral-950 dark:text-white hover:underline cursor-pointer"
          >
            বিস্তারিত →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('/admin/users')}
            className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <Users size={14} className="text-neutral-950 dark:text-white" />
              <span className="text-[9px] text-emerald-500 font-bold">Live</span>
            </div>
            <span className="text-base font-extrabold tabular-nums block">{stats.totalUsers}</span>
            <span className="text-[11px] text-neutral-500">মোট ইউজার</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/gold-crown')}
            className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left hover:border-amber-500/60 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <Crown size={14} className="text-amber-500" />
              <span className="text-[9px] text-amber-500 font-bold">VIP</span>
            </div>
            <span className="text-base font-extrabold text-amber-500 tabular-nums block">
              {stats.goldCrownUsers}
            </span>
            <span className="text-[11px] text-neutral-500">Gold Crown</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/posts')}
            className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <FileText size={14} className="text-neutral-950 dark:text-white" />
            </div>
            <span className="text-base font-extrabold tabular-nums block">{stats.totalPosts}</span>
            <span className="text-[11px] text-neutral-500">পোস্ট</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/admin/verification')}
            className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <CheckCircle2 size={14} className="text-neutral-950 dark:text-white" />
            </div>
            <span className="text-base font-extrabold tabular-nums block">
              {stats.verifiedUsers}
            </span>
            <span className="text-[11px] text-neutral-500">ভেরিফাইড</span>
          </button>

          <div className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left">
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <Heart size={14} className="text-rose-500" />
            </div>
            <span className="text-base font-extrabold tabular-nums block">
              {formatUserMetric(undefined, stats.totalLikes)}
            </span>
            <span className="text-[11px] text-neutral-500">মোট লাইক</span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('/admin/stories')}
            className="p-3 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 text-left hover:border-neutral-400 dark:hover:border-neutral-600 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1.5">
              <Film size={14} className="text-neutral-950 dark:text-white" />
            </div>
            <span className="text-base font-extrabold tabular-nums block">{stats.totalStories}</span>
            <span className="text-[11px] text-neutral-500">স্টোরি</span>
          </button>
        </div>
      </div>

      {/* 4. Admin Controls Grid */}
      <div className="space-y-2">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider px-0.5 block">
          এডমিন কন্ট্রোল
        </span>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
          {controlItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`px-3 py-2.5 rounded-2xl border flex items-center justify-between text-left active:scale-98 transition-all cursor-pointer ${
                  item.highlight
                    ? 'col-span-2 sm:col-span-3 lg:col-span-4 bg-neutral-950 dark:bg-white text-white dark:text-black border-neutral-950 dark:border-white'
                    : 'bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <div
                    className={`p-1.5 rounded-xl shrink-0 ${
                      item.highlight
                        ? 'bg-amber-500 text-black'
                        : item.amberIcon
                        ? 'bg-amber-500/15 text-amber-500'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white'
                    }`}
                  >
                    <Icon size={14} />
                  </div>
                  <span
                    className={`text-xs truncate ${
                      item.highlight
                        ? 'font-extrabold'
                        : 'font-semibold text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>

                <div className="flex items-center space-x-1 shrink-0 ml-1">
                  {item.count !== undefined && (
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        item.alert ? 'text-rose-500' : 'text-neutral-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                  <ChevronRight
                    size={13}
                    className={item.highlight ? 'opacity-80' : 'text-neutral-400'}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Recent Admin Audit Feed */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            সাম্প্রতিক কার্যক্রম
          </span>
          <button
            type="button"
            onClick={() => onNavigate('/admin/audit-logs')}
            className="text-xs font-bold text-neutral-950 dark:text-white hover:underline cursor-pointer"
          >
            সব দেখুন →
          </button>
        </div>

        <div className="bg-white dark:bg-black rounded-2xl border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-900 overflow-hidden">
          {(auditLogs || []).slice(0, 5).length === 0 ? (
            <div className="p-5 text-center text-xs text-neutral-400">
              এখনো কোনো অডিট রেকর্ড নেই
            </div>
          ) : (
            (auditLogs || []).slice(0, 5).map((log) => (
              <div key={log.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-neutral-950 dark:text-white text-[11px] truncate">
                    {log.action}
                  </span>
                  <span className="text-[10px] text-neutral-400 tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-300 text-[11px] truncate">
                  {log.reason}
                </p>
                <div className="flex items-center justify-between text-[10px] text-neutral-400">
                  <span className="truncate">{log.targetName || log.targetId}</span>
                  <span className="shrink-0">@{log.adminUsername}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
