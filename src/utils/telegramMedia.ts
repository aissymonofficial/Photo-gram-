import { auth } from '../firebase/config';
import { signInAnonymously } from 'firebase/auth';
import type { MediaCategory, TelegramMediaItem } from '../types';

export interface TelegramStatusInfo {
  ok: boolean;
  configured: boolean;
  channelId: string;
  channelUsername: string;
  channelLink: string;
  storageMode: 'local-bot-api' | 'telegram-cloud-bot-api';
  maxUploadBytes: number;
  maxDownloadBytes: number;
}

export interface UploadMediaOptions {
  category: MediaCategory;
  username?: string;
  caption?: string;
  mediaType?: 'image' | 'video' | 'audio';
  width?: number;
  height?: number;
  duration?: number;
  preserveOriginalQuality?: boolean;
  uniqueMediaId?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
  onProgress?: (percent: number, stageLabel?: string) => void;
}

const DIRECT_UPLOAD_THRESHOLD_BYTES = 24 * 1024 * 1024;
const CHUNK_SIZE_BYTES = 5 * 1024 * 1024;
const CHUNK_CONCURRENCY = 3;

let cachedSessionToken: { uid: string; token: string; expiresAt: number } | null = null;

function readActiveLocalProfile(): { uid: string; email?: string } | null {
  try {
    const raw = localStorage.getItem('aissymon_active_profile');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.uid && typeof parsed.uid === 'string' && !parsed.uid.startsWith('demo_user_')) {
      return { uid: parsed.uid, email: parsed.email };
    }
  } catch {}
  return null;
}

export async function getAuthBearerToken(forceRefresh = false): Promise<string> {
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      // fallback below
    }
  }

  const activeProfile = readActiveLocalProfile();
  if (activeProfile) {
    if (
      !forceRefresh &&
      cachedSessionToken &&
      cachedSessionToken.uid === activeProfile.uid &&
      cachedSessionToken.expiresAt > Date.now()
    ) {
      return cachedSessionToken.token;
    }

    const resp = await fetch('/api/auth/upload-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid: activeProfile.uid,
        email: activeProfile.email || '',
      }),
    });

    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && data?.token) {
      cachedSessionToken = {
        uid: activeProfile.uid,
        token: String(data.token),
        expiresAt: Date.now() + 90 * 60 * 1000,
      };
      return cachedSessionToken.token;
    }
  }

  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
      if (auth.currentUser) {
        return await auth.currentUser.getIdToken();
      }
    } catch {
      // handled below
    }
  }

  throw new Error('আপলোড করার জন্য সক্রিয় লগইন সেশন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।');
}

export interface TelegramVerifyInfo {
  ok: boolean;
  configured: boolean;
  botTokenValid: boolean;
  botUsername?: string;
  channelId: string;
  channelUsername: string;
  channelLink: string;
  channelReachable: boolean;
  channelTitle?: string;
  botStatus?: string;
  botIsAdmin: boolean;
  canPostMessages: boolean;
  canDeleteMessages: boolean;
  errorDetail?: string;
}

