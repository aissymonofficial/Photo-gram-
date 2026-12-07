/**
 * Utility to recursively sanitize data before writing to Firestore.
 * Firestore throws a runtime error if any field value is `undefined`, `NaN`, or `Infinity`.
 */
export function sanitizeFirestoreData<T extends Record<string, any>>(obj: T): Record<string, any> {
  if (!obj || typeof obj !== 'object') return obj;
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) {
      continue;
    }
    if (typeof val === 'number' && !Number.isFinite(val)) {
      continue;
    }
    if (
      val &&
      typeof val === 'object' &&
      !(val instanceof Date) &&
      !('nanoseconds' in val) &&
      !('toMillis' in val) &&
      !Array.isArray(val)
    ) {
      clean[key] = sanitizeFirestoreData(val);
    } else if (Array.isArray(val)) {
      clean[key] = val
        .filter((item) => item !== undefined && (typeof item !== 'number' || Number.isFinite(item)))
        .map((item) =>
          item && typeof item === 'object' && !(item instanceof Date)
            ? sanitizeFirestoreData(item)
            : item
        );
    } else {
      clean[key] = val;
    }
  }
  return clean;
}
