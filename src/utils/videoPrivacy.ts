import { auth } from '../firebase/config';
import { Post } from '../types';
import { safeLocalStorageSet, compactPostsForCache } from './safeStorage';
import { parseFirestoreDate } from './firestoreUtils';

export interface DeletedVideoArchiveItem {
  archiveId: string;
  videoId: string;
  ownerId: string;
  ownerUsername: string;
  ownerDisplayName: string;
  telegramChannelId: string;
  telegramMessageId: number;
  coverTelegramMessageId?: number;
  telegramFileId: string;
  coverTelegramFileId?: string;
  uniqueMediaId?: string;
  originalCaption: string;
  originalUploadDate: string;
  duration?: number;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  viewsCount: number;
  privacyStatus: 'public' | 'private';
  deletionStatus: 'deleted';
  deletedAt: string;
  deletionOwnerId: string;
  deletionOwnerUsername: string;
  deletionReason: string;
  storageRetentionStatus: 'retained';
  telegramCaptionStatus: 'pending' | 'updated' | 'failed' | 'skipped';
  telegramCaptionError?: string;
  telegramCaptionUpdatedAt?: string;
  deletedPreviewSvgDataUrl: string;
  mediaIds: string[];
  originalPost: Post;
  adminPreviewVideoUrl?: string;
  adminPreviewImageUrl?: string;
}

export interface VideoArchiveAuditLogItem {
  id: string;
  action: string;
  videoId: string;
  ownerId: string;
  actorUid: string;
  actorUsername: string;
  actorIsAdmin: boolean;
  details: string;
  telegramMessageId?: number;
  telegramCaptionStatus?: string;
  createdAt: string;
}

export function isVideoPost(post?: Partial<Post> | null): boolean {
  if (!post) return false;
  return Boolean(
    post.isReel ||
      post.mediaType === 'video' ||
      post.videoUrl ||
      post.mediaItems?.some((m) => m.type === 'video')
  );
}

export function isPostPrivate(post?: Partial<Post> | null): boolean {
  if (!post) return false;
  return post.audience === 'private' || post.privacyStatus === 'private';
}

export function isPostDeleted(post?: Partial<Post> | null): boolean {
  if (!post) return false;
  return post.deletionStatus === 'deleted' || (post as any).deletion_status === 'deleted';
}

async function getVerifiedAuthToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('এই কাজটি করতে অনুগ্রহ করে আপনার আসল অ্যাকাউন্টে লগইন করুন।');
  }
  return user.getIdToken(forceRefresh);
}

function normalizeServerPost(raw: any): Post {
  return {
    ...raw,
    id: String(raw?.id || ''),
    likesCount: Math.max(0, Number(raw?.likesCount) || 0),
    commentsCount: Math.max(0, Number(raw?.commentsCount) || 0),
    sharesCount: Math.max(0, Number(raw?.sharesCount) || 0),
    viewsCount: Math.max(0, Number(raw?.viewsCount) || 0),
    repostsCount: Math.max(0, Number(raw?.repostsCount) || 0),
    savesCount: Math.max(0, Number(raw?.savesCount) || 0),
    createdAt: parseFirestoreDate(raw?.createdAt),
    updatedAt: raw?.updatedAt ? parseFirestoreDate(raw.updatedAt) : undefined,
  } as Post;
}

function removePostFromLocalCaches(postId: string) {
  try {
    const cached: Post[] = JSON.parse(localStorage.getItem('aissymon_custom_posts') || '[]');
    safeLocalStorageSet(
      'aissymon_custom_posts',
      JSON.stringify(compactPostsForCache(cached.filter((p) => p.id !== postId), 20))
    );
    const adminCached: Post[] = JSON.parse(localStorage.getItem('aissymon_admin_posts') || '[]');
    safeLocalStorageSet(
      'aissymon_admin_posts',
      JSON.stringify(compactPostsForCache(adminCached.filter((p) => p.id !== postId), 25))
    );
    window.dispatchEvent(new CustomEvent('aissymon_storage_sync'));
  } catch {}
}

async function authedJsonRequest<T = any>(
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const doFetch = async (token: string) => {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string>),
      Authorization: `Bearer ${token}`,
    };
    if (init.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    return fetch(url, { ...init, headers });
  };

  let token = await getVerifiedAuthToken(false);
  let resp = await doFetch(token);
  if (resp.status === 401) {
    token = await getVerifiedAuthToken(true);
    resp = await doFetch(token);
  }

  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'ব্যাকএন্ড সার্ভার থেকে সঠিক JSON উত্তর পাওয়া যায়নি। দয়া করে Node ব্যাকএন্ড চালু করুন অথবা VITE_API_BASE_URL সেট করুন।'
    );
  }
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.error || `Request failed (${resp.status})`);
  }
  return data as T;
}