export async function checkTelegramStorageStatus(): Promise<TelegramStatusInfo> {
  const resp = await fetch('/api/telegram/status', { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error('সার্ভার স্ট্যাটাস যাচাই করা যায়নি।');
  }
  return resp.json();
}

export async function verifyTelegramConnection(): Promise<TelegramVerifyInfo> {
  const resp = await fetch('/api/telegram/verify', { cache: 'no-store' });
  if (!resp.ok) {
    throw new Error('সংযোগ যাচাই করা যায়নি।');
  }
  return resp.json();
}

function createAbortError(): Error {
  const err = new Error('আপলোড বাতিল করা হয়েছে।');
  err.name = 'AbortError';
  return err;
}

function createHttpError(message: string, status: number): Error & { status: number } {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}

function finiteRounded(val?: number): number | undefined {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return undefined;
  return Math.round(val);
}

async function uploadDirectXhr(
  file: File,
  token: string,
  options: UploadMediaOptions
): Promise<TelegramMediaItem> {
  const safeWidth = finiteRounded(options.width);
  const safeHeight = finiteRounded(options.height);
  const safeDuration = finiteRounded(options.duration);

  const form = new FormData();
  form.append('file', file);
  form.append('category', options.category);
  if (options.username) form.append('username', options.username);
  if (options.caption) form.append('caption', options.caption);
  if (options.mediaType) form.append('mediaType', options.mediaType);
  if (safeWidth) form.append('width', String(safeWidth));
  if (safeHeight) form.append('height', String(safeHeight));
  if (safeDuration) form.append('duration', String(safeDuration));
  if (options.preserveOriginalQuality) form.append('preserveOriginalQuality', 'true');
  if (options.uniqueMediaId) form.append('uniqueMediaId', options.uniqueMediaId);
  if (options.idempotencyKey) form.append('idempotencyKey', options.idempotencyKey);

  return new Promise<TelegramMediaItem>((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/media/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    const onAbort = () => {
      xhr.abort();
      reject(createAbortError());
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(88, Math.round((evt.loaded / evt.total) * 88));
        options.onProgress?.(pct, 'প্রসেসিং...');
      }
    };

    xhr.onload = () => {
      options.signal?.removeEventListener('abort', onAbort);
      let payload: any = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload?.ok) {
        options.onProgress?.(100, 'সম্পন্ন ✓');
        resolve({
          uniqueMediaId: payload.uniqueMediaId,
          url: payload.mediaUrl,
          type:
            payload.mediaType ||
            options.mediaType ||
            (file.type.startsWith('video/')
              ? 'video'
              : file.type.startsWith('audio/')
              ? 'audio'
              : 'image'),
          mimeType: payload.mimeType || file.type || 'application/octet-stream',
          fileSize: payload.fileSize || file.size,
          telegramFileId: payload.telegramFileId,
          telegramMessageId: Number(payload.telegramMessageId),
          telegramChatId: payload.telegramChatId,
          width: safeWidth,
          height: safeHeight,
          duration: safeDuration,
        });
      } else {
        if (xhr.status === 401) {
          cachedSessionToken = null;
        }
        reject(createHttpError(payload?.error || `আপলোড ব্যর্থ হয়েছে (HTTP ${xhr.status})`, xhr.status));
      }
    };

    xhr.onerror = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(new Error('নেটওয়ার্ক সমস্যার কারণে আপলোড সম্পন্ন হয়নি।'));
    };

    xhr.onabort = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(createAbortError());
    };

    options.onProgress?.(8, 'প্রসেসিং...');
    xhr.send(form);
  });
}

async function uploadChunked(
  file: File,
  token: string,
  options: UploadMediaOptions
): Promise<TelegramMediaItem> {
  const safeWidth = finiteRounded(options.width);
  const safeHeight = finiteRounded(options.height);
  const safeDuration = finiteRounded(options.duration);
  const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE_BYTES));
  options.onProgress?.(5, 'প্রসেসিং...');

  const initResp = await fetch('/api/media/upload-init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    signal: options.signal,
    body: JSON.stringify({
      fileName: file.name || (options.mediaType === 'audio' ? 'audio.webm' : 'media.mp4'),
      mimeType:
        file.type ||
        (options.mediaType === 'video'
          ? 'video/mp4'
          : options.mediaType === 'audio'
          ? 'audio/mpeg'
          : 'image/jpeg'),
      totalSize: file.size,
      totalChunks,
      category: options.category,
      mediaType: options.mediaType,
      uniqueMediaId: options.uniqueMediaId,
      username: options.username || 'user',
      caption: options.caption,
      width: safeWidth,
      height: safeHeight,
      duration: safeDuration,
    }),
  });

  const initJson = await initResp.json().catch(() => null);
  if (!initResp.ok || !initJson?.ok) {
    if (initResp.status === 401) cachedSessionToken = null;
    throw createHttpError(initJson?.error || 'আপলোড শুরু করা যায়নি।', initResp.status);
  }

  const { uploadId } = initJson as { uploadId: string };
  let completedChunks = 0;
  let nextIndex = 0;

  const uploadSingleChunk = async (i: number) => {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
    const chunkBlob = file.slice(start, end);

    let lastChunkErr: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (options.signal?.aborted) throw createAbortError();
      try {
        const chunkForm = new FormData();
        chunkForm.append('uploadId', uploadId);
        chunkForm.append('chunkIndex', String(i));
        chunkForm.append('chunk', chunkBlob, `chunk_${i}.part`);

        const chunkResp = await fetch('/api/media/upload-chunk', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: options.signal,
          body: chunkForm,
        });
        const chunkJson = await chunkResp.json().catch(() => null);
        if (!chunkResp.ok || !chunkJson?.ok) {
          if (chunkResp.status === 401) cachedSessionToken = null;
          throw createHttpError(chunkJson?.error || `Chunk #${i + 1} ব্যর্থ হয়েছে`, chunkResp.status);
        }
        completedChunks++;
        const pct = Math.min(86, Math.round((completedChunks / totalChunks) * 80) + 6);
        options.onProgress?.(pct, 'প্রসেসিং...');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError' || err?.status === 401) throw err;
        lastChunkErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }
    throw lastChunkErr || new Error('আপলোড ব্যর্থ হয়েছে।');
  };

  const workerCount = Math.min(CHUNK_CONCURRENCY, totalChunks);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < totalChunks) {
        if (options.signal?.aborted) throw createAbortError();
        const idx = nextIndex++;
        await uploadSingleChunk(idx);
      }
    })
  );

  options.onProgress?.(90, 'প্রসেসিং...');
  const compResp = await fetch('/api/media/upload-complete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    signal: options.signal,
    body: JSON.stringify({
      uploadId,
      preserveOriginalQuality: Boolean(options.preserveOriginalQuality),
    }),
  });

  const compJson = await compResp.json().catch(() => null);
  if (!compResp.ok || !compJson?.ok) {
    throw createHttpError(compJson?.error || 'ফাইল সংরক্ষণ সম্পন্ন হয়নি।', compResp.status);
  }

  options.onProgress?.(100, 'সম্পন্ন ✓');
  return {
    uniqueMediaId: compJson.uniqueMediaId,
    url: compJson.mediaUrl,
    type:
      compJson.mediaType ||
      options.mediaType ||
      (file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
        ? 'audio'
        : 'image'),
    mimeType:
      compJson.mimeType ||
      file.type ||
      (options.mediaType === 'audio' ? 'audio/mpeg' : 'video/mp4'),
    fileSize: compJson.fileSize || file.size,
    telegramFileId: compJson.telegramFileId,
    telegramMessageId: Number(compJson.telegramMessageId),
    telegramChatId: compJson.telegramChatId,
    width: safeWidth,
    height: safeHeight,
    duration: safeDuration,
  };
}

