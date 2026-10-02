import React from 'react';
import { 
  Users, 
  Crown, 
  CheckCircle2, 
  FileText, 
  Film, 
  Heart, 
  MessageCircle, 
  ShieldAlert, 
  UserCheck, 
  UserX, 
  TrendingUp, 
  Radio, 
  Megaphone, 
  Sliders, 
  ArrowRight,
  Sparkles,
  Zap,
  Activity,
  Layers,
  ChevronRight,
  Rocket,
  ShieldCheck,
  Flame,
  Shield
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';

interface AdminDashboardScreenProps {
  onNavigate: (route: string) => void;
}

export const AdminDashboardScreen: React.FC<AdminDashboardScreenProps> = ({ onNavigate }) => {
  const { getStats, users, reports, verificationRequests, auditLogs, autoFollowConfig, platformSettings } = useAdmin();
  const { currentUser } = useAuth();
  const stats = getStats();

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* 1. Admin Hero Welcome Card */}
      <div className="p-4 rounded-3xl bg-gradient-to-tr from-amber-500/10 via-yellow-500/5 to-transparent border border-amber-500/20 relative overflow-hidden shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Avatar
              src={currentUser?.photoURL || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=400&q=80'}
              alt="Admin"
              size="md"
              hasGoldCrown={true}
            />
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-sm">AiS SYMON Console</span>
                <Crown size={14} className="text-amber-500" />
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
                Logged in as @{currentUser?.username || 'aissymon_official'} (Super Admin)
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-1 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-[10px] font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>LIVE</span>
          </div>
        </div>

        {/* Quick System Health Pill */}
        <div className="mt-3 pt-3 border-t border-amber-500/10 grid grid-cols-3 gap-2 text-center text-[10px]">
          <div>
            <span className="text-neutral-400 block">Auto-Follow</span>
            <span className={`font-bold ${autoFollowConfig.enabled ? 'text-emerald-500' : 'text-neutral-400'}`}>
              {autoFollowConfig.enabled ? 'Active (1 Admin)' : 'Disabled'}
            </span>
          </div>
          <div>
            <span className="text-neutral-400 block">Maintenance</span>
            <span className={`font-bold ${platformSettings.maintenanceMode ? 'text-amber-500' : 'text-emerald-500'}`}>
              {platformSettings.maintenanceMode ? 'ON' : 'OFF (Normal)'}
            </span>
          </div>
          <div>
            <span className="text-neutral-400 block">Registration</span>
            <span className={`font-bold ${platformSettings.userRegistrationOpen ? 'text-emerald-500' : 'text-red-500'}`}>
              {platformSettings.userRegistrationOpen ? 'Open' : 'Restricted'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Critical Action Alerts (Pending Payments, Verifications & Reports) */}
      {(stats.pendingGoldCrownRequests > 0 || stats.pendingVerifications > 0 || stats.pendingReports > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {stats.pendingGoldCrownRequests > 0 && (
            <button
              onClick={() => onNavigate('/admin/gold-crown')}
              className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-left active:scale-98 transition-all"
            >
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                <Crown size={16} />
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500 text-black">
                  {stats.pendingGoldCrownRequests} New
                </span>
              </div>
              <span className="font-bold text-xs text-amber-900 dark:text-amber-200 block mt-1.5">
                বিকাশ/নগদ পেমেন্ট
              </span>
              <span className="text-[10px] text-amber-700 dark:text-amber-300">অনুমোদনের জন্য ক্লিক করুন →</span>
            </button>
          )}

          {stats.pendingVerifications > 0 && (
            <button
              onClick={() => onNavigate('/admin/verification')}
              className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-left active:scale-98 transition-all"
            >
              <div className="flex items-center justify-between text-sky-600 dark:text-sky-400">
                <CheckCircle2 size={16} />
                <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-sky-500 text-white">
                  {stats.pendingVerifications}
                </span>
              </div>
              <span className="font-bold text-xs text-sky-900 dark:text-sky-200 block mt-1.5">
                Verification Queue
              </span>
              <span className="text-[10px] text-sky-600 dark:text-sky-400">Review pending creators →</span>
            </button>
          )}

          {stats.pendingReports > 0 && (
            <button
              onClick={() => onNavigate('/admin/reports')}
              className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-left active:scale-98 transition-all"
            >
              <div className="flex items-center justify-between text-red-600 dark:text-red-400">
                <ShieldAlert size={16} />
                <span className="text-xs font-bold px-1.5 py-0.5 rounded-full bg-red-500 text-white">
                  {stats.pendingReports}
                </span>
              </div>
              <span className="font-bold text-xs text-red-900 dark:text-red-200 block mt-1.5">
                Reports Action
              </span>
              <span className="text-[10px] text-red-600 dark:text-red-400">Moderation required →</span>
            </button>
          )}
        </div>
      )}

      {/* 3. Core Metric Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Platform Metrics Overview
          </span>
          <button
            onClick={() => onNavigate('/admin/analytics')}
            className="text-[11px] font-bold text-amber-500 hover:underline"
          >
            Detailed Analytics →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {/* Total Users */}
          <div 
            onClick={() => onNavigate('/admin/users')}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Users size={14} className="text-sky-500" />
              <span className="text-[9px] font-bold text-emerald-500">+12%</span>
            </div>
            <span className="text-base font-extrabold block">{stats.totalUsers}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Total Users</span>
          </div>

          {/* Gold Crown Users */}
          <div 
            onClick={() => onNavigate('/admin/gold-crown')}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-amber-500/30 shadow-xs cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Crown size={14} className="text-amber-500" />
              <span className="text-[9px] font-bold text-amber-500">VIP</span>
            </div>
            <span className="text-base font-extrabold text-amber-500 block">{stats.goldCrownUsers}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Gold Crowns</span>
          </div>

          {/* Total Posts */}
          <div 
            onClick={() => onNavigate('/admin/posts')}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <FileText size={14} className="text-purple-500" />
              <span className="text-[9px] text-neutral-400">Photo</span>
            </div>
            <span className="text-base font-extrabold block">{stats.totalPosts}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Live Posts</span>
          </div>

          {/* Verified Creators */}
          <div 
            onClick={() => onNavigate('/admin/verification')}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <CheckCircle2 size={14} className="text-sky-500" />
            </div>
            <span className="text-base font-extrabold block">{stats.verifiedUsers}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Verified Badges</span>
          </div>

          {/* Total Likes */}
          <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs">
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Heart size={14} className="text-rose-500" />
            </div>
            <span className="text-base font-extrabold block">{stats.totalLikes.toLocaleString()}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Total Likes</span>
          </div>

          {/* Stories */}
          <div 
            onClick={() => onNavigate('/admin/stories')}
            className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs cursor-pointer active:scale-98"
          >
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <Film size={14} className="text-pink-500" />
            </div>
            <span className="text-base font-extrabold block">{stats.totalStories}</span>
            <span className="text-[10px] text-neutral-500 font-medium">Active Stories</span>
          </div>
        </div>
      </div>

      {/* 4. Master Action Hubs & Control Centers Organized */}
      <div className="space-y-4">
        {/* Category 1: Power Hubs */}
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 px-1">
            <span className="text-amber-500 text-xs">👑</span>
            <span className="text-xs font-black text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
              ইউজার ও ক্রিয়েটর পাওয়ার হাবস (User Power Hubs)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {/* 1. MASTER UNIFIED: All User Management Card */}
            <button
              onClick={() => onNavigate('/admin/all-user-management')}
              className="sm:col-span-2 p-4 rounded-3xl bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-orange-500/20 border-2 border-amber-500/50 flex items-center justify-between text-left active:scale-98 shadow-md hover:border-amber-400 transition-all group"
            >
              <div className="flex items-center space-x-3.5">
                <div className="p-3 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-black shadow-lg shadow-amber-500/25 group-hover:scale-105 transition-transform">
                  <Users size={22} />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="text-sm font-black text-neutral-900 dark:text-white">
                      অল ইউজার ম্যানেজমেন্ট (All User Management)
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500 text-black shadow-xs">
                      Master Hub
                    </span>
                  </div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 font-medium block mt-0.5">
                    আইডিতে ক্লিক করে প্রোফাইল ওপেন, কিবোর্ড থেকে ফলোয়ার-লাইক বৃদ্ধি, পোস্ট লাইক, ভেরিফাই, ক্রাউন ও ব্যান/রিমুভ
                  </span>
                </div>
              </div>
              <ChevronRight size={20} className="text-amber-500 shrink-0 group-hover:translate-x-1 transition-transform" />
            </button>

            {/* 2. Gold Crown VIP & Hologram Rings */}
            <button
              onClick={() => onNavigate('/admin/gold-crown')}
              className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-amber-500/30 flex flex-col justify-between text-left active:scale-98 shadow-xs hover:border-amber-400 transition-all"
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  <Crown size={18} />
                </div>
                {stats.pendingGoldCrownRequests > 0 ? (
                  <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-red-500 text-white animate-pulse">
                    {stats.pendingGoldCrownRequests} New
                  </span>
                ) : (
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500">
                    VIP {stats.goldCrownUsers}
                  </span>
                )}
              </div>
              <div>
                <span className="text-xs font-black block text-neutral-900 dark:text-white">Gold Crown ও রিং স্যুট</span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">৫টি প্রিমিয়াম রিং ও পেমেন্ট রিকোয়েস্ট</span>
              </div>
            </button>

            {/* 4. All Users Directory */}
            <button
              onClick={() => onNavigate('/admin/users')}
              className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex flex-col justify-between text-left active:scale-98 shadow-xs hover:border-sky-400 transition-all"
            >
              <div className="flex items-center justify-between w-full mb-2">
                <div className="p-2 rounded-xl bg-sky-500/10 text-sky-500 border border-sky-500/20">
                  <Users size={18} />
                </div>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-500">
                  {stats.totalUsers} Profiles
                </span>
              </div>
              <div>
                <span className="text-xs font-black block text-neutral-900 dark:text-white">ইউজার ডিরেক্টরি</span>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-medium">সকল একাউন্ট সার্চ ও প্রোফাইল ইনস্পেক্টর</span>
              </div>
            </button>
          </div>
        </div>

        {/* Category 2: Automation & Security */}
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 px-1">
            <span className="text-purple-500 text-xs">⚡</span>
            <span className="text-xs font-black text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
              অটোমেশন ও সিকিউরিটি কন্ট্রোল (Automation & Security)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Automatic Admin Follow */}
            <button
              onClick={() => onNavigate('/admin/automatic-follow')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center space-x-2.5 text-left active:scale-98 shadow-xs"
            >
              <div className="p-2 rounded-xl bg-purple-500/10 text-purple-500 border border-purple-500/20 shrink-0">
                <Radio size={16} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold block truncate">অটো-ফলো লক</span>
                <span className="text-[10px] text-neutral-400 truncate">নতুন আইডির অটো ফলো</span>
              </div>
            </button>

            {/* Admin Officers (DB Only) */}
            <button
              onClick={() => onNavigate('/admin/admins')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center space-x-2.5 text-left active:scale-98 shadow-xs"
            >
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 shrink-0">
                <Shield size={16} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold block truncate">এডমিন অফিসার্স</span>
                <span className="text-[10px] text-amber-500 font-bold truncate">🔒 DB রুলস অনলি</span>
              </div>
            </button>

            {/* Moderation Actions / Bans */}
            <button
              onClick={() => onNavigate('/admin/moderation')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center space-x-2.5 text-left active:scale-98 shadow-xs"
            >
              <div className="p-2 rounded-xl bg-red-500/10 text-red-500 border border-red-500/20 shrink-0">
                <ShieldAlert size={16} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold block truncate">ব্যান ও শাস্তি তালিকা</span>
                <span className="text-[10px] text-neutral-400 truncate">{stats.bannedUsers} Banned</span>
              </div>
            </button>

            {/* Audit Logs */}
            <button
              onClick={() => onNavigate('/admin/audit-logs')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex items-center space-x-2.5 text-left active:scale-98 shadow-xs"
            >
              <div className="p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 shrink-0">
                <Activity size={16} />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold block truncate">লাইভ অডিট লগ</span>
                <span className="text-[10px] text-neutral-400 truncate">{auditLogs.length} Records</span>
              </div>
            </button>
          </div>
        </div>

        {/* Category 3: Community & Content Moderation */}
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 px-1">
            <span className="text-sky-500 text-xs">📸</span>
            <span className="text-xs font-black text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">
              কমিউনিটি ও কনটেন্ট মডারেশন (Content Moderation)
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => onNavigate('/admin/reports')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex flex-col items-center text-center active:scale-98 shadow-xs"
            >
              <ShieldAlert size={18} className={stats.pendingReports > 0 ? 'text-red-500' : 'text-neutral-400'} />
              <span className="text-xs font-bold mt-1.5 block">রিপোর্টস</span>
              <span className="text-[9px] text-neutral-400">{stats.pendingReports} pending</span>
            </button>

            <button
              onClick={() => onNavigate('/admin/posts')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex flex-col items-center text-center active:scale-98 shadow-xs"
            >
              <FileText size={18} className="text-purple-500" />
              <span className="text-xs font-bold mt-1.5 block">পোস্টস</span>
              <span className="text-[9px] text-neutral-400">{stats.totalPosts} items</span>
            </button>

            <button
              onClick={() => onNavigate('/admin/stories')}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 flex flex-col items-center text-center active:scale-98 shadow-xs"
            >
              <Film size={18} className="text-pink-500" />
              <span className="text-xs font-bold mt-1.5 block">স্টোরিজ</span>
              <span className="text-[9px] text-neutral-400">{stats.totalStories} items</span>
            </button>
          </div>
        </div>
      </div>

      {/* 5. Recent Admin Audit Feed */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Live Administrative Audit
          </span>
          <button
            onClick={() => onNavigate('/admin/audit-logs')}
            className="text-[11px] font-bold text-amber-500 hover:underline"
          >
            View All →
          </button>
        </div>

        <div className="space-y-1.5">
          {(auditLogs || []).slice(0, 4).map(log => (
            <div
              key={log.id}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-500 text-[11px]">{log.action}</span>
                <span className="text-[10px] text-neutral-400">
                  {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-neutral-700 dark:text-neutral-300 text-[11px]">{log.reason}</p>
              <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-0.5">
                <span>Target: {log.targetName || log.targetId}</span>
                <span>By @{log.adminUsername}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
