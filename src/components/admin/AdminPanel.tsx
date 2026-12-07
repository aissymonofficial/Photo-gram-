import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Crown, 
  Menu, 
  X, 
  LayoutDashboard, 
  Users, 
  Radio, 
  ShieldAlert, 
  CheckCircle2, 
  FileText, 
  Film, 
  MessageSquare, 
  Sparkles, 
  TrendingUp, 
  ShieldCheck, 
  Activity, 
  Settings, 
  Lock, 
  LogOut,
  Sliders, 
  ChevronRight,
  Bell,
  ArrowLeft,
  Rocket,
  Flame,
  UserCheck,
  Ban,
  Shield
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { UserProfile } from '../../types';
import { AdminLoginScreen } from './AdminLoginScreen';
import { AdminDashboardScreen } from './AdminDashboardScreen';
import { AdminAllUserManagementScreen } from './AdminAllUserManagementScreen';
import { AdminGoldCrownScreen } from './AdminGoldCrownScreen';
import { AdminVerificationScreen } from './AdminVerificationScreen';
import { AdminAutoFollowScreen } from './AdminAutoFollowScreen';
import { AdminPostsScreen } from './AdminPostsScreen';
import { AdminStoriesScreen } from './AdminStoriesScreen';
import { AdminCommentsScreen } from './AdminCommentsScreen';
import { AdminReportsScreen } from './AdminReportsScreen';
import { AdminExploreScreen } from './AdminExploreScreen';
import { AdminAnalyticsScreen } from './AdminAnalyticsScreen';
import { AdminAdminsScreen } from './AdminAdminsScreen';
import { AdminAuditLogsScreen } from './AdminAuditLogsScreen';
import { AdminSecurityScreen } from './AdminSecurityScreen';
import { AdminSettingsScreen } from './AdminSettingsScreen';
import { AdminUserProfileModal } from './AdminUserProfileModal';
import { Avatar } from '../common/Avatar';

