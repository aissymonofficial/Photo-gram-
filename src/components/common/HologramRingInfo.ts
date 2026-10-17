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
  {
    id: 'royal_amethyst_crown',
    tier: 6,
    nameBn: 'রয়্যাল অ্যামিথিস্ট ইম্পেরিয়াল',
    nameEn: 'Royal Amethyst Sovereign',
    subtitleBn: 'রাজকীয় বেগুনি ও খাঁটি স্বর্ণের অরবিটাল ক্রাউন',
    descriptionBn: 'ইম্পেরিয়াল ডিপ অ্যামিথিস্ট ভায়োলেট ও খাঁটি ২৪ ক্যারেট গোল্ড ডাস্ট, ক্রিস্টাল কাটের মুকুট দ্যুতি ও ঘূর্ণায়মান ভেলভেট-গোল্ড প্লাজমা রিং।',
    badgeEmoji: '👑',
    badgeText: 'Tier 6 • Amethyst Sovereign',
    tagClass: 'bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-400 dark:border-purple-600',
    themeColor: '#9333ea',
  },
  {
    id: 'crimson_phoenix_fire',
    tier: 7,
    nameBn: 'ফিনিক্স ক্রিপ্টনিক রুবি',
    nameEn: 'Crimson Phoenix Eternal Fire',
    subtitleBn: 'জ্বলন্ত রুবি রেড, গলিত লাভা গোল্ড ও ফিনিক্স ডানা',
    descriptionBn: 'কিংবদন্তি ফিনিক্স পাখির জ্বলন্ত রক্তের লাল রুবি ও লিকুইড গলিত স্বর্ণের অগ্নিশিখা, হাইপার-স্পিড লাভারশ্মি এবং ডাইনামিক সোলার ফ্লেয়ার।',
    badgeEmoji: '🔥',
    badgeText: 'Tier 7 • Phoenix Fire',
    tagClass: 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-600',
    themeColor: '#e11d48',
  },
  {
    id: 'sapphire_chronos_abyss',
    tier: 8,
    nameBn: 'স্যাফায়ার ক্রোনো অ্যাবিস',
    nameEn: 'Sapphire Chronos Abyss',
    subtitleBn: 'মহাসাগরের নীল নীলকান্তমণি ও সাইবার সায়ান বজ্রঝড়',
    descriptionBn: 'গভীর মহাসমুদ্রের রয়েল ব্লু স্যাফায়ার ও টাইটানিয়াম সায়ান বজ্রঝড়, সময়-বাঁকানো কসমিক ওয়েভ ও আল্ট্রা-ব্রাইট ইলেকট্রিক ডাইমন্ড অরবিট।',
    badgeEmoji: '🌊',
    badgeText: 'Tier 8 • Chronos Sapphire',
    tagClass: 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-400 dark:border-blue-600',
    themeColor: '#2563eb',
  },
  {
    id: 'obsidian_black_gold',
    tier: 9,
    nameBn: 'ব্ল্যাক অবসিডিয়ান গোল্ডেন এম্পায়ার',
    nameEn: 'Obsidian Golden Empire',
    subtitleBn: 'মহিমান্বিত কৃষ্ণ অবসিডিয়ান ও ২৪ ক্যারেট লিকুইড গোল্ড',
    descriptionBn: 'আল্ট্রা-লাক্সারি ব্ল্যাক অবসিডিয়ান পাথরের রহস্যময় কৃষ্ণ গহ্বর ও উজ্জ্বল খাঁটি ২৪ ক্যারেট গলিত সোনার লেজার রিং, রয়্যাল গোল্ডেন শ্যাম্পেন ডাইমন্ড স্পার্কল।',
    badgeEmoji: '🖤',
    badgeText: 'Tier 9 • Obsidian Empire',
    tagClass: 'bg-amber-950 text-amber-300 border-amber-500/60 shadow-xs',
    themeColor: '#d97706',
  },
  {
    id: 'celestial_god_prism',
    tier: 10,
    nameBn: 'সুপ্রিম কসমিক গডহেড ইনফিনিটি',
    nameEn: 'Supreme Celestial Godhead Spectrum',
    subtitleBn: 'সমস্ত কসমিক শক্তির মিলন, স্বর্গীয় শুভ্র আলো ও পূর্ণ মহাজাগতিক রেইনবো অরা',
    descriptionBn: 'সর্বকালের সর্বোচ্চ ঈশ্বরীয় স্তরের মুকুট—স্বর্গীয় শুভ্র জ্যোতি, সম্পূর্ণ মহাজাগতিক রেইনবো প্রিজম এবং কোয়ান্টাম স্পিড নক্ষত্রপুঞ্জের চিরন্তন ঘূর্ণন।',
    badgeEmoji: '🌟',
    badgeText: 'Tier 10 • Godhead Infinity',
    tagClass: 'bg-gradient-to-r from-amber-400 via-rose-400 via-violet-400 to-cyan-400 text-black font-black border-white/60 shadow-md',
    themeColor: '#f43f5e',
  },
];

export const getHologramRingInfo = (styleId?: string): HologramTierConfig => {
  const found = HOLOGRAM_RING_STYLES.find(s => s.id === styleId);
  return found || HOLOGRAM_RING_STYLES[0];
};