export async function changeVideoPrivacy(
  postId: string,
  privacy: 'public' | 'private'
): Promise<{ ok: true; postId: string; privacyStatus: 'public' | 'private'; post: Post }> {
  const data = await authedJsonRequest<{
    ok: true;
    postId: string;
    privacyStatus: 'public' | 'private';
    post: any;
  }>('/api/videos/privacy', {
    method: 'POST',
    body: JSON.stringify({ postId, privacy }),
  });

  const normalized = normalizeServerPost(data.post);
  if (privacy === 'private') {
    removePostFromLocalCaches(postId);
  }
  window.dispatchEvent(
    new CustomEvent('sc_video_privacy_changed', {
      detail: { postId, privacyStatus: data.privacyStatus, post: normalized },
    })
  );
  return {
    ok: true,
    postId: data.postId,
    privacyStatus: data.privacyStatus,
    post: normalized,
  };
}

export async function fetchMyPrivateVideos(): Promise<Post[]> {
  if (!auth.currentUser || auth.currentUser.isAnonymous) return [];
  const data = await authedJsonRequest<{ ok: boolean; videos: any[] }>('/api/videos/private', {
    method: 'GET',
  });
  return Array.isArray(data.videos) ? data.videos.map(normalizeServerPost) : [];
}

export async function softDeleteVideo(
  postId: string,
  reason = 'Deleted by owner',
  options?: { skipAuthorCountDecrement?: boolean }
): Promise<{
  ok: true;
  videoId: string;
  alreadyDeleted?: boolean;
  storageRetentionStatus: 'retained';
  telegramMessageId?: number;
  telegramCaptionStatus: 'pending' | 'updated' | 'failed' | 'skipped';
  telegramCaptionError?: string;
}> {
  const data = await authedJsonRequest<{
    ok: true;
    videoId: string;
    alreadyDeleted?: boolean;
    storageRetentionStatus: 'retained';
    telegramMessageId?: number;
    telegramCaptionStatus: 'pending' | 'updated' | 'failed' | 'skipped';
    telegramCaptionError?: string;
  }>('/api/videos/delete', {
    method: 'POST',
    body: JSON.stringify({
      postId,
      reason,
      skipAuthorCountDecrement: options?.skipAuthorCountDecrement === true,
    }),
  });

  removePostFromLocalCaches(postId);
  window.dispatchEvent(
    new CustomEvent('sc_video_deleted', {
      detail: { postId, telegramCaptionStatus: data.telegramCaptionStatus },
    })
  );
  return data;
}

export async function fetchAdminDeletedVideos(searchQuery = ''): Promise<{
  archives: DeletedVideoArchiveItem[];
  auditLogs: VideoArchiveAuditLogItem[];
  total: number;
}> {
  const qs = searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : '';
  const data = await authedJsonRequest<{
    ok: boolean;
    total: number;
    archives: DeletedVideoArchiveItem[];
    auditLogs: VideoArchiveAuditLogItem[];
  }>(`/api/admin/deleted-videos${qs}`, { method: 'GET' });
  return {
    total: Number(data.total) || 0,
    archives: Array.isArray(data.archives) ? data.archives : [],
    auditLogs: Array.isArray(data.auditLogs) ? data.auditLogs : [],
  };
}

export async function retryAdminDeletedCaption(postId: string): Promise<{
  ok: boolean;
  telegramCaptionStatus: 'updated' | 'failed' | 'skipped';
  telegramCaptionError?: string;
}> {
  return authedJsonRequest(`/api/admin/deleted-videos/${encodeURIComponent(postId)}/retry-caption`, {
    method: 'POST',
  });
}

export async function restoreAdminDeletedVideo(postId: string): Promise<{
  ok: boolean;
  videoId: string;
  privacyStatus: 'public' | 'private';
}> {
  const data = await authedJsonRequest<{
    ok: boolean;
    videoId: string;
    privacyStatus: 'public' | 'private';
  }>(`/api/admin/deleted-videos/${encodeURIComponent(postId)}/restore`, {
    method: 'POST',
  });
  window.dispatchEvent(
    new CustomEvent('sc_video_restored', {
      detail: { postId: data.videoId, privacyStatus: data.privacyStatus },
    })
  );
  return data;
}
