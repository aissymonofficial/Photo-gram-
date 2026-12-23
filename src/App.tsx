import React, { useState, useEffect, useMemo } from 'react';
import { Header } from './components/common/Header';
import { BottomNav } from './components/common/BottomNav';
import { StoriesTray } from './components/feed/StoriesTray';
import { PostCard } from './components/feed/PostCard';
import { CommentsDrawer } from './components/post/CommentsDrawer';
import { ShareModal } from './components/feed/ShareModal';
import { PostOptionsMenu } from './components/feed/PostOptionsMenu';
import { ReportModal } from './components/common/ReportModal';
import { ExploreGrid } from './components/explore/ExploreGrid';
import { SearchModal } from './components/explore/SearchModal';
import { ReelsScreen } from './components/reels/ReelsScreen';
import { CreateReelModal } from './components/reels/CreateReelModal';
import { ShopScreen } from './components/shop/ShopScreen';
import { ActivityScreen } from './components/activity/ActivityScreen';
import { ProfileScreen } from './components/profile/ProfileScreen';
import { EditProfileModal } from './components/profile/EditProfileModal';
import { FollowersListModal } from './components/profile/FollowersListModal';
import { PostDetailModal } from './components/post/PostDetailModal';
import { EditPostModal } from './components/post/EditPostModal';
import { CreatePostModal } from './components/create/CreatePostModal';
import { CreateStoryModal } from './components/stories/CreateStoryModal';
import { StoryViewerModal } from './components/stories/StoryViewerModal';
import { InstagramCreateCamera, CreateCameraMode } from './components/media/InstagramCreateCamera';
import { InboxScreen } from './components/chat/InboxScreen';
import { ChatConversationScreen as DirectChatScreen } from './components/chat/ChatConversationScreen';
import { SettingsScreen } from './components/profile/SettingsScreen';
import { LiveStreamScreen } from './components/live/LiveStreamScreen';
import { ProfileThreeLineSheet } from './components/profile/ProfileThreeLineSheet';
import { OtherUserOptionsModal } from './components/profile/OtherUserOptionsModal';
import { LoginModal } from './components/auth/LoginModal';
import { SignupModal } from './components/auth/SignupModal';
import { SwitchAccountModal } from './components/auth/SwitchAccountModal';
import { LogoutConfirmModal } from './components/auth/LogoutConfirmModal';
import { YourActivityModal } from './components/profile/YourActivityModal';
import { ArchiveModal } from './components/profile/ArchiveModal';
import { QrCodeModal } from './components/profile/QrCodeModal';
import { CloseFriendsModal } from './components/profile/CloseFriendsModal';
import { CreatorToolsModal } from './components/profile/CreatorToolsModal';
import { HelpCenterModal } from './components/profile/HelpCenterModal';
import { SavedPostsModal } from './components/profile/SavedPostsModal';
import { TwoFactorAuthModal as TwoFactorModal } from './components/profile/TwoFactorAuthModal';
import { DataStorageModal } from './components/profile/DataStorageModal';
import { FavoritesModal } from './components/profile/FavoritesModal';
import { DiscoverPeopleModal } from './components/profile/DiscoverPeopleModal';
import { PaymentsOrdersModal } from './components/profile/PaymentsOrdersModal';
import { ProfileVisitorsModal } from './components/profile/ProfileVisitorsModal';
import { BoostOrderModal } from './components/boost/BoostOrderModal';
import { AdminPanel } from './components/admin/AdminPanel';
import { ActiveCallModal } from './components/call/ActiveCallModal';
import { Post, Story, UserProfile, ProfileVisitor } from './types';
import { auth, db } from './firebase/config';
import { collection, query, where, orderBy, limit, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { AuthScreen } from './components/auth/AuthScreen';
import { AuthModal } from './components/auth/AuthModal';
import { UploadIndicator } from './components/common/UploadIndicator';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { CallProvider } from './context/CallContext';
import { UploadProgressProvider } from './context/UploadProgressContext';
import { FeedPlaybackProvider, useFeedPlayback } from './context/FeedPlaybackContext';
import { parseFirestoreDate, resolveStableCreatedAt } from './utils/firestoreUtils';
import { canViewPost } from './utils/postVisibility';
import { getMinimumBoostStartingPrice } from './utils/boostPricing';
import { safeLocalStorageSet, compactPostsForCache, compactStoriesForCache } from './utils/safeStorage';
import { hasChildBackHandlers, runTopChildBackHandler, subscribeBackStack } from './utils/backStack';
import { getHiddenReelIds } from './utils/reelActions';
import { ReelsIcon } from './components/common/ReelsIcon';
import { Avatar } from './components/common/Avatar';
import { DEFAULT_AVATAR_URL } from './utils/defaultAvatars';
import { primeCameraPreviewStream } from './utils/mediaPermissions';
import { triggerApkDownload } from './utils/appDownload';
import {
  PlusCircle,
  Image as ImageIcon,
  Home,
  Search,
  Compass,
  PlusSquare,
  Heart,
  Send,
  Settings,
  Crown,
  Moon,
  Sun,
  LogIn,
  UserPlus,
  Download,
  Loader2,
} from 'lucide-react';

const MainAppContent: React.FC = () => {
  const { currentUser, firebaseUser, isAdmin, allAccounts, usersSynced, savedPostIds, followingIds } = useAuth();
  const {
    openAdminPanel,
    closeAdminPanel,
    isAdminPanelOpen,
    goldCrownRequests,
    reports,
    boostOrders,
    boostPricingSettings,
  } = useAdmin();
  const { theme, toggleTheme } = useTheme();
  const { activePostId, setSuspended, setHasOverlayOpen } = useFeedPlayback();

  const isAuthorizedAdmin = isAdmin;
  const pendingAdminItems = isAuthorizedAdmin
    ? (goldCrownRequests || []).filter(r => r.status === 'pending').length +
      (reports || []).filter(r => r.status === 'pending').length +
      (boostOrders || []).filter(
        o =>
          o.paymentStatus === 'Payment Verification Pending' ||
          o.paymentStatus === 'Additional Info Requested'
      ).length
    : 0;

  // Primary navigation tab: 'home' | 'explore' | 'reels' | 'shop' | 'activity' | 'profile'
  const [currentTab, setCurrentTab] = useState<string>('home');
  const [homeFeedFilter, setHomeFeedFilter] = useState<'for_you' | 'following'>('for_you');
  const [activeReelId, setActiveReelId] = useState<string | null>(null);
  const [exploreTagFilter, setExploreTagFilter] = useState<string | null>(null);
  const [isDownloadingDesktopApk, setIsDownloadingDesktopApk] = useState(false);
  const [desktopApkNotice, setDesktopApkNotice] = useState<string | null>(null);

  const handleDesktopDownloadApp = async () => {
    if (isDownloadingDesktopApk) return;
    setIsDownloadingDesktopApk(true);
    setDesktopApkNotice(null);
    try {
      const result = await triggerApkDownload();
      if (!result.started && result.message) {
        setDesktopApkNotice(result.message);
        window.setTimeout(() => setDesktopApkNotice(null), 3500);
      }
    } finally {
      setIsDownloadingDesktopApk(false);
    }
  };

  // Sub-screens & Navigation overlay states
  const [inboxOpen, setInboxOpen] = useState<boolean>(false);
  const [activeChatUser, setActiveChatUser] = useState<UserProfile | null>(null);
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  // Modals & Bottom Sheets
  const [searchModalOpen, setSearchModalOpen] = useState<boolean>(false);
  const [createPostOpen, setCreatePostOpen] = useState<boolean>(false);
  const [createReelOpen, setCreateReelOpen] = useState<boolean>(false);
  const [createStoryOpen, setCreateStoryOpen] = useState<boolean>(false);
  const [createCameraOpen, setCreateCameraOpen] = useState<boolean>(false);
  const [createCameraMode, setCreateCameraMode] = useState<CreateCameraMode>('post');
  const [pendingPostFiles, setPendingPostFiles] = useState<File[] | null>(null);
  const [pendingPostAudio, setPendingPostAudio] = useState<{ file?: File; url?: string; title?: string } | null>(null);
  const [pendingStoryFile, setPendingStoryFile] = useState<File | null>(null);
  const [pendingReelVideoFile, setPendingReelVideoFile] = useState<File | null>(null);
  const [pendingReelAudio, setPendingReelAudio] = useState<{ file?: File; url?: string; title?: string } | null>(null);
  const [pendingCameraAudio, setPendingCameraAudio] = useState<{ file?: File; url?: string; title?: string } | null>(null);
  const [pendingReelRemixFrom, setPendingReelRemixFrom] = useState<{ postId: string; authorUsername: string } | null>(null);
  const [pendingMediaFilter, setPendingMediaFilter] = useState<string>('Normal');
  const [hiddenPostIds, setHiddenPostIds] = useState<Set<string>>(() => getHiddenReelIds());
  const [storyViewerOpen, setStoryViewerOpen] = useState<boolean>(false);
  const [liveStreamOpen, setLiveStreamOpen] = useState<boolean>(false);
  const [threeLineMenuOpen, setThreeLineMenuOpen] = useState<boolean>(false);
  const [loginModalOpen, setLoginModalOpen] = useState<boolean>(false);
  const [loginPreFillEmail, setLoginPreFillEmail] = useState<string>('');
  const [signupModalOpen, setSignupModalOpen] = useState<boolean>(false);
  const [switchModalOpen, setSwitchModalOpen] = useState<boolean>(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState<boolean>(false);
  const [yourActivityOpen, setYourActivityOpen] = useState<boolean>(false);
  const [archiveOpen, setArchiveOpen] = useState<boolean>(false);
  const [qrCodeOpen, setQrCodeOpen] = useState<boolean>(false);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState<boolean>(false);
  const [creatorToolsOpen, setCreatorToolsOpen] = useState<boolean>(false);
  const [helpCenterOpen, setHelpCenterOpen] = useState<boolean>(false);
  const [savedPostsModalOpen, setSavedPostsModalOpen] = useState<boolean>(false);
  const [twoFactorModalOpen, setTwoFactorModalOpen] = useState<boolean>(false);
  const [dataStorageModalOpen, setDataStorageModalOpen] = useState<boolean>(false);
  const [favoritesModalOpen, setFavoritesModalOpen] = useState<boolean>(false);
  const [discoverPeopleOpen, setDiscoverPeopleOpen] = useState<boolean>(false);
  const [paymentsOrdersOpen, setPaymentsOrdersOpen] = useState<boolean>(false);
  const [profileVisitorsOpen, setProfileVisitorsOpen] = useState<boolean>(false);
  const [profileVisitors, setProfileVisitors] = useState<ProfileVisitor[]>([]);
  const [unreadVisitorsCount, setUnreadVisitorsCount] = useState<number>(0);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number>(0);
  const [editProfileOpen, setEditProfileOpen] = useState<boolean>(false);

  // Active items for drawers
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);
  const [selectedPostForOptions, setSelectedPostForOptions] = useState<Post | null>(null);
  const [selectedPostForBoost, setSelectedPostForBoost] = useState<Post | null>(null);
  const [paymentsInitialSection, setPaymentsInitialSection] = useState<'all' | 'boost'>('all');
  const [activeBoostedPostIds, setActiveBoostedPostIds] = useState<Set<string>>(() => new Set());
  const [selectedPostDetail, setSelectedPostDetail] = useState<Post | null>(null);

  const boostStartingPrice = useMemo(
    () => getMinimumBoostStartingPrice(boostPricingSettings),
    [boostPricingSettings]
  );

  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setActiveBoostedPostIds(new Set());
      return;
    }
    const q = query(collection(db, 'boostOrders'), where('customerId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const ids = new Set<string>();
        snap.forEach((d) => {
          const data = d.data() as any;
          if (
            data?.targetPostId &&
            data.paymentStatus !== 'Payment Rejected' &&
            data.paymentStatus !== 'Payment Refunded' &&
            data.fulfillmentStatus !== 'Cancelled'
          ) {
            ids.add(String(data.targetPostId));
          }
        });
        setActiveBoostedPostIds(ids);
      },
      () => {}
    );
    return () => unsub();
  }, [currentUser?.uid, firebaseUser?.uid, firebaseUser?.isAnonymous]);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [followersModalUser, setFollowersModalUser] = useState<UserProfile | null>(null);

  // Guest-First Browsing & Auth Interceptor States
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'signup'>('login');
  const [authModalPrompt, setAuthModalPrompt] = useState<string>('');

  const requireAuth = (action?: () => void, promptMsg?: string) => {
    if (currentUser) {
      action?.();
    } else {
      setAuthModalTab('login');
      setAuthModalPrompt(promptMsg || 'এই সুবিধাটি ব্যবহার করতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
      setAuthModalOpen(true);
    }
  };
  const [followersModalTab, setFollowersModalTab] = useState<'followers' | 'following'>('followers');
  const [reportingPost, setReportingPost] = useState<Post | null>(null);
  const [reportingUser, setReportingUser] = useState<UserProfile | null>(null);
  const [otherUserOptionsTarget, setOtherUserOptionsTarget] = useState<UserProfile | null>(null);

  const postsCreatedAtRef = React.useRef<Map<string, Date>>(new Map());
  const storiesCreatedAtRef = React.useRef<Map<string, Date>>(new Map());

  // Application Data States (Instant cache hydration + real-time Firebase sync)
  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const postsMap = new Map<string, Post>();
      const cachedFeed: Post[] = JSON.parse(localStorage.getItem('aissymon_cached_posts') || '[]');
      const customFeed: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
      [...cachedFeed, ...customFeed].forEach((p) => {
        if (p && p.id) {
          const stableDate = resolveStableCreatedAt(p.createdAt, postsCreatedAtRef.current.get(p.id), p.id);
          postsCreatedAtRef.current.set(p.id, stableDate);
          postsMap.set(p.id, { ...p, createdAt: stableDate });
        }
      });
      return Array.from(postsMap.values()).sort(
        (a, b) =>
          parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
          b.id.localeCompare(a.id)
      );
    } catch {
      return [];
    }
  });
  const [stories, setStories] = useState<Story[]>(() => {
    try {
      const storiesMap = new Map<string, Story>();
      const cachedStories: Story[] = JSON.parse(localStorage.getItem('aissymon_cached_stories') || '[]');
      const customStories: Story[] = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
      const now = Date.now();
      [...cachedStories, ...customStories].forEach((s) => {
        if (s && s.id) {
          const exp = parseFirestoreDate(s.expiresAt, now + 86400000).getTime();
          if (exp > now) {
            const stableCreated = resolveStableCreatedAt(s.createdAt, storiesCreatedAtRef.current.get(s.id), s.id);
            storiesCreatedAtRef.current.set(s.id, stableCreated);
            storiesMap.set(s.id, {
              ...s,
              createdAt: stableCreated,
              expiresAt: new Date(exp),
            });
          }
        }
      });
      return Array.from(storiesMap.values()).sort(
        (a, b) =>
          parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
          b.id.localeCompare(a.id)
      );
    } catch {
      return [];
    }
  });
  const [loadingFeed, setLoadingFeed] = useState<boolean>(() => {
    try {
      const cachedFeed = JSON.parse(localStorage.getItem('aissymon_cached_posts') || '[]');
      return !Array.isArray(cachedFeed) || cachedFeed.length === 0;
    } catch {
      return true;
    }
  });

  // Real-time Firestore synchronization for posts
  useEffect(() => {
    try {
      const q = query(collection(db, 'posts'));
      const unsub = onSnapshot(q, (snapshot) => {
        const postsMap = new Map<string, Post>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const stableCreated = resolveStableCreatedAt(
            data.createdAt,
            postsCreatedAtRef.current.get(docSnap.id),
            docSnap.id
          );
          postsCreatedAtRef.current.set(docSnap.id, stableCreated);
          postsMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            likesCount: Math.max(0, Number(data.likesCount) || 0),
            commentsCount: Math.max(0, Number(data.commentsCount) || 0),
            sharesCount: Math.max(0, Number(data.sharesCount) || 0),
            viewsCount: Math.max(0, Number(data.viewsCount) || 0),
            repostsCount: Math.max(0, Number(data.repostsCount) || 0),
            savesCount: Math.max(0, Number(data.savesCount) || 0),
            createdAt: stableCreated,
          } as Post);
        });

        // Merge recently created posts cache so user uploaded posts never flicker during network sync
        try {
          const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
          const now = Date.now();
          const recentThresholdMs = 45000;
          cached.forEach(cp => {
            const stableCustom = resolveStableCreatedAt(cp.createdAt, postsCreatedAtRef.current.get(cp.id), cp.id);
            const time = stableCustom.getTime();
            if (cp && cp.id && !postsMap.has(cp.id) && (now - time < recentThresholdMs)) {
              postsCreatedAtRef.current.set(cp.id, stableCustom);
              postsMap.set(cp.id, {
                ...cp,
                createdAt: stableCustom,
              });
            }
          });
        } catch {}

        const livePosts = Array.from(postsMap.values());
        livePosts.sort(
          (a, b) =>
            parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
            b.id.localeCompare(a.id)
        );
        setPosts(livePosts);
        setLoadingFeed(false);
        safeLocalStorageSet('aissymon_cached_posts', JSON.stringify(compactPostsForCache(livePosts, 25)));
      }, (err) => {
        console.warn('Realtime posts sync note:', err);
        setLoadingFeed(false);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
      setLoadingFeed(false);
    }
  }, []);

  // Keep feed synchronized with real-time Firestore collection
  // (Deletion and updates are naturally propagated to all clients via the onSnapshot listener above)

  // Real-time Firestore synchronization for stories
  useEffect(() => {
    try {
      const q = query(collection(db, 'stories'));
      const unsub = onSnapshot(q, (snapshot) => {
        const storiesMap = new Map<string, Story>();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          const stableCreated = resolveStableCreatedAt(
            data.createdAt,
            storiesCreatedAtRef.current.get(docSnap.id),
            docSnap.id
          );
          storiesCreatedAtRef.current.set(docSnap.id, stableCreated);
          storiesMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            createdAt: stableCreated,
            expiresAt: parseFirestoreDate(data.expiresAt, stableCreated.getTime() + 86400000),
          } as Story);
        });

        // Merge recently created stories cache so user uploaded stories never flicker during network sync
        try {
          const cached: Story[] = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
          const now = Date.now();
          const recentThresholdMs = 86400000;
          cached.forEach(cs => {
            const stableCustom = resolveStableCreatedAt(cs.createdAt, storiesCreatedAtRef.current.get(cs.id), cs.id);
            const time = stableCustom.getTime();
            if (cs && cs.id && !storiesMap.has(cs.id) && (now - time < recentThresholdMs)) {
              storiesCreatedAtRef.current.set(cs.id, stableCustom);
              storiesMap.set(cs.id, {
                ...cs,
                createdAt: stableCustom,
                expiresAt: parseFirestoreDate(cs.expiresAt, time + 86400000),
              });
            }
          });
        } catch {}

        const liveStories = Array.from(storiesMap.values()).sort(
          (a, b) =>
            parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime() ||
            b.id.localeCompare(a.id)
        );
        setStories(liveStories);
        safeLocalStorageSet('aissymon_cached_stories', JSON.stringify(compactStoriesForCache(liveStories, 20)));
      }, (err) => {
        console.warn('Realtime stories sync note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, []);

  useEffect(() => {
    const syncHidden = () => setHiddenPostIds(getHiddenReelIds());
    const onPrivacyChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.postId) return;
      if (detail.privacyStatus === 'private') {
        setPosts((prev) => prev.filter((p) => p.id !== detail.postId));
        setSelectedPostDetail((prev) => (prev?.id === detail.postId ? detail.post || prev : prev));
      } else if (detail.privacyStatus === 'public' && detail.post) {
        setPosts((prev) =>
          prev.some((p) => p.id === detail.postId)
            ? prev.map((p) => (p.id === detail.postId ? detail.post : p))
            : [detail.post, ...prev]
        );
        setSelectedPostDetail((prev) => (prev?.id === detail.postId ? detail.post : prev));
      }
    };
    const onVideoDeleted = (e: Event) => {
      const postId = (e as CustomEvent).detail?.postId;
      if (!postId) return;
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setSelectedPostDetail((prev) => (prev?.id === postId ? null : prev));
    };
    window.addEventListener('sc_hidden_sync', syncHidden);
    window.addEventListener('sc_video_privacy_changed', onPrivacyChanged);
    window.addEventListener('sc_video_deleted', onVideoDeleted);
    return () => {
      window.removeEventListener('sc_hidden_sync', syncHidden);
      window.removeEventListener('sc_video_privacy_changed', onPrivacyChanged);
      window.removeEventListener('sc_video_deleted', onVideoDeleted);
    };
  }, []);

  // Apply reducedMotion accessibility preference globally
  useEffect(() => {
    const reduced = Boolean(currentUser?.preferences?.reducedMotion);
    document.documentElement.classList.toggle('sc-reduced-motion', reduced);
  }, [currentUser?.preferences?.reducedMotion]);

  // Handle deep-links (?post=, #post-, #story-, #@username)
  const handledDeepLinkRef = React.useRef<string>('');
  useEffect(() => {
    const rawKey = `${window.location.search}|${window.location.hash}`;
    if (!rawKey || rawKey === '|' || handledDeepLinkRef.current === rawKey) return;

    const params = new URLSearchParams(window.location.search);
    const postParam = params.get('post');
    const hash = window.location.hash || '';

    if (hash.startsWith('#@')) {
      const targetUsername = decodeURIComponent(hash.slice(2)).trim().toLowerCase();
      if (!targetUsername) return;
      const found = allAccounts.find(u => (u.username || '').toLowerCase() === targetUsername);
      if (found) {
        handledDeepLinkRef.current = rawKey;
        setViewingProfileId(found.uid);
        setCurrentTab('profile');
      }
      return;
    }

    if (hash.startsWith('#story-')) {
      const storyId = hash.slice('#story-'.length);
      const foundIdx = stories.findIndex(s => s.id === storyId);
      if (foundIdx >= 0) {
        handledDeepLinkRef.current = rawKey;
        setActiveStoryIndex(foundIdx);
        setStoryViewerOpen(true);
      }
      return;
    }

    const targetPostId = postParam || (hash.startsWith('#post-') ? hash.slice('#post-'.length) : '');
    if (targetPostId) {
      const foundPost = posts.find(p => p.id === targetPostId);
      if (foundPost && canViewPost(foundPost, currentUser, followingIds, allAccounts)) {
        handledDeepLinkRef.current = rawKey;
        if (foundPost.isReel) {
          setActiveReelId(foundPost.id);
          setCurrentTab('reels');
        } else {
          setSelectedPostDetail(foundPost);
        }
      }
    }
  }, [allAccounts, stories, posts, currentUser, followingIds]);

  // Handle post creation
  const handlePostCreated = (newPost: Post) => {
    setPosts(prev => {
      const exists = prev.some(p => p.id === newPost.id);
      return exists ? prev : [newPost, ...prev];
    });
    setCurrentTab('home');
  };

  // Handle story creation
  const handleStoryCreated = (newStory: Story) => {
    setStories(prev => {
      const exists = prev.some(s => s.id === newStory.id);
      return exists ? prev : [newStory, ...prev];
    });
  };

  // Open story viewer
  const handleOpenStory = (story: Story) => {
    const idx = stories.findIndex(s => s.id === story.id);
    setActiveStoryIndex(idx >= 0 ? idx : 0);
    setStoryViewerOpen(true);
  };

  // View profile helper
  const handleViewProfile = (userId: string) => {
    setViewingProfileId(userId);
    setCurrentTab('profile');
    setInboxOpen(false);
    setActiveChatUser(null);
    setSettingsOpen(false);
  };

  // Real-time unread counts & live notification banners for notifications and messages
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [unreadMsgCount, setUnreadMsgCount] = useState<number>(0);
  const [liveBanner, setLiveBanner] = useState<{
    id: string;
    kind: 'message' | 'activity';
    username: string;
    photoURL?: string;
    text: string;
    senderId?: string;
    postId?: string;
  } | null>(null);
  const bannerTimerRef = React.useRef<number | null>(null);
  const activeTabRef = React.useRef<string>(currentTab);
  const activeChatUidRef = React.useRef<string | null>(activeChatUser?.uid || null);
  const accountsRef = React.useRef<UserProfile[]>(allAccounts);
  const prefsRef = React.useRef(currentUser?.preferences);

  useEffect(() => {
    activeTabRef.current = currentTab;
  }, [currentTab]);
  useEffect(() => {
    activeChatUidRef.current = activeChatUser?.uid || null;
  }, [activeChatUser?.uid]);
  useEffect(() => {
    accountsRef.current = allAccounts;
  }, [allAccounts]);
  useEffect(() => {
    prefsRef.current = currentUser?.preferences;
  }, [currentUser?.preferences]);

  const playSubtleNotifChime = React.useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.17);
      setTimeout(() => ctx.close().catch(() => {}), 260);
    } catch {}
  }, []);

  const showLiveBanner = React.useCallback(
    (payload: {
      id: string;
      kind: 'message' | 'activity';
      username: string;
      photoURL?: string;
      text: string;
      senderId?: string;
      postId?: string;
    }) => {
      if (
        prefsRef.current?.notificationsEnabled === false ||
        prefsRef.current?.pauseAllNotifications === true
      ) {
        return;
      }
      setLiveBanner(payload);
      playSubtleNotifChime();
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => {
        setLiveBanner(null);
      }, 4500);
    },
    [playSubtleNotifChime]
  );

  // Real-time notifications count + instant banner listener
  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setUnreadNotifCount(0);
      return;
    }
    let initialized = false;
    const seenIds = new Set<string>();
    try {
      const q = query(
        collection(db, 'notifications'),
        where('recipientId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let unread = 0;
        let newestBanner: {
          id: string;
          kind: 'activity';
          username: string;
          photoURL?: string;
          text: string;
          senderId?: string;
          postId?: string;
        } | null = null;

        snap.forEach(d => {
          const data = d.data();
          if (!data.read && !data.isRead) unread++;

          if (!initialized) {
            seenIds.add(d.id);
          } else if (!seenIds.has(d.id)) {
            seenIds.add(d.id);
            if (!data.read && !data.isRead && activeTabRef.current !== 'activity') {
              const type = data.type;
              const desc =
                type === 'like'
                  ? 'liked your post'
                  : type === 'comment'
                  ? `commented: ${data.commentText || ''}`.trim()
                  : type === 'reply'
                  ? `replied: ${data.commentText || ''}`.trim()
                  : type === 'follow'
                  ? 'started following you'
                  : data.commentText || 'sent you a notification';
              newestBanner = {
                id: d.id,
                kind: 'activity',
                username: data.senderUsername || 'someone',
                photoURL: data.senderPhotoURL,
                text: desc,
                senderId: data.senderId,
                postId: data.postId,
              };
            }
          }
        });
        initialized = true;
        setUnreadNotifCount(unread);
        if (newestBanner) showLiveBanner(newestBanner);
      }, (err) => console.warn('Unread notif sync:', err));
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid, firebaseUser?.uid, showLiveBanner]);

  // Real-time conversations unread count + instant incoming DM banner listener
  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setUnreadMsgCount(0);
      return;
    }
    let initialized = false;
    const convTimestamps = new Map<string, number>();
    try {
      const q = query(
        collection(db, 'conversations'),
        where('participants', 'array-contains', currentUser.uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let unread = 0;
        let newestMsgBanner: {
          id: string;
          kind: 'message';
          username: string;
          photoURL?: string;
          text: string;
          senderId?: string;
        } | null = null;

        snap.forEach(d => {
          const data = d.data();
          const isUnreadForMe = Array.isArray(data.unreadBy) && data.unreadBy.includes(currentUser.uid);
          if (isUnreadForMe) {
            unread++;
          }
          const lastAtMs = parseFirestoreDate(data.lastMessageAt || data.updatedAt, 0).getTime();
          const prevMs = convTimestamps.get(d.id) || 0;

          if (!initialized) {
            convTimestamps.set(d.id, lastAtMs);
          } else if (lastAtMs > prevMs) {
            convTimestamps.set(d.id, lastAtMs);
            const senderId = data.lastMessageSenderId;
            if (
              isUnreadForMe &&
              senderId &&
              senderId !== currentUser.uid &&
              activeChatUidRef.current !== senderId
            ) {
              const senderMeta =
                data.participantUsers?.[senderId] ||
                accountsRef.current.find(u => u.uid === senderId);
              newestMsgBanner = {
                id: `${d.id}_${lastAtMs}`,
                kind: 'message',
                username: senderMeta?.username || 'New message',
                photoURL: senderMeta?.photoURL,
                text: data.lastMessage || 'Sent you a message',
                senderId,
              };
            }
          }
        });
        initialized = true;
        setUnreadMsgCount(unread);
        if (newestMsgBanner) showLiveBanner(newestMsgBanner);
      }, (err) => console.warn('Unread msg sync:', err));
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid, firebaseUser?.uid, showLiveBanner]);

  // Fallback for author profile if viewing someone not yet in allAccounts
  const postAuthorFallback = viewingProfileId
    ? posts.find(p => p.authorId === viewingProfileId)
    : null;

  // Get active profile to render dynamically
  const profileToRender: UserProfile | null = viewingProfileId
    ? allAccounts.find(u => u.uid === viewingProfileId) || (postAuthorFallback ? {
        uid: postAuthorFallback.authorId,
        username: postAuthorFallback.authorUsername,
        displayName: postAuthorFallback.authorDisplayName,
        photoURL: postAuthorFallback.authorPhotoURL,
        followersCount: 0,
        followingCount: 0,
        postsCount: posts.filter(p => p.authorId === viewingProfileId).length,
        isVerified: false,
        hasGoldCrown: false,
        isPrivate: false,
        bio: '',
        role: 'user'
      } as UserProfile : {
        uid: viewingProfileId,
        username: 'user',
        displayName: 'User',
        photoURL: '',
        followersCount: 0,
        followingCount: 0,
        postsCount: 0,
        isVerified: false,
        hasGoldCrown: false,
        isPrivate: false,
        bio: '',
        role: 'user'
      } as UserProfile)
    : currentUser;

  // Keep ref of profileVisitorsOpen so incoming visits while modal is open mark seen immediately
  const profileVisitorsOpenRef = React.useRef(profileVisitorsOpen);
  useEffect(() => {
    profileVisitorsOpenRef.current = profileVisitorsOpen;
  }, [profileVisitorsOpen]);

  // Real-time Profile Visitors listener (own profile, bounded to 100 most recent)
  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setProfileVisitors([]);
      setUnreadVisitorsCount(0);
      return;
    }
    try {
      const visitorsRef = query(
        collection(db, 'users', currentUser.uid, 'profileVisitors'),
        orderBy('visitedAt', 'desc'),
        limit(100)
      );
      const unsub = onSnapshot(
        visitorsRef,
        (snap) => {
          const list: ProfileVisitor[] = [];
          snap.forEach((d) => {
            const data = d.data() as ProfileVisitor;
            if (data?.visitorId && data.visitorId !== currentUser.uid) {
              list.push({ ...data, visitorId: data.visitorId || d.id });
            }
          });
          list.sort(
            (a, b) =>
              parseFirestoreDate(b.visitedAt, 0).getTime() -
              parseFirestoreDate(a.visitedAt, 0).getTime()
          );
          setProfileVisitors(list);
          if (profileVisitorsOpenRef.current) {
            try {
              localStorage.setItem(`sc_visitors_last_seen_${currentUser.uid}`, String(Date.now()));
            } catch {}
          }
        },
        (err) => console.warn('Profile visitors listener note:', err)
      );
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid, firebaseUser?.uid]);

  // Filter out deleted accounts once usersSynced settles so badge count matches modal exactly
  const validProfileVisitors = React.useMemo(() => {
    if (!usersSynced || allAccounts.length === 0) return profileVisitors;
    const validIds = new Set(allAccounts.map((u) => u.uid));
    return profileVisitors.filter((v) => validIds.has(v.visitorId));
  }, [profileVisitors, usersSynced, allAccounts]);

  // Keep unseen badge synced with validProfileVisitors and modal open state
  useEffect(() => {
    if (!currentUser?.uid || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setUnreadVisitorsCount(0);
      return;
    }
    if (profileVisitorsOpen) {
      try {
        localStorage.setItem(`sc_visitors_last_seen_${currentUser.uid}`, String(Date.now()));
      } catch {}
      setUnreadVisitorsCount(0);
      return;
    }
    try {
      const seenKey = `sc_visitors_last_seen_${currentUser.uid}`;
      const lastSeen = Number(localStorage.getItem(seenKey) || '0');
      const unseen = validProfileVisitors.filter(
        (v) => parseFirestoreDate(v.visitedAt, 0).getTime() > lastSeen
      ).length;
      setUnreadVisitorsCount(unseen);
    } catch {
      setUnreadVisitorsCount(0);
    }
  }, [validProfileVisitors, profileVisitorsOpen, currentUser?.uid, firebaseUser?.uid]);

  // Record real profile visit when viewing another user's profile (throttled per session)
  const visitedProfilesSessionRef = React.useRef<Map<string, number>>(new Map());
  useEffect(() => {
    if (currentTab !== 'profile' || !profileToRender?.uid || !currentUser?.uid) return;
    const targetUid = profileToRender.uid;
    if (targetUid === currentUser.uid) return;
    if (!auth.currentUser || auth.currentUser.isAnonymous) return;
    if (currentUser.preferences?.privacy?.profileViewHistory === false) return;

    // Wait until target user's real Firestore doc is loaded so we respect their real privacy setting
    const targetAccount = allAccounts.find((u) => u.uid === targetUid);
    if (!targetAccount) return;
    if (targetAccount.preferences?.privacy?.profileViewHistory === false) return;

    const visitKey = `${currentUser.uid}_${targetUid}`;
    const lastRecorded = visitedProfilesSessionRef.current.get(visitKey) || 0;
    if (Date.now() - lastRecorded < 5 * 60 * 1000) return;
    visitedProfilesSessionRef.current.set(visitKey, Date.now());

    setDoc(
      doc(db, 'users', targetUid, 'profileVisitors', currentUser.uid),
      {
        visitorId: currentUser.uid,
        username: currentUser.username,
        displayName: currentUser.displayName || currentUser.username,
        photoURL: currentUser.photoURL || '',
        isVerified: Boolean(currentUser.isVerified),
        hasGoldCrown: Boolean(currentUser.hasGoldCrown),
        visitedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {
      visitedProfilesSessionRef.current.delete(visitKey);
    });
  }, [
    currentTab,
    profileToRender?.uid,
    allAccounts,
    currentUser?.uid,
    currentUser?.username,
    currentUser?.displayName,
    currentUser?.photoURL,
    currentUser?.isVerified,
    currentUser?.hasGoldCrown,
    currentUser?.preferences?.privacy?.profileViewHistory,
  ]);

  const openCreateCamera = (mode: CreateCameraMode = 'post') => {
    primeCameraPreviewStream('environment');
    setCreateCameraMode(mode);
    setCreateCameraOpen(true);
  };

  // Handle Tab Change
  const handleTabChange = (tab: string) => {
    if (tab === 'create') {
      if (!currentUser) {
        requireAuth(undefined, 'নতুন পোস্ট, স্টোরি বা রিলস শেয়ার করতে অনুগ্রহ করে লগইন করুন');
        return;
      }
      openCreateCamera('post');
      return;
    }
    if (tab === 'profile') {
      if (!currentUser && !viewingProfileId) {
        requireAuth(undefined, 'নিজের প্রোফাইল দেখতে অনুগ্রহ করে লগইন বা রেজিস্ট্রেশন করুন');
        return;
      }
      setViewingProfileId(null);
    }
    if (tab === 'activity') {
      if (!currentUser) {
        requireAuth(undefined, 'অ্যাক্টিভিটি ও নোটিফিকেশন দেখতে অনুগ্রহ করে লগইন করুন');
        return;
      }
    }
    setCurrentTab(tab);
    setInboxOpen(false);
    setActiveChatUser(null);
    setSettingsOpen(false);
  };

  const hasPlaybackPausingOverlay =
    inboxOpen ||
    Boolean(activeChatUser) ||
    settingsOpen ||
    createCameraOpen ||
    createPostOpen ||
    createReelOpen ||
    createStoryOpen ||
    storyViewerOpen ||
    liveStreamOpen ||
    searchModalOpen ||
    Boolean(selectedPostForOptions) ||
    Boolean(selectedPostForBoost) ||
    Boolean(selectedPostDetail) ||
    Boolean(editingPost) ||
    Boolean(followersModalUser) ||
    Boolean(reportingPost) ||
    Boolean(reportingUser) ||
    Boolean(otherUserOptionsTarget) ||
    threeLineMenuOpen ||
    loginModalOpen ||
    signupModalOpen ||
    switchModalOpen ||
    logoutConfirmOpen ||
    yourActivityOpen ||
    archiveOpen ||
    qrCodeOpen ||
    closeFriendsOpen ||
    creatorToolsOpen ||
    helpCenterOpen ||
    savedPostsModalOpen ||
    twoFactorModalOpen ||
    dataStorageModalOpen ||
    favoritesModalOpen ||
    discoverPeopleOpen ||
    paymentsOrdersOpen ||
    profileVisitorsOpen ||
    authModalOpen ||
    editProfileOpen ||
    Boolean(isAdminPanelOpen);

  const hasAnyOverlayOpen =
    hasPlaybackPausingOverlay ||
    Boolean(selectedPostForComments) ||
    Boolean(selectedPostForShare);

  // Pause feed/reels playback only for fullscreen overlays or tab switches (keep playing behind Comments & Share)
  useEffect(() => {
    setSuspended(currentTab !== 'home' || hasPlaybackPausingOverlay);
    setHasOverlayOpen(hasPlaybackPausingOverlay);
  }, [currentTab, hasPlaybackPausingOverlay, setSuspended, setHasOverlayOpen]);

  const warmedVideoIdsRef = React.useRef<Set<string>>(new Set());

  // Pre-warm active feed video immediately and stagger next video so active playback never starves
  useEffect(() => {
    if (currentTab !== 'home' || hasPlaybackPausingOverlay) return;
    const extractFid = (p?: Post): string | null => {
      if (!p) return null;
      if (p.telegramFileId && (p.mediaType === 'video' || p.videoUrl)) {
        return p.telegramFileId;
      }
      if (Array.isArray(p.mediaItems)) {
        const firstVid = p.mediaItems.find((m) => m.type === 'video' && m.telegramFileId);
        if (firstVid?.telegramFileId) return firstVid.telegramFileId;
      }
      return null;
    };
    const warmOnce = (fid: string | null) => {
      if (!fid || warmedVideoIdsRef.current.has(fid)) return;
      warmedVideoIdsRef.current.add(fid);
      fetch(`/api/media/warm/${encodeURIComponent(fid)}?type=video`, { method: 'GET' }).catch(() => {});
    };

    const activePost = activePostId ? posts.find((p) => p.id === activePostId) : undefined;
    warmOnce(extractFid(activePost));

    const timer = window.setTimeout(() => {
      const nextVid = posts
        .filter((p) => p.id !== activePostId && (p.mediaType === 'video' || Boolean(p.videoUrl) || p.mediaItems?.some((m) => m.type === 'video')))
        .slice(0, 1)[0];
      warmOnce(extractFid(nextVid));
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [currentTab, hasPlaybackPausingOverlay, activePostId, posts]);

  // Android Hardware Back Button / Popstate navigation stack
  const [childBackActive, setChildBackActive] = useState<boolean>(() => hasChildBackHandlers());
  const [backStackTick, setBackStackTick] = useState<number>(0);
  const canNavigateBack = childBackActive || hasAnyOverlayOpen || Boolean(viewingProfileId) || currentTab !== 'home';
  const backHandlerRef = React.useRef<() => boolean>(() => false);
  const pushedHistoryRef = React.useRef<boolean>(false);

  useEffect(() => {
    return subscribeBackStack(() => {
      setChildBackActive(hasChildBackHandlers());
    });
  }, []);

  backHandlerRef.current = () => {
    if (runTopChildBackHandler()) {
      return true;
    }
    if (isAdminPanelOpen) { closeAdminPanel(); return true; }
    if (authModalOpen) { setAuthModalOpen(false); return true; }
    if (editProfileOpen) { setEditProfileOpen(false); return true; }
    if (loginModalOpen) { setLoginModalOpen(false); return true; }
    if (signupModalOpen) { setSignupModalOpen(false); return true; }
    if (switchModalOpen) { setSwitchModalOpen(false); return true; }
    if (logoutConfirmOpen) { setLogoutConfirmOpen(false); return true; }
    if (yourActivityOpen) { setYourActivityOpen(false); return true; }
    if (archiveOpen) { setArchiveOpen(false); return true; }
    if (qrCodeOpen) { setQrCodeOpen(false); return true; }
    if (closeFriendsOpen) { setCloseFriendsOpen(false); return true; }
    if (creatorToolsOpen) { setCreatorToolsOpen(false); return true; }
    if (helpCenterOpen) { setHelpCenterOpen(false); return true; }
    if (savedPostsModalOpen) { setSavedPostsModalOpen(false); return true; }
    if (twoFactorModalOpen) { setTwoFactorModalOpen(false); return true; }
    if (dataStorageModalOpen) { setDataStorageModalOpen(false); return true; }
    if (favoritesModalOpen) { setFavoritesModalOpen(false); return true; }
    if (discoverPeopleOpen) { setDiscoverPeopleOpen(false); return true; }
    if (paymentsOrdersOpen) { setPaymentsOrdersOpen(false); return true; }
    if (profileVisitorsOpen) { setProfileVisitorsOpen(false); return true; }
    if (threeLineMenuOpen) { setThreeLineMenuOpen(false); return true; }
    if (reportingPost) { setReportingPost(null); return true; }
    if (reportingUser) { setReportingUser(null); return true; }
    if (otherUserOptionsTarget) { setOtherUserOptionsTarget(null); return true; }
    if (editingPost) { setEditingPost(null); return true; }
    if (selectedPostForBoost) { setSelectedPostForBoost(null); return true; }
    if (selectedPostForOptions) { setSelectedPostForOptions(null); return true; }
    if (selectedPostForShare) { setSelectedPostForShare(null); return true; }
    if (selectedPostForComments) { setSelectedPostForComments(null); return true; }
    if (followersModalUser) { setFollowersModalUser(null); return true; }
    if (selectedPostDetail) { setSelectedPostDetail(null); return true; }
    if (createPostOpen) { setCreatePostOpen(false); return true; }
    if (createReelOpen) { setCreateReelOpen(false); return true; }
    if (createStoryOpen) { setCreateStoryOpen(false); return true; }
    if (createCameraOpen) { setCreateCameraOpen(false); return true; }
    if (storyViewerOpen) { setStoryViewerOpen(false); return true; }
    if (liveStreamOpen) { setLiveStreamOpen(false); return true; }
    if (searchModalOpen) { setSearchModalOpen(false); return true; }
    if (activeChatUser) { setActiveChatUser(null); return true; }
    if (inboxOpen) { setInboxOpen(false); return true; }
    if (settingsOpen) { setSettingsOpen(false); return true; }
    if (viewingProfileId) { setViewingProfileId(null); return true; }
    if (currentTab !== 'home') { setCurrentTab('home'); return true; }
    return false;
  };

  useEffect(() => {
    if (canNavigateBack && !pushedHistoryRef.current) {
      window.history.pushState({ scNav: true }, '');
      pushedHistoryRef.current = true;
    } else if (!canNavigateBack) {
      pushedHistoryRef.current = false;
    }
  }, [canNavigateBack, backStackTick]);

  useEffect(() => {
    const onPopState = () => {
      const handled = backHandlerRef.current();
      if (handled) {
        pushedHistoryRef.current = false;
        setBackStackTick((t) => t + 1);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  return (
    <div className="w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex overflow-hidden font-sans select-none">
      {/* Top Corner TikTok-style Upload Ring Indicator */}
      <UploadIndicator />

      {/* Desktop Left Navigation Sidebar (Instagram Web Style) */}
      <aside className="hidden md:flex w-60 xl:w-64 shrink-0 flex-col justify-between border-r border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black px-3 py-5 z-20">
        <div className="space-y-6">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleTabChange('home')}
            className="px-3 py-1 text-left w-full cursor-pointer"
          >
            <span className="font-black tracking-tight text-2xl text-neutral-950 dark:text-white">
              Social City
            </span>
          </button>

          {/* Primary Nav Links */}
          <nav aria-label="Desktop Navigation" className="space-y-1">
            {[
              { id: 'home', label: 'Home', icon: Home },
              { id: 'reels', label: 'Reels', icon: 'reels' as const },
              { id: 'messages', label: 'Messages', icon: Send, badge: unreadMsgCount },
              { id: 'search', label: 'Search', icon: Search },
              { id: 'explore', label: 'Explore', icon: Compass },
              { id: 'activity', label: 'Notifications', icon: Heart, badge: unreadNotifCount },
              { id: 'create', label: 'Create', icon: PlusSquare },
            ].map((item) => {
              const isActive =
                (item.id === 'messages' && (inboxOpen || Boolean(activeChatUser))) ||
                (item.id === 'search' && searchModalOpen) ||
                (!searchModalOpen && !inboxOpen && !activeChatUser && !settingsOpen && currentTab === item.id);

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'search') {
                      setSearchModalOpen(true);
                    } else if (item.id === 'messages') {
                      if (!currentUser) {
                        requireAuth(undefined, 'মেসেজ পাঠাতে অনুগ্রহ করে লগইন করুন');
                        return;
                      }
                      setActiveChatUser(null);
                      setSettingsOpen(false);
                      setInboxOpen(true);
                    } else {
                      handleTabChange(item.id);
                    }
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-neutral-100 dark:bg-neutral-900 font-extrabold text-neutral-950 dark:text-white'
                      : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-900/60 font-medium'
                  }`}
                >
                  <div className="flex items-center space-x-3.5">
                    {item.icon === 'reels' ? (
                      <ReelsIcon active={isActive} size={22} />
                    ) : (
                      <item.icon
                        size={22}
                        className={`${item.id === 'messages' ? '-rotate-12' : ''} ${
                          isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'
                        }`}
                      />
                    )}
                    <span className="text-sm">{item.label}</span>
                  </div>
                  {item.badge && item.badge > 0 ? (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}

            {/* Profile Nav Item */}
            <button
              type="button"
              onClick={() => handleTabChange('profile')}
              className={`w-full px-3 py-2.5 rounded-xl flex items-center space-x-3.5 transition-colors cursor-pointer ${
                !searchModalOpen && !inboxOpen && !activeChatUser && !settingsOpen && currentTab === 'profile'
                  ? 'bg-neutral-100 dark:bg-neutral-900 font-extrabold text-neutral-950 dark:text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-neutral-900/60 font-medium'
              }`}
            >
              <Avatar
                src={currentUser?.photoURL}
                alt={currentUser?.username || 'Profile'}
                size="xs"
                hasGoldCrown={currentUser?.hasGoldCrown}
                hologramRingStyle={currentUser?.hologramRingStyle}
                showCrownCorner={false}
              />
              <span className="text-sm truncate">
                {currentUser ? currentUser.username : 'Profile'}
              </span>
            </button>
          </nav>
        </div>

        {/* Bottom Utility Actions */}
        <div className="space-y-1.5 pt-3 border-t border-neutral-200 dark:border-neutral-800">
          {isAuthorizedAdmin && (
            <button
              type="button"
              onClick={() => openAdminPanel()}
              className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold text-xs cursor-pointer"
            >
              <span className="flex items-center space-x-2.5">
                <Crown size={17} />
                <span>Admin Panel</span>
              </span>
              {pendingAdminItems > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-black tabular-nums">
                  {pendingAdminItems}
                </span>
              )}
            </button>
          )}

          <button
            id="sidebar-download-app-btn"
            type="button"
            onClick={handleDesktopDownloadApp}
            disabled={isDownloadingDesktopApk}
            className="w-full px-3 py-2.5 rounded-xl flex items-center space-x-3 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer disabled:opacity-60"
            title="Android App (APK) ডাউনলোড করুন"
          >
            {isDownloadingDesktopApk ? (
              <Loader2 size={20} className="animate-spin shrink-0" />
            ) : (
              <Download size={20} className="shrink-0" />
            )}
            <span>Download App</span>
          </button>

          {desktopApkNotice && (
            <p
              role="status"
              aria-live="polite"
              className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-[11px] font-medium text-neutral-700 dark:text-neutral-300"
            >
              {desktopApkNotice}
            </p>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            className="w-full px-3 py-2.5 rounded-xl flex items-center space-x-3 text-sm text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          {currentUser ? (
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`w-full px-3 py-2.5 rounded-xl flex items-center space-x-3 text-sm cursor-pointer ${
                settingsOpen
                  ? 'bg-neutral-100 dark:bg-neutral-900 font-bold text-neutral-950 dark:text-white'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <Settings size={20} />
              <span>Settings</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('login');
                  setAuthModalPrompt('আপনার অ্যাকাউন্টে লগইন করুন');
                  setAuthModalOpen(true);
                }}
                className="py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold flex items-center justify-center space-x-1 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <LogIn size={13} />
                <span>লগইন</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthModalTab('signup');
                  setAuthModalPrompt('Social City এ নতুন অ্যাকাউন্ট তৈরি করুন');
                  setAuthModalOpen(true);
                }}
                className="py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold flex items-center justify-center space-x-1 hover:opacity-90 cursor-pointer"
              >
                <UserPlus size={13} />
                <span>রেজিস্ট্রেশন</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area (Edge-to-edge on mobile, responsive centered workspace on desktop) */}
      <div className="flex-1 h-full bg-white dark:bg-black flex flex-col relative overflow-hidden">
        {/* Render Inbox / Direct Messages */}
        {inboxOpen && !activeChatUser && (
          <InboxScreen
            onBack={() => setInboxOpen(false)}
            onOpenConversation={user => setActiveChatUser(user)}
          />
        )}

        {/* Render Active Direct Chat Screen */}
        {activeChatUser && (
          <DirectChatScreen
            targetUser={activeChatUser}
            onBack={() => setActiveChatUser(null)}
            onViewProfile={handleViewProfile}
          />
        )}

        {/* Render Settings Screen */}
        {settingsOpen && (
          <SettingsScreen
            onBack={() => setSettingsOpen(false)}
            onOpenTwoFactor={() => setTwoFactorModalOpen(true)}
            onOpenDataStorage={() => setDataStorageModalOpen(true)}
            onOpenFavorites={() => setFavoritesModalOpen(true)}
            onOpenDiscoverPeople={() => setDiscoverPeopleOpen(true)}
            onOpenPayments={() => setPaymentsOrdersOpen(true)}
            onOpenReels={() => {
              setSettingsOpen(false);
              setCurrentTab('reels');
            }}
          />
        )}

        {/* Main Interface Content */}
        {!inboxOpen && !activeChatUser && !settingsOpen && (
          <div className="flex-1 flex flex-col overflow-hidden relative">
            {/* Top Navigation Header (Reels & Activity render their own native full-bleed header) */}
            {currentTab !== 'activity' && currentTab !== 'reels' && (
              <Header
                currentTab={currentTab}
                title={
                  currentTab === 'profile'
                    ? profileToRender?.username
                    : currentTab === 'explore'
                    ? 'Explore'
                    : currentTab === 'shop'
                    ? 'Shop'
                    : undefined
                }
                profileUser={currentTab === 'profile' ? profileToRender : undefined}
                homeFeedFilter={homeFeedFilter}
                onChangeHomeFeedFilter={(f) => setHomeFeedFilter(f)}
                onBack={viewingProfileId ? () => setViewingProfileId(null) : undefined}
                onOpenCreate={() =>
                  requireAuth(
                    () => openCreateCamera('post'),
                    'নতুন পোস্ট, স্টোরি বা রিলস শেয়ার করতে অনুগ্রহ করে লগইন করুন'
                  )
                }
                onOpenDirect={() => {
                  if (!currentUser) {
                    requireAuth(undefined, 'মেসেজ পাঠাতে অনুগ্রহ করে লগইন করুন');
                    return;
                  }
                  setInboxOpen(true);
                }}
                onOpenNotifications={() => {
                  if (!currentUser) {
                    requireAuth(undefined, 'নোটিফিকেশন দেখতে অনুগ্রহ করে লগইন করুন');
                    return;
                  }
                  setCurrentTab('activity');
                }}
                onOpenLogin={() => {
                  setAuthModalTab('login');
                  setAuthModalPrompt('আপনার অ্যাকাউন্টে লগইন করুন');
                  setAuthModalOpen(true);
                }}
                onOpenSignup={() => {
                  setAuthModalTab('signup');
                  setAuthModalPrompt('Social City এ নতুন অ্যাকাউন্ট তৈরি করুন');
                  setAuthModalOpen(true);
                }}
                onOpenSettings={currentTab === 'profile' ? () => setThreeLineMenuOpen(true) : () => setSettingsOpen(true)}
                onOpenOtherUserOptions={() => {
                  if (profileToRender && profileToRender.uid !== currentUser?.uid) {
                    setOtherUserOptionsTarget(profileToRender);
                  }
                }}
                onOpenProfileVisitors={
                  currentTab === 'profile' && profileToRender?.uid === currentUser?.uid
                    ? () => setProfileVisitorsOpen(true)
                    : undefined
                }
                unreadProfileVisitorsCount={unreadVisitorsCount}
                onSwitchAccount={() => setSwitchModalOpen(true)}
                unreadNotifications={unreadNotifCount}
                unreadMessages={unreadMsgCount}
              />
            )}

            {/* Dynamic Tab Body */}
            <main className="flex-1 overflow-hidden relative flex flex-col">
              {/* 1. Home Feed Tab */}
              {currentTab === 'home' && (() => {
                const visibleHomePosts = posts.filter((p) => {
                  if (hiddenPostIds.has(p.id)) return false;
                  if (!canViewPost(p, currentUser, followingIds, allAccounts, { excludeOwnerPrivate: true })) return false;
                  if (homeFeedFilter === 'following' && currentUser) {
                    return p.authorId === currentUser.uid || followingIds.includes(p.authorId);
                  }
                  return true;
                });
                return (
                <div className="w-full flex-1 overflow-y-auto no-scrollbar pb-16 md:pb-8">
                  <div className="w-full max-w-[540px] mx-auto">
                  <StoriesTray
                    stories={stories || []}
                    onOpenStory={handleOpenStory}
                    onCreateStory={() => {
                      if (!currentUser) {
                        requireAuth(undefined, 'স্টোরি তৈরি করতে অনুগ্রহ করে লগইন করুন');
                        return;
                      }
                      openCreateCamera('story');
                    }}
                    onViewProfile={handleViewProfile}
                  />

                  {visibleHomePosts.length > 0 ? (
                    visibleHomePosts.map(post => (
                      <PostCard
                        key={post.id}
                        post={post}
                        onOpenComments={p => setSelectedPostForComments(p)}
                        onOpenShare={p => setSelectedPostForShare(p)}
                        onOpenOptions={p => setSelectedPostForOptions(p)}
                        onOpenBoost={p =>
                          requireAuth(() => setSelectedPostForBoost(p), 'পোস্ট Boost করতে অনুগ্রহ করে লগইন করুন')
                        }
                        boostStartingPrice={boostStartingPrice}
                        boostCurrency={boostPricingSettings?.currency || 'BDT'}
                        hasActiveBoost={activeBoostedPostIds.has(post.id)}
                        onOpenReel={(p) => {
                          setActiveReelId(p.id);
                          setCurrentTab('reels');
                        }}
                        onViewProfile={handleViewProfile}
                        onTagClick={(tag) => {
                          setExploreTagFilter(tag.replace(/^#/, ''));
                          setCurrentTab('explore');
                        }}
                        onRequireAuth={(msg) => requireAuth(undefined, msg)}
                      />
                    ))
                  ) : loadingFeed ? (
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-900">
                      {[0, 1].map((idx) => (
                        <div key={idx} className="p-3 space-y-2.5 animate-pulse">
                          <div className="flex items-center space-x-2.5">
                            <div className="w-8 h-8 rounded-full bg-neutral-200 dark:bg-neutral-800" />
                            <div className="h-3 w-28 rounded bg-neutral-200 dark:bg-neutral-800" />
                          </div>
                          <div className="w-full aspect-square rounded-lg bg-neutral-200 dark:bg-neutral-900" />
                        </div>
                      ))}
                    </div>
                  ) : homeFeedFilter === 'following' ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center mt-10 space-y-3 text-neutral-500 dark:text-neutral-400">
                      <h3 className="font-bold text-base text-neutral-800 dark:text-neutral-200">
                        Following ফিডে এখনো কোনো পোস্ট নেই
                      </h3>
                      <p className="text-xs max-w-xs leading-relaxed">
                        আপনি যাদের ফলো করেছেন তাদের পোস্ট এখানে দেখাবে, অথবা সবার পোস্ট দেখতে For You-তে যান।
                      </p>
                      <button
                        type="button"
                        onClick={() => setHomeFeedFilter('for_you')}
                        className="mt-1 px-5 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold active:scale-95 transition-transform"
                      >
                        For You দেখুন
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center p-8 text-center mt-12 space-y-3 text-neutral-500 dark:text-neutral-400">
                      <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400">
                        <ImageIcon size={32} />
                      </div>
                      <h3 className="font-bold text-base text-neutral-800 dark:text-neutral-200">
                        No Posts Yet
                      </h3>
                      <p className="text-xs max-w-xs leading-relaxed">
                        When someone shares a photo or visual story, it will appear here in real-time.
                      </p>
                      <button
                        onClick={() => requireAuth(() => openCreateCamera('post'), 'নতুন পোস্ট তৈরি করতে অনুগ্রহ করে লগইন করুন')}
                        className="mt-2 px-5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-neutral-950 text-xs font-bold shadow-sm active:scale-95 transition-transform flex items-center space-x-1.5"
                      >
                        <PlusCircle size={15} />
                        <span>Create First Post</span>
                      </button>
                    </div>
                  )}
                  </div>
                </div>
                );
              })()}

              {/* 2. Explore Tab */}
              {currentTab === 'explore' && (
                <div className="w-full flex-1 flex flex-col overflow-hidden max-w-5xl mx-auto">
                  <ExploreGrid
                    posts={posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts, { excludeOwnerPrivate: true }))}
                    onOpenPost={p => setSelectedPostDetail(p)}
                    onOpenSearch={() => setSearchModalOpen(true)}
                    selectedTag={exploreTagFilter}
                    onClearTag={() => setExploreTagFilter(null)}
                  />
                </div>
              )}

              {/* 3. Reels Screen */}
              {currentTab === 'reels' && (
                <div className="w-full flex-1 flex items-center justify-center bg-black overflow-hidden md:py-3">
                  <div className="w-full h-full md:max-w-[440px] md:rounded-3xl md:border md:border-neutral-800 overflow-hidden flex flex-col">
                    <ReelsScreen
                      initialReelId={activeReelId}
                      onConsumedInitialReelId={() => setActiveReelId(null)}
                      onOpenComments={p => setSelectedPostForComments(p)}
                      onOpenShare={p => setSelectedPostForShare(p)}
                      onOpenOptions={p => setSelectedPostForOptions(p)}
                      onOpenBoost={p =>
                        requireAuth(() => setSelectedPostForBoost(p), 'পোস্ট Boost করতে অনুগ্রহ করে লগইন করুন')
                      }
                      boostStartingPrice={boostStartingPrice}
                      boostCurrency={boostPricingSettings?.currency || 'BDT'}
                      activeBoostedPostIds={activeBoostedPostIds}
                      onViewProfile={handleViewProfile}
                      onTagClick={(tag) => {
                        setExploreTagFilter(tag.replace(/^#/, ''));
                        setCurrentTab('explore');
                      }}
                      onCreateReel={() => requireAuth(() => openCreateCamera('reel'), 'নতুন Reel আপলোড করতে অনুগ্রহ করে লগইন করুন')}
                      onUseAudio={(audio) => {
                        requireAuth(() => {
                          setPendingCameraAudio({ url: audio.url, title: audio.title });
                          openCreateCamera('reel');
                        }, 'এই সাউন্ড দিয়ে নতুন Reel তৈরি করতে অনুগ্রহ করে লগইন করুন');
                      }}
                      onRemixReel={(reel) => {
                        requireAuth(() => {
                          setPendingReelVideoFile(null);
                          setPendingReelRemixFrom({
                            postId: reel.id,
                            authorUsername: reel.authorUsername,
                          });
                          setPendingReelAudio(
                            reel.audioUrl || reel.videoUrl
                              ? {
                                  url: reel.audioUrl || reel.videoUrl,
                                  title: reel.audioTitle || `Remix • @${reel.authorUsername}`,
                                }
                              : null
                          );
                          setCreateReelOpen(true);
                        }, 'এই Reel-এর সাথে Remix করতে অনুগ্রহ করে লগইন করুন');
                      }}
                      onStoryCreated={handleStoryCreated}
                      onRequireAuth={(msg) => requireAuth(undefined, msg)}
                    />
                  </div>
                </div>
              )}

              {/* 4. Shop Screen */}
              {currentTab === 'shop' && (
                <ShopScreen
                  onBack={() => setCurrentTab('home')}
                  onRequireAuth={(msg) => requireAuth(undefined, msg)}
                  onOpenDirectMessage={(sellerUsername, sellerUid) => {
                    requireAuth(() => {
                      const sellerUser =
                        (sellerUid ? allAccounts.find(u => u.uid === sellerUid) : undefined) ||
                        allAccounts.find(u => (u.username || '').toLowerCase() === (sellerUsername || '').toLowerCase());
                      if (!sellerUser) {
                        setInboxOpen(true);
                        return;
                      }
                      setActiveChatUser(sellerUser);
                      setInboxOpen(true);
                    }, 'বিক্রেতার সাথে চ্যাট করতে অনুগ্রহ করে লগইন করুন');
                  }}
                />
              )}

              {/* 5. Activity / Notifications Tab */}
              {currentTab === 'activity' && (
                <ActivityScreen
                  posts={posts}
                  onViewProfile={handleViewProfile}
                  onOpenPost={p => setSelectedPostDetail(p)}
                  onOpenBoostOrders={() => {
                    setPaymentsInitialSection('boost');
                    setPaymentsOrdersOpen(true);
                  }}
                  onBack={() => setCurrentTab('home')}
                />
              )}

              {/* 6. Profile Tab */}
              {currentTab === 'profile' && profileToRender && (
                <ProfileScreen
                  user={profileToRender}
                  posts={posts.filter(p => p.authorId === profileToRender.uid && canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true }))}
                  allPosts={posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts, { excludeOwnerPrivate: true }))}
                  savedPosts={posts.filter(p => (savedPostIds || []).includes(p.id))}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onOpenEditProfile={() => setEditProfileOpen(true)}
                  onOpenFollowers={u => {
                    setFollowersModalUser(u);
                    setFollowersModalTab('followers');
                  }}
                  onOpenFollowing={u => {
                    setFollowersModalUser(u);
                    setFollowersModalTab('following');
                  }}
                  onOpenPost={p => setSelectedPostDetail(p)}
                  onOpenOptions={p => setSelectedPostForOptions(p)}
                  onDirectMessage={u => {
                    setActiveChatUser(u);
                    setInboxOpen(true);
                  }}
                  onOpenReels={(reelId) => {
                    if (reelId) setActiveReelId(reelId);
                    setViewingProfileId(null);
                    setCurrentTab('reels');
                  }}
                  onOpenLive={() => setLiveStreamOpen(true)}
                  onOpenShop={() => setCurrentTab('shop')}
                  onViewProfile={handleViewProfile}
                  onRequireAuth={(msg) => requireAuth(undefined, msg)}
                />
              )}
            </main>

            {/* Persistent Modern Mobile Bottom Navigation */}
            <BottomNav
              currentTab={currentTab}
              onTabChange={handleTabChange}
              isMessagesActive={inboxOpen || Boolean(activeChatUser)}
              unreadMessages={unreadMsgCount}
              onOpenMessages={() => {
                setActiveChatUser(null);
                setSettingsOpen(false);
                setInboxOpen(true);
              }}
              unreadActivity={unreadNotifCount > 0}
              onRequireAuth={msg => requireAuth(undefined, msg)}
            />
          </div>
        )}

        {/* Global Modals & Overlay Screens */}
        <InstagramCreateCamera
          isOpen={createCameraOpen}
          initialMode={createCameraMode}
          initialAudio={pendingCameraAudio}
          onConsumeInitialAudio={() => setPendingCameraAudio(null)}
          onClose={() => {
            setPendingCameraAudio(null);
            setCreateCameraOpen(false);
          }}
          onGoLive={() => setLiveStreamOpen(true)}
          onComplete={(mode, files, options) => {
            setPendingMediaFilter(options?.filter || 'Normal');
            if (mode === 'story' && files[0]) {
              setPendingStoryFile(files[0]);
              setCreateStoryOpen(true);
            } else if (mode === 'reel' && files[0]) {
              setPendingReelVideoFile(files[0]);
              setPendingReelRemixFrom(null);
              setPendingReelAudio(
                options?.audioFile || options?.audioUrl
                  ? { file: options.audioFile, url: options.audioUrl, title: options.audioTitle }
                  : null
              );
              setCreateReelOpen(true);
            } else if (files.length > 0) {
              setPendingPostFiles(files);
              setPendingPostAudio(
                options?.audioFile || options?.audioUrl
                  ? { file: options.audioFile, url: options.audioUrl, title: options.audioTitle }
                  : null
              );
              setCreatePostOpen(true);
            }
          }}
        />

        <CreatePostModal
          isOpen={createPostOpen}
          onClose={() => setCreatePostOpen(false)}
          onPostCreated={handlePostCreated}
          onStoryCreated={handleStoryCreated}
          initialFiles={pendingPostFiles}
          initialFilter={pendingMediaFilter}
          initialAudioFile={pendingPostAudio?.file || null}
          initialAudioUrl={pendingPostAudio?.url}
          initialAudioTitle={pendingPostAudio?.title}
          onConsumeInitialFiles={() => {
            setPendingPostFiles(null);
            setPendingPostAudio(null);
            setPendingMediaFilter('Normal');
          }}
        />

        <CreateReelModal
          isOpen={createReelOpen}
          onClose={() => setCreateReelOpen(false)}
          initialVideoFile={pendingReelVideoFile}
          initialAudioFile={pendingReelAudio?.file || null}
          initialAudioUrl={pendingReelAudio?.url}
          initialAudioTitle={pendingReelAudio?.title}
          initialFilter={pendingMediaFilter}
          initialRemixFrom={pendingReelRemixFrom}
          onConsumeInitialMedia={() => {
            setPendingReelVideoFile(null);
            setPendingReelAudio(null);
            setPendingReelRemixFrom(null);
            setPendingMediaFilter('Normal');
          }}
          onReelCreated={(newReel) => {
            setPosts(prev => (prev.some(p => p.id === newReel.id) ? prev : [newReel, ...prev]));
            setCurrentTab('reels');
          }}
          onStoryCreated={handleStoryCreated}
          onSwitchToPostPhoto={(files) => {
            setPendingPostFiles(files);
            setCreatePostOpen(true);
          }}
        />

        <CreateStoryModal
          isOpen={createStoryOpen}
          onClose={() => setCreateStoryOpen(false)}
          onStoryCreated={handleStoryCreated}
          initialFile={pendingStoryFile}
          onConsumeInitialFile={() => setPendingStoryFile(null)}
        />

        <StoryViewerModal
          stories={stories}
          initialStoryIndex={activeStoryIndex}
          isOpen={storyViewerOpen}
          onClose={() => setStoryViewerOpen(false)}
          onViewProfile={handleViewProfile}
        />

        {/* Live Stream Screen Overlay */}
        {liveStreamOpen && (
          <LiveStreamScreen
            onClose={() => setLiveStreamOpen(false)}
            onViewProfile={handleViewProfile}
          />
        )}

        <SearchModal
          isOpen={searchModalOpen}
          onClose={() => setSearchModalOpen(false)}
          posts={posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts, { excludeOwnerPrivate: true }))}
          onSelectUser={u => handleViewProfile(u.uid)}
          onSelectTag={(tag) => {
            setExploreTagFilter(tag.replace(/^#/, ''));
            setCurrentTab('explore');
          }}
        />

        <EditProfileModal
          isOpen={editProfileOpen}
          onClose={() => setEditProfileOpen(false)}
        />

        <CommentsDrawer
          post={selectedPostForComments}
          isOpen={!!selectedPostForComments}
          onClose={() => setSelectedPostForComments(null)}
          onViewProfile={handleViewProfile}
          onTagClick={(tag) => {
            setExploreTagFilter(tag.replace(/^#/, ''));
            setCurrentTab('explore');
          }}
          onRequireAuth={requireAuth}
        />

        <ShareModal
          post={selectedPostForShare}
          isOpen={!!selectedPostForShare}
          onClose={() => setSelectedPostForShare(null)}
          onAddToStory={handleStoryCreated}
          onOpenMoreOptions={(p) => setSelectedPostForOptions(p)}
          onReport={(p) => setReportingPost(p)}
          onRemix={(p) => {
            requireAuth(() => {
              setPendingReelVideoFile(null);
              setPendingReelRemixFrom({
                postId: p.id,
                authorUsername: p.authorUsername,
              });
              setPendingReelAudio(
                p.audioUrl || p.videoUrl
                  ? {
                      url: p.audioUrl || p.videoUrl,
                      title: p.audioTitle || `Remix • @${p.authorUsername}`,
                    }
                  : null
              );
              setCreateReelOpen(true);
            }, 'এই পোস্টের সাথে Remix করতে অনুগ্রহ করে লগইন করুন');
          }}
          onHidePost={(hiddenId) => {
            setHiddenPostIds((prev) => {
              const next = new Set(prev);
              next.add(hiddenId);
              return next;
            });
          }}
          onRequireAuth={(msg) => requireAuth(undefined, msg)}
        />

        <PostOptionsMenu
          post={selectedPostForOptions}
          isOpen={!!selectedPostForOptions}
          onClose={() => setSelectedPostForOptions(null)}
          onReport={p => setReportingPost(p)}
          onViewProfile={handleViewProfile}
          onEdit={p => setEditingPost(p)}
          onAddToStory={handleStoryCreated}
          onShare={(p) => setSelectedPostForShare(p)}
          onBoost={
            selectedPostForOptions &&
            (selectedPostForOptions.authorId === currentUser?.uid ||
              isAuthorizedAdmin ||
              boostPricingSettings?.allowPromotionOnOtherUsersPosts)
              ? (p) => {
                  requireAuth(() => setSelectedPostForBoost(p), 'পোস্ট Boost করতে অনুগ্রহ করে লগইন করুন');
                }
              : undefined
          }
          onRemix={(p) => {
            requireAuth(() => {
              setPendingReelVideoFile(null);
              setPendingReelRemixFrom({
                postId: p.id,
                authorUsername: p.authorUsername,
              });
              setPendingReelAudio(
                p.audioUrl || p.videoUrl
                  ? {
                      url: p.audioUrl || p.videoUrl,
                      title: p.audioTitle || `Remix • @${p.authorUsername}`,
                    }
                  : null
              );
              setCreateReelOpen(true);
            }, 'এই পোস্টের সাথে Remix করতে অনুগ্রহ করে লগইন করুন');
          }}
          onHidePost={(hiddenId) => {
            setHiddenPostIds(prev => {
              const next = new Set(prev);
              next.add(hiddenId);
              return next;
            });
          }}
          onDeleted={(deletedId) => {
            setPosts(prev => prev.filter(p => p.id !== deletedId));
            if (selectedPostDetail?.id === deletedId) {
              setSelectedPostDetail(null);
            }
          }}
          onRequireAuth={(msg) => requireAuth(undefined, msg)}
        />

        <EditPostModal
          post={editingPost}
          isOpen={!!editingPost}
          onClose={() => setEditingPost(null)}
          onPostUpdated={(updated) => {
            setPosts(prev => prev.map(p => (p.id === updated.id ? updated : p)));
            if (selectedPostDetail?.id === updated.id) {
              setSelectedPostDetail(updated);
            }
          }}
        />

        {/* Real-time Reporting Modal for Posts */}
        {reportingPost && (
          <ReportModal
            isOpen={!!reportingPost}
            onClose={() => setReportingPost(null)}
            targetId={reportingPost.id}
            targetType="post"
            targetAuthorUsername={reportingPost.authorUsername}
            targetContentSummary={reportingPost.caption?.substring(0, 50) || 'Post image content'}
          />
        )}

        {/* Real-time Reporting Modal for Users */}
        {reportingUser && (
          <ReportModal
            isOpen={!!reportingUser}
            onClose={() => setReportingUser(null)}
            targetId={reportingUser.uid}
            targetType="user"
            targetAuthorUsername={reportingUser.username}
            targetContentSummary={`User profile @${reportingUser.username}`}
          />
        )}

        {/* Options for other users' profiles (Three-dots) */}
        {otherUserOptionsTarget && (
          <OtherUserOptionsModal
            isOpen={!!otherUserOptionsTarget}
            targetUser={otherUserOptionsTarget}
            onClose={() => setOtherUserOptionsTarget(null)}
            onReport={u => {
              setOtherUserOptionsTarget(null);
              setReportingUser(u);
            }}
            onDirectMessage={u => {
              setOtherUserOptionsTarget(null);
              setActiveChatUser(u);
              setInboxOpen(true);
            }}
          />
        )}

        <PostDetailModal
          post={selectedPostDetail}
          isOpen={!!selectedPostDetail}
          isOverlayPaused={Boolean(
            selectedPostForOptions ||
            editingPost ||
            reportingPost
          )}
          onClose={() => setSelectedPostDetail(null)}
          onOpenComments={p => setSelectedPostForComments(p)}
          onOpenShare={p => setSelectedPostForShare(p)}
          onOpenOptions={p => setSelectedPostForOptions(p)}
          onOpenBoost={p =>
            requireAuth(() => setSelectedPostForBoost(p), 'পোস্ট Boost করতে অনুগ্রহ করে লগইন করুন')
          }
          boostStartingPrice={boostStartingPrice}
          boostCurrency={boostPricingSettings?.currency || 'BDT'}
          hasActiveBoost={selectedPostDetail ? activeBoostedPostIds.has(selectedPostDetail.id) : false}
          onViewProfile={handleViewProfile}
          onTagClick={(tag) => {
            setExploreTagFilter(tag.replace(/^#/, ''));
            setCurrentTab('explore');
          }}
          onRequireAuth={(msg) => requireAuth(undefined, msg)}
        />

        {followersModalUser && (
          <FollowersListModal
            user={followersModalUser}
            initialTab={followersModalTab}
            isOpen={!!followersModalUser}
            onClose={() => setFollowersModalUser(null)}
            onSelectUser={u => handleViewProfile(u.uid)}
          />
        )}

        {/* Unified Profile 3-Line Menu Action Sheet */}
        <ProfileThreeLineSheet
          isOpen={threeLineMenuOpen}
          onClose={() => setThreeLineMenuOpen(false)}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenYourActivity={() => setYourActivityOpen(true)}
          onOpenArchive={() => setArchiveOpen(true)}
          onOpenQrCode={() => setQrCodeOpen(true)}
          onOpenSaved={() => setSavedPostsModalOpen(true)}
          onOpenCloseFriends={() => setCloseFriendsOpen(true)}
          onOpenFavorites={() => setFavoritesModalOpen(true)}
          onOpenDiscoverPeople={() => setDiscoverPeopleOpen(true)}
          onOpenTwoFactor={() => setTwoFactorModalOpen(true)}
          onOpenDataStorage={() => setDataStorageModalOpen(true)}
          onOpenPayments={() => {
            setPaymentsInitialSection('all');
            setPaymentsOrdersOpen(true);
          }}
          onOpenBoostOrders={() => {
            setPaymentsInitialSection('boost');
            setPaymentsOrdersOpen(true);
          }}
          onOpenCreatorTools={() => setCreatorToolsOpen(true)}
          onOpenHelpCenter={() => setHelpCenterOpen(true)}
          onOpenLive={() => setLiveStreamOpen(true)}
          onOpenShop={() => setCurrentTab('shop')}
          onOpenSwitchAccounts={() => setSwitchModalOpen(true)}
          onOpenLogin={() => setLoginModalOpen(true)}
          onOpenSignup={() => setSignupModalOpen(true)}
          onOpenLogoutConfirm={() => setLogoutConfirmOpen(true)}
        />

        {/* Login Modal */}
        <LoginModal
          isOpen={loginModalOpen}
          initialEmail={loginPreFillEmail}
          onClose={() => setLoginModalOpen(false)}
          onOpenSignup={() => {
            setLoginModalOpen(false);
            setSignupModalOpen(true);
          }}
        />

        {/* Signup Modal */}
        <SignupModal
          isOpen={signupModalOpen}
          onClose={() => setSignupModalOpen(false)}
          onOpenLogin={(prefillEmail?: string) => {
            if (prefillEmail) setLoginPreFillEmail(prefillEmail);
            setSignupModalOpen(false);
            setLoginModalOpen(true);
          }}
        />

        {/* Switch Account Modal */}
        <SwitchAccountModal
          isOpen={switchModalOpen}
          onClose={() => setSwitchModalOpen(false)}
          onOpenLogin={(prefillEmail?: string) => {
            if (prefillEmail) setLoginPreFillEmail(prefillEmail);
            setSwitchModalOpen(false);
            setLoginModalOpen(true);
          }}
          onOpenSignup={() => {
            setSwitchModalOpen(false);
            setSignupModalOpen(true);
          }}
        />

        {/* Logout Confirm Modal */}
        <LogoutConfirmModal
          isOpen={logoutConfirmOpen}
          onClose={() => setLogoutConfirmOpen(false)}
          isLogoutAll={false}
        />

        {/* Your Activity Modal */}
        <YourActivityModal
          isOpen={yourActivityOpen}
          onClose={() => setYourActivityOpen(false)}
        />

        {/* Archive Modal */}
        <ArchiveModal
          isOpen={archiveOpen}
          onClose={() => setArchiveOpen(false)}
          onOpenPost={p => setSelectedPostDetail(p)}
        />

        {/* QR Code Modal */}
        <QrCodeModal
          isOpen={qrCodeOpen}
          onClose={() => setQrCodeOpen(false)}
        />

        {/* Saved Posts Modal */}
        <SavedPostsModal
          isOpen={savedPostsModalOpen}
          onClose={() => setSavedPostsModalOpen(false)}
          onOpenPost={p => setSelectedPostDetail(p)}
        />

        {/* Close Friends Modal */}
        <CloseFriendsModal
          isOpen={closeFriendsOpen}
          onClose={() => setCloseFriendsOpen(false)}
        />

        {/* Creator Tools Modal */}
        <CreatorToolsModal
          isOpen={creatorToolsOpen}
          onClose={() => setCreatorToolsOpen(false)}
        />

        {/* Help Center Modal */}
        <HelpCenterModal
          isOpen={helpCenterOpen}
          onClose={() => setHelpCenterOpen(false)}
        />

        {/* Security & Settings Sub-Modals */}
        <TwoFactorModal
          isOpen={twoFactorModalOpen}
          onClose={() => setTwoFactorModalOpen(false)}
        />

        <DataStorageModal
          isOpen={dataStorageModalOpen}
          onClose={() => setDataStorageModalOpen(false)}
        />

        <FavoritesModal
          isOpen={favoritesModalOpen}
          onClose={() => setFavoritesModalOpen(false)}
          onSelectUser={u => handleViewProfile(u.uid)}
        />

        <DiscoverPeopleModal
          isOpen={discoverPeopleOpen}
          onClose={() => setDiscoverPeopleOpen(false)}
          onSelectUser={userId => handleViewProfile(userId)}
        />

        <PaymentsOrdersModal
          isOpen={paymentsOrdersOpen}
          initialSection={paymentsInitialSection}
          onClose={() => {
            setPaymentsOrdersOpen(false);
            setPaymentsInitialSection('all');
          }}
          onOpenPost={(postId) => {
            const matched = posts.find((p) => p.id === postId);
            if (matched) {
              setPaymentsOrdersOpen(false);
              setSelectedPostDetail(matched);
            }
          }}
        />

        <BoostOrderModal
          post={selectedPostForBoost}
          isOpen={!!selectedPostForBoost}
          onClose={() => setSelectedPostForBoost(null)}
          onRequireAuth={(msg) => requireAuth(undefined, msg)}
          onOrderCreated={() => {
            setSelectedPostForBoost(null);
            setPaymentsInitialSection('boost');
            setPaymentsOrdersOpen(true);
          }}
        />

        <ProfileVisitorsModal
          isOpen={profileVisitorsOpen}
          onClose={() => setProfileVisitorsOpen(false)}
          visitors={validProfileVisitors}
          onViewProfile={handleViewProfile}
        />

        {/* Full Admin Management Panel Overlay */}
        <AdminPanel />

        {/* Real-time Audio/Video WebRTC Call Modal Overlay */}
        <ActiveCallModal />

        {/* Guest Authentication Modal Popup */}
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialTab={authModalTab}
          promptMessage={authModalPrompt}
        />

        {/* Real-Time Floating Incoming Message / Activity Notification Banner */}
        {liveBanner && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-24px)] max-w-sm pointer-events-auto">
            <div
              onClick={() => {
                const b = liveBanner;
                setLiveBanner(null);
                if (b.kind === 'message' && b.senderId) {
                  const target = allAccounts.find(u => u.uid === b.senderId) || {
                    uid: b.senderId,
                    username: b.username,
                    displayName: b.username,
                    photoURL: b.photoURL || DEFAULT_AVATAR_URL,
                    followersCount: 0,
                    followingCount: 0,
                    postsCount: 0,
                    bio: '',
                    role: 'user',
                    isVerified: false,
                    hasGoldCrown: false,
                    isPrivate: false,
                  } as UserProfile;
                  setSettingsOpen(false);
                  setViewingProfileId(null);
                  setActiveChatUser(target);
                  setInboxOpen(true);
                } else if (b.kind === 'activity') {
                  if (b.postId) {
                    const matched = posts.find(p => p.id === b.postId);
                    if (matched) {
                      setSelectedPostDetail(matched);
                      return;
                    }
                  }
                  setInboxOpen(false);
                  setActiveChatUser(null);
                  setSettingsOpen(false);
                  setCurrentTab('activity');
                }
              }}
              className="flex items-center space-x-3 px-3.5 py-2.5 rounded-2xl bg-neutral-950/95 dark:bg-white/95 text-white dark:text-black shadow-2xl border border-neutral-800 dark:border-neutral-200 backdrop-blur-md cursor-pointer active:scale-[0.98] transition-transform"
            >
              <Avatar src={liveBanner.photoURL} alt={liveBanner.username} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className="text-xs font-extrabold truncate">@{liveBanner.username}</span>
                  <span className="text-[10px] opacity-65 font-semibold shrink-0">
                    {liveBanner.kind === 'message' ? '• Message' : '• Activity'}
                  </span>
                </div>
                <p className="text-[11px] opacity-90 truncate">{liveBanner.text}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLiveBanner(null);
                }}
                aria-label="Dismiss notification"
                className="w-6 h-6 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const AppContent: React.FC = () => {
  // Instant-open Guest-First browsing: never block the initial render with a fullscreen loading screen
  return (
    <FeedPlaybackProvider>
      <MainAppContent />
    </FeedPlaybackProvider>
  );
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AdminProvider>
          <CallProvider>
            <UploadProgressProvider>
              <AppContent />
            </UploadProgressProvider>
          </CallProvider>
        </AdminProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
