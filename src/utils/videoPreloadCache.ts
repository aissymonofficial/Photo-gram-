/**
 * Lightweight Sequential Client Video Pre-Buffer Cache
 * Stores up to 6 already-fetched small video blobs (<= 20MB) in memory so looping,
 * replaying, or swiping between Reels plays directly from RAM with zero network stalls.
 */
import { hasActiveMediaUploads } from './telegramMedia';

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
  if (!srcUrl || !srcUrl.startsWith('/api/media/stream/')) return undefined;
  const hit = blobUrlCache.get(srcUrl);
  if (!hit) return undefined;
  hit.lastUsedAt = Date.now();
  return hit.objectUrl;
}

export function subscribeVideoPreloaded(
  srcUrl: string,
  cb: (blobUrl: string) => void
): () => void {
  let set = listeners.get(srcUrl);
  if (!set) {
    set = new Set();
    listeners.set(srcUrl, set);
  }
  set.add(cb);
  return () => {
    const cur = listeners.get(srcUrl);
    if (cur) {
      cur.delete(cb);
      if (cur.size === 0) listeners.delete(srcUrl);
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
  if (!srcUrl || !srcUrl.startsWith('/api/media/stream/')) return;
  if (priority === 'normal' && isDataSaverActive()) return;
  const key = `${priority}:${srcUrl}`;
  if (warmedServerUrls.has(key) || (priority === 'normal' && warmedServerUrls.has(`high:${srcUrl}`))) {
    return;
  }
  const match = srcUrl.match(/^\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
  if (!match) return;
  const fileId = match[1];
  warmedServerUrls.add(key);
  fetch(`/api/media/warm/${encodeURIComponent(fileId)}?type=video&priority=${priority}`, {
    method: 'GET',
    credentials: 'same-origin',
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
  if (!srcUrl || !srcUrl.startsWith('/api/media/stream/')) return null;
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

  const running = inFlightFetches.get(srcUrl);
  if (running) return running.promise;

  // Keep only 1 sequential prefetch active at a time to protect foreground video bandwidth
  if (inFlightFetches.size >= 1) {
    return null;
  }

  const controller = new AbortController();
  const abortTimer = window.setTimeout(() => controller.abort(), 35000);
  const promise = (async () => {
    try {
      const resp = await fetch(srcUrl, {
        signal: controller.signal,
        credentials: 'same-origin',
      });
      if (!resp.ok) return null;

      const contentLen = Number(resp.headers.get('content-length') || 0);
      if (contentLen > MAX_SINGLE_PREFETCH_BYTES) {
        controller.abort();
        return null;
      }

      const blob = await resp.blob();
      if (!blob || blob.size < 1024 || blob.size > MAX_SINGLE_PREFETCH_BYTES) {
        return null;
      }

      const typedBlob =
        blob.type && blob.type.startsWith('video/')
          ? blob
          : new Blob([blob], { type: 'video/mp4' });
      const objectUrl = URL.createObjectURL(typedBlob);
      blobUrlCache.set(srcUrl, {
        objectUrl,
        size: typedBlob.size,
        lastUsedAt: Date.now(),
      });
      evictIfNeeded();

      const subs = listeners.get(srcUrl);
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
      inFlightFetches.delete(srcUrl);
    }
  })();

  inFlightFetches.set(srcUrl, { promise, controller });
  return promise;
}
