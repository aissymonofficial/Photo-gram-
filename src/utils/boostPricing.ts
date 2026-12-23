import type {
  BoostPaymentMethodKey,
  BoostPaymentSettings,
  BoostPricingSettings,
  BoostServicePricingConfig,
  BoostServiceType,
  BoostPaymentVerificationStatus,
  BoostFulfillmentStatus,
} from '../types';

export const BOOST_PAYMENT_METHODS: Array<{
  key: BoostPaymentMethodKey;
  label: string;
  labelBn: string;
  accentClass: string;
  borderClass: string;
  badgeClass: string;
}> = [
  {
    key: 'bkash',
    label: 'bKash',
    labelBn: 'বিকাশ (bKash)',
    accentClass: 'text-pink-600 dark:text-pink-400',
    borderClass: 'border-pink-500/30',
    badgeClass: 'bg-pink-500/15 text-pink-600 dark:text-pink-400',
  },
  {
    key: 'nagad',
    label: 'Nagad',
    labelBn: 'নগদ (Nagad)',
    accentClass: 'text-orange-600 dark:text-orange-400',
    borderClass: 'border-orange-500/30',
    badgeClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
  },
  {
    key: 'rocket',
    label: 'Rocket',
    labelBn: 'রকেট (Rocket)',
    accentClass: 'text-purple-600 dark:text-purple-400',
    borderClass: 'border-purple-500/30',
    badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-400',
  },
];

export const STANDARD_BOOST_PRESETS: Array<{
  quantity: number;
  label: string;
}> = [
  { quantity: 100, label: 'Starter' },
  { quantity: 5000, label: 'Growth' },
  { quantity: 10000, label: 'Pro' },
  { quantity: 50000, label: 'Scale' },
];

export function buildStandardPackages(serviceKey: BoostServiceType, referencePricePerUnit = 0) {
  return STANDARD_BOOST_PRESETS.map((preset) => ({
    id: `${serviceKey}_${preset.quantity}`,
    label: preset.label,
    quantity: preset.quantity,
    referencePrice: referencePricePerUnit > 0 ? roundMoney(referencePricePerUnit * preset.quantity) : 0,
    enabled: true,
  }));
}

export const BOOST_SERVICES_META: Array<{
  key: BoostServiceType;
  label: string;
  labelBn: string;
  unitLabel: string;
}> = [
  { key: 'likes', label: 'Likes', labelBn: 'লাইক (Likes)', unitLabel: 'likes' },
  { key: 'comments', label: 'Comments', labelBn: 'কমেন্ট (Comments)', unitLabel: 'comments' },
  { key: 'followers', label: 'Followers', labelBn: 'ফলোয়ার (Followers)', unitLabel: 'followers' },
  { key: 'saves', label: 'Saves', labelBn: 'সেভ (Saves)', unitLabel: 'saves' },
  { key: 'reposts', label: 'Reposts', labelBn: 'রিপোস্ট (Reposts)', unitLabel: 'reposts' },
];

// Never hardcode real payment numbers; Admin must enter and enable them.
export const DEFAULT_BOOST_PAYMENT_SETTINGS: BoostPaymentSettings = {
  methods: {
    bkash: {
      number: '',
      accountType: 'Personal',
      instructions: 'Send Money করুন এবং আপনার Transaction ID ও স্ক্রিনশট জমা দিন।',
      enabled: false,
      visible: true,
    },
    nagad: {
      number: '',
      accountType: 'Personal',
      instructions: 'Send Money করুন এবং আপনার Transaction ID ও স্ক্রিনশট জমা দিন।',
      enabled: false,
      visible: true,
    },
    rocket: {
      number: '',
      accountType: 'Personal',
      instructions: 'Send Money করুন এবং আপনার Transaction ID ও স্ক্রিনশট জমা দিন।',
      enabled: false,
      visible: true,
    },
  },
  generalInstructions:
    'সঠিক পরিমাণ টাকা পাঠিয়ে Transaction ID এবং পেমেন্ট স্ক্রিনশট আপলোড করুন। এডমিন যাচাই করার পর অর্ডার প্রসেস করা হবে।',
  updatedAt: null,
  updatedBy: '',
};