export const AdminPanel: React.FC = () => {
  const { 
    isAdminOpen,
    isAdminPanelOpen, 
    closeAdminPanel, 
    isAdminAuthenticated, 
    lockAdminSession,
    currentAdminRoute,
    setCurrentAdminRoute,
    getStats,
    users
  } = useAdmin();

  const { currentUser } = useAuth();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [selectedUserModal, setSelectedUserModal] = useState<UserProfile | null>(null);
  const [boosterUserUid, setBoosterUserUid] = useState<string | undefined>(undefined);

  const liveSelectedUser = useMemo(() => {
    if (!selectedUserModal) return null;
    return users.find(u => u.uid === selectedUserModal.uid) || selectedUserModal;
  }, [selectedUserModal, users]);

  const stats = getStats();
  const isOpen = isAdminPanelOpen ?? isAdminOpen ?? false;
  
  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);

  if (!isOpen || !isAuthorizedAdmin) return null;

  // Categorized Navigation Structure (Concise, clean labels without button clutter)
  const navSections = [
    {
      title: 'Overview',
      items: [
        { id: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard, badge: null },
      ]
    },
    {
      title: 'User Management',
      items: [
        { 
          id: '/admin/all-user-management', 
          label: 'ইউজার ম্যানেজমেন্ট', 
          icon: Users, 
          badge: 'Master', 
          highlight: true
        },
        { 
          id: '/admin/gold-crown', 
          label: 'Gold Crown ও পেমেন্ট', 
          icon: Crown, 
          badge: stats.pendingGoldCrownRequests > 0 ? `${stats.pendingGoldCrownRequests}` : `${stats.goldCrownUsers}`, 
          alert: stats.pendingGoldCrownRequests > 0 
        },
        { 
          id: '/admin/verification', 
          label: 'ব্লু ব্যাজ ভেরিফিকেশন', 
          icon: CheckCircle2, 
          badge: stats.pendingVerifications > 0 ? `${stats.pendingVerifications}` : `${stats.verifiedUsers}`, 
          alert: stats.pendingVerifications > 0 
        },
      ]
    },
    {
      title: 'Automation & Access',
      items: [
        { id: '/admin/automatic-follow', label: 'অটো-ফলো লক', icon: Lock, badge: 'Active' },
        { id: '/admin/admins', label: 'এডমিন অফিসার্স', icon: Shield, badge: null },
        { id: '/admin/analytics', label: 'অ্যানালিটিক্স', icon: TrendingUp, badge: null },
      ]
    },
    {
      title: 'Content & Safety',
      items: [
        { id: '/admin/reports', label: 'ইউজার রিপোর্টস', icon: ShieldAlert, badge: stats.pendingReports > 0 ? `${stats.pendingReports}` : null, alert: stats.pendingReports > 0 },
        { id: '/admin/posts', label: 'পোস্ট মডারেশন', icon: FileText, badge: `${stats.totalPosts}` },
        { id: '/admin/stories', label: 'স্টোরি মডারেশন', icon: Film, badge: `${stats.totalStories}` },
        { id: '/admin/comments', label: 'কমেন্ট মডারেশন', icon: MessageSquare, badge: null },
        { id: '/admin/explore', label: 'এক্সপ্লোর কিউরেশন', icon: Sparkles, badge: null },
      ]
    },
    {
      title: 'System & Security',
      items: [
        { id: '/admin/audit-logs', label: 'অডিট লগ', icon: Activity, badge: null },
        { id: '/admin/security', label: 'সিকিউরিটি ও পিন', icon: Lock, badge: null },
        { id: '/admin/settings', label: 'প্ল্যাটফর্ম সেটিংস', icon: Settings, badge: null },
      ]
    }
  ];

  // Flattened nav items for title lookup
  const allNavItems = navSections.flatMap(sec => sec.items);
  const currentNav = allNavItems.find(item => item.id === currentAdminRoute) || allNavItems[0];

  const handleNavigateToBoosterWithUser = (userUid: string) => {
    setBoosterUserUid(userUid);
    setCurrentAdminRoute('/admin/booster');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black select-none font-sans overflow-hidden">
      {/* Strict Android Phone Container (360px - 430px max width) */}
      <div className="w-full max-w-[430px] h-full bg-neutral-50 dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 flex flex-col relative overflow-hidden shadow-2xl sm:border-x border-neutral-800">
        
        {/* If not authenticated via PIN/biometrics, render AdminLoginScreen */}
        {!isAdminAuthenticated ? (
          <AdminLoginScreen />
        ) : (
          <>
            {/* 1. Compact Header Bar */}
            <div className="w-full h-12 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between z-30 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                {currentAdminRoute !== '/admin/dashboard' ? (
                  <button
                    onClick={() => setCurrentAdminRoute('/admin/dashboard')}
                    className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 active:scale-95 transition-transform shrink-0"
                    aria-label="Back to Dashboard"
                  >
                    <ArrowLeft size={17} />
                  </button>
                ) : (
                  <button
                    onClick={() => setIsDrawerOpen(true)}
                    className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 active:scale-95 transition-transform shrink-0"
                    aria-label="Open Admin Menu"
                  >
                    <Menu size={17} />
                  </button>
                )}

                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs tracking-tight truncate text-neutral-900 dark:text-white leading-tight">
                    {currentNav.label}
                  </span>
                  <span className="text-[9px] text-amber-600 dark:text-amber-400 font-semibold tracking-wide truncate">
                    Social City Admin
                  </span>
                </div>
              </div>

              {/* Right Header Actions */}
              <div className="flex items-center space-x-1.5 shrink-0">
                <button
                  onClick={() => setIsDrawerOpen(true)}
                  className="p-1.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 active:scale-95 transition-all relative"
                  title="All Sections"
                  aria-label="All Sections"
                >
                  <Menu size={16} />
                  {(stats.pendingReports > 0 || stats.pendingVerifications > 0 || stats.pendingGoldCrownRequests > 0) && (
                    <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-red-500" />
                  )}
                </button>

                <button
                  onClick={closeAdminPanel}
                  className="px-2.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 text-[11px] font-semibold active:scale-95 transition-all flex items-center space-x-1 whitespace-nowrap"
                >
                  <LogOut size={13} />
                  <span>Exit</span>
                </button>
              </div>
            </div>

            {/* 2. Main Screen Body Content */}
            <div className="flex-1 flex flex-col overflow-hidden relative">
              {currentAdminRoute === '/admin/dashboard' && (
                <AdminDashboardScreen onNavigate={route => setCurrentAdminRoute(route)} />
              )}
              {(currentAdminRoute === '/admin/all-user-management' || 
                currentAdminRoute === '/admin/users' || 
                currentAdminRoute === '/admin/booster' || 
                currentAdminRoute === '/admin/moderation-hub' ||
                currentAdminRoute === '/admin/moderation') && (
                <AdminAllUserManagementScreen 
                  initialUserUid={boosterUserUid}
                  onBackToDashboard={() => {
                    setBoosterUserUid(undefined);
                    setCurrentAdminRoute('/admin/dashboard');
                  }} 
                />
              )}
              {currentAdminRoute === '/admin/verification' && (
                <AdminVerificationScreen />
              )}
              {currentAdminRoute === '/admin/gold-crown' && (
                <AdminGoldCrownScreen />
              )}
              {currentAdminRoute === '/admin/automatic-follow' && (
                <AdminAutoFollowScreen />
              )}
              {currentAdminRoute === '/admin/reports' && (
                <AdminReportsScreen />
              )}
              {currentAdminRoute === '/admin/posts' && (
                <AdminPostsScreen />
              )}
              {currentAdminRoute === '/admin/stories' && (
                <AdminStoriesScreen />
              )}
              {currentAdminRoute === '/admin/comments' && (
                <AdminCommentsScreen />
              )}
              {currentAdminRoute === '/admin/explore' && (
                <AdminExploreScreen />
              )}
              {currentAdminRoute === '/admin/analytics' && (
                <AdminAnalyticsScreen />
              )}
              {currentAdminRoute === '/admin/admins' && (
                <AdminAdminsScreen />
              )}
              {currentAdminRoute === '/admin/audit-logs' && (
                <AdminAuditLogsScreen />
              )}
              {currentAdminRoute === '/admin/security' && (
                <AdminSecurityScreen />
              )}
              {currentAdminRoute === '/admin/settings' && (
                <AdminSettingsScreen />
              )}
            </div>

            {/* 3. Android Mobile Bottom Quick Access Bar */}
            <div className="w-full h-12 bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-t border-neutral-200 dark:border-neutral-800 px-1.5 flex items-center justify-around z-30 shrink-0">
              {[
                { id: '/admin/dashboard', label: 'হোম', icon: LayoutDashboard },
                { id: '/admin/all-user-management', label: 'ম্যানেজমেন্ট', icon: Users, highlight: true },
                { id: '/admin/gold-crown', label: 'ক্রাউন', icon: Crown, alert: stats.pendingGoldCrownRequests > 0 },
                { id: '/admin/reports', label: 'রিপোর্ট', icon: ShieldAlert, alert: stats.pendingReports > 0 },
                { id: '/admin/settings', label: 'সেটিংস', icon: Settings },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = currentAdminRoute === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setCurrentAdminRoute(tab.id)}
                    className={`flex flex-col items-center justify-center space-y-0.5 py-1 px-2.5 rounded-lg transition-colors relative whitespace-nowrap ${
                      isActive
                        ? tab.highlight ? 'text-amber-500 font-bold' : 'text-neutral-900 dark:text-white font-bold'
                        : 'text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200 font-medium'
                    }`}
                  >
                    <Icon size={18} className={tab.highlight && isActive ? 'text-amber-500' : ''} />
                    <span className="text-[10px] leading-tight">{tab.label}</span>
                    {tab.alert && (
                      <span className="absolute top-1 right-2 w-1.5 h-1.5 rounded-full bg-red-500" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* 4. Side-Sheet Drawer for Categorized Admin Modules */}
            <AnimatePresence>
              {isDrawerOpen && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setIsDrawerOpen(false)}
                    className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs"
                  />

                  <motion.div
                    initial={{ x: '-100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '-100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                    className="fixed top-0 bottom-0 left-0 w-[290px] max-w-[84vw] bg-white dark:bg-neutral-900 border-r border-neutral-200 dark:border-neutral-800 z-50 flex flex-col p-3.5 shadow-2xl overflow-hidden"
                  >
                    {/* Drawer Header */}
                    <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
                      <div className="flex items-center space-x-2">
                        <div className="p-1.5 rounded-xl bg-amber-500 text-black shadow-xs">
                          <Crown size={18} />
                        </div>
                        <div>
                          <span className="font-bold text-xs block text-neutral-900 dark:text-white">Social City</span>
                          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                            Admin Control
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsDrawerOpen(false)}
                        className="p-1.5 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        aria-label="Close Drawer"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    {/* Scrollable Nav List Categorized */}
                    <div className="flex-1 overflow-y-auto no-scrollbar py-2.5 space-y-3.5">
                      {navSections.map((section, idx) => (
                        <div key={idx} className="space-y-1">
                          <span className="text-[10px] font-semibold text-neutral-400 px-2 block">
                            {section.title}
                          </span>

                          <div className="space-y-0.5">
                            {section.items.map(item => {
                              const Icon = item.icon;
                              const isActive = currentAdminRoute === item.id;
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => {
                                    setCurrentAdminRoute(item.id);
                                    setIsDrawerOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors text-left ${
                                    isActive
                                      ? 'bg-amber-500 text-black shadow-2xs'
                                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/80'
                                  }`}
                                >
                                  <div className="flex items-center space-x-2.5 min-w-0">
                                    <Icon 
                                      size={15} 
                                      className={isActive ? 'text-black shrink-0' : item.highlight ? 'text-amber-500 shrink-0' : 'text-neutral-400 shrink-0'} 
                                    />
                                    <span className="truncate">{item.label}</span>
                                  </div>

                                  {item.badge && (
                                    <span className={`text-[10px] font-bold tabular-nums shrink-0 ml-2 ${
                                      isActive
                                        ? 'text-black/80'
                                        : item.alert
                                        ? 'text-rose-500'
                                        : item.highlight
                                        ? 'text-amber-500'
                                        : 'text-neutral-400'
                                    }`}>
                                      {item.badge}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Drawer Footer */}
                    <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800 shrink-0">
                      <button
                        onClick={() => {
                          setIsDrawerOpen(false);
                          lockAdminSession();
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center justify-center space-x-1.5 transition-colors"
                      >
                        <Lock size={13} />
                        <span>Lock Session</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* Global User Modal */}
            <AdminUserProfileModal
              user={liveSelectedUser}
              isOpen={!!selectedUserModal}
              onClose={() => setSelectedUserModal(null)}
            />
          </>
        )}
      </div>
    </div>
  );
};
