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
  TrendingUp
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';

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
      accent: 'text-amber-500 bg-amber-500/12',
      highlight: true,
    },
    {
      route: '/admin/gold-crown',
      label: 'Gold Crown ও রিং',
      icon: Crown,
      accent: 'text-amber-500 bg-amber-500/12',
      count: stats.pendingGoldCrownRequests > 0 ? stats.pendingGoldCrownRequests : undefined,
      alert: stats.pendingGoldCrownRequests > 0,
    },
    {
      route: '/admin/verification',
      label: 'ব্লু ব্যাজ ভেরিফাই',
      icon: CheckCircle2,
      accent: 'text-sky-500 bg-sky-500/12',
      count: stats.pendingVerifications > 0 ? stats.pendingVerifications : undefined,
      alert: stats.pendingVerifications > 0,
    },
    {
      route: '/admin/users',
      label: 'ইউজার ডিরেক্টরি',
      icon: Users,
      accent: 'text-sky-500 bg-sky-500/12',
      count: stats.totalUsers,
    },
    {
      route: '/admin/automatic-follow',
      label: 'অটো-ফলো লক',
      icon: Radio,
      accent: 'text-purple-500 bg-purple-500/12',
    },
    {
      route: '/admin/admins',
      label: 'এডমিন অফিসার্স',
      icon: Shield,
      accent: 'text-indigo-500 bg-indigo-500/12',
    },
    {
      route: '/admin/moderation',
      label: 'ব্যান ও শাস্তি',
      icon: ShieldAlert,
      accent: 'text-rose-500 bg-rose-500/12',
      count: stats.bannedUsers > 0 ? stats.bannedUsers : undefined,
    },
    {
      route: '/admin/reports',
      label: 'রিপোর্টস',
      icon: ShieldAlert,
      accent: 'text-red-500 bg-red-500/12',
      count: stats.pendingReports > 0 ? stats.pendingReports : undefined,
      alert: stats.pendingReports > 0,
    },
    {
      route: '/admin/posts',
      label: 'পোস্টস',
      icon: FileText,
      accent: 'text-purple-500 bg-purple-500/12',
      count: stats.totalPosts,
    },
    {
      route: '/admin/stories',
      label: 'স্টোরিজ',
      icon: Film,
      accent: 'text-pink-500 bg-pink-500/12',
      count: stats.totalStories,
    },
    {
      route: '/admin/comments',
      label: 'কমেন্টস',
      icon: MessageSquare,
      accent: 'text-teal-500 bg-teal-500/12',
    },
    {
      route: '/admin/explore',
      label: 'এক্সপ্লোর',
      icon: Sparkles,
      accent: 'text-amber-500 bg-amber-500/12',
    },
    {
      route: '/admin/analytics',
      label: 'অ্যানালিটিক্স',
      icon: TrendingUp,
      accent: 'text-emerald-500 bg-emerald-500/12',
    },
    {
      route: '/admin/audit-logs',
      label: 'অডিট লগ',
      icon: Activity,
      accent: 'text-neutral-500 bg-neutral-500/12',
    },
    {
      route: '/admin/security',
      label: 'সিকিউরিটি',
      icon: Lock,
      accent: 'text-blue-500 bg-blue-500/12',
    },
    {
      route: '/admin/settings',
      label: 'সেটিংস',
      icon: Settings,
      accent: 'text-neutral-500 bg-neutral-500/12',
    },
  ];

  return (
    <div className="w-full flex-1 p-3 space-y-3.5 overflow-y-auto no-scrollbar pb-20 text-neutral-900 dark:text-neutral-100">
      {/* 1. Compact Admin Summary Header */}
      <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <Avatar
              src={currentUser?.photoURL}
              alt={currentUser?.username || 'Admin'}
              size="md"
              hasGoldCrown={true}
            />
            <div className="min-w-0">
              <div className="flex items-center space-x-1">
                <span className="font-bold text-xs text-neutral-900 dark:text-white truncate">
                  {currentUser?.displayName || 'Social City Console'}
                </span>
                <Crown size={12} className="text-amber-500 shrink-0" />
              </div>
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block truncate">
                @{currentUser?.username || 'aissymon_official'} · Super Admin
              </span>
            </div>
          </div>

          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
            ● Live
          </span>
        </div>

        {/* Clean Unboxed Status Strip */}
        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500 dark:text-neutral-400">
          <span>
            অটো-ফলো:{' '}
            <strong className={autoFollowConfig.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-500'}>
              {autoFollowConfig.enabled ? 'চালু' : 'বন্ধ'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            মেইনটেন্যান্স:{' '}
            <strong className={platformSettings.maintenanceMode ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}>
              {platformSettings.maintenanceMode ? 'চালু' : 'স্বাভাবিক'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            সাইন-আপ:{' '}
            <strong className={platformSettings.userRegistrationOpen ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
              {platformSettings.userRegistrationOpen ? 'খোলা' : 'সীমিত'}
            </strong>
          </span>
        </div>
      </div>

      {/* 2. Pending Quick Action Bar (Concise Single-Line Buttons) */}
      {(stats.pendingGoldCrownRequests > 0 || stats.pendingVerifications > 0 || stats.pendingReports > 0) && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {stats.pendingGoldCrownRequests > 0 && (
            <button
              onClick={() => onNavigate('/admin/gold-crown')}
              className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-[11px] font-bold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
            >
              <Crown size={13} />
              <span>পেমেন্ট ({stats.pendingGoldCrownRequests})</span>
            </button>
          )}
          {stats.pendingVerifications > 0 && (
            <button
              onClick={() => onNavigate('/admin/verification')}
              className="px-3 py-1.5 rounded-lg bg-sky-500 text-white text-[11px] font-bold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
            >
              <CheckCircle2 size={13} />
              <span>ভেরিফিকেশন ({stats.pendingVerifications})</span>
            </button>
          )}
          {stats.pendingReports > 0 && (
            <button
              onClick={() => onNavigate('/admin/reports')}
              className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-[11px] font-bold flex items-center space-x-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
            >
              <ShieldAlert size={13} />
              <span>রিপোর্ট ({stats.pendingReports})</span>
            </button>
          )}
        </div>
      )}

      {/* 3. Platform Metrics Overview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-neutral-500">
            প্ল্যাটফর্ম পরিসংখ্যান
          </span>
          <button
            onClick={() => onNavigate('/admin/analytics')}
            className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            বিস্তারিত →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            onClick={() => onNavigate('/admin/users')}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left active:scale-98 transition-transform"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Users size={13} className="text-sky-500" />
              <span className="text-[9px] text-emerald-500 font-semibold">Live</span>
            </div>
            <span className="text-sm font-bold tabular-nums block">{stats.totalUsers}</span>
            <span className="text-[10px] text-neutral-500">মোট ইউজার</span>
          </button>

          <button
            onClick={() => onNavigate('/admin/gold-crown')}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left active:scale-98 transition-transform"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Crown size={13} className="text-amber-500" />
              <span className="text-[9px] text-amber-500 font-semibold">VIP</span>
            </div>
            <span className="text-sm font-bold text-amber-500 tabular-nums block">{stats.goldCrownUsers}</span>
            <span className="text-[10px] text-neutral-500">Gold Crown</span>
          </button>

          <button
            onClick={() => onNavigate('/admin/posts')}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left active:scale-98 transition-transform"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <FileText size={13} className="text-purple-500" />
            </div>
            <span className="text-sm font-bold tabular-nums block">{stats.totalPosts}</span>
            <span className="text-[10px] text-neutral-500">পোস্ট</span>
          </button>

          <button
            onClick={() => onNavigate('/admin/verification')}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left active:scale-98 transition-transform"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <CheckCircle2 size={13} className="text-sky-500" />
            </div>
            <span className="text-sm font-bold tabular-nums block">{stats.verifiedUsers}</span>
            <span className="text-[10px] text-neutral-500">ভেরিফাইড</span>
          </button>

          <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left">
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Heart size={13} className="text-rose-500" />
            </div>
            <span className="text-sm font-bold tabular-nums block">{stats.totalLikes.toLocaleString()}</span>
            <span className="text-[10px] text-neutral-500">মোট লাইক</span>
          </div>

          <button
            onClick={() => onNavigate('/admin/stories')}
            className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-left active:scale-98 transition-transform"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Film size={13} className="text-pink-500" />
            </div>
            <span className="text-sm font-bold tabular-nums block">{stats.totalStories}</span>
            <span className="text-[10px] text-neutral-500">স্টোরি</span>
          </button>
        </div>
      </div>

      {/* 4. Compact Admin Controls Grid (Clean Name-Only Buttons) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold text-neutral-500 px-0.5 block">
          এডমিন কন্ট্রোল
        </span>

        <div className="grid grid-cols-2 gap-1.5">
          {controlItems.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                onClick={() => onNavigate(item.route)}
                className={`px-2.5 py-2 rounded-xl border flex items-center justify-between text-left active:scale-98 transition-all ${
                  item.highlight
                    ? 'col-span-2 bg-amber-500/12 border-amber-500/40 hover:bg-amber-500/18'
                    : 'bg-white dark:bg-neutral-900 border-neutral-200/80 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center space-x-2 min-w-0">
                  <div className={`p-1.5 rounded-lg shrink-0 ${item.accent}`}>
                    <Icon size={14} />
                  </div>
                  <span className={`text-xs font-semibold truncate ${
                    item.highlight ? 'text-amber-700 dark:text-amber-300 font-bold' : 'text-neutral-800 dark:text-neutral-200'
                  }`}>
                    {item.label}
                  </span>
                </div>

                <div className="flex items-center space-x-1 shrink-0 ml-1">
                  {item.count !== undefined && (
                    <span className={`text-[10px] font-bold tabular-nums ${
                      item.alert ? 'text-rose-500' : 'text-neutral-400'
                    }`}>
                      {item.count}
                    </span>
                  )}
                  <ChevronRight size={13} className="text-neutral-400" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Recent Admin Audit Feed (Clean Hairline List) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-neutral-500">
            সাম্প্রতিক কার্যক্রম
          </span>
          <button
            onClick={() => onNavigate('/admin/audit-logs')}
            className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:underline"
          >
            সব দেখুন →
          </button>
        </div>

        <div className="bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 divide-y divide-neutral-100 dark:divide-neutral-800 overflow-hidden">
          {(auditLogs || []).slice(0, 4).length === 0 ? (
            <div className="p-4 text-center text-[11px] text-neutral-400">
              এখনো কোনো অডিট রেকর্ড নেই
            </div>
          ) : (
            (auditLogs || []).slice(0, 4).map(log => (
              <div key={log.id} className="px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-amber-600 dark:text-amber-400 text-[11px] truncate">
                    {log.action}
                  </span>
                  <span className="text-[10px] text-neutral-400 tabular-nums shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