// Do NOT invent unverified TikTok prices — reference prices start at 0 until Admin configures verified rates.
export const DEFAULT_BOOST_PRICING_SETTINGS: BoostPricingSettings = {
  currency: 'BDT',
  discountMultiplier: 0.5, // Customer Price = Verified Reference Price × 0.50 (50% default)
  allowMultipleServicesPerOrder: true,
  allowPromotionOnOtherUsersPosts: false,
  services: {
    likes: {
      key: 'likes',
      label: 'Likes',
      enabled: true,
      referencePricePerUnit: 0,
      customEnabled: true,
      customMin: 1,
      customMax: 1000000000,
      packages: buildStandardPackages('likes', 0),
    },
    comments: {
      key: 'comments',
      label: 'Comments',
      enabled: true,
      referencePricePerUnit: 0,
      customEnabled: true,
      customMin: 1,
      customMax: 1000000000,
      packages: buildStandardPackages('comments', 0),
    },
    followers: {
      key: 'followers',
      label: 'Followers',
      enabled: true,
      referencePricePerUnit: 0,
      customEnabled: true,
      customMin: 1,
      customMax: 1000000000,
      packages: buildStandardPackages('followers', 0),
    },
    saves: {
      key: 'saves',
      label: 'Saves',
      enabled: true,
      referencePricePerUnit: 0,
      customEnabled: true,
      customMin: 1,
      customMax: 1000000000,
      packages: buildStandardPackages('saves', 0),
    },
    reposts: {
      key: 'reposts',
      label: 'Reposts',
      enabled: true,
      referencePricePerUnit: 0,
      customEnabled: true,
      customMin: 1,
      customMax: 1000000000,
      packages: buildStandardPackages('reposts', 0),
    },
  },
  updatedAt: null,
  updatedBy: '',
};

export function roundMoney(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100) / 100;
}

export function getCurrencySymbol(currency?: string): string {
  return currency === 'USD' ? '$' : '৳';
}

