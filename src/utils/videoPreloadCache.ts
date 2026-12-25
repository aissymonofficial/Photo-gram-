/**
 * Lightweight Sequential Client Video Pre-Buffer Cache
 * Stores up to 6 already-fetched small video blobs (<= 20MB) in memory so looping,
 * replaying, or swiping between Reels plays directly from RAM with zero network stalls.
 */
import { hasActiveMediaUploads } from './telegramMedia';
import { isMediaStreamUrl, extractMediaStreamFileId, resolveApiUrl } from './apiConfig';

interface CacheEntry {
  objectUrl: string;
  size: number;
  lastUsedAt: number;
}

function isLowMemoryDevice(): boolean {
  try {
    const dm = (navigator as any)?.deviceMemory;
    return typeof dm === 'number' && dm <= 2;
  } catch {
    return false;
  }
}

const MAX_CACHE_ENTRIES = isLowMemoryDevice() ? 2 : 6;
const MAX_TOTAL_BYTES = isLowMemoryDevice() ? 18 * 1024 * 1024 : 60 * 1024 * 1024;
const MAX_SINGLE_PREFETCH_BYTES = isLowMemoryDevice() ? 10 * 1024 * 1024 : 20 * 1024 * 1024;

const blobUrlCache = new Map<string, CacheEntry>();
const inFlightFetches = new Map<string, { promise: Promise<string | null>; controller: AbortController }>();

const listeners = new Map<string, Set<(blobUrl: string) => void>>();

function getTotalCachedBytes(): number {
  let sum = 0;
  for (const entry of blobUrlCache.values()) {
    sum += entry.size;
  }
  return sum;
}

function evictIfNeeded() {
  while (
    blobUrlCache.size > MAX_CACHE_ENTRIES ||
    (blobUrlCache.size > 1 && getTotalCachedBytes() > MAX_TOTAL_BYTES)
  ) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [k, v] of blobUrlCache.entries()) {
      if (v.lastUsedAt < oldestTime) {
        oldestTime = v.lastUsedAt;
        oldestKey = k;
      }
    }
    if (!oldestKey) break;
    const evicted = blobUrlCache.get(oldestKey);
    blobUrlCache.delete(oldestKey);
    if (evicted) {
      try {
        URL.revokeObjectURL(evicted.objectUrl);
      } catch {}
    }
  }
}

export function getCachedVideoBlobUrl(srcUrl?: string): string | undefined {
  if (!srcUrl || !isMediaStreamUrl(srcUrl)) return undefined;
  const key = resolveApiUrl(srcUrl);
  const hit = blobUrlCache.get(key) || blobUrlCache.get(srcUrl);
  if (!hit) return undefined;
  hit.lastUsedAt = Date.now();
  return hit.objectUrl;
}

/**
 * Drops a cached Blob URL when `<video>` fails to decode/play it so the caller
 * can retry cleanly against the live `/api/media/stream/*` endpoint.
 */
export function evictCachedVideoBlobUrl(srcUrl?: string): void {
  if (!srcUrl) return;
  const key = resolveApiUrl(srcUrl);
  for (const candidateKey of [key, srcUrl]) {
    const entry = blobUrlCache.get(candidateKey);
    if (entry) {
      blobUrlCache.delete(candidateKey);
      try {
        URL.revokeObjectURL(entry.objectUrl);
      } catch {}
    }
  }
}

export function subscribeVideoPreloaded(
  srcUrl: string,
  cb: (blobUrl: string) => void
): () => void {
  const key = resolveApiUrl(srcUrl);
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(cb);
  return () => {
    const cur = listeners.get(key);
    if (cur) {
      cur.delete(cb);
      if (cur.size === 0) listeners.delete(key);
    }
  };
}

const warmedServerUrls = new Set<string>();

function isDataSaverActive(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('social_city_data_saver') === 'true') {
      return true;
    }
    const conn = (navigator as any)?.connection;
    if (conn?.saveData === true) return true;
  } catch {}
  return false;
}

function isConstrainedNetwork(): boolean {
  try {
    const conn = (navigator as any)?.connection;
    const eff = String(conn?.effectiveType || '').toLowerCase();
    return eff === 'slow-2g' || eff === '2g' || eff === '3g';
  } catch {
    return false;
  }
}

