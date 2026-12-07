import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  UserProfile, 
  Post, 
  Story, 
  Comment,
  AdminRole, 
  AdminUser, 
  AuditLog, 
  ReportItem, 
  VerificationRequest, 
  ModerationAction, 
  AutoFollowConfig, 
  PlatformSettings, 
  AnnouncementItem,
  CountAdjustmentLog,
  PaymentGatewaySettings,
  GoldCrownPurchaseRequest,
  HologramRingStyle
} from '../types';
import { 
  INITIAL_ADMIN_USERS, 
  INITIAL_AUDIT_LOGS, 
  INITIAL_REPORTS, 
  INITIAL_VERIFICATION_REQUESTS, 
  INITIAL_MODERATION_ACTIONS, 
  INITIAL_AUTO_FOLLOW_CONFIG, 
  INITIAL_PLATFORM_SETTINGS, 
  INITIAL_ANNOUNCEMENTS,
  INITIAL_PAYMENT_GATEWAY_SETTINGS,
  INITIAL_GOLD_CROWN_REQUESTS
} from '../data/adminSeedData';
import { useAuth } from './AuthContext';
import { db } from '../firebase/config';
import { 
  doc, 
  updateDoc, 
  setDoc, 
  deleteDoc, 
  collection, 
  onSnapshot, 
  serverTimestamp,
  query,
  orderBy,
  increment 
} from 'firebase/firestore';
import { sanitizeFirestoreData } from '../utils/firestoreUtils';
import { deleteTelegramMedia } from '../utils/telegramMedia';

interface AdminContextType {
  // Navigation & Auth
  isAdminOpen: boolean;
  isAdminPanelOpen: boolean;
  openAdminPanel: (initialRoute?: string) => void;
  closeAdminPanel: () => void;
  currentAdminRoute: string;
  setCurrentAdminRoute: (route: string) => void;
  isAdminAuthenticated: boolean;
  authenticateAdmin: (passcode: string) => boolean;
  deauthenticateAdmin: () => void;
  lockAdminSession: () => void;
  activeAdminRole: AdminRole;

  // Platform Entities
  users: UserProfile[];
  posts: Post[];
  stories: Story[];
  comments: Comment[];
  reports: ReportItem[];
  verificationRequests: VerificationRequest[];
  auditLogs: AuditLog[];
  moderationActions: ModerationAction[];
  autoFollowConfig: AutoFollowConfig;
  platformSettings: PlatformSettings;
  announcements: AnnouncementItem[];
  adminUsers: AdminUser[];
  countAdjustmentLogs: CountAdjustmentLog[];

  // User Management
  toggleUserGoldCrown: (targetUid: string, active: boolean, reason?: string, ringStyle?: HologramRingStyle) => Promise<void>;
  setUserHologramRing: (targetUid: string, ringStyle: HologramRingStyle, reason?: string) => Promise<void>;
  toggleUserVerification: (targetUid: string, verified: boolean, reason?: string) => Promise<void>;
  updateUserStatus: (targetUid: string, status: 'active' | 'restricted' | 'suspended' | 'banned', reason: string, durationDays?: number) => Promise<void>;
  banUser: (targetUid: string, reason?: string) => Promise<void>;
  unbanUser: (targetUid: string, reason?: string) => Promise<void>;
  deleteUserPermanently: (targetUid: string, reason?: string) => Promise<void>;
  updateUserRole: (targetUid: string, role: 'admin' | 'user', reason?: string) => Promise<void>;
  warnUser: (targetUid: string, reason: string, severity?: 'low' | 'medium' | 'high' | 'critical') => Promise<void>;
  adjustUserCount: (targetUid: string, field: 'followersCount' | 'followingCount' | 'postsCount' | 'totalLikesCount', newValue: number, reason: string) => Promise<void>;
  batchAdjustMetrics: (targetUid: string, metrics: { followersCount?: number; followingCount?: number; postsCount?: number; totalLikesCount?: number; customFollowersDisplay?: string; customFollowingDisplay?: string; customLikesDisplay?: string; customPostsDisplay?: string }, reason?: string) => Promise<void>;

  // Gold Crown Management
  getGoldCrownUsers: () => UserProfile[];
  goldCrownRequests: GoldCrownPurchaseRequest[];
  submitGoldCrownPurchase: (request: Omit<GoldCrownPurchaseRequest, 'id' | 'createdAt' | 'status'>) => Promise<string>;
  approveGoldCrownRequest: (requestId: string, adminNote?: string) => Promise<void>;
  rejectGoldCrownRequest: (requestId: string, reason: string) => Promise<void>;

  // Payment & Billing Settings
  paymentSettings: PaymentGatewaySettings;
  updatePaymentSettings: (settings: Partial<PaymentGatewaySettings>) => Promise<void>;

  // Auto Follow & Follow Lock Management
  updateAutoFollowConfig: (config: Partial<AutoFollowConfig>) => Promise<void>;
  toggleAdminInAutoFollow: (adminUid: string, active: boolean) => Promise<void>;
  toggleFollowLockUser: (targetUid: string, locked: boolean) => Promise<void>;
  isUserFollowLocked: (targetUid: string) => boolean;
  applyAutoFollowToAllExistingUsers: () => Promise<number>;
  saveAllAdminChanges: () => Promise<void>;

  // Content Management
  addPost: (newPost: Post) => Promise<void>;
  updatePostMetrics: (postId: string, metrics: { likesCount?: number; commentsCount?: number }) => Promise<void>;
  deletePost: (postId: string, reason: string) => Promise<void>;
  restorePost: (postId: string) => Promise<void>;
  toggleFeaturedPost: (postId: string) => Promise<void>;
  deleteStory: (storyId: string, reason: string) => Promise<void>;
  deleteComment: (commentId: string, reason: string) => Promise<void>;

  // Reports Management
  submitReport: (report: Omit<ReportItem, 'id' | 'createdAt' | 'status'>) => Promise<string>;
  resolveReport: (reportId: string, resolutionAction: string, note?: string) => Promise<void>;
  dismissReport: (reportId: string, reason?: string) => Promise<void>;

  // Verification Management
  submitVerificationRequest: (req: Omit<VerificationRequest, 'id' | 'createdAt' | 'status'>) => Promise<string>;
  reviewVerificationRequest: (requestId: string, approved: boolean, reason?: string) => Promise<void>;

  // Settings & Announcements
  updatePlatformSettings: (settings: Partial<PlatformSettings>) => Promise<void>;
  createAnnouncement: (announcement: Omit<AnnouncementItem, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  toggleAnnouncement: (id: string, active: boolean) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;

  // Admin Management
  addAdminUser: (userId: string, role: AdminRole, permissions: string[]) => Promise<void>;
  removeAdminUser: (adminDocId: string) => Promise<void>;
  updateAdminRole: (adminDocId: string, role: AdminRole, permissions: string[]) => Promise<void>;

  // Search & Filter Helpers
  getStats: () => {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    bannedUsers: number;
    goldCrownUsers: number;
    verifiedUsers: number;
    totalPosts: number;
    totalStories: number;
    totalLikes: number;
    totalComments: number;
    pendingReports: number;
    pendingVerifications: number;
    pendingGoldCrownRequests: number;
    totalAuditLogs: number;
  };
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, allAccounts, updateUserProfile, updateAnyUserProfile, removeAccountByAdmin } = useAuth();

  // Admin routing & authentication state
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [currentAdminRoute, setCurrentAdminRoute] = useState<string>('/admin/dashboard');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(true); // Default enabled for admin user
  const [activeAdminRole, setActiveAdminRole] = useState<AdminRole>('super_admin');

