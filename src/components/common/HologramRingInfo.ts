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
    nameBn: 'ক্রিস্টাল আইস সিলভার উইংস',
    nameEn: 'Crystal Ice Silver Wings Crown',
    subtitleBn: 'আইস-ক্রিস্টাল ডানা, ডায়মন্ড ক্রাউন ও সিলভার রিবন',
    descriptionBn: 'থ্রিডি ব্রাশড সিলভার রিং, দুই পাশে আইস-ব্লু ক্রিস্টাল ডানা, শীর্ষে ডায়মন্ড ক্রাউন, নিচে সিল্ক রিবন ও হীরার ক্লাস্প।',
    badgeEmoji: '❄️',
    badgeText: 'Level 1 • Crystal Wings',
    tagClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-700',
    themeColor: '#60a5fa',
  },
  {
    id: 'solar_flare',
    tier: 2,
    nameBn: 'ইম্পেরিয়াল সানবার্স্ট গোল্ড',
    nameEn: 'Imperial Sunburst Gold Laurel',
    subtitleBn: '১৮-রশ্মি সানবার্স্ট, লরেল মালা ও গোল্ডেন রিবন',
    descriptionBn: 'খাঁটি স্বর্ণ ও ব্রোঞ্জ বেজেল, চারপাশে ১৮টি সূর্যরশ্মি খোদাই, লরেল পাতা, ৫-শৃঙ্গ সূর্য-মুকুট এবং রয়্যাল রিবন।',
    badgeEmoji: '☀️',
    badgeText: 'Level 2 • Sunburst Gold',
    tagClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700',
    themeColor: '#f59e0b',
  },
  {
    id: 'cosmic_nebula',
    tier: 3,
    nameBn: 'অ্যামিথিস্ট হ্যালো ও স্টার উইংস',
    nameEn: 'Amethyst Cosmic Halo & Star Wings',
    subtitleBn: 'বেগুনি ডানা, ভাসমান হ্যালো ও ঝুলন্ত স্টার-চার্ম',
    descriptionBn: 'থ্রিডি অ্যামিথিস্ট-স্বর্ণের রিং, উজ্জ্বল বেগুনি ডানা, শীর্ষে ভাসমান হ্যালো ও ক্রাউন এবং পাশে ঝুলন্ত স্বর্ণের তারা-চার্ম।',
    badgeEmoji: '🔮',
    badgeText: 'Level 3 • Amethyst Halo',
    tagClass: 'bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 border-purple-300 dark:border-purple-700',
    themeColor: '#a855f7',
  },
  {
    id: 'emerald_matrix',
    tier: 4,
    nameBn: 'এমেরাল্ড লরেল উইংস ক্রাউন',
    nameEn: 'Emerald Forest & Gold Laurel Wings',
    subtitleBn: 'পান্না ক্রিস্টাল ডানা, স্বর্ণ-লরেল ও ৩-রত্ন ক্রাউন',
    descriptionBn: 'উজ্জ্বল পান্না রঙের ডানা, খোদাই করা স্বর্ণের লরেল পাতা, শীর্ষে তিন পান্নার মুকুট, সবুজ সিল্ক রিবন ও এমেরাল্ড জেম।',
    badgeEmoji: '🌿',
    badgeText: 'Level 4 • Emerald Wings',
    tagClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-700',
    themeColor: '#10b981',
  },
  {
    id: 'divine_prism',
    tier: 5,
    nameBn: 'রোজ গোল্ড হার্ট টিয়ারা উইংস',
    nameEn: 'Rose Quartz Heart Tiara & Wings',
    subtitleBn: 'রোজ-গোল্ড ডানা, হার্ট টিয়ারা ও পিংক রিবন',
    descriptionBn: 'কোমল রোজ-গোল্ড রিং, গোলাপি অ্যাঞ্জেল ডানা, দুই পাশে হার্ট-রুবি মেডালিয়ন, ভাসমান মিনি হার্টসহ টিয়ারা ও পিংক রিবন।',
    badgeEmoji: '💖',
    badgeText: 'Level 5 • Heart Tiara',
    tagClass: 'bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400 border-pink-300 dark:border-pink-700',
    themeColor: '#ec4899',
  },
  {
    id: 'royal_amethyst_crown',
    tier: 6,
    nameBn: 'বারোক ভেলভেট সভরেন ক্রাউন',
    nameEn: 'Baroque 24K Sovereign Crown',
    subtitleBn: 'বারোক ২৪কে স্বর্ণ-অলংকার ও সভরেন গম্বুজ ক্রাউন',
    descriptionBn: '২৪ ক্যারেট খোদাই করা বারোক ডানা-অলংকার, রাজকীয় ভেলভেট গম্বুজ মুকুট এবং নিচে ফ্লুর-ডি-লিস সিল।',
    badgeEmoji: '👑',
    badgeText: 'Level 6 • Sovereign Crown',
    tagClass: 'bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-400 dark:border-purple-600',
    themeColor: '#9333ea',
  },
  {
    id: 'crimson_phoenix_fire',
    tier: 7,
    nameBn: 'ক্রিমসন ফিনিক্স অগ্নি-উইংস',
    nameEn: 'Crimson Ruby & Phoenix Wings',
    subtitleBn: 'রুবি-স্বর্ণের ফিনিক্স ডানা, গম্বুজ মুকুট ও লাল রিবন',
    descriptionBn: 'দপদপে লাল রুবি ও স্বর্ণের ছড়ানো ফিনিক্স ডানা, রাজকীয় রুবি-ক্রাউন, উড়ন্ত ক্রিমসন রিবন ও মাঝখানে রুবি জেম।',
    badgeEmoji: '🔥',
    badgeText: 'Level 7 • Phoenix Wings',
    tagClass: 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-600',
    themeColor: '#e11d48',
  },
  {
    id: 'sapphire_chronos_abyss',
    tier: 8,
    nameBn: 'রয়্যাল স্যাফায়ার গোল্ড উইংস',
    nameEn: 'Royal Sapphire & 24K Archangel Wings',
    subtitleBn: '২৪কে স্বর্ণের ডানা, নীলকান্তমণি মুকুট ও রিবন',
    descriptionBn: 'বহু-স্তরের ২৪কে স্বর্ণ ও স্যাফায়ার পালকের ডানা, লরেল লতা, ৩-রত্ন রাজমুকুট, গাঢ় নীল রিবন ও স্যাফায়ার হীরা।',
    badgeEmoji: '💙',
    badgeText: 'Level 8 • Royal Sapphire',
    tagClass: 'bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-400 dark:border-blue-600',
    themeColor: '#2563eb',
  },
  {
    id: 'obsidian_black_gold',
    tier: 9,
    nameBn: 'অবসিডিয়ান এম্পেরর ২৪কে',
    nameEn: 'Obsidian Emperor & 24K Armor',
    subtitleBn: 'কৃষ্ণ অবসিডিয়ান ডানা, ৭-শৃঙ্গ এম্পেরর ক্রাউন ও ২৪কে স্বর্ণ',
    descriptionBn: 'অতিবিরল ব্ল্যাক অবসিডিয়ান আর্মার্ড কলার, খাঁটি ২৪কে সোনার নকশাদার ডানা, ৭-শৃঙ্গ এম্পেরর ক্রাউন ও অবসিডিয়ান-গোল্ড সিল।',
    badgeEmoji: '🦅',
    badgeText: 'Level 9 • Obsidian Emperor',
    tagClass: 'bg-amber-950 text-amber-300 border-amber-500/60 shadow-xs',
    themeColor: '#d97706',
  },
  {
    id: 'celestial_god_prism',
    tier: 10,
    nameBn: 'সুপ্রিম আল্ট্রা VIP আর্কন',
    nameEn: 'Supreme Ultra VIP Sovereign',
    subtitleBn: 'ডুয়াল রিং, প্রিজম ফিনিক্স-অ্যাঞ্জেল উইংস ও এম্পেরর ক্রাউন',
    descriptionBn: 'সর্বোচ্চ লেভেলের এক্সক্লুসিভ আল্ট্রা VIP ফ্রেম—ডাবল রিং, দ্বৈত-স্তরের প্রিজম ও ২৪কে ডানা, ডাবল স্টার-হ্যালো এবং সুপ্রিম ক্রাউন।',
    badgeEmoji: '🏆',
    badgeText: 'Level 10 • Ultra VIP',
    tagClass: 'bg-gradient-to-r from-amber-400 via-rose-400 to-cyan-400 text-black font-black border-white/60 shadow-md',
    themeColor: '#f43f5e',
  },
];

export const getHologramRingInfo = (styleId?: string): HologramTierConfig => {
  const found = HOLOGRAM_RING_STYLES.find(s => s.id === styleId);
  return found || HOLOGRAM_RING_STYLES[0];
};

export const getVipLevelByStyleOrNumber = (styleOrLevel?: string | number): HologramTierConfig => {
  if (typeof styleOrLevel === 'number') {
    const foundByTier = HOLOGRAM_RING_STYLES.find(s => s.tier === styleOrLevel);
    if (foundByTier) return foundByTier;
    if (styleOrLevel > HOLOGRAM_RING_STYLES.length) {
      const supreme = HOLOGRAM_RING_STYLES[HOLOGRAM_RING_STYLES.length - 1];
      return {
        ...supreme,
        tier: styleOrLevel,
        nameBn: `সুপ্রিম আল্ট্রা VIP লেভেল ${styleOrLevel}`,
        nameEn: `Supreme Ultra VIP Level ${styleOrLevel}`,
        badgeText: `Level ${styleOrLevel} • Mythic VIP`,
      };
    }
  }
  return getHologramRingInfo(typeof styleOrLevel === 'string' ? styleOrLevel : undefined);
};
