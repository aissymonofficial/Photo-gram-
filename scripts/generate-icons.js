import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

// 1. Standard App Icon SVG (512x512)
// Unique Photogram design: Modern Sunset-Neon Prism with dual-aperture optic lens and top-right crystal viewfinder
const standardSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <!-- Background Gradient: Rich Luxury Sunset to Neon Prism -->
    <linearGradient id="bgGrad" x1="12%" y1="92%" x2="88%" y2="8%">
      <stop offset="0%" stop-color="#49108B"/>
      <stop offset="28%" stop-color="#7E179B"/>
      <stop offset="55%" stop-color="#E21818"/>
      <stop offset="78%" stop-color="#FF5200"/>
      <stop offset="100%" stop-color="#FFD600"/>
    </linearGradient>

    <!-- Ambient Top Highlight -->
    <radialGradient id="topHighlight" cx="30%" cy="20%" r="65%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>

    <!-- Lens Glass Prism Reflection -->
    <linearGradient id="lensShine" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00F0FF" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#FF007A" stop-opacity="0.8"/>
    </linearGradient>

    <!-- Shadow for Glyph Depth -->
    <filter id="softGlow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="8" stdDeviation="12" flood-color="#000000" flood-opacity="0.35"/>
    </filter>
  </defs>

  <!-- Base Rounded Background -->
  <rect width="512" height="512" rx="118" fill="url(#bgGrad)"/>
  <rect width="512" height="512" rx="118" fill="url(#topHighlight)"/>

  <!-- Subtle Outer Border Accent for High-DPI screens -->
  <rect x="4" y="4" width="504" height="504" rx="114" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity="0.22"/>

  <!-- Main Camera Housing (Unique rounded squircle with optical notch) -->
  <g filter="url(#softGlow)">
    <!-- Outer Camera Box -->
    <rect x="106" y="106" width="300" height="300" rx="76" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round"/>

    <!-- Lens Outer Ring -->
    <circle cx="256" cy="256" r="76" fill="none" stroke="#FFFFFF" stroke-width="24"/>

    <!-- Lens Inner Optical Aperture Ring -->
    <circle cx="256" cy="256" r="44" fill="none" stroke="url(#lensShine)" stroke-width="7" stroke-dasharray="14 8"/>

    <!-- Lens Center Pupil with Light Catch Dot -->
    <circle cx="256" cy="256" r="16" fill="#FFFFFF"/>
    <circle cx="264" cy="248" r="5" fill="#00F0FF"/>

    <!-- Top-Right Luminous Flash / Viewfinder Sensor -->
    <circle cx="344" cy="168" r="17" fill="#FFFFFF"/>
    <circle cx="344" cy="168" r="23" fill="none" stroke="#FFD600" stroke-width="3" stroke-opacity="0.8"/>

    <!-- Original Photogram Accent: Top Horizon Shutter Line Indicator -->
    <line x1="228" y1="138" x2="284" y2="138" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-opacity="0.95"/>
  </g>
</svg>`;

// 2. Maskable App Icon SVG (512x512)
// Full-bleed background with 20% safe margin so Android squircle/circle masks do not clip the camera glyph
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGradMask" x1="10%" y1="90%" x2="90%" y2="10%">
      <stop offset="0%" stop-color="#49108B"/>
      <stop offset="28%" stop-color="#7E179B"/>
      <stop offset="55%" stop-color="#E21818"/>
      <stop offset="78%" stop-color="#FF5200"/>
      <stop offset="100%" stop-color="#FFD600"/>
    </linearGradient>

    <radialGradient id="topHighlightMask" cx="30%" cy="20%" r="65%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.3"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>

    <linearGradient id="lensShineMask" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00F0FF" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#FF007A" stop-opacity="0.8"/>
    </linearGradient>

    <filter id="softGlowMask" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#000000" flood-opacity="0.3"/>
    </filter>
  </defs>

  <!-- Full-bleed background extending to all edges -->
  <rect width="512" height="512" fill="url(#bgGradMask)"/>
  <rect width="512" height="512" fill="url(#topHighlightMask)"/>

  <!-- Centered inside 76% safe-zone -->
  <g transform="translate(256, 256) scale(0.76) translate(-256, -256)" filter="url(#softGlowMask)">
    <!-- Outer Camera Box -->
    <rect x="106" y="106" width="300" height="300" rx="76" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round"/>

    <!-- Lens Outer Ring -->
    <circle cx="256" cy="256" r="76" fill="none" stroke="#FFFFFF" stroke-width="24"/>

    <!-- Lens Inner Optical Aperture Ring -->
    <circle cx="256" cy="256" r="44" fill="none" stroke="url(#lensShineMask)" stroke-width="7" stroke-dasharray="14 8"/>

    <!-- Lens Center Pupil with Light Catch Dot -->
    <circle cx="256" cy="256" r="16" fill="#FFFFFF"/>
    <circle cx="264" cy="248" r="5" fill="#00F0FF"/>

    <!-- Top-Right Luminous Flash / Viewfinder Sensor -->
    <circle cx="344" cy="168" r="17" fill="#FFFFFF"/>
    <circle cx="344" cy="168" r="23" fill="none" stroke="#FFD600" stroke-width="3" stroke-opacity="0.8"/>

    <!-- Top Horizon Shutter Line Indicator -->
    <line x1="228" y1="138" x2="284" y2="138" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-opacity="0.95"/>
  </g>
</svg>`;

async function generate() {
  const publicDir = path.resolve('public');
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // Save raw SVG files
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), standardSvg, 'utf-8');
  fs.writeFileSync(path.join(publicDir, 'icon-maskable.svg'), maskableSvg, 'utf-8');
  console.log('Saved SVG icons');

  // Generate 512x512 standard PNG
  await sharp(Buffer.from(standardSvg))
    .resize(512, 512)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'pwa-512x512.png'));
  console.log('Generated pwa-512x512.png');

  // Generate 192x192 standard PNG
  await sharp(Buffer.from(standardSvg))
    .resize(192, 192)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'pwa-192x192.png'));
  console.log('Generated pwa-192x192.png');

  // Generate 512x512 maskable PNG
  await sharp(Buffer.from(maskableSvg))
    .resize(512, 512)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'));
  console.log('Generated pwa-maskable-512x512.png');

  // Generate 180x180 Apple Touch Icon PNG
  await sharp(Buffer.from(standardSvg))
    .resize(180, 180)
    .png({ quality: 100, compressionLevel: 9 })
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
  console.log('Generated apple-touch-icon.png');

  // Generate 64x64 favicon PNG
  await sharp(Buffer.from(standardSvg))
    .resize(64, 64)
    .png()
    .toFile(path.join(publicDir, 'favicon.png'));
  console.log('Generated favicon.png');

  // Copy favicon.png to favicon.ico as a fallback
  fs.copyFileSync(path.join(publicDir, 'favicon.png'), path.join(publicDir, 'favicon.ico'));
  console.log('Generated favicon.ico');

  console.log('All icons generated successfully!');
}

generate().catch(err => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
