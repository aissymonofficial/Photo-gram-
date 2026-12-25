import React, { useEffect, useState } from 'react';
import { Film, ImageOff } from 'lucide-react';
import { isVideoStreamUrl, withVideoPosterFragment } from '../../utils/mediaUrl';

export interface SmartMediaImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  src?: string | null;
  fallbackVideoSrc?: string | null;
  alt?: string;
  isVideo?: boolean;
  onMediaError?: () => void;
  fallbackClassName?: string;
}

function appendRetryParam(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_r=${attempt}`;
}

/**
 * Renders post/reel/story thumbnails safely across Preview and Production:
 * - Never feeds a video stream URL into an `<img>` tag (renders `<video preload="metadata">` instead).
 * - Retries transient image load failures once while preserving `?token=`.
 * - Falls back to `fallbackVideoSrc` (if provided) or a clean placeholder icon instead of a broken-image box.
 */
export const SmartMediaImage: React.FC<SmartMediaImageProps> = ({
  src,
  fallbackVideoSrc,
  alt = '',
  isVideo = false,
  className = '',
  fallbackClassName = '',
  loading = 'lazy',
  decoding = 'async',
  onMediaError,
  ...rest
}) => {
  const cleanSrc = typeof src === 'string' ? src.trim() : '';
  const cleanVideoFallback = typeof fallbackVideoSrc === 'string' ? fallbackVideoSrc.trim() : '';

  const [imgAttempt, setImgAttempt] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    setImgAttempt(0);
    setImgFailed(false);
    setVideoFailed(false);
  }, [cleanSrc, cleanVideoFallback]);

  const srcIsVideo = isVideoStreamUrl(cleanSrc);
  const effectiveVideoSrc = srcIsVideo ? cleanSrc : cleanVideoFallback;
  const shouldRenderVideo = (!cleanSrc || srcIsVideo || imgFailed) && Boolean(effectiveVideoSrc) && !videoFailed;

  if (shouldRenderVideo) {
    return (
      <video
        src={withVideoPosterFragment(effectiveVideoSrc)}
        muted
        playsInline
        preload="metadata"
        aria-label={alt || 'Video preview'}
        className={className}
        onError={() => {
          setVideoFailed(true);
          onMediaError?.();
        }}
      />
    );
  }

  if (!cleanSrc || imgFailed) {
    return (
      <div
        className={`flex items-center justify-center bg-neutral-900 text-neutral-500 ${className} ${fallbackClassName}`}
        role="img"
        aria-label={alt || (isVideo ? 'Video unavailable' : 'Image unavailable')}
      >
        {isVideo ? <Film className="w-6 h-6 opacity-70" /> : <ImageOff className="w-6 h-6 opacity-70" />}
      </div>
    );
  }

  const effectiveImgSrc = appendRetryParam(cleanSrc, imgAttempt);

  return (
    <img
      {...rest}
      src={effectiveImgSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      className={className}
      onError={() => {
        if (imgAttempt < 1 && !cleanSrc.startsWith('data:') && !cleanSrc.startsWith('blob:')) {
          setImgAttempt((prev) => prev + 1);
          return;
        }
        setImgFailed(true);
        if (!effectiveVideoSrc) {
          onMediaError?.();
        }
      }}
    />
  );
};

export default SmartMediaImage;
