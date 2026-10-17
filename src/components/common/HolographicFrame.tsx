import React from 'react';
import { HologramRingStyle } from '../../types';
import { GoldCrownBadge } from './GoldCrownBadge';

export interface HolographicFrameProps {
  children: React.ReactNode;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  style?: HologramRingStyle | string;
  showCrownBadge?: boolean;
  className?: string;
  hasGlow?: boolean;
}

const sizeClasses = {
  xs: { 
    container: 'w-6 h-6', 
    inner: 'w-5 h-5', 
    border: 'p-[1.5px]',
    crownSize: 10,
    crownOffset: '-top-1 -right-1',
    sparkleSize: 'w-1 h-1'
  },
  sm: { 
    container: 'w-8 h-8', 
    inner: 'w-7 h-7', 
    border: 'p-[2px]',
    crownSize: 12,
    crownOffset: '-top-1.5 -right-1',
    sparkleSize: 'w-1.5 h-1.5'
  },
  md: { 
    container: 'w-11 h-11', 
    inner: 'w-9 h-9', 
    border: 'p-[2.5px]',
    crownSize: 14,
    crownOffset: '-top-2 -right-1.5',
    sparkleSize: 'w-2 h-2'
  },
  lg: { 
    container: 'w-16 h-16', 
    inner: 'w-14 h-14', 
    border: 'p-[3px]',
    crownSize: 18,
    crownOffset: '-top-2.5 -right-2',
    sparkleSize: 'w-2.5 h-2.5'
  },
  xl: { 
    container: 'w-20 h-20', 
    inner: 'w-[70px] h-[70px]', 
    border: 'p-[3.5px]',
    crownSize: 22,
    crownOffset: '-top-3 -right-2.5',
    sparkleSize: 'w-3 h-3'
  },
  '2xl': { 
    container: 'w-24 h-24', 
    inner: 'w-[84px] h-[84px]', 
    border: 'p-[4px]',
    crownSize: 26,
    crownOffset: '-top-3.5 -right-3',
    sparkleSize: 'w-3.5 h-3.5'
  },
};

