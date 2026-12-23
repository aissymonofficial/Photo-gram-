export type HologramRingStyle =
  | 'silver_celestial'       // Tier 1: সিলভার সেলেস্টিয়াল (Silver Hologram with Starlight)
  | 'solar_flare'            // Tier 2: সোলার ফ্লেয়ার হাইপার-গোল্ড (Solar Flare Hyper Gold Radiant)
  | 'cosmic_nebula'          // Tier 3: কসমিক নেবুলা পালসার (Cosmic Nebula Deep Violet & Cyber Cyan)
  | 'emerald_matrix'         // Tier 4: সাইবার ম্যাট্রিক্স ড্রাগন জেড (Cyber Matrix Emerald Dragon Jade)
  | 'divine_prism'           // Tier 5: ডিভাইন ইনফিনিটি প্রিজম (Supreme Divine Prism Diamond Light)
  | 'royal_amethyst_crown'   // Tier 6: রয়্যাল অ্যামিথিস্ট ইম্পেরিয়াল (Royal Amethyst Sovereign Gold)
  | 'crimson_phoenix_fire'   // Tier 7: ফিনিক্স ক্রিপ্টনিক রুবি (Crimson Phoenix Eternal Fire)
  | 'sapphire_chronos_abyss' // Tier 8: স্যাফায়ার ক্রোনো অ্যাবিস (Sapphire Chronos Ocean Lightning)
  | 'obsidian_black_gold'    // Tier 9: ব্ল্যাক অবসিডিয়ান গোল্ডেন এম্পায়ার (Obsidian Golden Empire 24K)
  | 'celestial_god_prism';   // Tier 10: সুপ্রিম কসমিক গডহেড ইনফিনিটি (Supreme Celestial Godhead Spectrum)

export type MediaCategory =
  | 'profile_picture'
  | 'cover_photo'
  | 'posts'
  | 'reels'
  | 'stories'
  | 'chat_media'
  | 'voice_notes'
  | 'audio_tracks'
  | 'shop_media'
  | 'other_uploads';

export interface MediaTextOverlay {
  id: string;
  text: string;
  x: number;
  y: number;
  color: string;
  style: 'pill' | 'solid' | 'classic';
  scale?: number;
  startSec?: number;
  endSec?: number;
}

export interface MediaStickerOverlay {
  id: string;
  content: string;
  label?: string;
  kind?: 'emoji' | 'badge' | 'vector';
  x: number;
  y: number;
  scale?: number;
}

