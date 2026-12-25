import { auth, db } from '../firebase/config';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { resolveApiUrl } from './apiConfig';

export interface ApkTelegramPart {
  index: number;
  fileId: string;
  messageId: number;
  chatId: string;
  size: number;
}

export interface ActiveApkInfo {
  fileName: string;
  versionName: string;
  releaseNotes: string;
  fileSize: number;
  partCount?: number;
  updatedAt: string;
  updatedByUsername: string;
  downloadUrl: string;
}

export interface ServerAppInfoResponse {
  ok: boolean;
  available: boolean;
  unlimitedSize?: boolean;
  maxUploadBytes: number | null;
  partSizeBytes?: number;
  storageMode: 'local-bot-api' | 'telegram-cloud-multipart' | 'telegram-cloud-bot-api';
  telegramConfigured: boolean;
  apk: ActiveApkInfo | null;
}

export interface UploadedApkRecord extends ActiveApkInfo {
  mimeType: string;
  telegramFileId: string;
  telegramMessageId: number;
  telegramChatId: string;
  partCount: number;
  parts: ApkTelegramPart[];
  sha256?: string;
  updatedByUid: string;
}

const APK_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4MB browser upload chunks (server accepts up to 12MB per chunk)

export function formatApkSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function fetchActiveAppApkInfo(): Promise<ServerAppInfoResponse> {
  try {
    const resp = await fetch(resolveApiUrl('/api/app/info'), { cache: 'no-store' });
    if (resp.ok) {
      const data = (await resp.json()) as ServerAppInfoResponse;
      if (data?.ok) return data;
    }
  } catch {
    // Fallback to public Firestore metadata if needed
  }

  try {
    const snap = await getDoc(doc(db, 'appSettings', 'androidApk'));
    if (snap.exists()) {
      const d = snap.data() as any;
      const hasParts = Array.isArray(d?.parts) && d.parts.length > 0;
      if (hasParts || d?.telegramFileId) {
        return {
          ok: true,
          available: true,
          unlimitedSize: true,
          maxUploadBytes: null,
          storageMode: 'telegram-cloud-multipart',
          telegramConfigured: true,
          apk: {
            fileName: String(d.fileName || 'social-city.apk'),
            versionName: String(d.versionName || ''),
            releaseNotes: String(d.releaseNotes || ''),
            fileSize: Math.max(0, Number(d.fileSize) || 0),
            partCount: hasParts ? d.parts.length : Math.max(1, Number(d.partCount) || 1),
            updatedAt: String(d.updatedAt || ''),
            updatedByUsername: String(d.updatedByUsername || 'admin'),
            downloadUrl: '/api/app/download',
          },
        };
      }
    }
  } catch {}

  return {
    ok: false,
    available: false,
    unlimitedSize: true,
    maxUploadBytes: null,
    storageMode: 'telegram-cloud-multipart',
    telegramConfigured: false,
    apk: null,
  };
}

/**
 * Starts direct browser download of the latest uploaded APK from Telegram Storage proxy.
 * Returns { started: true } or { started: false, message } without using window.alert / window.open.
 */
export async function triggerApkDownload(): Promise<{ started: boolean; message?: string }> {
  const info = await fetchActiveAppApkInfo();
  if (!info.available || !info.apk) {
    return {
      started: false,
      message: 'এখনো কোনো Android App (APK) আপলোড করা হয়নি। অনুগ্রহ করে পরে আবার চেষ্টা করুন।',
    };
  }

  const link = document.createElement('a');
  link.href = resolveApiUrl(`/api/app/download?t=${Date.now()}`);
  link.setAttribute('download', info.apk.fileName || 'social-city.apk');
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return { started: true };
}

async function getAdminIdToken(forceRefresh = false): Promise<string> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) {
    throw new Error('APK আপলোড করতে অনুগ্রহ করে এডমিন অ্যাকাউন্টে লগইন করুন।');
  }
  return user.getIdToken(forceRefresh);
}