  // Platform Entities State with local storage persistence
  const [users, setUsers] = useState<UserProfile[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_users');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_posts');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [stories, setStories] = useState<Story[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_stories');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [comments, setComments] = useState<Comment[]>([]);

  const [reports, setReports] = useState<ReportItem[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_reports');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_REPORTS;
  });

  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_verifications');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_VERIFICATION_REQUESTS;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_audit_logs');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_AUDIT_LOGS;
  });

  const [moderationActions, setModerationActions] = useState<ModerationAction[]>(INITIAL_MODERATION_ACTIONS);

  const [autoFollowConfig, setAutoFollowConfig] = useState<AutoFollowConfig>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_auto_follow');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_AUTO_FOLLOW_CONFIG;
  });

  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_platform_settings');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PLATFORM_SETTINGS;
  });

  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_announcements');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_ANNOUNCEMENTS;
  });

  const [paymentSettings, setPaymentSettings] = useState<PaymentGatewaySettings>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_payment_settings');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PAYMENT_GATEWAY_SETTINGS;
  });

  const [goldCrownRequests, setGoldCrownRequests] = useState<GoldCrownPurchaseRequest[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_admin_gold_crown_requests');
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_GOLD_CROWN_REQUESTS;
  });

  const [adminUsers, setAdminUsers] = useState<AdminUser[]>(INITIAL_ADMIN_USERS);
  const [countAdjustmentLogs, setCountAdjustmentLogs] = useState<CountAdjustmentLog[]>([]);

  // Automatically keep AdminContext users merged with AuthContext allAccounts
  useEffect(() => {
    if (allAccounts && allAccounts.length > 0) {
      setUsers(prev => {
        const map = new Map<string, UserProfile>();
        prev.forEach(u => map.set(u.uid, u));
        allAccounts.forEach(u => {
          const existing = map.get(u.uid);
          map.set(u.uid, { ...existing, ...u });
        });
        const merged = Array.from(map.values());
        try {
          localStorage.setItem('aissymon_admin_users', JSON.stringify(merged));
        } catch (e) {}
        return merged;
      });
    }
  }, [allAccounts]);

  // Live Firestore Synchronization for All Admin Entities in Real Time
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    try {
      // 1. Live Users synchronization
      const usersColRef = collection(db, 'users');
      const unsubUsers = onSnapshot(usersColRef, (snapshot) => {
        const liveUsersMap = new Map<string, UserProfile>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const uid = data?.uid || docSnap.id;
          if (uid) {
            liveUsersMap.set(uid, { ...data, uid } as UserProfile);
          }
        });

        const merged = Array.from(liveUsersMap.values());
        setUsers(merged);
        try {
          localStorage.setItem('aissymon_admin_users', JSON.stringify(merged));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin users live sync note:', err.message);
      });
      unsubs.push(unsubUsers);

      // 2. Live Posts synchronization
      const postsColRef = collection(db, 'posts');
      const unsubPosts = onSnapshot(postsColRef, (snapshot) => {
        const postsMap = new Map<string, Post>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          postsMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
          } as Post);
        });

        // Merge locally cached posts
        try {
          const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
          cached.forEach(cp => {
            if (cp && cp.id && !postsMap.has(cp.id)) {
              postsMap.set(cp.id, {
                ...cp,
                createdAt: new Date(cp.createdAt || Date.now()),
              });
            }
          });
        } catch {}

        const livePosts = Array.from(postsMap.values());
        livePosts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setPosts(livePosts);
        try {
          localStorage.setItem('aissymon_admin_posts', JSON.stringify(livePosts));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin posts sync note:', err.message);
      });
      unsubs.push(unsubPosts);

      // 3. Live Stories synchronization
      const storiesColRef = collection(db, 'stories');
      const unsubStories = onSnapshot(storiesColRef, (snapshot) => {
        const storiesMap = new Map<string, Story>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          storiesMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            expiresAt: data.expiresAt?.toDate ? data.expiresAt.toDate() : new Date(data.expiresAt || Date.now() + 86400000),
          } as Story);
        });
        const liveStories = Array.from(storiesMap.values());
        setStories(liveStories);
        try {
          localStorage.setItem('aissymon_admin_stories', JSON.stringify(liveStories));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin stories sync note:', err.message);
      });
      unsubs.push(unsubStories);

      // 4. Live Comments synchronization
      const commentsColRef = collection(db, 'comments');
      const unsubComments = onSnapshot(commentsColRef, (snapshot) => {
        const commentsMap = new Map<string, Comment>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && docSnap.id) {
            commentsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            } as Comment);
          }
        });
        setComments(Array.from(commentsMap.values()));
      }, (err) => {
        console.warn('Admin comments sync note:', err.message);
      });
      unsubs.push(unsubComments);

      // 5. Live Reports synchronization
      const reportsColRef = collection(db, 'reports');
      const unsubReports = onSnapshot(reportsColRef, (snapshot) => {
        const reportsMap = new Map<string, ReportItem>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            reportsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            });
          }
        });
        const liveReports = Array.from(reportsMap.values());
        liveReports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setReports(liveReports);
        try {
          localStorage.setItem('aissymon_admin_reports', JSON.stringify(liveReports));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin reports sync note:', err.message);
      });
      unsubs.push(unsubReports);

      // 6. Live Gold Crown Requests synchronization
      const goldCrownColRef = collection(db, 'goldCrownRequests');
      const unsubGoldCrown = onSnapshot(goldCrownColRef, (snapshot) => {
        const requestsMap = new Map<string, GoldCrownPurchaseRequest>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            requestsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
              reviewedAt: data.reviewedAt?.toDate ? data.reviewedAt.toDate() : data.reviewedAt ? new Date(data.reviewedAt) : undefined,
            });
          }
        });
        const liveRequests = Array.from(requestsMap.values());
        liveRequests.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setGoldCrownRequests(liveRequests);
        try {
          localStorage.setItem('aissymon_admin_gold_crown_requests', JSON.stringify(liveRequests));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin gold crown requests sync note:', err.message);
      });
      unsubs.push(unsubGoldCrown);

      // 7. Live Verification Requests synchronization
      const verifColRef = collection(db, 'verificationRequests');
      const unsubVerif = onSnapshot(verifColRef, (snapshot) => {
        const verifsMap = new Map<string, VerificationRequest>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            verifsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            });
          }
        });
        const liveVerifs = Array.from(verifsMap.values());
        liveVerifs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setVerificationRequests(liveVerifs);
        try {
          localStorage.setItem('aissymon_admin_verifications', JSON.stringify(liveVerifs));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin verifications sync note:', err.message);
      });
      unsubs.push(unsubVerif);

      // 8. Live Announcements synchronization
      const annColRef = collection(db, 'announcements');
      const unsubAnn = onSnapshot(annColRef, (snapshot) => {
        const annsMap = new Map<string, AnnouncementItem>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            annsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            });
          }
        });
        const liveAnns = Array.from(annsMap.values());
        setAnnouncements(liveAnns);
        try {
          localStorage.setItem('aissymon_admin_announcements', JSON.stringify(liveAnns));
        } catch (e) {}
      }, (err) => {
        console.warn('Admin announcements sync note:', err.message);
      });
      unsubs.push(unsubAnn);

      // 9. Live Payment Settings synchronization
      const paySettingDocRef = doc(db, 'paymentSettings', 'config');
      const unsubPaySettings = onSnapshot(paySettingDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as PaymentGatewaySettings;
          setPaymentSettings(prev => {
            const next = { ...prev, ...data };
            try {
              localStorage.setItem('aissymon_admin_payment_settings', JSON.stringify(next));
            } catch (e) {}
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin payment settings sync note:', err.message);
      });
      unsubs.push(unsubPaySettings);

      // 10. Live Platform Settings synchronization
      const platSettingDocRef = doc(db, 'platformSettings', 'general');
      const unsubPlatSettings = onSnapshot(platSettingDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as PlatformSettings;
          setPlatformSettings(prev => {
            const next = { ...prev, ...data };
            try {
              localStorage.setItem('aissymon_admin_platform_settings', JSON.stringify(next));
            } catch (e) {}
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin platform settings sync note:', err.message);
      });
      unsubs.push(unsubPlatSettings);

      // 11. Live Auto-Follow Config synchronization
      const autoFollowDocRef = doc(db, 'platformSettings', 'autoFollow');
      const unsubAutoFollow = onSnapshot(autoFollowDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as AutoFollowConfig;
          setAutoFollowConfig(prev => {
            const next = { ...prev, ...data };
            try {
              localStorage.setItem('aissymon_admin_auto_follow', JSON.stringify(next));
            } catch (e) {}
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin auto follow sync note:', err.message);
      });
      unsubs.push(unsubAutoFollow);

      // 12. Live Admin Users synchronization
      const adminUsersColRef = collection(db, 'adminUsers');
      const unsubAdminUsers = onSnapshot(adminUsersColRef, (snapshot) => {
        const adminsMap = new Map<string, AdminUser>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            adminsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            });
          }
        });
        setAdminUsers(Array.from(adminsMap.values()));
      }, (err) => {
        console.warn('Admin users directory sync note:', err.message);
      });
      unsubs.push(unsubAdminUsers);

      // 13. Live Audit Logs synchronization
      const auditColRef = collection(db, 'adminAuditLogs');
      const unsubAudit = onSnapshot(auditColRef, (snapshot) => {
        const logsMap = new Map<string, AuditLog>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            logsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              timestamp: data.timestamp?.toDate ? data.timestamp.toDate() : new Date(data.timestamp || Date.now()),
            });
          }
        });
        const liveLogs = Array.from(logsMap.values());
        liveLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setAuditLogs(liveLogs);
      }, (err) => {
        console.warn('Admin audit logs sync note:', err.message);
      });
      unsubs.push(unsubAudit);

    } catch (e) {
      console.warn('Admin Firestore real-time listeners initialization error:', e);
    }

    return () => {
      unsubs.forEach(unsub => {
        try { unsub(); } catch (e) {}
      });
    };
  }, []);

  // Sync users state across context and storage
  useEffect(() => {
    localStorage.setItem('aissymon_admin_users', JSON.stringify(users));
  }, [users]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_posts', JSON.stringify(posts));
  }, [posts]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_reports', JSON.stringify(reports));
  }, [reports]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_audit_logs', JSON.stringify(auditLogs));
  }, [auditLogs]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_auto_follow', JSON.stringify(autoFollowConfig));
  }, [autoFollowConfig]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_platform_settings', JSON.stringify(platformSettings));
  }, [platformSettings]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_announcements', JSON.stringify(announcements));
  }, [announcements]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_payment_settings', JSON.stringify(paymentSettings));
  }, [paymentSettings]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_gold_crown_requests', JSON.stringify(goldCrownRequests));
  }, [goldCrownRequests]);

  useEffect(() => {
    localStorage.setItem('aissymon_admin_verifications', JSON.stringify(verificationRequests));
  }, [verificationRequests]);

  // Helper to record an immutable Audit Log
  const recordAuditLog = (
    action: string,
    targetType: AuditLog['targetType'],
    targetId?: string,
    targetName?: string,
    reason?: string,
    previousState?: any,
    newState?: any
  ) => {
    const newLog: AuditLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      adminId: currentUser?.uid || 'unknown_admin',
      adminUsername: currentUser?.username || 'admin',
      adminRole: activeAdminRole,
      action,
      targetType,
      targetId,
      targetName,
      reason: reason || 'Admin operation executed',
      previousState,
      newState,
      timestamp: new Date(),
    };
    setAuditLogs(prev => [newLog, ...prev.filter(l => l.id !== newLog.id)]);

    // Async write to Firestore collection "adminAuditLogs"
    try {
      const logRef = doc(db, 'adminAuditLogs', newLog.id);
      setDoc(logRef, {
        ...newLog,
        timestamp: serverTimestamp(),
      }).catch(err => console.warn('Firestore Audit Log sync deferred:', err));
    } catch (e) {
      console.warn('Audit log write error:', e);
    }
  };

  // Open & Close Admin Panel with strict role authentication
  const openAdminPanel = (initialRoute: string = '/admin/dashboard') => {
    const role = currentUser?.role?.toLowerCase()?.trim() || '';
    const isAuthorized = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);
    if (!isAuthorized) {
      console.warn('Security Alert: Unauthorized access attempt to Admin Suite blocked. Only verified database admins can access.');
      return;
    }
    setCurrentAdminRoute(initialRoute);
    setIsAdminAuthenticated(true);
    setIsAdminOpen(true);
  };

  const closeAdminPanel = () => {
    setIsAdminOpen(false);
  };

  // Strict Admin Verification (Strictly tied to user database role)
  const authenticateAdmin = (_passcode?: string): boolean => {
    const role = currentUser?.role?.toLowerCase()?.trim() || '';
    const isAuthorized = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);
    if (isAuthorized) {
      setIsAdminAuthenticated(true);
      return true;
    }
    setIsAdminAuthenticated(false);
    return false;
  };

  const deauthenticateAdmin = () => {
    setIsAdminAuthenticated(false);
  };

  // 1. User Management Actions
  const toggleUserGoldCrown = async (targetUid: string, active: boolean, reason?: string, ringStyle?: HologramRingStyle) => {
    const targetUser = users.find(u => u.uid === targetUid) || allAccounts.find(u => u.uid === targetUid);
    const prevVal = targetUser?.hasGoldCrown || false;
    const assignedStyle = ringStyle || targetUser?.hologramRingStyle || 'silver_celestial';

    setUsers(prev => {
      const exists = prev.some(u => u.uid === targetUid);
      if (exists) {
        return prev.map(u => (u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: active, 
          hologramRingStyle: active ? assignedStyle : u.hologramRingStyle 
        } : u));
      } else if (targetUser) {
        return [...prev, { ...targetUser, hasGoldCrown: active, hologramRingStyle: active ? assignedStyle : targetUser.hologramRingStyle }];
      }
      return prev;
    });

    // Synchronize to AuthContext so all live views (Profile, Explore, Search, Feed) update instantly
    await updateAnyUserProfile(targetUid, { 
      hasGoldCrown: active, 
      ...(active ? { hologramRingStyle: assignedStyle } : {}) 
    });

    // Directly persist to local storage for instantaneous offline & reload persistence
    try {
      const regAccountsRaw = localStorage.getItem('aissymon_registered_accounts');
      if (regAccountsRaw) {
        const regAccounts = JSON.parse(regAccountsRaw) as UserProfile[];
        const updated = regAccounts.map(u => u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: active, 
          ...(active ? { hologramRingStyle: assignedStyle } : {}) 
        } : u);
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(updated));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          localStorage.setItem('aissymon_active_profile', JSON.stringify({ 
            ...activeProf, 
            hasGoldCrown: active, 
            ...(active ? { hologramRingStyle: assignedStyle } : {}) 
          }));
        }
      }
      const adminUsersRaw = localStorage.getItem('aissymon_admin_users');
      if (adminUsersRaw) {
        const adminUsersList = JSON.parse(adminUsersRaw) as UserProfile[];
        const updated = adminUsersList.map(u => u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: active, 
          ...(active ? { hologramRingStyle: assignedStyle } : {}) 
        } : u);
        localStorage.setItem('aissymon_admin_users', JSON.stringify(updated));
      }
    } catch (e) {
      console.warn('Local storage sync note:', e);
    }

    recordAuditLog(
      active ? 'ACTIVATE_GOLD_CROWN' : 'DEACTIVATE_GOLD_CROWN',
      'user',
      targetUid,
      targetUser?.username || targetUid,
      reason || (active ? `Admin granted Gold Crown privileges (${assignedStyle})` : 'Admin revoked Gold Crown privileges'),
      { hasGoldCrown: prevVal },
      { hasGoldCrown: active, hologramRingStyle: assignedStyle }
    );

    // Sync to Firestore using setDoc with merge: true so it never throws if document is new
    try {
      const userRef = doc(db, 'users', targetUid);
      const updateData: Record<string, any> = { 
        hasGoldCrown: active,
        updatedAt: serverTimestamp(),
      };
      if (active && assignedStyle) {
        updateData.hologramRingStyle = assignedStyle;
      }
      await setDoc(userRef, updateData, { merge: true });
    } catch (e) {
      console.warn('Firestore user update deferred:', e);
    }
  };

  const setUserHologramRing = async (targetUid: string, ringStyle: HologramRingStyle, reason?: string) => {
    const targetUser = users.find(u => u.uid === targetUid) || allAccounts.find(u => u.uid === targetUid);
    const prevStyle = targetUser?.hologramRingStyle || 'silver_celestial';

    setUsers(prev => {
      const exists = prev.some(u => u.uid === targetUid);
      if (exists) {
        return prev.map(u => (u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: true, 
          hologramRingStyle: ringStyle 
        } : u));
      } else if (targetUser) {
        return [...prev, { ...targetUser, hasGoldCrown: true, hologramRingStyle: ringStyle }];
      }
      return prev;
    });

    // Synchronize to AuthContext so all live views (Profile, Explore, Search, Feed) update instantly
    await updateAnyUserProfile(targetUid, { 
      hasGoldCrown: true, 
      hologramRingStyle: ringStyle 
    });

    // Directly persist to local storage for instantaneous offline & reload persistence
    try {
      const regAccountsRaw = localStorage.getItem('aissymon_registered_accounts');
      if (regAccountsRaw) {
        const regAccounts = JSON.parse(regAccountsRaw) as UserProfile[];
        const updated = regAccounts.map(u => u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: true, 
          hologramRingStyle: ringStyle 
        } : u);
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(updated));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          localStorage.setItem('aissymon_active_profile', JSON.stringify({ 
            ...activeProf, 
            hasGoldCrown: true, 
            hologramRingStyle: ringStyle 
          }));
        }
      }
      const adminUsersRaw = localStorage.getItem('aissymon_admin_users');
      if (adminUsersRaw) {
        const adminUsersList = JSON.parse(adminUsersRaw) as UserProfile[];
        const updated = adminUsersList.map(u => u.uid === targetUid ? { 
          ...u, 
          hasGoldCrown: true, 
          hologramRingStyle: ringStyle 
        } : u);
        localStorage.setItem('aissymon_admin_users', JSON.stringify(updated));
      }
    } catch (e) {
      console.warn('Local storage sync note:', e);
    }

    recordAuditLog(
      'UPDATE_HOLOGRAM_RING',
      'user',
      targetUid,
      targetUser?.username || targetUid,
      reason || `Admin updated hologram ring style to ${ringStyle}`,
      { hologramRingStyle: prevStyle },
      { hologramRingStyle: ringStyle, hasGoldCrown: true }
    );

    // Sync to Firestore using setDoc with merge: true so it never throws if document is new
    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, { 
        hasGoldCrown: true, 
        hologramRingStyle: ringStyle,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore hologram ring update deferred:', e);
    }
  };

  const toggleUserVerification = async (targetUid: string, verified: boolean, reason?: string) => {
    const targetUser = users.find(u => u.uid === targetUid);
    const prevVal = targetUser?.isVerified || false;

    setUsers(prev =>
      prev.map(u => (u.uid === targetUid ? { ...u, isVerified: verified } : u))
    );

    // Synchronize to AuthContext immediately
    await updateAnyUserProfile(targetUid, { isVerified: verified });

    // Directly persist to local storage for instantaneous offline & reload persistence
    try {
      const regAccountsRaw = localStorage.getItem('aissymon_registered_accounts');
      if (regAccountsRaw) {
        const regAccounts = JSON.parse(regAccountsRaw) as UserProfile[];
        const updated = regAccounts.map(u => u.uid === targetUid ? { ...u, isVerified: verified } : u);
        localStorage.setItem('aissymon_registered_accounts', JSON.stringify(updated));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          localStorage.setItem('aissymon_active_profile', JSON.stringify({ ...activeProf, isVerified: verified }));
        }
      }
    } catch (e) {
      console.warn('Local storage sync note:', e);
    }

    recordAuditLog(
      verified ? 'GRANT_VERIFICATION' : 'REVOKE_VERIFICATION',
      'verification',
      targetUid,
      targetUser?.username || targetUid,
      reason || (verified ? 'Admin granted official verified badge' : 'Admin revoked verified badge'),
      { isVerified: prevVal },
      { isVerified: verified }
    );

    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, { 
        isVerified: verified,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn(e);
    }
  };

  const updateUserStatus = async (
    targetUid: string,
    status: 'active' | 'restricted' | 'suspended' | 'banned',
    reason: string,
    durationDays?: number
  ) => {
    const targetUser = users.find(u => u.uid === targetUid);
    const prevStatus = targetUser?.accountStatus || 'active';

    setUsers(prev =>
      prev.map(u => (u.uid === targetUid ? { ...u, accountStatus: status } : u))
    );

    const modAction: ModerationAction = {
      id: `mod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      targetId: targetUid,
      targetType: 'user',
      targetAuthorUsername: targetUser?.username,
      actionType: status === 'active' ? 'unban' : status === 'banned' ? 'ban' : status === 'suspended' ? 'suspend' : 'restrict',
      adminId: currentUser?.uid || 'admin_aissymon_001',
      adminUsername: currentUser?.username || 'aissymon_official',
      reason,
      severity: status === 'banned' ? 'critical' : status === 'suspended' ? 'high' : 'medium',
      durationDays,
      createdAt: new Date(),
    };
    setModerationActions(prev => [modAction, ...prev.filter(m => m.id !== modAction.id)]);

    recordAuditLog(
      `CHANGE_ACCOUNT_STATUS_${status.toUpperCase()}`,
      'user',
      targetUid,
      targetUser?.username || targetUid,
      reason,
      { accountStatus: prevStatus },
      { accountStatus: status, durationDays }
    );

    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, { accountStatus: status, updatedAt: serverTimestamp() }, { merge: true });
      await updateAnyUserProfile(targetUid, { accountStatus: status });
      const modRef = doc(db, 'moderationActions', modAction.id);
      await setDoc(modRef, {
        ...modAction,
        createdAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});
    } catch (e) {
      console.warn('updateUserStatus note:', e);
    }
  };

  const banUser = async (targetUid: string, reason?: string) => {
    await updateUserStatus(targetUid, 'banned', reason || 'Direct administrative ban enforced');
  };

  const unbanUser = async (targetUid: string, reason?: string) => {
    await updateUserStatus(targetUid, 'active', reason || 'Administrative unban - account restored to active');
  };

  const deleteUserPermanently = async (targetUid: string, reason?: string) => {
    const targetUser = users.find(u => u.uid === targetUid) || allAccounts.find(u => u.uid === targetUid);
    if (!targetUser) return;
    
    // Strict protection: Master Admin account cannot be removed or banned
    const targetRole = targetUser.role?.toLowerCase()?.trim() || '';
    if (
      ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(targetRole) ||
      targetUid === currentUser?.uid
    ) {
      throw new Error('মাস্টার এডমিন একাউন্ট ডিলিট বা ব্যান করা সম্পূর্ণ নিষিদ্ধ।');
    }

    setUsers(prev => {
      const filtered = prev.filter(u => u.uid !== targetUid);
      try {
        localStorage.setItem('aissymon_admin_users', JSON.stringify(filtered));
      } catch (e) {}
      return filtered;
    });

    try {
      if (removeAccountByAdmin) {
        await removeAccountByAdmin(targetUid);
      }
    } catch (e) {
      console.warn('removeAccountByAdmin note:', e);
    }

    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch (e) {
      console.warn('deleteDoc users error:', e);
    }

    // Delete all posts belonging to this deleted user
    const userPosts = posts.filter(p => p.authorId === targetUid || p.userId === targetUid);
    for (const p of userPosts) {
      try {
        await deletePost(p.id, 'User account permanently deleted by master admin');
      } catch (e) {}
    }

    recordAuditLog(
      'DELETE_USER_PERMANENTLY',
      'user',
      targetUid,
      targetUser.username || targetUid,
      reason || 'Permanent account and content removal by master admin',
      targetUser,
      null
    );

    window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
  };

  const updateUserRole = async (targetUid: string, role: 'admin' | 'user', reason?: string) => {
    if (role === 'admin') {
      console.warn('Security Policy Violation: Admin role elevation via UI/client is strictly forbidden. Admins must be set manually in Firebase Console.');
      return;
    }

    const targetUser = users.find(u => u.uid === targetUid);
    const prevRole = targetUser?.role || 'user';

    setUsers(prev =>
      prev.map(u => (u.uid === targetUid ? { ...u, role } : u))
    );

    setAdminUsers(prev => prev.filter(a => a.userId !== targetUid));

    recordAuditLog(
      'REVOKE_ADMIN_ACCESS',
      'user',
      targetUid,
      `@${targetUser?.username || targetUid}`,
      reason || `Updated account role from ${prevRole} to ${role.toUpperCase()}`,
      { role: prevRole },
      { role }
    );

    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, {
        role,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      const adminDocRef = doc(db, 'adminUsers', targetUid);
      await deleteDoc(adminDocRef).catch(() => {});
    } catch (e) {
      console.warn('Firestore update role note:', e);
    }
  };

  const warnUser = async (
    targetUid: string,
    reason: string,
    severity: 'low' | 'medium' | 'high' | 'critical' = 'low'
  ) => {
    const targetUser = users.find(u => u.uid === targetUid);
    const modAction: ModerationAction = {
      id: `mod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      targetId: targetUid,
      targetType: 'user',
      targetAuthorUsername: targetUser?.username,
      actionType: 'warn',
      adminId: currentUser?.uid || 'admin_aissymon_001',
      adminUsername: currentUser?.username || 'aissymon_official',
      reason,
      severity,
      createdAt: new Date(),
    };
    setModerationActions(prev => [modAction, ...prev.filter(m => m.id !== modAction.id)]);

    recordAuditLog(
      'WARN_USER',
      'user',
      targetUid,
      targetUser?.username || targetUid,
      reason,
      null,
      { warningSeverity: severity }
    );
  };

  // Safe Count Adjustment
  const adjustUserCount = async (
    targetUid: string,
    field: 'followersCount' | 'followingCount' | 'postsCount' | 'totalLikesCount',
    newValue: number,
    reason: string
  ) => {
    const targetUser = users.find(u => u.uid === targetUid);
    if (!targetUser) return;
    const beforeValue = targetUser[field] || 0;

    setUsers(prev =>
      prev.map(u => (u.uid === targetUid ? { ...u, [field]: newValue } : u))
    );

    const countLog: CountAdjustmentLog = {
      id: `count_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      targetUserId: targetUid,
      targetUsername: targetUser.username,
      field,
      beforeValue,
      newValue,
      reason,
      adminId: currentUser?.uid || 'admin_aissymon_001',
      adminUsername: currentUser?.username || 'aissymon_official',
      timestamp: new Date(),
    };
    setCountAdjustmentLogs(prev => [countLog, ...prev.filter(c => c.id !== countLog.id)]);

    recordAuditLog(
      'SAFE_COUNT_ADJUSTMENT',
      'count_adjustment',
      targetUid,
      `${targetUser.username} (${field})`,
      reason,
      { [field]: beforeValue },
      { [field]: newValue }
    );

    try {
      const userRef = doc(db, 'users', targetUid);
      await setDoc(userRef, { [field]: newValue, updatedAt: serverTimestamp() }, { merge: true });
      await updateAnyUserProfile(targetUid, { [field]: newValue });
      const logRef = doc(db, 'countAdjustmentLogs', countLog.id);
      await setDoc(logRef, { ...countLog, timestamp: serverTimestamp() }, { merge: true }).catch(() => {});
    } catch (e) {
      console.warn('adjustUserCount note:', e);
    }
  };

  const batchAdjustMetrics = async (
    targetUid: string,
    metrics: { 
      followersCount?: number; 
      followingCount?: number; 
      postsCount?: number; 
      totalLikesCount?: number;
      customFollowersDisplay?: string;
      customFollowingDisplay?: string;
      customLikesDisplay?: string;
      customPostsDisplay?: string;
    },
    reason: string = 'Administrative Custom Engagement Boost & Re-sync'
  ) => {
    const targetUser = users.find(u => u.uid === targetUid) || allAccounts.find(u => u.uid === targetUid);
    if (!targetUser) return;

    const previousState = {
      followersCount: targetUser.followersCount || 0,
      followingCount: targetUser.followingCount || 0,
      postsCount: targetUser.postsCount || 0,
      totalLikesCount: targetUser.totalLikesCount || 0,
    };

    const updatePayload: Record<string, any> = {};
    if (typeof metrics.followersCount === 'number' && !isNaN(metrics.followersCount)) {
      updatePayload.followersCount = Math.max(0, metrics.followersCount);
    }
    if (typeof metrics.followingCount === 'number' && !isNaN(metrics.followingCount)) {
      updatePayload.followingCount = Math.max(0, metrics.followingCount);
    }
    if (typeof metrics.postsCount === 'number' && !isNaN(metrics.postsCount)) {
      updatePayload.postsCount = Math.max(0, metrics.postsCount);
    }
    if (typeof metrics.totalLikesCount === 'number' && !isNaN(metrics.totalLikesCount)) {
      updatePayload.totalLikesCount = Math.max(0, metrics.totalLikesCount);
    }
    if (metrics.customFollowersDisplay !== undefined) {
      updatePayload.customFollowersDisplay = metrics.customFollowersDisplay;
    }
    if (metrics.customFollowingDisplay !== undefined) {
      updatePayload.customFollowingDisplay = metrics.customFollowingDisplay;
    }
    if (metrics.customLikesDisplay !== undefined) {
      updatePayload.customLikesDisplay = metrics.customLikesDisplay;
    }
    if (metrics.customPostsDisplay !== undefined) {
      updatePayload.customPostsDisplay = metrics.customPostsDisplay;
    }

    setUsers(prev => {
      const updated = prev.map(u => (u.uid === targetUid ? { ...u, ...updatePayload } : u));
      try {
        localStorage.setItem('aissymon_admin_users', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // Record count logs for changed fields
    Object.entries(updatePayload).forEach(([field, val]) => {
      if (typeof val === 'number') {
        const countLog: CountAdjustmentLog = {
          id: `count_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          targetUserId: targetUid,
          targetUsername: targetUser.username,
          field: field as any,
          beforeValue: (targetUser as any)[field] || 0,
          newValue: val,
          reason,
          adminId: currentUser?.uid || 'admin_aissymon_001',
          adminUsername: currentUser?.username || 'aissymon_official',
          timestamp: new Date(),
        };
        setCountAdjustmentLogs(prev => [countLog, ...prev.filter(c => c.id !== countLog.id)]);
      }
    });

    recordAuditLog(
      'BATCH_METRICS_BOOST',
      'count_adjustment',
      targetUid,
      `${targetUser.username} (Batch Boost)`,
      reason,
      previousState,
      updatePayload
    );

    // Synchronize to AuthContext so all live views (Profile, Explore, Search, Feed) update instantly
    await updateAnyUserProfile(targetUid, updatePayload);

    try {
      const userRef = doc(db, 'users', targetUid);
      const cleanPayload = sanitizeFirestoreData({
        ...updatePayload,
        updatedAt: serverTimestamp(),
      });
      await setDoc(userRef, cleanPayload, { merge: true });
    } catch (e) {
      console.warn('Batch metrics Firestore update warning:', e);
    }
  };

  // 2. Gold Crown Helper & Purchase Requests
  const getGoldCrownUsers = () => {
    return users.filter(u => u.hasGoldCrown);
  };

  const submitGoldCrownPurchase = async (
    requestData: Omit<GoldCrownPurchaseRequest, 'id' | 'createdAt' | 'status'>
  ): Promise<string> => {
    const newReq: GoldCrownPurchaseRequest = {
      ...requestData,
      id: `gcr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      status: 'pending',
      createdAt: new Date(),
    };

    setGoldCrownRequests(prev => [newReq, ...prev.filter(r => r.id !== newReq.id)]);

    try {
      const reqRef = doc(db, 'goldCrownRequests', newReq.id);
      await setDoc(reqRef, {
        ...newReq,
        createdAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore gold crown request note:', e);
    }

    // Record user audit / activity
    recordAuditLog(
      'SUBMIT_GOLD_CROWN_PURCHASE',
      'user',
      requestData.userId,
      requestData.username,
      `Submitted purchase request via ${requestData.method.toUpperCase()} (TrxID: ${requestData.trxId}) for ${requestData.packageName}`,
      null,
      newReq
    );

    return newReq.id;
  };

  const approveGoldCrownRequest = async (requestId: string, adminNote?: string) => {
    const req = goldCrownRequests.find(r => r.id === requestId);
    if (!req) return;

    setGoldCrownRequests(prev =>
      prev.map(r => (r.id === requestId ? {
        ...r,
        status: 'approved',
        adminNote: adminNote || 'Approved by Admin',
        reviewedAt: new Date(),
        reviewedBy: currentUser?.username || 'aissymon_official'
      } : r))
    );

    try {
      const reqRef = doc(db, 'goldCrownRequests', requestId);
      await setDoc(reqRef, {
        status: 'approved',
        adminNote: adminNote || 'Approved by Admin',
        reviewedAt: serverTimestamp(),
        reviewedBy: currentUser?.username || 'aissymon_official'
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore approve request note:', e);
    }

    // Grant gold crown to target user
    await toggleUserGoldCrown(
      req.userId, 
      true, 
      `Approved Gold Crown VIP Payment (TrxID: ${req.trxId}, Method: ${req.method.toUpperCase()})`
    );

    recordAuditLog(
      'APPROVE_GOLD_CROWN_PURCHASE',
      'user',
      req.userId,
      req.username,
      `Approved ${req.packageName} purchase (TrxID: ${req.trxId})`,
      { status: 'pending' },
      { status: 'approved', adminNote }
    );
  };

  const rejectGoldCrownRequest = async (requestId: string, reason: string) => {
    const req = goldCrownRequests.find(r => r.id === requestId);
    if (!req) return;

    setGoldCrownRequests(prev =>
      prev.map(r => (r.id === requestId ? {
        ...r,
        status: 'rejected',
        adminNote: reason,
        reviewedAt: new Date(),
        reviewedBy: currentUser?.username || 'aissymon_official'
      } : r))
    );

    try {
      const reqRef = doc(db, 'goldCrownRequests', requestId);
      await setDoc(reqRef, {
        status: 'rejected',
        adminNote: reason,
        reviewedAt: serverTimestamp(),
        reviewedBy: currentUser?.username || 'aissymon_official'
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore reject request note:', e);
    }

    recordAuditLog(
      'REJECT_GOLD_CROWN_PURCHASE',
      'user',
      req.userId,
      req.username,
      `Rejected ${req.packageName} request (TrxID: ${req.trxId}). Reason: ${reason}`,
      { status: 'pending' },
      { status: 'rejected', reason }
    );
  };

  const updatePaymentSettings = async (settings: Partial<PaymentGatewaySettings>) => {
    const prev = paymentSettings;
    const updated: PaymentGatewaySettings = {
      ...paymentSettings,
      ...settings,
      updatedAt: new Date(),
      updatedBy: currentUser?.uid || 'admin_aissymon_001',
    };
    setPaymentSettings(updated);

    try {
      const payRef = doc(db, 'paymentSettings', 'config');
      await setDoc(payRef, {
        ...updated,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore payment settings note:', e);
    }

    recordAuditLog(
      'UPDATE_PAYMENT_GATEWAY_SETTINGS',
      'settings',
      'payment_gateway',
      'bKash / Nagad / Rocket Gateway Config',
      'Updated payment phone numbers, packages and payment instructions',
      prev,
      updated
    );
  };

  // 3. Automatic Admin Follow & Follow Lock Actions
  const updateAutoFollowConfig = async (config: Partial<AutoFollowConfig>) => {
    const prev = autoFollowConfig;
    const updated = {
      ...autoFollowConfig,
      ...config,
      updatedAt: new Date(),
      updatedBy: currentUser?.uid || 'admin_aissymon_001',
    };
    setAutoFollowConfig(updated);
    try {
      localStorage.setItem('aissymon_admin_auto_follow', JSON.stringify(updated));
      if (updated.followLockedUserIds || updated.adminUserIds) {
        const lockedList = Array.from(new Set([...(updated.followLockedUserIds || []), ...updated.adminUserIds]));
        localStorage.setItem('aissymon_follow_locked_ids', JSON.stringify(lockedList));
      }
      const autoRef = doc(db, 'platformSettings', 'autoFollow');
      await setDoc(autoRef, {
        ...updated,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('Storage sync error:', e);
    }

    recordAuditLog(
      'UPDATE_AUTO_FOLLOW_CONFIG',
      'auto_follow',
      'config_auto_follow',
      'Platform Auto Follow & Follow Lock Settings',
      'Updated auto-follow configuration and follow lock targets',
      prev,
      updated
    );
  };

  const toggleFollowLockUser = async (targetUid: string, locked: boolean) => {
    const currentLocked = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || ['admin_aissymon_001'];
    let newLocked = [...currentLocked];
    if (locked && !newLocked.includes(targetUid)) {
      newLocked.push(targetUid);
    } else if (!locked) {
      newLocked = newLocked.filter(id => id !== targetUid);
    }
    
    // Ensure admin user IDs are also preserved
    const newAdminUids = locked
      ? Array.from(new Set([...autoFollowConfig.adminUserIds, targetUid]))
      : autoFollowConfig.adminUserIds.filter(id => id !== targetUid);

    await updateAutoFollowConfig({
      adminUserIds: newAdminUids,
      followLockedUserIds: newLocked,
      enabled: true,
      preventUnfollow: true,
    });

    setUsers(prev =>
      prev.map(u => (u.uid === targetUid ? { ...u, isMandatoryFollow: locked } : u))
    );
  };

  const isUserFollowLocked = (targetUid: string): boolean => {
    const lockedList = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || ['admin_aissymon_001'];
    return lockedList.includes(targetUid) || targetUid === 'admin_aissymon_001';
  };

  const toggleAdminInAutoFollow = async (adminUid: string, active: boolean) => {
    await toggleFollowLockUser(adminUid, active);
  };

  const applyAutoFollowToAllExistingUsers = async (): Promise<number> => {
    const targetAdmins = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || ['admin_aissymon_001'];
    let count = 0;

    // Update localStorage followings so every user automatically follows locked accounts
    try {
      const storedFollowingsRaw = localStorage.getItem('aissymon_user_followings');
      let followingsMap: Record<string, string[]> = storedFollowingsRaw ? JSON.parse(storedFollowingsRaw) : {};
      
      users.forEach(u => {
        const userFollowings = followingsMap[u.uid] || [];
        const combined = Array.from(new Set([...userFollowings, ...targetAdmins])).filter(id => id !== u.uid);
        followingsMap[u.uid] = combined;
        count += targetAdmins.length;
      });

      localStorage.setItem('aissymon_user_followings', JSON.stringify(followingsMap));
      localStorage.setItem('aissymon_follow_locked_ids', JSON.stringify(targetAdmins));
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));

      // Also persist to Firestore follows collection
      for (const u of users) {
        for (const adminId of targetAdmins) {
          if (u.uid !== adminId) {
            const followDocId = `${u.uid}_${adminId}`;
            setDoc(doc(db, 'follows', followDocId), {
              followerId: u.uid,
              followingId: adminId,
              isMandatoryAdminFollow: true,
              createdAt: serverTimestamp(),
            }, { merge: true }).catch(() => {});
          }
        }
      }
    } catch (e) {
      console.warn('Sync existing users error:', e);
    }

    recordAuditLog(
      'APPLY_AUTO_FOLLOW_TO_ALL_USERS',
      'auto_follow',
      'all_users',
      `${targetAdmins.length} Follow-Locked Accounts`,
      `Applied mandatory follow lock to ${users.length} registered accounts`,
      null,
      { affectedAccounts: users.length, targetAdmins }
    );
    return count;
  };

  // Master Global Save function for Admin modifications
  const saveAllAdminChanges = async (): Promise<void> => {
    try {
      localStorage.setItem('aissymon_admin_users', JSON.stringify(users));
      localStorage.setItem('aissymon_admin_posts', JSON.stringify(posts));
      localStorage.setItem('aissymon_admin_stories', JSON.stringify(stories));
      localStorage.setItem('aissymon_admin_auto_follow', JSON.stringify(autoFollowConfig));
      localStorage.setItem('aissymon_platform_settings', JSON.stringify(platformSettings));
      localStorage.setItem('aissymon_payment_settings', JSON.stringify(paymentSettings));
      
      const lockedList = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || ['admin_aissymon_001'];
      localStorage.setItem('aissymon_follow_locked_ids', JSON.stringify(lockedList));

      // Persist platformSettings, paymentSettings, and autoFollow to Firestore
      await setDoc(doc(db, 'platformSettings', 'general'), {
        ...platformSettings,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      await setDoc(doc(db, 'paymentSettings', 'config'), {
        ...paymentSettings,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      await setDoc(doc(db, 'platformSettings', 'autoFollow'), {
        ...autoFollowConfig,
        updatedAt: serverTimestamp(),
      }, { merge: true }).catch(() => {});

      // Broadcast global event across app
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      window.dispatchEvent(new StorageEvent('storage', { key: 'aissymon_admin_users' }));
    } catch (err) {
      console.error('saveAllAdminChanges error:', err);
    }
  };

  // 4. Content Management Actions
  const addPost = async (newPost: Post) => {
    setPosts(prev => [newPost, ...prev.filter(p => p.id !== newPost.id)]);
    try {
      const updated = [newPost, ...posts.filter(p => p.id !== newPost.id)];
      localStorage.setItem('aissymon_admin_posts', JSON.stringify(updated));
      const postRef = doc(db, 'posts', newPost.id);
      await setDoc(postRef, {
        ...newPost,
        createdAt: serverTimestamp(),
      }, { merge: true });
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('addPost error:', e);
    }
  };

  const updatePostMetrics = async (postId: string, metrics: { likesCount?: number; commentsCount?: number }) => {
    const targetPost = posts.find(p => p.id === postId);
    setPosts(prev =>
      prev.map(p => (p.id === postId ? { ...p, ...metrics } : p))
    );
    try {
      const updated = posts.map(p => (p.id === postId ? { ...p, ...metrics } : p));
      localStorage.setItem('aissymon_admin_posts', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      const postRef = doc(db, 'posts', postId);
      await setDoc(postRef, metrics, { merge: true }).catch(() => {});

      if (metrics.likesCount !== undefined && targetPost && targetPost.authorId) {
        const diff = metrics.likesCount - (targetPost.likesCount || 0);
        if (diff !== 0) {
          await setDoc(doc(db, 'users', targetPost.authorId), {
            totalLikesCount: increment(diff),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(() => {});

          setUsers(prev => prev.map(u => u.uid === targetPost.authorId ? {
            ...u,
            totalLikesCount: Math.max(0, (u.totalLikesCount || 0) + diff)
          } : u));
        }
      }
    } catch (e) {
      console.warn('updatePostMetrics error:', e);
    }
  };

  const deletePost = async (postId: string, reason: string) => {
    const targetPost = posts.find(p => p.id === postId);
    const updated = posts.filter(p => p.id !== postId);
    setPosts(updated);
    try {
      localStorage.setItem('aissymon_admin_posts', JSON.stringify(updated));
      try {
        const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        localStorage.setItem('aissymon_custom_posts', JSON.stringify(cached.filter(p => p.id !== postId)));
      } catch {}
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      await deleteDoc(doc(db, 'posts', postId)).catch(() => {});
    } catch (e) {
      console.warn('deletePost error:', e);
    }

    if (targetPost) {
      if (targetPost.telegramMessageId || targetPost.uniqueMediaId) {
        deleteTelegramMedia({
          telegramMessageId: targetPost.telegramMessageId,
          uniqueMediaId: targetPost.uniqueMediaId,
          telegramChatId: targetPost.telegramChatId,
        }).catch(() => {});
      }
      if (targetPost.coverTelegramMessageId) {
        deleteTelegramMedia({
          telegramMessageId: targetPost.coverTelegramMessageId,
          telegramChatId: targetPost.telegramChatId,
        }).catch(() => {});
      }
      if (targetPost.audioMediaMeta?.telegramMessageId || targetPost.audioMediaMeta?.uniqueMediaId) {
        deleteTelegramMedia({
          telegramMessageId: targetPost.audioMediaMeta.telegramMessageId,
          uniqueMediaId: targetPost.audioMediaMeta.uniqueMediaId,
          telegramChatId: targetPost.audioMediaMeta.telegramChatId,
        }).catch(() => {});
      }
      if (Array.isArray(targetPost.mediaItems)) {
        for (const item of targetPost.mediaItems) {
          if (item.telegramMessageId || item.uniqueMediaId) {
            deleteTelegramMedia({
              telegramMessageId: item.telegramMessageId,
              uniqueMediaId: item.uniqueMediaId,
              telegramChatId: item.telegramChatId,
            }).catch(() => {});
          }
        }
      }
    }

    recordAuditLog(
      'DELETE_POST',
      'post',
      postId,
      `Post #${postId} by @${targetPost?.authorUsername}`,
      reason,
      targetPost,
      { status: 'deleted' }
    );
  };

  const restorePost = async (postId: string) => {
    recordAuditLog(
      'RESTORE_POST',
      'post',
      postId,
      `Post #${postId}`,
      'Admin restored post content'
    );
  };

  const toggleFeaturedPost = async (postId: string) => {
    const targetPost = posts.find(p => p.id === postId);
    const isCurrentlyFeatured = !!(targetPost as any)?.isFeatured || !!(targetPost as any)?.featuredInExplore;
    const nextFeatured = !isCurrentlyFeatured;

    setPosts(prev => prev.map(p => p.id === postId ? { ...p, isFeatured: nextFeatured, featuredInExplore: nextFeatured } : p));

    try {
      const postRef = doc(db, 'posts', postId);
      await setDoc(postRef, { isFeatured: nextFeatured, featuredInExplore: nextFeatured }, { merge: true });
    } catch (e) {
      console.warn('toggleFeaturedPost note:', e);
    }

    recordAuditLog(
      'TOGGLE_FEATURED_POST',
      'post',
      postId,
      `Post #${postId}`,
      nextFeatured ? 'Marked as featured on Explore' : 'Removed from featured on Explore'
    );
  };

  const deleteStory = async (storyId: string, reason: string) => {
    const targetStory = stories.find(s => s.id === storyId);
    setStories(prev => prev.filter(s => s.id !== storyId));

    try {
      await deleteDoc(doc(db, 'stories', storyId));
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('deleteStory note:', e);
    }

    if (targetStory) {
      if (targetStory.telegramMessageId || targetStory.uniqueMediaId) {
        deleteTelegramMedia({
          telegramMessageId: targetStory.telegramMessageId,
          uniqueMediaId: targetStory.uniqueMediaId,
          telegramChatId: targetStory.telegramChatId,
        }).catch(() => {});
      }
      if (targetStory.coverTelegramMessageId) {
        deleteTelegramMedia({
          telegramMessageId: targetStory.coverTelegramMessageId,
          telegramChatId: targetStory.telegramChatId,
        }).catch(() => {});
      }
    }

    recordAuditLog(
      'DELETE_STORY',
      'story',
      storyId,
      `Story #${storyId} by @${targetStory?.authorUsername}`,
      reason
    );
  };

  const deleteComment = async (commentId: string, reason: string) => {
    const targetComment = comments.find(c => c.id === commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));

    try {
      await deleteDoc(doc(db, 'comments', commentId));
      if (targetComment?.postId) {
        const postRef = doc(db, 'posts', targetComment.postId);
        await updateDoc(postRef, { commentsCount: increment(-1) }).catch(() => {});
      }
    } catch (e) {
      console.warn('deleteComment note:', e);
    }

    recordAuditLog(
      'DELETE_COMMENT',
      'comment',
      commentId,
      `Comment #${commentId}`,
      reason
    );
  };

  // 5. Reports Actions
  const submitReport = async (
    reportData: Omit<ReportItem, 'id' | 'createdAt' | 'status'>
  ): Promise<string> => {
    const newReport: ReportItem = {
      ...reportData,
      id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      status: 'pending',
      createdAt: new Date(),
    };

    setReports(prev => [newReport, ...prev.filter(r => r.id !== newReport.id)]);

    try {
      const repRef = doc(db, 'reports', newReport.id);
      await setDoc(repRef, {
        ...newReport,
        createdAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('submitReport note:', e);
    }

    recordAuditLog(
      'SUBMIT_REPORT',
      'settings',
      newReport.id,
      `${newReport.targetType.toUpperCase()}: ${newReport.targetContentSummary || newReport.targetId}`,
      `Reported by @${newReport.reporterUsername} for reason: ${newReport.reason}`
    );

    return newReport.id;
  };

  const resolveReport = async (reportId: string, resolutionAction: string, note?: string) => {
    setReports(prev =>
      prev.map(r => (r.id === reportId ? { ...r, status: 'resolved' } : r))
    );

    try {
      const repRef = doc(db, 'reports', reportId);
      await setDoc(repRef, {
        status: 'resolved',
        resolutionAction,
        note: note || '',
        resolvedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('resolveReport note:', e);
    }

    recordAuditLog(
      'RESOLVE_REPORT',
      'settings',
      reportId,
      `Report #${reportId}`,
      `${resolutionAction} ${note ? `• ${note}` : ''}`
    );
  };

  const dismissReport = async (reportId: string, reason?: string) => {
    setReports(prev =>
      prev.map(r => (r.id === reportId ? { ...r, status: 'dismissed' } : r))
    );

    try {
      const repRef = doc(db, 'reports', reportId);
      await setDoc(repRef, {
        status: 'dismissed',
        dismissReason: reason || 'Dismissed as non-violating',
        dismissedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('dismissReport note:', e);
    }

    recordAuditLog(
      'DISMISS_REPORT',
      'settings',
      reportId,
      `Report #${reportId}`,
      reason || 'Dismissed as non-violating'
    );
  };

  // 6. Verification Actions
  const submitVerificationRequest = async (
    reqData: Omit<VerificationRequest, 'id' | 'createdAt' | 'status'>
  ): Promise<string> => {
    const newReq: VerificationRequest = {
      ...reqData,
      id: `verif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      status: 'pending',
      createdAt: new Date(),
    };

    setVerificationRequests(prev => [newReq, ...prev.filter(r => r.id !== newReq.id)]);

    try {
      const verifRef = doc(db, 'verificationRequests', newReq.id);
      await setDoc(verifRef, {
        ...newReq,
        createdAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('submitVerificationRequest note:', e);
    }

    recordAuditLog(
      'SUBMIT_VERIFICATION_REQUEST',
      'verification',
      newReq.id,
      `@${newReq.username} (${newReq.category})`,
      'Submitted identity verification request'
    );

    return newReq.id;
  };

  const reviewVerificationRequest = async (requestId: string, approved: boolean, reason?: string) => {
    const req = verificationRequests.find(r => r.id === requestId);
    if (!req) return;

    setVerificationRequests(prev =>
      prev.map(r => (r.id === requestId ? { ...r, status: approved ? 'approved' : 'rejected', reason } : r))
    );

    try {
      const verifRef = doc(db, 'verificationRequests', requestId);
      await setDoc(verifRef, {
        status: approved ? 'approved' : 'rejected',
        reason: reason || '',
        reviewedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('reviewVerificationRequest note:', e);
    }

    if (approved) {
      await toggleUserVerification(req.userId, true, reason || 'Verification request approved');
    }

    recordAuditLog(
      approved ? 'APPROVE_VERIFICATION_REQUEST' : 'REJECT_VERIFICATION_REQUEST',
      'verification',
      requestId,
      `@${req.username} (${req.category})`,
      reason || (approved ? 'Identity verified successfully' : 'Criteria not met')
    );
  };

  // 7. Settings & Announcements
  const updatePlatformSettings = async (settings: Partial<PlatformSettings>) => {
    const prev = platformSettings;
    const updated = { ...platformSettings, ...settings, updatedAt: new Date() };
    setPlatformSettings(updated);

    try {
      const platRef = doc(db, 'platformSettings', 'general');
      await setDoc(platRef, {
        ...updated,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('updatePlatformSettings note:', e);
    }

    recordAuditLog(
      'UPDATE_PLATFORM_SETTINGS',
      'settings',
      'platform_settings',
      'Platform Configuration',
      'Updated system settings & toggles',
      prev,
      updated
    );
  };

  const createAnnouncement = async (announcement: Omit<AnnouncementItem, 'id' | 'createdAt' | 'createdBy'>) => {
    const newAnn: AnnouncementItem = {
      ...announcement,
      id: `ann_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date(),
      createdBy: currentUser?.uid || 'admin_aissymon_001',
    };
    setAnnouncements(prev => [newAnn, ...prev.filter(a => a.id !== newAnn.id)]);

    try {
      const annRef = doc(db, 'announcements', newAnn.id);
      await setDoc(annRef, {
        ...newAnn,
        createdAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('createAnnouncement note:', e);
    }

    recordAuditLog(
      'CREATE_ANNOUNCEMENT',
      'announcement',
      newAnn.id,
      newAnn.title,
      `Broadcast announcement to ${newAnn.targetAudience}`,
      null,
      newAnn
    );
  };

  const toggleAnnouncement = async (id: string, active: boolean) => {
    setAnnouncements(prev =>
      prev.map(a => (a.id === id ? { ...a, active } : a))
    );

    try {
      const annRef = doc(db, 'announcements', id);
      await setDoc(annRef, {
        active,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn('toggleAnnouncement note:', e);
    }
  };

  const deleteAnnouncement = async (id: string) => {
    setAnnouncements(prev => prev.filter(a => a.id !== id));

    try {
      await deleteDoc(doc(db, 'announcements', id));
    } catch (e) {
      console.warn('deleteAnnouncement note:', e);
    }

    recordAuditLog(
      'DELETE_ANNOUNCEMENT',
      'announcement',
      id,
      `Announcement #${id}`,
      'Removed broadcast announcement'
    );
  };

  // 8. Admin Management
  const addAdminUser = async (userId: string, role: AdminRole, permissions: string[]) => {
    const targetUser = users.find(u => u.uid === userId);
    if (!targetUser) return;

    const newAdmin: AdminUser = {
      id: targetUser.uid,
      userId: targetUser.uid,
      username: targetUser.username,
      email: targetUser.email,
      displayName: targetUser.displayName,
      photoURL: targetUser.photoURL,
      role,
      permissions,
      addedBy: currentUser?.uid || 'admin_aissymon_001',
      createdAt: new Date(),
      lastActiveAt: new Date(),
    };
    setAdminUsers(prev => [newAdmin, ...prev.filter(a => a.id !== newAdmin.id && a.userId !== userId)]);

    // Update user role
    setUsers(prev =>
      prev.map(u => (u.uid === userId ? { ...u, role: 'admin' } : u))
    );

    try {
      const adminRef = doc(db, 'adminUsers', userId);
      await setDoc(adminRef, {
        ...newAdmin,
        createdAt: serverTimestamp(),
      }, { merge: true });
      const userRef = doc(db, 'users', userId);
      await setDoc(userRef, { role: 'admin', updatedAt: serverTimestamp() }, { merge: true });
      await updateAnyUserProfile(userId, { role: 'admin' });
    } catch (e) {
      console.warn('addAdminUser note:', e);
    }

    recordAuditLog(
      'ADD_ADMIN_USER',
      'user',
      userId,
      targetUser.username,
      `Assigned ${role.toUpperCase()} role`,
      null,
      { role, permissions }
    );
  };

  const removeAdminUser = async (adminDocId: string) => {
    const targetAdmin = adminUsers.find(a => a.id === adminDocId);
    setAdminUsers(prev => prev.filter(a => a.id !== adminDocId));

    try {
      await deleteDoc(doc(db, 'adminUsers', adminDocId));
      if (targetAdmin) {
        await deleteDoc(doc(db, 'adminUsers', targetAdmin.userId)).catch(() => {});
        const userRef = doc(db, 'users', targetAdmin.userId);
        await setDoc(userRef, { role: 'user', updatedAt: serverTimestamp() }, { merge: true });
        await updateAnyUserProfile(targetAdmin.userId, { role: 'user' });
      }
    } catch (e) {
      console.warn('removeAdminUser note:', e);
    }

    if (targetAdmin) {
      setUsers(prev =>
        prev.map(u => (u.uid === targetAdmin.userId ? { ...u, role: 'user' } : u))
      );

      recordAuditLog(
        'REVOKE_ADMIN_ACCESS',
        'user',
        targetAdmin.userId,
        targetAdmin.username,
        `Revoked admin privileges for ${targetAdmin.username}`
      );
    }
  };

  const updateAdminRole = async (adminDocId: string, role: AdminRole, permissions: string[]) => {
    setAdminUsers(prev =>
      prev.map(a => (a.id === adminDocId ? { ...a, role, permissions } : a))
    );

    try {
      const adminRef = doc(db, 'adminUsers', adminDocId);
      await setDoc(adminRef, { role, permissions, updatedAt: serverTimestamp() }, { merge: true });
    } catch (e) {
      console.warn('updateAdminRole note:', e);
    }

    recordAuditLog(
      'UPDATE_ADMIN_PERMISSIONS',
      'user',
      adminDocId,
      `Admin #${adminDocId}`,
      `Updated role to ${role}`
    );
  };

  // 9. Aggregated Stats for Dashboard & Analytics
  const getStats = () => {
    const totalUsers = users.length;
    const activeUsers = users.filter(u => u.accountStatus === 'active').length;
    const suspendedUsers = users.filter(u => u.accountStatus === 'suspended').length;
    const bannedUsers = users.filter(u => u.accountStatus === 'banned').length;
    const goldCrownUsers = users.filter(u => u.hasGoldCrown).length;
    const verifiedUsers = users.filter(u => u.isVerified).length;
    const totalPosts = posts.length;
    const totalStories = stories.length;
    const totalLikes = posts.reduce((acc, p) => acc + (p.likesCount || 0), 0);
    const totalComments = posts.reduce((acc, p) => acc + (p.commentsCount || 0), 0);
    const pendingReports = reports.filter(r => r.status === 'pending').length;
    const pendingVerifications = verificationRequests.filter(r => r.status === 'pending').length;
    const pendingGoldCrownRequests = goldCrownRequests.filter(r => r.status === 'pending').length;
    const totalAuditLogs = auditLogs.length;

    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      bannedUsers,
      goldCrownUsers,
      verifiedUsers,
      totalPosts,
      totalStories,
      totalLikes,
      totalComments,
      pendingReports,
      pendingVerifications,
      pendingGoldCrownRequests,
      totalAuditLogs,
    };
  };

  return (
    <AdminContext.Provider
      value={{
        isAdminOpen,
        isAdminPanelOpen: isAdminOpen,
        openAdminPanel,
        closeAdminPanel,
        currentAdminRoute,
        setCurrentAdminRoute,
        isAdminAuthenticated,
        authenticateAdmin,
        deauthenticateAdmin,
        lockAdminSession: deauthenticateAdmin,
        activeAdminRole,
        users,
        posts,
        stories,
        comments,
        reports,
        verificationRequests,
        auditLogs,
        moderationActions,
        autoFollowConfig,
        platformSettings,
        paymentSettings,
        updatePaymentSettings,
        announcements,
        adminUsers,
        countAdjustmentLogs,
        toggleUserGoldCrown,
        setUserHologramRing,
        toggleUserVerification,
        updateUserStatus,
        banUser,
        unbanUser,
        deleteUserPermanently,
        updateUserRole,
        warnUser,
        adjustUserCount,
        batchAdjustMetrics,
        getGoldCrownUsers,
        goldCrownRequests,
        submitGoldCrownPurchase,
        approveGoldCrownRequest,
        rejectGoldCrownRequest,
        updateAutoFollowConfig,
        toggleAdminInAutoFollow,
        toggleFollowLockUser,
        isUserFollowLocked,
        applyAutoFollowToAllExistingUsers,
        saveAllAdminChanges,
        addPost,
        updatePostMetrics,
        deletePost,
        restorePost,
        toggleFeaturedPost,
        deleteStory,
        deleteComment,
        submitReport,
        resolveReport,
        dismissReport,
        submitVerificationRequest,
        reviewVerificationRequest,
        updatePlatformSettings,
        createAnnouncement,
        toggleAnnouncement,
        deleteAnnouncement,
        addAdminUser,
        removeAdminUser,
        updateAdminRole,
        getStats,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