export interface MediaDrawStroke {
  id: string;
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface TelegramMediaItem {
  uniqueMediaId: string;
  url: string;
  type: 'image' | 'video' | 'audio';
  mimeType: string;
  fileSize: number;
  telegramFileId: string;
  telegramMessageId: number;
  telegramChatId?: string;
  width?: number;
  height?: number;
  duration?: number;
  coverImageUrl?: string;
  coverTelegramFileId?: string;
  coverTelegramMessageId?: number;
  filter?: string;
  enhance?: boolean;
  aspectRatio?: '1:1' | '4:5' | '16:9' | '9:16';
  trimStart?: number;
  trimEnd?: number;
  videoFit?: 'contain' | 'cover';
  videoSpeed?: number;
  videoRotation?: number;
  videoFlipX?: boolean;
  textOverlays?: MediaTextOverlay[];
  stickerOverlays?: MediaStickerOverlay[];
  drawStrokes?: MediaDrawStroke[];
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  photoURL: string;
  coverPhotoURL?: string;
  profileMediaMeta?: TelegramMediaItem;
  coverMediaMeta?: TelegramMediaItem;
  bio?: string;
  website?: string;
  pronouns?: string;
  gender?: string;
  isVerified: boolean;
  hasGoldCrown: boolean;
  hologramRingStyle?: HologramRingStyle;
  role?: 'user' | 'admin';
  isMandatoryFollow?: boolean; // For designated admin accounts
  accountStatus: 'active' | 'deactivated' | 'restricted' | 'suspended' | 'banned';
  isPrivate: boolean;
  isOnline?: boolean;
  lastActive?: any;
  isPrivateFollow?: boolean; // When true, followers & following lists are hidden from other users
  followersCount: number;
  followingCount: number;
  postsCount: number;
  totalLikesCount?: number;
  customFollowersDisplay?: string;
  customLikesDisplay?: string;
  customFollowingDisplay?: string;
  customPostsDisplay?: string;
  createdAt: any;
  updatedAt?: any;
  blockedUsers?: string[];
  restrictedUsers?: string[];
  mutedUsers?: string[];
  hiddenWords?: string[];
  favoriteUserIds?: string[];
  closeFriendIds?: string[];
  preferences?: {
    darkMode?: boolean;
    notificationsEnabled?: boolean;
    pauseAllNotifications?: boolean;
    likeNotifications?: boolean;
    commentNotifications?: boolean;
    messageNotifications?: boolean;
    saveStoriesToArchive?: boolean;
    sensitiveContent?: 'standard' | 'less' | 'more';
    language?: 'en' | 'bn';
    reducedMotion?: boolean;
    autoCaptions?: boolean;
    highContrast?: boolean;
    twoFactor?: {
      authAppEnabled: boolean;
      smsEnabled: boolean;
      whatsappEnabled: boolean;
      updatedAt?: string;
    };
    privacy?: {
      hideOffensiveComments?: boolean;
      advancedCommentFiltering?: boolean;
      hideMessageRequests?: boolean;
      limitsEnabled?: boolean;
      allowCommentsFrom?: 'everyone' | 'following' | 'followers';
      allowMentionsFrom?: 'everyone' | 'following' | 'no_one';
      allowPostsTaggingFrom?: 'everyone' | 'following' | 'no_one';
      showActivityStatus?: boolean;
      allowStorySharing?: boolean;
      saveStoryToArchive?: boolean;
      saveLiveToArchive?: boolean;
      allowGuides?: boolean;
      messageControls?: 'requests' | 'inbox' | 'dont_receive';
      profileViewHistory?: boolean;
    };
    dataStorage?: {
      dataSaver?: boolean;
      highQualityUploads?: boolean;
      autoDownloadPhotos?: boolean;
      autoDownloadVideos?: boolean;
      autoDownloadReels?: boolean;
    };
  };
}

export interface Post {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified: boolean;
  authorHasGoldCrown: boolean;
  imageUrl: string;
  mediaType?: 'image' | 'video' | 'carousel';
  videoUrl?: string;
  audioUrl?: string;
  audioTitle?: string;
  audioMediaMeta?: TelegramMediaItem;
  muteOriginalAudio?: boolean;
  originalAudioVolume?: number;
  addedAudioVolume?: number;
  coverImageUrl?: string;
  coverTelegramFileId?: string;
  coverTelegramMessageId?: number;
  mediaItems?: TelegramMediaItem[];
  telegramFileId?: string;
  telegramMessageId?: number;
  telegramChatId?: string;
  uniqueMediaId?: string;
  isReel?: boolean;
  remixedFrom?: {
    postId: string;
    authorUsername: string;
  };
  duration?: number;
  trimStart?: number;
  trimEnd?: number;
  preserveOriginalQuality?: boolean;
  title?: string;
  caption: string;
  filter?: string;
  enhance?: boolean;
  overlayText?: string;
  textOverlays?: MediaTextOverlay[];
  stickerOverlays?: MediaStickerOverlay[];
  drawStrokes?: MediaDrawStroke[];
  videoFit?: 'contain' | 'cover';
  videoSpeed?: number;
  videoRotation?: number;
  videoFlipX?: boolean;
  aspectRatio?: '1:1' | '4:5' | '16:9' | '9:16';
  location?: string;
  externalLink?: string;
  externalLinkTitle?: string;
  contentDisclosure?: {
    isPromotional?: boolean;
    isAiGenerated?: boolean;
  };
  taggedUsers?: string[];
  hashtags?: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount?: number;
  repostsCount?: number;
  savesCount?: number;
  audience?: 'public' | 'followers' | 'close_friends' | 'private';
  privacyStatus?: 'public' | 'private';
  deletionStatus?: 'active' | 'deleted';
  deletedAt?: any;
  deletionOwnerId?: string;
  storageRetentionStatus?: 'retained' | 'active';
  hideLikesCount?: boolean;
  hideComments?: boolean;
  allowSharing?: boolean;
  altText?: string;
  isArchived?: boolean;
  createdAt: any;
  updatedAt?: any;
}

export interface PostLike {
  id: string;
  postId: string;
  userId: string;
  username: string;
  photoURL?: string;
  createdAt: any;
}

export interface CommentMediaItem {
  id: string;
  url: string;
  type: 'image' | 'live_photo';
  motionVideoUrl?: string;
  telegramFileId?: string;
  width?: number;
  height?: number;
}

export interface CommentPollOption {
  id: string;
  text: string;
  votesCount: number;
}

export interface CommentPoll {
  question: string;
  options: CommentPollOption[];
  durationHours: number;
  expiresAt?: any;
  totalVotes: number;
}

export interface Comment {
  id: string;
  postId: string;
  parentCommentId?: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified: boolean;
  authorHasGoldCrown: boolean;
  text: string;
  commentType?: 'text' | 'voice' | 'poll' | 'photo' | 'sticker' | 'gif';
  voiceUrl?: string;
  voiceDuration?: number;
  voiceWaveform?: number[];
  voiceTranscript?: string;
  voiceMediaMeta?: TelegramMediaItem;
  mediaItems?: CommentMediaItem[];
  poll?: CommentPoll;
  stickerId?: string;
  stickerLabel?: string;
  gifId?: string;
  gifUrl?: string;
  gifTitle?: string;
  gifBgGradient?: string;
  gifEmoji?: string;
  isEdited?: boolean;
  isPinned?: boolean;
  likesCount: number;
  repliesCount: number;
  createdAt: any;
  updatedAt?: any;
}

export interface CommentReply {
  id: string;
  commentId: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified: boolean;
  authorHasGoldCrown: boolean;
  text: string;
  likesCount: number;
  createdAt: any;
}

export interface Story {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorPhotoURL: string;
  authorIsVerified: boolean;
  authorHasGoldCrown: boolean;
  imageUrl: string;
  mediaType?: 'image' | 'video';
  videoUrl?: string;
  coverImageUrl?: string;
  audioUrl?: string;
  audioTitle?: string;
  audioMediaMeta?: TelegramMediaItem;
  textOverlay?: string;
  overlayStyle?: 'pill' | 'classic' | 'solid';
  textOverlays?: MediaTextOverlay[];
  stickerOverlays?: MediaStickerOverlay[];
  drawStrokes?: MediaDrawStroke[];
  videoFit?: 'contain' | 'cover';
  filter?: string;
  enhance?: boolean;
  videoSpeed?: number;
  videoRotation?: number;
  videoFlipX?: boolean;
  audience?: 'public' | 'close_friends';
  trimStart?: number;
  trimEnd?: number;
  muteOriginalAudio?: boolean;
  telegramFileId?: string;
  telegramMessageId?: number;
  telegramChatId?: string;
  uniqueMediaId?: string;
  duration?: number;
  caption?: string;
  createdAt: any;
  expiresAt: any;
  viewsCount: number;
  views?: string[];
}

export interface FollowRelationship {
  id: string;
  followerId: string;
  followingId: string;
  isMandatoryAdminFollow?: boolean;
  createdAt: any;
}

export interface SavedPostItem {
  id: string;
  userId: string;
  postId: string;
  collectionId?: string;
  createdAt: any;
  postData?: Partial<Post>;
}

export interface CollectionFolder {
  id: string;
  userId: string;
  name: string;
  coverImageUrl?: string;
  postIds: string[];
  createdAt: any;
}

export interface Conversation {
  id: string;
  participants: string[];
  participantData: {
    [uid: string]: {
      username: string;
      displayName: string;
      photoURL: string;
      isVerified: boolean;
      hasGoldCrown: boolean;
    };
  };
  lastMessageText?: string;
  lastMessageTimestamp?: any;
  lastSenderId?: string;
  isRequest?: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  text?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaMeta?: TelegramMediaItem;
  audioUrl?: string;
  audioMediaMeta?: TelegramMediaItem;
  audioDuration?: number;
  messageType: 'text' | 'image' | 'video' | 'voice' | 'call_log' | 'sticker' | 'gif';
  stickerId?: string;
  stickerLabel?: string;
  gifId?: string;
  gifUrl?: string;
  gifTitle?: string;
  replyTo?: {
    id: string;
    senderUsername: string;
    text: string;
    messageType: string;
  };
  callInfo?: {
    type: 'audio' | 'video';
    durationSeconds?: number;
    status: 'completed' | 'missed' | 'declined';
  };
  liked?: boolean;
  reaction?: string;
  reactions?: Record<string, string[]>;
  status?: 'sending' | 'sent' | 'delivered' | 'seen' | 'failed';
  deliveredTo?: string[];
  readBy?: string[];
  createdAt: any;
}

export interface UserNote {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  photoURL: string;
  text: string;
  musicTitle?: string;
  createdAt: any;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  senderUsername: string;
  senderPhotoURL: string;
  senderIsVerified: boolean;
  senderHasGoldCrown: boolean;
  type: 'like' | 'comment' | 'reply' | 'follow' | 'mention' | 'verification_approved' | 'admin_announcement' | 'shop_order' | 'boost_order';
  postId?: string;
  postImageUrl?: string;
  commentText?: string;
  isRead: boolean;
  createdAt: any;
}

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  callerPhoto: string;
  callerHasGoldCrown: boolean;
  receiverId: string;
  receiverName: string;
  receiverPhoto: string;
  type: 'audio' | 'video';
  status: 'calling' | 'ringing' | 'connected' | 'ended' | 'rejected' | 'busy';
  offer?: any;
  answer?: any;
  callerCandidates?: any[];
  receiverCandidates?: any[];
  startedAt?: any;
  endedAt?: any;
  createdAt: any;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  category: string;
  documentProofUrl: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
  createdAt: any;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterUsername?: string;
  targetType: 'post' | 'user' | 'comment' | 'message' | 'story';
  targetId: string;
  targetAuthorUsername?: string;
  targetContentSummary?: string;
  reason: string;
  details?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt: any;
}

