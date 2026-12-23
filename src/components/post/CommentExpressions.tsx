import React, { useId } from 'react';

export const STICKER_CATEGORIES = ['Trending', 'Moods', 'Love', 'Hype'] as const;
export type StickerCategory = (typeof STICKER_CATEGORIES)[number];

export interface StickerDefinition {
  id: string;
  title: string;
  tag: string;
  category: StickerCategory;
  keywords: string;
}

export const GIF_CATEGORIES = ['All', 'Funny', 'Love', 'Hype', 'Reactions'] as const;
export type GifCategory = (typeof GIF_CATEGORIES)[number];

export interface GifReactionDefinition {
  id: string;
  title: string;
  url: string;
  category: Exclude<GifCategory, 'All'>;
  keywords: string;
}

export const STICKER_ITEMS: StickerDefinition[] = [
  { id: 'lol_cry', title: 'LOL Tears', tag: '😂LOL😂', category: 'Trending', keywords: 'lol laugh cry funny haha' },
  { id: 'heart_eyes', title: 'In Love', tag: '😍LOVE😍', category: 'Trending', keywords: 'love heart eyes adore crush' },
  { id: 'shock_omg', title: 'OMG!!', tag: '😱OMG😱', category: 'Trending', keywords: 'omg shock wow surprised' },
  { id: 'cool_shades', title: 'Cool AF', tag: '😎COOL😎', category: 'Trending', keywords: 'cool shades boss swag' },
  { id: 'fire_lit', title: 'On Fire', tag: '🔥LIT🔥', category: 'Trending', keywords: 'fire lit flame hot amazing' },
  { id: 'applause_clap', title: 'Clap Clap', tag: '👏BRAVO👏', category: 'Trending', keywords: 'clap bravo applause gg' },
  { id: 'thumbs_up', title: 'Big Like', tag: '👍LIKE👍', category: 'Trending', keywords: 'like thumbs up good approve nice' },
  { id: 'star_struck', title: 'Star Struck', tag: '🤩WOW🤩', category: 'Moods', keywords: 'star amazed wow excited fans' },
  { id: 'pleading_cute', title: 'UwU Cute', tag: '🥺CUTE🥺', category: 'Moods', keywords: 'pleading cute uwu soft eyes' },
  { id: 'sad_cry', title: 'So Sad', tag: '😭CRY😭', category: 'Moods', keywords: 'sad cry tears broken mood' },
  { id: 'mind_explode', title: 'Mind Blown', tag: '🤯WHOA🤯', category: 'Moods', keywords: 'mind blown explode shock crazy' },
  { id: 'angel_bless', title: 'Blessed', tag: '😇BLESS😇', category: 'Moods', keywords: 'angel bless pure wholesome sweet' },
  { id: 'love_hug', title: 'Heart Hug', tag: '🤗HUG🤗', category: 'Love', keywords: 'hug heart love warm care' },
  { id: 'kiss_wink', title: 'Sending Kiss', tag: '😘KISS😘', category: 'Love', keywords: 'kiss wink flirt heart love' },
  { id: 'rose_bloom', title: 'Pink Rose', tag: '🌹ROSE🌹', category: 'Love', keywords: 'rose flower romantic gift beauty' },
  { id: 'crown_vip', title: 'VIP Royal', tag: '👑VIP👑', category: 'Hype', keywords: 'crown king queen vip royal legend' },
  { id: 'hundred_pct', title: '100% Real', tag: '💯REAL💯', category: 'Hype', keywords: '100 facts real true exact' },
  { id: 'salute_king', title: 'Respect', tag: '🫡SALUTE🫡', category: 'Hype', keywords: 'salute respect star king winner' },
  { id: 'diamond_slay', title: 'Slay Gem', tag: '💎SLAY💎', category: 'Hype', keywords: 'diamond gem crystal slay shine' },
  { id: 'party_popper', title: 'Celebrate!', tag: '🎉PARTY🎉', category: 'Hype', keywords: 'party celebrate confetti win yay' },
];

