import React, { useId } from 'react';
import { HologramRingStyle } from '../../types';

export interface VipFrameAssetProps {
  style?: HologramRingStyle | string;
  level?: number;
  sizePx: number;
  isCompact?: boolean;
  layer?: 'back' | 'front' | 'all';
}

const STYLE_TO_LEVEL: Record<string, number> = {
  silver_celestial: 1,
  solar_flare: 2,
  cosmic_nebula: 3,
  emerald_matrix: 4,
  divine_prism: 5,
  royal_amethyst_crown: 6,
  crimson_phoenix_fire: 7,
  sapphire_chronos_abyss: 8,
  obsidian_black_gold: 9,
  celestial_god_prism: 10,
};

export function resolveVipFrameLevel(style?: string, explicitLevel?: number): number {
  if (typeof explicitLevel === 'number' && Number.isFinite(explicitLevel) && explicitLevel >= 1) {
    return Math.floor(explicitLevel);
  }
  if (!style) return 1;
  if (STYLE_TO_LEVEL[style]) return STYLE_TO_LEVEL[style];
  const numericMatch = style.match(/(\d+)/);
  if (numericMatch) {
    const parsed = parseInt(numericMatch[1], 10);
    if (Number.isFinite(parsed) && parsed >= 1) return parsed;
  }
  return 1;
}

const AURA_COLORS: Record<number, string> = {
  1: 'rgba(125, 211, 252, 0.58)',
  2: 'rgba(245, 158, 11, 0.58)',
  3: 'rgba(168, 85, 247, 0.62)',
  4: 'rgba(16, 185, 129, 0.58)',
  5: 'rgba(244, 114, 182, 0.6)',
  6: 'rgba(147, 51, 234, 0.62)',
  7: 'rgba(239, 68, 68, 0.64)',
  8: 'rgba(37, 99, 235, 0.64)',
  9: 'rgba(245, 158, 11, 0.65)',
  10: 'rgba(236, 72, 153, 0.68)',
};

const SHIMMER_TINT: Record<number, string> = {
  1: 'rgba(224, 242, 254, 0.72)',
  2: 'rgba(254, 243, 199, 0.7)',
  3: 'rgba(233, 213, 255, 0.72)',
  4: 'rgba(167, 243, 208, 0.68)',
  5: 'rgba(251, 207, 232, 0.72)',
  6: 'rgba(253, 224, 71, 0.7)',
  7: 'rgba(254, 215, 170, 0.72)',
  8: 'rgba(191, 219, 254, 0.74)',
  9: 'rgba(254, 240, 138, 0.76)',
  10: 'rgba(255, 255, 255, 0.82)',
};

function renderFacetedGem(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  bezelColor = '#fef08a',
  highlight = '#ffffff'
) {
  return (
    <g>
      {/* Metallic prong bezel */}
      <polygon
        points={`${cx},${cy - ry - 1.2} ${cx + rx + 1.2},${cy} ${cx},${cy + ry + 1.2} ${cx - rx - 1.2},${cy}`}
        fill={bezelColor}
        opacity="0.95"
      />
      {/* Main jewel body */}
      <polygon
        points={`${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy + ry} ${cx - rx},${cy}`}
        fill={fill}
        stroke="#ffffff"
        strokeWidth="0.65"
        strokeOpacity="0.8"
      />
      {/* Upper bright facet */}
      <polygon
        points={`${cx},${cy - ry} ${cx + rx},${cy} ${cx},${cy} ${cx - rx},${cy}`}
        fill="#ffffff"
        opacity="0.22"
      />
      {/* Center flat table facet */}
      <polygon
        points={`${cx},${cy - ry * 0.52} ${cx + rx * 0.48},${cy} ${cx},${cy + ry * 0.52} ${cx - rx * 0.48},${cy}`}
        fill={highlight}
        opacity="0.45"
      />
      {/* Crisp catchlight */}
      <circle cx={cx - rx * 0.22} cy={cy - ry * 0.28} r={Math.max(0.8, rx * 0.18)} fill="#ffffff" opacity="0.95" />
    </g>
  );
}

function renderHeartGem(
  cx: number,
  cy: number,
  scale: number,
  fill: string,
  bezel = '#fef08a'
) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      <path
        d="M 0 10 C -4.6 5.6, -12 0.2, -12 -5.4 C -12 -9.8, -7.6 -12, -3.8 -12 C -1.6 -12, 0 -10.3, 0 -8.6 C 0 -10.3, 1.6 -12, 3.8 -12 C 7.6 -12, 12 -9.8, 12 -5.4 C 12 0.2, 4.6 5.6, 0 10 Z"
        fill={bezel}
      />
      <path
        d="M 0 8.6 C -4 4.8, -10.6 0, -10.6 -4.9 C -10.6 -8.6, -6.8 -10.6, -3.4 -10.6 C -1.4 -10.6, 0 -9.1, 0 -7.6 C 0 -9.1, 1.4 -10.6, 3.4 -10.6 C 6.8 -10.6, 10.6 -8.6, 10.6 -4.9 C 10.6 0, 4 4.8, 0 8.6 Z"
        fill={fill}
        stroke="#fff1f2"
        strokeWidth="0.9"
      />
      <path
        d="M -6.4 -5.8 C -6.4 -8, -4 -9, -2.2 -8.4"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.9"
      />
    </g>
  );
}

function renderStarGlint(cx: number, cy: number, r: number, color: string, delay = '0s') {
  const ir = r * 0.2;
  return (
    <g className="animate-vip-sparkle" style={{ animationDelay: delay }}>
      <polygon
        points={`${cx},${cy - r} ${cx + ir},${cy - ir} ${cx + r},${cy} ${cx + ir},${cy + ir} ${cx},${cy + r} ${cx - ir},${cy + ir} ${cx - r},${cy} ${cx - ir},${cy - ir}`}
        fill={color}
      />
      <circle cx={cx} cy={cy} r={r * 0.22} fill="#ffffff" />
    </g>
  );
}

/**
 * 3D Folded Royal Silk Banner Ribbon with deep under-folds, metallic piping, and swallowtail tips.
 */
