import { HologramRingStyle } from '../../types';

export interface HologramTierConfig {
  id: HologramRingStyle;
  tier: number;
  nameBn: string;
  nameEn: string;
  subtitleBn: string;
  descriptionBn: string;
  badgeEmoji: string;
  badgeText: string;
  tagClass: string;
  themeColor: string;
}

export const HOLOGRAM_RING_STYLES: HologramTierConfig[] = [
  {
    id: 'silver_celestial',
    tier: 1,
    nameBn: 'সিলভার সেলেস্টিয়াল',
    nameEn: 'Silver Celestial Holo',
    subtitleBn: 'অরিজিনাল রূপালী হোলোগ্রাফিক স্ট্রিমিং ও স্টারলাইট গ্লো',
    descriptionBn: 'ক্লাসিক রূপালী লিকুইড হোলোগ্রাম রিফ্লেকশন, সফট ফ্লিকারিং স্টারস্পার্কলস ও মসৃণ ঘূর্ণায়মান কসমিক রিং।',
    badgeEmoji: '✨',
    badgeText: 'Tier 1 • Celestial',
    tagClass: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
    themeColor: '#e2e8f0',
  },
  {
    id: 'solar_flare',
    tier: 2,
    nameBn: 'সোলার ফ্লেয়ার হাইপার-গোল্ড',
    nameEn: 'Solar Flare Hyper-Gold',
    subtitleBn: 'সূর্যের তীব্র গোল্ডেন ও অ্যাম্বার প্লাজমা রশ্মি',
    descriptionBn: 'উন্নত ডাইনামিক গোল্ডেন প্লাজমা অরবিটাল ওয়েভ, ফায়ার পার্টিকেলস ও সূর্যের তীব্র দীপ্তিময় এম্বার রশ্মি।',
    badgeEmoji: '🔥',
    badgeText: 'Tier 2 • Solar Flare',
    tagClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700',
    themeColor: '#f59e0b',
  },
  {
    id: 'cosmic_nebula',
    tier: 3,
    nameBn: 'কসমিক নেবুলা পালসার',
    nameEn: 'Cosmic Nebula Pulsar',
    subtitleBn: 'ডিপ ভায়োলেট ও সাইবার সায়ান গ্যালাক্সি পালসেশন',
    descriptionBn: 'মহাজাগতিক নেবুলার আল্ট্রাভায়োলেট ও ইলেকট্রিক সায়ান কালার শিফটিং আলো, ডাবল-লেয়ার পালসিং পালসার রিং।',
    badgeEmoji: '🌌',
    badgeText: 'Tier 3 • Cosmic Nebula',
    tagClass: 'bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 border-purple-300 dark:border-purple-700',
    themeColor: '#8b5cf6',
  },
  {
    id: 'emerald_matrix',
    tier: 4,
    nameBn: 'সাইবার ম্যাট্রিক্স ড্রাগন জেড',
    nameEn: 'Cyber Matrix Dragon Jade',
    subtitleBn: 'ড্রাগন জেড পান্না ও নিওন সাইবার গ্রিড রিফ্লেক্স',
    descriptionBn: 'ভবিষ্যতের সাইবার টেকনোলজি ও পান্না-সবুজ জেড স্টোন ভাইব্রেশন, নিয়ন হেক্সাটন ওয়েভ এবং রিয়েল-টাইম ড্রাগন অরা।',
    badgeEmoji: '🐉',
    badgeText: 'Tier 4 • Dragon Jade',
    tagClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700',
    themeColor: '#10b981',
  },
  {
    id: 'divine_prism',
    tier: 5,
    nameBn: 'ডিভাইন ইনফিনিটি প্রিজম',
    nameEn: 'Supreme Divine Infinity Prism',
    subtitleBn: 'সর্বোচ্চ হীরক দ্যুতি, রেইনবো অরোরা ও ইনফিনিট স্পার্কল',
    descriptionBn: 'সর্বোচ্চ স্তরের ডাইমন্ড প্রিজম্যাটিক রিফ্র্যাকশন, মাল্টি-কালার রেইনবো অরোরা ও ইনফিনিট স্পিড পার্টিকেল অর্বিট।',
    badgeEmoji: '💎',
    badgeText: 'Tier 5 • Supreme Divine',
    tagClass: 'bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-cyan-500/10 text-pink-600 dark:text-pink-300 border-pink-400/40',
    themeColor: '#ec4899',
  },
];

export const getHologramRingInfo = (styleId?: string): HologramTierConfig => {
  const found = HOLOGRAM_RING_STYLES.find(s => s.id === styleId);
  return found || HOLOGRAM_RING_STYLES[0];
};