export interface HighlightStory {
  id: string;
  title: string;
  coverImageUrl: string;
  storyIds: string[];
}

export type AdminRole = 'super_admin' | 'admin' | 'moderator';

export interface AdminUser {
  id: string;
  userId: string;
  username: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: AdminRole;
  permissions: string[];
  addedBy: string;
  createdAt: any;
  lastActiveAt: any;
}

export interface AuditLog {
  id: string;
  adminId: string;
  adminUsername: string;
  adminRole: AdminRole;
  action: string;
  targetId?: string;
  targetType?: 'user' | 'post' | 'comment' | 'story' | 'settings' | 'auto_follow' | 'announcement' | 'count_adjustment' | 'verification' | 'boost_order' | 'boost_settings';
  targetName?: string;
  reason?: string;
  previousState?: any;
  newState?: any;
  timestamp: any;
}

export interface ModerationAction {
  id: string;
  targetId: string;
  targetType: 'user' | 'post' | 'comment' | 'story';
  targetAuthorUsername?: string;
  actionType: 'warn' | 'restrict' | 'suspend' | 'ban' | 'unban' | 'remove_content' | 'restore_content';
  adminId: string;
  adminUsername: string;
  reason: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  durationDays?: number;
  createdAt: any;
}

export interface AutoFollowConfig {
  enabled: boolean;
  adminUserIds: string[];
  followLockedUserIds?: string[];
  applyToNewUsers: boolean;
  preventUnfollow: boolean;
  updatedAt: any;
  updatedBy: string;
}