export async function uploadAppApkToTelegram(
  file: File,
  options: {
    versionName?: string;
    releaseNotes?: string;
    username?: string;
    onProgress?: (percent: number, stage: string) => void;
  }
): Promise<UploadedApkRecord> {
  if (!file) {
    throw new Error('কোনো APK ফাইল নির্বাচন করা হয়নি।');
  }
  if (!file.name.toLowerCase().endsWith('.apk')) {
    throw new Error('শুধুমাত্র Android .apk ফাইল আপলোড করা যাবে।');
  }
  if (file.size <= 0) {
    throw new Error('নির্বাচিত APK ফাইলটি খালি।');
  }

  const token = await getAdminIdToken(true);
  const totalChunks = Math.max(1, Math.ceil(file.size / APK_CHUNK_SIZE_BYTES));
  options.onProgress?.(2, 'আপলোড প্রস্তুত করা হচ্ছে...');

  const initResp = await fetch('/api/app/upload-init', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      fileName: file.name,
      totalSize: file.size,
      totalChunks,
      versionName: (options.versionName || '').trim(),
      releaseNotes: (options.releaseNotes || '').trim(),
      username: (options.username || 'admin').trim(),
    }),
  });

  const initData = await initResp.json().catch(() => ({}));
  if (!initResp.ok || !initData?.ok || !initData?.uploadId) {
    throw new Error(initData?.error || 'APK আপলোড শুরু করা যায়নি।');
  }

  const uploadId = String(initData.uploadId);

  const APK_UPLOAD_CONCURRENCY = 3;
  let activeToken = token;
  let nextIndex = 0;
  let completedChunks = 0;
  let aborted = false;
  let fatalError: Error | null = null;
  const activeXhrs = new Set<XMLHttpRequest>();
  const chunkLoadedBytes = new Array<number>(totalChunks).fill(0);

  const reportUploadProgress = () => {
    const totalLoaded = chunkLoadedBytes.reduce((sum, n) => sum + n, 0);
    const ratio = file.size > 0 ? Math.min(1, totalLoaded / file.size) : 1;
    const pct = Math.min(55, Math.max(3, Math.round(3 + ratio * 52)));
    const label =
      totalChunks > 1
        ? `সার্ভারে আপলোড হচ্ছে (${completedChunks}/${totalChunks})...`
        : 'সার্ভারে আপলোড হচ্ছে...';
    options.onProgress?.(pct, label);
  };

  const abortAllWorkers = (err: Error) => {
    if (!fatalError) fatalError = err;
    aborted = true;
    for (const xhr of activeXhrs) {
      try {
        xhr.abort();
      } catch {}
    }
    activeXhrs.clear();
  };

  const sendChunkViaXhr = (chunkIndex: number, chunkBlob: Blob, authToken: string) =>
    new Promise<{ status: number; json: any }>((resolve, reject) => {
      if (aborted) {
        reject(fatalError || new Error('আপলোড বাতিল হয়েছে।'));
        return;
      }
      const form = new FormData();
      form.append('uploadId', uploadId);
      form.append('chunkIndex', String(chunkIndex));
      form.append('chunk', chunkBlob, `apk_chunk_${chunkIndex}.part`);

      const xhr = new XMLHttpRequest();
      activeXhrs.add(xhr);
      xhr.open('POST', '/api/app/upload-chunk');
      xhr.timeout = 90000;
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const scaled = Math.min(chunkBlob.size, Math.round((evt.loaded / evt.total) * chunkBlob.size));
          if (scaled > chunkLoadedBytes[chunkIndex]) {
            chunkLoadedBytes[chunkIndex] = scaled;
            reportUploadProgress();
          }
        }
      };

      xhr.onload = () => {
        activeXhrs.delete(xhr);
        let json: any = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = null;
        }
        resolve({ status: xhr.status, json });
      };

      xhr.onerror = () => {
        activeXhrs.delete(xhr);
        reject(new Error('সার্ভারের সাথে সংযোগে অস্থায়ী সমস্যা হয়েছে।'));
      };

      xhr.ontimeout = () => {
        activeXhrs.delete(xhr);
        reject(new Error('নেটওয়ার্ক ধীরগতির কারণে রিকোয়েস্ট টাইমআউট হয়েছে।'));
      };

      xhr.onabort = () => {
        activeXhrs.delete(xhr);
        reject(fatalError || new Error('আপলোড বাতিল হয়েছে।'));
      };

      xhr.send(form);
    });

  const uploadSingleChunk = async (chunkIndex: number) => {
    const start = chunkIndex * APK_CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + APK_CHUNK_SIZE_BYTES);
    const chunkBlob = file.slice(start, end);

    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (aborted) throw fatalError || new Error('আপলোড বাতিল হয়েছে।');
      try {
        chunkLoadedBytes[chunkIndex] = 0;
        const { status, json } = await sendChunkViaXhr(chunkIndex, chunkBlob, activeToken);
        if (status === 401 && attempt < 3) {
          activeToken = await getAdminIdToken(true);
          continue;
        }
        if (status === 400 || status === 403 || status === 415) {
          const fatal = new Error(json?.error || 'নির্বাচিত ফাইলটি বৈধ Android .apk নয়।');
          abortAllWorkers(fatal);
          throw fatal;
        }
        if (status < 200 || status >= 300 || !json?.ok) {
          throw new Error(json?.error || `Chunk #${chunkIndex + 1} আপলোড ব্যর্থ হয়েছে।`);
        }
        chunkLoadedBytes[chunkIndex] = chunkBlob.size;
        completedChunks += 1;
        reportUploadProgress();
        return;
      } catch (e: any) {
        if (aborted) throw fatalError || e;
        chunkLoadedBytes[chunkIndex] = 0;
        lastErr = e instanceof Error ? e : new Error('নেটওয়ার্ক ত্রুটি');
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        }
      }
    }
    const err = lastErr || new Error(`Chunk #${chunkIndex + 1} আপলোড ব্যর্থ হয়েছে।`);
    abortAllWorkers(err);
    throw err;
  };

  const workerCount = Math.min(APK_UPLOAD_CONCURRENCY, totalChunks);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (!aborted && nextIndex < totalChunks) {
        const idx = nextIndex++;
        await uploadSingleChunk(idx);
      }
    })
  );

  options.onProgress?.(56, 'APK যাচাই ও Telegram Storage-এ সংরক্ষণ হচ্ছে...');
  let compResp: Response | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const resp = await fetch('/api/app/upload-complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeToken}`,
        },
        body: JSON.stringify({ uploadId }),
      });
      if (resp.status === 401 && attempt < 2) {
        activeToken = await getAdminIdToken(true);
        continue;
      }
      compResp = resp;
      break;
    } catch (e) {
      if (attempt === 2) throw e;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }

  const compData = await compResp!.json().catch(() => ({}));
  if (!compResp!.ok || !compData?.ok || !compData?.jobId) {
    throw new Error(compData?.error || 'APK সংরক্ষণ শুরু করা যায়নি।');
  }

  const jobId = String(compData.jobId);
  const maxTotalMs = 30 * 60 * 1000;
  const maxIdleMs = 5 * 60 * 1000;
  const startedAt = Date.now();
  let lastProgressAt = startedAt;
  let lastSignature = '';
  let pollCount = 0;
  let consecutivePollErrors = 0;
  let uploadedApk: UploadedApkRecord | null = null;

  while (Date.now() - startedAt < maxTotalMs && Date.now() - lastProgressAt < maxIdleMs) {
    const delayMs = pollCount < 8 ? 400 : 750;
    pollCount += 1;
    await new Promise((r) => setTimeout(r, delayMs));

    let statusResp: Response;
    try {
      statusResp = await fetch(`/api/app/upload-status/${encodeURIComponent(jobId)}`, {
        headers: { Authorization: `Bearer ${activeToken}` },
        cache: 'no-store',
      });
      consecutivePollErrors = 0;
    } catch (pollErr) {
      consecutivePollErrors += 1;
      if (consecutivePollErrors >= 8) {
        throw pollErr instanceof Error ? pollErr : new Error('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
      }
      await new Promise((r) => setTimeout(r, 500 * consecutivePollErrors));
      continue;
    }

    if (statusResp.status === 401) {
      activeToken = await getAdminIdToken(true);
      continue;
    }

    const statusData = await statusResp.json().catch(() => ({}));
    if (!statusResp.ok || statusData?.status === 'error') {
      throw new Error(statusData?.error || 'APK Telegram-এ আপলোড করতে সমস্যা হয়েছে।');
    }
    const sig = `${statusData?.progress ?? ''}|${statusData?.stage ?? ''}`;
    if (sig !== lastSignature) {
      lastSignature = sig;
      lastProgressAt = Date.now();
    }
    if (typeof statusData?.progress === 'number') {
      options.onProgress?.(
        Math.min(99, Math.max(56, Math.round(statusData.progress))),
        statusData.stage || 'Telegram Storage-এ সংরক্ষণ হচ্ছে...'
      );
    }
    if (statusData?.status === 'done' && statusData?.apk) {
      uploadedApk = {
        ...statusData.apk,
        partCount: Array.isArray(statusData.apk.parts)
          ? statusData.apk.parts.length
          : Math.max(1, Number(statusData.apk.partCount) || 1),
        parts: Array.isArray(statusData.apk.parts) ? statusData.apk.parts : [],
        downloadUrl: '/api/app/download',
      };
      break;
    }
  }

  if (!uploadedApk) {
    throw new Error('APK আপলোডে অতিরিক্ত সময় লাগছে। অনুগ্রহ করে কিছুক্ষণ পর আবার দেখুন।');
  }

  // Persist active APK metadata (including all Telegram parts) in Firestore for cross-restart sync
  try {
    await setDoc(doc(db, 'appSettings', 'androidApk'), {
      fileName: uploadedApk.fileName,
      versionName: uploadedApk.versionName,
      releaseNotes: uploadedApk.releaseNotes,
      fileSize: uploadedApk.fileSize,
      mimeType: uploadedApk.mimeType,
      telegramFileId: uploadedApk.telegramFileId,
      telegramMessageId: uploadedApk.telegramMessageId,
      telegramChatId: uploadedApk.telegramChatId,
      partCount: uploadedApk.partCount,
      parts: uploadedApk.parts,
      sha256: uploadedApk.sha256 || '',
      updatedAt: uploadedApk.updatedAt,
      updatedByUid: uploadedApk.updatedByUid,
      updatedByUsername: uploadedApk.updatedByUsername,
    });
  } catch (fsErr) {
    // Non-fatal if Firestore rules haven't been deployed yet; server disk cache already holds active APK
    console.warn('Firestore appSettings/androidApk sync note:', fsErr);
  }

  options.onProgress?.(100, 'সম্পন্ন ✓');
  return uploadedApk;
}

export async function deleteActiveAppApk(): Promise<void> {
  const token = await getAdminIdToken(true);
  const resp = await fetch('/api/app/delete', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || 'বর্তমান APK মুছে ফেলা যায়নি।');
  }
  try {
    await deleteDoc(doc(db, 'appSettings', 'androidApk'));
  } catch {}
}