export const HolographicFrame: React.FC<HolographicFrameProps> = ({
  children,
  size = 'md',
  style = 'silver_celestial',
  showCrownBadge = true,
}) => {
  const cfg = sizeClasses[size] || sizeClasses.md;

  // Render according to the selected tier
  switch (style) {
    // ----------------------------------------------------
    // TIER 2: SOLAR FLARE HYPER-GOLD (সূর্যের তীব্র গোল্ডেন ও অ্যাম্বার প্লাজমা রশ্মি)
    // ----------------------------------------------------
    case 'solar_flare':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Ambient Solar Plasma Flare Pulse */}
          <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-amber-500 via-yellow-400 to-orange-600 blur-xs opacity-75 animate-holo-solar-pulse pointer-events-none" />

          {/* Layer 2: Fast Rotating Solar Corona Gradient */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#ff4500,#ffb703,#fff3b0,#fb8500,#ff0054,#ffb703,#ff4500)] animate-spin [animation-duration:3s] pointer-events-none opacity-90" />

          {/* Layer 3: Counter-rotating Flare Highlights */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,transparent_0deg,#ffffff_70deg,transparent_140deg,#ffb703_220deg,transparent_360deg)] animate-spin [animation-duration:5s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-90" />

          {/* Inner Content Avatar Mask with crisp isolation gap */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Solar Star Glint */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <div className={`absolute top-0.5 right-0.5 ${cfg.sparkleSize} bg-white rounded-full blur-[0.5px] shadow-[0_0_8px_#fbbf24] animate-ping [animation-duration:2.5s] pointer-events-none z-20`} />
          )}

          {/* Royal Crown Badge with Amber / Gold glow */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_8px_rgba(245,158,11,0.8)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 3: COSMIC NEBULA PULSAR (ডিপ ভায়োলেট ও সাইবার সায়ান গ্যালাক্সি পালসেশন)
    // ----------------------------------------------------
    case 'cosmic_nebula':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Deep Violet & Electric Cyan Nebula Glow */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-400 blur-xs opacity-80 animate-holo-nebula-flow pointer-events-none" />

          {/* Layer 2: Cosmic Multi-Wave Spiral Conic Gradient */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_45deg,#7928ca,#ff0080,#00dfd8,#7928ca,#4338ca,#ff0080,#7928ca)] animate-spin [animation-duration:4s] pointer-events-none" />

          {/* Layer 3: Pulsar Ring Shimmer */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_270deg,transparent_0deg,#a855f7_60deg,#38bdf8_130deg,transparent_200deg,#ffffff_290deg,transparent_360deg)] animate-spin [animation-duration:6s] [animation-direction:reverse] pointer-events-none mix-blend-overlay opacity-90" />

          {/* Inner Content Avatar Mask with crisp isolation gap */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Cosmic Galaxy Sparks */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <div className={`absolute bottom-0 left-0 ${cfg.sparkleSize} bg-cyan-300 rounded-full blur-[0.5px] shadow-[0_0_10px_#06b6d4] animate-pulse [animation-duration:1.8s] pointer-events-none z-20`} />
          )}

          {/* Royal Crown Badge */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_8px_rgba(168,85,247,0.85)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 4: CYBER MATRIX DRAGON JADE (ড্রাগন জেড পান্না ও নিওন সাইবার গ্রিড রিফ্লেক্স)
    // ----------------------------------------------------
    case 'emerald_matrix':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Jade Green Dragon Aura Pulse */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-emerald-500 via-teal-400 to-lime-400 blur-xs opacity-85 animate-holo-emerald-matrix pointer-events-none" />

          {/* Layer 2: Cyber Matrix Laser-Sharp Conic Rotation */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#059669,#10b981,#34d399,#a7f3d0,#065f46,#6ee7b7,#059669)] animate-spin [animation-duration:3.2s] pointer-events-none" />

          {/* Layer 3: High-Tech Emerald Flux Interlacing */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_120deg,transparent_0deg,#ffffff_50deg,#10b981_110deg,transparent_180deg,#6ee7b7_260deg,#ffffff_320deg,transparent_360deg)] animate-spin [animation-duration:4.5s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask with crisp isolation gap */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Jade Matrix Diamond Sparkle */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <div className={`absolute top-0 left-1 ${cfg.sparkleSize} bg-emerald-200 rounded-full blur-[0.5px] shadow-[0_0_10px_#10b981] animate-ping [animation-duration:2.2s] pointer-events-none z-20`} />
          )}

          {/* Royal Crown Badge */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_8px_rgba(16,185,129,0.9)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 5: SUPREME DIVINE INFINITY PRISM (সর্বোচ্চ হীরক দ্যুতি, রেইনবো অরোরা ও ইনফিনিট স্পার্কল)
    // ----------------------------------------------------
    case 'divine_prism':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Divine Multiverse Aurora Radiance */}
          <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-pink-500 via-purple-500 via-cyan-400 to-yellow-300 blur-xs opacity-90 animate-holo-divine-aurora pointer-events-none" />

          {/* Layer 2: 7-Color Ultra-High Refractive Conic Prism */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#ff007f,#ff7700,#ffd000,#00f0ff,#7000ff,#ff00c8,#ff007f)] animate-spin [animation-duration:2.2s] pointer-events-none" />

          {/* Layer 3: Ultra Fast Counter Rainbow Diamond Flare */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,#ffffff_0deg,transparent_45deg,#00ffff_90deg,#ff00aa_180deg,#ffff00_270deg,#ffffff_360deg)] animate-spin [animation-duration:3.8s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask with crisp isolation gap */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Orbiting Stardust Prisms */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-white rounded-full blur-[0.5px] shadow-[0_0_12px_#ffffff] animate-ping [animation-duration:1.5s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0.5 left-1 ${cfg.sparkleSize} bg-pink-300 rounded-full blur-[0.5px] shadow-[0_0_12px_#ec4899] animate-pulse [animation-duration:1.2s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Divine Rainbow Reflection */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_12px_rgba(236,72,153,0.95)] animate-bounce [animation-duration:3s]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 6: ROYAL AMETHYST SOVEREIGN (রয়্যাল অ্যামিথিস্ট ইম্পেরিয়াল - রাজকীয় বেগুনি ও খাঁটি স্বর্ণ)
    // ----------------------------------------------------
    case 'royal_amethyst_crown':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Ambient Imperial Amethyst & Gold Halo */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-purple-700 via-amber-400 to-fuchsia-600 blur-xs opacity-85 animate-holo-amethyst-pulse pointer-events-none" />

          {/* Layer 2: Rotating Royal Amethyst & 24K Gold Conic Corona */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#581c87,#eab308,#a855f7,#fef08a,#6b21a8,#f59e0b,#581c87)] animate-spin [animation-duration:3s] pointer-events-none opacity-95" />

          {/* Layer 3: Counter-rotating Facet Crystal Sparkle Ring */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,transparent_0deg,#ffffff_50deg,#c084fc_110deg,transparent_180deg,#fde047_250deg,#ffffff_310deg,transparent_360deg)] animate-spin [animation-duration:4.8s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Royal Amethyst Diamond Sparkle */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-purple-200 rounded-full blur-[0.5px] shadow-[0_0_10px_#a855f7] animate-ping [animation-duration:2s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0 left-1 ${cfg.sparkleSize} bg-amber-200 rounded-full blur-[0.5px] shadow-[0_0_10px_#f59e0b] animate-pulse [animation-duration:1.6s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Amethyst Radiance */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_12px_rgba(147,51,234,0.95)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 7: CRIMSON PHOENIX ETERNAL FIRE (ফিনিক্স ক্রিপ্টনিক রুবি - জ্বলন্ত রুবি ও লাভা গোল্ড)
    // ----------------------------------------------------
    case 'crimson_phoenix_fire':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Blazing Phoenix Crimson Fire Aura */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-red-600 via-rose-500 to-amber-500 blur-xs opacity-90 animate-holo-phoenix-flame pointer-events-none" />

          {/* Layer 2: Fiery Molten Ruby & Liquid Gold Conic Rotation */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#991b1b,#f43f5e,#fbbf24,#ea580c,#dc2626,#f59e0b,#991b1b)] animate-spin [animation-duration:2.5s] pointer-events-none" />

          {/* Layer 3: Counter-spinning Solar Plasma Flares */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_210deg,transparent_0deg,#ffffff_45deg,#f43f5e_100deg,transparent_160deg,#fef08a_230deg,#ffffff_290deg,transparent_360deg)] animate-spin [animation-duration:3.8s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Phoenix Fire Diamond Spark */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0.5 right-0.5 ${cfg.sparkleSize} bg-rose-200 rounded-full blur-[0.5px] shadow-[0_0_12px_#ef4444] animate-ping [animation-duration:1.6s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0.5 left-1 ${cfg.sparkleSize} bg-amber-300 rounded-full blur-[0.5px] shadow-[0_0_12px_#f59e0b] animate-pulse [animation-duration:1.4s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Crimson Fire Glow */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_12px_rgba(225,29,72,0.95)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 8: SAPPHIRE CHRONOS ABYSS (স্যাফায়ার ক্রোনো অ্যাবিস - মহাসাগরের নীল ও সায়ান বজ্রঝড়)
    // ----------------------------------------------------
    case 'sapphire_chronos_abyss':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Oceanic Sapphire & Lightning Halo */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-blue-700 via-indigo-600 to-cyan-400 blur-xs opacity-90 animate-holo-sapphire-abyss pointer-events-none" />

          {/* Layer 2: Fast Rotating Deep Sapphire Oceanic Vortex */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#1e3a8a,#3b82f6,#06b6d4,#67e8f9,#1d4ed8,#60a5fa,#1e3a8a)] animate-spin [animation-duration:2.4s] pointer-events-none" />

          {/* Layer 3: Counter-rotating Electric Tidal Flash */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_90deg,transparent_0deg,#ffffff_35deg,#38bdf8_80deg,transparent_160deg,#a5f3fc_250deg,#ffffff_310deg,transparent_360deg)] animate-spin [animation-duration:3.6s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Chronos Sapphire Diamond Sparkle */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-cyan-200 rounded-full blur-[0.5px] shadow-[0_0_10px_#06b6d4] animate-ping [animation-duration:1.9s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0 left-1 ${cfg.sparkleSize} bg-blue-200 rounded-full blur-[0.5px] shadow-[0_0_10px_#3b82f6] animate-pulse [animation-duration:1.5s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Sapphire Glow */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_12px_rgba(37,99,235,0.95)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 9: OBSIDIAN GOLDEN EMPIRE (ব্ল্যাক অবসিডিয়ান গোল্ডেন এম্পায়ার - কৃষ্ণ অবসিডিয়ান ও খাঁটি ২৪K সোনা)
    // ----------------------------------------------------
    case 'obsidian_black_gold':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Stealth Black Obsidian with Liquid Gold Radiance */}
          <div className="absolute -inset-0.5 rounded-full bg-gradient-to-tr from-amber-600 via-yellow-400 to-amber-700 blur-xs opacity-90 animate-holo-obsidian-eclipse pointer-events-none" />

          {/* Layer 2: Rotating Obsidian Void & Liquid 24K Gold Laser Corona */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#000000,#f59e0b,#171717,#fef08a,#000000,#d97706,#fef08a,#000000)] animate-spin [animation-duration:2.2s] pointer-events-none" />

          {/* Layer 3: Mirror-sheen Champagne Gold Flash */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_150deg,#ffffff_0deg,transparent_50deg,#fbbf24_110deg,#000000_180deg,#fde047_260deg,#ffffff_330deg,transparent_360deg)] animate-spin [animation-duration:3.2s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask */}
          <div className="relative z-10 rounded-full p-[2px] bg-black shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* 24K Golden Diamond Star Glints */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-yellow-100 rounded-full blur-[0.5px] shadow-[0_0_12px_#fbbf24] animate-ping [animation-duration:1.7s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0 left-1 ${cfg.sparkleSize} bg-amber-300 rounded-full blur-[0.5px] shadow-[0_0_12px_#d97706] animate-pulse [animation-duration:1.3s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Imperial 24K Gold Glow */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_14px_rgba(245,158,11,1)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 10: SUPREME CELESTIAL GODHEAD SPECTRUM (সুপ্রিম কসমিক গডহেড ইনফিনিটি - সর্বোচ্চ ঈশ্বরীয় রূপ)
    // ----------------------------------------------------
    case 'celestial_god_prism':
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Divine Transcendent Starlight Hyper-Aurora */}
          <div className="absolute -inset-1 rounded-full bg-gradient-to-tr from-rose-500 via-purple-500 via-cyan-400 to-amber-300 blur-xs opacity-95 animate-holo-godhead-spectrum pointer-events-none" />

          {/* Layer 2: Fast-spinning Hyper-speed 12-stop Celestial Spectrum Conic */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#ffffff,#ff007f,#ff7700,#ffd000,#00ff66,#00f0ff,#0066ff,#7000ff,#ff00c8,#ffffff,#ffd000,#ffffff)] animate-spin [animation-duration:1.8s] pointer-events-none" />

          {/* Layer 3: Counter-rotating Super-Luminous Diamond Starlight Flare */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,#ffffff_0deg,#00f0ff_45deg,#ffffff_90deg,#ff00aa_180deg,#ffffff_225deg,#ffff00_270deg,#ffffff_360deg)] animate-spin [animation-duration:2.6s] [animation-direction:reverse] pointer-events-none mix-blend-screen opacity-95" />

          {/* Inner Content Avatar Mask */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Triple Orbiting Starlight Diamonds */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <>
              <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-white rounded-full blur-[0.5px] shadow-[0_0_14px_#ffffff] animate-ping [animation-duration:1.2s] pointer-events-none z-20`} />
              <div className={`absolute bottom-0.5 left-1 ${cfg.sparkleSize} bg-cyan-200 rounded-full blur-[0.5px] shadow-[0_0_14px_#06b6d4] animate-pulse [animation-duration:1s] pointer-events-none z-20`} />
              <div className={`absolute top-1 left-0 ${cfg.sparkleSize} bg-amber-200 rounded-full blur-[0.5px] shadow-[0_0_14px_#f59e0b] animate-ping [animation-duration:1.5s] pointer-events-none z-20`} />
            </>
          )}

          {/* Royal Crown Badge with Omnipresent Holy Glow */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_16px_rgba(255,255,255,1)] drop-shadow-[0_0_24px_rgba(245,158,11,0.9)] animate-pulse`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );

    // ----------------------------------------------------
    // TIER 1 (DEFAULT): SILVER CELESTIAL HOLOGRAM (ক্লাসিক রূপালী লিকুইড হোলোগ্রাম রিফ্লেকশন)
    // ----------------------------------------------------
    case 'silver_celestial':
    default:
      return (
        <div className={`relative inline-flex items-center justify-center shrink-0 select-none ${cfg.container}`}>
          {/* Layer 1: Ambient Silver-Blue Radial Holographic Halo Glow */}
          <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-cyan-400/40 via-purple-300/30 to-amber-200/40 blur-xs opacity-70 animate-holo-flow pointer-events-none" />

          {/* Layer 2: Primary Rotating Silver Conic Gradient */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#94a3b8,#e2e8f0,#ffffff,#cbd5e1,#64748b,#cbd5e1,#e2e8f0,#94a3b8)] animate-spin [animation-duration:4s] pointer-events-none opacity-95" />

          {/* Layer 3: Counter-rotating Iridescent Chromatic Dispersion */}
          <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_180deg,transparent_0deg,rgba(56,189,248,0.7)_60deg,rgba(232,121,249,0.7)_140deg,rgba(253,224,71,0.6)_220deg,transparent_360deg)] animate-spin [animation-duration:6s] [animation-direction:reverse] pointer-events-none mix-blend-overlay opacity-80" />

          {/* Inner Content Avatar Mask with crisp isolation gap */}
          <div className="relative z-10 rounded-full p-[2px] bg-white dark:bg-neutral-950 shadow-xs flex items-center justify-center">
            <div className={`rounded-full overflow-hidden ${cfg.inner}`}>
              {children}
            </div>
          </div>

          {/* Floating Starlight Glints */}
          {(size === 'lg' || size === 'xl' || size === '2xl') && (
            <div className={`absolute top-0 right-1 ${cfg.sparkleSize} bg-white rounded-full blur-[0.5px] shadow-[0_0_6px_#ffffff] animate-ping [animation-duration:3s] pointer-events-none z-20`} />
          )}

          {/* Royal Crown Badge */}
          {showCrownBadge && (
            <div className={`absolute ${cfg.crownOffset} z-30 pointer-events-none transition-transform drop-shadow-[0_2px_6px_rgba(245,158,11,0.7)]`}>
              <GoldCrownBadge size={cfg.crownSize} />
            </div>
          )}
        </div>
      );
  }
};