export interface PlatformSettings {
  maintenanceMode: boolean;
  userRegistrationOpen: boolean;
  requireEmailVerification: boolean;
  defaultTheme: 'dark' | 'light' | 'system';
  sensitiveContentFilter: boolean;
  imageMessagingOnlyWithUrl: boolean;
  ephemeralCallsOnly: boolean;
  maxStoryHours: number;
  goldCrownPriceMonthly: number;
  autoFollowEnabled: boolean;
  allowComments: boolean;
  allowDirectMessages: boolean;
  galleryUploadAccess?: 'all' | 'vip_only';
  youtubeUrl?: string;
  telegramUrl?: string;
  whatsappUrl?: string;
  facebookUrl?: string;
  supportEmail?: string;
  updatedAt: any;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'celebration' | 'update';
  targetAudience: 'all' | 'verified' | 'gold_crown' | 'creators';
  active: boolean;
  createdAt: any;
  expiresAt?: any;
  createdBy: string;
}

export interface CountAdjustmentLog {
  id: string;
  targetUserId: string;
  targetUsername: string;
  field: 'followersCount' | 'followingCount' | 'postsCount' | 'totalLikesCount';
  beforeValue: number;
  newValue: number;
  reason: string;
  adminId: string;
  adminUsername: string;
  timestamp: any;
}

