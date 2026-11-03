/**
 * Smart Metric Formatter and Parser
 * Converts raw numbers, abbreviated strings ('10.5M', '1.2B', '500K+'), 
 * and custom keyboard strings ('👑 VIP 1M', 'Infinite', '99,999,999')
 * into formatted display values and numeric counts.
 */
export const parseMetricInput = (
  input: string | number | undefined, 
  fallbackNum: number = 0
): { numeric: number; display: string } => {
  if (input === undefined || input === null) {
    return { numeric: fallbackNum, display: formatNumber(fallbackNum) };
  }

  const str = String(input).trim();
  if (!str) {
    return { numeric: 0, display: '0' };
  }

  // Check for shorthand notations like 10M, 5.5M, 100K, 2B, 100k+, etc.
  const cleanStr = str.replace(/,/g, '');
  const multiplierMatch = cleanStr.match(/^([\d.]+)\s*([kKmMbBtT])\+?$/);
  if (multiplierMatch) {
    const numPart = parseFloat(multiplierMatch[1]);
    const unit = multiplierMatch[2].toLowerCase();
    let multiplier = 1;
    if (unit === 'k') multiplier = 1_000;
    else if (unit === 'm') multiplier = 1_000_000;
    else if (unit === 'b') multiplier = 1_000_000_000;
    else if (unit === 't') multiplier = 1_000_000_000_000;
    const numeric = Math.round(numPart * multiplier);
    return { numeric, display: str };
  }

  // Pure integer/float with optional commas or symbols
  const numericOnly = parseFloat(cleanStr.replace(/[^\d.]/g, ''));
  if (!isNaN(numericOnly)) {
    return { numeric: Math.round(numericOnly), display: str };
  }

  // Custom text/symbols entered by admin
  return { numeric: fallbackNum, display: str };
};

/**
 * Formats numbers according to Instagram standard:
 * - 0 to 999: Exact integer count (0, 1, 45, 999)
 * - 1,000+: 1K, 1.2K, 10.5K, 100K
 * - 1,000,000+: 1M, 2.5M
 * - 1,000,000,000+: 1B
 */
export const formatNumber = (val: number | undefined | null): string => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  const num = Math.abs(val);

  if (num >= 1_000_000_000_000) {
    return (val / 1_000_000_000_000).toFixed(1).replace(/\.0$/, '') + 'T';
  }
  if (num >= 1_000_000_000) {
    return (val / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  }
  if (num >= 1_000_000) {
    return (val / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 1_000) {
    return (val / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return String(Math.floor(val));
};

/**
 * Formats post likes count:
 * - Below 10,000 (< 10000): shows exact number with commas (e.g. 0, 1, 999, 5,420, 9,999)
 * - 10,000 and above (>= 10000): shows 10K, 10.5K, 25K, 1M, 2.5M, etc.
 */
export const formatPostLikes = (val: number | undefined | null): string => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  const num = Math.abs(val);

  if (num >= 1_000_000_000) {
    return (val / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  }
  if (num >= 1_000_000) {
    return (val / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  }
  if (num >= 10_000) {
    return (val / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  }
  return val.toLocaleString();
};

/**
 * Formats user metric respecting custom display strings if set by admin,
 * otherwise falls back to exact number / K / M / B formatting.
 * Flexible signature supports (customDisplay, numericValue) or (numericValue, customDisplay).
 */
export const formatUserMetric = (
  param1: number | string | undefined | null,
  param2?: number | string | undefined | null
): string => {
  let customStr: string | undefined;
  let numericVal: number | undefined;

  if (typeof param1 === 'string' && isNaN(Number(param1))) {
    customStr = param1;
    numericVal = typeof param2 === 'number' ? param2 : Number(param2) || 0;
  } else if (typeof param2 === 'string' && isNaN(Number(param2))) {
    customStr = param2;
    numericVal = typeof param1 === 'number' ? param1 : Number(param1) || 0;
  } else {
    // If both are numbers or numeric strings
    if (typeof param1 === 'string' && param1.trim() !== '' && isNaN(Number(param1))) {
      customStr = param1;
    } else if (typeof param2 === 'string' && param2.trim() !== '' && isNaN(Number(param2))) {
      customStr = param2;
    }
    numericVal = typeof param1 === 'number' ? param1 : typeof param2 === 'number' ? param2 : (Number(param1) || Number(param2) || 0);
  }

  if (customStr !== undefined && customStr !== null && customStr.trim() !== '') {
    return customStr.trim();
  }

  return formatNumber(numericVal ?? 0);
};

