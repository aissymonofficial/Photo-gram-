/**
 * Utility to recursively sanitize data before writing to Firestore.
 * Firestore throws a runtime error if any field value is `undefined`.
 * This helper strips all undefined keys safely so real-time writes never fail.
 */
export function sanitizeFirestoreData<T extends Record<string, any>>(obj: T): Record<string, any> {
  if (!obj || typeof obj !== 'object') return obj;
  const clean: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) {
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
    } else {
      clean[key] = val;
    }
  }
  return clean;
}