export interface PaymentGatewaySettings {
  bkashNumber: string;
  bkashType: string;
  nagadNumber: string;
  nagadType: string;
  rocketNumber: string;
  rocketType: string;
  priceMonthly: number;
  priceThreeMonths: number;
  priceYearly: number;
  priceLifetime: number;
  paymentInstructions: string;
  isActive: boolean;
  updatedAt: any;
  updatedBy: string;
}

export interface GoldCrownPurchaseRequest {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  photoURL: string;
  method: 'bkash' | 'nagad' | 'rocket';
  senderNumber: string;
  trxId: string;
  packageType: '1_month' | '3_months' | '1_year' | 'lifetime';
  packageName: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt: any;
  reviewedAt?: any;
  reviewedBy?: string;
}

export interface ShopOrder {
  id: string;
  buyerUid: string;
  buyerUsername: string;
  buyerName: string;
  buyerPhone: string;
  shippingAddress: string;
  paymentMethod: 'bkash' | 'nagad';
  senderNumber: string;
  trxId: string;
  totalAmount: number;
  currency: 'BDT' | 'USD';
  items: Array<{
    productId: string;
    title: string;
    price: number;
    currency: 'BDT' | 'USD';
    seller: string;
    sellerUid?: string;
    imageUrl?: string;
  }>;
  sellerUid: string;
  sellerIds: string[];
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';
  createdAt: any;
}

export interface ProfileVisitor {
  visitorId: string;
  username: string;
  displayName: string;
  photoURL?: string;
  isVerified?: boolean;
  hasGoldCrown?: boolean;
  visitedAt: any;
}

// ============================================================================
// Boost Marketplace Types
// ============================================================================
export type BoostServiceType = 'likes' | 'comments' | 'followers' | 'saves' | 'reposts';

export type BoostPaymentMethodKey = 'bkash' | 'nagad' | 'rocket';

export type BoostPaymentVerificationStatus =
  | 'Payment Verification Pending'
  | 'Payment Verified — Awaiting Fulfillment'
  | 'Payment Rejected'
  | 'Additional Info Requested'
  | 'Payment Refunded';

