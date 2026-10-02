import { 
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
  GoldCrownPurchaseRequest 
} from '../types';

export const INITIAL_ADMIN_USERS: AdminUser[] = [];

export const INITIAL_AUTO_FOLLOW_CONFIG: AutoFollowConfig = {
  enabled: true,
  adminUserIds: [],
  followLockedUserIds: [],
  applyToNewUsers: true,
  preventUnfollow: true,
  updatedAt: new Date('2025-01-01T00:00:00Z'),
  updatedBy: 'SYSTEM_ROOT',
};

export const INITIAL_PLATFORM_SETTINGS: PlatformSettings = {
  maintenanceMode: false,
  userRegistrationOpen: true,
  requireEmailVerification: false,
  defaultTheme: 'dark',
  sensitiveContentFilter: true,
  imageMessagingOnlyWithUrl: true,
  ephemeralCallsOnly: true,
  maxStoryHours: 24,
  goldCrownPriceMonthly: 4.99,
  autoFollowEnabled: true,
  allowComments: true,
  allowDirectMessages: true,
  galleryUploadAccess: 'all',
  youtubeUrl: 'https://youtube.com/@AiSSYMON',
  telegramUrl: 'https://t.me/AiSSYMON_Official',
  whatsappUrl: 'https://wa.me/8801700000000',
  facebookUrl: 'https://facebook.com/AiSSYMON',
  supportEmail: 'support@aissymon.com',
  updatedAt: new Date(),
};

export const INITIAL_REPORTS: ReportItem[] = [];

export const INITIAL_VERIFICATION_REQUESTS: VerificationRequest[] = [];

export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

export const INITIAL_MODERATION_ACTIONS: ModerationAction[] = [];

export const INITIAL_ANNOUNCEMENTS: AnnouncementItem[] = [];

export const INITIAL_PAYMENT_GATEWAY_SETTINGS: PaymentGatewaySettings = {
  bkashNumber: '01700000000',
  bkashType: 'Personal (Send Money)',
  nagadNumber: '01800000000',
  nagadType: 'Personal (Send Money)',
  rocketNumber: '01900000000-8',
  rocketType: 'Personal',
  priceMonthly: 199,
  priceThreeMonths: 499,
  priceYearly: 999,
  priceLifetime: 1999,
  paymentInstructions: '১. আপনার বিকাশ/নগদ অ্যাপে যান এবং "Send Money" বা "Payment" সিলেক্ট করুন।\n২. উপরের নাম্বারে প্যাকেজ অনুযায়ী টাকা পাঠান।\n৩. পেমেন্ট সফল হওয়ার পর ফিরতি SMS থেকে প্রাপ্ত TrxID (Transaction ID) এবং প্রেরক নাম্বারটি নিচে লিখে সাবমিট করুন।\n৪. অ্যাডমিন ভেরিফাই করে অল্প সময়ের মধ্যে আপনার একাউন্টে Gold Crown VIP সক্রিয় করে দিবে।',
  isActive: true,
  updatedAt: new Date(),
  updatedBy: 'system',
};

export const INITIAL_GOLD_CROWN_REQUESTS: GoldCrownPurchaseRequest[] = [];