/**
 * Extracts fileId from `/api/media/stream/:fileId` and gently warms the server disk cache
 * once per URL so initial playback or upcoming slides start in <2ms from local disk.
 */
export function warmMediaOnServer(srcUrl?: string, priority: 'high' | 'normal' = 'normal'): void {
  if (!srcUrl || !isMediaStreamUrl(srcUrl)) return;
  if (priority === 'normal' && isDataSaverActive()) return;
  const key = `${priority}:${srcUrl}`;
  if (warmedServerUrls.has(key) || (priority === 'normal' && warmedServerUrls.has(`high:${srcUrl}`))) {
    return;
  }
  const fileId = extractMediaStreamFileId(srcUrl);
  if (!fileId) return;
  warmedServerUrls.add(key);
  fetch(resolveApiUrl(`/api/media/warm/${encodeURIComponent(fileId)}?type=video&priority=${priority}`), {
    method: 'GET',
  }).catch(() => {
    warmedServerUrls.delete(key);
  });
}

/**
 * Prefetches a streamed video cleanly into an in-memory Blob URL.
 * Designed to be triggered ONLY AFTER the currently active video is already buffered/playing
 * so background prefetch never competes with foreground playback sockets.
 */
export async function prefetchVideoSequential(srcUrl?: string): Promise<string | null> {
  if (!srcUrl || !isMediaStreamUrl(srcUrl)) return null;
  if (isDataSaverActive()) return null;
  // On constrained cellular networks, warm server LRU disk cache instead of pulling full blobs into RAM
  if (isConstrainedNetwork()) {
    warmMediaOnServer(srcUrl, 'normal');
    return null;
  }

  const existing = getCachedVideoBlobUrl(srcUrl);
  if (existing) return existing;

  // Yield network sockets completely whenever user is uploading media
  if (hasActiveMediaUploads()) return null;

  const cacheKey = resolveApiUrl(srcUrl);
  const running = inFlightFetches.get(cacheKey);
  if (running) return running.promise;

  // Keep only 1 sequential prefetch active at a time to protect foreground video bandwidth
  if (inFlightFetches.size >= 1) {
    return null;
  }

  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 35000);
  const promise = (async () => {
    try {
      const resp = await fetch(cacheKey, {
        signal: controller.signal,
      });
      if (!resp.ok) return null;

      // Never wrap SPA fallback HTML or JSON error payloads as `video/mp4`
      const respMime = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (
        !respMime ||
        respMime.startsWith('text/') ||
        respMime === 'application/json' ||
        respMime.includes('html') ||
        respMime.includes('xml') ||
        (!respMime.startsWith('video/') && respMime !== 'application/octet-stream')
      ) {
        return null;
      }

      const contentLen = Number(resp.headers.get('content-length') || 0);
      if (contentLen > MAX_SINGLE_PREFETCH_BYTES) {
        controller.abort();
        return null;
      }

      const blob = await resp.blob();
      if (!blob || blob.size < 1024 || blob.size > MAX_SINGLE_PREFETCH_BYTES) {
        return null;
      }

      // Sniff first bytes when server reported generic octet-stream to rule out HTML/JSON
      if (respMime === 'application/octet-stream') {
        const headText = (await blob.slice(0, 64).text()).trimStart().toLowerCase();
        if (headText.startsWith('<!doctype') || headText.startsWith('<html') || headText.startsWith('{')) {
          return null;
        }
      }

      const typedBlob =
        blob.type && blob.type.startsWith('video/')
          ? blob
          : new Blob([blob], { type: respMime.startsWith('video/') ? respMime : 'video/mp4' });
      const objectUrl = URL.createObjectURL(typedBlob);
      blobUrlCache.set(cacheKey, {
        objectUrl,
        size: typedBlob.size,
        lastUsedAt: Date.now(),
      });
      evictIfNeeded();

      const subs = listeners.get(cacheKey);
      if (subs) {
        subs.forEach((cb) => {
          try {
            cb(objectUrl);
          } catch {}
        });
      }
      return objectUrl;
    } catch {
      return null;
    } finally {
      window.clearTimeout(abortTimer);
      inFlightFetches.delete(cacheKey);
    }
  })();

  inFlightFetches.set(cacheKey, { promise, controller });
  return promise;
}