/**
 * Downscales & compresses oversized images (JPEG/PNG/WebP) quickly client-side so uploads complete rapidly.
 */
async function optimizeImageForUpload(
  file: File,
  maxDimension = 1920,
  quality = 0.86
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size <= 450 * 1024) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(file);
    }, 1800);

    img.onload = () => {
      clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        if (scale >= 1 && file.size <= 1.5 * 1024 * 1024) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(w * scale));
        canvas.height = Math.max(2, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const baseName = (file.name || 'photo').replace(/\.[^/.]+$/, '');
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };

    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
}

/**
 * Uploads any image, video, or audio File via the secure backend proxy with automatic token refresh & retry.
 */
export async function uploadMediaToTelegram(
  file: File,
  options: UploadMediaOptions
): Promise<TelegramMediaItem> {
  if (!file) {
    throw new Error('কোনো ফাইল নির্বাচন করা হয়নি।');
  }

  const isImage =
    options.mediaType === 'image' || (!options.mediaType && file.type.startsWith('image/'));
  const preparedFile =
    isImage && !options.preserveOriginalQuality ? await optimizeImageForUpload(file) : file;

  let lastErr: any = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (options.signal?.aborted) throw createAbortError();
    try {
      const token = await getAuthBearerToken(attempt > 0);
      if (preparedFile.size <= DIRECT_UPLOAD_THRESHOLD_BYTES) {
        return await uploadDirectXhr(preparedFile, token, options);
      }
      return await uploadChunked(preparedFile, token, options);
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      lastErr = err;
      const msg = String(err?.message || '');
      if (
        msg.includes('TELEGRAM_BOT_TOKEN') ||
        msg.includes('অসমর্থিত') ||
        msg.includes('সর্বোচ্চ সীমা')
      ) {
        throw err;
      }
      if (err?.status === 401) {
        cachedSessionToken = null;
      }
      if (attempt === 0) {
        options.onProgress?.(10, 'প্রসেসিং...');
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  throw lastErr || new Error('মিডিয়া আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
}

export async function deleteTelegramMedia(params: {
  telegramMessageId?: number;
  uniqueMediaId?: string;
  telegramChatId?: string;
}): Promise<void> {
  if (!params.telegramMessageId && !params.uniqueMediaId) return;
  try {
    const token = await getAuthBearerToken();
    await fetch('/api/media/delete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
  } catch (err) {
    console.warn('Media cleanup note:', err);
  }
}

/**
 * Extracts duration & dimensions cleanly (including MediaRecorder WebM files where duration === Infinity).
 */
export async function extractVideoMetadata(file: File): Promise<{
  duration: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    let settled = false;
    const finish = (res: { duration: number; width: number; height: number }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      const finiteDur =
        Number.isFinite(res.duration) && res.duration > 0 && res.duration < 86400
          ? Number(res.duration.toFixed(2))
          : 15;
      resolve({
        duration: finiteDur,
        width: res.width > 0 ? res.width : 720,
        height: res.height > 0 ? res.height : 1280,
      });
    };

    const timer = setTimeout(() => {
      finish({ duration: video.duration, width: video.videoWidth || 720, height: video.videoHeight || 1280 });
    }, 2200);

    video.onloadedmetadata = () => {
      const width = video.videoWidth || 720;
      const height = video.videoHeight || 1280;
      if (Number.isFinite(video.duration) && video.duration > 0 && video.duration < 86400) {
        finish({ duration: video.duration, width, height });
        return;
      }

      // Chrome MediaRecorder WebM duration recovery trick
      const onSeekResolve = () => {
        video.removeEventListener('timeupdate', onSeekResolve);
        video.removeEventListener('seeked', onSeekResolve);
        const resolvedDur =
          Number.isFinite(video.duration) && video.duration > 0 && video.duration < 86400
            ? video.duration
            : 15;
        finish({ duration: resolvedDur, width, height });
      };

      video.addEventListener('timeupdate', onSeekResolve);
      video.addEventListener('seeked', onSeekResolve);
      try {
        video.currentTime = 1e6;
      } catch {
        finish({ duration: 15, width, height });
      }
    };

    video.onerror = () => {
      finish({ duration: 15, width: 720, height: 1280 });
    };

    video.src = url;
  });
}

/**
 * Captures a crisp JPEG thumbnail File from a video at ANY timestamp (seconds).
 */
export async function captureVideoFrameAt(file: File, timeSec: number): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    let settled = false;
    const finish = (err?: Error, out?: File) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      if (err) reject(err);
      else if (out) resolve(out);
    };

    const drawCurrentFrame = () => {
      try {
        const w = video.videoWidth || 720;
        const h = video.videoHeight || 1280;
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(w * scale));
        canvas.height = Math.max(2, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              finish(new Error('Failed to generate cover thumbnail'));
              return;
            }
            const thumbFile = new File([blob], `cover_${Date.now()}.jpg`, { type: 'image/jpeg' });
            finish(undefined, thumbFile);
          },
          'image/jpeg',
          0.86
        );
      } catch (e: any) {
        finish(e instanceof Error ? e : new Error('Frame capture failed'));
      }
    };

    const timer = setTimeout(() => {
      if (video.readyState >= 2) {
        drawCurrentFrame();
      } else {
        finish(new Error('ভিডিও ফ্রেম প্রসেস করতে সময় বেশি লাগছে'));
      }
    }, 3500);

    video.onloadeddata = () => {
      const requested = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
      if (requested <= 0.12 && video.readyState >= 2) {
        drawCurrentFrame();
        return;
      }
      const rawDur =
        Number.isFinite(video.duration) && video.duration > 0 && video.duration < 86400
          ? video.duration
          : Math.max(requested + 0.1, 10);
      const safeTime = Math.max(0, Math.min(requested, Math.max(0.05, rawDur - 0.05)));
      try {
        video.currentTime = safeTime;
      } catch {
        drawCurrentFrame();
      }
    };

    video.onseeked = drawCurrentFrame;
    video.onerror = () => finish(new Error('ভিডিও ফ্রেম প্রসেস করা যায়নি'));
    video.src = url;
  });
}

