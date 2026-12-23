function isFirestoreSpecialObject(val: any): boolean {
  if (!val || typeof val !== 'object') return false;
  return (
    val instanceof Date ||
    'nanoseconds' in val ||
    'toMillis' in val ||
    typeof val.toDate === 'function' ||
    '_methodName' in val ||
    'isEqual' in val
  );
}

/**
 * Utility to recursively sanitize data before writing to Firestore.
 * Firestore throws a runtime error if any field value is `undefined`, `NaN`, or `Infinity`.
 * Preserves Firestore Timestamp & FieldValue sentinels (serverTimestamp, increment, arrayUnion, etc.).
 */
export function sanitizeFirestoreData<T extends Record<string, any>>(obj: T): Record<string, any> {
  if (!obj || typeof obj !== 'object') return obj;
  if (isFirestoreSpecialObject(obj)) return obj;
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) {
      continue;
    }
    if (typeof val === 'number' && !Number.isFinite(val)) {
      continue;
    }
    if (val && typeof val === 'object' && !isFirestoreSpecialObject(val) && !Array.isArray(val)) {
      clean[key] = sanitizeFirestoreData(val);
    } else if (Array.isArray(val)) {
      clean[key] = val
        .filter((item) => item !== undefined && (typeof item !== 'number' || Number.isFinite(item)))
        .map((item) =>
          item && typeof item === 'object' && !isFirestoreSpecialObject(item)
            ? sanitizeFirestoreData(item)
            : item
        );
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

/**
 * Checks whether a raw Firestore date value contains a concrete timestamp
 * (as opposed to null/undefined or an unresolved serverTimestamp sentinel).
 */
export function hasValidTimestamp(val: any): boolean {
  if (val === null || val === undefined) return false;
  if (val instanceof Date) return !Number.isNaN(val.getTime());
  if (typeof val === 'number') return Number.isFinite(val) && val > 0;
  if (typeof val === 'string') {
    const t = new Date(val).getTime();
    return !Number.isNaN(t);
  }
  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      try {
        const d = val.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime());
      } catch {
        return false;
      }
    }
    if (typeof val.seconds === 'number' || typeof val._seconds === 'number') return true;
  }
  return false;
}

/**
 * Extracts a creation epoch ms embedded inside IDs like `post_1734567890123_abc`.
 */
export function extractTimestampFromId(id?: string | null): number | null {
  if (!id || typeof id !== 'string') return null;
  const match = id.match(/(?:post|reel|story|comment|msg)_(\d{12,15})(?:_|$)/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 1_000_000_000_000 ? parsed : null;
}

/**
 * Resolves a deterministic createdAt Date across real-time Firestore snapshots so
 * posts with pending/missing serverTimestamp never jump to Date.now() on every snapshot.
 */
export function resolveStableCreatedAt(
  rawVal: any,
  existingCreatedAt?: any,
  id?: string | null
): Date {
  if (hasValidTimestamp(rawVal)) {
    return parseFirestoreDate(rawVal, 0);
  }
  if (hasValidTimestamp(existingCreatedAt)) {
    return parseFirestoreDate(existingCreatedAt, 0);
  }
  const fromId = extractTimestampFromId(id);
  if (fromId !== null) {
    return new Date(fromId);
  }
  return new Date(0);
}

/**
 * Safely parses Firestore Timestamps, serialized { seconds } objects, Date instances,
 * ISO strings, or fallback sentinel objects without ever returning an Invalid Date.
 */
export function parseFirestoreDate(val: any, fallbackMs: number = Date.now()): Date {
  if (val === null || val === undefined) {
    return new Date(fallbackMs);
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? new Date(fallbackMs) : val;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? new Date(val) : new Date(fallbackMs);
  }
  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      try {
        const d = val.toDate();
        if (d instanceof Date && !Number.isNaN(d.getTime())) return d;
      } catch {}
    }
    if (typeof val.seconds === 'number') {
      return new Date(val.seconds * 1000 + Math.floor((val.nanoseconds || 0) / 1e6));
    }
    if (typeof val._seconds === 'number') {
      return new Date(val._seconds * 1000 + Math.floor((val._nanoseconds || 0) / 1e6));
    }
    return new Date(fallbackMs);
  }
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? new Date(fallbackMs) : parsed;
}
