/**
 * Shared media URL, thumbnail, and upload format validation utilities.
 * Keeps video/image classification consistent across upload modals, feeds,
 * grids, archive/saved modals, and the Worker/Express API contract.
 */

const VIDEO_EXT_RE = /\.(mp4|m4v|webm|mov|mkv|3gp|3g2|avi|ogv|mpeg|mpg)(?:[?#]|$)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|svg)(?:[?#]|$)/i;

/**
 * Maximum file size supported by the standard Telegram Cloud Bot API
 * for both bot uploads and `getFile` downloads.
 */
export const TELEGRAM_CLOUD_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Maximum total video size supported via multi-part chunked Telegram manifest storage.
 * Files > 18 MB are automatically split into 8 MB parts and streamed seamlessly via HTTP 206 Range.
 */
export const MAX_CHUNKED_VIDEO_BYTES = 2 * 1024 * 1024 * 1024;

export function isBlobOrLocalUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim().toLowerCase();
  return trimmed.startsWith('blob:') || trimmed.startsWith('file:');
}

export function isVideoStreamUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:video/')) return true;
  if (lower.startsWith('data:image/')) return false;

  // Check explicit query param `?type=video` or `&type=video`
  try {
    const base =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost';
    const parsed = new URL(trimmed, base);
    const typeParam = (parsed.searchParams.get('type') || '').toLowerCase();
    if (typeParam === 'video') return true;
    if (typeParam === 'image' || typeParam === 'photo' || typeParam === 'cover') return false;
    if (VIDEO_EXT_RE.test(parsed.pathname)) return true;
    if (IMAGE_EXT_RE.test(parsed.pathname)) return false;
  } catch {
    if (/[?&]type=video(?:&|$)/i.test(lower)) return true;
    if (/[?&]type=(?:image|photo|cover)(?:&|$)/i.test(lower)) return false;
    if (VIDEO_EXT_RE.test(lower)) return true;
  }

  // Telegram Bot API video file_ids frequently start with `BAAC` (videos)
  // while photos start with `AgAC`. Only use this as a fallback when no
  // explicit type parameter was present.
  const tgMatch = trimmed.match(/\/api\/media\/stream\/([A-Za-z0-9_-]+)/);
  if (tgMatch && tgMatch[1]) {
    if (tgMatch[1].startsWith('BAAC')) return true;
  }

  return false;
}

export function isImageLikeUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (isBlobOrLocalUrl(trimmed)) return false;
  if (isVideoStreamUrl(trimmed)) return false;
  return true;
}

export interface MediaPostLike {
  mediaType?: string | null;
  imageUrl?: string | null;
  coverImageUrl?: string | null;
  thumbnailUrl?: string | null;
  videoUrl?: string | null;
  mediaItems?: Array<{ url?: string | null; type?: string | null; thumbnailUrl?: string | null; coverImageUrl?: string | null }> | null;
}

/**
 * Returns the best safe image URL for a post thumbnail/poster, strictly
 * excluding video stream URLs and local `blob:` URLs.
 */
export function getPostImageThumb(post?: MediaPostLike | null): string {
  if (!post) return '';

  const candidates: Array<string | null | undefined> = [
    post.coverImageUrl,
    post.thumbnailUrl,
    post.imageUrl,
  ];

  if (Array.isArray(post.mediaItems)) {
    for (const item of post.mediaItems) {
      if (!item) continue;
      if (item.coverImageUrl) candidates.push(item.coverImageUrl);
      if (item.thumbnailUrl) candidates.push(item.thumbnailUrl);
      if (item.type !== 'video' && item.url) candidates.push(item.url);
    }
  }

  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() && isImageLikeUrl(candidate)) {
      return candidate.trim();
    }
  }

  return '';
}

/**
 * Returns the best playable video URL for a post, if any.
 */
export function getPostVideoUrl(post?: MediaPostLike | null): string {
  if (!post) return '';

  const direct = [post.videoUrl];
  if (Array.isArray(post.mediaItems)) {
    for (const item of post.mediaItems) {
      if (item?.type === 'video' && item.url) direct.push(item.url);
    }
  }

  for (const candidate of direct) {
    if (typeof candidate === 'string' && candidate.trim() && !isBlobOrLocalUrl(candidate)) {
      return candidate.trim();
    }
  }

  if (post.imageUrl && isVideoStreamUrl(post.imageUrl) && !isBlobOrLocalUrl(post.imageUrl)) {
    return post.imageUrl.trim();
  }
  if (post.coverImageUrl && isVideoStreamUrl(post.coverImageUrl) && !isBlobOrLocalUrl(post.coverImageUrl)) {
    return post.coverImageUrl.trim();
  }

  return '';
}

/**
 * Appends `#t=0.1` so browsers paint the first decoded video frame instead of
 * a blank black rectangle when a `<video>` is used as a grid preview.
 */
export function withVideoPosterFragment(url: string): string {
  if (!url) return '';
  if (url.includes('#')) return url;
  return `${url}#t=0.1`;
}

export interface FormatValidationResult {
  ok: boolean;
  warning?: string;
  error?: string;
}

const SUPPORTED_VIDEO_EXTS = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv', '3gp', '3g2', 'ogv']);
const SUPPORTED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif']);

export function validateVideoFileFormat(
  file: File,
  maxBytes: number = MAX_CHUNKED_VIDEO_BYTES
): FormatValidationResult {
  if (!file || file.size <= 0) {
    return { ok: false, error: 'Selected video file is empty or unreadable.' };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Video is ${sizeMb} MB, which exceeds the maximum supported size (${maxMb} MB).`,
    };
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (ext && !SUPPORTED_VIDEO_EXTS.has(ext) && !mime.startsWith('video/')) {
    return {
      ok: false,
      error: `Unsupported video format (.${ext}). Please upload MP4, MOV, or WebM.`,
    };
  }

  if (typeof document !== 'undefined' && mime) {
    try {
      const probe = document.createElement('video');
      const canPlay = probe.canPlayType(mime);
      if (canPlay === '' && (ext === 'mkv' || ext === 'avi' || mime.includes('hevc') || mime.includes('h265'))) {
        return {
          ok: true,
          warning:
            'This video format may not play in all browsers. MP4 (H.264/AAC) is recommended for reliable playback.',
        };
      }
    } catch {
      // Ignore probe errors in non-DOM runtimes
    }
  }

  if (ext === 'mov' || mime === 'video/quicktime') {
    return {
      ok: true,
      warning: 'MOV videos recorded with HEVC may not play on some Android/desktop browsers. H.264 MP4 plays everywhere.',
    };
  }

  return { ok: true };
}

export function validateImageFileFormat(
  file: File,
  maxBytes: number = TELEGRAM_CLOUD_MAX_BYTES
): FormatValidationResult {
  if (!file || file.size <= 0) {
    return { ok: false, error: 'Selected image file is empty or unreadable.' };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Image is ${sizeMb} MB, which exceeds the ${maxMb} MB Telegram Cloud Bot API limit.`,
    };
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (ext === 'heic' || ext === 'heif' || mime === 'image/heic' || mime === 'image/heif') {
    return {
      ok: false,
      error: 'HEIC/HEIF photos are not supported by Telegram photo previews or most web browsers. Please convert to JPG or PNG.',
    };
  }

  if (ext && !SUPPORTED_IMAGE_EXTS.has(ext) && !mime.startsWith('image/')) {
    return {
      ok: false,
      error: `Unsupported image format (.${ext}). Please upload JPG, PNG, WebP, or GIF.`,
    };
  }

  return { ok: true };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}
