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

export interface UploadProgressMeta {
  loadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  etaSec: number;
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
  onProgress?: (percent: number, stageLabel?: string, meta?: UploadProgressMeta) => void;
}

const DIRECT_UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024;
const MULTIPART_MANIFEST_THRESHOLD_BYTES = 18 * 1024 * 1024;
const MULTIPART_PART_BYTES = 8 * 1024 * 1024;
const MULTIPART_CONCURRENCY = 2;
const CHUNK_SIZE_BYTES = 3 * 1024 * 1024;
const CHUNK_CONCURRENCY = 3;

let activeMediaUploadsCount = 0;
export function hasActiveMediaUploads(): boolean {
  return activeMediaUploadsCount > 0;
}

let cachedSessionToken: { uid: string; token: string; expiresAt: number } | null = null;
function invalidateUploadSessionToken() {
  cachedSessionToken = null;
}

async function getUploadSessionToken(forceRefresh = false): Promise<string> {
  const idToken = await getAuthBearerToken(forceRefresh);
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    return idToken;
  }

  const now = Date.now();
  if (
    !forceRefresh &&
    cachedSessionToken &&
    cachedSessionToken.uid === user.uid &&
    cachedSessionToken.expiresAt > now + 60_000
  ) {
    return cachedSessionToken.token;
  }

  try {
    const resp = await fetchWithTimeout(
      '/api/auth/upload-token',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      },
      12000
    );
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.ok && typeof data.token === 'string') {
      cachedSessionToken = {
        uid: user.uid,
        token: data.token,
        expiresAt: now + 90 * 60 * 1000,
      };
      return data.token;
    }
  } catch {
    // Fallback cleanly to standard Firebase ID token
  }
  return idToken;
}

function isTransientNetworkError(err: any): boolean {
  if (!err) return false;
  if (err?.name === 'AbortError') return false;
  if (err?.status === 0 || err?.status === 502 || err?.status === 503 || err?.status === 504) {
    return true;
  }
  const msg = String(err?.message || '').toLowerCase();
  return (
    err instanceof TypeError ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('টাইমআউট')
  );
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (externalSignal?.aborted) {
    throw createAbortError();
  }
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err: any) {
    if (timedOut && !externalSignal?.aborted) {
      throw createHttpError('নেটওয়ার্ক ধীরগতির কারণে রিকোয়েস্ট টাইমআউট হয়েছে। আবার চেষ্টা করা হচ্ছে...', 0);
    }
    if (externalSignal?.aborted) {
      throw createAbortError();
    }
    if (isTransientNetworkError(err)) {
      throw createHttpError('সার্ভারের সাথে সংযোগে অস্থায়ী সমস্যা হয়েছে। আবার চেষ্টা করা হচ্ছে...', 0);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
  maxAttempts = 4
): Promise<Response> {
  let lastErr: any = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (externalSignal?.aborted) throw createAbortError();
    try {
      const resp = await fetchWithTimeout(url, init, timeoutMs, externalSignal);
      if ((resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
      return resp;
    } catch (err: any) {
      if (err?.name === 'AbortError' || externalSignal?.aborted) throw err;
      lastErr = err;
      if (attempt < maxAttempts - 1 && isTransientNetworkError(err)) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr || createHttpError('নেটওয়ার্ক সমস্যার কারণে আপলোড সম্পন্ন হয়নি।', 0);
}

export async function getAuthBearerToken(forceRefresh = false): Promise<string> {
  try {
    if (typeof (auth as any).authStateReady === 'function') {
      await (auth as any).authStateReady();
    }
  } catch {}

  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      // retry below if session needs refresh or anonymous bootstrap
    }
  }

  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
      if (auth.currentUser) {
        return await auth.currentUser.getIdToken(true);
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
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Telegram ব্যাকএন্ড সার্ভার পাওয়া যায়নি। দয়া করে Node ব্যাকএন্ড চালু করুন অথবা VITE_API_BASE_URL / API proxy সেট করুন।'
    );
  }
  if (!resp.ok) {
    throw new Error('সার্ভার স্ট্যাটাস যাচাই করা যায়নি।');
  }
  return resp.json();
}

export async function verifyTelegramConnection(): Promise<TelegramVerifyInfo> {
  const resp = await fetch('/api/telegram/verify', { cache: 'no-store' });
  const contentType = resp.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Telegram ব্যাকএন্ড সার্ভার পাওয়া যায়নি। দয়া করে Node ব্যাকএন্ড চালু করুন অথবা VITE_API_BASE_URL / API proxy সেট করুন।'
    );
  }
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