function renderFoldedBanner(
  mainFill: string,
  foldDarkFill: string,
  trimStroke: string,
  yOffset = 0
) {
  return (
    <g transform={`translate(0, ${yOffset})`}>
      {/* Left Back Swallowtail Fold */}
      <path
        d="M 48 180 C 24 185, 6 196, -2 212 L 18 209 L 14 224 C 30 216, 44 208, 60 198 Z"
        fill={foldDarkFill}
        stroke={trimStroke}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Left Front Draped Sash */}
      <path
        d="M 44 174 C 18 180, 2 192, -4 205 C 12 198, 28 193, 48 192 C 66 205, 92 215, 120 215 L 120 200 C 90 200, 66 190, 44 174 Z"
        fill={mainFill}
        stroke={trimStroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Left Specular Fold Highlight */}
      <path
        d="M 50 183 C 68 195, 92 203, 118 204"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        strokeOpacity="0.48"
        strokeLinecap="round"
      />

      {/* Right Back Swallowtail Fold */}
      <path
        d="M 192 180 C 216 185, 234 196, 242 212 L 222 209 L 226 224 C 210 216, 196 208, 180 198 Z"
        fill={foldDarkFill}
        stroke={trimStroke}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Right Front Draped Sash */}
      <path
        d="M 196 174 C 222 180, 238 192, 244 205 C 228 198, 212 193, 192 192 C 174 205, 148 215, 120 215 L 120 200 C 150 200, 174 190, 196 174 Z"
        fill={mainFill}
        stroke={trimStroke}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M 190 183 C 172 195, 148 203, 122 204"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        strokeOpacity="0.48"
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * Veined 3D Olive Laurel Wreath Leaves & Berries wrapping the lower perimeter.
 */
function renderVeinedLaurel(leafFill: string, darkStroke: string, berryFill = '#fef08a') {
  const leaves = [
    { x: 37, y: 151, rot: -68, s: 0.92 },
    { x: 46, y: 166, rot: -56, s: 1.0 },
    { x: 58, y: 180, rot: -42, s: 1.05 },
    { x: 73, y: 192, rot: -28, s: 1.02 },
    { x: 90, y: 201, rot: -14, s: 0.95 },
  ];
  return (
    <g>
      {/* Curved Stem Arcs */}
      <path
        d="M 35 144 A 97 97 0 0 0 100 206"
        fill="none"
        stroke={darkStroke}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M 205 144 A 97 97 0 0 1 140 206"
        fill="none"
        stroke={darkStroke}
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {leaves.map((l, idx) => (
        <React.Fragment key={idx}>
          {/* Left Leaf */}
          <g transform={`translate(${l.x}, ${l.y}) rotate(${l.rot}) scale(${l.s})`}>
            <path
              d="M -9 0 C -4 -4.8, 4 -4.8, 9 0 C 4 4.8, -4 4.8, -9 0 Z"
              fill={leafFill}
              stroke={darkStroke}
              strokeWidth="0.85"
            />
            <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#ffffff" strokeWidth="0.65" strokeOpacity="0.65" />
          </g>
          {/* Right Mirrored Leaf */}
          <g transform={`translate(${240 - l.x}, ${l.y}) rotate(${-l.rot}) scale(${l.s})`}>
            <path
              d="M -9 0 C -4 -4.8, 4 -4.8, 9 0 C 4 4.8, -4 4.8, -9 0 Z"
              fill={leafFill}
              stroke={darkStroke}
              strokeWidth="0.85"
            />
            <line x1="-6.5" y1="0" x2="6.5" y2="0" stroke="#ffffff" strokeWidth="0.65" strokeOpacity="0.65" />
          </g>
        </React.Fragment>
      ))}

      {/* Golden Laurel Berries */}
      <circle cx="50" cy="173" r="2.2" fill={berryFill} stroke={darkStroke} strokeWidth="0.5" />
      <circle cx="190" cy="173" r="2.2" fill={berryFill} stroke={darkStroke} strokeWidth="0.5" />
      <circle cx="81" cy="197" r="2.2" fill={berryFill} stroke={darkStroke} strokeWidth="0.5" />
      <circle cx="159" cy="197" r="2.2" fill={berryFill} stroke={darkStroke} strokeWidth="0.5" />
    </g>
  );
}

/**
 * Individually Sculpted 7-Plume Layered Wings (Bigo / Royal Archangel Reference Style).
 * Each feather blade has a shaded base, metallic fill, bright upper quill edge, and overlapping depth.
 */
