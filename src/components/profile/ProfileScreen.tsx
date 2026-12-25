import React, { useState } from 'react';
import { 
  Grid, 
  Bookmark, 
  UserCheck, 
  Menu, 
  Plus, 
  Link as LinkIcon, 
  ShieldCheck, 
  MoreHorizontal, 
  Crown,
  Lock,
  ChevronDown,
  Heart,
  MessageCircle,
  TrendingUp,
  Flame,
  Award,
  Sparkles,
  BarChart2,
  X,
  Copy,
  Check,
  Play,
  Layers,
  Eye,
  Loader2,
} from 'lucide-react';
import { UserProfile, Post } from '../../types';
import { ReelsIcon } from '../common/ReelsIcon';
import { sanitizeExternalUrl } from '../../utils/urlUtils';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { OwnerBadge } from '../common/OwnerBadge';
import { useAuth } from '../../context/AuthContext';
import { LoginModal } from '../auth/LoginModal';
import { SignupModal } from '../auth/SignupModal';
import { SwitchAccountModal } from '../auth/SwitchAccountModal';
import { LogoutConfirmModal } from '../auth/LogoutConfirmModal';
import { YourActivityModal } from './YourActivityModal';
import { ArchiveModal } from './ArchiveModal';
import { formatUserMetric, formatPostLikes, formatExactCount, getLogicalPostViews } from '../../utils/metricUtils';
import { db } from '../../firebase/config';
import { doc, onSnapshot, collection, query, where, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { parseFirestoreDate } from '../../utils/firestoreUtils';
import { canViewPost } from '../../utils/postVisibility';
import { fetchMyPrivateVideos } from '../../utils/videoPrivacy';
import { isUserOnline, formatUserPresence } from '../../utils/presenceUtils';
import { QrCodeModal } from './QrCodeModal';
import { CloseFriendsModal } from './CloseFriendsModal';
import { CreatorToolsModal } from './CreatorToolsModal';
import { HelpCenterModal } from './HelpCenterModal';
import { SavedPostsModal } from './SavedPostsModal';
import { TwoFactorAuthModal } from './TwoFactorAuthModal';
import { StoryViewerModal } from '../stories/StoryViewerModal';
import { DataStorageModal } from './DataStorageModal';
import { FavoritesModal } from './FavoritesModal';
import { DiscoverPeopleModal } from './DiscoverPeopleModal';
import { PaymentsOrdersModal } from './PaymentsOrdersModal';
import { useBackHandler } from '../../utils/backStack';

interface ProfileScreenProps {
  user: UserProfile;
  posts: Post[];
  allPosts?: Post[];
  savedPosts: Post[];
  onOpenSettings: () => void;
  onOpenEditProfile: () => void;
  onOpenFollowers: (user: UserProfile) => void;
  onOpenFollowing: (user: UserProfile) => void;
  onOpenPost: (post: Post) => void;
  onOpenOptions?: (post: Post) => void;
  onDirectMessage: (user: UserProfile) => void;
  onOpenReels?: (reelId?: string) => void;
  onOpenLive?: () => void;
  onOpenShop?: () => void;
  onViewProfile?: (userId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  posts,
  allPosts = [],
  savedPosts,
  onOpenSettings,
  onOpenEditProfile,
  onOpenFollowers,
  onOpenFollowing,
  onOpenPost,
  onOpenOptions,
  onDirectMessage,
  onOpenReels,
  onOpenLive,
  onOpenShop,
  onViewProfile,
  onRequireAuth,
}) => {
  const { currentUser, firebaseUser, followingIds, toggleFollow, isMandatoryAdminFollow, allAccounts, usersSynced, likedPostIds } = useAuth();
  
  // Real-time listener for target user profile, follows, and posts to ensure immediate live sync
  const [realtimeUser, setRealtimeUser] = useState<UserProfile | null>(null);
  const [rawFollowerDocs, setRawFollowerDocs] = useState<Array<{ docId: string; followerId: string }>>([]);
  const [rawFollowingDocs, setRawFollowingDocs] = useState<Array<{ docId: string; followingId: string }>>([]);
  const [realtimeAuthorPosts, setRealtimeAuthorPosts] = useState<Post[]>([]);
  const [followersSynced, setFollowersSynced] = useState<boolean>(false);
  const [followingSynced, setFollowingSynced] = useState<boolean>(false);
  const [authorPostsSynced, setAuthorPostsSynced] = useState<boolean>(false);
  const [userNotFound, setUserNotFound] = useState<boolean>(false);
  const [, setPresenceTick] = useState<number>(0);
  const lastHealedCountsRef = React.useRef<string>('');
  const cleanedOrphanFollowDocIdsRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    const t = window.setInterval(() => setPresenceTick((x) => x + 1), 15000);
    return () => window.clearInterval(t);
  }, []);

  React.useEffect(() => {
    setRealtimeUser(null);
    setRawFollowerDocs([]);
    setRawFollowingDocs([]);
    setRealtimeAuthorPosts([]);
    setFollowersSynced(false);
    setFollowingSynced(false);
    setAuthorPostsSynced(false);
    setUserNotFound(false);
    lastHealedCountsRef.current = '';
    cleanedOrphanFollowDocIdsRef.current.clear();

    if (!user?.uid) return;
    const unsubs: Array<() => void> = [];
    try {
      const unsubUser = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
        if (docSnap.exists()) {
          setUserNotFound(false);
          setRealtimeUser({ uid: docSnap.id, ...docSnap.data() } as UserProfile);
        } else {
          setRealtimeUser(null);
          setUserNotFound(true);
        }
      }, (err) => {
        console.warn('Realtime profile sync note (handled):', err);
      });
      unsubs.push(unsubUser);

      const unsubFollowers = onSnapshot(
        query(collection(db, 'follows'), where('followingId', '==', user.uid)),
        (snap) => {
          const docs: Array<{ docId: string; followerId: string }> = [];
          snap.forEach((d) => {
            const fId = d.data()?.followerId ? String(d.data().followerId) : '';
            docs.push({ docId: d.id, followerId: fId });
          });
          setRawFollowerDocs(docs);
          setFollowersSynced(true);
        },
        (err) => {
          console.warn('Realtime followers sync note:', err);
          setFollowersSynced(false);
        }
      );
      unsubs.push(unsubFollowers);

      const unsubFollowing = onSnapshot(
        query(collection(db, 'follows'), where('followerId', '==', user.uid)),
        (snap) => {
          const docs: Array<{ docId: string; followingId: string }> = [];
          snap.forEach((d) => {
            const fId = d.data()?.followingId ? String(d.data().followingId) : '';
            docs.push({ docId: d.id, followingId: fId });
          });
          setRawFollowingDocs(docs);
          setFollowingSynced(true);
        },
        (err) => {
          console.warn('Realtime following sync note:', err);
          setFollowingSynced(false);
        }
      );
      unsubs.push(unsubFollowing);

      const unsubAuthorPosts = onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', user.uid)),
        (snap) => {
          const loaded: Post[] = [];
          snap.forEach((d) => {
            const data = d.data();
            loaded.push({
              ...data,
              id: d.id,
              likesCount: Math.max(0, Number(data.likesCount) || 0),
              commentsCount: Math.max(0, Number(data.commentsCount) || 0),
              sharesCount: Math.max(0, Number(data.sharesCount) || 0),
              viewsCount: Math.max(0, Number(data.viewsCount) || 0),
              repostsCount: Math.max(0, Number(data.repostsCount) || 0),
              savesCount: Math.max(0, Number(data.savesCount) || 0),
              createdAt: parseFirestoreDate(data.createdAt),
            } as Post);
          });
          loaded.sort(
            (a, b) =>
              parseFirestoreDate(b.createdAt, 0).getTime() -
              parseFirestoreDate(a.createdAt, 0).getTime()
          );
          setRealtimeAuthorPosts(loaded);
          setAuthorPostsSynced(true);
        },
        (err) => {
          console.warn('Realtime profile posts sync note:', err);
          setAuthorPostsSynced(false);
        }
      );
      unsubs.push(unsubAuthorPosts);

      return () => {
        unsubs.forEach((u) => u());
      };
    } catch (e) {
      console.warn('Realtime profile sync note:', e);
    }
  }, [user?.uid, firebaseUser?.uid]);

  // Real-time live profile data
  const liveUser: UserProfile = {
    ...user,
    ...(allAccounts.find(u => u.uid === user.uid) || {}),
    ...(currentUser?.uid === user.uid ? currentUser : {}),
    ...(realtimeUser || {}),
  };

  const [activeTab, setActiveTab] = useState<'posts' | 'reels' | 'private' | 'liked' | 'saved' | 'tagged'>('posts');
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<{ url: string; title: string } | null>(null);
  const [privateVideos, setPrivateVideos] = useState<Post[]>([]);
  const [loadingPrivateVideos, setLoadingPrivateVideos] = useState(false);
  const [privateVideosError, setPrivateVideosError] = useState<string | null>(null);

  // Reset tab cleanly whenever switching to a different profile so private tabs never leak
  React.useEffect(() => {
    setActiveTab('posts');
    setShowExactStats(false);
    setPrivateVideos([]);
    setPrivateVideosError(null);
  }, [user?.uid]);

  // Modal states for user actions & analytics
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showSignupModal, setShowSignupModal] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showYourActivity, setShowYourActivity] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [showQrCode, setShowQrCode] = useState(false);
  const [showSavedModal, setShowSavedModal] = useState(false);
  const [showCloseFriends, setShowCloseFriends] = useState(false);
  const [showCreatorTools, setShowCreatorTools] = useState(false);
  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [showViewsModal, setShowViewsModal] = useState(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showDiscoverPeopleModal, setShowDiscoverPeopleModal] = useState(false);
  const [showTwoFactorModal, setShowTwoFactorModal] = useState(false);
  const [showDataStorageModal, setShowDataStorageModal] = useState(false);
  const [showPaymentsModal, setShowPaymentsModal] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [showExactStats, setShowExactStats] = useState(false);

  const hasProfileSubModal = Boolean(
    originalPreviewUrl ||
    showViewsModal ||
    showQrCode ||
    showArchive ||
    showYourActivity ||
    showSavedModal ||
    showCloseFriends ||
    showCreatorTools ||
    showHelpCenter ||
    showTwoFactorModal ||
    showDataStorageModal ||
    showFavoritesModal ||
    showDiscoverPeopleModal ||
    showPaymentsModal ||
    showLoginModal ||
    showSignupModal ||
    showSwitchModal ||
    showLogoutConfirm
  );

  useBackHandler(hasProfileSubModal, () => {
    if (originalPreviewUrl) { setOriginalPreviewUrl(null); return; }
    if (showViewsModal) { setShowViewsModal(false); return; }
    if (showQrCode) { setShowQrCode(false); return; }
    if (showArchive) { setShowArchive(false); return; }
    if (showYourActivity) { setShowYourActivity(false); return; }
    if (showSavedModal) { setShowSavedModal(false); return; }
    if (showCloseFriends) { setShowCloseFriends(false); return; }
    if (showCreatorTools) { setShowCreatorTools(false); return; }
    if (showHelpCenter) { setShowHelpCenter(false); return; }
    if (showTwoFactorModal) { setShowTwoFactorModal(false); return; }
    if (showDataStorageModal) { setShowDataStorageModal(false); return; }
    if (showFavoritesModal) { setShowFavoritesModal(false); return; }
    if (showDiscoverPeopleModal) { setShowDiscoverPeopleModal(false); return; }
    if (showPaymentsModal) { setShowPaymentsModal(false); return; }
    if (showLoginModal) { setShowLoginModal(false); return; }
    if (showSignupModal) { setShowSignupModal(false); return; }
    if (showSwitchModal) { setShowSwitchModal(false); return; }
    if (showLogoutConfirm) { setShowLogoutConfirm(false); }
  });

  const handleCopyUsername = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const textToCopy = `@${liveUser.username}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = textToCopy;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedUsername(true);
      setTimeout(() => setCopiedUsername(false), 2200);
    } catch (err) {
      console.warn('Copy failed:', err);
    }
  };

  const isOwnProfile = currentUser?.uid === liveUser.uid;
  const isFollowing = followingIds.includes(liveUser.uid);
  const isMandatory = isMandatoryAdminFollow(liveUser.uid);
  const isBlockedByMe = Boolean(!isOwnProfile && currentUser?.blockedUsers?.includes(liveUser.uid));
  const isBlockedByTarget = Boolean(!isOwnProfile && currentUser?.uid && liveUser?.blockedUsers?.includes(currentUser.uid));
  const isBlockedRelation = isBlockedByMe || isBlockedByTarget;
  const isPrivateAccountLocked = !isOwnProfile && !isFollowing && Boolean(liveUser?.isPrivate);
  const isTargetOnlineNow = !isOwnProfile && !isBlockedRelation && isUserOnline(liveUser);

  // Load owner-only Private Videos strictly for the authenticated profile owner
  const refreshPrivateVideos = React.useCallback(async () => {
    if (!isOwnProfile || !firebaseUser?.uid || firebaseUser.isAnonymous) {
      setPrivateVideos([]);
      return;
    }
    setLoadingPrivateVideos(true);
    setPrivateVideosError(null);
    try {
      const list = await fetchMyPrivateVideos();
      setPrivateVideos(list);
    } catch (err: any) {
      setPrivateVideosError(err?.message || 'Private videos লোড করা যায়নি।');
    } finally {
      setLoadingPrivateVideos(false);
    }
  }, [isOwnProfile, firebaseUser?.uid, firebaseUser?.isAnonymous]);

  React.useEffect(() => {
    if (isOwnProfile && firebaseUser?.uid && !firebaseUser.isAnonymous) {
      void refreshPrivateVideos();
    } else {
      setPrivateVideos([]);
    }
  }, [isOwnProfile, firebaseUser?.uid, firebaseUser?.isAnonymous, refreshPrivateVideos]);

  React.useEffect(() => {
    if (!isOwnProfile) return;
    const onPrivacyChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.postId) return;
      if (detail.privacyStatus === 'private' && detail.post) {
        setPrivateVideos((prev) => [detail.post, ...prev.filter((p) => p.id !== detail.postId)]);
      } else if (detail.privacyStatus === 'public') {
        setPrivateVideos((prev) => prev.filter((p) => p.id !== detail.postId));
      }
      void refreshPrivateVideos();
    };
    const onVideoDeleted = (e: Event) => {
      const postId = (e as CustomEvent).detail?.postId;
      if (!postId) return;
      setPrivateVideos((prev) => prev.filter((p) => p.id !== postId));
    };
    const onVideoRestored = () => {
      void refreshPrivateVideos();
    };
    window.addEventListener('sc_video_privacy_changed', onPrivacyChanged);
    window.addEventListener('sc_video_deleted', onVideoDeleted);
    window.addEventListener('sc_video_restored', onVideoRestored);
    return () => {
      window.removeEventListener('sc_video_privacy_changed', onPrivacyChanged);
      window.removeEventListener('sc_video_deleted', onVideoDeleted);
      window.removeEventListener('sc_video_restored', onVideoRestored);
    };
  }, [isOwnProfile, refreshPrivateVideos]);

  const formatDurationShort = (sec?: number) => {
    if (!sec || !Number.isFinite(sec) || sec <= 0) return null;
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  // Build authoritative live pool of user's non-archived PUBLIC posts + reels/videos
  const mergedPostMap = new Map<string, Post>();
  if (authorPostsSynced) {
    realtimeAuthorPosts.forEach((p) => {
      if (!p?.id || p.isArchived) return;
      if (canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })) {
        mergedPostMap.set(p.id, p);
      }
    });
  } else {
    (posts || []).forEach((p) => {
      if (
        p?.id &&
        !p.isArchived &&
        !mergedPostMap.has(p.id) &&
        canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })
      ) {
        mergedPostMap.set(p.id, p);
      }
    });
    (allPosts || []).forEach((p) => {
      if (
        p?.id &&
        !p.isArchived &&
        !mergedPostMap.has(p.id) &&
        canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })
      ) {
        mergedPostMap.set(p.id, p);
      }
    });
  }

  const allPoolMap = new Map<string, Post>();
  realtimeAuthorPosts.forEach((p) => {
    if (
      p?.id &&
      !p.isArchived &&
      canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })
    ) {
      allPoolMap.set(p.id, p);
    }
  });
  (allPosts || []).forEach((p) => {
    if (
      p?.id &&
      !p.isArchived &&
      !allPoolMap.has(p.id) &&
      canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })
    ) {
      allPoolMap.set(p.id, p);
    }
  });
  (posts || []).forEach((p) => {
    if (
      p?.id &&
      !p.isArchived &&
      !allPoolMap.has(p.id) &&
      canViewPost(p, currentUser, followingIds, allAccounts, { includeMuted: true, excludeOwnerPrivate: true })
    ) {
      allPoolMap.set(p.id, p);
    }
  });
  const postPool = Array.from(allPoolMap.values());

  const allNonArchivedAuthorPosts = authorPostsSynced
    ? realtimeAuthorPosts.filter(
        (p) =>
          p &&
          p.authorId === liveUser?.uid &&
          !p.isArchived &&
          p.deletionStatus !== 'deleted' &&
          (p as any).deletion_status !== 'deleted' &&
          p.audience !== 'private' &&
          p.privacyStatus !== 'private'
      )
    : [];

  const userPosts = Array.from(mergedPostMap.values())
    .filter(p => p && p.authorId === liveUser?.uid && !p.isArchived)
    .sort((a, b) => parseFirestoreDate(b.createdAt, 0).getTime() - parseFirestoreDate(a.createdAt, 0).getTime());
  const isReelOrVideoPost = (p: Post) =>
    Boolean(p.isReel || p.mediaType === 'video' || p.videoUrl || p.mediaItems?.some((m) => m.type === 'video'));
  const reelPosts = userPosts.filter(isReelOrVideoPost);

  // Combined count of ALL posts + reels/videos (shows accurate real total even on private accounts)
  const totalPostsAndVideos = authorPostsSynced
    ? isOwnProfile
      ? userPosts.length
      : isPrivateAccountLocked
        ? allNonArchivedAuthorPosts.length
        : userPosts.length
    : Math.max(userPosts.length, Number(liveUser.postsCount) || 0);

  // Authoritative set of existing user UIDs (prevents deleted/orphaned follows inflating counts)
  const validUserIdSet = React.useMemo(() => {
    const ids = new Set<string>();
    allAccounts.forEach((u) => {
      if (u?.uid) ids.add(u.uid);
    });
    if (currentUser?.uid) ids.add(currentUser.uid);
    if (liveUser?.uid) ids.add(liveUser.uid);
    return ids;
  }, [allAccounts, currentUser?.uid, liveUser?.uid]);

  const realFollowerUids = React.useMemo(() => {
    const uids = new Set<string>();
    rawFollowerDocs.forEach(({ followerId }) => {
      if (!followerId || followerId === liveUser.uid) return;
      if (usersSynced && validUserIdSet.size > 0 && !validUserIdSet.has(followerId)) return;
      uids.add(followerId);
    });
    return Array.from(uids);
  }, [rawFollowerDocs, liveUser.uid, usersSynced, validUserIdSet]);

  const realFollowingUids = React.useMemo(() => {
    const uids = new Set<string>();
    rawFollowingDocs.forEach(({ followingId }) => {
      if (!followingId || followingId === liveUser.uid) return;
      if (usersSynced && validUserIdSet.size > 0 && !validUserIdSet.has(followingId)) return;
      uids.add(followingId);
    });
    return Array.from(uids);
  }, [rawFollowingDocs, liveUser.uid, usersSynced, validUserIdSet]);

  // Authoritative real-time followers & following counts (match live existing users exactly!)
  const liveOwnFollowingIds = React.useMemo(() => {
    const unique = new Set<string>();
    followingIds.forEach((id) => {
      if (!id || id === liveUser.uid) return;
      if (usersSynced && validUserIdSet.size > 0 && !validUserIdSet.has(id)) return;
      unique.add(id);
    });
    return Array.from(unique);
  }, [followingIds, liveUser.uid, usersSynced, validUserIdSet]);

  const effectiveFollowersCount = followersSynced
    ? realFollowerUids.length
    : Math.max(0, Number(liveUser.followersCount) || 0);
  const effectiveFollowingCount = isOwnProfile
    ? liveOwnFollowingIds.length
    : followingSynced
      ? realFollowingUids.length
      : Math.max(0, Number(liveUser.followingCount) || 0);

  // Auto-clean orphaned/self-follow Firestore docs on own profile after live users list settles
  React.useEffect(() => {
    if (
      !isOwnProfile ||
      !currentUser?.uid ||
      !firebaseUser?.uid ||
      firebaseUser.isAnonymous ||
      !usersSynced ||
      validUserIdSet.size === 0
    ) {
      return;
    }

    const orphanDocIds: string[] = [];
    rawFollowerDocs.forEach(({ docId, followerId }) => {
      if (
        docId &&
        !cleanedOrphanFollowDocIdsRef.current.has(docId) &&
        (!followerId || followerId === currentUser.uid || !validUserIdSet.has(followerId))
      ) {
        orphanDocIds.push(docId);
      }
    });
    rawFollowingDocs.forEach(({ docId, followingId }) => {
      if (
        docId &&
        !cleanedOrphanFollowDocIdsRef.current.has(docId) &&
        (!followingId || followingId === currentUser.uid || !validUserIdSet.has(followingId))
      ) {
        orphanDocIds.push(docId);
      }
    });

    if (orphanDocIds.length === 0) return;

    const timer = window.setTimeout(() => {
      orphanDocIds.forEach((docId) => {
        if (cleanedOrphanFollowDocIdsRef.current.has(docId)) return;
        cleanedOrphanFollowDocIdsRef.current.add(docId);
        deleteDoc(doc(db, 'follows', docId)).catch((err) => {
          console.warn('Profile orphan follow cleanup note:', docId, err);
        });
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [
    isOwnProfile,
    currentUser?.uid,
    firebaseUser?.uid,
    firebaseUser?.isAnonymous,
    usersSynced,
    validUserIdSet,
    rawFollowerDocs,
    rawFollowingDocs,
  ]);

  // Silently self-heal stale Firestore counters & clear legacy pure-digit custom display fields on own profile
  React.useEffect(() => {
    if (
      !isOwnProfile ||
      !currentUser?.uid ||
      !firebaseUser?.uid ||
      firebaseUser.isAnonymous ||
      !authorPostsSynced ||
      !followersSynced ||
      !followingSynced ||
      !usersSynced
    ) {
      return;
    }
    const patch: Record<string, any> = {};
    const rawCustomPosts = (liveUser.customPostsDisplay || '').trim();
    const rawCustomFollowers = (liveUser.customFollowersDisplay || '').trim();
    const rawCustomFollowing = (liveUser.customFollowingDisplay || '').trim();
    const hasCustomPosts = Boolean(rawCustomPosts && !/^\d+$/.test(rawCustomPosts));
    const hasCustomFollowers = Boolean(rawCustomFollowers && !/^\d+$/.test(rawCustomFollowers));
    const hasCustomFollowing = Boolean(rawCustomFollowing && !/^\d+$/.test(rawCustomFollowing));

    if (rawCustomPosts && /^\d+$/.test(rawCustomPosts)) {
      patch.customPostsDisplay = '';
    }
    if (rawCustomFollowers && /^\d+$/.test(rawCustomFollowers)) {
      patch.customFollowersDisplay = '';
    }
    if (rawCustomFollowing && /^\d+$/.test(rawCustomFollowing)) {
      patch.customFollowingDisplay = '';
    }

    if (!hasCustomPosts && (Number(liveUser.postsCount) || 0) !== totalPostsAndVideos) {
      patch.postsCount = totalPostsAndVideos;
    }
    if (!hasCustomFollowers && (Number(liveUser.followersCount) || 0) !== effectiveFollowersCount) {
      patch.followersCount = effectiveFollowersCount;
    }
    if (!hasCustomFollowing && (Number(liveUser.followingCount) || 0) !== effectiveFollowingCount) {
      patch.followingCount = effectiveFollowingCount;
    }
    const keys = Object.keys(patch);
    if (keys.length === 0) return;
    const signature = `${currentUser.uid}:${totalPostsAndVideos}:${effectiveFollowersCount}:${effectiveFollowingCount}:${keys.sort().join(',')}`;
    if (lastHealedCountsRef.current === signature) return;
    lastHealedCountsRef.current = signature;
    updateDoc(
      doc(db, 'users', currentUser.uid),
      { ...patch, updatedAt: serverTimestamp() }
    ).catch((err) => {
      console.warn('Profile counter self-heal note:', err);
    });
  }, [
    isOwnProfile,
    currentUser?.uid,
    firebaseUser?.uid,
    firebaseUser?.isAnonymous,
    authorPostsSynced,
    followersSynced,
    followingSynced,
    usersSynced,
    totalPostsAndVideos,
    effectiveFollowersCount,
    effectiveFollowingCount,
    liveUser.postsCount,
    liveUser.followersCount,
    liveUser.followingCount,
    liveUser.customPostsDisplay,
    liveUser.customFollowersDisplay,
    liveUser.customFollowingDisplay,
  ]);

  // Live-synced saved posts (updated with latest likes/views/comments from postPool, excludes archived)
  const safeSavedPosts = (savedPosts || [])
    .filter((p) => p && !p.isArchived)
    .map((p) => allPoolMap.get(p.id) || p);
  const likedPosts = isOwnProfile ? postPool.filter(p => p && likedPostIds.includes(p.id)) : [];
  const normalizedUsername = (liveUser.username || '').replace(/^@/, '').toLowerCase();
  const escapedUsername = normalizedUsername.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const mentionRegex = escapedUsername
    ? new RegExp(`(^|[^a-zA-Z0-9._])@${escapedUsername}(?=$|[^a-zA-Z0-9._])`, 'i')
    : null;
  const taggedPosts = postPool.filter(p => {
    if (!p || p.isArchived || !normalizedUsername) return false;
    const inTaggedList = (p.taggedUsers || []).some(
      t => t.replace(/^@/, '').trim().toLowerCase() === normalizedUsername
    );
    const inCaption = Boolean(mentionRegex && mentionRegex.test(p.caption || ''));
    return inTaggedList || inCaption;
  });

  // Live combined Likes across all uploaded posts + videos/Reels
  const likesSourcePosts = authorPostsSynced && isPrivateAccountLocked
    ? allNonArchivedAuthorPosts
    : userPosts;
  const totalProfileLikes = authorPostsSynced
    ? likesSourcePosts.reduce((acc, p) => acc + Math.max(0, Number(p.likesCount) || 0), 0)
    : Math.max(
        likesSourcePosts.reduce((acc, p) => acc + Math.max(0, Number(p.likesCount) || 0), 0),
        Math.max(0, Number(liveUser.totalLikesCount) || 0)
      );
  const totalVideoLikes = reelPosts.reduce(
    (acc, p) => acc + Math.max(0, Number(p.likesCount) || 0),
    0
  );

  const formatNumber = (num?: number) => {
    return formatPostLikes(num);
  };

  if (userNotFound && !isOwnProfile) {
    return (
      <div className="w-full flex-1 flex flex-col items-center justify-center bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 p-8 text-center space-y-2.5 select-none">
        <div className="w-16 h-16 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-400">
          <Lock size={26} />
        </div>
        <h3 className="font-bold text-sm">User not found</h3>
        <p className="text-xs text-neutral-500 max-w-xs">
          This account may have been deleted or is no longer available.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-950 dark:text-white select-none overflow-y-auto no-scrollbar">
      <div className="w-full max-w-4xl mx-auto flex flex-col">
      {/* Cover Photo Banner (shown cleanly only when user has set a cover photo; no camera button below 3-line menu) */}
      {liveUser.coverPhotoURL && (
        <div
          onClick={() => setOriginalPreviewUrl({ url: liveUser.coverPhotoURL!, title: `@${liveUser.username} Cover` })}
          className="relative w-full h-28 bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer group shrink-0"
          title="কভার ফটো বড় করে দেখুন"
        >
          <img
            src={liveUser.coverPhotoURL}
            alt="Cover photo"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        </div>
      )}

      {/* Profile Summary Info */}
      <div className={`p-3 ${liveUser.hasGoldCrown ? 'pt-4' : 'pt-3'} space-y-2`}>
        {/* Avatar & Counts (Posts, Views, Followers, Following) */}
        <div className="flex items-center justify-between gap-3 sm:gap-7">
          <button
            type="button"
            onClick={() => liveUser.photoURL && setOriginalPreviewUrl({ url: liveUser.photoURL, title: `@${liveUser.username}` })}
            className="relative shrink-0 cursor-pointer active:scale-95 transition-transform rounded-full overflow-visible"
            title="মূল প্রোফাইল ছবি দেখুন"
          >
            <Avatar
              src={liveUser.photoURL}
              alt={liveUser.username}
              size="2xl"
              hasGoldCrown={liveUser.hasGoldCrown}
              hologramRingStyle={liveUser.hologramRingStyle}
            />
            {isTargetOnlineNow && (
              <span
                className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-black shadow-xs"
                title="Active now"
              />
            )}
          </button>

          <div className="grid grid-cols-4 gap-1.5 flex-1 pl-2 sm:pl-4 text-center">
            {/* Posts Count (all posts + videos/reels) */}
            <div
              onClick={() => setShowExactStats(prev => !prev)}
              title={`${formatExactCount(totalPostsAndVideos)} posts`}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customPostsDisplay, totalPostsAndVideos)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Posts</span>
            </div>

            {/* Total Likes Count (real-time combined likes across all posts & videos) */}
            <div
              onClick={() => setShowViewsModal(true)}
              className="flex flex-col items-center cursor-pointer active:opacity-70 group"
              title={`${formatExactCount(totalProfileLikes)} total likes — tap for details`}
            >
              <span className="font-bold text-sm flex items-center space-x-1 tabular-nums text-neutral-950 dark:text-white">
                <span>{formatPostLikes(totalProfileLikes)}</span>
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400 group-hover:text-neutral-950 dark:group-hover:text-white transition-colors">Likes</span>
            </div>

            {/* Followers Count */}
            <div
              onClick={() => onOpenFollowers(liveUser)}
              title={formatExactCount(effectiveFollowersCount)}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customFollowersDisplay, effectiveFollowersCount)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Followers</span>
            </div>

            {/* Following Count */}
            <div
              onClick={() => onOpenFollowing(liveUser)}
              title={formatExactCount(effectiveFollowingCount)}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customFollowingDisplay, effectiveFollowingCount)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Following</span>
            </div>
          </div>
        </div>

        {showExactStats && (
          <div
            onClick={() => setShowExactStats(false)}
            className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[10px] text-neutral-600 dark:text-neutral-300 font-semibold tabular-nums cursor-pointer"
          >
            <span>Posts: {formatExactCount(totalPostsAndVideos)}</span>
            <span>Likes: {formatExactCount(totalProfileLikes)}</span>
            <span>Followers: {formatExactCount(effectiveFollowersCount)}</span>
            <span>Following: {formatExactCount(effectiveFollowingCount)}</span>
          </div>
        )}

        {/* Bio & Details */}
        <div className="space-y-1 text-xs">
          {/* Standard @username line with verified badge on left and OWNER badge on right - 1-Click Copy */}
          <div className="flex items-center justify-between gap-2 pt-0.5 pb-0.5 w-full">
            <div className="flex items-center space-x-1.5 min-w-0">
              <button
                type="button"
                onClick={handleCopyUsername}
                title="ইউজারনেম কপি করতে ক্লিক করুন (Click to copy username)"
                className="group flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-900 dark:text-white active:scale-95 transition-all border border-neutral-200/70 dark:border-neutral-800 cursor-pointer shadow-2xs select-none"
              >
                <span className="font-bold text-xs tracking-tight">
                  @{liveUser.username}
                </span>

                {copiedUsername ? (
                  <span className="flex items-center space-x-1 text-[9px] font-extrabold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-1 py-0.2 rounded-md">
                    <Check size={11} className="stroke-[2.5]" />
                    <span>কপি হয়েছে!</span>
                  </span>
                ) : (
                  <span className="text-neutral-400 group-hover:text-neutral-700 dark:group-hover:text-neutral-200 transition-colors">
                    <Copy size={11} />
                  </span>
                )}
              </button>

              {/* Verified & Crown badges */}
              {liveUser.isVerified && <VerifiedBadge size={14} />}
              {liveUser.hasGoldCrown && <GoldCrownBadge size={15} />}
            </div>

            {/* OWNER badge aligned to the right */}
            <OwnerBadge user={liveUser} size="xs" />
          </div>

          {!isOwnProfile && !isBlockedRelation && (
            <div className="flex items-center space-x-1.5 text-[10.5px]">
              <span
                className={
                  isTargetOnlineNow
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-neutral-500 dark:text-neutral-400'
                }
              >
                {isTargetOnlineNow ? 'Active now' : formatUserPresence(liveUser)}
              </span>
            </div>
          )}

          {liveUser.bio && (
            <p className="text-neutral-800 dark:text-neutral-200 leading-relaxed whitespace-pre-line pt-0.5">
              {liveUser.bio}
            </p>
          )}

          {liveUser.website && (() => {
            const safeWebsiteUrl = sanitizeExternalUrl(liveUser.website);
            const displayHost = liveUser.website.replace(/^https?:\/\//i, '');
            return safeWebsiteUrl ? (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-1 text-neutral-950 dark:text-white font-semibold pt-1 hover:underline truncate"
              >
                <LinkIcon size={12} className="shrink-0" />
                <span className="truncate">{displayHost}</span>
              </a>
            ) : (
              <span className="flex items-center space-x-1 text-neutral-500 font-semibold pt-1 truncate">
                <LinkIcon size={12} className="shrink-0" />
                <span className="truncate">{displayHost}</span>
              </span>
            );
          })()}
        </div>

        {/* Action Buttons */}
        <div className="space-y-1 pt-0.5">
          <div className="flex items-center space-x-1.5">
            {isOwnProfile ? (
              <>
                <button
                  onClick={onOpenEditProfile}
                  className="flex-1 py-1 px-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-[11.5px] font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Edit Profile
                </button>
                <button
                  onClick={() => setShowQrCode(true)}
                  className="flex-1 py-1 px-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-[11.5px] font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Share Profile
                </button>
              </>
            ) : isBlockedRelation ? (
              <div className="flex-1 py-1.5 px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-500 dark:text-neutral-400 border border-neutral-200/70 dark:border-neutral-800 text-center">
                {isBlockedByMe ? 'You blocked this account' : 'This profile is unavailable'}
              </div>
            ) : (
              <>
                <button
                  onClick={() => {
                    if (!currentUser) {
                      onRequireAuth?.('ফলো করতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    toggleFollow(liveUser.uid).catch(err => console.warn('Follow error:', err));
                  }}
                  className={`flex-1 py-1 px-2.5 rounded-lg text-[11.5px] font-semibold transition-all active:scale-98 flex items-center justify-center space-x-1 ${
                    isFollowing
                      ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-800'
                      : 'bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black'
                  }`}
                >
                  {isFollowing ? (
                    <>
                      <span>Following</span>
                      {isMandatory && <Lock size={11} className="ml-1 opacity-70" title="Mandatory Admin Follow" />}
                    </>
                  ) : (
                    <span>Follow</span>
                  )}
                </button>

                <button
                  onClick={() => {
                    if (!currentUser) {
                      onRequireAuth?.('মেসেজ পাঠাতে অনুগ্রহ করে লগইন করুন।');
                      return;
                    }
                    onDirectMessage(liveUser);
                  }}
                  className="flex-1 py-1 px-2.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-[11.5px] font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Message
                </button>
              </>
            )}
          </div>

        </div>

        {/* Story Highlights (Shown for own profile when public/unlocked) */}
        {!isPrivateAccountLocked && isOwnProfile && (
          <div className="pt-1">
            <div className="flex items-center space-x-3 overflow-x-auto no-scrollbar py-1">
              <div 
                onClick={() => setShowArchive(true)}
                className="flex flex-col items-center space-y-1 shrink-0 cursor-pointer group"
              >
                <div className="w-[48px] h-[48px] rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-600 dark:text-neutral-400 group-hover:border-neutral-400 dark:group-hover:border-neutral-500 group-hover:bg-neutral-100/60 dark:group-hover:bg-neutral-900/60 group-active:scale-95 transition-all shadow-2xs">
                  <Plus size={18} className="stroke-[2]" />
                </div>
                <span className="text-[10px] font-medium text-neutral-600 dark:text-neutral-400">New</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Instagram-style Private Account Lock Card OR Grid / Liked / Saved / Tagged Tabs */}
      {isPrivateAccountLocked ? (
        <div className="border-t border-neutral-100 dark:border-neutral-900 py-16 px-6 flex flex-col items-center justify-center text-center space-y-3.5 select-none">
          <div className="w-16 h-16 rounded-full border-2 border-neutral-900 dark:border-white flex items-center justify-center text-neutral-900 dark:text-white shadow-xs">
            <Lock size={28} className="stroke-[1.75]" />
          </div>
          <div className="space-y-1.5 max-w-xs">
            <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
              This account is private
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
              Follow this account to see their photos and videos.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-around text-neutral-600 dark:text-neutral-400 shrink-0">
        <button
          onClick={() => setActiveTab('posts')}
          className={`flex-1 py-2 flex justify-center border-b-2 transition-all ${
            activeTab === 'posts'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Posts Grid"
          title="Posts"
        >
          <Grid size={17.5} />
        </button>

        <button
          onClick={() => setActiveTab('reels')}
          className={`flex-1 py-2 flex justify-center border-b-2 transition-all ${
            activeTab === 'reels'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Reels Grid"
          title="Reels"
        >
          <ReelsIcon active={activeTab === 'reels'} size={17.5} />
        </button>

        {isOwnProfile && (
          <button
            onClick={() => {
              setActiveTab('private');
              void refreshPrivateVideos();
            }}
            className={`flex-1 py-2 flex justify-center border-b-2 transition-all relative ${
              activeTab === 'private'
                ? 'border-amber-500 text-amber-500'
                : 'border-transparent text-neutral-400 hover:text-amber-500'
            }`}
            aria-label="Private Videos"
            title="Private Videos"
          >
            <Lock size={16.5} />
            {privateVideos.length > 0 && (
              <span className="ml-1 text-[9.5px] font-bold tabular-nums self-center">
                {privateVideos.length}
              </span>
            )}
          </button>
        )}

        {isOwnProfile && (
          <button
            onClick={() => setActiveTab('liked')}
            className={`flex-1 py-2 flex justify-center border-b-2 transition-all ${
              activeTab === 'liked'
                ? 'border-rose-500 text-rose-500'
                : 'border-transparent text-neutral-400 hover:text-rose-400'
            }`}
            aria-label="Liked Posts"
            title="Liked Photos"
          >
            <Heart size={17.5} className={activeTab === 'liked' ? 'fill-rose-500 text-rose-500' : ''} />
          </button>
        )}

        {isOwnProfile && (
          <button
            onClick={() => setActiveTab('saved')}
            className={`flex-1 py-2 flex justify-center border-b-2 transition-all ${
              activeTab === 'saved'
                ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
                : 'border-transparent text-neutral-400'
            }`}
            aria-label="Saved Posts"
            title="Saved"
          >
            <Bookmark size={17.5} />
          </button>
        )}

        <button
          onClick={() => setActiveTab('tagged')}
          className={`flex-1 py-2 flex justify-center border-b-2 transition-all ${
            activeTab === 'tagged'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Tagged Photos"
          title="Tagged"
        >
          <UserCheck size={17.5} />
        </button>
      </div>

      {/* 4. Posts Grid Content with Views Overlay & Badges */}
      <div className="grid grid-cols-3 gap-0.5 pb-20">
        {activeTab === 'posts' && (
          userPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <Grid size={36} className="stroke-[1.5]" />
              <p className="text-sm font-semibold">No posts yet</p>
              <p className="text-xs text-neutral-500">Share your photos and videos to see them here.</p>
            </div>
          ) : (
            userPosts.map(p => {
              const isVid = isReelOrVideoPost(p);
              const isMulti = Boolean(p.mediaItems && p.mediaItems.length > 1);
              const thumbSrc = p.coverImageUrl || p.imageUrl;
              return (
                <div
                  key={p.id}
                  onClick={() => (isVid && onOpenReels ? onOpenReels(p.id) : onOpenPost(p))}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
                >
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={p.caption || 'Post media'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                  )}

                  {isVid ? (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Play size={11} className="fill-white ml-0.5" />
                    </div>
                  ) : isMulti ? (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Layers size={11} />
                    </div>
                  ) : null}

                  {/* Views counter badge on corner */}
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                    <Eye size={10} />
                    <span>{formatNumber(getLogicalPostViews(p))}</span>
                  </div>

                  {/* Full Hover overlay */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-3 text-white font-bold text-xs tabular-nums">
                    <div className="flex items-center space-x-1">
                      <Eye size={14} />
                      <span>{formatNumber(getLogicalPostViews(p))}</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <MessageCircle size={14} className="fill-white" />
                      <span>{formatNumber(p.commentsCount)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )
        )}

        {activeTab === 'reels' && (
          reelPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <ReelsIcon active={false} size={36} />
              <p className="text-sm font-semibold">No Reels or Videos Yet</p>
              <p className="text-xs text-neutral-500">Create a Reel or upload a video to see it here.</p>
            </div>
          ) : (
            reelPosts.map(p => (
              <div
                key={p.id}
                onClick={() => (onOpenReels ? onOpenReels(p.id) : onOpenPost(p))}
                className="aspect-[3/4] bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
              >
                {p.coverImageUrl || p.imageUrl ? (
                  <img
                    src={p.coverImageUrl || p.imageUrl}
                    alt={p.caption || 'Reel thumbnail'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : p.videoUrl ? (
                  <video
                    src={p.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                )}
                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                  <Play size={11} className="fill-white ml-0.5" />
                </div>
                <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                  <Eye size={10} />
                  <span>{formatNumber(getLogicalPostViews(p))}</span>
                </div>
              </div>
            ))
          )
        )}

        {activeTab === 'private' && isOwnProfile && (
          loadingPrivateVideos && privateVideos.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 space-y-2">
              <Loader2 size={24} className="animate-spin text-amber-500" />
              <p className="text-xs font-medium">Loading Private Videos...</p>
            </div>
          ) : privateVideosError && privateVideos.length === 0 ? (
            <div className="col-span-3 py-14 px-6 flex flex-col items-center justify-center text-center space-y-2">
              <Lock size={30} className="text-rose-400" />
              <p className="text-xs font-semibold text-rose-500">{privateVideosError}</p>
              <button
                type="button"
                onClick={() => void refreshPrivateVideos()}
                className="px-3.5 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : privateVideos.length === 0 ? (
            <div className="col-span-3 py-16 px-6 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center">
                <Lock size={22} className="text-neutral-500" />
              </div>
              <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                No Private Videos
              </p>
              <p className="text-xs text-neutral-500 max-w-xs">
                যে ভিডিওগুলোর প্রাইভেসি Make Private করবেন, সেগুলো শুধু আপনিই এখানে দেখতে ও পরিচালনা করতে পারবেন।
              </p>
            </div>
          ) : (
            privateVideos.map((p) => {
              const durationLabel = formatDurationShort(p.duration);
              return (
                <div
                  key={`priv-${p.id}`}
                  onClick={() => onOpenPost(p)}
                  className="aspect-[3/4] bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
                >
                  {p.coverImageUrl || p.imageUrl ? (
                    <img
                      src={p.coverImageUrl || p.imageUrl}
                      alt={p.caption || 'Private video'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900 flex items-center justify-center text-neutral-500">
                      <Lock size={22} />
                    </div>
                  )}

                  {/* Lock indicator badge */}
                  <div
                    className="absolute top-1.5 left-1.5 w-6 h-6 rounded-full bg-black/65 backdrop-blur-xs flex items-center justify-center text-amber-400"
                    title="Private video (only visible to you)"
                  >
                    <Lock size={11} />
                  </div>

                  {/* Management three-dot button */}
                  {onOpenOptions && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenOptions(p);
                      }}
                      aria-label="Private video options"
                      title="Manage video"
                      className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-xs flex items-center justify-center text-white cursor-pointer"
                    >
                      <MoreHorizontal size={14} />
                    </button>
                  )}

                  {durationLabel && (
                    <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/65 text-[10px] text-white font-semibold tabular-nums">
                      {durationLabel}
                    </div>
                  )}

                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                    <Eye size={10} />
                    <span>{formatNumber(getLogicalPostViews(p))}</span>
                  </div>
                </div>
              );
            })
          )
        )}

        {activeTab === 'liked' && isOwnProfile && (
          likedPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <Heart size={36} className="stroke-[1.5] text-rose-400" />
              <p className="text-sm font-semibold">No Liked Posts Yet</p>
              <p className="text-xs text-neutral-500">Photos and videos you like will appear here.</p>
            </div>
          ) : (
            likedPosts.map(p => {
              const isVid = isReelOrVideoPost(p);
              const isMulti = Boolean(p.mediaItems && p.mediaItems.length > 1);
              return (
                <div
                  key={p.id}
                  onClick={() => (isVid && onOpenReels ? onOpenReels(p.id) : onOpenPost(p))}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
                >
                  {(p.coverImageUrl || p.imageUrl) ? (
                    <img
                      src={p.coverImageUrl || p.imageUrl}
                      alt={p.caption || 'Liked post'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                  )}
                  {isVid && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Play size={11} className="fill-white ml-0.5" />
                    </div>
                  )}
                  {!isVid && isMulti && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Layers size={11} />
                    </div>
                  )}
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                    <Eye size={10} />
                    <span>{formatNumber(getLogicalPostViews(p))}</span>
                  </div>
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-3 text-white font-bold text-xs tabular-nums">
                    <div className="flex items-center space-x-1">
                      <Eye size={14} />
                      <span>{formatNumber(getLogicalPostViews(p))}</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <MessageCircle size={14} className="fill-white" />
                      <span>{formatNumber(p.commentsCount)}</span>
                    </div>
                  </div>
                </div>
              );
            })
          )
        )}

        {activeTab === 'saved' && (
          safeSavedPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <Bookmark size={36} className="stroke-[1.5]" />
              <p className="text-sm font-semibold">Save Posts</p>
              <p className="text-xs text-neutral-500">Save photos and videos to view or organize into collections.</p>
            </div>
          ) : (
            safeSavedPosts.map(p => {
              const isVid = isReelOrVideoPost(p);
              const isMulti = Boolean(p.mediaItems && p.mediaItems.length > 1);
              return (
                <div
                  key={p.id}
                  onClick={() => (isVid && onOpenReels ? onOpenReels(p.id) : onOpenPost(p))}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer group relative"
                >
                  {(p.coverImageUrl || p.imageUrl) ? (
                    <img
                      src={p.coverImageUrl || p.imageUrl}
                      alt={p.caption || 'Saved image'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                  )}
                  {isVid && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Play size={11} className="fill-white ml-0.5" />
                    </div>
                  )}
                  {!isVid && isMulti && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Layers size={11} />
                    </div>
                  )}
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                    <Eye size={10} />
                    <span>{formatNumber(getLogicalPostViews(p))}</span>
                  </div>
                </div>
              );
            })
          )
        )}

        {activeTab === 'tagged' && (
          taggedPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <UserCheck size={36} className="stroke-[1.5]" />
              <p className="text-sm font-semibold">Photos of you</p>
              <p className="text-xs text-neutral-500">When people tag you in photos or captions, they will appear here.</p>
            </div>
          ) : (
            taggedPosts.map(p => {
              const isVid = isReelOrVideoPost(p);
              const isMulti = Boolean(p.mediaItems && p.mediaItems.length > 1);
              return (
                <div
                  key={`tagged-${p.id}`}
                  onClick={() => (isVid && onOpenReels ? onOpenReels(p.id) : onOpenPost(p))}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer group relative"
                >
                  {(p.coverImageUrl || p.imageUrl) ? (
                    <img
                      src={p.coverImageUrl || p.imageUrl}
                      alt={p.caption || 'Tagged post'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-900" />
                  )}
                  {isVid && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Play size={11} className="fill-white ml-0.5" />
                    </div>
                  )}
                  {!isVid && isMulti && (
                    <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                      <Layers size={11} />
                    </div>
                  )}
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium tabular-nums">
                    <Eye size={10} />
                    <span>{formatNumber(getLogicalPostViews(p))}</span>
                  </div>
                </div>
              );
            })
          )
        )}
      </div>
        </>
      )}

      {/* Video Likes Breakdown Modal */}
      {showViewsModal && (
        <div
          onClick={() => setShowViewsModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4 max-h-[82vh] flex flex-col"
          >
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center text-neutral-950 dark:text-white">
                  <Heart size={17} className="fill-rose-500 text-rose-500" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Video Likes</h3>
                  <p className="text-[11px] text-neutral-500">@{liveUser.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowViewsModal(false)}
                className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-3">
              <div className="p-4 rounded-2xl bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-center space-y-1">
                <span className="text-[11px] uppercase font-bold tracking-wider text-neutral-500 dark:text-neutral-400">
                  Total Likes
                </span>
                <div className="text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white flex items-center justify-center space-x-2 tabular-nums">
                  <span>{totalProfileLikes.toLocaleString()}</span>
                  <Heart size={22} className="fill-rose-500 text-rose-500" />
                </div>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400 tabular-nums">
                  {totalPostsAndVideos} total posts • {totalVideoLikes.toLocaleString()} likes on {reelPosts.length} {reelPosts.length === 1 ? 'video' : 'videos'}
                </p>
              </div>

              {!isPrivateAccountLocked && userPosts.length > 0 ? (
                <div className="space-y-1.5">
                  {[...userPosts]
                    .sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0))
                    .map((item) => {
                      const isVid = isReelOrVideoPost(item);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setShowViewsModal(false);
                            if (isVid && onOpenReels) onOpenReels(item.id);
                            else onOpenPost(item);
                          }}
                          className="w-full p-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-100 dark:border-neutral-800 flex items-center gap-3 text-left cursor-pointer transition-colors"
                        >
                          {item.coverImageUrl || item.imageUrl ? (
                            <img
                              src={item.coverImageUrl || item.imageUrl}
                              alt={item.caption || 'Post'}
                              className="w-10 h-12 rounded-lg object-cover shrink-0 bg-black"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-10 h-12 rounded-lg bg-neutral-900 flex items-center justify-center shrink-0 text-white">
                              {isVid ? <Play size={14} className="fill-white" /> : <Grid size={14} />}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                              {item.caption || (isVid ? 'Reel Video' : 'Photo Post')}
                            </p>
                            <div className="flex items-center gap-3 mt-0.5 text-[11px] font-semibold tabular-nums">
                              <span className="text-rose-500 flex items-center gap-1">
                                <Heart size={11} className="fill-rose-500 text-rose-500" />
                                <span>{formatExactCount(item.likesCount)}</span>
                              </span>
                              <span className="text-neutral-500 flex items-center gap-1">
                                <Eye size={11} />
                                <span>{formatExactCount(getLogicalPostViews(item))}</span>
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-neutral-500">
                  {isPrivateAccountLocked ? 'Follow this account to see post breakdown.' : 'No uploaded posts yet.'}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowViewsModal(false)}
              className="w-full py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black font-bold text-xs transition-transform active:scale-98 shrink-0 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Login Modal */}
      <LoginModal
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onOpenSignup={() => {
          setShowLoginModal(false);
          setShowSignupModal(true);
        }}
      />

      {/* Signup Modal */}
      <SignupModal
        isOpen={showSignupModal}
        onClose={() => setShowSignupModal(false)}
        onOpenLogin={() => {
          setShowSignupModal(false);
          setShowLoginModal(true);
        }}
      />

      {/* Switch Account Modal */}
      <SwitchAccountModal
        isOpen={showSwitchModal}
        onClose={() => setShowSwitchModal(false)}
        onOpenLogin={() => {
          setShowSwitchModal(false);
          setShowLoginModal(true);
        }}
        onOpenSignup={() => {
          setShowSwitchModal(false);
          setShowSignupModal(true);
        }}
      />

      {/* Logout Confirm Modal */}
      <LogoutConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        isLogoutAll={false}
      />

      {/* Your Activity Modal */}
      <YourActivityModal
        isOpen={showYourActivity}
        onClose={() => setShowYourActivity(false)}
      />

      {/* Archive Modal */}
      <ArchiveModal
        isOpen={showArchive}
        onClose={() => setShowArchive(false)}
        onOpenPost={onOpenPost}
      />

      {/* QR Code Modal */}
      <QrCodeModal
        isOpen={showQrCode}
        onClose={() => setShowQrCode(false)}
      />

      {/* Saved Posts Modal */}
      <SavedPostsModal
        isOpen={showSavedModal}
        onClose={() => setShowSavedModal(false)}
        onOpenPost={onOpenPost}
      />

      {/* Close Friends Modal */}
      <CloseFriendsModal
        isOpen={showCloseFriends}
        onClose={() => setShowCloseFriends(false)}
      />

      {/* Creator Tools Modal */}
      <CreatorToolsModal
        isOpen={showCreatorTools}
        onClose={() => setShowCreatorTools(false)}
      />

      {/* Help Center Modal */}
      <HelpCenterModal
        isOpen={showHelpCenter}
        onClose={() => setShowHelpCenter(false)}
      />

      {/* Two-Factor Authentication Modal */}
      <TwoFactorAuthModal
        isOpen={showTwoFactorModal}
        onClose={() => setShowTwoFactorModal(false)}
      />

      {/* Data Usage and Media Quality Modal */}
      <DataStorageModal
        isOpen={showDataStorageModal}
        onClose={() => setShowDataStorageModal(false)}
      />

      {/* Favorites Modal */}
      <FavoritesModal
        isOpen={showFavoritesModal}
        onClose={() => setShowFavoritesModal(false)}
      />

      {/* Discover People Modal */}
      <DiscoverPeopleModal
        isOpen={showDiscoverPeopleModal}
        onClose={() => setShowDiscoverPeopleModal(false)}
        onSelectUser={userId => {
          setShowDiscoverPeopleModal(false);
          onViewProfile?.(userId);
        }}
      />

      {/* Payments and Orders Modal */}
      <PaymentsOrdersModal
        isOpen={showPaymentsModal}
        onClose={() => setShowPaymentsModal(false)}
        onOpenPost={(postId) => {
          const matched = postPool.find((p) => p.id === postId);
          if (matched) {
            setShowPaymentsModal(false);
            onOpenPost?.(matched);
          }
        }}
      />

      {/* Original Image Lightbox Preview */}
      {originalPreviewUrl && (
        <div
          onClick={() => setOriginalPreviewUrl(null)}
          className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4 select-none"
        >
          <div className="w-full max-w-md flex items-center justify-between text-white mb-3">
            <span className="text-xs font-bold truncate">{originalPreviewUrl.title}</span>
            <button
              type="button"
              onClick={() => setOriginalPreviewUrl(null)}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
          <img
            src={originalPreviewUrl.url}
            alt={originalPreviewUrl.title}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
      </div>
    </div>
  );
};
