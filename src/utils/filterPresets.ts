export interface FilterPreset {
  name: string;
  filterClass: string;
}

export const FILTER_PRESETS: FilterPreset[] = [
  { name: 'Normal', filterClass: 'filter-none' },
  { name: 'Clarendon', filterClass: 'contrast-125 saturate-125 brightness-105' },
  { name: 'Juno', filterClass: 'contrast-115 saturate-140 hue-rotate-5' },
  { name: 'Ludwig', filterClass: 'contrast-105 brightness-110 saturate-90' },
  { name: 'Valencia', filterClass: 'sepia-[0.25] contrast-110 brightness-105' },
  { name: 'Noir', filterClass: 'grayscale contrast-135 brightness-95' },
  { name: 'Warm', filterClass: 'sepia-[0.35] saturate-130 hue-rotate-[-10deg]' },
  { name: 'Cyber', filterClass: 'contrast-130 saturate-150 hue-rotate-30' },
];

export const FILTER_CLASSES: Record<string, string> = {
  Normal: 'filter-none',
  Clarendon: 'contrast-125 saturate-125 brightness-105',
  Juno: 'contrast-115 saturate-140 hue-rotate-5',
  Ludwig: 'contrast-105 brightness-110 saturate-90',
  Valencia: 'sepia-[0.25] contrast-110 brightness-105',
  Noir: 'grayscale contrast-135 brightness-95',
  Sepia: 'sepia contrast-115',
  Warm: 'sepia-[0.35] saturate-130 hue-rotate-[-10deg]',
  Cyber: 'contrast-130 saturate-150 hue-rotate-30',
};

export const FILTER_CANVAS_CSS: Record<string, string> = {
  Normal: 'none',
  Clarendon: 'contrast(1.25) saturate(1.25) brightness(1.05)',
  Juno: 'contrast(1.15) saturate(1.4) hue-rotate(5deg)',
  Ludwig: 'contrast(1.05) brightness(1.1) saturate(0.9)',
  Valencia: 'sepia(0.25) contrast(1.1) brightness(1.05)',
  Noir: 'grayscale(1) contrast(1.35) brightness(0.95)',
  Sepia: 'sepia(1) contrast(1.15)',
  Warm: 'sepia(0.35) saturate(1.3) hue-rotate(-10deg)',
  Cyber: 'contrast(1.3) saturate(1.5) hue-rotate(30deg)',
};
