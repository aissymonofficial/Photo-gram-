import React from 'react';

interface HologramGoldenEagleIconProps {
  size?: number;
  className?: string;
  showDownloadBadge?: boolean;
}

export const HologramGoldenEagleIcon: React.FC<HologramGoldenEagleIconProps> = ({
  size = 24,
  className = '',
  showDownloadBadge = false,
}) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        width={size}
        height={size}
        className="overflow-visible select-none drop-shadow-sm"
      >
        <defs>
          {/* Holographic Obsidian Dark Foundation */}
          <radialGradient id="hgeDarkBase" cx="50%" cy="45%" r="65%">
            <stop offset="0%" stopColor="#1e190e" />
            <stop offset="70%" stopColor="#0a0907" />
            <stop offset="100%" stopColor="#040403" />
          </radialGradient>

          {/* Holographic Shimmering Gold Gradient */}
          <linearGradient id="hgeHoloGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF3B0" />
            <stop offset="20%" stopColor="#F7C844" />
            <stop offset="45%" stopColor="#FFE57F" />
            <stop offset="70%" stopColor="#D4AF37" />
            <stop offset="85%" stopColor="#E67E22" />
            <stop offset="100%" stopColor="#FFF9C4" />
          </linearGradient>

          {/* Holographic Iridescent Color Refraction (Cyan, Purple, Yellow, Magenta) */}
          <linearGradient id="hgeHoloIridescence" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00F5D4" stopOpacity="0.4" />
            <stop offset="30%" stopColor="#9B5DE5" stopOpacity="0.35" />
            <stop offset="60%" stopColor="#FEE440" stopOpacity="0.5" />
            <stop offset="85%" stopColor="#F15BB5" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#00BBF9" stopOpacity="0.4" />
          </linearGradient>

          {/* Bright Metallic Highlights */}
          <linearGradient id="hgeBrightGold" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFDF0" />
            <stop offset="35%" stopColor="#FFDE59" />
            <stop offset="80%" stopColor="#E5A910" />
            <stop offset="100%" stopColor="#996515" />
          </linearGradient>

          {/* Shimmer Light Bar */}
          <linearGradient id="hgeGlint" x1="0%" y1="0%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.75" />
            <stop offset="52%" stopColor="#E0F7FA" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer Circular Disk Background */}
        <circle cx="50" cy="50" r="46" fill="url(#hgeDarkBase)" />

        {/* Outer Holographic Golden Bezel Ring */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="url(#hgeHoloGold)"
          strokeWidth="3.2"
        />

        {/* Hologram Iridescent Rim Foil */}
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="none"
          stroke="url(#hgeHoloIridescence)"
          strokeWidth="2.4"
          opacity="0.85"
        />

        {/* Inner Fine Accent Ring */}
        <circle
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke="url(#hgeBrightGold)"
          strokeWidth="0.8"
          strokeDasharray="2.5 2"
          opacity="0.6"
        />

        {/* Golden Sunburst Glow Behind Eagle */}
        <circle cx="50" cy="48" r="24" fill="url(#hgeHoloGold)" opacity="0.12" />

        {/* ================= EAGLE EMBLEM ================= */}
        <g id="eagle-glyph">
          {/* Left Wing Spread */}
          <path
            d="M 47 43 
               C 42 36, 32 29, 17 24
               C 22 29, 26 34, 27 38
               C 23 35, 18 33, 14 32
               C 18 37, 23 41, 24 45
               C 21 42, 17 40, 13 40
               C 18 45, 23 49, 27 52
               C 33 56, 40 57, 47 53 Z"
            fill="url(#hgeHoloGold)"
            stroke="#FFF9C4"
            strokeWidth="0.8"
          />

          {/* Right Wing Spread (Mirror) */}
          <path
            d="M 53 43 
               C 58 36, 68 29, 83 24
               C 78 29, 74 34, 73 38
               C 77 35, 82 33, 86 32
               C 82 37, 77 41, 76 45
               C 79 42, 83 40, 87 40
               C 82 45, 77 49, 73 52
               C 67 56, 60 57, 53 53 Z"
            fill="url(#hgeHoloGold)"
            stroke="#FFF9C4"
            strokeWidth="0.8"
          />

          {/* Hologram Iridescent Wings Sheen */}
          <path
            d="M 47 43 C 42 36, 32 29, 17 24 C 22 29, 26 34, 27 38 C 23 35, 18 33, 14 32 C 18 37, 23 41, 24 45 C 21 42, 17 40, 13 40 C 18 45, 23 49, 27 52 C 33 56, 40 57, 47 53 Z"
            fill="url(#hgeHoloIridescence)"
            opacity="0.4"
          />
          <path
            d="M 53 43 C 58 36, 68 29, 83 24 C 78 29, 74 34, 73 38 C 77 35, 82 33, 86 32 C 82 37, 77 41, 76 45 C 79 42, 83 40, 87 40 C 82 45, 77 49, 73 52 C 67 56, 60 57, 53 53 Z"
            fill="url(#hgeHoloIridescence)"
            opacity="0.4"
          />

          {/* Fan Tail Feathers */}
          <path
            d="M 47 58
               L 42 71
               L 45 70
               L 47 74
               L 50 72
               L 53 74
               L 55 70
               L 58 71
               L 53 58 Z"
            fill="url(#hgeBrightGold)"
            stroke="#FFF9C4"
            strokeWidth="0.7"
          />

          {/* Torso & Breastplate */}
          <path
            d="M 50 36
               C 47 40, 45 46, 45 53
               C 45 58, 47 62, 50 64
               C 53 62, 55 58, 55 53
               C 55 46, 53 40, 50 36 Z"
            fill="url(#hgeBrightGold)"
            stroke="#FFFDF5"
            strokeWidth="0.8"
          />

          {/* Center Star / Jewel */}
          <polygon
            points="50,48 51.2,51 54,52 51.2,53 50,56 48.8,53 46,52 48.8,51"
            fill="#FFFFFF"
          />

          {/* Eagle Head & Crown */}
          <path
            d="M 50 25
               C 48 27, 46 29, 46 32
               C 46 35, 48 37, 50 38
               C 52 37, 54 35, 54 32
               C 54 29, 52 27, 50 25 Z"
            fill="url(#hgeBrightGold)"
            stroke="#FFFDF0"
            strokeWidth="0.9"
          />

          {/* Hooked Beak */}
          <polygon points="50,30 54,33 50,35" fill="#FFE57F" />
          <path d="M 50 31 L 53 33 L 50 35" fill="none" stroke="#E67E22" strokeWidth="0.8" />

          {/* Crown Peaks */}
          <polygon points="50,23 49,26 51,26" fill="#FFF9C4" />
          <polygon points="48,24 47.5,27 49,26.5" fill="#F7C844" />
          <polygon points="52,24 51,26.5 52.5,27" fill="#F7C844" />

          {/* Fierce Eyes */}
          <circle cx="48.5" cy="31" r="0.8" fill="#0A0907" />
          <circle cx="51.5" cy="31" r="0.8" fill="#0A0907" />

          {/* Diagonal Hologram Light Sweep */}
          <line
            x1="18"
            y1="25"
            x2="82"
            y2="75"
            stroke="url(#hgeGlint)"
            strokeWidth="5"
            opacity="0.35"
          />
        </g>
      </svg>

      {/* Optional Tiny Download / Install Indicator */}
      {showDownloadBadge && (
        <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 text-black flex items-center justify-center ring-1 ring-black shadow-xs">
          <svg viewBox="0 0 24 24" className="w-2.2 h-2.2 stroke-black stroke-[3.2] fill-none">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4M5 19h14" />
          </svg>
        </span>
      )}
    </div>
  );
};
