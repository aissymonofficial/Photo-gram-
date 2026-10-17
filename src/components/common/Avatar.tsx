import React, { useState } from 'react';
import { GoldCrownBadge } from './GoldCrownBadge';
import { VerifiedBadge } from './VerifiedBadge';
import { HolographicFrame } from './HolographicFrame';
import { HologramRingStyle } from '../../types';

interface AvatarProps {
  src?: string;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  hasGoldCrown?: boolean;
  hologramRingStyle?: HologramRingStyle | string;
  hasStory?: boolean;
  isStorySeen?: boolean;
  isVerified?: boolean;
  showCrownCorner?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

const sizeConfig = {
  xs: { box: 'w-6 h-6', img: 'w-5 h-5', ring: 'p-[1.5px]', crownSize: 10, offset: '-top-1 -right-1' },
  sm: { box: 'w-8 h-8', img: 'w-7 h-7', ring: 'p-[2px]', crownSize: 12, offset: '-top-1.5 -right-1' },
  md: { box: 'w-11 h-11', img: 'w-9 h-9', ring: 'p-[2.5px]', crownSize: 14, offset: '-top-2 -right-1.5' },
  lg: { box: 'w-16 h-16', img: 'w-14 h-14', ring: 'p-[3px]', crownSize: 18, offset: '-top-2.5 -right-2' },
  xl: { box: 'w-20 h-20', img: 'w-[70px] h-[70px]', ring: 'p-[3.5px]', crownSize: 22, offset: '-top-3 -right-2.5' },
  '2xl': { box: 'w-24 h-24', img: 'w-[84px] h-[84px]', ring: 'p-[4px]', crownSize: 26, offset: '-top-3.5 -right-3' },
};

export const Avatar: React.FC<AvatarProps> = ({
  src,
  alt = 'User avatar',
  size = 'md',
  hasGoldCrown = false,
  hologramRingStyle = 'silver_celestial',
  hasStory = false,
  isStorySeen = false,
  isVerified = false,
  showCrownCorner = true,
  className = '',
  onClick,
}) => {
  const [imgError, setImgError] = useState(false);
  const cfg = sizeConfig[size] || sizeConfig.md;
  const defaultAvatar = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=300&q=80';

  // 1. If hasGoldCrown: Render the Holographic Frame with the chosen style tier
  if (hasGoldCrown) {
    return (
      <div
        onClick={onClick}
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${
          onClick ? 'cursor-pointer active:scale-95 transition-transform' : ''
        } ${className}`}
      >
        <HolographicFrame size={size} style={hologramRingStyle}>
          <img
            src={imgError || !src ? defaultAvatar : src}
            alt={alt}
            onError={() => setImgError(true)}
            className="w-full h-full rounded-full object-cover bg-neutral-100 dark:bg-neutral-900"
            loading="lazy"
            referrerPolicy="no-referrer"
          />
        </HolographicFrame>

        {/* Verified Badge if verified */}
        {isVerified && (size === 'xl' || size === '2xl') && (
          <div className="absolute bottom-0 right-0 z-20 pointer-events-none">
            <VerifiedBadge size={18} />
          </div>
        )}
      </div>
    );
  }

  // 2. Story Ring styling logic
  const isLargeAvatar = size === 'xl' || size === '2xl';

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.box} ${
        onClick ? 'cursor-pointer active:scale-95 transition-transform' : ''
      } ${className}`}
    >
      {/* Outer Story Ring if hasStory */}
      {hasStory ? (
        <div
          className={`w-full h-full rounded-full flex items-center justify-center transition-all ${cfg.ring} ${
            isStorySeen
              ? 'bg-neutral-300 dark:bg-neutral-700'
              : 'bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] shadow-[0_0_12px_rgba(220,39,67,0.35)]'
          }`}
        >
          <div className="w-full h-full rounded-full p-[2px] bg-white dark:bg-neutral-950 flex items-center justify-center">
            <img
              src={imgError || !src ? defaultAvatar : src}
              alt={alt}
              onError={() => setImgError(true)}
              className="w-full h-full rounded-full object-cover bg-neutral-100 dark:bg-neutral-900"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      ) : isLargeAvatar ? (
        /* Luxury Studio Double Ring for Profile Screen & Large Avatars */
        <div className="w-full h-full rounded-full p-[2px] bg-gradient-to-tr from-neutral-200 via-neutral-100 to-neutral-300 dark:from-neutral-800 dark:via-neutral-700 dark:to-neutral-850 shadow-xs ring-1 ring-black/5 dark:ring-white/10 flex items-center justify-center">
          <div className="w-full h-full rounded-full p-[2px] bg-white dark:bg-neutral-950 flex items-center justify-center overflow-hidden">
            <img
              src={imgError || !src ? defaultAvatar : src}
              alt={alt}
              onError={() => setImgError(true)}
              className="w-full h-full rounded-full object-cover bg-neutral-100 dark:bg-neutral-900"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      ) : (
        <img
          src={imgError || !src ? defaultAvatar : src}
          alt={alt}
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/60 dark:border-neutral-800/80 shadow-2xs"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      )}

      {/* Optional verified check on bottom right for extra clarity */}
      {isVerified && isLargeAvatar && (
        <div className="absolute bottom-0 right-0 z-10 pointer-events-none drop-shadow-xs">
          <VerifiedBadge size={18} />
        </div>
      )}
    </div>
  );
};

