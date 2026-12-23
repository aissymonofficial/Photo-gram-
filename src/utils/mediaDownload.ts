import { Post } from '../types';

export interface MediaDownloadResult {
  ok: boolean;
  filename: string;
}

/**
 * Resolves the primary downloadable media URL and sensible file extension for a post/reel.
 */
export function resolveDownloadableMedia(post: Post): { url: string; filename: string; isVideo: boolean } | null {
  const firstSlide = post.mediaItems?.[0];
  const videoUrl =
    post.videoUrl ||
    (firstSlide?.type === 'video' ? firstSlide.url : undefined) ||
    post.mediaItems?.find((m) => m.type === 'video')?.url;

  const imageUrl =
    (firstSlide?.type === 'image' ? firstSlide.url : undefined) ||
    post.imageUrl ||
    post.coverImageUrl ||
    firstSlide?.coverImageUrl;

  const targetUrl = videoUrl || imageUrl;
  if (!targetUrl) return null;

  const isVideo = Boolean(videoUrl);
  const safeAuthor = (post.authorUsername || 'creator').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeId = (post.id || 'media').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
  const ext = isVideo ? 'mp4' : targetUrl.toLowerCase().includes('.png') ? 'png' : 'jpg';
  return {
    url: targetUrl,
    filename: `social_city_${safeAuthor}_${safeId}.${ext}`,
    isVideo,
  };
}

/**
 * Downloads post/reel media cleanly without using window.open or window.alert.
 */
export async function downloadPostMedia(post: Post): Promise<MediaDownloadResult> {
  const resolved = resolveDownloadableMedia(post);
  if (!resolved) {
    return { ok: false, filename: '' };
  }

  const triggerAnchor = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  try {
    const res = await fetch(resolved.url, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 0) {
        const blobUrl = URL.createObjectURL(blob);
        triggerAnchor(blobUrl, resolved.filename);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
        return { ok: true, filename: resolved.filename };
      }
    }
  } catch {
    // Fallback to direct anchor download below when CORS blocks blob fetch
  }

  try {
    triggerAnchor(resolved.url, resolved.filename);
    return { ok: true, filename: resolved.filename };
  } catch {
    return { ok: false, filename: resolved.filename };
  }
}
