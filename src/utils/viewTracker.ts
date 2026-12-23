import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const VIEW_TTL_MS = 30 * 60 * 1000;
const MAX_TRACKED_VIEWS = 200;
const STORAGE_KEY = 'sc_viewed_posts_ttl_v1';

const viewedPostsSession = new Set<string>();

function readPersistedViewMap(): Record<string, number> {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistedViewMap(map: Record<string, number>): void {
  try {
    const now = Date.now();
    const entries = Object.entries(map)
      .filter(([, ts]) => typeof ts === 'number' && now - ts < VIEW_TTL_MS)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_TRACKED_VIEWS);
    const compacted = Object.fromEntries(entries);
    const serialized = JSON.stringify(compacted);
    sessionStorage.setItem(STORAGE_KEY, serialized);
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {}
}

function wasRecentlyViewed(postId: string): boolean {
  if (viewedPostsSession.has(postId)) return true;
  const map = readPersistedViewMap();
  const lastTs = map[postId];
  return typeof lastTs === 'number' && Date.now() - lastTs < VIEW_TTL_MS;
}

function markViewed(postId: string): void {
  viewedPostsSession.add(postId);
  const map = readPersistedViewMap();
  map[postId] = Date.now();
  writePersistedViewMap(map);
}

function unmarkViewed(postId: string): void {
  viewedPostsSession.delete(postId);
  const map = readPersistedViewMap();
  if (postId in map) {
    delete map[postId];
    writePersistedViewMap(map);
  }
}

/**
 * Increments a post/reel's Firestore viewsCount once per 30-min TTL window when genuinely viewed.
 * Uses updateDoc (never setDoc merge) so deleted posts can never become ghost documents.
 */
export async function recordPostView(postId?: string | null): Promise<void> {
  const cleanId = typeof postId === 'string' ? postId.trim() : '';
  if (!cleanId || !auth.currentUser || wasRecentlyViewed(cleanId)) return;
  markViewed(cleanId);

  try {
    await updateDoc(doc(db, 'posts', cleanId), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Allow retry later only on transient failures (deleted/missing posts stay skipped in memory)
    unmarkViewed(cleanId);
    viewedPostsSession.add(cleanId);
  }
}