export const GIF_REACTION_ITEMS: GifReactionDefinition[] = [
  {
    id: 'lol',
    title: 'Laughing Out Loud',
    url: '/reactions/lol.gif',
    category: 'Funny',
    keywords: 'lol laugh haha funny crying laughing',
  },
  {
    id: 'love',
    title: 'Heart Eyes Love',
    url: '/reactions/love.gif',
    category: 'Love',
    keywords: 'love heart eyes cute adore crush',
  },
  {
    id: 'mindblown',
    title: 'Mind Blown',
    url: '/reactions/mindblown.gif',
    category: 'Reactions',
    keywords: 'mind blown shock whoa crazy explode',
  },
  {
    id: 'applause',
    title: 'Standing Ovation',
    url: '/reactions/applause.gif',
    category: 'Hype',
    keywords: 'clap applause bravo congrats win',
  },
  {
    id: 'cool',
    title: 'Too Cool',
    url: '/reactions/cool.gif',
    category: 'Reactions',
    keywords: 'cool sunglasses swag chill boss',
  },
  {
    id: 'fire',
    title: 'Pure Fire',
    url: '/reactions/fire.gif',
    category: 'Hype',
    keywords: 'fire lit flame hot amazing',
  },
  {
    id: 'omg',
    title: 'OMG Shocked',
    url: '/reactions/omg.gif',
    category: 'Reactions',
    keywords: 'omg wow shock surprised gasp',
  },
  {
    id: '100',
    title: '100% Facts',
    url: '/reactions/100.gif',
    category: 'Hype',
    keywords: '100 facts real true respect',
  },
  {
    id: 'hearts',
    title: 'Sending Hearts',
    url: '/reactions/hearts.gif',
    category: 'Love',
    keywords: 'hearts love pink floating romantic',
  },
  {
    id: 'party',
    title: 'Party Celebration',
    url: '/reactions/party.gif',
    category: 'Funny',
    keywords: 'party celebrate confetti yay hype',
  },
];

// Normalize legacy sticker IDs cleanly so existing comments always show crisp 3D art
const STICKER_ALIAS_MAP: Record<string, string> = {
  haha: 'lol_cry',
  love: 'heart_eyes',
  wow: 'shock_omg',
  vibe: 'cool_shades',
  fire: 'fire_lit',
  clap: 'applause_clap',
  rose: 'rose_bloom',
  crown: 'crown_vip',
  trophy: 'hundred_pct',
  salute: 'salute_king',
  diamond: 'diamond_slay',
  party: 'party_popper',
  gg: 'hundred_pct',
  rocket: 'party_popper',
  like: 'thumbs_up',
  sad: 'sad_cry',
};

export function resolveCanonicalStickerId(id: string): string {
  return STICKER_ALIAS_MAP[id] || id;
}

