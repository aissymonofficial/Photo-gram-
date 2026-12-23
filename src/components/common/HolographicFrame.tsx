import React from 'react';
import { HologramRingStyle } from '../../types';
import { VipFrameOverlay } from './VipFrameAssets';

export interface HolographicFrameProps {
  children: React.ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  style?: HologramRingStyle | string;
  level?: number;
  showCrownBadge?: boolean;
  className?: string;
  hasGlow?: boolean;
}

/**
 * Exact dimensional mapping between inner circular avatar diameter and 240x240 SVG frame
 * (where transparent inner circle radius is r=81 -> diameter 162 / 240 = 0.675).
 * Keeps the user's profile picture full-sized, centered, and razor-sharp.
 */
const sizeClasses = {
  xs: {
    container: 'w-6 h-6',
    inner: 'w-4 h-4',
    svgPx: 24,
    isCompact: true,
  },
  sm: {
    container: 'w-8 h-8',
    inner: 'w-6 h-6',
    svgPx: 36,
    isCompact: true,
  },
  md: {
    container: 'w-11 h-11',
    inner: 'w-[34px] h-[34px]',
    svgPx: 50,
    isCompact: false,
  },
  lg: {
    container: 'w-14 h-14',
    inner: 'w-[46px] h-[46px]',
    svgPx: 68,
    isCompact: false,
  },
  xl: {
    container: 'w-[74px] h-[74px]',
    inner: 'w-[60px] h-[60px]',
    svgPx: 89,
    isCompact: false,
  },
  '2xl': {
    container: 'w-24 h-24',
    inner: 'w-[76px] h-[76px]',
    svgPx: 112,
    isCompact: false,
  },
};

export const HolographicFrame: React.FC<HolographicFrameProps> = ({
  children,
  size = 'md',
  style = 'silver_celestial',
  level,
  className = '',
}) => {
  const cfg = sizeClasses[size] || sizeClasses.md;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none overflow-visible bg-transparent ${cfg.container} ${className}`}
    >
      {/* Layer 1 (z-10): Outer aura glow, wings, halos & silk tails strictly BEHIND the photo */}
      <div className="absolute inset-0 z-10 pointer-events-none overflow-visible">
        <VipFrameOverlay
          style={style}
          level={level}
          sizePx={cfg.svgPx}
          isCompact={cfg.isCompact}
          layer="back"
        />
      </div>

      {/* Layer 2 (z-20): Razor-sharp, untouched profile photo (zero filters, zero masks, zero blur) */}
      <div
        className={`relative z-20 rounded-full overflow-hidden bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center ${cfg.inner}`}
      >
        {children}
      </div>

      {/* Layer 3 (z-30): Beveled metallic collar, crown, crest & sparkles strictly OUTSIDE r=81 */}
      <div className="absolute inset-0 z-30 pointer-events-none overflow-visible">
        <VipFrameOverlay
          style={style}
          level={level}
          sizePx={cfg.svgPx}
          isCompact={cfg.isCompact}
          layer="front"
        />
      </div>
    </div>
  );
};
