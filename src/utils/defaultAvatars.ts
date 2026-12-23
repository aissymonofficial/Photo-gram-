const svgToDataUri = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, ' ').trim())}`;

const createAvatarSvg = (bgA: string, bgB: string, accent: string, hair: string, shirt: string) =>
  svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgA}" />
          <stop offset="100%" stop-color="${bgB}" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="60" fill="url(#bg)" />
      <circle cx="96" cy="24" r="14" fill="${accent}" opacity="0.22" />
      <path d="M22 120 C24 89 40 77 60 77 C80 77 96 89 98 120 Z" fill="${shirt}" />
      <circle cx="60" cy="48" r="22" fill="${hair}" />
      <circle cx="60" cy="51" r="18" fill="#F6D5B8" />
      <path d="M41 47 C43 32 77 32 79 47 C72 40 48 40 41 47 Z" fill="${hair}" />
      <circle cx="53.5" cy="52" r="2" fill="#1F2937" />
      <circle cx="66.5" cy="52" r="2" fill="#1F2937" />
      <path d="M54 60 Q60 65 66 60" stroke="#A65E46" stroke-width="2.2" fill="none" stroke-linecap="round" />
    </svg>
  `);

export const DEFAULT_AVATAR_PRESETS: string[] = [
  createAvatarSvg('#1E293B', '#0F172A', '#38BDF8', '#111827', '#3B82F6'),
  createAvatarSvg('#4C1D95', '#831843', '#F472B6', '#312E81', '#EC4899'),
  createAvatarSvg('#065F46', '#0F766E', '#34D399', '#1F2937', '#10B981'),
  createAvatarSvg('#7C2D12', '#9A3412', '#FBBF24', '#292524', '#F59E0B'),
  createAvatarSvg('#1D4ED8', '#312E81', '#A78BFA', '#18181B', '#6366F1'),
  createAvatarSvg('#374151', '#111827', '#94A3B8', '#09090B', '#475569'),
];

export const DEFAULT_AVATAR_URL = DEFAULT_AVATAR_PRESETS[0];

export const getDefaultAvatar = (seed?: string): string => {
  if (!seed) return DEFAULT_AVATAR_URL;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return DEFAULT_AVATAR_PRESETS[hash % DEFAULT_AVATAR_PRESETS.length];
};

const createProductArtwork = (bgA: string, bgB: string, badge: string, iconSvg: string) =>
  svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
      <defs>
        <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bgA}" />
          <stop offset="100%" stop-color="${bgB}" />
        </linearGradient>
      </defs>
      <rect width="600" height="600" fill="url(#pbg)" />
      <circle cx="490" cy="110" r="140" fill="#ffffff" opacity="0.06" />
      <circle cx="110" cy="500" r="170" fill="#ffffff" opacity="0.05" />
      ${iconSvg}
      <rect x="210" y="455" width="180" height="38" rx="19" fill="#ffffff" opacity="0.14" />
      <text x="300" y="480" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="700" fill="#ffffff" letter-spacing="2">${badge}</text>
    </svg>
  `);

export const DEFAULT_PRODUCT_ART = {
  hoodie: createProductArtwork(
    '#18181B',
    '#27272A',
    'VIP EDITION',
    '<path d="M210 190 L255 155 Q300 185 345 155 L390 190 L435 280 L385 305 L365 255 L365 410 L235 410 L235 255 L215 305 L165 280 Z" fill="#F59E0B" opacity="0.92"/><circle cx="300" cy="275" r="24" fill="#18181B"/>'
  ),
  presets: createProductArtwork(
    '#1E1B4B',
    '#4C1D95',
    'LIGHTROOM',
    '<rect x="175" y="165" width="250" height="230" rx="28" fill="#ffffff" opacity="0.14" stroke="#C4B5FD" stroke-width="5"/><circle cx="300" cy="280" r="56" fill="#A78BFA" opacity="0.9"/><circle cx="300" cy="280" r="26" fill="#1E1B4B"/><circle cx="375" cy="210" r="10" fill="#FDE68A"/>'
  ),
  cameraStrap: createProductArtwork(
    '#451A03',
    '#78350F',
    'CAMERA GEAR',
    '<rect x="170" y="215" width="260" height="170" rx="26" fill="#F59E0B" opacity="0.22" stroke="#FCD34D" stroke-width="5"/><circle cx="300" cy="300" r="52" fill="#FDE68A" opacity="0.88"/><circle cx="300" cy="300" r="24" fill="#451A03"/><rect x="245" y="185" width="110" height="32" rx="10" fill="#FBBF24" opacity="0.85"/>'
  ),
  canvasPrint: createProductArtwork(
    '#0F172A',
    '#064E3B',
    'FINE ART',
    '<rect x="180" y="150" width="240" height="270" rx="14" fill="#0F172A" stroke="#34D399" stroke-width="6"/><path d="M196 365 L265 270 L315 330 L355 290 L404 365 Z" fill="#10B981" opacity="0.85"/><circle cx="250" cy="220" r="26" fill="#6EE7B7" opacity="0.9"/>'
  ),
  generic: createProductArtwork(
    '#0F172A',
    '#1E293B',
    'SOCIAL CITY',
    '<rect x="200" y="180" width="200" height="200" rx="36" fill="#38BDF8" opacity="0.2" stroke="#7DD3FC" stroke-width="5"/><path d="M250 280 L285 315 L355 245" stroke="#BAE6FD" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
  ),
};