export const CommentStickerArtwork: React.FC<{
  id: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ id, size = 'sm', className = '' }) => {
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const canonicalId = resolveCanonicalStickerId(id);
  const dim =
    size === 'lg'
      ? 'w-22 h-22'
      : size === 'md'
      ? 'w-16 h-16'
      : 'w-14 h-14';
  const dropFilter = 'drop-shadow(0 3px 6px rgba(0,0,0,0.24))';
  const gid = (name: string) => `${uid}_${name}`;

  switch (canonicalId) {
    case 'lol_cry':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('faceGold1')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFF088" />
              <stop offset="55%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#EA580C" />
            </radialGradient>
            <linearGradient id={gid('tearBlue')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('faceGold1')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <ellipse cx="32" cy="21" rx="13" ry="5" fill="#FFFFFF" opacity="0.32" />
          <path d="M22 33c3-4 8-4 11 0M47 33c3-4 8-4 11 0" stroke="#451A03" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M23 44h34c0 12-7.6 19-17 19s-17-7-17-19z" fill="#451A03" />
          <path d="M26 44h28v3.8H26z" fill="#FFFFFF" />
          <path d="M30 55c3.2 3.5 6.8 5 10 5s6.8-1.5 10-5c-3.5-2.5-16.5-2.5-20 0z" fill="#FB7185" />
          <path d="M16 37c-6.5 1.5-9.5 7-5 11.5 4.2 3.5 9.5-1.5 5-11.5z" fill={`url(#${gid('tearBlue')})`} stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M64 37c6.5 1.5 9.5 7 5 11.5-4.2 3.5-9.5-1.5-5-11.5z" fill={`url(#${gid('tearBlue')})`} stroke="#FFFFFF" strokeWidth="2.2" />
        </svg>
      );

    case 'heart_eyes':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('faceGold2')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>
            <linearGradient id={gid('heartRed')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF4D79" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('faceGold2')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <ellipse cx="22" cy="45" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />
          <ellipse cx="58" cy="45" rx="5.5" ry="3.2" fill="#FB7185" opacity="0.55" />
          <path d="M27 38c-5.5-4.2-9-8.2-9-12a5.2 5.2 0 0 1 9-3.4A5.2 5.2 0 0 1 36 26c0 3.8-3.5 7.8-9 12z" fill={`url(#${gid('heartRed')})`} stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="M53 38c-5.5-4.2-9-8.2-9-12a5.2 5.2 0 0 1 9-3.4A5.2 5.2 0 0 1 62 26c0 3.8-3.5 7.8-9 12z" fill={`url(#${gid('heartRed')})`} stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="M26 48c3.5 9.5 10.5 13.5 14 13.5s10.5-4 14-13.5H26z" fill="#451A03" />
          <path d="M32 56c2.5 2.8 5.2 4 8 4s5.5-1.2 8-4c-2.5-2-13.5-2-16 0z" fill="#FB7185" />
        </svg>
      );

    case 'shock_omg':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <linearGradient id={gid('shock')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="60%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('shock')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <ellipse cx="29" cy="31" rx="6.5" ry="8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.2" />
          <circle cx="29" cy="32" r="2.8" fill="#0F172A" />
          <ellipse cx="51" cy="31" rx="6.5" ry="8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2.2" />
          <circle cx="51" cy="32" r="2.8" fill="#0F172A" />
          <ellipse cx="40" cy="54" rx="7.5" ry="10.5" fill="#1E293B" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M62 19c4 3.5 5 8 2 11-3 2-6-1-2-11z" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );

    case 'cool_shades':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('coolFace')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#EAB308" />
            </radialGradient>
            <linearGradient id={gid('lens')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="50%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#312E81" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('coolFace')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <path d="M13 30h54l-3 12c-1 5-6 8-12 8s-10-4-12-9c-2 5-6 9-12 9s-11-3-12-8l-3-12z" fill={`url(#${gid('lens')})`} stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M18 33l7 8M44 33l7 8" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
          <path d="M30 56c6 3.5 14 2.5 21-3" stroke="#451A03" strokeWidth="3.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'fire_lit':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <linearGradient id={gid('flameOuter')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FACC15" />
              <stop offset="45%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <path
            d="M42 8c5 12-5 17 2 26 4-3.5 6.5-8.5 6.5-13.5C59 28 65 38 65 48c0 13.8-11.2 24-25 24S15 61.8 15 48c0-11 6.8-21 16-27-1 6 2.5 11 6 13.5-3.5-10 0-19.5 5-26.5z"
            fill={`url(#${gid('flameOuter')})`}
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <path d="M40 34c5.5 7 10 12 10 19a10 10 0 0 1-20 0c0-6.5 4-11.5 10-19z" fill="#FEF08A" />
          <circle cx="34" cy="52" r="2.6" fill="#7C2D12" />
          <circle cx="46" cy="52" r="2.6" fill="#7C2D12" />
          <path d="M36 58c2.2 2.2 5.8 2.2 8 0" stroke="#7C2D12" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'applause_clap':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <circle cx="40" cy="40" r="30" fill="#FE2C55" stroke="#FFFFFF" strokeWidth="4.5" />
          <path d="M22 18l-4-6M40 14V7M58 18l4-6" stroke="#FEF08A" strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M27 56c-5-4-7-10-4-16l8-14c1.5-2.5 4.8-2 5.2.8l-3 10 8-12c1.8-2.5 5.4-1 4.6 2l-4.5 9.5 6.5-7.5c1.8-2 4.8-.2 3.8 2.4l-4.5 8.5 5-4.8c1.6-1.5 4 .4 2.8 2.4l-8.5 13.2c-4.2 5.5-11.5 6.2-16.4 1.5z"
            fill="#FDE047"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'thumbs_up':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <linearGradient id={gid('likeBlue')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('likeBlue')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <rect x="20" y="36" width="9" height="22" rx="3" fill="#FFFFFF" />
          <path
            d="M32 36l6-14c1.2-2.6 4.8-2 5 1.2l-.8 9.8h12.2c3 0 5.1 2.7 4.4 5.6l-3.2 13.4c-.6 2.4-2.7 4-5.2 4H32V36z"
            fill="#FEF08A"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'star_struck':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('starFace')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('starFace')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <polygon points="27,21 30,27 37,28 32,33 33,39 27,36 21,39 22,33 17,28 24,27" fill="#FE2C55" stroke="#FFFFFF" strokeWidth="1.6" />
          <polygon points="53,21 56,27 63,28 58,33 59,39 53,36 47,39 48,33 43,28 50,27" fill="#FE2C55" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M24 46c3.5 11 10.5 15 16 15s12.5-4 16-15H24z" fill="#451A03" />
          <path d="M27 46h26v3.5H27z" fill="#FFFFFF" />
        </svg>
      );

    case 'pleading_cute':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('cuteFace')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('cuteFace')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <path d="M20 27c3-3 7-4 11-2M60 27c-3-3-7-4-11-2" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <circle cx="29" cy="39" r="7.5" fill="#1E293B" />
          <circle cx="26.5" cy="36.5" r="2.8" fill="#FFFFFF" />
          <circle cx="31.5" cy="41.5" r="1.4" fill="#FFFFFF" />
          <circle cx="51" cy="39" r="7.5" fill="#1E293B" />
          <circle cx="48.5" cy="36.5" r="2.8" fill="#FFFFFF" />
          <circle cx="53.5" cy="41.5" r="1.4" fill="#FFFFFF" />
          <ellipse cx="19" cy="48" rx="5" ry="3" fill="#FB7185" opacity="0.6" />
          <ellipse cx="61" cy="48" rx="5" ry="3" fill="#FB7185" opacity="0.6" />
          <path d="M33 54c2.5 3.5 4.5 3.5 7 0 2.5 3.5 4.5 3.5 7 0" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'sad_cry':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <radialGradient id={gid('sadFace')} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#EAB308" />
            </radialGradient>
          </defs>
          <circle cx="40" cy="40" r="30" fill={`url(#${gid('sadFace')})`} stroke="#FFFFFF" strokeWidth="4.5" />
          <rect x="23" y="34" width="8" height="24" rx="4" fill="#38BDF8" opacity="0.85" />
          <rect x="49" y="34" width="8" height="24" rx="4" fill="#38BDF8" opacity="0.85" />
          <path d="M21 31c3.5 3 8 3 11.5 0M47.5 31c3.5 3 8 3 11.5 0" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M31 54c4-5 14-5 18 0" stroke="#451A03" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'mind_explode':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <path
            d="M18 33c-5-8 1-18 11-18 4-7 18-7 22 0 10 0 16 10 11 18H18z"
            fill="#F97316"
            stroke="#FFFFFF"
            strokeWidth="3.5"
          />
          <circle cx="27" cy="20" r="5" fill="#FDE047" />
          <circle cx="51" cy="19" r="5.5" fill="#FE2C55" />
          <circle cx="40" cy="14" r="6" fill="#22D3EE" />
          <path d="M16 40c0 16 10.7 28 24 28s24-12 24-28H16z" fill="#FACC15" stroke="#FFFFFF" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="30" cy="47" r="4.5" fill="#1E293B" />
          <circle cx="50" cy="47" r="4.5" fill="#1E293B" />
          <ellipse cx="40" cy="58" rx="5.5" ry="6.5" fill="#1E293B" />
        </svg>
      );

    case 'angel_bless':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <ellipse cx="40" cy="12" rx="22" ry="5.5" fill="none" stroke="#38BDF8" strokeWidth="4.2" />
          <circle cx="40" cy="44" r="27" fill="#FACC15" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M23 39c2.5-3.5 6.5-3.5 9 0M48 39c2.5-3.5 6.5-3.5 9 0" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M28 51c5 6 19 6 24 0" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <ellipse cx="22" cy="47" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.55" />
          <ellipse cx="58" cy="47" rx="4.5" ry="2.6" fill="#FB7185" opacity="0.55" />
        </svg>
      );

    case 'love_hug':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <linearGradient id={gid('pinkHeart')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF6B9D" />
              <stop offset="55%" stopColor="#FE2C55" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <path
            d="M40 68C19 54 9 40 9 26.5 9 17.5 16.2 10.5 25 10.5c5.8 0 11.2 3 15 7.8 3.8-4.8 9.2-7.8 15-7.8 8.8 0 16 7 16 16C71 40 61 54 40 68z"
            fill={`url(#${gid('pinkHeart')})`}
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <ellipse cx="26" cy="22" rx="7" ry="3.5" fill="#FFFFFF" opacity="0.35" transform="rotate(-25 26 22)" />
          <path d="M27 36c2-3 5-3 7 0M46 36c2-3 5-3 7 0" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M33 44c3.5 4.5 10.5 4.5 14 0" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'kiss_wink':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <circle cx="38" cy="41" r="28" fill="#FACC15" stroke="#FFFFFF" strokeWidth="4.5" />
          <path d="M24 35c2.5-3.5 6.5-3.5 9 0" stroke="#451A03" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <circle cx="48" cy="35" r="4" fill="#451A03" />
          <circle cx="46.8" cy="33.5" r="1.4" fill="#FFFFFF" />
          <path d="M37 46c4 0 5 3 2 4 3 1 2 4-2 4" stroke="#9A3412" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path
            d="M62 56c-5-3.8-8-7.4-8-10.8a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 3.4-3 7-8 10.8z"
            fill="#FE2C55"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
        </svg>
      );

    case 'rose_bloom':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <circle cx="40" cy="40" r="30" fill="#FFF1F2" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M40 42v24" stroke="#16A34A" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M40 55c-8 0-13-5-13-10 6.5 0 11.5 3.5 13 10zM40 51c8 0 13-5 13-10-6.5 0-11.5 3.5-13 10z" fill="#22C55E" />
          <path d="M25 27c0-9 6.5-15 15-15s15 6 15 15c0 10-6.5 17-15 17s-15-7-15-17z" fill="#E11D48" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M30 24c3-5 17-5 20 0-2 6-18 6-20 0z" fill="#FB7185" />
          <path d="M35 22c2-2 8-2 10 0-1 3-9 3-10 0z" fill="#FFE4EC" />
        </svg>
      );

    case 'crown_vip':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <defs>
            <linearGradient id={gid('goldCrown')} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#CA8A04" />
            </linearGradient>
          </defs>
          <path
            d="M11 55L15 22l16 14 9-22 9 22 16-14 4 33H11z"
            fill={`url(#${gid('goldCrown')})`}
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <rect x="13" y="54" width="54" height="10" rx="5" fill="#EAB308" stroke="#FFFFFF" strokeWidth="3.5" />
          <circle cx="40" cy="12" r="4" fill="#FEF08A" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="40" cy="43" r="4.5" fill="#FE2C55" />
          <circle cx="24" cy="45" r="3.2" fill="#22D3EE" />
          <circle cx="56" cy="45" r="3.2" fill="#22D3EE" />
        </svg>
      );

    case 'hundred_pct':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <rect x="8" y="12" width="64" height="56" rx="18" fill="#18181B" stroke="#FFFFFF" strokeWidth="4.2" />
          <text
            x="40"
            y="45"
            textAnchor="middle"
            fill="#FE2C55"
            fontSize="26"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="-1"
          >
            100
          </text>
          <path d="M18 52h44" stroke="#22D3EE" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M22 58h36" stroke="#FE2C55" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'salute_king':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <circle cx="40" cy="40" r="30" fill="#0F172A" stroke="#FFFFFF" strokeWidth="4.2" />
          <polygon
            points="40,14 47,29 63,31 51,42 54,58 40,50 26,58 29,42 17,31 33,29"
            fill="#FACC15"
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="39" r="6" fill="#FE2C55" />
        </svg>
      );

    case 'diamond_slay':
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <polygon
            points="22,16 58,16 71,34 40,68 9,34"
            fill="#06B6D4"
            stroke="#FFFFFF"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <polygon points="22,16 58,16 49,34 31,34" fill="#A5F3FC" />
          <polygon points="31,34 49,34 40,68" fill="#22D3EE" />
          <path d="M9 34h62" stroke="#ECFEFF" strokeWidth="2.5" />
        </svg>
      );

    case 'party_popper':
    default:
      return (
        <svg viewBox="0 0 80 80" className={`${dim} ${className} select-none`} style={{ filter: dropFilter }}>
          <circle cx="40" cy="40" r="30" fill="#6D28D9" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M20 59l12-27 15 15-27 12z" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2.8" strokeLinejoin="round" />
          <circle cx="52" cy="22" r="4" fill="#FE2C55" />
          <circle cx="60" cy="37" r="3.2" fill="#22D3EE" />
          <circle cx="35" cy="18" r="3.2" fill="#4ADE80" />
          <path d="M44 29c5-6 11-6 15-1" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      );
  }
};

