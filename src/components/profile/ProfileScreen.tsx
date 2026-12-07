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
  Camera
} from 'lucide-react';
import { UserProfile, Post } from '../../types';
import { ReelsIcon } from '../common/ReelsIcon';
import { sanitizeExternalUrl } from '../../utils/urlUtils';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { OwnerBadge } from '../common/OwnerBadge';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';
import { LoginModal } from '../auth/LoginModal';
import { SignupModal } from '../auth/SignupModal';
import { SwitchAccountModal } from '../auth/SwitchAccountModal';
import { LogoutConfirmModal } from '../auth/LogoutConfirmModal';
import { YourActivityModal } from './YourActivityModal';
import { ArchiveModal } from './ArchiveModal';
import { formatUserMetric, formatPostLikes } from '../../utils/metricUtils';
import { db } from '../../firebase/config';
import { doc, onSnapshot } from 'firebase/firestore';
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
  onDirectMessage: (user: UserProfile) => void;
  onOpenReels?: () => void;
  onOpenLive?: () => void;
  onOpenShop?: () => void;
  onViewProfile?: (userId: string) => void;
  onRequireAuth?: (message?: string) => void;
}

const HIGHLIGHTS = [
  { id: '1', title: 'Tokyo', cover: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=300&q=80' },
  { id: '2', title: 'Analog 35mm', cover: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=300&q=80' },
  { id: '3', title: 'Studio', cover: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=300&q=80' },
  { id: '4', title: 'Vibes', cover: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=300&q=80' },
];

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
  onDirectMessage,
  onOpenReels,
  onOpenLive,
  onOpenShop,
  onViewProfile,
  onRequireAuth,
}) => {
  const { currentUser, followingIds, toggleFollow, isMandatoryAdminFollow, allAccounts, likedPostIds } = useAuth();
  const { openAdminPanel } = useAdmin();
  
  // Real-time listener for target user profile to ensure immediate sync of privacy and counts
  const [realtimeUser, setRealtimeUser] = useState<UserProfile | null>(null);

  React.useEffect(() => {
    if (!user?.uid) return;
    try {
      const unsub = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
        if (docSnap.exists()) {
          setRealtimeUser({ uid: docSnap.id, ...docSnap.data() } as UserProfile);
        }
      }, (err) => {
        console.warn('Realtime profile sync note (handled):', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Realtime profile sync note:', e);
    }
  }, [user?.uid]);

  // Real-time live profile data
  const liveUser: UserProfile = {
    ...user,
    ...(allAccounts.find(u => u.uid === user.uid) || {}),
    ...(currentUser?.uid === user.uid ? currentUser : {}),
    ...(realtimeUser || {}),
  };

  const role = currentUser?.role?.toLowerCase()?.trim() || '';
  const isAuthorizedAdmin = ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role);
  const [activeTab, setActiveTab] = useState<'posts' | 'reels' | 'liked' | 'saved' | 'tagged'>('posts');
  const [originalPreviewUrl, setOriginalPreviewUrl] = useState<{ url: string; title: string } | null>(null);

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
  const [showLikesModal, setShowLikesModal] = useState(false);
  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showDiscoverPeopleModal, setShowDiscoverPeopleModal] = useState(false);
  const [showTwoFactorModal, setShowTwoFactorModal] = useState(false);
  const [showDataStorageModal, setShowDataStorageModal] = useState(false);
  const [showPaymentsModal, setShowPaymentsModal] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState<typeof HIGHLIGHTS[0] | null>(null);
  const [copiedUsername, setCopiedUsername] = useState(false);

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
  const isPrivateAccountLocked = !isOwnProfile && !isFollowing && Boolean(liveUser?.isPrivate);

  // Use pool of allPosts if provided, otherwise posts
  const postPool = allPosts && allPosts.length > 0 ? allPosts : (posts || []);
  const userPosts = postPool.filter(p => p && p.authorId === liveUser?.uid && !p.isArchived);
  const reelPosts = userPosts.filter(p => p.isReel || p.mediaType === 'video' || Boolean(p.videoUrl));
  const safeSavedPosts = savedPosts || [];
  const likedPosts = postPool.filter(p => p && likedPostIds.includes(p.id));

  // Dynamic Total Lifetime Likes Calculation across all user's posts
  const calculatedPostLikes = userPosts.reduce((acc, p) => acc + (Number(p?.likesCount) || 0), 0);
  const totalLikes = Math.max(Number(liveUser?.totalLikesCount) || 0, calculatedPostLikes);

  const formatNumber = (num?: number) => {
    return formatPostLikes(num);
  };

  const topPost = userPosts.length > 0 
    ? [...userPosts].sort((a, b) => (b?.likesCount || 0) - (a?.likesCount || 0))[0]
    : null;

  return (
    <div className="w-full flex-1 flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-y-auto no-scrollbar">
      {/* Cover Photo Banner */}
      {liveUser.coverPhotoURL ? (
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
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
          {isOwnProfile && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenEditProfile();
              }}
              className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/60 hover:bg-black/80 text-white text-[10px] font-semibold backdrop-blur-xs flex items-center space-x-1 transition-colors cursor-pointer"
            >
              <Camera size={11} />
              <span>কভার</span>
            </button>
          )}
        </div>
      ) : isOwnProfile ? (
        <div className="relative w-full h-16 bg-gradient-to-r from-neutral-100 via-neutral-50 to-neutral-100 dark:from-neutral-900 dark:via-neutral-950 dark:to-neutral-900 border-b border-neutral-200/70 dark:border-neutral-800/70 flex items-center justify-end px-3 shrink-0">
          <button
            type="button"
            onClick={onOpenEditProfile}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 flex items-center space-x-1 shadow-2xs active:scale-95 transition-transform cursor-pointer"
          >
            <Camera size={11} />
            <span>কভার ছবি যোগ করুন</span>
          </button>
        </div>
      ) : null}

      {/* Profile Summary Info */}
      <div className="p-3 space-y-2.5">
        {/* Avatar & Counts (Posts, Likes, Followers, Following) */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => liveUser.photoURL && setOriginalPreviewUrl({ url: liveUser.photoURL, title: `@${liveUser.username}` })}
            className="relative shrink-0 cursor-pointer active:scale-95 transition-transform rounded-full"
            title="মূল প্রোফাইল ছবি দেখুন"
          >
            <Avatar
              src={liveUser.photoURL}
              alt={liveUser.username}
              size="2xl"
              hasGoldCrown={liveUser.hasGoldCrown}
              hologramRingStyle={liveUser.hologramRingStyle}
            />
          </button>

          <div className="flex items-center justify-between flex-1 ml-3 text-center">
            {/* Posts Count */}
            <div className="flex flex-col items-center">
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customPostsDisplay, userPosts.length || liveUser.postsCount || 0)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Posts</span>
            </div>

            {/* Likes Count */}
            <div 
              onClick={() => setShowLikesModal(true)}
              className="flex flex-col items-center cursor-pointer active:opacity-70 group"
              title="View Lifetime Likes Analytics"
            >
              <span className="font-bold text-sm text-rose-500 flex items-center space-x-0.5 tabular-nums">
                <span>{liveUser.customLikesDisplay ? liveUser.customLikesDisplay : formatPostLikes(totalLikes || liveUser.totalLikesCount || 0)}</span>
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400 group-hover:text-rose-500 transition-colors">Likes</span>
            </div>

            {/* Followers Count */}
            <div
              onClick={() => onOpenFollowers(liveUser)}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customFollowersDisplay, liveUser.followersCount)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Followers</span>
            </div>

            {/* Following Count */}
            <div
              onClick={() => onOpenFollowing(liveUser)}
              className="flex flex-col items-center cursor-pointer active:opacity-70"
            >
              <span className="font-bold text-sm tabular-nums">
                {formatUserMetric(liveUser.customFollowingDisplay, liveUser.followingCount)}
              </span>
              <span className="text-[10px] text-neutral-600 dark:text-neutral-400">Following</span>
            </div>
          </div>
        </div>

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
                className="flex items-center space-x-1 text-sky-600 dark:text-sky-400 font-semibold pt-1 hover:underline truncate"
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
                  className="flex-1 py-1.5 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Edit Profile
                </button>
                <button
                  onClick={() => setShowQrCode(true)}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Share Profile
                </button>
              </>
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
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-all active:scale-98 flex items-center justify-center space-x-1 ${
                    isFollowing
                      ? 'bg-neutral-100 dark:bg-neutral-900 text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800'
                      : 'bg-sky-500 text-white hover:bg-sky-600'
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
                  className="flex-1 py-1.5 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-xs font-semibold text-neutral-900 dark:text-white border border-neutral-200/70 dark:border-neutral-800 active:scale-98 transition-all"
                >
                  Message
                </button>
              </>
            )}
          </div>
        </div>

        {/* Story Highlights (Visible when account is public or viewer is following) */}
        {!isPrivateAccountLocked && (
          <div className="pt-1">
            <div className="flex items-center space-x-3 overflow-x-auto no-scrollbar py-1">
              {isOwnProfile && (
                <div 
                  onClick={() => setShowArchive(true)}
                  className="flex flex-col items-center space-y-1 shrink-0 cursor-pointer group"
                >
                  <div className="w-[48px] h-[48px] rounded-full border-2 border-dashed border-neutral-300 dark:border-neutral-700 flex items-center justify-center text-neutral-600 dark:text-neutral-400 group-hover:border-neutral-400 dark:group-hover:border-neutral-500 group-hover:bg-neutral-100/60 dark:group-hover:bg-neutral-900/60 group-active:scale-95 transition-all shadow-2xs">
                    <Plus size={18} className="stroke-[2]" />
                  </div>
                  <span className="text-[10px] font-medium text-neutral-600 dark:text-neutral-400">New</span>
                </div>
              )}

              {HIGHLIGHTS.map(hl => (
                <div
                  key={hl.id}
                  onClick={() => setActiveHighlight(hl)}
                  className="flex flex-col items-center space-y-1 shrink-0 cursor-pointer group"
                >
                  <div className="w-[48px] h-[48px] rounded-full p-[1.5px] bg-gradient-to-tr from-neutral-200 via-neutral-100 to-neutral-300 dark:from-neutral-800 dark:via-neutral-700 dark:to-neutral-800 shadow-2xs ring-1 ring-black/5 dark:ring-white/10 flex items-center justify-center group-active:scale-95 transition-transform">
                    <div className="w-full h-full rounded-full p-[1px] bg-white dark:bg-black overflow-hidden flex items-center justify-center">
                      <img src={hl.cover} alt={hl.title} className="w-full h-full rounded-full object-cover" />
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-neutral-800 dark:text-neutral-200 truncate w-14 text-center tracking-tight">
                    {hl.title}
                  </span>
                </div>
              ))}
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
          className={`flex-1 py-2.5 flex justify-center border-b-2 transition-all ${
            activeTab === 'posts'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Posts Grid"
          title="Posts"
        >
          <Grid size={20} />
        </button>

        <button
          onClick={() => setActiveTab('reels')}
          className={`flex-1 py-2.5 flex justify-center border-b-2 transition-all ${
            activeTab === 'reels'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Reels Grid"
          title="Reels"
        >
          <ReelsIcon active={activeTab === 'reels'} size={20} />
        </button>

        <button
          onClick={() => setActiveTab('liked')}
          className={`flex-1 py-2.5 flex justify-center border-b-2 transition-all ${
            activeTab === 'liked'
              ? 'border-rose-500 text-rose-500'
              : 'border-transparent text-neutral-400 hover:text-rose-400'
          }`}
          aria-label="Liked Posts"
          title="Liked Photos"
        >
          <Heart size={20} className={activeTab === 'liked' ? 'fill-rose-500 text-rose-500' : ''} />
        </button>

        {isOwnProfile && (
          <button
            onClick={() => setActiveTab('saved')}
            className={`flex-1 py-2.5 flex justify-center border-b-2 transition-all ${
              activeTab === 'saved'
                ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
                : 'border-transparent text-neutral-400'
            }`}
            aria-label="Saved Posts"
            title="Saved"
          >
            <Bookmark size={20} />
          </button>
        )}

        <button
          onClick={() => setActiveTab('tagged')}
          className={`flex-1 py-2.5 flex justify-center border-b-2 transition-all ${
            activeTab === 'tagged'
              ? 'border-neutral-900 dark:border-white text-neutral-900 dark:text-white'
              : 'border-transparent text-neutral-400'
          }`}
          aria-label="Tagged Photos"
          title="Tagged"
        >
          <UserCheck size={20} />
        </button>
      </div>

      {/* 4. Posts Grid Content with Like Count Overlay & Badges */}
      <div className="grid grid-cols-3 gap-0.5 pb-20">
        {activeTab === 'posts' && (
          userPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <Grid size={36} className="stroke-[1.5]" />
              <p className="text-sm font-semibold">No posts yet</p>
              <p className="text-xs text-neutral-500">Capture the moment and share your first photo or video.</p>
            </div>
          ) : (
            userPosts.map(p => {
              const isVid = p.isReel || p.mediaType === 'video' || Boolean(p.videoUrl);
              const isMulti = (p.mediaItems && p.mediaItems.length > 1) || (p.images && p.images.length > 1);
              const thumbSrc = p.coverImageUrl || p.imageUrl;
              return (
                <div
                  key={p.id}
                  onClick={() => onOpenPost(p)}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
                >
                  {isVid && !p.coverImageUrl && p.videoUrl ? (
                    <video
                      src={p.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={thumbSrc}
                      alt={p.caption || 'Post image'}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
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

                  {/* Subtle Likes counter badge on corner */}
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium">
                    <Heart size={10} className="fill-rose-500 text-rose-500" />
                    <span>{formatNumber(p.likesCount)}</span>
                  </div>

                  {/* Full Hover overlay */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-3 text-white font-bold text-xs">
                    <div className="flex items-center space-x-1">
                      <Heart size={14} className="fill-white" />
                      <span>{formatNumber(p.likesCount)}</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <MessageCircle size={14} className="fill-white" />
                      <span>{p.commentsCount}</span>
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
                onClick={() => (onOpenReels ? onOpenReels() : onOpenPost(p))}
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
                ) : (
                  <video
                    src={p.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/55 backdrop-blur-xs flex items-center justify-center text-white">
                  <Play size={11} className="fill-white ml-0.5" />
                </div>
                <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium">
                  <Heart size={10} className="fill-rose-500 text-rose-500" />
                  <span>{formatNumber(p.likesCount)}</span>
                </div>
              </div>
            ))
          )
        )}

        {activeTab === 'liked' && (
          likedPosts.length === 0 ? (
            <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
              <Heart size={36} className="stroke-[1.5] text-rose-400" />
              <p className="text-sm font-semibold">No Liked Posts Yet</p>
              <p className="text-xs text-neutral-500">Photos and videos you like will appear here.</p>
            </div>
          ) : (
            likedPosts.map(p => {
              const isVid = p.isReel || p.mediaType === 'video' || Boolean(p.videoUrl);
              const isMulti = (p.mediaItems && p.mediaItems.length > 1) || (p.images && p.images.length > 1);
              return (
                <div
                  key={p.id}
                  onClick={() => onOpenPost(p)}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer relative group"
                >
                  <img
                    src={p.coverImageUrl || p.imageUrl}
                    alt={p.caption || 'Liked post'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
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
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium">
                    <Heart size={10} className="fill-rose-500 text-rose-500" />
                    <span>{formatNumber(p.likesCount)}</span>
                  </div>
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center space-x-3 text-white font-bold text-xs">
                    <div className="flex items-center space-x-1">
                      <Heart size={14} className="fill-white" />
                      <span>{formatNumber(p.likesCount)}</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <MessageCircle size={14} className="fill-white" />
                      <span>{p.commentsCount}</span>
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
              const isVid = p.isReel || p.mediaType === 'video' || Boolean(p.videoUrl);
              const isMulti = (p.mediaItems && p.mediaItems.length > 1) || (p.images && p.images.length > 1);
              return (
                <div
                  key={p.id}
                  onClick={() => onOpenPost(p)}
                  className="aspect-square bg-neutral-100 dark:bg-neutral-900 overflow-hidden cursor-pointer group relative"
                >
                  <img
                    src={p.coverImageUrl || p.imageUrl}
                    alt={p.caption || 'Saved image'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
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
                  <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs flex items-center space-x-1 text-[10px] text-white font-medium">
                    <Heart size={10} className="fill-rose-500 text-rose-500" />
                    <span>{formatNumber(p.likesCount)}</span>
                  </div>
                </div>
              );
            })
          )
        )}

        {activeTab === 'tagged' && (
          <div className="col-span-3 py-16 flex flex-col items-center justify-center text-neutral-400 text-center space-y-2">
            <UserCheck size={36} className="stroke-[1.5]" />
            <p className="text-sm font-semibold">Photos of you</p>
            <p className="text-xs text-neutral-500">When people tag you in photos, they will appear here.</p>
          </div>
        )}
      </div>
        </>
      )}

      {/* Profile Total Likes & Engagement Breakdown Modal */}
      {showLikesModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-rose-500/10 flex items-center justify-center text-rose-500">
                  <Heart size={18} className="fill-rose-500" />
                </div>
                <div>
                  <h3 className="font-bold text-sm">Profile Likes & Analytics</h3>
                  <p className="text-[11px] text-neutral-500">@{user.username}</p>
                </div>
              </div>
              <button 
                onClick={() => setShowLikesModal(false)}
                className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* Big Stat Box */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-500/10 via-amber-500/10 to-sky-500/10 border border-rose-500/20 text-center space-y-1">
              <span className="text-[11px] uppercase font-bold tracking-wider text-rose-500">
                Total Lifetime Likes
              </span>
              <div className="text-3xl font-extrabold tracking-tight text-neutral-900 dark:text-white flex items-center justify-center space-x-1.5">
                <span>{totalLikes.toLocaleString()}</span>
                <Heart size={24} className="fill-rose-500 text-rose-500" />
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Received across all photo posts and creator showcases
              </p>
            </div>

            {/* Breakdown Stats */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 flex flex-col">
                <span className="text-neutral-500 text-[10px]">Avg Likes / Post</span>
                <span className="font-bold text-sm text-neutral-800 dark:text-neutral-200">
                  {userPosts.length > 0 ? Math.round(calculatedPostLikes / userPosts.length).toLocaleString() : '850+'}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 flex flex-col">
                <span className="text-neutral-500 text-[10px]">Engagement Rate</span>
                <span className="font-bold text-sm text-emerald-500">
                  94.8% High
                </span>
              </div>
            </div>

            {topPost && (
              <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-100 dark:border-neutral-800 flex items-center space-x-3">
                <img 
                  src={topPost.coverImageUrl || topPost.imageUrl} 
                  alt="Top post" 
                  className="w-11 h-11 rounded-lg object-cover" 
                  referrerPolicy="no-referrer"
                />
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] text-neutral-500 block">Top Most Liked Post</span>
                  <span className="text-xs font-bold text-neutral-900 dark:text-neutral-100 truncate block">
                    {topPost.caption || 'Photo Post'}
                  </span>
                  <span className="text-[11px] text-rose-500 font-semibold">
                    ❤️ {formatPostLikes(topPost.likesCount)} likes
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={() => setShowLikesModal(false)}
              className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 font-bold text-xs transition-transform active:scale-98"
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
        onSelectUser={u => {
          setShowDiscoverPeopleModal(false);
          onViewProfile?.(u.uid);
        }}
      />

      {/* Payments and Orders Modal */}
      <PaymentsOrdersModal
        isOpen={showPaymentsModal}
        onClose={() => setShowPaymentsModal(false)}
      />

      {/* Story Highlight Viewer Modal */}
      {activeHighlight && (
        <StoryViewerModal
          isOpen={!!activeHighlight}
          stories={[{
            id: `hl_${activeHighlight.id}`,
            authorId: liveUser.uid,
            authorUsername: liveUser.username,
            authorDisplayName: liveUser.displayName,
            authorPhotoURL: liveUser.photoURL,
            imageUrl: activeHighlight.cover,
            mediaType: 'image',
            caption: `Story Highlight: ${activeHighlight.title}`,
            createdAt: new Date(),
            expiresAt: new Date(Date.now() + 86400000),
            viewsCount: 68,
          }]}
          onClose={() => setActiveHighlight(null)}
          onViewProfile={() => setActiveHighlight(null)}
        />
      )}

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
  );
};
