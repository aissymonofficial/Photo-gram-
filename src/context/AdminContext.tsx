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
  HologramRingStyle,
  BoostPaymentSettings,
  BoostPricingSettings,
  BoostOrder,
  BoostOrderServiceItem,
  BoostFulfillmentStatus,
} from '../types';
import {
  DEFAULT_BOOST_PAYMENT_SETTINGS,
  DEFAULT_BOOST_PRICING_SETTINGS,
  mergeBoostPaymentSettings,
  mergeBoostPricingSettings,
  deriveOverallFulfillmentStatus,
} from '../utils/boostPricing';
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
import { isVideoPost, softDeleteVideo } from '../utils/videoPrivacy';
import { 
  doc, 
  getDoc,
  getDocs,
  updateDoc, 
  setDoc, 
  deleteDoc, 
  collection, 
  onSnapshot, 
  serverTimestamp,
  query,
  where,
  orderBy,
  increment,
  runTransaction
} from 'firebase/firestore';
import { sanitizeFirestoreData, parseFirestoreDate, resolveStableCreatedAt } from '../utils/firestoreUtils';
import { deleteTelegramMedia } from '../utils/telegramMedia';
import {
  safeLocalStorageSet,
  compactPostsForCache,
  compactStoriesForCache,
  compactUsersForCache,
} from '../utils/safeStorage';