export function formatMoney(amount: number, currency: string = 'BDT'): string {
  const sym = getCurrencySymbol(currency);
  const rounded = roundMoney(amount);
  return `${sym}${rounded.toLocaleString(undefined, {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function mergeBoostPaymentSettings(raw?: Partial<BoostPaymentSettings> | null): BoostPaymentSettings {
  if (!raw) return DEFAULT_BOOST_PAYMENT_SETTINGS;
  return {
    methods: {
      bkash: {
        ...DEFAULT_BOOST_PAYMENT_SETTINGS.methods.bkash,
        ...(raw.methods?.bkash || {}),
      },
      nagad: {
        ...DEFAULT_BOOST_PAYMENT_SETTINGS.methods.nagad,
        ...(raw.methods?.nagad || {}),
      },
      rocket: {
        ...DEFAULT_BOOST_PAYMENT_SETTINGS.methods.rocket,
        ...(raw.methods?.rocket || {}),
      },
    },
    generalInstructions:
      typeof raw.generalInstructions === 'string'
        ? raw.generalInstructions
        : DEFAULT_BOOST_PAYMENT_SETTINGS.generalInstructions,
    updatedAt: raw.updatedAt ?? null,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
  };
}

export function mergeBoostPricingSettings(raw?: Partial<BoostPricingSettings> | null): BoostPricingSettings {
  if (!raw) return DEFAULT_BOOST_PRICING_SETTINGS;
  const multiplier = Number(raw.discountMultiplier);
  const safeMultiplier =
    Number.isFinite(multiplier) && multiplier > 0 && multiplier <= 2
      ? multiplier
      : DEFAULT_BOOST_PRICING_SETTINGS.discountMultiplier;

  const mergeService = (key: BoostServiceType): BoostServicePricingConfig => {
    const def = DEFAULT_BOOST_PRICING_SETTINGS.services[key];
    const inc = raw.services?.[key];
    if (!inc) return def;
    const safeCustomMin = Math.max(1, Math.floor(Number(inc.customMin) || def.customMin));
    const safeCustomMax = Math.max(safeCustomMin, Math.floor(Number(inc.customMax) || def.customMax));
    return {
      key,
      label: typeof inc.label === 'string' && inc.label.trim() ? inc.label.trim() : def.label,
      enabled: typeof inc.enabled === 'boolean' ? inc.enabled : def.enabled,
      referencePricePerUnit: Math.max(0, Number(inc.referencePricePerUnit) || 0),
      customEnabled: typeof inc.customEnabled === 'boolean' ? inc.customEnabled : def.customEnabled,
      customMin: safeCustomMin,
      customMax: safeCustomMax,
      packages: Array.isArray(inc.packages)
        ? inc.packages
            .filter((p) => p && typeof p.id === 'string' && Number(p.quantity) > 0)
            .map((p) => ({
              id: p.id,
              label: typeof p.label === 'string' && p.label.trim() ? p.label.trim() : undefined,
              description: typeof p.description === 'string' && p.description.trim() ? p.description.trim() : undefined,
              quantity: Math.max(1, Math.floor(Number(p.quantity) || 1)),
              referencePrice: Math.max(0, Number(p.referencePrice) || 0),
              fixedPrice:
                p.fixedPrice !== undefined && p.fixedPrice !== null && Number.isFinite(Number(p.fixedPrice)) && Number(p.fixedPrice) >= 0
                  ? roundMoney(Number(p.fixedPrice))
                  : undefined,
              enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
            }))
        : def.packages,
    };
  };

  return {
    currency: raw.currency === 'USD' ? 'USD' : 'BDT',
    discountMultiplier: safeMultiplier,
    allowMultipleServicesPerOrder:
      typeof raw.allowMultipleServicesPerOrder === 'boolean'
        ? raw.allowMultipleServicesPerOrder
        : true,
    allowPromotionOnOtherUsersPosts:
      typeof raw.allowPromotionOnOtherUsersPosts === 'boolean'
        ? raw.allowPromotionOnOtherUsersPosts
        : false,
    services: {
      likes: mergeService('likes'),
      comments: mergeService('comments'),
      followers: mergeService('followers'),
      saves: mergeService('saves'),
      reposts: mergeService('reposts'),
    },
    updatedAt: raw.updatedAt ?? null,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : '',
  };
}

export function getEnabledPaymentMethods(settings: BoostPaymentSettings) {
  return BOOST_PAYMENT_METHODS.filter((meta) => {
    const cfg = settings.methods?.[meta.key];
    return Boolean(cfg && cfg.enabled && cfg.visible && cfg.number.trim().length > 0);
  }).map((meta) => ({
    ...meta,
    config: settings.methods[meta.key],
  }));
}

export function calculatePackagePrice(
  referencePrice: number,
  discountMultiplier: number,
  fixedPrice?: number,
  fallbackUnitRefPrice?: number,
  quantity?: number
): { referenceTotal: number; customerTotal: number; unitCustomerPrice: number } {
  const safeMult =
    Number.isFinite(discountMultiplier) && discountMultiplier > 0 && discountMultiplier <= 2
      ? discountMultiplier
      : 0.5;
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const rawRef =
    referencePrice > 0
      ? referencePrice
      : fallbackUnitRefPrice && fallbackUnitRefPrice > 0
      ? fallbackUnitRefPrice * qty
      : 0;
  const referenceTotal = roundMoney(rawRef);
  const customerTotal =
    typeof fixedPrice === 'number' && Number.isFinite(fixedPrice) && fixedPrice >= 0
      ? roundMoney(fixedPrice)
      : roundMoney(referenceTotal * safeMult);
  const unitCustomerPrice = qty > 0 ? roundMoney((customerTotal / qty) * 100) / 100 : 0;
  return { referenceTotal, customerTotal, unitCustomerPrice };
}

export function calculateBoostServiceSelection(
  service: BoostServicePricingConfig,
  discountMultiplier: number,
  selection: { packageId?: string | null; customQuantity?: number | null }
): {
  valid: boolean;
  error?: string;
  quantity: number;
  unitReferencePrice: number;
  unitPrice: number;
  referenceTotal: number;
  totalPrice: number;
  packageId?: string;
  isCustom: boolean;
} {
  if (!service || !service.enabled) {
    return {
      valid: false,
      error: `${service?.label || 'Service'} বর্তমানে বন্ধ রয়েছে।`,
      quantity: 0,
      unitReferencePrice: 0,
      unitPrice: 0,
      referenceTotal: 0,
      totalPrice: 0,
      isCustom: false,
    };
  }

  if (selection.packageId) {
    const pkg = service.packages.find((p) => p.id === selection.packageId && p.enabled);
    if (!pkg) {
      return {
        valid: false,
        error: 'নির্বাচিত প্যাকেজটি আর সক্রিয় নেই।',
        quantity: 0,
        unitReferencePrice: 0,
        unitPrice: 0,
        referenceTotal: 0,
        totalPrice: 0,
        isCustom: false,
      };
    }
    const { referenceTotal, customerTotal } = calculatePackagePrice(
      pkg.referencePrice,
      discountMultiplier,
      pkg.fixedPrice,
      service.referencePricePerUnit,
      pkg.quantity
    );
    if (customerTotal <= 0) {
      return {
        valid: false,
        error: `${service.label} প্যাকেজের মূল্য এখনো এডমিন সেট করেননি।`,
        quantity: pkg.quantity,
        unitReferencePrice: 0,
        unitPrice: 0,
        referenceTotal,
        totalPrice: 0,
        packageId: pkg.id,
        isCustom: false,
      };
    }
    return {
      valid: true,
      quantity: pkg.quantity,
      unitReferencePrice: pkg.quantity > 0 ? referenceTotal / pkg.quantity : 0,
      unitPrice: pkg.quantity > 0 ? customerTotal / pkg.quantity : 0,
      referenceTotal,
      totalPrice: customerTotal,
      packageId: pkg.id,
      isCustom: false,
    };
  }

  if (!service.customEnabled) {
    return {
      valid: false,
      error: `${service.label}-এর জন্য কাস্টম পরিমাণ বর্তমানে বন্ধ রয়েছে।`,
      quantity: 0,
      unitReferencePrice: 0,
      unitPrice: 0,
      referenceTotal: 0,
      totalPrice: 0,
      isCustom: true,
    };
  }

  const qty = Math.floor(Number(selection.customQuantity) || 0);
  if (!Number.isFinite(qty) || qty < 1) {
    return {
      valid: false,
      error: `${service.label}-এর জন্য কমপক্ষে ১ বা তার বেশি পরিমাণ লিখুন।`,
      quantity: qty,
      unitReferencePrice: 0,
      unitPrice: 0,
      referenceTotal: 0,
      totalPrice: 0,
      isCustom: true,
    };
  }

  if (service.referencePricePerUnit <= 0) {
    return {
      valid: false,
      error: `${service.label}-এর কাস্টম ইউনিট মূল্য এখনো এডমিন সেট করেননি।`,
      quantity: qty,
      unitReferencePrice: 0,
      unitPrice: 0,
      referenceTotal: 0,
      totalPrice: 0,
      isCustom: true,
    };
  }

  const referenceTotal = roundMoney(qty * service.referencePricePerUnit);
  const totalPrice = roundMoney(referenceTotal * discountMultiplier);
  if (totalPrice <= 0) {
    return {
      valid: false,
      error: `${service.label}-এর মোট মূল্য ০ এর বেশি হতে হবে।`,
      quantity: qty,
      unitReferencePrice: service.referencePricePerUnit,
      unitPrice: 0,
      referenceTotal,
      totalPrice: 0,
      isCustom: true,
    };
  }

  return {
    valid: true,
    quantity: qty,
    unitReferencePrice: service.referencePricePerUnit,
    unitPrice: qty > 0 ? totalPrice / qty : 0,
    referenceTotal,
    totalPrice,
    isCustom: true,
  };
}

export function getMinimumBoostStartingPrice(pricing?: BoostPricingSettings | null): number | null {
  if (!pricing?.services) return null;
  let minPrice: number | null = null;
  for (const meta of BOOST_SERVICES_META) {
    const cfg = pricing.services[meta.key];
    if (!cfg || !cfg.enabled) continue;
    for (const pkg of cfg.packages || []) {
      if (!pkg.enabled) continue;
      const calc = calculatePackagePrice(
        pkg.referencePrice,
        pricing.discountMultiplier,
        pkg.fixedPrice,
        cfg.referencePricePerUnit,
        pkg.quantity
      );
      if (calc.customerTotal > 0 && (minPrice === null || calc.customerTotal < minPrice)) {
        minPrice = calc.customerTotal;
      }
    }
    if (cfg.customEnabled && cfg.referencePricePerUnit > 0) {
      const minCustom = roundMoney(cfg.customMin * cfg.referencePricePerUnit * pricing.discountMultiplier);
      if (minCustom > 0 && (minPrice === null || minCustom < minPrice)) {
        minPrice = minCustom;
      }
    }
  }
  return minPrice;
}

export function getPaymentStatusTone(status: BoostPaymentVerificationStatus): string {
  if (status === 'Payment Verified — Awaiting Fulfillment') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
  }
  if (status === 'Payment Rejected') {
    return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  }
  if (status === 'Payment Refunded') {
    return 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30';
  }
  if (status === 'Additional Info Requested') {
    return 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30';
  }
  return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
}

export function getFulfillmentStatusTone(status: BoostFulfillmentStatus): string {
  if (status === 'Completed') {
    return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
  }
  if (status === 'In Progress') {
    return 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30';
  }
  if (status === 'Paused') {
    return 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30';
  }
  if (status === 'Partially Completed') {
    return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
  }
  if (status === 'Cancelled') {
    return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  }
  return 'bg-neutral-500/15 text-neutral-600 dark:text-neutral-300 border-neutral-500/25';
}

export function deriveOverallFulfillmentStatus(statuses: BoostFulfillmentStatus[]): BoostFulfillmentStatus {
  if (statuses.length === 0) return 'Pending';
  if (statuses.every((s) => s === 'Completed')) return 'Completed';
  if (statuses.every((s) => s === 'Cancelled')) return 'Cancelled';
  if (statuses.every((s) => s === 'Pending')) return 'Pending';
  if (statuses.every((s) => s === 'Paused')) return 'Paused';
  if (statuses.some((s) => s === 'Completed' || s === 'Partially Completed')) {
    return 'Partially Completed';
  }
  if (statuses.some((s) => s === 'In Progress')) return 'In Progress';
  if (statuses.some((s) => s === 'Paused')) return 'Paused';
  return 'Pending';
}

export function normalizeTrxId(trxId: string): string {
  return String(trxId || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidNormalizedTrxId(trxIdUpper: string): boolean {
  return /^[A-Z0-9_-]{4,64}$/.test(trxIdUpper);
}
