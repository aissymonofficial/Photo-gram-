import React, { useState, useEffect } from 'react';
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
import { AdminPanel } from './components/admin/AdminPanel';
import { ActiveCallModal } from './components/call/ActiveCallModal';
import { Post, Story, UserProfile } from './types';
import { db } from './firebase/config';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { AuthScreen } from './components/auth/AuthScreen';
import { AuthModal } from './components/auth/AuthModal';
import { UploadIndicator } from './components/common/UploadIndicator';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminProvider } from './context/AdminContext';
import { CallProvider } from './context/CallContext';
import { UploadProgressProvider } from './context/UploadProgressContext';
import { canViewPost } from './utils/postVisibility';
import { PlusCircle, Image as ImageIcon } from 'lucide-react';

const MainAppContent: React.FC = () => {
  const { currentUser, allAccounts, savedPostIds, followingIds } = useAuth();

  // Primary navigation tab: 'home' | 'explore' | 'reels' | 'shop' | 'activity' | 'profile'
  const [currentTab, setCurrentTab] = useState<string>('home');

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
  const [pendingStoryFile, setPendingStoryFile] = useState<File | null>(null);
  const [pendingReelVideoFile, setPendingReelVideoFile] = useState<File | null>(null);
  const [pendingReelAudio, setPendingReelAudio] = useState<{ file: File; title?: string } | null>(null);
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
  const [activeStoryIndex, setActiveStoryIndex] = useState<number>(0);
  const [editProfileOpen, setEditProfileOpen] = useState<boolean>(false);

  // Active items for drawers
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);
  const [selectedPostForOptions, setSelectedPostForOptions] = useState<Post | null>(null);
  const [selectedPostDetail, setSelectedPostDetail] = useState<Post | null>(null);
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

  // Application Data States (Instant cache hydration + real-time Firebase sync)
  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const postsMap = new Map<string, Post>();
      const cachedFeed: Post[] = JSON.parse(localStorage.getItem('aissymon_cached_posts') || '[]');
      const customFeed: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
      [...cachedFeed, ...customFeed].forEach((p) => {
        if (p && p.id) {
          postsMap.set(p.id, { ...p, createdAt: new Date(p.createdAt || Date.now()) });
        }
      });
      return Array.from(postsMap.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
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
          const exp = new Date(s.expiresAt || now + 86400000).getTime();
          if (exp > now) {
            storiesMap.set(s.id, {
              ...s,
              createdAt: new Date(s.createdAt || now),
              expiresAt: new Date(exp),
            });
          }
        }
      });
      return Array.from(storiesMap.values());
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
          postsMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
          } as Post);
        });

        // Merge recently created posts cache so user uploaded posts never flicker during network sync
        try {
          const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
          const now = Date.now();
          const recentThresholdMs = 45000;
          cached.forEach(cp => {
            const time = new Date(cp.createdAt || 0).getTime();
            if (cp && cp.id && !postsMap.has(cp.id) && (now - time < recentThresholdMs)) {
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
        setLoadingFeed(false);
        try {
          localStorage.setItem('aissymon_cached_posts', JSON.stringify(livePosts.slice(0, 40)));
        } catch {}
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
          storiesMap.set(docSnap.id, {
            ...data,
            id: docSnap.id,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt || Date.now()),
            expiresAt: data.expiresAt?.toDate ? data.expiresAt.toDate() : new Date(data.expiresAt || Date.now() + 86400000),
          } as Story);
        });

        // Merge recently created stories cache so user uploaded stories never flicker during network sync
        try {
          const cached: Story[] = JSON.parse(localStorage.getItem('aissymon_custom_stories') || '[]');
          const now = Date.now();
          const recentThresholdMs = 86400000;
          cached.forEach(cs => {
            const time = new Date(cs.createdAt || 0).getTime();
            if (cs && cs.id && !storiesMap.has(cs.id) && (now - time < recentThresholdMs)) {
              storiesMap.set(cs.id, {
                ...cs,
                createdAt: new Date(cs.createdAt || Date.now()),
                expiresAt: new Date(cs.expiresAt || Date.now() + 86400000),
              });
            }
          });
        } catch {}

        const liveStories = Array.from(storiesMap.values());
        setStories(liveStories);
        try {
          localStorage.setItem('aissymon_cached_stories', JSON.stringify(liveStories.slice(0, 30)));
        } catch {}
      }, (err) => {
        console.warn('Realtime stories sync note:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, []);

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

  // Real-time unread counts for notifications and messages
  const [unreadNotifCount, setUnreadNotifCount] = useState<number>(0);
  const [unreadMsgCount, setUnreadMsgCount] = useState<number>(0);

  // Real-time notifications count listener
  useEffect(() => {
    if (!currentUser?.uid) {
      setUnreadNotifCount(0);
      return;
    }
    try {
      const q = query(
        collection(db, 'notifications'),
        where('recipientId', '==', currentUser.uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let unread = 0;
        snap.forEach(d => {
          const data = d.data();
          if (!data.read && !data.isRead) unread++;
        });
        setUnreadNotifCount(unread);
      }, (err) => console.warn('Unread notif sync:', err));
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid]);

  // Real-time conversations unread count listener
  useEffect(() => {
    if (!currentUser?.uid) {
      setUnreadMsgCount(0);
      return;
    }
    try {
      const q = query(
        collection(db, 'conversations'),
        where('participants', 'array-contains', currentUser.uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let unread = 0;
        snap.forEach(d => {
          const data = d.data();
          if (Array.isArray(data.unreadBy) && data.unreadBy.includes(currentUser.uid)) {
            unread++;
          }
        });
        setUnreadMsgCount(unread);
      }, (err) => console.warn('Unread msg sync:', err));
      return () => unsub();
    } catch (e) {
      console.warn(e);
    }
  }, [currentUser?.uid]);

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

  const openCreateCamera = (mode: CreateCameraMode = 'post') => {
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

  return (
    <div className="w-full h-screen bg-neutral-100 dark:bg-neutral-950 flex items-center justify-center overflow-hidden font-sans select-none">
      {/* Top Corner Upload Processing Floating Indicator */}
      <UploadIndicator />

      {/* Android Device Frame Wrapper */}
      <div className="w-full max-w-[430px] h-full bg-white dark:bg-black flex flex-col relative overflow-hidden shadow-2xl sm:border-x border-neutral-200 dark:border-neutral-800">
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
            {/* Top Navigation Header */}
            {currentTab !== 'activity' && (
              <Header
                currentTab={currentTab}
                title={currentTab === 'profile' ? profileToRender?.username : undefined}
                profileUser={currentTab === 'profile' ? profileToRender : undefined}
                onBack={viewingProfileId ? () => setViewingProfileId(null) : undefined}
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
                onSwitchAccount={() => setSwitchModalOpen(true)}
                unreadNotifications={unreadNotifCount}
                unreadMessages={unreadMsgCount}
              />
            )}

            {/* Dynamic Tab Body */}
            <main className="flex-1 overflow-hidden relative flex flex-col">
              {/* 1. Home Feed Tab */}
              {currentTab === 'home' && (
                <div className="w-full flex-1 overflow-y-auto no-scrollbar pb-16">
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

                  {posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts)).length > 0 ? (
                    posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts)).map(post => (
                      <PostCard
                        key={post.id}
                        post={post}
                        onOpenComments={p => setSelectedPostForComments(p)}
                        onOpenShare={p => setSelectedPostForShare(p)}
                        onOpenOptions={p => setSelectedPostForOptions(p)}
                        onViewProfile={handleViewProfile}
                        onTagClick={() => setCurrentTab('explore')}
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
              )}

              {/* 2. Explore Tab */}
              {currentTab === 'explore' && (
                <ExploreGrid
                  posts={posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts))}
                  onOpenPost={p => setSelectedPostDetail(p)}
                  onOpenSearch={() => setSearchModalOpen(true)}
                />
              )}

              {/* 3. Reels Screen */}
              {currentTab === 'reels' && (
                <ReelsScreen
                  onOpenComments={p => setSelectedPostForComments(p)}
                  onOpenShare={p => setSelectedPostForShare(p)}
                  onOpenOptions={p => setSelectedPostForOptions(p)}
                  onViewProfile={handleViewProfile}
                  onCreateReel={() => requireAuth(() => openCreateCamera('reel'), 'নতুন Reel আপলোড করতে অনুগ্রহ করে লগইন করুন')}
                  onRequireAuth={(msg) => requireAuth(undefined, msg)}
                />
              )}

              {/* 4. Shop Screen */}
              {currentTab === 'shop' && (
                <ShopScreen
                  onBack={() => setCurrentTab('home')}
                  onOpenDirectMessage={sellerUsername => {
                    const sellerUser = allAccounts.find(u => u.username === sellerUsername) || {
                      uid: `seller_${sellerUsername}`,
                      username: sellerUsername,
                      displayName: sellerUsername,
                      photoURL: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
                      followersCount: 1,
                      followingCount: 1,
                      postsCount: 1,
                      isVerified: false,
                      hasGoldCrown: false,
                      isPrivate: false,
                      bio: 'Marketplace Seller',
                      role: 'user'
                    };
                    setActiveChatUser(sellerUser as any);
                    setInboxOpen(true);
                  }}
                />
              )}

              {/* 5. Activity / Notifications Tab */}
              {currentTab === 'activity' && (
                <ActivityScreen
                  onViewProfile={handleViewProfile}
                  onOpenPost={p => setSelectedPostDetail(p)}
                  onBack={() => setCurrentTab('home')}
                />
              )}

              {/* 6. Profile Tab */}
              {currentTab === 'profile' && profileToRender && (
                <ProfileScreen
                  user={profileToRender}
                  posts={posts.filter(p => p.authorId === profileToRender.uid && (currentUser?.uid === profileToRender.uid ? !p.isArchived : canViewPost(p, currentUser, followingIds, allAccounts)))}
                  allPosts={posts.filter(p => canViewPost(p, currentUser, followingIds, allAccounts))}
                  savedPosts={posts.filter(p => (savedPostIds || []).includes(p.id) || currentUser?.savedPosts?.includes?.(p.id))}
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
                  onDirectMessage={u => {
                    setActiveChatUser(u);
                    setInboxOpen(true);
                  }}
                  onOpenReels={() => setCurrentTab('reels')}
                  onOpenLive={() => setLiveStreamOpen(true)}
                  onOpenShop={() => setCurrentTab('shop')}
                  onViewProfile={handleViewProfile}
                  onRequireAuth={(msg) => requireAuth(undefined, msg)}
                />
              )}
            </main>

            {/* Persistent Android Bottom Navigation */}
            <BottomNav
              currentTab={currentTab}
              onTabChange={handleTabChange}
              unreadActivity={unreadNotifCount > 0}
              onRequireAuth={requireAuth}
            />
          </div>
        )}

        {/* Global Modals & Overlay Screens */}
        <InstagramCreateCamera
          isOpen={createCameraOpen}
          initialMode={createCameraMode}
          onClose={() => setCreateCameraOpen(false)}
          onGoLive={() => setLiveStreamOpen(true)}
          onComplete={(mode, files, options) => {
            if (mode === 'story' && files[0]) {
              setPendingStoryFile(files[0]);
              setCreateStoryOpen(true);
            } else if (mode === 'reel' && files[0]) {
              setPendingReelVideoFile(files[0]);
              setPendingReelAudio(
                options?.audioFile ? { file: options.audioFile, title: options.audioTitle } : null
              );
              setCreateReelOpen(true);
            } else if (files.length > 0) {
              setPendingPostFiles(files);
              setCreatePostOpen(true);
            }
          }}
        />

        <CreatePostModal
          isOpen={createPostOpen}
          onClose={() => setCreatePostOpen(false)}
          onPostCreated={handlePostCreated}
          initialFiles={pendingPostFiles}
          onConsumeInitialFiles={() => setPendingPostFiles(null)}
        />

        <CreateReelModal
          isOpen={createReelOpen}
          onClose={() => setCreateReelOpen(false)}
          initialVideoFile={pendingReelVideoFile}
          initialAudioFile={pendingReelAudio?.file || null}
          initialAudioTitle={pendingReelAudio?.title}
          onConsumeInitialMedia={() => {
            setPendingReelVideoFile(null);
            setPendingReelAudio(null);
          }}
          onReelCreated={(newReel) => {
            setPosts(prev => (prev.some(p => p.id === newReel.id) ? prev : [newReel, ...prev]));
            setCurrentTab('reels');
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
          onSelectUser={u => handleViewProfile(u.uid)}
          onSelectTag={() => {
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
          onRequireAuth={requireAuth}
        />

        <ShareModal
          post={selectedPostForShare}
          isOpen={!!selectedPostForShare}
          onClose={() => setSelectedPostForShare(null)}
        />

        <PostOptionsMenu
          post={selectedPostForOptions}
          isOpen={!!selectedPostForOptions}
          onClose={() => setSelectedPostForOptions(null)}
          onReport={p => setReportingPost(p)}
          onViewProfile={handleViewProfile}
          onEdit={p => setEditingPost(p)}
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
          onClose={() => setSelectedPostDetail(null)}
          onOpenComments={p => setSelectedPostForComments(p)}
          onOpenShare={p => setSelectedPostForShare(p)}
          onOpenOptions={p => setSelectedPostForOptions(p)}
          onViewProfile={handleViewProfile}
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
          onOpenPayments={() => setPaymentsOrdersOpen(true)}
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
          onOpenLogin={() => {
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
          onClose={() => setPaymentsOrdersOpen(false)}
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
      </div>
    </div>
  );
};

const AppContent: React.FC = () => {
  // Instant-open Guest-First browsing: never block the initial render with a fullscreen loading screen
  return <MainAppContent />;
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