function validateUploadResponsePayload(payload: any, rawText?: string, contentType?: string): void {
  const ct = String(contentType || '').toLowerCase();
  const sample = String(rawText || '').trimStart().toLowerCase();
  if (ct.includes('text/html') || sample.startsWith('<!doctype') || sample.startsWith('<html')) {
    throw createHttpError(
      'সার্ভার HTML পেজ ফেরত দিয়েছে — Production API রাউটিং বা Cloudflare Worker কনফিগারেশন সক্রিয় নেই।',
      502
    );
  }
  if (!payload || typeof payload !== 'object' || !payload.ok) {
    throw createHttpError(payload?.error || 'সার্ভার থেকে সঠিক আপলোড রেসপন্স পাওয়া যায়নি।', 502);
  }
  const mediaUrl = String(payload.mediaUrl || '').trim();
  const telegramFileId = String(payload.telegramFileId || '').trim();
  const telegramMessageId = Number(payload.telegramMessageId || 0);
  const fileSize = Number(payload.fileSize || 0);
  if (!telegramFileId || !Number.isInteger(telegramMessageId) || telegramMessageId <= 0) {
    throw createHttpError('Telegram file_id বা message_id সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করুন।', 502);
  }
  if (!mediaUrl || mediaUrl.toLowerCase().startsWith('blob:') || mediaUrl.toLowerCase().startsWith('file:')) {
    throw createHttpError('বৈধ পার্সিস্টেন্ট মিডিয়া URL পাওয়া যায়নি।', 502);
  }
  if (Number.isFinite(fileSize) && fileSize <= 0) {
    throw createHttpError('আপলোড করা ফাইলের সাইজ ০ বাইট পাওয়া গেছে।', 502);
  }
}