/**
 * Generates quick preview frame thumbnails across a video's duration for interactive thumbnail scrubber.
 */
export async function generateVideoFrameStrip(
  file: File,
  count = 7,
  fallbackDuration = 15
): Promise<{ time: number; previewUrl: string }[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;

  const frames: { time: number; previewUrl: string }[] = [];

  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => resolve(), 2500);
      video.onloadeddata = () => {
        clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(t);
        reject(new Error('Video load failed'));
      };
      video.src = url;
    });

    const dur =
      Number.isFinite(video.duration) && video.duration > 0 && video.duration < 86400
        ? video.duration
        : Math.max(1, Number.isFinite(fallbackDuration) ? fallbackDuration : 15);
    const canvas = document.createElement('canvas');
    const aspect = (video.videoWidth || 9) / (video.videoHeight || 16);
    canvas.height = 140;
    canvas.width = Math.max(76, Math.round(140 * aspect));
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    for (let i = 0; i < count; i++) {
      const targetTime = Math.min(
        Math.max(0.02, dur - 0.05),
        Math.max(0.02, (dur * i) / Math.max(1, count - 1))
      );
      await new Promise<void>((resolve) => {
        let done = false;
        const finishFrame = () => {
          if (done) return;
          done = true;
          clearTimeout(seekTimer);
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        const onSeeked = () => {
          try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            frames.push({
              time: Number(targetTime.toFixed(2)),
              previewUrl: canvas.toDataURL('image/jpeg', 0.72),
            });
          } catch {}
          finishFrame();
        };
        const seekTimer = setTimeout(() => {
          try {
            if (video.readyState >= 2) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              frames.push({
                time: Number(targetTime.toFixed(2)),
                previewUrl: canvas.toDataURL('image/jpeg', 0.72),
              });
            }
          } catch {}
          finishFrame();
        }, 850);
        video.addEventListener('seeked', onSeeked);
        try {
          video.currentTime = targetTime;
        } catch {
          onSeeked();
        }
      });
    }
  } catch {
    // Graceful empty strip if codec doesn't seek quickly
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute('src');
  }

  return frames;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