function renderSculptedWings(
  outerFeatherFill: string,
  midFeatherFill: string,
  innerPlumeFill: string,
  edgeStroke: string,
  shadowStroke: string,
  heightScale = 1,
  phoenixLift = 0
) {
  const renderHalfWing = () => (
    <g>
      {/* Back Pinion Feathers (6 individually curved tapering blades) */}
      <path
        d={`M 48 92 C 32 60, 22 30, 24 ${8 - phoenixLift} C 36 28, 44 56, 52 88 Z`}
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.05"
      />
      <path
        d={`M 46 102 C 22 72, 6 42, 4 ${18 - phoenixLift} C 20 36, 34 62, 48 95 Z`}
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.05"
      />
      <path
        d={`M 44 114 C 14 90, -6 62, -12 ${40 - phoenixLift * 0.7} C 8 56, 26 80, 46 108 Z`}
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.05"
      />
      <path
        d="M 43 128 C 12 110, -8 88, -14 68 C 6 80, 26 100, 44 120 Z"
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.05"
      />
      <path
        d="M 44 142 C 16 130, -4 112, -10 96 C 10 104, 28 118, 45 134 Z"
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.05"
      />
      <path
        d="M 48 154 C 24 146, 6 134, 0 120 C 18 126, 34 138, 50 148 Z"
        fill={outerFeatherFill}
        stroke={edgeStroke}
        strokeWidth="1.0"
      />

      {/* Mid Overlapping Secondary Covert Plumes */}
      <path
        d={`M 48 106 C 30 82, 18 58, 18 ${38 - phoenixLift * 0.6} C 30 56, 40 78, 50 102 Z`}
        fill={midFeatherFill}
        stroke={shadowStroke}
        strokeWidth="0.9"
      />
      <path
        d="M 45 122 C 22 104, 8 84, 4 64 C 20 78, 34 98, 48 116 Z"
        fill={midFeatherFill}
        stroke={shadowStroke}
        strokeWidth="0.9"
      />
      <path
        d="M 45 138 C 22 126, 8 110, 4 94 C 20 104, 34 118, 48 132 Z"
        fill={midFeatherFill}
        stroke={shadowStroke}
        strokeWidth="0.9"
      />
      <path
        d="M 50 152 C 30 144, 16 132, 12 120 C 26 126, 38 138, 52 148 Z"
        fill={midFeatherFill}
        stroke={shadowStroke}
        strokeWidth="0.9"
      />

      {/* Inner Sculpted Shoulder Filigree Plumes */}
      <path
        d="M 46 112 C 34 96, 28 80, 29 66 C 38 78, 45 94, 50 110 Z"
        fill={innerPlumeFill}
        stroke={edgeStroke}
        strokeWidth="0.85"
      />
      <path
        d="M 45 132 C 30 120, 22 106, 20 92 C 32 102, 42 114, 48 128 Z"
        fill={innerPlumeFill}
        stroke={edgeStroke}
        strokeWidth="0.85"
      />
      <path
        d="M 49 148 C 36 140, 28 128, 26 116 C 36 124, 45 134, 52 144 Z"
        fill={innerPlumeFill}
        stroke={edgeStroke}
        strokeWidth="0.85"
      />

      {/* Specular Quill Spine Highlights */}
      <path
        d={`M 45 96 C 28 68, 16 44, 12 ${24 - phoenixLift * 0.6}`}
        fill="none"
        stroke="#ffffff"
        strokeWidth="0.9"
        strokeOpacity="0.72"
        strokeLinecap="round"
      />
      <path
        d="M 43 122 C 20 104, 4 84, -4 68"
        fill="none"
        stroke="#ffffff"
        strokeWidth="0.85"
        strokeOpacity="0.65"
        strokeLinecap="round"
      />
      <path
        d="M 45 140 C 24 130, 10 118, 2 106"
        fill="none"
        stroke="#ffffff"
        strokeWidth="0.8"
        strokeOpacity="0.58"
        strokeLinecap="round"
      />
    </g>
  );

  return (
    <g transform={`translate(120, 120) scale(1, ${heightScale}) translate(-120, -120)`}>
      {renderHalfWing()}
      <g transform="translate(240, 0) scale(-1, 1)">{renderHalfWing()}</g>
    </g>
  );
}

/**
 * 3D Machined Metallic Collar with bevel highlights, engraved rivet beads, and side wing shoulder brackets.
 * Strictly r >= 81.5 so it NEVER overlaps the r=80.5 profile photo.
 */
function renderArmoredRingBezel(
  outerRimFill: string,
  mainBandFill: string,
  innerBevelFill: string,
  beadColor: string,
  isCompact: boolean,
  hasDoubleOuter = false
) {
  const beadAngles = [-60, -45, -30, -15, 15, 30, 45, 60, 120, 135, 150, 165, 195, 210, 225, 240];
  return (
    <g>
      {/* Outer Beveled Shadow Rim */}
      <circle cx="120" cy="120" r="91" fill="none" stroke={outerRimFill} strokeWidth="14" />
      {/* Domed Mid Metallic Band */}
      <circle cx="120" cy="120" r="90.5" fill="none" stroke={mainBandFill} strokeWidth="9.5" />
      {/* Crisp Top-Left 3D Cylindrical Specular Arc */}
      <path
        d="M 48 68 A 89 89 0 0 1 178 52"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeOpacity="0.68"
        strokeLinecap="round"
      />
      {/* Bottom-Right Subtle Rim Sheen */}
      <path
        d="M 192 172 A 89 89 0 0 1 82 200"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.2"
        strokeOpacity="0.32"
        strokeLinecap="round"
      />
      {/* Inner Bevel Collar against Photo Edge (r = 83.2, inner stroke edge = 81.8 > 80.5) */}
      <circle cx="120" cy="120" r="83.2" fill="none" stroke={innerBevelFill} strokeWidth="2.8" />
      <circle cx="120" cy="120" r="81.8" fill="none" stroke="#ffffff" strokeWidth="0.95" strokeOpacity="0.88" />
      {/* Outer Trim Edge */}
      <circle cx="120" cy="120" r="97.2" fill="none" stroke={innerBevelFill} strokeWidth="2" />
      {hasDoubleOuter && (
        <circle cx="120" cy="120" r="100.5" fill="none" stroke={beadColor} strokeWidth="1.4" strokeOpacity="0.85" />
      )}

      {/* Engraved Beaded Studs along Ring */}
      {!isCompact &&
        beadAngles.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const bx = 120 + Math.cos(rad) * 90.5;
          const by = 120 + Math.sin(rad) * 90.5;
          return (
            <circle
              key={deg}
              cx={bx.toFixed(1)}
              cy={by.toFixed(1)}
              r="1.75"
              fill={beadColor}
              stroke="#000000"
              strokeWidth="0.4"
              strokeOpacity="0.35"
            />
          );
        })}
    </g>
  );
}

/**
 * Ornate 3D Wing Shoulder Clasp Brackets at 3 & 9 o'clock joining wings seamlessly to ring.
 */
function renderWingShoulderBrackets(metalFill: string, darkStroke: string, gemColor: string, bezel: string) {
  return (
    <g>
      {/* Left Bracket */}
      <path
        d="M 27 98 C 18 106, 16 114, 14 120 C 16 126, 18 134, 27 142 C 32 135, 34 128, 34 120 C 34 112, 32 105, 27 98 Z"
        fill={metalFill}
        stroke={darkStroke}
        strokeWidth="1.1"
      />
      {renderFacetedGem(25, 120, 4.5, 6.5, gemColor, bezel)}

      {/* Right Bracket */}
      <path
        d="M 213 98 C 222 106, 224 114, 226 120 C 224 126, 222 134, 213 142 C 208 135, 206 128, 206 120 C 206 112, 208 105, 213 98 Z"
        fill={metalFill}
        stroke={darkStroke}
        strokeWidth="1.1"
      />
      {renderFacetedGem(215, 120, 4.5, 6.5, gemColor, bezel)}
    </g>
  );
}

/**
 * Curved 3D Royal Crown with pearl-tipped spires, scrolled band, and prong-set gems.
 */