function computeProgressMeta(loadedBytes: number, totalBytes: number, startedAtMs: number): UploadProgressMeta {
  const elapsedSec = Math.max(0.25, (Date.now() - startedAtMs) / 1000);
  const speedBytesPerSec = loadedBytes > 0 ? loadedBytes / elapsedSec : 0;
  const remaining = Math.max(0, totalBytes - loadedBytes);
  const etaSec = speedBytesPerSec > 0 ? remaining / speedBytesPerSec : 0;
  return { loadedBytes, totalBytes, speedBytesPerSec, etaSec };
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
    xhr.timeout = 120000;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    const onAbort = () => {
      xhr.abort();
      reject(createAbortError());
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const startedAt = Date.now();
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(88, Math.round((evt.loaded / evt.total) * 88));
        options.onProgress?.(
          pct,
          pct >= 82 ? 'প্রসেসিং...' : 'আপলোড হচ্ছে',
          computeProgressMeta(evt.loaded, evt.total, startedAt)
        );
      }
    };

    xhr.onload = () => {
      options.signal?.removeEventListener('abort', onAbort);
      const respContentType = xhr.getResponseHeader('content-type') || '';
      let payload: any = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        payload = null;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          validateUploadResponsePayload(payload, xhr.responseText, respContentType);
        } catch (valErr: any) {
          reject(valErr);
          return;
        }
        options.onProgress?.(95, 'প্রসেসিং...');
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
        if (respContentType.toLowerCase().includes('text/html')) {
          reject(
            createHttpError(
              'সার্ভার HTML এরর ফেরত দিয়েছে — Production API / Worker সক্রিয় আছে কিনা যাচাই করুন।',
              xhr.status || 502
            )
          );
          return;
        }
        reject(createHttpError(payload?.error || `আপলোড ব্যর্থ হয়েছে (HTTP ${xhr.status})`, xhr.status));
      }
    };

    xhr.onerror = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(createHttpError('নেটওয়ার্ক সমস্যার কারণে আপলোড সম্পন্ন হয়নি।', 0));
    };

    xhr.ontimeout = () => {
      options.signal?.removeEventListener('abort', onAbort);
      reject(createHttpError('আপলোড টাইমআউট হয়েছে। আবার চেষ্টা করা হচ্ছে...', 0));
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

  const initResp = await fetchWithRetry(
    '/api/media/upload-init',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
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
    },
    25000,
    options.signal
  );

  const initJson = await initResp.json().catch(() => null);
  if (initJson?.useMultipartManifest) {
    return uploadMultipartManifest(
      file,
      token,
      options,
      Number(initJson.chunkPartBytes) > 0 ? Number(initJson.chunkPartBytes) : MULTIPART_PART_BYTES
    );
  }
  if (initJson?.useDirectUpload) {
    return uploadDirectXhr(file, token, options);
  }
  if (!initResp.ok || !initJson?.ok) {
    throw createHttpError(initJson?.error || 'আপলোড শুরু করা যায়নি।', initResp.status);
  }

  let activeToken = token;
  const { uploadId } = initJson as { uploadId: string };
  const chunkLoadedBytes = new Array<number>(totalChunks).fill(0);
  let nextIndex = 0;

  const chunkStartedAt = Date.now();
  const reportAggregateProgress = () => {
    const totalUploaded = chunkLoadedBytes.reduce((sum, val) => sum + val, 0);
    const ratio = file.size > 0 ? Math.min(1, totalUploaded / file.size) : 1;
    const pct = Math.min(86, Math.max(6, Math.round(6 + ratio * 80)));
    options.onProgress?.(
      pct,
      'আপলোড হচ্ছে...',
      computeProgressMeta(totalUploaded, file.size, chunkStartedAt)
    );
  };

  const sendChunkViaXhr = (chunkIndex: number, chunkBlob: Blob, authToken: string): Promise<{ status: number; json: any }> =>
    new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(createAbortError());
        return;
      }

      const chunkForm = new FormData();
      chunkForm.append('uploadId', uploadId);
      chunkForm.append('chunkIndex', String(chunkIndex));
      chunkForm.append('chunk', chunkBlob, `chunk_${chunkIndex}.part`);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/upload-chunk');
      xhr.timeout = 60000;
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);

      const onAbort = () => {
        xhr.abort();
        reject(createAbortError());
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const scaledLoaded = Math.min(chunkBlob.size, Math.round((evt.loaded / evt.total) * chunkBlob.size));
          if (scaledLoaded > chunkLoadedBytes[chunkIndex]) {
            chunkLoadedBytes[chunkIndex] = scaledLoaded;
            reportAggregateProgress();
          }
        }
      };

      xhr.onload = () => {
        options.signal?.removeEventListener('abort', onAbort);
        let json: any = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = null;
        }
        resolve({ status: xhr.status, json });
      };

      xhr.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createHttpError('সার্ভারের সাথে সংযোগে অস্থায়ী সমস্যা হয়েছে।', 0));
      };

      xhr.ontimeout = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createHttpError('নেটওয়ার্ক ধীরগতির কারণে রিকোয়েস্ট টাইমআউট হয়েছে।', 0));
      };

      xhr.onabort = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createAbortError());
      };

      xhr.send(chunkForm);
    });

  const uploadSingleChunk = async (i: number) => {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
    const chunkBlob = file.slice(start, end);

    let lastChunkErr: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      if (options.signal?.aborted) throw createAbortError();
      try {
        chunkLoadedBytes[i] = 0;
        const { status, json } = await sendChunkViaXhr(i, chunkBlob, activeToken);
        if (status === 401 && attempt < 4) {
          invalidateUploadSessionToken();
          activeToken = await getUploadSessionToken(true);
          continue;
        }
        if (status < 200 || status >= 300 || !json?.ok) {
          throw createHttpError(json?.error || `Chunk #${i + 1} ব্যর্থ হয়েছে`, status);
        }
        chunkLoadedBytes[i] = chunkBlob.size;
        reportAggregateProgress();
        return;
      } catch (err: any) {
        chunkLoadedBytes[i] = 0;
        if ((err?.name === 'AbortError' && options.signal?.aborted) || err?.status === 401) throw err;
        lastChunkErr = err;
        if (attempt < 4) {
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

  options.onProgress?.(87, 'প্রসেসিং...');
  const compResp = await fetchWithRetry(
    '/api/media/upload-complete',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeToken}`,
      },
      body: JSON.stringify({
        uploadId,
        preserveOriginalQuality: Boolean(options.preserveOriginalQuality),
      }),
    },
    35000,
    options.signal
  );

  let finalPayload = await compResp.json().catch(() => null);
  if (!compResp.ok || !finalPayload?.ok) {
    throw createHttpError(finalPayload?.error || 'ফাইল সংরক্ষণ সম্পন্ন হয়নি।', compResp.status);
  }

  if (finalPayload.pending && finalPayload.jobId) {
    const jobId = String(finalPayload.jobId);
    const pollStartedAt = Date.now();
    const maxPollMs = 900000;
    let pollToken = activeToken;
    let consecutivePollErrors = 0;
    let pollCount = 0;

    while (true) {
      if (options.signal?.aborted) throw createAbortError();
      if (Date.now() - pollStartedAt > maxPollMs) {
        throw createHttpError('ফাইল প্রসেস করতে অতিরিক্ত সময় লাগছে। আবার চেষ্টা করুন।', 504);
      }

      const pollDelayMs = pollCount < 6 ? 250 : pollCount < 16 ? 450 : 800;
      pollCount += 1;
      await new Promise((r) => setTimeout(r, pollDelayMs));
      if (options.signal?.aborted) throw createAbortError();

      let statusResp: Response;
      try {
        statusResp = await fetchWithTimeout(
          `/api/media/upload-status/${encodeURIComponent(jobId)}`,
          {
            headers: { Authorization: `Bearer ${pollToken}` },
            cache: 'no-store',
          },
          15000,
          options.signal
        );
        consecutivePollErrors = 0;
      } catch (pollErr: any) {
        if (pollErr?.name === 'AbortError' || options.signal?.aborted) throw pollErr;
        consecutivePollErrors += 1;
        if (consecutivePollErrors >= 10 || !isTransientNetworkError(pollErr)) {
          throw pollErr;
        }
        await new Promise((r) => setTimeout(r, 600 * consecutivePollErrors));
        continue;
      }

      if (statusResp.status === 401) {
        invalidateUploadSessionToken();
        pollToken = await getUploadSessionToken(true);
        continue;
      }

      const statusJson = await statusResp.json().catch(() => null);
      if (!statusResp.ok || statusJson?.status === 'error') {
        throw createHttpError(statusJson?.error || 'ফাইল সংরক্ষণ সম্পন্ন হয়নি।', statusResp.status);
      }

      if (statusJson?.status === 'done') {
        finalPayload = statusJson;
        break;
      }

      const pct = typeof statusJson?.progress === 'number'
        ? Math.min(98, Math.max(87, Math.round(statusJson.progress)))
        : 92;
      options.onProgress?.(pct, statusJson?.stage || 'প্রসেসিং...');
    }
  }

  validateUploadResponsePayload(finalPayload);
  options.onProgress?.(98, 'প্রসেসিং...');
  return {
    uniqueMediaId: finalPayload.uniqueMediaId,
    url: finalPayload.mediaUrl,
    type:
      finalPayload.mediaType ||
      options.mediaType ||
      (file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
        ? 'audio'
        : 'image'),
    mimeType:
      finalPayload.mimeType ||
      file.type ||
      (options.mediaType === 'audio' ? 'audio/mpeg' : 'video/mp4'),
    fileSize: finalPayload.fileSize || file.size,
    telegramFileId: finalPayload.telegramFileId,
    telegramMessageId: Number(finalPayload.telegramMessageId),
    telegramChatId: finalPayload.telegramChatId,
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
  maxDimension = 1600,
  quality = 0.82
): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size <= 350 * 1024) {
    return file;
  }

  // Fast off-main-thread decode path when createImageBitmap is supported
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      const w = bitmap.width;
      const h = bitmap.height;
      const scale = Math.min(1, maxDimension / Math.max(w || 1, h || 1));
      if (w > 0 && h > 0 && (scale < 1 || file.size > 900 * 1024)) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(w * scale));
        canvas.height = Math.max(2, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          bitmap.close?.();
          const compressed = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
          );
          if (compressed && compressed.size > 0 && compressed.size < file.size) {
            const baseName = (file.name || 'photo').replace(/\.[^/.]+$/, '');
            return new File([compressed], `${baseName}.jpg`, { type: 'image/jpeg' });
          }
          return file;
        }
      }
      bitmap.close?.();
      return file;
    } catch {
      // Fall through to HTMLImageElement path
    }
  }

  return new Promise<File>((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(file);
    }, 1500);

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
        if (scale >= 1 && file.size <= 900 * 1024) {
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
 * Uploads large videos/files (> 18 MB, up to 2 GB) as 8 MB parts directly to the Telegram Channel,
 * then writes a tiny JSON manifest so both Cloudflare Workers and Express stream seamlessly with HTTP 206 Range.
 */
async function uploadMultipartManifest(
  file: File,
  token: string,
  options: UploadMediaOptions,
  partSizeBytes: number = MULTIPART_PART_BYTES
): Promise<TelegramMediaItem> {
  const safeWidth = finiteRounded(options.width);
  const safeHeight = finiteRounded(options.height);
  const safeDuration = finiteRounded(options.duration);
  const safePartSize = Math.max(1024 * 1024, Math.min(12 * 1024 * 1024, Math.round(partSizeBytes)));
  const totalParts = Math.max(1, Math.ceil(file.size / safePartSize));
  const uniqueMediaId =
    options.uniqueMediaId && /^[a-zA-Z0-9_-]{6,80}$/.test(options.uniqueMediaId)
      ? options.uniqueMediaId
      : `sc_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  let activeToken = token;
  const uploadedParts: Array<{ i: number; fid: string; mid: number; s: number } | null> = new Array(totalParts).fill(null);
  const partLoadedBytes = new Array<number>(totalParts).fill(0);
  const uploadedMsgIds: number[] = [];
  let completedParts = 0;
  let nextIndex = 0;
  const startedAt = Date.now();

  const reportProgress = () => {
    const loaded = partLoadedBytes.reduce((sum, v) => sum + v, 0);
    const ratio = file.size > 0 ? Math.min(1, loaded / file.size) : 1;
    const pct = Math.min(92, Math.max(4, Math.round(4 + ratio * 88)));
    const mbDone = (loaded / (1024 * 1024)).toFixed(1);
    const mbTotal = (file.size / (1024 * 1024)).toFixed(1);
    options.onProgress?.(
      pct,
      `পার্ট ${Math.min(totalParts, completedParts + 1)}/${totalParts} (${mbDone}/${mbTotal} MB)`,
      computeProgressMeta(loaded, file.size, startedAt)
    );
  };

  const cleanupOrphanParts = async () => {
    if (uploadedMsgIds.length === 0) return;
    try {
      await fetch('/api/media/upload-cleanup-parts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ messageIds: uploadedMsgIds }),
      });
    } catch {
      // Best effort cleanup only
    }
  };

  const sendPartViaXhr = (
    partIndex: number,
    partBlob: Blob,
    authToken: string
  ): Promise<{ status: number; json: any; contentType: string }> =>
    new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(createAbortError());
        return;
      }

      const form = new FormData();
      form.append('uniqueMediaId', uniqueMediaId);
      form.append('partIndex', String(partIndex));
      form.append('totalParts', String(totalParts));
      form.append('category', options.category);
      form.append('part', partBlob, `sc_part_${uniqueMediaId}_${String(partIndex).padStart(4, '0')}.bin`);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/media/upload-part');
      xhr.timeout = 120000;
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);

      const onAbort = () => {
        xhr.abort();
        reject(createAbortError());
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const scaled = Math.min(partBlob.size, Math.round((evt.loaded / evt.total) * partBlob.size));
          if (scaled > partLoadedBytes[partIndex]) {
            partLoadedBytes[partIndex] = scaled;
            reportProgress();
          }
        }
      };

      xhr.onload = () => {
        options.signal?.removeEventListener('abort', onAbort);
        const contentType = xhr.getResponseHeader('content-type') || '';
        let json: any = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = null;
        }
        resolve({ status: xhr.status, json, contentType });
      };

      xhr.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createHttpError('নেটওয়ার্ক সংযোগে অস্থায়ী সমস্যা হয়েছে।', 0));
      };
      xhr.ontimeout = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createHttpError('পার্ট আপলোড টাইমআউট হয়েছে। পুনরায় চেষ্টা করা হচ্ছে...', 0));
      };
      xhr.onabort = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(createAbortError());
      };

      xhr.send(form);
    });

  const uploadSinglePart = async (partIndex: number) => {
    const start = partIndex * safePartSize;
    const end = Math.min(file.size, start + safePartSize);
    const partBlob = file.slice(start, end);

    let lastErr: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      if (options.signal?.aborted) throw createAbortError();
      try {
        partLoadedBytes[partIndex] = 0;
        const { status, json, contentType } = await sendPartViaXhr(partIndex, partBlob, activeToken);
        if (contentType.toLowerCase().includes('text/html')) {
          throw createHttpError(
            'সার্ভার HTML পেজ ফেরত দিয়েছে — Production API / Worker চালু আছে কিনা যাচাই করুন।',
            502
          );
        }
        if (status === 401 && attempt < 4) {
          invalidateUploadSessionToken();
          activeToken = await getUploadSessionToken(true);
          continue;
        }
        if (status < 200 || status >= 300 || !json?.ok || !json?.telegramFileId || !json?.telegramMessageId) {
          throw createHttpError(json?.error || `পার্ট ${partIndex + 1}/${totalParts} আপলোড ব্যর্থ হয়েছে`, status);
        }
        uploadedMsgIds.push(Number(json.telegramMessageId));
        uploadedParts[partIndex] = {
          i: partIndex,
          fid: String(json.telegramFileId),
          mid: Number(json.telegramMessageId),
          s: partBlob.size,
        };
        partLoadedBytes[partIndex] = partBlob.size;
        completedParts += 1;
        reportProgress();
        return;
      } catch (err: any) {
        partLoadedBytes[partIndex] = 0;
        if (err?.name === 'AbortError' && options.signal?.aborted) throw err;
        lastErr = err;
        if (String(err?.message || '').includes('TELEGRAM_BOT_TOKEN') || String(err?.message || '').includes('HTML পেজ')) {
          throw err;
        }
        if (attempt < 4) {
          await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
        }
      }
    }
    throw lastErr || new Error(`পার্ট ${partIndex + 1} আপলোড ব্যর্থ হয়েছে।`);
  };

  try {
    reportProgress();
    const workers = Math.min(MULTIPART_CONCURRENCY, totalParts);
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (nextIndex < totalParts) {
          if (options.signal?.aborted) throw createAbortError();
          const idx = nextIndex++;
          await uploadSinglePart(idx);
        }
      })
    );

    options.onProgress?.(94, 'ভিডিও চূড়ান্ত করা হচ্ছে...');
    const finalResp = await fetchWithRetry(
      '/api/media/upload-finalize',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({
          uniqueMediaId,
          fileName: file.name || (options.mediaType === 'audio' ? 'audio.mp3' : 'video.mp4'),
          mimeType:
            file.type ||
            (options.mediaType === 'audio'
              ? 'audio/mpeg'
              : options.mediaType === 'image'
              ? 'image/jpeg'
              : 'video/mp4'),
          mediaType: options.mediaType || (file.type.startsWith('audio/') ? 'audio' : file.type.startsWith('image/') ? 'image' : 'video'),
          totalSize: file.size,
          chunkSize: safePartSize,
          category: options.category,
          username: options.username || 'user',
          caption: options.caption,
          parts: uploadedParts,
        }),
      },
      60000,
      options.signal
    );

    const finalCt = finalResp.headers.get('content-type') || '';
    const rawText = await finalResp.text();
    let finalPayload: any = null;
    try {
      finalPayload = JSON.parse(rawText);
    } catch {
      finalPayload = null;
    }
    validateUploadResponsePayload(finalPayload, rawText, finalCt);
    if (!finalResp.ok) {
      throw createHttpError(finalPayload?.error || 'ভিডিও ম্যানিফেস্ট সংরক্ষণ ব্যর্থ হয়েছে।', finalResp.status);
    }

    options.onProgress?.(99, 'প্রসেসিং...');
    return {
      uniqueMediaId: finalPayload.uniqueMediaId,
      url: finalPayload.mediaUrl,
      type: finalPayload.mediaType || options.mediaType || 'video',
      mimeType: finalPayload.mimeType || file.type || 'video/mp4',
      fileSize: finalPayload.fileSize || file.size,
      telegramFileId: finalPayload.telegramFileId,
      telegramMessageId: Number(finalPayload.telegramMessageId),
      telegramChatId: finalPayload.telegramChatId,
      width: safeWidth,
      height: safeHeight,
      duration: safeDuration,
    };
  } catch (err) {
    await cleanupOrphanParts();
    throw err;
  }
}

