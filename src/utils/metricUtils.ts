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
 * - 0 to 999: Exact integer count (0, 50, 999)
 * - 1,000+: 1K, 1.2K, 25.5K, 100K
 * - 1,000,000+: 1M, 2.5M
 * - 1,000,000,000+: 1B
 */
const formatUnit = (val: number, unit: number, suffix: string): string => {
  const truncated = Math.floor((val / unit) * 10) / 10;
  return String(truncated).replace(/\.0$/, '') + suffix;
};

export const formatNumber = (val: number | undefined | null): string => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  const sign = val < 0 ? '-' : '';
  const num = Math.abs(val);

  if (num >= 1_000_000_000_000) {
    return sign + formatUnit(num, 1_000_000_000_000, 'T');
  }
  if (num >= 1_000_000_000) {
    return sign + formatUnit(num, 1_000_000_000, 'B');
  }
  if (num >= 1_000_000) {
    return sign + formatUnit(num, 1_000_000, 'M');
  }
  if (num >= 1_000) {
    return sign + formatUnit(num, 1_000, 'K');
  }
  return sign + String(Math.floor(num));
};

/**
 * Formats post likes / views / comments count using unified Instagram compact rules:
 * - 0 to 999: Exact integer (50, 999)
 * - 1,000+: 1K, 1.2K, 25.5K, 100K
 * - 1,000,000+: 1M
 */
export const formatPostLikes = (val: number | undefined | null): string => {
  return formatNumber(val);
};

/**
 * Formats exact full integer with locale separators for tap/tooltip reveal.
 */
export const formatExactCount = (val: number | undefined | null): string => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  return Math.floor(val).toLocaleString();
};

/**
 * Guarantees logical post view invariant: a post can never display fewer views than likes.
 */
export const getLogicalPostViews = (
  post?: { viewsCount?: number | null; likesCount?: number | null } | null
): number => {
  if (!post) return 0;
  const views = Math.max(0, Number(post.viewsCount) || 0);
  const likes = Math.max(0, Number(post.likesCount) || 0);
  return Math.max(views, likes);
};

/**
 * Formats user metric respecting custom display strings if set by admin,
 * otherwise falls back to exact number / K / M / B formatting.
 * Supports both (customDisplay, numericValue) and (numericValue, customDisplay).
 */
export const formatUserMetric = (
  param1: number | string | undefined | null,
  param2?: number | string | undefined | null
): string => {
  let customStr: string | undefined;
  let numericVal: number | undefined;

  if (typeof param1 === 'number' && !Number.isNaN(param1)) {
    numericVal = param1;
    if (typeof param2 === 'string' && param2.trim() !== '') {
      customStr = param2.trim();
    }
  } else if (typeof param2 === 'number' && !Number.isNaN(param2)) {
    numericVal = param2;
    if (typeof param1 === 'string' && param1.trim() !== '') {
      customStr = param1.trim();
    }
  } else {
    if (typeof param1 === 'string' && param1.trim() !== '') {
      const n1 = Number(param1);
      if (Number.isNaN(n1)) customStr = param1.trim();
      else numericVal = n1;
    }
    if (typeof param2 === 'string' && param2.trim() !== '') {
      const n2 = Number(param2);
      if (Number.isNaN(n2) && !customStr) customStr = param2.trim();
      else if (!Number.isNaN(n2) && numericVal === undefined) numericVal = n2;
    }
  }

  if (customStr !== undefined && customStr !== '') {
    // Plain integer strings in custom*Display are legacy defaults — always prefer live numericVal
    if (/^\d+$/.test(customStr)) {
      if (numericVal !== undefined) {
        return formatNumber(numericVal);
      }
      return formatNumber(Number(customStr));
    }
    return customStr;
  }

  return formatNumber(numericVal ?? 0);
};