function renderRoyalTiaraCrown(
  crownFill: string,
  bandFill: string,
  strokeColor: string,
  centerGem: string,
  sideGem: string,
  bezelColor: string,
  pearlColor = '#ffffff'
) {
  return (
    <g>
      {/* Crown Curved Silhouette */}
      <path
        d="M 74 42 C 74 30, 77 18, 82 14 C 89 24, 96 28, 102 22 C 106 16, 107 10, 109 8 C 113 15, 117 16, 120 -3 C 123 16, 127 15, 131 8 C 133 10, 134 16, 138 22 C 144 28, 151 24, 158 14 C 163 18, 166 30, 166 42 Z"
        fill={crownFill}
        stroke={strokeColor}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Sculpted Inner Crown Specular Ridge */}
      <path
        d="M 80 35 C 94 31, 146 31, 160 35"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1"
        strokeOpacity="0.65"
      />
      {/* Curved Jeweled Headband */}
      <path
        d="M 76 37 Q 120 31 164 37 L 162 43 Q 120 37 78 43 Z"
        fill={bandFill}
        stroke={strokeColor}
        strokeWidth="1"
      />
      {/* Pearl-tipped Finials */}
      <circle cx="82" cy="13" r="2.6" fill={pearlColor} stroke={strokeColor} strokeWidth="0.6" />
      <circle cx="109" cy="7" r="2.8" fill={pearlColor} stroke={strokeColor} strokeWidth="0.6" />
      <circle cx="120" cy="-4" r="3.4" fill={pearlColor} stroke={strokeColor} strokeWidth="0.6" />
      <circle cx="131" cy="7" r="2.8" fill={pearlColor} stroke={strokeColor} strokeWidth="0.6" />
      <circle cx="158" cy="13" r="2.6" fill={pearlColor} stroke={strokeColor} strokeWidth="0.6" />

      {/* Center & Side Faceted Gems */}
      {renderFacetedGem(120, 20, 6.2, 8.8, centerGem, bezelColor)}
      {renderFacetedGem(96, 28, 3.8, 5.2, sideGem, bezelColor)}
      {renderFacetedGem(144, 28, 3.8, 5.2, sideGem, bezelColor)}
    </g>
  );
}

/**
 * 100% Stationary, Symmetrical, 3D Royal VIP Avatar Frame SVG Assets (Levels 1..10 + auto 11+).
 * Split cleanly into `back` (wings, halo, sunburst, aura — behind photo) and `front` (collar, crown, crest — outside photo r >= 81.5)
 * so the user's profile picture stays razor-sharp and completely untouched.
 */