/**
 * Uploads any image, video, or audio File via the secure backend proxy with automatic token refresh & retry.
 * Files > 18 MB (up to 2 GB) automatically use multi-part chunked Telegram manifest storage!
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
  let forceMultipart = preparedFile.size > MULTIPART_MANIFEST_THRESHOLD_BYTES;
  let forceChunked = preparedFile.size > DIRECT_UPLOAD_THRESHOLD_BYTES;

  activeMediaUploadsCount += 1;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (options.signal?.aborted) throw createAbortError();
      try {
        const token = await getUploadSessionToken(attempt > 0);
        if (forceMultipart) {
          return await uploadMultipartManifest(preparedFile, token, options, MULTIPART_PART_BYTES);
        }
        if (!forceChunked && preparedFile.size <= DIRECT_UPLOAD_THRESHOLD_BYTES) {
          return await uploadDirectXhr(preparedFile, token, options);
        }
        return await uploadChunked(preparedFile, token, options);
      } catch (err: any) {
        if (err?.status === 401) invalidateUploadSessionToken();
        if (err?.name === 'AbortError') throw err;
        lastErr = err;
        const msg = String(err?.message || '');
        if (
          msg.includes('TELEGRAM_BOT_TOKEN') ||
          msg.includes('অসমর্থিত') ||
          msg.includes('HTML পেজ')
        ) {
          throw err;
        }
        // Automatically escalate oversized or 413 uploads to multi-part Telegram manifest storage
        if (err?.status === 413 || msg.includes('সর্বোচ্চ সীমা')) {
          forceMultipart = true;
          continue;
        }
        // If single-request XHR hit transport/proxy reset or 5xx, switch to chunked upload on retry
        if (!forceChunked && (!err?.status || err.status === 0 || err.status >= 500)) {
          forceChunked = true;
        }
        if (attempt < 2) {
          options.onProgress?.(10, 'প্রসেসিং...');
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }

    if (lastErr && isTransientNetworkError(lastErr)) {
      throw createHttpError(
        'সার্ভার বা নেটওয়ার্ক সংযোগে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
        0
      );
    }
    throw lastErr || new Error('মিডিয়া আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
  } finally {
    activeMediaUploadsCount = Math.max(0, activeMediaUploadsCount - 1);
  }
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
    // Do NOT set crossOrigin='anonymous' on local blob: URLs — some Android WebViews taint or block frame decode.

    let settled = false;
    let triedBlackFrameRetry = false;
    let triedFallbackZero = false;

    const finish = (err?: Error, out?: File) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      if (err) reject(err);
      else if (out) resolve(out);
    };

    const isLikelyBlackFrame = (ctx: CanvasRenderingContext2D, width: number, height: number): boolean => {
      try {
        const sampleSize = 16;
        const stepX = Math.max(1, Math.floor(width / sampleSize));
        const stepY = Math.max(1, Math.floor(height / sampleSize));
        const data = ctx.getImageData(0, 0, width, height).data;
        let brightPixels = 0;
        let total = 0;
        for (let y = 0; y < height; y += stepY) {
          for (let x = 0; x < width; x += stepX) {
            const idx = (y * width + x) * 4;
            const luma = data[idx] + data[idx + 1] + data[idx + 2];
            if (luma > 24) brightPixels += 1;
            total += 1;
          }
        }
        return total > 0 && brightPixels / total < 0.03;
      } catch {
        return false;
      }
    };

    const drawCurrentFrame = (allowBlackRetry = true) => {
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

        // If the first frame is solid black (common on fade-ins), advance once and retry
        if (allowBlackRetry && !triedBlackFrameRetry && isLikelyBlackFrame(ctx, canvas.width, canvas.height)) {
          const dur =
            Number.isFinite(video.duration) && video.duration > 0.5 && video.duration < 86400
              ? video.duration
              : 0;
          if (dur > 0.6) {
            triedBlackFrameRetry = true;
            try {
              video.currentTime = Math.min(dur - 0.1, Math.max(0.5, video.currentTime + 0.5));
              return;
            } catch {
              // Proceed with current frame
            }
          }
        }

        canvas.toBlob(
          (blob) => {
            if (!blob || blob.size === 0) {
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
        drawCurrentFrame(false);
      } else {
        finish(new Error('ভিডিও ফ্রেম প্রসেস করতে সময় বেশি লাগছে'));
      }
    }, 7000);

    video.onloadeddata = () => {
      const requested = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
      if (requested <= 0.12 && video.readyState >= 2) {
        drawCurrentFrame(true);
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
        drawCurrentFrame(false);
      }
    };

    video.onseeked = () => drawCurrentFrame(true);
    video.onerror = () => {
      if (!triedFallbackZero && video.readyState >= 2) {
        triedFallbackZero = true;
        drawCurrentFrame(false);
        return;
      }
      finish(new Error('ভিডিও ফ্রেম প্রসেস করা যায়নি'));
    };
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