export function getStickerSvgDataUrl(id: string): string {
  const canonical = resolveCanonicalStickerId(id);
  const bodyByType: Record<string, string> = {
    lol_cry:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><path d="M22 33c3-4 8-4 11 0M47 33c3-4 8-4 11 0" stroke="#451A03" stroke-width="3.5" stroke-linecap="round" fill="none"/><path d="M23 44h34c0 12-7.6 19-17 19s-17-7-17-19z" fill="#451A03"/><path d="M26 44h28v3.8H26z" fill="#FFF"/><path d="M30 55c3.2 3.5 6.8 5 10 5s6.8-1.5 10-5c-3.5-2.5-16.5-2.5-20 0z" fill="#FB7185"/><path d="M16 37c-6.5 1.5-9.5 7-5 11.5 4.2 3.5 9.5-1.5 5-11.5z" fill="#38BDF8" stroke="#FFF" stroke-width="2.2"/><path d="M64 37c6.5 1.5 9.5 7 5 11.5-4.2 3.5-9.5-1.5-5-11.5z" fill="#38BDF8" stroke="#FFF" stroke-width="2.2"/>',
    heart_eyes:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><path d="M27 38c-5.5-4.2-9-8.2-9-12a5.2 5.2 0 0 1 9-3.4A5.2 5.2 0 0 1 36 26c0 3.8-3.5 7.8-9 12z" fill="#E11D48" stroke="#FFF" stroke-width="1.8"/><path d="M53 38c-5.5-4.2-9-8.2-9-12a5.2 5.2 0 0 1 9-3.4A5.2 5.2 0 0 1 62 26c0 3.8-3.5 7.8-9 12z" fill="#E11D48" stroke="#FFF" stroke-width="1.8"/><path d="M26 48c3.5 9.5 10.5 13.5 14 13.5s10.5-4 14-13.5H26z" fill="#451A03"/>',
    shock_omg:
      '<circle cx="40" cy="40" r="30" fill="#F59E0B" stroke="#FFF" stroke-width="4.5"/><ellipse cx="29" cy="31" rx="6.5" ry="8" fill="#FFF" stroke="#1E293B" stroke-width="2.2"/><circle cx="29" cy="32" r="2.8" fill="#0F172A"/><ellipse cx="51" cy="31" rx="6.5" ry="8" fill="#FFF" stroke="#1E293B" stroke-width="2.2"/><circle cx="51" cy="32" r="2.8" fill="#0F172A"/><ellipse cx="40" cy="54" rx="7.5" ry="10.5" fill="#1E293B" stroke="#FFF" stroke-width="1.5"/>',
    cool_shades:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><path d="M13 30h54l-3 12c-1 5-6 8-12 8s-10-4-12-9c-2 5-6 9-12 9s-11-3-12-8l-3-12z" fill="#0F172A" stroke="#FFF" stroke-width="2.2"/><path d="M30 56c6 3.5 14 2.5 21-3" stroke="#451A03" stroke-width="3.8" stroke-linecap="round" fill="none"/>',
    fire_lit:
      '<path d="M42 8c5 12-5 17 2 26 4-3.5 6.5-8.5 6.5-13.5C59 28 65 38 65 48c0 13.8-11.2 24-25 24S15 61.8 15 48c0-11 6.8-21 16-27-1 6 2.5 11 6 13.5-3.5-10 0-19.5 5-26.5z" fill="#F97316" stroke="#FFF" stroke-width="4.2" stroke-linejoin="round"/><path d="M40 34c5.5 7 10 12 10 19a10 10 0 0 1-20 0c0-6.5 4-11.5 10-19z" fill="#FEF08A"/>',
    applause_clap:
      '<circle cx="40" cy="40" r="30" fill="#FE2C55" stroke="#FFF" stroke-width="4.5"/><path d="M27 56c-5-4-7-10-4-16l8-14c1.5-2.5 4.8-2 5.2.8l-3 10 8-12c1.8-2.5 5.4-1 4.6 2l-4.5 9.5 6.5-7.5c1.8-2 4.8-.2 3.8 2.4l-4.5 8.5 5-4.8c1.6-1.5 4 .4 2.8 2.4l-8.5 13.2c-4.2 5.5-11.5 6.2-16.4 1.5z" fill="#FDE047" stroke="#FFF" stroke-width="2.5" stroke-linejoin="round"/>',
    thumbs_up:
      '<circle cx="40" cy="40" r="30" fill="#2563EB" stroke="#FFF" stroke-width="4.5"/><rect x="20" y="36" width="9" height="22" rx="3" fill="#FFF"/><path d="M32 36l6-14c1.2-2.6 4.8-2 5 1.2l-.8 9.8h12.2c3 0 5.1 2.7 4.4 5.6l-3.2 13.4c-.6 2.4-2.7 4-5.2 4H32V36z" fill="#FEF08A" stroke="#FFF" stroke-width="2.2" stroke-linejoin="round"/>',
    star_struck:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><polygon points="27,21 30,27 37,28 32,33 33,39 27,36 21,39 22,33 17,28 24,27" fill="#FE2C55" stroke="#FFF" stroke-width="1.6"/><polygon points="53,21 56,27 63,28 58,33 59,39 53,36 47,39 48,33 43,28 50,27" fill="#FE2C55" stroke="#FFF" stroke-width="1.6"/><path d="M24 46c3.5 11 10.5 15 16 15s12.5-4 16-15H24z" fill="#451A03"/>',
    pleading_cute:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><circle cx="29" cy="39" r="7.5" fill="#1E293B"/><circle cx="26.5" cy="36.5" r="2.8" fill="#FFF"/><circle cx="51" cy="39" r="7.5" fill="#1E293B"/><circle cx="48.5" cy="36.5" r="2.8" fill="#FFF"/><path d="M33 54c2.5 3.5 4.5 3.5 7 0 2.5 3.5 4.5 3.5 7 0" stroke="#78350F" stroke-width="2.8" stroke-linecap="round" fill="none"/>',
    sad_cry:
      '<circle cx="40" cy="40" r="30" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><rect x="23" y="34" width="8" height="24" rx="4" fill="#38BDF8"/><rect x="49" y="34" width="8" height="24" rx="4" fill="#38BDF8"/><path d="M31 54c4-5 14-5 18 0" stroke="#451A03" stroke-width="3.5" stroke-linecap="round" fill="none"/>',
    mind_explode:
      '<path d="M18 33c-5-8 1-18 11-18 4-7 18-7 22 0 10 0 16 10 11 18H18z" fill="#F97316" stroke="#FFF" stroke-width="3.5"/><path d="M16 40c0 16 10.7 28 24 28s24-12 24-28H16z" fill="#FACC15" stroke="#FFF" stroke-width="4" stroke-linejoin="round"/><circle cx="30" cy="47" r="4.5" fill="#1E293B"/><circle cx="50" cy="47" r="4.5" fill="#1E293B"/><ellipse cx="40" cy="58" rx="5.5" ry="6.5" fill="#1E293B"/>',
    angel_bless:
      '<ellipse cx="40" cy="12" rx="22" ry="5.5" fill="none" stroke="#38BDF8" stroke-width="4.2"/><circle cx="40" cy="44" r="27" fill="#FACC15" stroke="#FFF" stroke-width="4.2"/><path d="M23 39c2.5-3.5 6.5-3.5 9 0M48 39c2.5-3.5 6.5-3.5 9 0" stroke="#451A03" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M28 51c5 6 19 6 24 0" stroke="#451A03" stroke-width="3.2" stroke-linecap="round" fill="none"/>',
    love_hug:
      '<path d="M40 68C19 54 9 40 9 26.5 9 17.5 16.2 10.5 25 10.5c5.8 0 11.2 3 15 7.8 3.8-4.8 9.2-7.8 15-7.8 8.8 0 16 7 16 16C71 40 61 54 40 68z" fill="#FE2C55" stroke="#FFF" stroke-width="4.5" stroke-linejoin="round"/><path d="M27 36c2-3 5-3 7 0M46 36c2-3 5-3 7 0M33 44c3.5 4.5 10.5 4.5 14 0" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none"/>',
    kiss_wink:
      '<circle cx="38" cy="41" r="28" fill="#FACC15" stroke="#FFF" stroke-width="4.5"/><path d="M24 35c2.5-3.5 6.5-3.5 9 0" stroke="#451A03" stroke-width="3.2" stroke-linecap="round" fill="none"/><circle cx="48" cy="35" r="4" fill="#451A03"/><path d="M62 56c-5-3.8-8-7.4-8-10.8a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 3.4-3 7-8 10.8z" fill="#FE2C55" stroke="#FFF" stroke-width="2.5"/>',
    rose_bloom:
      '<circle cx="40" cy="40" r="30" fill="#FFF1F2" stroke="#FFF" stroke-width="4.2"/><path d="M40 42v24" stroke="#16A34A" stroke-width="4.5" stroke-linecap="round"/><path d="M25 27c0-9 6.5-15 15-15s15 6 15 15c0 10-6.5 17-15 17s-15-7-15-17z" fill="#E11D48" stroke="#FFF" stroke-width="2"/>',
    crown_vip:
      '<path d="M11 55L15 22l16 14 9-22 9 22 16-14 4 33H11z" fill="#FACC15" stroke="#FFF" stroke-width="4" stroke-linejoin="round"/><rect x="13" y="54" width="54" height="10" rx="5" fill="#EAB308" stroke="#FFF" stroke-width="3.5"/>',
    hundred_pct:
      '<rect x="8" y="12" width="64" height="56" rx="18" fill="#18181B" stroke="#FFF" stroke-width="4.2"/><text x="40" y="45" text-anchor="middle" fill="#FE2C55" font-size="26" font-weight="900" font-family="sans-serif">100</text><path d="M18 52h44" stroke="#22D3EE" stroke-width="3.5" stroke-linecap="round"/>',
    salute_king:
      '<circle cx="40" cy="40" r="30" fill="#0F172A" stroke="#FFF" stroke-width="4.2"/><polygon points="40,14 47,29 63,31 51,42 54,58 40,50 26,58 29,42 17,31 33,29" fill="#FACC15" stroke="#FFF" stroke-width="2.5" stroke-linejoin="round"/>',
    diamond_slay:
      '<polygon points="22,16 58,16 71,34 40,68 9,34" fill="#06B6D4" stroke="#FFF" stroke-width="4.2" stroke-linejoin="round"/><polygon points="22,16 58,16 49,34 31,34" fill="#A5F3FC"/><path d="M9 34h62" stroke="#ECFEFF" stroke-width="2.5"/>',
    party_popper:
      '<circle cx="40" cy="40" r="30" fill="#6D28D9" stroke="#FFF" stroke-width="4.2"/><path d="M20 59l12-27 15 15-27 12z" fill="#FACC15" stroke="#FFF" stroke-width="2.8" stroke-linejoin="round"/><circle cx="52" cy="22" r="4" fill="#FE2C55"/><circle cx="60" cy="37" r="3.2" fill="#22D3EE"/>',
  };
  const body = bodyByType[canonical] || bodyByType.party_popper;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const AnimatedReactionGifCard: React.FC<{
  gif?: GifReactionDefinition;
  url?: string;
  title?: string;
  size?: 'sm' | 'lg';
}> = ({ gif, url, title, size = 'sm' }) => {
  const isLg = size === 'lg';
  const resolvedUrl = url || gif?.url || '/reactions/lol.gif';
  const resolvedTitle = title || gif?.title || 'Reaction GIF';

  return (
    <div
      className={`relative overflow-hidden bg-neutral-900 select-none ${
        isLg ? 'w-44 aspect-[4/3] rounded-2xl shadow-sm' : 'w-full aspect-[4/3] rounded-xl'
      }`}
    >
      <img
        src={resolvedUrl}
        alt={resolvedTitle}
        loading="lazy"
        className="w-full h-full object-cover"
      />
      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-[1px] rounded bg-black/60 backdrop-blur-xs text-[9px] font-black tracking-wider text-white/95 uppercase pointer-events-none">
        GIF
      </span>
    </div>
  );
};