export const VipFrameOverlay: React.FC<VipFrameAssetProps> = ({
  style,
  level: explicitLevel,
  sizePx,
  isCompact = false,
  layer = 'all',
}) => {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const lvl = resolveVipFrameLevel(style, explicitLevel);
  const clampedTier = Math.min(10, Math.max(1, lvl));
  const auraColor = AURA_COLORS[clampedTier] || AURA_COLORS[1];
  const shimmerColor = SHIMMER_TINT[clampedTier] || SHIMMER_TINT[1];

  const showBack = layer === 'back' || layer === 'all';
  const showFront = layer === 'front' || layer === 'all';

  const maskId = `vf-hole-${uid}`;
  const silverGradId = `vf-silver-${uid}`;
  const silverDarkId = `vf-silver-dark-${uid}`;
  const iceGradId = `vf-ice-${uid}`;
  const goldGradId = `vf-gold-${uid}`;
  const goldDeepId = `vf-gold-deep-${uid}`;
  const bronzeGradId = `vf-bronze-${uid}`;
  const roseGoldGradId = `vf-rosegold-${uid}`;
  const rosePinkGradId = `vf-rosepink-${uid}`;
  const jadeGradId = `vf-jade-${uid}`;
  const jadeDarkId = `vf-jade-dark-${uid}`;
  const platGradId = `vf-plat-${uid}`;
  const amethystGradId = `vf-amethyst-${uid}`;
  const amethystDarkId = `vf-amethyst-dark-${uid}`;
  const rubyGradId = `vf-ruby-${uid}`;
  const rubyDarkId = `vf-ruby-dark-${uid}`;
  const sapphireGradId = `vf-sapphire-${uid}`;
  const sapphireDarkId = `vf-sapphire-dark-${uid}`;
  const obsidianGradId = `vf-obsidian-${uid}`;
  const prismGradId = `vf-prism-${uid}`;
  const gemGradId = `vf-gem-${uid}`;

  return (
    <div
      className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center select-none overflow-visible"
      style={{
        width: sizePx,
        height: sizePx,
        // Drop shadow ONLY on the back layer so it NEVER blurs/clouds the foreground profile photo!
        filter:
          showBack && !isCompact
            ? `drop-shadow(0 0 ${clampedTier >= 7 ? 6 : 4}px ${auraColor})`
            : undefined,
      }}
      aria-hidden="true"
    >
      {/* Subtle outer aura halo strictly behind the photo on the back layer */}
      {showBack && !isCompact && clampedTier >= 3 && (
        <div
          className="absolute rounded-full pointer-events-none animate-vip-aura"
          style={{
            inset: '14%',
            boxShadow: `0 0 ${8 + clampedTier * 1.4}px ${auraColor}`,
          }}
        />
      )}

      {/* Metallic ring-only diagonal shimmer using `closest-side` so 0%..68.5% (the profile photo) stays 100% untouched */}
      {showFront && !isCompact && (
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          style={{
            WebkitMaskImage:
              'radial-gradient(circle closest-side at 50% 50%, transparent 0%, transparent 68.5%, black 70%, black 80.5%, transparent 83%)',
            maskImage:
              'radial-gradient(circle closest-side at 50% 50%, transparent 0%, transparent 68.5%, black 70%, black 80.5%, transparent 83%)',
          }}
        >
          <div
            className="w-[42%] h-[160%] -top-[30%] left-0 relative animate-vip-shimmer"
            style={{
              background: `linear-gradient(90deg, transparent, ${shimmerColor}, transparent)`,
            }}
          />
        </div>
      )}

      <svg
        viewBox="0 0 240 240"
        width={sizePx}
        height={sizePx}
        className="w-full h-full overflow-visible"
      >
        <defs>
          {/* Strict Transparent Inner Profile Cutout Mask (cx=120, cy=120, r=81) */}
          <mask id={maskId}>
            <rect x="-70" y="-70" width="380" height="380" fill="#ffffff" />
            <circle cx="120" cy="120" r="81" fill="#000000" />
          </mask>

          <linearGradient id={silverGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="25%" stopColor="#e2e8f0" />
            <stop offset="52%" stopColor="#94a3b8" />
            <stop offset="80%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id={silverDarkId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="50%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <linearGradient id={iceGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="28%" stopColor="#bae6fd" />
            <stop offset="65%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>

          <linearGradient id={bronzeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="30%" stopColor="#d97706" />
            <stop offset="68%" stopColor="#78350f" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>

          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="22%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#d97706" />
            <stop offset="76%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
          <linearGradient id={goldDeepId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="40%" stopColor="#f59e0b" />
            <stop offset="75%" stopColor="#fef08a" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>

          <linearGradient id={roseGoldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fff1f2" />
            <stop offset="24%" stopColor="#fecdd3" />
            <stop offset="54%" stopColor="#e11d48" />
            <stop offset="80%" stopColor="#fbcfe8" />
            <stop offset="100%" stopColor="#9f1239" />
          </linearGradient>
          <linearGradient id={rosePinkGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fdf2f8" />
            <stop offset="35%" stopColor="#f472b6" />
            <stop offset="70%" stopColor="#db2777" />
            <stop offset="100%" stopColor="#f9a8d4" />
          </linearGradient>

          <linearGradient id={jadeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d1fae5" />
            <stop offset="30%" stopColor="#10b981" />
            <stop offset="68%" stopColor="#047857" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
          <linearGradient id={jadeDarkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="50%" stopColor="#022c22" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>

          <linearGradient id={platGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="28%" stopColor="#e0f2fe" />
            <stop offset="55%" stopColor="#94a3b8" />
            <stop offset="82%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>

          <linearGradient id={amethystGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f3e8ff" />
            <stop offset="30%" stopColor="#a855f7" />
            <stop offset="68%" stopColor="#581c87" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
          <linearGradient id={amethystDarkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7e22ce" />
            <stop offset="50%" stopColor="#2e1065" />
            <stop offset="100%" stopColor="#6b21a8" />
          </linearGradient>

          <linearGradient id={rubyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffe4e6" />
            <stop offset="28%" stopColor="#ef4444" />
            <stop offset="65%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#f97316" />
          </linearGradient>
          <linearGradient id={rubyDarkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#dc2626" />
            <stop offset="50%" stopColor="#450a0a" />
            <stop offset="100%" stopColor="#991b1b" />
          </linearGradient>

          <linearGradient id={sapphireGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#dbeafe" />
            <stop offset="28%" stopColor="#3b82f6" />
            <stop offset="65%" stopColor="#1e3a8a" />
            <stop offset="100%" stopColor="#2563eb" />
          </linearGradient>
          <linearGradient id={sapphireDarkId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1d4ed8" />
            <stop offset="50%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#1e40af" />
          </linearGradient>

          <linearGradient id={obsidianGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#525252" />
            <stop offset="30%" stopColor="#171717" />
            <stop offset="70%" stopColor="#050505" />
            <stop offset="100%" stopColor="#262626" />
          </linearGradient>

          <linearGradient id={prismGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="18%" stopColor="#f472b6" />
            <stop offset="38%" stopColor="#fde047" />
            <stop offset="58%" stopColor="#38bdf8" />
            <stop offset="78%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>

          <radialGradient id={gemGradId} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#bae6fd" />
            <stop offset="100%" stopColor="#2563eb" />
          </radialGradient>
        </defs>

        <g mask={`url(#${maskId})`}>
          {/* ==============================================================
              LEVEL 1: CRYSTAL ICE SILVER WINGS & DIAMOND CROWN
              ============================================================== */}
          {clampedTier === 1 && (
            <>
              {showBack && (
                <g>
                  {renderSculptedWings(`url(#${iceGradId})`, `url(#${silverGradId})`, `url(#${platGradId})`, '#ffffff', '#64748b', 0.96, 2)}
                  {renderFoldedBanner(`url(#${iceGradId})`, `url(#${sapphireDarkId})`, '#e0f2fe', 4)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${silverGradId})`, '#475569', '#bae6fd')}
                  {renderArmoredRingBezel(`url(#${silverDarkId})`, `url(#${iceGradId})`, `url(#${silverGradId})`, '#ffffff', isCompact)}
                  {renderWingShoulderBrackets(`url(#${platGradId})`, '#475569', '#38bdf8', '#ffffff')}
                  {renderRoyalTiaraCrown(`url(#${platGradId})`, `url(#${iceGradId})`, '#64748b', `url(#${gemGradId})`, '#93c5fd', '#ffffff', '#f8fafc')}

                  <polygon points="103,202 137,202 128,221 120,234 112,221" fill={`url(#${platGradId})`} stroke="#475569" strokeWidth="1.15" />
                  {renderFacetedGem(120, 214, 6.5, 8.2, `url(#${gemGradId})`, '#ffffff')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 7, '#ffffff', '0s')}
                      {renderStarGlint(18, 30, 6, '#bae6fd', '0.8s')}
                      {renderStarGlint(222, 30, 6, '#bae6fd', '1.4s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 2: IMPERIAL SUNBURST GOLD & LAUREL ARCH
              ============================================================== */}
          {clampedTier === 2 && (
            <>
              {showBack && (
                <g>
                  {Array.from({ length: 20 }).map((_, i) => {
                    const angle = (i * 18 * Math.PI) / 180;
                    const tipR = i % 2 === 0 ? 112 : 103;
                    const x1 = 120 + Math.cos(angle - 0.09) * 89;
                    const y1 = 120 + Math.sin(angle - 0.09) * 89;
                    const x2 = 120 + Math.cos(angle) * tipR;
                    const y2 = 120 + Math.sin(angle) * tipR;
                    const x3 = 120 + Math.cos(angle + 0.09) * 89;
                    const y3 = 120 + Math.sin(angle + 0.09) * 89;
                    return (
                      <polygon
                        key={i}
                        points={`${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)}`}
                        fill={i % 2 === 0 ? `url(#${goldGradId})` : `url(#${bronzeGradId})`}
                        stroke="#fffbeb"
                        strokeWidth="0.65"
                      />
                    );
                  })}
                  {renderFoldedBanner(`url(#${goldGradId})`, `url(#${bronzeGradId})`, '#fef08a', 4)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#78350f', '#fef08a')}
                  {renderArmoredRingBezel(`url(#${bronzeGradId})`, `url(#${goldGradId})`, `url(#${goldDeepId})`, '#fffbeb', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#78350f', '#f59e0b', '#fffbeb')}
                  {renderRoyalTiaraCrown(`url(#${goldGradId})`, `url(#${goldDeepId})`, '#78350f', '#f59e0b', '#fde047', '#fffbeb', '#fef08a')}

                  <polygon points="103,202 137,202 128,221 120,234 112,221" fill={`url(#${goldDeepId})`} stroke="#fef08a" strokeWidth="1.2" />
                  {renderFacetedGem(120, 214, 6.2, 7.8, '#f59e0b', '#fffbeb')}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 3: AMETHYST COSMIC HALO & HANGING STAR WINGS
              ============================================================== */}
          {clampedTier === 3 && (
            <>
              {showBack && (
                <g>
                  <ellipse cx="120" cy="18" rx="68" ry="17" fill="none" stroke="#e9d5ff" strokeWidth="3.6" opacity="0.92" />
                  <ellipse cx="120" cy="18" rx="68" ry="17" fill="none" stroke="#a855f7" strokeWidth="1.4" />
                  {renderSculptedWings(`url(#${amethystGradId})`, `url(#${platGradId})`, `url(#${goldGradId})`, '#f3e8ff', '#581c87', 0.99, 4)}
                  {renderFoldedBanner(`url(#${amethystGradId})`, `url(#${amethystDarkId})`, '#fde047', 4)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#4c1d95', '#e9d5ff')}
                  {/* Dangling Star Charms */}
                  <line x1="12" y1="142" x2="12" y2="170" stroke="#fde047" strokeWidth="1" opacity="0.88" />
                  <line x1="228" y1="142" x2="228" y2="170" stroke="#fde047" strokeWidth="1" opacity="0.88" />
                  {renderStarGlint(12, 175, 6.5, '#fde047', '0.2s')}
                  {renderStarGlint(228, 175, 6.5, '#fde047', '0.9s')}

                  {renderArmoredRingBezel(`url(#${amethystDarkId})`, `url(#${amethystGradId})`, `url(#${goldGradId})`, '#fef08a', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#4c1d95', '#c084fc', '#fef08a')}
                  {renderRoyalTiaraCrown(`url(#${goldGradId})`, `url(#${amethystDarkId})`, '#4c1d95', '#a855f7', '#c084fc', '#fef08a', '#f3e8ff')}

                  <polygon points="103,202 137,202 128,221 120,234 112,221" fill={`url(#${goldGradId})`} stroke="#4c1d95" strokeWidth="1.15" />
                  {renderFacetedGem(120, 214, 6.5, 8.5, '#9333ea', '#fef08a')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 8, '#f3e8ff', '0s')}
                      {renderStarGlint(52, 20, 6, '#fde047', '0.7s')}
                      {renderStarGlint(188, 20, 6, '#fde047', '1.3s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 4: EMERALD FOREST & GOLD LAUREL WINGS
              ============================================================== */}
          {clampedTier === 4 && (
            <>
              {showBack && (
                <g>
                  {renderSculptedWings(`url(#${jadeGradId})`, `url(#${goldGradId})`, '#a7f3d0', '#fef08a', '#064e3b', 0.99, 4)}
                  {renderFoldedBanner(`url(#${jadeGradId})`, `url(#${jadeDarkId})`, '#fef08a', 4)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#064e3b', '#34d399')}
                  {renderArmoredRingBezel(`url(#${jadeDarkId})`, `url(#${jadeGradId})`, `url(#${goldGradId})`, '#fef08a', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#064e3b', '#10b981', '#fef08a')}
                  {renderRoyalTiaraCrown(`url(#${goldGradId})`, `url(#${jadeDarkId})`, '#064e3b', '#10b981', '#34d399', '#fef08a', '#a7f3d0')}

                  <ellipse cx="120" cy="214" rx="11.5" ry="14" fill={`url(#${goldGradId})`} stroke="#064e3b" strokeWidth="1.2" />
                  {renderFacetedGem(120, 214, 7, 9.5, '#059669', '#a7f3d0')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 7.5, '#a7f3d0', '0s')}
                      {renderStarGlint(18, 54, 6, '#fde047', '0.9s')}
                      {renderStarGlint(222, 54, 6, '#fde047', '1.5s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 5: ROSE QUARTZ HEART TIARA & PINK WINGS
              ============================================================== */}
          {clampedTier === 5 && (
            <>
              {showBack && (
                <g>
                  <path
                    d="M 52 72 C 36 36, 68 18, 94 38 M 188 72 C 204 36, 172 18, 146 38"
                    fill="none"
                    stroke={`url(#${rosePinkGradId})`}
                    strokeWidth="8.5"
                    strokeLinecap="round"
                  />
                  {renderSculptedWings(`url(#${roseGoldGradId})`, '#ffe4e6', `url(#${rosePinkGradId})`, '#fff1f2', '#9d174d', 0.94, 0)}
                  {renderFoldedBanner(`url(#${rosePinkGradId})`, '#9f1239', '#ffe4e6', 5)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderArmoredRingBezel('#9d174d', `url(#${roseGoldGradId})`, '#fff1f2', '#fbcfe8', isCompact)}
                  <circle cx="27" cy="120" r="10.5" fill={`url(#${goldGradId})`} stroke="#fff1f2" strokeWidth="1.2" />
                  {renderHeartGem(27, 121, 0.72, '#ec4899')}
                  <circle cx="213" cy="120" r="10.5" fill={`url(#${goldGradId})`} stroke="#fff1f2" strokeWidth="1.2" />
                  {renderHeartGem(213, 121, 0.72, '#ec4899')}

                  {renderHeartGem(44, 186, 0.62, '#f43f5e')}
                  {renderHeartGem(196, 186, 0.62, '#f43f5e')}

                  {renderRoyalTiaraCrown(`url(#${roseGoldGradId})`, `url(#${rosePinkGradId})`, '#9f1239', '#ec4899', '#f472b6', '#fff1f2', '#ffe4e6')}
                  {renderHeartGem(120, 21, 0.9, '#ec4899')}
                  {renderHeartGem(68, 10, 0.45, '#f472b6')}
                  {renderHeartGem(172, 10, 0.45, '#f472b6')}

                  <polygon points="100,202 140,202 132,222 120,235 108,222" fill={`url(#${goldGradId})`} stroke="#fff1f2" strokeWidth="1.2" />
                  {renderHeartGem(120, 215, 0.95, '#ec4899')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 7, '#fff1f2', '0s')}
                      {renderStarGlint(38, 60, 6, '#f9a8d4', '0.7s')}
                      {renderStarGlint(202, 60, 6, '#f9a8d4', '1.3s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 6: ROYAL AMETHYST BAROQUE SOVEREIGN CROWN
              ============================================================== */}
          {clampedTier === 6 && (
            <>
              {showBack && (
                <g>
                  <path
                    d="M 32 78 C -4 70, -6 112, 16 120 C -6 128, -4 170, 32 162 C 22 140, 22 100, 32 78 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#4c1d95"
                    strokeWidth="1.4"
                  />
                  <path
                    d="M 208 78 C 244 70, 246 112, 224 120 C 246 128, 244 170, 208 162 C 218 140, 218 100, 208 78 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#4c1d95"
                    strokeWidth="1.4"
                  />
                  {renderFoldedBanner(`url(#${amethystGradId})`, `url(#${amethystDarkId})`, '#fde047', 4)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderArmoredRingBezel(`url(#${goldDeepId})`, `url(#${amethystGradId})`, `url(#${goldGradId})`, '#fef08a', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#4c1d95', '#a855f7', '#fef08a')}

                  {/* Domed Sovereign Velvet Crown */}
                  <path d="M 80 39 C 76 10, 102 2, 120 4 C 138 2, 164 10, 160 39 Z" fill={`url(#${amethystGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="2.3" />
                  <path d="M 120 2 L 120 36" stroke={`url(#${goldGradId})`} strokeWidth="3" />
                  <path d="M 92 10 Q 106 23 104 37" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
                  <path d="M 148 10 Q 134 23 136 37" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
                  <path d="M 78 36 Q 120 30 162 36 L 160 43 Q 120 37 80 43 Z" fill={`url(#${goldGradId})`} stroke="#4c1d95" strokeWidth="1" />
                  <circle cx="120" cy="2" r="5" fill={`url(#${goldGradId})`} stroke="#ffffff" strokeWidth="1" />
                  {renderFacetedGem(120, 21, 6, 8, '#e879f9', '#fef08a')}

                  <path
                    d="M 120 202 C 107 212, 99 218, 101 226 C 110 226, 114 222, 120 237 C 126 222, 130 226, 139 226 C 141 218, 133 212, 120 202 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#4c1d95"
                    strokeWidth="1.2"
                  />
                  {renderFacetedGem(120, 215, 5, 6.5, '#a855f7', '#fef08a')}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 7: CRIMSON RUBY & FLAME PHOENIX WINGS
              ============================================================== */}
          {clampedTier === 7 && (
            <>
              {showBack && (
                <g>
                  {renderSculptedWings(`url(#${goldGradId})`, `url(#${rubyGradId})`, '#f97316', '#fef08a', '#7f1d1d', 1.03, 12)}
                  {renderFoldedBanner(`url(#${rubyGradId})`, `url(#${rubyDarkId})`, '#fef08a', 5)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#7f1d1d', '#fca5a5')}
                  {renderArmoredRingBezel(`url(#${rubyDarkId})`, `url(#${rubyGradId})`, `url(#${goldGradId})`, '#fef08a', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#7f1d1d', '#ef4444', '#fef08a')}

                  <path d="M 78 39 C 75 12, 102 4, 120 4 C 138 4, 165 12, 162 39 Z" fill={`url(#${rubyGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
                  <path d="M 120 2 L 120 36" stroke={`url(#${goldGradId})`} strokeWidth="3.2" />
                  <path d="M 94 11 Q 106 23 104 37" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
                  <path d="M 146 11 Q 134 23 136 37" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2.4" />
                  <path d="M 77 36 Q 120 30 163 36 L 161 43 Q 120 37 79 43 Z" fill={`url(#${goldGradId})`} stroke="#7f1d1d" strokeWidth="1" />
                  <circle cx="120" cy="2" r="5" fill={`url(#${goldGradId})`} stroke="#ffffff" strokeWidth="1" />
                  {renderFacetedGem(120, 20, 6.5, 8.5, '#ef4444', '#fef08a')}

                  <ellipse cx="120" cy="214" rx="11.5" ry="14" fill={`url(#${goldGradId})`} stroke="#7f1d1d" strokeWidth="1.2" />
                  {renderFacetedGem(120, 214, 7, 9.5, '#dc2626', '#fef08a')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 8, '#fde047', '0s')}
                      {renderStarGlint(14, 32, 7, '#fb923c', '0.7s')}
                      {renderStarGlint(226, 32, 7, '#fb923c', '1.3s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 8: ROYAL SAPPHIRE & 24K ARCHANGEL WINGS
              ============================================================== */}
          {clampedTier === 8 && (
            <>
              {showBack && (
                <g>
                  {renderSculptedWings(`url(#${goldGradId})`, `url(#${sapphireGradId})`, '#60a5fa', '#fef08a', '#1e3a8a', 1.03, 9)}
                  {renderFoldedBanner(`url(#${sapphireGradId})`, `url(#${sapphireDarkId})`, '#93c5fd', 5)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#1e3a8a', '#93c5fd')}
                  {renderArmoredRingBezel(`url(#${sapphireDarkId})`, `url(#${sapphireGradId})`, `url(#${goldGradId})`, '#fef08a', isCompact)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#1e3a8a', '#3b82f6', '#fef08a')}
                  {renderRoyalTiaraCrown(`url(#${goldGradId})`, `url(#${goldDeepId})`, '#1e3a8a', '#2563eb', '#60a5fa', '#fef08a', '#bae6fd')}

                  <polygon points="101,203 139,203 130,222 120,236 110,222" fill={`url(#${goldGradId})`} stroke="#1e3a8a" strokeWidth="1.2" />
                  {renderFacetedGem(120, 214, 7, 9, '#1d4ed8', '#bae6fd')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 8, '#fef08a', '0s')}
                      {renderStarGlint(18, 26, 7, '#93c5fd', '0.6s')}
                      {renderStarGlint(222, 26, 7, '#93c5fd', '1.2s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 9: OBSIDIAN EMPEROR & 24K ARMORED WINGS
              ============================================================== */}
          {clampedTier === 9 && (
            <>
              {showBack && (
                <g>
                  {renderSculptedWings(`url(#${obsidianGradId})`, `url(#${goldGradId})`, '#f59e0b', '#fef08a', '#0a0a0a', 1.04, 11)}
                  {renderFoldedBanner(`url(#${obsidianGradId})`, '#000000', '#fde047', 6)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#171717', '#fbbf24')}
                  {renderArmoredRingBezel(`url(#${obsidianGradId})`, `url(#${obsidianGradId})`, `url(#${goldGradId})`, '#fbbf24', isCompact, true)}
                  {renderWingShoulderBrackets(`url(#${obsidianGradId})`, '#fef08a', '#f59e0b', '#fef08a')}

                  <path
                    d="M 72 41 L 78 14 L 90 26 L 98 8 L 110 22 L 120 -4 L 130 22 L 142 8 L 150 26 L 162 14 L 168 41 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#171717"
                    strokeWidth="1.25"
                    strokeLinejoin="round"
                  />
                  <path d="M 74 36 Q 120 30 166 36 L 164 43 Q 120 37 76 43 Z" fill={`url(#${obsidianGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="1.5" />
                  {renderFacetedGem(120, 19, 6.8, 9.2, '#fbbf24', '#ffffff')}
                  {renderFacetedGem(95, 26, 3.8, 5.2, '#262626', '#fef08a')}
                  {renderFacetedGem(145, 26, 3.8, 5.2, '#262626', '#fef08a')}

                  <polygon points="94,204 146,204 136,225 120,238 104,225" fill={`url(#${obsidianGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="2.2" />
                  {renderFacetedGem(120, 218, 6.5, 8.5, '#f59e0b', '#fffbeb')}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -4, 8, '#fef08a', '0s')}
                      {renderStarGlint(18, 22, 7, '#fbbf24', '0.7s')}
                      {renderStarGlint(222, 22, 7, '#fbbf24', '1.4s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}

          {/* ==============================================================
              LEVEL 10 (AND AUTO 11+): SUPREME ULTRA VIP ARCHON SOVEREIGN
              ============================================================== */}
          {clampedTier === 10 && (
            <>
              {showBack && (
                <g>
                  <ellipse cx="120" cy="17" rx="74" ry="18" fill="none" stroke={`url(#${prismGradId})`} strokeWidth="3.2" opacity="0.92" />
                  <path d="M 54 34 A 72 52 0 0 1 186 34" fill="none" stroke={`url(#${goldGradId})`} strokeWidth="2" strokeDasharray="5 4" opacity="0.9" />
                  {renderSculptedWings(`url(#${prismGradId})`, `url(#${goldGradId})`, `url(#${platGradId})`, '#ffffff', '#7e22ce', 1.07, 13)}
                  {renderFoldedBanner(`url(#${prismGradId})`, `url(#${amethystDarkId})`, '#fef08a', 7)}
                </g>
              )}
              {showFront && (
                <g>
                  {renderVeinedLaurel(`url(#${goldGradId})`, '#ffffff', '#67e8f9')}
                  <line x1="10" y1="146" x2="10" y2="176" stroke="#fde047" strokeWidth="1" />
                  <line x1="230" y1="146" x2="230" y2="176" stroke="#fde047" strokeWidth="1" />
                  {renderStarGlint(10, 180, 7, '#67e8f9', '0.2s')}
                  {renderStarGlint(230, 180, 7, '#f472b6', '0.9s')}

                  {renderArmoredRingBezel(`url(#${prismGradId})`, `url(#${goldGradId})`, '#ffffff', '#ffffff', isCompact, true)}
                  {renderWingShoulderBrackets(`url(#${goldGradId})`, '#ffffff', '#06b6d4', '#ffffff')}

                  <path
                    d="M 68 41 L 76 12 L 90 25 L 100 5 L 112 20 L 120 -5 L 128 20 L 140 5 L 150 25 L 164 12 L 172 41 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#ffffff"
                    strokeWidth="1.35"
                    strokeLinejoin="round"
                  />
                  <path d="M 72 36 Q 120 30 168 36 L 166 43 Q 120 37 74 43 Z" fill={`url(#${prismGradId})`} stroke={`url(#${goldGradId})`} strokeWidth="1.5" />
                  {renderFacetedGem(120, 18, 7.2, 10, `url(#${gemGradId})`, '#ffffff')}
                  {renderFacetedGem(94, 25, 4.2, 5.8, '#f43f5e', '#ffffff')}
                  {renderFacetedGem(146, 25, 4.2, 5.8, '#38bdf8', '#ffffff')}

                  <polygon points="94,205 146,205 136,226 120,240 104,226" fill={`url(#${goldGradId})`} stroke="#ffffff" strokeWidth="1.3" />
                  {renderFacetedGem(120, 220, 7.5, 10, `url(#${prismGradId})`, '#ffffff')}

                  {lvl > 10 && (
                    <g>
                      <circle cx="120" cy="120" r="105" fill="none" stroke={`url(#${prismGradId})`} strokeWidth="2" strokeDasharray="4 6" />
                      <rect x="103" y="230" width="34" height="14" rx="7" fill="#000000" stroke={`url(#${goldGradId})`} strokeWidth="1.4" />
                      <text x="120" y="240" textAnchor="middle" fill="#fde047" fontSize="8.5" fontWeight="900" fontFamily="sans-serif">
                        LV.{lvl}
                      </text>
                    </g>
                  )}

                  {!isCompact && (
                    <>
                      {renderStarGlint(120, -5, 9, '#ffffff', '0s')}
                      {renderStarGlint(16, 14, 8, '#fde047', '0.5s')}
                      {renderStarGlint(224, 14, 8, '#67e8f9', '1.0s')}
                      {renderStarGlint(120, 240, 7, '#f9a8d4', '1.5s')}
                    </>
                  )}
                </g>
              )}
            </>
          )}
        </g>
      </svg>
    </div>
  );
};