async function hashAdminPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface AdminContextType {
  // Navigation & Auth
  isAdminOpen: boolean;
  isAdminPanelOpen: boolean;
  openAdminPanel: (initialRoute?: string) => void;
  closeAdminPanel: () => void;
  currentAdminRoute: string;
  setCurrentAdminRoute: (route: string) => void;
  isAdminAuthenticated: boolean;
  hasAdminPin: boolean;
  authenticateAdmin: (passcode?: string) => Promise<boolean>;
  updateAdminPin: (currentPin: string, newPin: string) => Promise<void>;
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

  // Boost Marketplace Settings & Order Management
  boostPaymentSettings: BoostPaymentSettings;
  boostPricingSettings: BoostPricingSettings;
  boostOrders: BoostOrder[];
  updateBoostPaymentSettings: (settings: BoostPaymentSettings) => Promise<void>;
  updateBoostPricingSettings: (settings: BoostPricingSettings) => Promise<void>;
  verifyBoostOrderPayment: (
    orderId: string,
    decision: 'approve' | 'reject' | 'request_info' | 'refund',
    payload?: { reason?: string; adminNotes?: string; infoRequest?: string; refundNote?: string }
  ) => Promise<void>;
  updateBoostOrderFulfillment: (
    orderId: string,
    updatedServices: BoostOrderServiceItem[],
    adminNotes?: string,
    refundNote?: string
  ) => Promise<void>;
  getBoostOrderInternalNote: (orderId: string) => Promise<string>;
  saveBoostOrderInternalNote: (orderId: string, note: string) => Promise<void>;

  // Auto Follow & Follow Lock Management
  updateAutoFollowConfig: (config: Partial<AutoFollowConfig>) => Promise<void>;
  toggleAdminInAutoFollow: (adminUid: string, active: boolean) => Promise<void>;
  toggleFollowLockUser: (targetUid: string, locked: boolean) => Promise<void>;
  isUserFollowLocked: (targetUid: string) => boolean;
  applyAutoFollowToAllExistingUsers: () => Promise<number>;
  saveAllAdminChanges: () => Promise<void>;

  // Content Management
  addPost: (newPost: Post) => Promise<void>;
  updatePostMetrics: (
    postId: string,
    metrics: {
      likesCount?: number;
      commentsCount?: number;
      viewsCount?: number;
      repostsCount?: number;
      sharesCount?: number;
      savesCount?: number;
    }
  ) => Promise<void>;
  deletePost: (postId: string, reason: string, options?: { skipAuthorCountDecrement?: boolean }) => Promise<void>;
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
    pendingBoostOrders: number;
    totalAuditLogs: number;
  };
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, firebaseUser, allAccounts, usersSynced, updateUserProfile, updateAnyUserProfile, removeAccountByAdmin } = useAuth();

  const currentRole = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAdminUser = Boolean(
    currentUser?.uid &&
    firebaseUser &&
    !firebaseUser.isAnonymous &&
    ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(currentRole)
  );

  // Admin routing & authentication state (never default authenticated to true)
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [currentAdminRoute, setCurrentAdminRoute] = useState<string>('/admin/dashboard');
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [hasAdminPin, setHasAdminPin] = useState<boolean>(false);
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

  const [reports, setReports] = useState<ReportItem[]>([]);

  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([]);

  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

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

  // Boost Marketplace state (real Firestore backed — no hardcoded numbers or fake orders)
  const [boostPaymentSettings, setBoostPaymentSettings] = useState<BoostPaymentSettings>(
    DEFAULT_BOOST_PAYMENT_SETTINGS
  );
  const [boostPricingSettings, setBoostPricingSettings] = useState<BoostPricingSettings>(
    DEFAULT_BOOST_PRICING_SETTINGS
  );
  const [boostOrders, setBoostOrders] = useState<BoostOrder[]>([]);

  // Automatically keep AdminContext users synchronized with AuthContext allAccounts (purge deleted accounts once authoritative)
  useEffect(() => {
    if (usersSynced) {
      const synced = [...allAccounts];
      setUsers(synced);
      safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(synced)));
      return;
    }
    if (allAccounts && allAccounts.length > 0) {
      setUsers(prev => {
        const map = new Map<string, UserProfile>();
        prev.forEach(u => map.set(u.uid, u));
        allAccounts.forEach(u => {
          const existing = map.get(u.uid);
          map.set(u.uid, { ...existing, ...u });
        });
        const merged = Array.from(map.values());
        safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(merged)));
        return merged;
      });
    }
  }, [allAccounts, usersSynced]);

  // Reset Admin lock/PIN state & sensitive collections whenever account changes or privileges are lost
  useEffect(() => {
    setIsAdminAuthenticated(false);
    if (!isAdminUser || !currentUser?.uid) {
      setIsAdminOpen(false);
      setHasAdminPin(false);
      setReports([]);
      setVerificationRequests([]);
      setAuditLogs([]);
      setComments([]);
      return;
    }

    const secRef = doc(db, 'adminSecurity', currentUser.uid);
    const unsubSec = onSnapshot(secRef, (snap) => {
      const data = snap.data();
      setHasAdminPin(Boolean(data?.pinHash && data?.pinSalt));
    }, () => {});

    return () => unsubSec();
  }, [isAdminUser, currentUser?.uid]);

  // Live Firestore Synchronization (public settings for all; privileged collections strictly gated on admin role)
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    try {
      // 1. Live Announcements synchronization (public platform broadcasts)
      const annColRef = collection(db, 'announcements');
      const unsubAnn = onSnapshot(annColRef, (snapshot) => {
        const annsMap = new Map<string, AnnouncementItem>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          if (data && docSnap.id) {
            annsMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: parseFirestoreDate(data.createdAt),
            });
          }
        });
        const liveAnns = Array.from(annsMap.values());
        setAnnouncements(liveAnns);
        safeLocalStorageSet('aissymon_admin_announcements', JSON.stringify(liveAnns.slice(0, 40)));
      }, (err) => {
        console.warn('Admin announcements sync note:', err.message);
      });
      unsubs.push(unsubAnn);

      // 2. Live Payment Settings synchronization
      const paySettingDocRef = doc(db, 'paymentSettings', 'config');
      const unsubPaySettings = onSnapshot(paySettingDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as PaymentGatewaySettings;
          setPaymentSettings(prev => {
            const next = { ...prev, ...data };
            safeLocalStorageSet('aissymon_admin_payment_settings', JSON.stringify(next));
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin payment settings sync note:', err.message);
      });
      unsubs.push(unsubPaySettings);

      // 3. Live Platform Settings synchronization
      const platSettingDocRef = doc(db, 'platformSettings', 'general');
      const unsubPlatSettings = onSnapshot(platSettingDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as PlatformSettings;
          setPlatformSettings(prev => {
            const next = { ...prev, ...data };
            safeLocalStorageSet('aissymon_admin_platform_settings', JSON.stringify(next));
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin platform settings sync note:', err.message);
      });
      unsubs.push(unsubPlatSettings);

      // 4. Live Auto-Follow Config synchronization
      const autoFollowDocRef = doc(db, 'platformSettings', 'autoFollow');
      const unsubAutoFollow = onSnapshot(autoFollowDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as AutoFollowConfig;
          setAutoFollowConfig(prev => {
            const next = { ...prev, ...data };
            safeLocalStorageSet('aissymon_admin_auto_follow', JSON.stringify(next));
            return next;
          });
        }
      }, (err) => {
        console.warn('Admin auto follow sync note:', err.message);
      });
      unsubs.push(unsubAutoFollow);

      // 5. Gold Crown Requests: full collection for admins, owner-scoped query for logged-in users
      if (isAdminUser) {
        const goldCrownColRef = collection(db, 'goldCrownRequests');
        const unsubGoldCrown = onSnapshot(goldCrownColRef, (snapshot) => {
          const requestsMap = new Map<string, GoldCrownPurchaseRequest>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              requestsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
                reviewedAt: data.reviewedAt ? parseFirestoreDate(data.reviewedAt) : undefined,
              });
            }
          });
          const liveRequests = Array.from(requestsMap.values());
          liveRequests.sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime());
          setGoldCrownRequests(liveRequests);
          safeLocalStorageSet('aissymon_admin_gold_crown_requests', JSON.stringify(liveRequests.slice(0, 40)));
        }, (err) => {
          console.warn('Admin gold crown requests sync note:', err.message);
        });
        unsubs.push(unsubGoldCrown);
      } else if (currentUser?.uid && firebaseUser) {
        const ownGoldQ = query(collection(db, 'goldCrownRequests'), where('userId', '==', currentUser.uid));
        const unsubOwnGold = onSnapshot(ownGoldQ, (snapshot) => {
          const liveRequests: GoldCrownPurchaseRequest[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              liveRequests.push({
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
                reviewedAt: data.reviewedAt ? parseFirestoreDate(data.reviewedAt) : undefined,
              });
            }
          });
          liveRequests.sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime());
          setGoldCrownRequests(liveRequests);
        }, () => {});
        unsubs.push(unsubOwnGold);
      } else {
        setGoldCrownRequests([]);
      }

      // Privileged admin-only listeners (never started for guests or standard users)
      if (isAdminUser) {
        // Posts
        const unsubPosts = onSnapshot(collection(db, 'posts'), (snapshot) => {
          setPosts((prevPosts) => {
            const prevCreatedAtMap = new Map<string, any>();
            prevPosts.forEach((p) => {
              if (p?.id) prevCreatedAtMap.set(p.id, p.createdAt);
            });
            const postsMap = new Map<string, Post>();
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              postsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                likesCount: Math.max(0, Number(data.likesCount) || 0),
                commentsCount: Math.max(0, Number(data.commentsCount) || 0),
                sharesCount: Math.max(0, Number(data.sharesCount) || 0),
                viewsCount: Math.max(0, Number(data.viewsCount) || 0),
                repostsCount: Math.max(0, Number(data.repostsCount) || 0),
                savesCount: Math.max(0, Number(data.savesCount) || 0),
                createdAt: resolveStableCreatedAt(
                  data.createdAt,
                  prevCreatedAtMap.get(docSnap.id),
                  docSnap.id
                ),
              } as Post);
            });
            const livePosts = Array.from(postsMap.values());
            livePosts.sort((a, b) => {
              const diff =
                parseFirestoreDate(b.createdAt, 0).getTime() -
                parseFirestoreDate(a.createdAt, 0).getTime();
              return diff !== 0 ? diff : b.id.localeCompare(a.id);
            });
            safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(livePosts, 25)));
            return livePosts;
          });
        }, (err) => {
          console.warn('Admin posts sync note:', err.message);
        });
        unsubs.push(unsubPosts);

        // Stories
        const unsubStories = onSnapshot(collection(db, 'stories'), (snapshot) => {
          const storiesMap = new Map<string, Story>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            storiesMap.set(docSnap.id, {
              ...data,
              id: docSnap.id,
              createdAt: parseFirestoreDate(data.createdAt),
              expiresAt: parseFirestoreDate(data.expiresAt, Date.now() + 86400000),
            } as Story);
          });
          const liveStories = Array.from(storiesMap.values());
          setStories(liveStories);
          safeLocalStorageSet('aissymon_admin_stories', JSON.stringify(compactStoriesForCache(liveStories, 20)));
        }, (err) => {
          console.warn('Admin stories sync note:', err.message);
        });
        unsubs.push(unsubStories);

        // Comments
        const unsubComments = onSnapshot(collection(db, 'comments'), (snapshot) => {
          const commentsMap = new Map<string, Comment>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            if (data && docSnap.id) {
              commentsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
              } as Comment);
            }
          });
          setComments(Array.from(commentsMap.values()));
        }, (err) => {
          console.warn('Admin comments sync note:', err.message);
        });
        unsubs.push(unsubComments);

        // Reports
        const unsubReports = onSnapshot(collection(db, 'reports'), (snapshot) => {
          const reportsMap = new Map<string, ReportItem>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              reportsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
              });
            }
          });
          const liveReports = Array.from(reportsMap.values());
          liveReports.sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime());
          setReports(liveReports);
          safeLocalStorageSet('aissymon_admin_reports', JSON.stringify(liveReports.slice(0, 40)));
        }, (err) => {
          console.warn('Admin reports sync note:', err.message);
        });
        unsubs.push(unsubReports);

        // Verification Requests
        const unsubVerif = onSnapshot(collection(db, 'verificationRequests'), (snapshot) => {
          const verifsMap = new Map<string, VerificationRequest>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              verifsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
              });
            }
          });
          const liveVerifs = Array.from(verifsMap.values());
          liveVerifs.sort((a, b) => parseFirestoreDate(b.createdAt).getTime() - parseFirestoreDate(a.createdAt).getTime());
          setVerificationRequests(liveVerifs);
          safeLocalStorageSet('aissymon_admin_verifications', JSON.stringify(liveVerifs.slice(0, 40)));
        }, (err) => {
          console.warn('Admin verifications sync note:', err.message);
        });
        unsubs.push(unsubVerif);

        // Admin Users
        const unsubAdminUsers = onSnapshot(collection(db, 'adminUsers'), (snapshot) => {
          const adminsMap = new Map<string, AdminUser>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              adminsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
              });
            }
          });
          setAdminUsers(Array.from(adminsMap.values()));
        }, (err) => {
          console.warn('Admin users directory sync note:', err.message);
        });
        unsubs.push(unsubAdminUsers);

        // Audit Logs
        const unsubAudit = onSnapshot(collection(db, 'adminAuditLogs'), (snapshot) => {
          const logsMap = new Map<string, AuditLog>();
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              logsMap.set(docSnap.id, {
                ...data,
                id: docSnap.id,
                timestamp: parseFirestoreDate(data.timestamp),
              });
            }
          });
          const liveLogs = Array.from(logsMap.values());
          liveLogs.sort((a, b) => parseFirestoreDate(b.timestamp).getTime() - parseFirestoreDate(a.timestamp).getTime());
          setAuditLogs(liveLogs);
        }, (err) => {
          console.warn('Admin audit logs sync note:', err.message);
        });
        unsubs.push(unsubAudit);

        // Boost Orders (admin sees all real orders in real time)
        const unsubBoostOrders = onSnapshot(collection(db, 'boostOrders'), (snapshot) => {
          const liveOrders: BoostOrder[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as any;
            if (data && docSnap.id) {
              liveOrders.push({
                ...data,
                id: docSnap.id,
                createdAt: parseFirestoreDate(data.createdAt),
                updatedAt: data.updatedAt ? parseFirestoreDate(data.updatedAt) : undefined,
                verifiedAt: data.verifiedAt ? parseFirestoreDate(data.verifiedAt) : undefined,
              } as BoostOrder);
            }
          });
          liveOrders.sort(
            (a, b) =>
              parseFirestoreDate(b.createdAt).getTime() -
              parseFirestoreDate(a.createdAt).getTime()
          );
          setBoostOrders(liveOrders);
        }, (err) => {
          console.warn('Admin boost orders sync note:', err.message);
        });
        unsubs.push(unsubBoostOrders);
      } else {
        setReports([]);
        setVerificationRequests([]);
        setAuditLogs([]);
        setComments([]);
        setBoostOrders([]);
      }

      // Boost Settings (readable by signed-in users for Promote/Checkout UI)
      if (firebaseUser && currentUser?.uid) {
        const unsubBoostPay = onSnapshot(
          doc(db, 'boostSettings', 'payments'),
          (docSnap) => {
            if (docSnap.exists()) {
              setBoostPaymentSettings(
                mergeBoostPaymentSettings(docSnap.data() as Partial<BoostPaymentSettings>)
              );
            } else {
              setBoostPaymentSettings(DEFAULT_BOOST_PAYMENT_SETTINGS);
            }
          },
          (err) => console.warn('Boost payment settings sync note:', err.message)
        );
        unsubs.push(unsubBoostPay);

        const unsubBoostPrice = onSnapshot(
          doc(db, 'boostSettings', 'pricing'),
          (docSnap) => {
            if (docSnap.exists()) {
              setBoostPricingSettings(
                mergeBoostPricingSettings(docSnap.data() as Partial<BoostPricingSettings>)
              );
            } else {
              setBoostPricingSettings(DEFAULT_BOOST_PRICING_SETTINGS);
            }
          },
          (err) => console.warn('Boost pricing settings sync note:', err.message)
        );
        unsubs.push(unsubBoostPrice);
      } else {
        setBoostPaymentSettings(DEFAULT_BOOST_PAYMENT_SETTINGS);
        setBoostPricingSettings(DEFAULT_BOOST_PRICING_SETTINGS);
      }
    } catch (e) {
      console.warn('Admin Firestore real-time listeners initialization error:', e);
    }

    return () => {
      unsubs.forEach(unsub => {
        try { unsub(); } catch {}
      });
    };
  }, [isAdminUser, currentUser?.uid, firebaseUser?.uid]);

  // Sync users state across context and storage safely with compact cache bounds
  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(users)));
  }, [users]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(posts, 25)));
  }, [posts]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_reports', JSON.stringify(reports.slice(0, 40)));
  }, [reports]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_audit_logs', JSON.stringify(auditLogs.slice(0, 40)));
  }, [auditLogs]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_auto_follow', JSON.stringify(autoFollowConfig));
  }, [autoFollowConfig]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_platform_settings', JSON.stringify(platformSettings));
  }, [platformSettings]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_announcements', JSON.stringify(announcements.slice(0, 40)));
  }, [announcements]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_payment_settings', JSON.stringify(paymentSettings));
  }, [paymentSettings]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_gold_crown_requests', JSON.stringify(goldCrownRequests.slice(0, 40)));
  }, [goldCrownRequests]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_admin_verifications', JSON.stringify(verificationRequests.slice(0, 40)));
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
    if (!isAdminUser || !currentUser?.uid) return;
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

  // Open & Close Admin Panel with strict role & PIN gate
  const openAdminPanel = (initialRoute: string = '/admin/dashboard') => {
    if (!isAdminUser) {
      console.warn('Security Alert: Unauthorized access attempt to Admin Suite blocked. Only verified database admins can access.');
      return;
    }
    setCurrentAdminRoute(initialRoute);
    setIsAdminOpen(true);
  };

  const closeAdminPanel = () => {
    setIsAdminOpen(false);
  };

  // Strict Admin Verification (Verifies database admin role AND configured salted SHA-256 PIN if set)
  const authenticateAdmin = async (passcode?: string): Promise<boolean> => {
    if (!isAdminUser || !currentUser?.uid) {
      setIsAdminAuthenticated(false);
      return false;
    }

    try {
      const secSnap = await getDoc(doc(db, 'adminSecurity', currentUser.uid));
      const secData = secSnap.exists() ? secSnap.data() : null;
      if (secData?.pinHash && secData?.pinSalt) {
        const cleanPin = (passcode || '').trim();
        if (!/^\d{4}$/.test(cleanPin)) {
          setIsAdminAuthenticated(false);
          return false;
        }
        const computed = await hashAdminPin(cleanPin, String(secData.pinSalt));
        if (computed !== secData.pinHash) {
          setIsAdminAuthenticated(false);
          return false;
        }
      }
      setIsAdminAuthenticated(true);
      return true;
    } catch {
      setIsAdminAuthenticated(false);
      return false;
    }
  };

  const updateAdminPin = async (currentPin: string, newPin: string): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can manage the security PIN.');
    }
    const cleanNew = newPin.trim();
    if (!/^\d{4}$/.test(cleanNew)) {
      throw new Error('New PIN must be exactly 4 numeric digits.');
    }

    const secRef = doc(db, 'adminSecurity', currentUser.uid);
    const secSnap = await getDoc(secRef);
    const existing = secSnap.exists() ? secSnap.data() : null;

    if (existing?.pinHash && existing?.pinSalt) {
      const cleanCurr = currentPin.trim();
      if (!/^\d{4}$/.test(cleanCurr)) {
        throw new Error('Please enter your current 4-digit PIN.');
      }
      const computedCurr = await hashAdminPin(cleanCurr, String(existing.pinSalt));
      if (computedCurr !== existing.pinHash) {
        throw new Error('Current PIN is incorrect.');
      }
    }

    const nextSalt = generatePinSalt();
    const nextHash = await hashAdminPin(cleanNew, nextSalt);
    await setDoc(secRef, {
      uid: currentUser.uid,
      pinSalt: nextSalt,
      pinHash: nextHash,
      updatedAt: serverTimestamp(),
    }, { merge: true });
    setHasAdminPin(true);
    recordAuditLog(
      'UPDATE_ADMIN_PIN',
      'settings',
      currentUser.uid,
      currentUser.username,
      'Updated admin console security PIN'
    );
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
        safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(updated)));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          safeLocalStorageSet('aissymon_active_profile', JSON.stringify({ 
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
        safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(updated)));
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
        safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(updated)));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          safeLocalStorageSet('aissymon_active_profile', JSON.stringify({ 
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
        safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(updated)));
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
        safeLocalStorageSet('aissymon_registered_accounts', JSON.stringify(compactUsersForCache(updated)));
      }
      const activeProfRaw = localStorage.getItem('aissymon_active_profile');
      if (activeProfRaw) {
        const activeProf = JSON.parse(activeProfRaw) as UserProfile;
        if (activeProf.uid === targetUid) {
          safeLocalStorageSet('aissymon_active_profile', JSON.stringify({ ...activeProf, isVerified: verified }));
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
      safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(filtered)));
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
      const [asFollowerSnap, asFollowingSnap] = await Promise.all([
        getDocs(query(collection(db, 'follows'), where('followerId', '==', targetUid))).catch(() => null),
        getDocs(query(collection(db, 'follows'), where('followingId', '==', targetUid))).catch(() => null),
      ]);
      const followDocIds = new Set<string>();
      asFollowerSnap?.forEach(d => followDocIds.add(d.id));
      asFollowingSnap?.forEach(d => followDocIds.add(d.id));
      await Promise.allSettled(Array.from(followDocIds).map(id => deleteDoc(doc(db, 'follows', id))));
    } catch (e) {
      console.warn('deleteUserPermanently follows cleanup note:', e);
    }

    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch (e) {
      console.warn('deleteDoc users error:', e);
    }

    // Delete all posts belonging to this deleted user (skip author count decrement so deleted user doc is never recreated)
    const userPosts = posts.filter(p => p.authorId === targetUid || p.userId === targetUid);
    for (const p of userPosts) {
      try {
        await deletePost(p.id, 'User account permanently deleted by master admin', { skipAuthorCountDecrement: true });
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
      safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(updated)));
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
      safeLocalStorageSet('aissymon_admin_auto_follow', JSON.stringify(updated));
      if (updated.followLockedUserIds || updated.adminUserIds) {
        const lockedList = Array.from(new Set([...(updated.followLockedUserIds || []), ...updated.adminUserIds]));
        safeLocalStorageSet('aissymon_follow_locked_ids', JSON.stringify(lockedList));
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
    const currentLocked = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || [];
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
    const lockedList = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || [];
    return lockedList.includes(targetUid);
  };

  const toggleAdminInAutoFollow = async (adminUid: string, active: boolean) => {
    await toggleFollowLockUser(adminUid, active);
  };

  const applyAutoFollowToAllExistingUsers = async (): Promise<number> => {
    const existingUserIds = new Set<string>(users.map(u => u.uid).filter(Boolean));
    const configuredAdmins: string[] = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || [];
    // Only apply mandatory follow to accounts that actually exist in users (never ghost/fallback IDs)
    const targetAdmins: string[] = Array.from(new Set<string>(configuredAdmins)).filter(id => id && existingUserIds.has(id));
    let count = 0;

    if (targetAdmins.length === 0) {
      return 0;
    }

    // Update localStorage followings so every user automatically follows existing locked accounts
    try {
      const storedFollowingsRaw = localStorage.getItem('aissymon_user_followings');
      let followingsMap: Record<string, string[]> = storedFollowingsRaw ? JSON.parse(storedFollowingsRaw) : {};
      
      users.forEach(u => {
        const userFollowings = (followingsMap[u.uid] || []).filter(id => existingUserIds.has(id));
        const combined: string[] = Array.from(new Set<string>([...userFollowings, ...targetAdmins])).filter(id => id !== u.uid);
        followingsMap[u.uid] = combined;
        count += targetAdmins.filter(id => id !== u.uid).length;
      });

      safeLocalStorageSet('aissymon_user_followings', JSON.stringify(followingsMap));
      safeLocalStorageSet('aissymon_follow_locked_ids', JSON.stringify(targetAdmins));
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
      safeLocalStorageSet('aissymon_admin_users', JSON.stringify(compactUsersForCache(users)));
      safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(posts, 25)));
      safeLocalStorageSet('aissymon_admin_stories', JSON.stringify(compactStoriesForCache(stories, 20)));
      safeLocalStorageSet('aissymon_admin_auto_follow', JSON.stringify(autoFollowConfig));
      safeLocalStorageSet('aissymon_platform_settings', JSON.stringify(platformSettings));
      safeLocalStorageSet('aissymon_payment_settings', JSON.stringify(paymentSettings));
      
      const lockedList = autoFollowConfig.followLockedUserIds || autoFollowConfig.adminUserIds || [];
      safeLocalStorageSet('aissymon_follow_locked_ids', JSON.stringify(lockedList));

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
      safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(updated, 25)));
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

  const updatePostMetrics = async (
    postId: string,
    metrics: {
      likesCount?: number;
      commentsCount?: number;
      viewsCount?: number;
      repostsCount?: number;
      sharesCount?: number;
      savesCount?: number;
    }
  ) => {
    const targetPost = posts.find(p => p.id === postId);
    const effectiveMetrics: {
      likesCount?: number;
      commentsCount?: number;
      viewsCount?: number;
      repostsCount?: number;
      sharesCount?: number;
      savesCount?: number;
    } = {
      ...metrics,
    };
    const prevLikes = Math.max(0, targetPost?.likesCount || 0);
    const currentViews = Math.max(0, Number((targetPost as any)?.viewsCount) || 0, prevLikes);
    const likeDiff =
      metrics.likesCount !== undefined
        ? Math.max(0, Math.round(metrics.likesCount)) - prevLikes
        : 0;

    if (metrics.likesCount !== undefined) {
      const targetLikes = Math.max(0, Math.round(metrics.likesCount));
      effectiveMetrics.likesCount = targetLikes;
      if (likeDiff > 0) {
        const autoScaledViews = Math.max(targetLikes, currentViews + likeDiff);
        effectiveMetrics.viewsCount = Math.max(autoScaledViews, Number(metrics.viewsCount) || 0);
      } else {
        const requestedViews = metrics.viewsCount !== undefined ? Number(metrics.viewsCount) : currentViews;
        effectiveMetrics.viewsCount = Math.max(targetLikes, requestedViews);
      }
    } else if (metrics.viewsCount !== undefined) {
      effectiveMetrics.viewsCount = Math.max(prevLikes, Math.round(Number(metrics.viewsCount) || 0));
    }

    if (metrics.repostsCount !== undefined) {
      effectiveMetrics.repostsCount = Math.max(0, Math.round(Number(metrics.repostsCount) || 0));
    }
    if (metrics.sharesCount !== undefined) {
      effectiveMetrics.sharesCount = Math.max(0, Math.round(Number(metrics.sharesCount) || 0));
    }
    if (metrics.savesCount !== undefined) {
      effectiveMetrics.savesCount = Math.max(0, Math.round(Number(metrics.savesCount) || 0));
    }
    if (metrics.commentsCount !== undefined) {
      effectiveMetrics.commentsCount = Math.max(0, Math.round(Number(metrics.commentsCount) || 0));
    }

    setPosts(prev =>
      prev.map(p => (p.id === postId ? { ...p, ...effectiveMetrics } : p))
    );
    try {
      const updated = posts.map(p => (p.id === postId ? { ...p, ...effectiveMetrics } : p));
      safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(updated, 25)));
      try {
        const syncLocalList = (storageKey: string, limitCount: number) => {
          const raw = localStorage.getItem(storageKey);
          if (!raw) return;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const nextList = parsed.map((p: any) =>
              p && p.id === postId ? { ...p, ...effectiveMetrics } : p
            );
            safeLocalStorageSet(storageKey, JSON.stringify(compactPostsForCache(nextList, limitCount)));
          }
        };
        syncLocalList('aissymon_cached_posts', 25);
        syncLocalList('aissymon_custom_posts', 20);
      } catch {}

      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
      const postRef = doc(db, 'posts', postId);
      const cleanMetrics = sanitizeFirestoreData(effectiveMetrics);
      await updateDoc(postRef, cleanMetrics).catch(async () => {
        const fallbackPayload = sanitizeFirestoreData({
          ...cleanMetrics,
          ...(targetPost?.createdAt ? { createdAt: targetPost.createdAt } : {}),
        });
        await setDoc(postRef, fallbackPayload, { merge: true }).catch(() => {});
      });

      if (metrics.likesCount !== undefined && targetPost && targetPost.authorId) {
        if (likeDiff !== 0) {
          await setDoc(doc(db, 'users', targetPost.authorId), {
            totalLikesCount: increment(likeDiff),
            updatedAt: serverTimestamp(),
          }, { merge: true }).catch(() => {});

          setUsers(prev => prev.map(u => u.uid === targetPost.authorId ? {
            ...u,
            totalLikesCount: Math.max(0, (u.totalLikesCount || 0) + likeDiff)
          } : u));
        }
      }
    } catch (e) {
      console.warn('updatePostMetrics error:', e);
    }
  };

  const deletePost = async (
    postId: string,
    reason: string,
    options?: { skipAuthorCountDecrement?: boolean }
  ) => {
    if (!isAdminUser) {
      throw new Error('Only authorized administrators can delete posts.');
    }
    const targetPost = posts.find(p => p.id === postId);
    if (targetPost && isVideoPost(targetPost)) {
      await softDeleteVideo(postId, reason || 'Deleted by admin', {
        skipAuthorCountDecrement: options?.skipAuthorCountDecrement === true,
      });
      const updatedVideos = posts.filter(p => p.id !== postId);
      setPosts(updatedVideos);
      try {
        safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(updatedVideos, 25)));
      } catch {}
      recordAuditLog(
        'DELETE_POST',
        'post',
        postId,
        `Video #${postId} by @${targetPost.authorUsername} (Telegram media retained)`,
        reason,
        targetPost,
        { status: 'deleted', storageRetentionStatus: 'retained' }
      );
      return;
    }

    try {
      await deleteDoc(doc(db, 'posts', postId));
      if (targetPost?.authorId && !options?.skipAuthorCountDecrement) {
        const authorRef = doc(db, 'users', targetPost.authorId);
        await runTransaction(db, async (tx) => {
          const authorSnap = await tx.get(authorRef);
          if (!authorSnap.exists()) return;
          const cur = Math.max(0, Number(authorSnap.data()?.postsCount) || 0);
          tx.update(authorRef, {
            postsCount: Math.max(0, cur - 1),
            updatedAt: serverTimestamp(),
          });
        }).catch(() => {});
      }
    } catch (e) {
      console.warn('deletePost Firestore error:', e);
      throw new Error('পোস্টটি ডেটাবেস থেকে মুছে ফেলা যায়নি।');
    }

    const updated = posts.filter(p => p.id !== postId);
    setPosts(updated);
    try {
      safeLocalStorageSet('aissymon_admin_posts', JSON.stringify(compactPostsForCache(updated, 25)));
      try {
        const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
        safeLocalStorageSet('aissymon_custom_posts', JSON.stringify(compactPostsForCache(cached.filter(p => p.id !== postId), 20)));
      } catch {}
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('deletePost cache sync note:', e);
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
    const existingPost = posts.find(p => p.id === postId);
    if (existingPost) {
      await setDoc(doc(db, 'posts', postId), { isArchived: false, updatedAt: serverTimestamp() }, { merge: true });
      setPosts(prev => prev.map(p => (p.id === postId ? { ...p, isArchived: false } : p)));
    } else {
      const deletedEntry = auditLogs.find(
        (log) => log.action === 'DELETE_POST' && log.targetId === postId && log.previousState
      );
      if (!deletedEntry?.previousState) {
        throw new Error('পুনরুদ্ধারের জন্য পোস্টের ব্যাকআপ ডেটা পাওয়া যায়নি।');
      }
      const restoredData = sanitizeFirestoreData({
        ...(deletedEntry.previousState as Post),
        id: postId,
        isArchived: false,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'posts', postId), restoredData, { merge: true });
      setPosts(prev => [deletedEntry.previousState as Post, ...prev.filter(p => p.id !== postId)]);
    }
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
    try {
      await deleteDoc(doc(db, 'stories', storyId));
      window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
    } catch (e) {
      console.warn('deleteStory error:', e);
      throw new Error('স্টোরিটি ডেটাবেস থেকে মুছে ফেলা যায়নি।');
    }
    setStories(prev => prev.filter(s => s.id !== storyId));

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
    if (!isAdminUser) return;
    const targetComment = comments.find(c => c.id === commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));

    try {
      await deleteDoc(doc(db, 'comments', commentId));
      if (targetComment?.postId) {
        const postRef = doc(db, 'posts', targetComment.postId);
        await runTransaction(db, async (tx) => {
          const postSnap = await tx.get(postRef);
          if (!postSnap.exists()) return;
          const cur = Math.max(0, Number(postSnap.data()?.commentsCount) || 0);
          tx.update(postRef, { commentsCount: Math.max(0, cur - 1) });
        }).catch(() => {});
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
    const newAnn: AnnouncementItem = {
      ...announcement,
      id: `ann_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date(),
      createdBy: currentUser?.uid || '',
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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
      addedBy: currentUser?.uid || '',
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
    if (!isAdminUser) return;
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
    if (!isAdminUser) return;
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

  // Boost Marketplace Admin Operations (strict RBAC + Audit Logs + Real Notifications)
  const updateBoostPaymentSettings = async (settings: BoostPaymentSettings): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can update Boost payment settings.');
    }
    const prev = boostPaymentSettings;
    const normalized = mergeBoostPaymentSettings(settings);
    const cleanPayload = {
      ...sanitizeFirestoreData(normalized),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.username || currentUser.uid,
    };
    await setDoc(doc(db, 'boostSettings', 'payments'), cleanPayload, { merge: false });
    setBoostPaymentSettings({
      ...normalized,
      updatedAt: new Date(),
      updatedBy: currentUser.username || currentUser.uid,
    });
    recordAuditLog(
      'UPDATE_BOOST_PAYMENT_SETTINGS',
      'boost_settings',
      'payments',
      'Boost Payment Settings',
      'Updated bKash / Nagad / Rocket payment gateway settings',
      prev.methods,
      normalized.methods
    );
  };

  const updateBoostPricingSettings = async (settings: BoostPricingSettings): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can update Boost pricing settings.');
    }
    const prev = boostPricingSettings;
    const normalized = mergeBoostPricingSettings(settings);
    const cleanPayload = {
      ...sanitizeFirestoreData(normalized),
      updatedAt: serverTimestamp(),
      updatedBy: currentUser.username || currentUser.uid,
    };
    await setDoc(doc(db, 'boostSettings', 'pricing'), cleanPayload, { merge: false });
    setBoostPricingSettings({
      ...normalized,
      updatedAt: new Date(),
      updatedBy: currentUser.username || currentUser.uid,
    });
    recordAuditLog(
      'UPDATE_BOOST_PRICING_SETTINGS',
      'boost_settings',
      'pricing',
      'Boost Pricing Management',
      `Updated Boost pricing settings (discount multiplier: ${normalized.discountMultiplier})`,
      { discountMultiplier: prev.discountMultiplier, currency: prev.currency },
      { discountMultiplier: normalized.discountMultiplier, currency: normalized.currency }
    );
  };

  const sendBoostOrderNotification = async (order: BoostOrder, message: string) => {
    try {
      const notifId = `notif_boost_${order.id}_${Date.now()}`;
      await setDoc(doc(db, 'notifications', notifId), {
        id: notifId,
        recipientId: order.customerId,
        senderId: currentUser?.uid || 'admin',
        senderUsername: currentUser?.username || 'admin',
        senderPhotoURL: currentUser?.photoURL || '',
        senderIsVerified: Boolean(currentUser?.isVerified),
        senderHasGoldCrown: Boolean(currentUser?.hasGoldCrown),
        type: 'boost_order',
        postId: order.targetPostId,
        postImageUrl: order.targetPostThumbnailUrl || '',
        commentText: message.slice(0, 260),
        isRead: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Boost notification note:', err);
    }
  };

  const verifyBoostOrderPayment = async (
    orderId: string,
    decision: 'approve' | 'reject' | 'request_info' | 'refund',
    payload?: { reason?: string; adminNotes?: string; infoRequest?: string; refundNote?: string }
  ): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can verify Boost payments.');
    }
    const targetOrder = boostOrders.find((o) => o.id === orderId);
    if (!targetOrder) {
      throw new Error('Boost অর্ডারটি পাওয়া যায়নি।');
    }

    const nextPaymentStatus: BoostOrder['paymentStatus'] =
      decision === 'approve'
        ? 'Payment Verified — Awaiting Fulfillment'
        : decision === 'reject'
        ? 'Payment Rejected'
        : decision === 'refund'
        ? 'Payment Refunded'
        : 'Additional Info Requested';

    const actionLabel =
      decision === 'approve'
        ? 'Payment Approved'
        : decision === 'reject'
        ? 'Payment Rejected'
        : decision === 'refund'
        ? 'Payment Refunded'
        : 'Additional Info Requested';

    const noteText =
      decision === 'reject'
        ? (payload?.reason || '').trim() || 'পেমেন্ট তথ্য যাচাইয়ে মেলেনি।'
        : decision === 'refund'
        ? (payload?.refundNote || payload?.reason || '').trim() || 'পেমেন্ট রিফান্ড করা হয়েছে।'
        : decision === 'request_info'
        ? (payload?.infoRequest || '').trim() || 'অনুগ্রহ করে পেমেন্ট সম্পর্কে অতিরিক্ত তথ্য দিন।'
        : (payload?.adminNotes || '').trim() || 'পেমেন্ট সফলভাবে যাচাই করা হয়েছে।';

    const nextHistory = [
      ...(Array.isArray(targetOrder.history) ? targetOrder.history : []),
      {
        timestamp: new Date().toISOString(),
        actorId: currentUser.uid,
        actorUsername: currentUser.username || 'admin',
        actorRole: 'admin' as const,
        action: actionLabel,
        note: noteText,
      },
    ];

    const updates: Record<string, any> = {
      paymentStatus: nextPaymentStatus,
      history: nextHistory,
      verifiedByAdminId: currentUser.uid,
      verifiedByAdminUsername: currentUser.username || 'admin',
      verifiedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload?.adminNotes !== undefined) {
      updates.adminNotes = payload.adminNotes.trim();
    }
    if (decision === 'reject') {
      updates.rejectionReason = noteText;
    } else if (decision === 'request_info') {
      updates.additionalInfoRequest = noteText;
    } else if (decision === 'refund') {
      updates.refundNote = noteText;
      if (targetOrder.fulfillmentStatus !== 'Completed') {
        updates.fulfillmentStatus = 'Cancelled';
      }
    }

    await updateDoc(doc(db, 'boostOrders', orderId), sanitizeFirestoreData(updates));

    recordAuditLog(
      `BOOST_PAYMENT_${decision.toUpperCase()}`,
      'boost_order',
      orderId,
      `Order ${targetOrder.orderNumber} (@${targetOrder.customerUsername})`,
      noteText,
      { paymentStatus: targetOrder.paymentStatus },
      { paymentStatus: nextPaymentStatus }
    );

    const customerMessage =
      decision === 'approve'
        ? `আপনার Boost অর্ডার ${targetOrder.orderNumber}-এর পেমেন্ট ভেরিফাই হয়েছে! এখন ফুলফিলমেন্ট শুরু হবে।`
        : decision === 'reject'
        ? `আপনার Boost অর্ডার ${targetOrder.orderNumber}-এর পেমেন্ট বাতিল করা হয়েছে। কারণ: ${noteText}`
        : decision === 'refund'
        ? `আপনার Boost অর্ডার ${targetOrder.orderNumber}-এর পেমেন্ট রিফান্ড করা হয়েছে। বিবরণ: ${noteText}`
        : `আপনার Boost অর্ডার ${targetOrder.orderNumber} সম্পর্কে এডমিন তথ্য চেয়েছেন: ${noteText}`;
    await sendBoostOrderNotification(targetOrder, customerMessage);
  };

  const updateBoostOrderFulfillment = async (
    orderId: string,
    updatedServices: BoostOrderServiceItem[],
    adminNotes?: string,
    refundNote?: string
  ): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can manage Boost fulfillment.');
    }
    const targetOrder = boostOrders.find((o) => o.id === orderId);
    if (!targetOrder) {
      throw new Error('Boost অর্ডারটি পাওয়া যায়নি।');
    }

    const isPaymentApproved = targetOrder.paymentStatus === 'Payment Verified — Awaiting Fulfillment';
    const hasActiveFulfillmentStatus = updatedServices.some(
      (s) =>
        s.fulfillmentStatus === 'In Progress' ||
        s.fulfillmentStatus === 'Paused' ||
        s.fulfillmentStatus === 'Partially Completed' ||
        s.fulfillmentStatus === 'Completed' ||
        Number(s.deliveredQuantity) > 0
    );
    if (!isPaymentApproved && hasActiveFulfillmentStatus) {
      throw new Error('শুধুমাত্র পেমেন্ট অনুমোদিত (Approved) অর্ডারের ফুলফিলমেন্ট শুরু বা আপডেট করা যাবে।');
    }

    const sanitizedServices: BoostOrderServiceItem[] = updatedServices.map((s) => {
      const requested = Math.max(1, Math.floor(Number(s.requestedQuantity) || 1));
      const delivered = Math.max(0, Math.min(requested, Math.floor(Number(s.deliveredQuantity) || 0)));
      const remaining = Math.max(0, requested - delivered);
      let nextStatus: BoostFulfillmentStatus = s.fulfillmentStatus;
      if (nextStatus !== 'Cancelled' && nextStatus !== 'Paused') {
        if (delivered >= requested) nextStatus = 'Completed';
        else if (delivered > 0 && nextStatus === 'Pending') nextStatus = 'Partially Completed';
      }
      return {
        ...s,
        requestedQuantity: requested,
        deliveredQuantity: delivered,
        remainingQuantity: remaining,
        fulfillmentStatus: nextStatus,
        adminNote: (s.adminNote || '').trim(),
        updatedAt: new Date().toISOString(),
      };
    });

    const overallStatus = deriveOverallFulfillmentStatus(
      sanitizedServices.map((s) => s.fulfillmentStatus)
    );

    const nextHistory = [
      ...(Array.isArray(targetOrder.history) ? targetOrder.history : []),
      {
        timestamp: new Date().toISOString(),
        actorId: currentUser.uid,
        actorUsername: currentUser.username || 'admin',
        actorRole: 'admin' as const,
        action: `Fulfillment Updated: ${overallStatus}`,
        note: sanitizedServices
          .map((s) => `${s.label}: ${s.deliveredQuantity}/${s.requestedQuantity} (${s.fulfillmentStatus})`)
          .join(' • '),
      },
    ];

    const updates: Record<string, any> = {
      services: sanitizedServices,
      fulfillmentStatus: overallStatus,
      history: nextHistory,
      updatedAt: serverTimestamp(),
    };
    if (adminNotes !== undefined) updates.adminNotes = adminNotes.trim();
    if (refundNote !== undefined) updates.refundNote = refundNote.trim();

    await updateDoc(doc(db, 'boostOrders', orderId), sanitizeFirestoreData(updates));

    recordAuditLog(
      'BOOST_FULFILLMENT_UPDATED',
      'boost_order',
      orderId,
      `Order ${targetOrder.orderNumber} (@${targetOrder.customerUsername})`,
      `Updated fulfillment status to ${overallStatus}`,
      { fulfillmentStatus: targetOrder.fulfillmentStatus },
      { fulfillmentStatus: overallStatus, services: sanitizedServices }
    );

    await sendBoostOrderNotification(
      targetOrder,
      `আপনার Boost অর্ডার ${targetOrder.orderNumber}-এর ডেলিভারি স্ট্যাটাস আপডেট হয়েছে: ${overallStatus}`
    );
  };

  const getBoostOrderInternalNote = async (orderId: string): Promise<string> => {
    if (!isAdminUser || !orderId) return '';
    try {
      const snap = await getDoc(doc(db, 'boostInternalNotes', orderId));
      return snap.exists() ? String(snap.data()?.note || '') : '';
    } catch {
      return '';
    }
  };

  const saveBoostOrderInternalNote = async (orderId: string, note: string): Promise<void> => {
    if (!isAdminUser || !currentUser?.uid) {
      throw new Error('Only authorized administrators can manage internal Boost notes.');
    }
    const cleanNote = note.trim().slice(0, 2000);
    await setDoc(
      doc(db, 'boostInternalNotes', orderId),
      {
        orderId,
        note: cleanNote,
        updatedByAdminId: currentUser.uid,
        updatedByAdminUsername: currentUser.username || 'admin',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    recordAuditLog(
      'BOOST_INTERNAL_NOTE_UPDATED',
      'boost_order',
      orderId,
      `Internal Note • Order ${orderId}`,
      'Updated private internal administrative note'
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
    const pendingBoostOrders = boostOrders.filter(
      (o) =>
        o.paymentStatus === 'Payment Verification Pending' ||
        o.paymentStatus === 'Additional Info Requested'
    ).length;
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
      pendingBoostOrders,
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
        hasAdminPin,
        authenticateAdmin,
        updateAdminPin,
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
        boostPaymentSettings,
        boostPricingSettings,
        boostOrders,
        updateBoostPaymentSettings,
        updateBoostPricingSettings,
        verifyBoostOrderPayment,
        updateBoostOrderFulfillment,
        getBoostOrderInternalNote,
        saveBoostOrderInternalNote,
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