export type BoostFulfillmentStatus =
  | 'Pending'
  | 'In Progress'
  | 'Paused'
  | 'Partially Completed'
  | 'Completed'
  | 'Cancelled';

export interface BoostPaymentGatewayConfig {
  number: string;
  accountType: 'Personal' | 'Agent' | 'Merchant';
  instructions: string;
  enabled: boolean;
  visible: boolean;
}

export interface BoostPaymentSettings {
  methods: Record<BoostPaymentMethodKey, BoostPaymentGatewayConfig>;
  generalInstructions: string;
  updatedAt?: any;
  updatedBy?: string;
}

export interface BoostServicePackage {
  id: string;
  label?: string;
  description?: string;
  quantity: number;
  referencePrice: number; // Verified TikTok reference price for this package
  fixedPrice?: number; // Optional override price; otherwise referencePrice × discountMultiplier
  enabled: boolean;
}

export interface BoostServicePricingConfig {
  key: BoostServiceType;
  label: string;
  enabled: boolean;
  referencePricePerUnit: number; // Verified TikTok reference price per 1 unit
  customEnabled: boolean;
  customMin: number;
  customMax: number;
  packages: BoostServicePackage[];
}

export interface BoostPricingSettings {
  currency: 'BDT' | 'USD';
  discountMultiplier: number; // e.g., 0.50 = 50% of verified reference price
  allowMultipleServicesPerOrder: boolean;
  allowPromotionOnOtherUsersPosts: boolean;
  services: Record<BoostServiceType, BoostServicePricingConfig>;
  updatedAt?: any;
  updatedBy?: string;
}

export interface BoostOrderServiceItem {
  serviceType: BoostServiceType;
  label: string;
  packageId?: string | null;
  packageLabel?: string;
  isCustom: boolean;
  requestedQuantity: number;
  deliveredQuantity: number;
  remainingQuantity: number;
  unitReferencePrice: number;
  unitPrice: number;
  referenceTotal: number;
  subtotal: number;
  fulfillmentStatus: BoostFulfillmentStatus;
  adminNote?: string;
  updatedAt?: any;
}

export interface BoostOrderHistoryEntry {
  timestamp: string;
  actorId: string;
  actorUsername: string;
  actorRole: 'customer' | 'admin';
  action: string;
  note?: string;
}

export interface BoostOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerUsername: string;
  customerDisplayName: string;
  customerEmail?: string;
  customerPhotoURL?: string;
  targetPostId: string;
  targetPostOwnerId: string;
  targetPostOwnerUsername: string;
  targetPostMediaType: 'image' | 'video' | 'carousel';
  targetPostIsReel?: boolean;
  targetPostThumbnailUrl?: string;
  targetPostCaption?: string;
  services: BoostOrderServiceItem[];
  serviceTypes: BoostServiceType[];
  currency: 'BDT' | 'USD';
  discountMultiplierSnapshot: number;
  referenceTotalAmount: number;
  totalAmount: number;
  amountPaidReported: number;
  paymentMethod: BoostPaymentMethodKey;
  paymentDestinationNumber: string;
  paymentAccountType?: string;
  trxId: string;
  trxIdUpper: string;
  screenshotUrl: string;
  screenshotMediaId?: string;
  screenshotTelegramMessageId?: number;
  screenshotFileName?: string;
  screenshotMimeType?: string;
  screenshotFileSize?: number;
  paymentStatus: BoostPaymentVerificationStatus;
  fulfillmentStatus: BoostFulfillmentStatus;
  rejectionReason?: string;
  additionalInfoRequest?: string;
  customerResponseNote?: string;
  adminNotes?: string;
  refundNote?: string;
  verifiedByAdminId?: string;
  verifiedByAdminUsername?: string;
  verifiedAt?: any;
  history: BoostOrderHistoryEntry[];
  createdAt: any;
  updatedAt?: any;
}


