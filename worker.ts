/**
 * Social City — Cloudflare Workers Full-Stack API & Telegram Media Proxy
 *
 * Serves all `/api/*` endpoints directly on Cloudflare Workers alongside
 * static assets in `./dist` (`env.ASSETS`). Zero external npm dependencies.
 *
 * Required Cloudflare Secret (Dashboard -> Settings -> Variables and Secrets):
 *   - TELEGRAM_BOT_TOKEN  (BotFather token for @aissocialcitybot)
 *
 * Non-secret vars (configured in wrangler.jsonc "vars"):
 *   - TELEGRAM_CHANNEL_ID     ("-1006045397288")
 *   - TELEGRAM_API_BASE_URL   ("https://api.telegram.org")
 *   - FIREBASE_PROJECT_ID     ("photo-a2213")
 */

interface WorkerAssetsBinding {
  fetch(input: Request | URL | string, init?: RequestInit): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: WorkerAssetsBinding;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHANNEL_ID?: string;
  TELEGRAM_API_BASE_URL?: string;
  FIREBASE_PROJECT_ID?: string;
  VIDEO_ACCESS_SECRET?: string;
  ADMIN_EMAILS?: string;
  ALLOWED_ORIGINS?: string;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface VerifiedUser {
  uid: string;
  email?: string;
  isAnonymous: boolean;
  isAdmin: boolean;
  bearerToken: string;
}

interface CachedFilePath {
  filePath: string;
  fileSize?: number;
  expiresAt: number;
}

interface LocationSuggestion {
  id: string;
  name: string;
  subtitle: string;
  fullLabel: string;
  displayName: string;
  lat?: string;
  lon?: string;
  type?: string;
}

const DEFAULT_CHANNEL_ID = '-1006045397288';
const CHANNEL_USERNAME = '@aissocialcity';
const CHANNEL_LINK = 'https://t.me/aissocialcity';
const DEFAULT_API_BASE = 'https://api.telegram.org';
const DEFAULT_FIREBASE_PROJECT_ID = 'photo-a2213';
const DEFAULT_CLOUD_MAX_BYTES = 20 * 1024 * 1024;
const DIRECT_UPLOAD_SAFE_MAX_BYTES = 19 * 1024 * 1024;
const CHUNK_PART_BYTES = 8 * 1024 * 1024;
const MAX_CHUNKED_PART_BYTES = 18 * 1024 * 1024;
const MAX_CHUNKED_TOTAL_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB via multi-part Telegram manifest
const MAX_CHUNKED_PARTS = 512;
const MANIFEST_CACHE_TTL_MS = 30 * 60 * 1000;
const TELEGRAM_FILE_ID_REGEX = /^[A-Za-z0-9_-]{8,256}$/;
const FILE_PATH_TTL_MS = 45 * 60 * 1000;
const LOCATION_CACHE_TTL_MS = 10 * 60 * 1000;

interface ChunkManifestPart {
  i: number;
  fid: string;
  mid: number;
  s: number;
}

interface ChunkedMediaManifest {
  v: 1;
  type: 'chunked-telegram-media';
  uniqueMediaId: string;
  mediaType: 'image' | 'video' | 'audio';
  mimeType: string;
  fileName: string;
  totalSize: number;
  chunkSize: number;
  parts: ChunkManifestPart[];
}

const ALLOWED_CATEGORIES: Record<string, string> = {
  posts: 'posts',
  reels: 'reels',
  stories: 'stories',
  avatars: 'avatars',
  covers: 'covers',
  messages: 'messages',
  audio: 'audio',
  ads: 'ads',
  boost: 'boost',
};

const EXT_TO_MIME: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  avi: 'video/x-msvideo',
  '3gp': 'video/3gpp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  heic: 'image/heic',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  wav: 'audio/wav',
  flac: 'audio/flac',
};

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/x-msvideo',
  'video/3gpp',
  'video/mpeg',
  'video/ogg',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/ogg',
  'audio/webm',
  'audio/wav',
  'audio/flac',
]);

// Per-isolate caches (safe across stateless Workers)
const filePathCache = new Map<string, CachedFilePath>();
const manifestCache = new Map<string, { expiresAt: number; manifest: ChunkedMediaManifest }>();
const locationSearchCache = new Map<string, { expiresAt: number; results: LocationSuggestion[] }>();
const idempotencyUploadCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
let jwkCache: { keys: Map<string, CryptoKey>; expiresAt: number } | null = null;

function getConfig(env: WorkerEnv) {
  const botToken = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const channelId = String(env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
  const apiBaseUrl = (String(env.TELEGRAM_API_BASE_URL || DEFAULT_API_BASE).trim() || DEFAULT_API_BASE).replace(/\/+$/, '');
  const firebaseProjectId = String(env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim() || DEFAULT_FIREBASE_PROJECT_ID;
  const isLocalBotApi = !apiBaseUrl.includes('api.telegram.org');
  const maxUploadBytes = isLocalBotApi ? 500 * 1024 * 1024 : DEFAULT_CLOUD_MAX_BYTES;
  const maxDownloadBytes = isLocalBotApi ? 500 * 1024 * 1024 : DEFAULT_CLOUD_MAX_BYTES;
  return {
    botToken,
    channelId,
    apiBaseUrl,
    firebaseProjectId,
    isLocalBotApi,
    maxUploadBytes,
    maxDownloadBytes,
  };
}

function sanitizeTelegramText(text: string): string {
  return String(text || '').replace(/bot\d+:[A-Za-z0-9_-]{20,}/g, 'bot[REDACTED]');
}

function translateTelegramError(message: string): string {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('unauthorized') || lower.includes('401')) {
    return 'Telegram Bot Token সঠিক নয় বা বাতিল হয়েছে। Cloudflare Secrets-এ সঠিক TELEGRAM_BOT_TOKEN দিন।';
  }
  if (lower.includes('chat not found')) {
    return 'Telegram চ্যানেল পাওয়া যায়নি। চ্যানেল আইডি (-1006045397288) এবং বটটি চ্যানেলে যুক্ত আছে কিনা যাচাই করুন।';
  }
  if (lower.includes('not enough rights') || lower.includes('have no rights')) {
    return 'চ্যানেলে পোস্ট করার জন্য বটটিকে Admin করুন এবং Post Messages অনুমতি চালু রাখুন।';
  }
  if (lower.includes('file is too big')) {
    return 'ফাইলের সাইজ Telegram Cloud Bot API সীমা (20 MB) অতিক্রম করেছে।';
  }
  if (lower.includes('message to edit not found') || lower.includes('message is not modified')) {
    return 'Telegram মেসেজটি পাওয়া যায়নি বা আগেই আপডেট হয়েছে।';
  }
  return sanitizeTelegramText(message || 'Telegram API অনুরোধ ব্যর্থ হয়েছে।');
}

function getCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('origin') || '';
  const allowedList = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  let allowOrigin = '*';
  if (origin && allowedList.length > 0) {
    if (allowedList.includes(origin) || allowedList.includes('*')) {
      allowOrigin = origin;
    } else {
      allowOrigin = allowedList[0];
    }
  } else if (origin) {
    allowOrigin = origin;
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, X-Requested-With, Idempotency-Key',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition, X-Media-Source, X-Media-Runtime',
    'Access-Control-Max-Age': '86400',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    Vary: 'Origin',
  };
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
      ...(extraHeaders || {}),
    },
  });
}

function getSafeCategory(raw: unknown): string {
  const key = String(raw || 'posts').trim().toLowerCase();
  return ALLOWED_CATEGORIES[key] || 'posts';
}

function getFileExt(name: string): string {
  const m = String(name || '').toLowerCase().match(/\.([a-z0-9]{2,5})(?:\?|$)/);
  return m ? m[1] : '';
}

function resolveMimeAndType(
  rawMime: string,
  fileName: string,
  requestedType?: string
): { valid: boolean; mimeType: string; mediaType: 'image' | 'video' | 'audio' } {
  let mime = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (!mime || mime === 'application/octet-stream') {
    const ext = getFileExt(fileName);
    if (ext && EXT_TO_MIME[ext]) mime = EXT_TO_MIME[ext];
  }

  const reqKind = requestedType === 'video' || requestedType === 'audio' || requestedType === 'image' ? requestedType : undefined;

  if (mime.startsWith('image/') || ALLOWED_IMAGE_MIMES.has(mime)) {
    return {
      valid: ALLOWED_IMAGE_MIMES.has(mime) || mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp' || mime === 'image/gif',
      mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      mediaType: 'image',
    };
  }
  if (mime.startsWith('video/') || ALLOWED_VIDEO_MIMES.has(mime)) {
    return {
      valid: true,
      mimeType: mime,
      mediaType: 'video',
    };
  }
  if (mime.startsWith('audio/') || ALLOWED_AUDIO_MIMES.has(mime)) {
    return {
      valid: true,
      mimeType: mime === 'audio/mp3' ? 'audio/mpeg' : mime,
      mediaType: 'audio',
    };
  }

  if (reqKind === 'video') return { valid: true, mimeType: 'video/mp4', mediaType: 'video' };
  if (reqKind === 'audio') return { valid: true, mimeType: 'audio/mpeg', mediaType: 'audio' };
  if (reqKind === 'image') return { valid: true, mimeType: 'image/jpeg', mediaType: 'image' };

  return { valid: false, mimeType: mime || 'application/octet-stream', mediaType: 'image' };
}

function inferMimeFromTelegramPath(filePath: string): string {
  const lower = String(filePath || '').replace(/^\/+/, '').toLowerCase();
  if (lower.startsWith('photos/')) return 'image/jpeg';
  if (lower.startsWith('videos/')) return 'video/mp4';
  if (lower.startsWith('animations/')) return 'video/mp4';
  if (lower.startsWith('video_notes/')) return 'video/mp4';
  if (lower.startsWith('voice/')) return 'audio/ogg';
  if (lower.startsWith('music/') || lower.startsWith('audio/')) return 'audio/mpeg';
  return '';
}

function getSafeExtensionForMime(mimeType: string, mediaType: 'image' | 'video' | 'audio'): string {
  const m = String(mimeType || '').split(';')[0].trim().toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  if (m === 'image/avif') return 'avif';
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/webm') return 'webm';
  if (m === 'video/quicktime') return 'mov';
  if (m === 'video/x-matroska') return 'mkv';
  if (m === 'video/3gpp') return '3gp';
  if (m === 'video/ogg') return 'ogv';
  if (m === 'audio/mpeg' || m === 'audio/mp3') return 'mp3';
  if (m === 'audio/mp4' || m === 'audio/m4a' || m === 'audio/x-m4a') return 'm4a';
  if (m === 'audio/ogg') return 'ogg';
  if (m === 'audio/webm') return 'webm';
  if (m === 'audio/wav') return 'wav';
  if (m === 'audio/aac') return 'aac';
  if (m === 'audio/flac') return 'flac';
  return mediaType === 'video' ? 'mp4' : mediaType === 'audio' ? 'mp3' : 'jpg';
}

function isCacheableMediaResponse(status: number, contentType: string, isRestricted: boolean): boolean {
  if (isRestricted || status !== 200) return false;
  const ct = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (!ct) return false;
  if (ct.startsWith('text/') || ct === 'application/json' || ct.includes('html') || ct.includes('xml')) {
    return false;
  }
  return (
    ct.startsWith('image/') ||
    ct.startsWith('video/') ||
    ct.startsWith('audio/') ||
    ct === 'application/octet-stream'
  );
}

function sliceStreamRange(
  sourceBody: ReadableStream<Uint8Array>,
  start: number,
  end: number,
  ctx: WorkerExecutionContext
): ReadableStream<Uint8Array> {
  const expectedBytes = end - start + 1;
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const reader = sourceBody.getReader();
  const writer = writable.getWriter();

  ctx.waitUntil(
    (async () => {
      let skipped = 0;
      let emitted = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;
          let view = value;
          if (skipped < start) {
            const toSkip = Math.min(start - skipped, view.byteLength);
            skipped += toSkip;
            if (toSkip >= view.byteLength) continue;
            view = view.subarray(toSkip);
          }
          const remaining = expectedBytes - emitted;
          if (remaining <= 0) break;
          const slice = view.byteLength > remaining ? view.subarray(0, remaining) : view;
          try {
            await writer.write(slice);
          } catch {
            break;
          }
          emitted += slice.byteLength;
          if (emitted >= expectedBytes) break;
        }
      } catch {
        // Client disconnected or upstream ended early
      } finally {
        reader.cancel().catch(() => {});
        await writer.close().catch(() => {});
      }
    })()
  );

  return readable;
}

function resolveEffectiveMime(params: {
  filePath: string;
  requestedKind?: string;
  upstreamMime?: string;
}): string {
  const up = String(params.upstreamMime || '').split(';')[0].trim().toLowerCase();
  if (up && up !== 'application/octet-stream' && up !== 'binary/octet-stream' && !up.startsWith('text/')) {
    return up;
  }
  const ext = getFileExt(params.filePath);
  if (ext && EXT_TO_MIME[ext]) return EXT_TO_MIME[ext];
  if (params.requestedKind === 'video') return 'video/mp4';
  if (params.requestedKind === 'audio') return 'audio/mpeg';
  if (params.requestedKind === 'image') return 'image/jpeg';
  // Telegram Cloud Bot API frequently returns extensionless paths like `videos/file_135`
  // or `photos/file_129` with `application/octet-stream`.
  const tgPathMime = inferMimeFromTelegramPath(params.filePath);
  if (tgPathMime) return tgPathMime;
  return 'application/octet-stream';
}

function generateId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now()}_${hex}`;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getFirebaseJwks(): Promise<Map<string, CryptoKey>> {
  const now = Date.now();
  if (jwkCache && jwkCache.expiresAt > now) return jwkCache.keys;

  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase public keys');
  }
  const data = (await resp.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
  const map = new Map<string, CryptoKey>();
  for (const jwk of data.keys || []) {
    if (!jwk.kid) continue;
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    map.set(jwk.kid, key);
  }

  // Respect Cache-Control max-age when available (default 1h)
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]) * 1000, 6 * 3600 * 1000) : 3600 * 1000;
  jwkCache = { keys: map, expiresAt: now + Math.max(300_000, ttlMs) };
  return map;
}

async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<{ uid: string; email?: string; isAnonymous: boolean } | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(headerB64))) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(payloadB64))) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      firebase?: { sign_in_provider?: string };
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (payload.iat && payload.iat > nowSec + 300) return null;

    let keys = await getFirebaseJwks();
    let key = keys.get(header.kid);
    if (!key) {
      jwkCache = null;
      keys = await getFirebaseJwks();
      key = keys.get(header.kid);
    }
    if (!key) return null;

    const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signature = base64UrlToUint8Array(sigB64);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      signature as unknown as BufferSource,
      signedData as unknown as BufferSource
    );
    if (!valid) return null;

    const provider = payload.firebase?.sign_in_provider || '';
    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      isAnonymous: provider === 'anonymous',
    };
  } catch {
    return null;
  }
}

function getBearerToken(request: Request): string {
  const auth = request.headers.get('authorization') || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values) ? val.arrayValue.values.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeFirestoreValue(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.filter((v) => v !== undefined).map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function decodeFirestoreDoc(docJson: any): Record<string, any> | null {
  if (!docJson?.fields || typeof docJson.fields !== 'object') return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  if (typeof docJson.name === 'string') {
    const segs = docJson.name.split('/');
    if (!out.id && segs.length > 0) out.id = segs[segs.length - 1];
  }
  return out;
}

function firestoreBaseUrl(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

async function firestoreRestGet(
  projectId: string,
  collection: string,
  docId: string,
  bearerToken?: string
): Promise<Record<string, any> | null> {
  try {
    const headers: Record<string, string> = {};
    if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
    const resp = await fetch(
      `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      { headers }
    );
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    return decodeFirestoreDoc(json);
  } catch {
    return null;
  }
}

async function firestoreRestSet(
  projectId: string,
  collection: string,
  docId: string,
  data: Record<string, any>,
  bearerToken: string
): Promise<{ ok: boolean; status: number }> {
  try {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    const resp = await fetch(
      `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
      }
    );
    return { ok: resp.ok, status: resp.status };
  } catch {
    return { ok: false, status: 500 };
  }
}

async function firestoreRestDelete(
  projectId: string,
  collection: string,
  docId: string,
  bearerToken: string
): Promise<boolean> {
  try {
    const resp = await fetch(
      `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${bearerToken}` },
      }
    );
    return resp.ok || resp.status === 404;
  } catch {
    return false;
  }
}

async function firestoreRestList(
  projectId: string,
  collection: string,
  bearerToken: string,
  pageSize = 200
): Promise<Record<string, any>[]> {
  try {
    const resp = await fetch(
      `${firestoreBaseUrl(projectId)}/${encodeURIComponent(collection)}?pageSize=${pageSize}`,
      {
        headers: { Authorization: `Bearer ${bearerToken}` },
      }
    );
    if (!resp.ok) return [];
    const data = (await resp.json().catch(() => null)) as { documents?: any[] } | null;
    const docs: Record<string, any>[] = [];
    for (const raw of data?.documents || []) {
      const parsed = decodeFirestoreDoc(raw);
      if (parsed) docs.push(parsed);
    }
    return docs;
  } catch {
    return [];
  }
}

function buildDeletedOverlayPreviewSvgDataUrl(params: {
  videoId: string;
  username: string;
  messageId: number;
  deletedAt: string;
  caption?: string;
}): string {
  const esc = (v: string) =>
    String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const dateLabel = (() => {
    try {
      return new Date(params.deletedAt).toISOString().slice(0, 10);
    } catch {
      return 'ARCHIVED';
    }
  })();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640">
  <rect width="360" height="640" fill="#111114"/>
  <rect x="18" y="18" width="324" height="604" rx="24" fill="#18181b" stroke="#ef4444" stroke-opacity="0.45" stroke-width="2"/>
  <rect x="90" y="250" width="180" height="44" rx="10" fill="#ef4444"/>
  <text x="180" y="279" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="800" fill="#ffffff" letter-spacing="3">DELETED</text>
  <text x="180" y="328" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#e4e4e7">@${esc(params.username || 'user')}</text>
  <text x="180" y="352" text-anchor="middle" font-family="monospace" font-size="11" fill="#a1a1aa">ID: ${esc(params.videoId.slice(0, 22))}</text>
  <text x="180" y="374" text-anchor="middle" font-family="monospace" font-size="11" fill="#a1a1aa">MSG: #${params.messageId || 0} · ${esc(dateLabel)}</text>
  <text x="180" y="408" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#71717a">Retained in Telegram Archive</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function isFirestoreAdmin(
  projectId: string,
  uid: string,
  bearerToken: string,
  email?: string,
  adminEmailsEnv?: string
): Promise<boolean> {
  if (email && adminEmailsEnv) {
    const allowed = adminEmailsEnv
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (allowed.includes(email.toLowerCase())) return true;
  }
  const [adminDoc, userDoc] = await Promise.all([
    firestoreRestGet(projectId, 'admins', uid, bearerToken),
    firestoreRestGet(projectId, 'users', uid, bearerToken),
  ]);
  if (adminDoc) return true;
  if (userDoc && (userDoc.isAdmin === true || userDoc.role === 'admin' || userDoc.role === 'superadmin')) {
    return true;
  }
  return false;
}

async function requireAuthUser(
  request: Request,
  env: WorkerEnv,
  allowAnonymous = true
): Promise<{ user?: VerifiedUser; error?: string; status?: number }> {
  const bearerToken = getBearerToken(request);
  if (!bearerToken) return { error: 'লগইন টোকেন পাওয়া যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।', status: 401 };
  const cfg = getConfig(env);
  const verified = await verifyFirebaseIdToken(bearerToken, cfg.firebaseProjectId);
  if (!verified) return { error: 'সেশন মেয়াদোত্তীর্ণ বা অবৈধ। অনুগ্রহ করে পুনরায় লগইন করুন।', status: 401 };
  if (!allowAnonymous && verified.isAnonymous) {
    return { error: 'এই কাজটি করতে আপনার একাউন্টে লগইন করুন।', status: 403 };
  }
  const isAdmin = verified.isAnonymous
    ? false
    : await isFirestoreAdmin(cfg.firebaseProjectId, verified.uid, bearerToken, verified.email, env.ADMIN_EMAILS);
  return {
    user: {
      uid: verified.uid,
      email: verified.email,
      isAnonymous: verified.isAnonymous,
      isAdmin,
      bearerToken,
    },
  };
}

async function getAccessHmacKey(env: WorkerEnv): Promise<CryptoKey | null> {
  const secretRaw = String(env.VIDEO_ACCESS_SECRET || env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!secretRaw) return null;
  const seed = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`sc_video_access_v1:${secretRaw}`) as unknown as BufferSource
  );
  return crypto.subtle.importKey('raw', seed, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

async function signMediaAccessToken(
  env: WorkerEnv,
  fileId: string,
  uid: string,
  scope: 'private' | 'admin',
  ttlSec = 7200
): Promise<string | null> {
  const key = await getAccessHmacKey(env);
  if (!key) return null;
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = `${fileId}.${uid}.${scope}.${exp}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload) as unknown as BufferSource)
  );
  return `${exp}.${uid}.${scope}.${uint8ArrayToBase64Url(sig)}`;
}

async function verifyMediaAccessToken(
  env: WorkerEnv,
  token: string,
  fileId: string
): Promise<{ valid: boolean; uid: string; scope: 'private' | 'admin' } | null> {
  try {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 4) return null;
    const [expStr, uid, scope, sigB64] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
    if (scope !== 'private' && scope !== 'admin') return null;
    const key = await getAccessHmacKey(env);
    if (!key) return null;
    const payload = `${fileId}.${uid}.${scope}.${exp}`;
    const sig = base64UrlToUint8Array(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sig as unknown as BufferSource,
      new TextEncoder().encode(payload) as unknown as BufferSource
    );
    return valid ? { valid: true, uid, scope } : null;
  } catch {
    return null;
  }
}

async function callTelegramApi(
  env: WorkerEnv,
  method: string,
  init?: RequestInit,
  timeoutMs = 20000
): Promise<any> {
  const cfg = getConfig(env);
  if (!cfg.botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN সেট করা হয়নি।');
  }
  const url = `${cfg.apiBaseUrl}/bot${cfg.botToken}/${method}`;
  const resp = await fetch(url, {
    ...init,
    signal: init?.signal || AbortSignal.timeout(timeoutMs),
  });
  const data = (await resp.json().catch(() => null)) as any;
  if (!resp.ok || !data?.ok) {
    const err = new Error(sanitizeTelegramText(data?.description || `Telegram API HTTP ${resp.status}`)) as Error & {
      status?: number;
    };
    err.status = resp.status;
    throw err;
  }
  return data.result;
}

async function resolveTelegramFilePath(
  env: WorkerEnv,
  fileId: string
): Promise<{ filePath: string; fileSize?: number }> {
  const cached = filePathCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return { filePath: cached.filePath, fileSize: cached.fileSize };
  }
  const result = await callTelegramApi(env, 'getFile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: fileId }),
  });
  const filePath = String(result?.file_path || '');
  if (!filePath) throw new Error('Telegram file_path পাওয়া যায়নি।');
  const fileSize = Number(result?.file_size) > 0 ? Number(result.file_size) : undefined;
  filePathCache.set(fileId, {
    filePath,
    fileSize,
    expiresAt: Date.now() + FILE_PATH_TTL_MS,
  });
  if (filePathCache.size > 1000) {
    const first = filePathCache.keys().next().value;
    if (first) filePathCache.delete(first);
  }
  return { filePath, fileSize };
}

function parseHttpRange(
  rawRange: string,
  totalSize: number
): { start: number; end: number } | 'unsatisfiable' | null {
  if (!rawRange || !rawRange.toLowerCase().startsWith('bytes=') || totalSize <= 0) return null;
  const spec = rawRange.slice(6).split(',')[0].trim();
  const dash = spec.indexOf('-');
  if (dash < 0) return null;
  const startStr = spec.slice(0, dash).trim();
  const endStr = spec.slice(dash + 1).trim();

  if (startStr === '') {
    const suffix = Number(endStr);
    if (!Number.isInteger(suffix) || suffix <= 0) return 'unsatisfiable';
    const start = Math.max(0, totalSize - suffix);
    return { start, end: totalSize - 1 };
  }
  const start = Number(startStr);
  if (!Number.isInteger(start) || start < 0 || start >= totalSize) return 'unsatisfiable';
  if (endStr === '') return { start, end: totalSize - 1 };
  const end = Number(endStr);
  if (!Number.isInteger(end) || end < start) return 'unsatisfiable';
  return { start, end: Math.min(end, totalSize - 1) };
}

function getDefaultEdgeCache(): Cache | null {
  const cachesObj = (globalThis as any).caches;
  return cachesObj?.default || null;
}

async function handleMediaStream(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext,
  fileId: string,
  isHead: boolean,
  corsHeaders: Record<string, string>
): Promise<Response> {
  if (!TELEGRAM_FILE_ID_REGEX.test(fileId)) {
    return jsonResponse({ error: 'Invalid media file identifier' }, 400, corsHeaders);
  }

  const cfg = getConfig(env);
  if (!cfg.botToken) {
    return jsonResponse(
      { error: 'TELEGRAM_BOT_TOKEN Cloudflare Secrets-এ সেট করা হয়নি।' },
      503,
      corsHeaders
    );
  }

  const url = new URL(request.url);
  const requestedKind = (url.searchParams.get('type') || '').trim().toLowerCase();
  const isChunkedHint = url.searchParams.get('chunked') === '1';
  const tokenParam = (url.searchParams.get('token') || '').trim();
  const rawRange = (request.headers.get('range') || '').trim();
  const isRestricted = Boolean(tokenParam);

  if (tokenParam) {
    const verified = await verifyMediaAccessToken(env, tokenParam, fileId);
    if (!verified) {
      return jsonResponse({ error: 'প্রাইভেট মিডিয়া অ্যাক্সেস টোকেন মেয়াদোত্তীর্ণ বা অবৈধ।' }, 403, corsHeaders);
    }
  }

  // Fast path: if this is a chunked multi-part manifest video/file, stream directly via Range-aware part stitcher
  if (isChunkedHint) {
    const manifestResp = await handleChunkedManifestStream({
      env,
      ctx,
      fileId,
      isHead,
      rawRange,
      isRestricted,
      corsHeaders,
    });
    if (manifestResp) return manifestResp;
  }

  const edgeCache = getDefaultEdgeCache();
  const cacheKeyUrl = new URL(request.url);
  cacheKeyUrl.searchParams.delete('token');
  const cacheReq = new Request(cacheKeyUrl.toString(), { method: 'GET' });

  // 1. Check Cloudflare Edge Cache for public media (wrapped in try/catch for *.workers.dev safety)
  if (!isRestricted && !isHead && !isChunkedHint && edgeCache) {
    try {
      const lookupReq = rawRange
        ? new Request(cacheKeyUrl.toString(), { method: 'GET', headers: { Range: rawRange } })
        : cacheReq;
      const cachedHit = await edgeCache.match(lookupReq);
      if (cachedHit) {
        const hitMime = cachedHit.headers.get('content-type') || '';
        const isSafeHit = cachedHit.status === 206 || isCacheableMediaResponse(cachedHit.status, hitMime, false);
        if (isSafeHit) {
          const hitHeaders = new Headers(cachedHit.headers);
          for (const [k, v] of Object.entries(corsHeaders)) hitHeaders.set(k, v);
          hitHeaders.set('Vary', 'Range');
          hitHeaders.set('X-Media-Runtime', 'cloudflare-worker');
          hitHeaders.set('X-Media-Source', 'edge-cache');
          return new Response(cachedHit.body, {
            status: cachedHit.status,
            headers: hitHeaders,
          });
        }
      }

      // On Range cache miss, try slicing a previously cached full 200 entry
      if (rawRange) {
        const fullCached = await edgeCache.match(cacheReq);
        if (fullCached && fullCached.status === 200 && fullCached.body) {
          const fullMime = fullCached.headers.get('content-type') || '';
          const fullLen = Number(fullCached.headers.get('content-length') || 0);
          if (fullLen > 0 && isCacheableMediaResponse(200, fullMime, false)) {
            const parsed = parseHttpRange(rawRange, fullLen);
            const sliceHeaders = new Headers(fullCached.headers);
            for (const [k, v] of Object.entries(corsHeaders)) sliceHeaders.set(k, v);
            sliceHeaders.set('Accept-Ranges', 'bytes');
            sliceHeaders.set('Vary', 'Range');
            sliceHeaders.set('X-Media-Runtime', 'cloudflare-worker');
            sliceHeaders.set('X-Media-Source', 'edge-cache-sliced');
            if (parsed === 'unsatisfiable') {
              fullCached.body.cancel().catch(() => {});
              sliceHeaders.set('Content-Range', `bytes */${fullLen}`);
              sliceHeaders.delete('Content-Length');
              return new Response(null, { status: 416, headers: sliceHeaders });
            }
            if (parsed) {
              const readable = sliceStreamRange(fullCached.body, parsed.start, parsed.end, ctx);
              sliceHeaders.set('Content-Range', `bytes ${parsed.start}-${parsed.end}/${fullLen}`);
              sliceHeaders.set('Content-Length', String(parsed.end - parsed.start + 1));
              return new Response(readable, { status: 206, headers: sliceHeaders });
            }
          }
          fullCached.body.cancel().catch(() => {});
        }
      }
    } catch {}
  }

  // 2. Resolve Telegram file_path
  let resolved: { filePath: string; fileSize?: number };
  try {
    resolved = await resolveTelegramFilePath(env, fileId);
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('file is too big')) {
      return jsonResponse(
        { error: 'ফাইলটির সাইজ ২০ মেগাবাইটের বেশি হওয়ায় সরাসরি স্ট্রিম করা যাচ্ছে না।' },
        413,
        corsHeaders
      );
    }
    return jsonResponse({ error: translateTelegramError(msg) }, 404, corsHeaders);
  }

  // Auto-detect chunked manifest even if ?chunked=1 was omitted
  if (
    !isChunkedHint &&
    (resolved.filePath.toLowerCase().includes('sc_manifest_') || resolved.filePath.toLowerCase().endsWith('.json'))
  ) {
    const manifestResp = await handleChunkedManifestStream({
      env,
      ctx,
      fileId,
      isHead,
      rawRange,
      isRestricted,
      corsHeaders,
      preResolved: resolved,
    });
    if (manifestResp) return manifestResp;
  }

  // 3. Lightweight HEAD probe
  if (isHead) {
    const mime = resolveEffectiveMime({ filePath: resolved.filePath, requestedKind });
    const headers: Record<string, string> = {
      ...corsHeaders,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      Vary: 'Range',
      'Cache-Control': isRestricted
        ? 'private, no-store'
        : 'public, max-age=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
    };
    if (resolved.fileSize && resolved.fileSize > 0) {
      if (rawRange) {
        const parsed = parseHttpRange(rawRange, resolved.fileSize);
        if (parsed === 'unsatisfiable') {
          headers['Content-Range'] = `bytes */${resolved.fileSize}`;
          return new Response(null, { status: 416, headers });
        }
        if (parsed) {
          headers['Content-Range'] = `bytes ${parsed.start}-${parsed.end}/${resolved.fileSize}`;
          headers['Content-Length'] = String(parsed.end - parsed.start + 1);
          return new Response(null, { status: 206, headers });
        }
      }
      headers['Content-Length'] = String(resolved.fileSize);
    }
    return new Response(null, { status: 200, headers });
  }

  // 4. Fetch from Telegram file endpoint (with Range support + 404 path refresh)
  const upstreamHeaders: Record<string, string> = {};
  if (rawRange) upstreamHeaders.Range = rawRange;

  const makeFileUrl = (fp: string) =>
    `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${fp.replace(/^\/+/, '')}`;

  let upstreamResp = await fetch(makeFileUrl(resolved.filePath), {
    method: 'GET',
    headers: upstreamHeaders,
  });

  if (upstreamResp.status === 404) {
    filePathCache.delete(fileId);
    resolved = await resolveTelegramFilePath(env, fileId);
    upstreamResp = await fetch(makeFileUrl(resolved.filePath), {
      method: 'GET',
      headers: upstreamHeaders,
    });
  }

  if (upstreamResp.status === 416) {
    const crHeader = upstreamResp.headers.get('content-range');
    const knownTotal = resolved.fileSize && resolved.fileSize > 0 ? resolved.fileSize : 0;
    const rangeHeaders: Record<string, string> = {
      ...corsHeaders,
      'Accept-Ranges': 'bytes',
      Vary: 'Range',
      'X-Media-Runtime': 'cloudflare-worker',
      'X-Media-Source': 'telegram-origin',
      'Content-Range': crHeader || (knownTotal > 0 ? `bytes */${knownTotal}` : 'bytes */*'),
    };
    return new Response(null, { status: 416, headers: rangeHeaders });
  }

  if (!upstreamResp.ok && upstreamResp.status !== 206) {
    return jsonResponse({ error: 'Media stream unavailable' }, upstreamResp.status || 502, corsHeaders);
  }

  const finalMime = resolveEffectiveMime({
    filePath: resolved.filePath,
    requestedKind,
    upstreamMime: upstreamResp.headers.get('content-type') || '',
  });

  const basePublicHeaders: Record<string, string> = {
    'Content-Type': finalMime,
    'Accept-Ranges': 'bytes',
    Vary: 'Range',
    'Cache-Control': isRestricted
      ? 'private, no-store'
      : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'X-Media-Runtime': 'cloudflare-worker',
    'X-Media-Source': 'telegram-origin',
  };

  const respHeaders = new Headers({
    ...basePublicHeaders,
    ...corsHeaders,
    Vary: 'Range',
  });

  const contentLength = upstreamResp.headers.get('content-length');
  const contentRange = upstreamResp.headers.get('content-range');
  if (contentLength) respHeaders.set('Content-Length', contentLength);
  if (contentRange) respHeaders.set('Content-Range', contentRange);

  // If caller requested a Range but Telegram returned full 200, slice manually to return valid 206
  const totalKnown = Number(contentLength || resolved.fileSize || 0);
  if (rawRange && upstreamResp.status === 200 && totalKnown > 0 && upstreamResp.body) {
    const parsed = parseHttpRange(rawRange, totalKnown);
    if (parsed === 'unsatisfiable') {
      upstreamResp.body.cancel().catch(() => {});
      respHeaders.set('Content-Range', `bytes */${totalKnown}`);
      respHeaders.delete('Content-Length');
      return new Response(null, { status: 416, headers: respHeaders });
    }
    if (parsed) {
      const readable = sliceStreamRange(upstreamResp.body, parsed.start, parsed.end, ctx);
      respHeaders.set('Content-Range', `bytes ${parsed.start}-${parsed.end}/${totalKnown}`);
      respHeaders.set('Content-Length', String(parsed.end - parsed.start + 1));
      respHeaders.set('X-Media-Source', 'telegram-range-sliced');
      return new Response(readable, { status: 206, headers: respHeaders });
    }
  }

  // Cache full public 200 media responses at Cloudflare Edge WITHOUT CORS/Origin baked in
  if (
    !isRestricted &&
    upstreamResp.status === 200 &&
    !rawRange &&
    edgeCache &&
    upstreamResp.body &&
    isCacheableMediaResponse(200, finalMime, isRestricted)
  ) {
    const [clientStream, cacheStream] = upstreamResp.body.tee();
    const cacheHeaders = new Headers(basePublicHeaders);
    if (contentLength) cacheHeaders.set('Content-Length', contentLength);
    ctx.waitUntil(
      Promise.resolve()
        .then(() =>
          edgeCache.put(
            cacheReq,
            new Response(cacheStream, {
              status: 200,
              headers: cacheHeaders,
            })
          )
        )
        .catch(() => {})
    );
    return new Response(clientStream, {
      status: 200,
      headers: respHeaders,
    });
  }

  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    headers: respHeaders,
  });
}

async function handleMediaUpload(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  if (!cfg.botToken) {
    return jsonResponse(
      { error: 'TELEGRAM_BOT_TOKEN Cloudflare Secrets-এ সেট করা হয়নি।' },
      503,
      corsHeaders
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: 'অবৈধ আপলোড ডেটা ফরম্যাট।' }, 400, corsHeaders);
  }

  const fileEntry = formData.get('file');
  if (!fileEntry || typeof fileEntry === 'string') {
    return jsonResponse({ error: 'কোনো মিডিয়া ফাইল পাওয়া যায়নি।' }, 400, corsHeaders);
  }

  const file = fileEntry as File;
  if (!file.size || file.size <= 0) {
    return jsonResponse({ error: 'ফাইলটি খালি।' }, 400, corsHeaders);
  }

  const categoryKey = getSafeCategory(formData.get('category'));
  const requestedTypeRaw = String(formData.get('mediaType') || '').trim().toLowerCase();
  const resolved = resolveMimeAndType(file.type, file.name || 'media', requestedTypeRaw);
  if (!resolved.valid) {
    return jsonResponse({ error: `অসমর্থিত ফাইল ফরম্যাট (${file.type || 'unknown'})।` }, 415, corsHeaders);
  }

  if (file.size > cfg.maxUploadBytes) {
    const limitMb = Math.round(cfg.maxUploadBytes / (1024 * 1024));
    return jsonResponse(
      { error: `ফাইলের সাইজ সর্বোচ্চ সীমা (${limitMb} MB) অতিক্রম করেছে।` },
      413,
      corsHeaders
    );
  }

  if (resolved.mimeType === 'image/heic' || resolved.mimeType === 'image/heif') {
    return jsonResponse(
      { error: 'অসমর্থিত ছবি ফরম্যাট (HEIC/HEIF)। অনুগ্রহ করে JPG বা PNG ফরম্যাটে আপলোড করুন।' },
      415,
      corsHeaders
    );
  }

  const rawIdempotencyKey = String(
    formData.get('idempotencyKey') || request.headers.get('idempotency-key') || ''
  ).trim();
  const idempotencyCacheKey = rawIdempotencyKey && /^[a-zA-Z0-9_.:-]{8,120}$/.test(rawIdempotencyKey)
    ? `${auth.user.uid}:${rawIdempotencyKey}`
    : '';
  if (idempotencyCacheKey) {
    const hit = idempotencyUploadCache.get(idempotencyCacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return jsonResponse({ ...hit.payload, deduplicated: true }, 200, corsHeaders, {
        'X-Media-Runtime': 'cloudflare-worker',
      });
    }
  }

  const rawUniqueId = String(formData.get('uniqueMediaId') || '').trim();
  const uniqueMediaId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawUniqueId) ? rawUniqueId : generateId('sc');
  const username = String(formData.get('username') || auth.user.email?.split('@')[0] || 'user')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 40) || 'user';
  const userCaption = String(formData.get('caption') || '').trim();
  const preserveOriginal = String(formData.get('preserveOriginalQuality') || '') === 'true';
  const width = Number(formData.get('width') || 0);
  const height = Number(formData.get('height') || 0);
  const duration = Number(formData.get('duration') || 0);

  const tgCaption = [
    `#${categoryKey} #${resolved.mediaType}`,
    `ID: ${uniqueMediaId}`,
    `User: @${username}`,
    `UID: ${auth.user.uid}`,
    userCaption ? userCaption.slice(0, 750) : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 1020);

  const expectedExt = getSafeExtensionForMime(resolved.mimeType, resolved.mediaType);
  const rawBaseName = String(file.name || 'media')
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_.-]/g, '_')
    .slice(0, 60) || 'media';
  const currentExt = getFileExt(file.name || '');
  const finalExt = currentExt && EXT_TO_MIME[currentExt] ? currentExt : expectedExt;
  const safeFileName = `${rawBaseName}.${finalExt}`;

  const buildUploadForm = (method: 'sendPhoto' | 'sendVideo' | 'sendAudio' | 'sendDocument') => {
    const out = new FormData();
    out.append('chat_id', cfg.channelId);
    out.append('caption', tgCaption);
    if (method === 'sendPhoto') {
      out.append('photo', file, safeFileName);
    } else if (method === 'sendVideo') {
      out.append('video', file, safeFileName);
      out.append('supports_streaming', 'true');
      if (width > 0 && Number.isFinite(width)) out.append('width', String(Math.round(width)));
      if (height > 0 && Number.isFinite(height)) out.append('height', String(Math.round(height)));
      if (duration > 0 && Number.isFinite(duration)) out.append('duration', String(Math.round(duration)));
    } else if (method === 'sendAudio') {
      out.append('audio', file, safeFileName);
      if (duration > 0 && Number.isFinite(duration)) out.append('duration', String(Math.round(duration)));
    } else {
      out.append('document', file, safeFileName);
    }
    return out;
  };

  let primaryMethod: 'sendPhoto' | 'sendVideo' | 'sendAudio' | 'sendDocument' = 'sendDocument';
  if (resolved.mediaType === 'video') {
    primaryMethod = 'sendVideo';
  } else if (resolved.mediaType === 'audio') {
    primaryMethod = 'sendAudio';
  } else if (
    !preserveOriginal &&
    resolved.mimeType !== 'image/gif' &&
    resolved.mimeType !== 'image/webp' &&
    resolved.mimeType !== 'image/avif' &&
    file.size <= 9.5 * 1024 * 1024
  ) {
    primaryMethod = 'sendPhoto';
  }

  let tgMsg: any;
  let usedMethod = primaryMethod;
  try {
    tgMsg = await callTelegramApi(
      env,
      primaryMethod,
      {
        method: 'POST',
        body: buildUploadForm(primaryMethod),
      },
      110000
    );
  } catch (err: any) {
    if (primaryMethod !== 'sendDocument') {
      try {
        usedMethod = 'sendDocument';
        tgMsg = await callTelegramApi(
          env,
          'sendDocument',
          {
            method: 'POST',
            body: buildUploadForm('sendDocument'),
          },
          110000
        );
      } catch (fallbackErr: any) {
        return jsonResponse(
          { error: translateTelegramError(fallbackErr?.message || err?.message || 'Upload failed') },
          500,
          corsHeaders
        );
      }
    } else {
      return jsonResponse({ error: translateTelegramError(err?.message || 'Upload failed') }, 500, corsHeaders);
    }
  }

  let telegramFileId = '';
  let telegramReportedSize = 0;
  if (Array.isArray(tgMsg?.photo) && tgMsg.photo.length > 0) {
    const largest = tgMsg.photo[tgMsg.photo.length - 1];
    telegramFileId = String(largest?.file_id || '');
    telegramReportedSize = Number(largest?.file_size || 0);
  } else if (tgMsg?.video?.file_id) {
    telegramFileId = String(tgMsg.video.file_id);
    telegramReportedSize = Number(tgMsg.video.file_size || 0);
  } else if (tgMsg?.animation?.file_id) {
    telegramFileId = String(tgMsg.animation.file_id);
    telegramReportedSize = Number(tgMsg.animation.file_size || 0);
  } else if (tgMsg?.audio?.file_id) {
    telegramFileId = String(tgMsg.audio.file_id);
    telegramReportedSize = Number(tgMsg.audio.file_size || 0);
  } else if (tgMsg?.voice?.file_id) {
    telegramFileId = String(tgMsg.voice.file_id);
    telegramReportedSize = Number(tgMsg.voice.file_size || 0);
  } else if (tgMsg?.document?.file_id) {
    telegramFileId = String(tgMsg.document.file_id);
    telegramReportedSize = Number(tgMsg.document.file_size || 0);
  }

  const telegramMessageId = Number(tgMsg?.message_id || 0);
  if (!telegramFileId || !telegramMessageId) {
    return jsonResponse(
      { error: 'Telegram থেকে সঠিক file_id পাওয়া যায়নি। আবার চেষ্টা করুন।' },
      502,
      corsHeaders
    );
  }

  // Verify non-photo uploads were not silently truncated by Telegram or proxy
  if (
    usedMethod !== 'sendPhoto' &&
    telegramReportedSize > 0 &&
    file.size > 0 &&
    Math.abs(telegramReportedSize - file.size) > Math.max(1024, file.size * 0.05) &&
    usedMethod === 'sendDocument'
  ) {
    return jsonResponse(
      { error: 'আপলোড করা ফাইলের সাইজ মেলেনি (Integrity check failed)। আবার চেষ্টা করুন।' },
      502,
      corsHeaders
    );
  }

  const mediaUrl = `/api/media/stream/${telegramFileId}?mid=${encodeURIComponent(uniqueMediaId)}&type=${resolved.mediaType}`;
  const responsePayload: Record<string, unknown> = {
    ok: true,
    uniqueMediaId,
    mediaUrl,
    mediaType: resolved.mediaType,
    mimeType: resolved.mimeType,
    fileSize: telegramReportedSize > 0 ? telegramReportedSize : file.size,
    uploadedSize: file.size,
    telegramFileId,
    telegramMessageId,
    telegramChatId: String(tgMsg?.chat?.id || cfg.channelId),
    category: categoryKey,
  };

  if (idempotencyCacheKey) {
    idempotencyUploadCache.set(idempotencyCacheKey, {
      expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
      payload: responsePayload,
    });
    if (idempotencyUploadCache.size > 300) {
      const oldest = idempotencyUploadCache.keys().next().value;
      if (oldest) idempotencyUploadCache.delete(oldest);
    }
  }

  return jsonResponse(responsePayload, 200, corsHeaders, {
    'X-Media-Runtime': 'cloudflare-worker',
  });
}

function validateChunkedManifest(raw: unknown): ChunkedMediaManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<ChunkedMediaManifest>;
  if (m.v !== 1 || m.type !== 'chunked-telegram-media') return null;
  if (!Array.isArray(m.parts) || m.parts.length === 0 || m.parts.length > MAX_CHUNKED_PARTS) return null;
  const totalSize = Number(m.totalSize || 0);
  if (!Number.isSafeInteger(totalSize) || totalSize <= 0 || totalSize > MAX_CHUNKED_TOTAL_BYTES) return null;

  const sorted = [...m.parts].sort((a, b) => Number(a?.i) - Number(b?.i));
  let sum = 0;
  const cleanParts: ChunkManifestPart[] = [];
  for (let idx = 0; idx < sorted.length; idx++) {
    const p = sorted[idx];
    if (!p || Number(p.i) !== idx) return null;
    const fid = String(p.fid || '').trim();
    const mid = Number(p.mid || 0);
    const s = Number(p.s || 0);
    if (!TELEGRAM_FILE_ID_REGEX.test(fid)) return null;
    if (!Number.isInteger(mid) || mid <= 0) return null;
    if (!Number.isSafeInteger(s) || s <= 0 || s > MAX_CHUNKED_PART_BYTES + 1024 * 1024) return null;
    sum += s;
    cleanParts.push({ i: idx, fid, mid, s });
  }
  if (sum !== totalSize) return null;

  const mediaType = m.mediaType === 'audio' ? 'audio' : m.mediaType === 'image' ? 'image' : 'video';
  const mimeType = String(m.mimeType || (mediaType === 'video' ? 'video/mp4' : mediaType === 'audio' ? 'audio/mpeg' : 'image/jpeg'))
    .split(';')[0]
    .trim()
    .toLowerCase();

  return {
    v: 1,
    type: 'chunked-telegram-media',
    uniqueMediaId: String(m.uniqueMediaId || ''),
    mediaType,
    mimeType,
    fileName: String(m.fileName || `media.${getSafeExtensionForMime(mimeType, mediaType)}`),
    totalSize,
    chunkSize: Number(m.chunkSize) > 0 ? Number(m.chunkSize) : CHUNK_PART_BYTES,
    parts: cleanParts,
  };
}

async function loadChunkedManifest(
  env: WorkerEnv,
  fileId: string,
  preResolved?: { filePath: string; fileSize?: number }
): Promise<ChunkedMediaManifest | null> {
  const cached = manifestCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.manifest;
  }
  const cfg = getConfig(env);
  if (!cfg.botToken) return null;
  const resolved = preResolved || (await resolveTelegramFilePath(env, fileId));
  const fileUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;
  const resp = await fetch(fileUrl, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) return null;
  const text = await resp.text();
  if (!text || text.length > 512 * 1024) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  const manifest = validateChunkedManifest(parsed);
  if (!manifest) return null;

  manifestCache.set(fileId, { expiresAt: Date.now() + MANIFEST_CACHE_TTL_MS, manifest });
  if (manifestCache.size > 300) {
    const oldest = manifestCache.keys().next().value;
    if (oldest) manifestCache.delete(oldest);
  }
  return manifest;
}

async function handleChunkedManifestStream(params: {
  env: WorkerEnv;
  ctx: WorkerExecutionContext;
  fileId: string;
  isHead: boolean;
  rawRange: string;
  isRestricted: boolean;
  corsHeaders: Record<string, string>;
  preResolved?: { filePath: string; fileSize?: number };
}): Promise<Response | null> {
  const { env, ctx, fileId, isHead, rawRange, isRestricted, corsHeaders, preResolved } = params;
  const cfg = getConfig(env);
  let manifest: ChunkedMediaManifest | null = null;
  try {
    manifest = await loadChunkedManifest(env, fileId, preResolved);
  } catch {
    return null;
  }
  if (!manifest) return null;

  const totalSize = manifest.totalSize;
  const baseHeaders: Record<string, string> = {
    ...corsHeaders,
    'Content-Type': manifest.mimeType || 'video/mp4',
    'Accept-Ranges': 'bytes',
    Vary: 'Range',
    'Cache-Control': isRestricted
      ? 'private, no-store'
      : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    'X-Media-Runtime': 'cloudflare-worker',
    'X-Media-Source': 'telegram-chunked-manifest',
    'X-Media-Mode': 'chunked-manifest',
  };

  let start = 0;
  let end = totalSize - 1;
  let isPartial = false;

  if (rawRange) {
    const parsed = parseHttpRange(rawRange, totalSize);
    if (parsed === 'unsatisfiable') {
      return new Response(null, {
        status: 416,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes */${totalSize}`,
        },
      });
    }
    if (parsed) {
      start = parsed.start;
      end = parsed.end;
      isPartial = true;
    }
  }

  const contentLength = end - start + 1;
  const respHeaders: Record<string, string> = {
    ...baseHeaders,
    'Content-Length': String(contentLength),
    ...(isPartial ? { 'Content-Range': `bytes ${start}-${end}/${totalSize}` } : {}),
  };

  if (isHead) {
    return new Response(null, { status: isPartial ? 206 : 200, headers: respHeaders });
  }

  // Compute exact overlapping part slices for [start, end]
  const slices: Array<{ part: ChunkManifestPart; partStart: number; partEnd: number }> = [];
  let cursor = 0;
  for (const part of manifest.parts) {
    const pStartGlobal = cursor;
    const pEndGlobal = cursor + part.s - 1;
    cursor += part.s;
    if (pEndGlobal < start) continue;
    if (pStartGlobal > end) break;
    slices.push({
      part,
      partStart: Math.max(0, start - pStartGlobal),
      partEnd: Math.min(part.s - 1, end - pStartGlobal),
    });
  }

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();

  ctx.waitUntil(
    (async () => {
      try {
        for (const slice of slices) {
          const expectedSliceBytes = slice.partEnd - slice.partStart + 1;
          let resolvedPart = await resolveTelegramFilePath(env, slice.part.fid);
          const needsSubRange = slice.partStart > 0 || slice.partEnd < slice.part.s - 1;
          const reqHeaders: Record<string, string> = needsSubRange
            ? { Range: `bytes=${slice.partStart}-${slice.partEnd}` }
            : {};
          const makeUrl = (fp: string) =>
            `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${fp.replace(/^\/+/, '')}`;

          let partResp = await fetch(makeUrl(resolvedPart.filePath), { headers: reqHeaders });
          if (partResp.status === 404) {
            filePathCache.delete(slice.part.fid);
            resolvedPart = await resolveTelegramFilePath(env, slice.part.fid);
            partResp = await fetch(makeUrl(resolvedPart.filePath), { headers: reqHeaders });
          }
          if ((!partResp.ok && partResp.status !== 206) || !partResp.body) {
            throw new Error(`Chunk part #${slice.part.i} unavailable (${partResp.status})`);
          }

          const reader = partResp.body.getReader();
          let skipped = 0;
          let emitted = 0;
          const mustSkip = needsSubRange && partResp.status === 200 ? slice.partStart : 0;
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (!value || value.byteLength === 0) continue;
              let view = value;
              if (skipped < mustSkip) {
                const drop = Math.min(mustSkip - skipped, view.byteLength);
                skipped += drop;
                if (drop >= view.byteLength) continue;
                view = view.subarray(drop);
              }
              const remaining = expectedSliceBytes - emitted;
              if (remaining <= 0) break;
              const out = view.byteLength > remaining ? view.subarray(0, remaining) : view;
              await writer.write(out);
              emitted += out.byteLength;
              if (emitted >= expectedSliceBytes) break;
            }
          } finally {
            reader.cancel().catch(() => {});
          }
        }
        await writer.close();
      } catch (err) {
        await writer.abort(err).catch(() => {});
      }
    })()
  );

  return new Response(readable, {
    status: isPartial ? 206 : 200,
    headers: respHeaders,
  });
}

async function handleMediaUploadPart(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  if (!cfg.botToken) {
    return jsonResponse(
      { error: 'TELEGRAM_BOT_TOKEN Cloudflare Secrets-এ সেট করা হয়নি।' },
      503,
      corsHeaders
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: 'অবৈধ পার্ট আপলোড ফরম্যাট।' }, 400, corsHeaders);
  }

  const partEntry = formData.get('part');
  if (!partEntry || typeof partEntry === 'string') {
    return jsonResponse({ error: 'কোনো পার্ট ডেটা পাওয়া যায়নি।' }, 400, corsHeaders);
  }
  const partBlob = partEntry as File;
  if (!partBlob.size || partBlob.size <= 0) {
    return jsonResponse({ error: 'পার্ট ফাইলটি খালি।' }, 400, corsHeaders);
  }
  if (partBlob.size > MAX_CHUNKED_PART_BYTES) {
    return jsonResponse({ error: 'পার্টের সাইজ অনুমোদিত সীমা অতিক্রম করেছে।' }, 413, corsHeaders);
  }

  const rawUniqueId = String(formData.get('uniqueMediaId') || '').trim();
  const uniqueMediaId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawUniqueId) ? rawUniqueId : generateId('sc');
  const partIndex = Number(formData.get('partIndex'));
  const totalParts = Number(formData.get('totalParts'));
  if (!Number.isInteger(partIndex) || partIndex < 0 || partIndex >= MAX_CHUNKED_PARTS) {
    return jsonResponse({ error: 'অবৈধ partIndex।' }, 400, corsHeaders);
  }
  if (!Number.isInteger(totalParts) || totalParts < 1 || totalParts > MAX_CHUNKED_PARTS || partIndex >= totalParts) {
    return jsonResponse({ error: 'অবৈধ totalParts।' }, 400, corsHeaders);
  }

  const categoryKey = getSafeCategory(formData.get('category'));
  const partFileName = `sc_part_${uniqueMediaId}_${String(partIndex).padStart(4, '0')}.bin`;
  const tgForm = new FormData();
  tgForm.append('chat_id', cfg.channelId);
  tgForm.append('caption', `#${categoryKey} #chunk_part\nID: ${uniqueMediaId}\nPart: ${partIndex + 1}/${totalParts}\nUID: ${auth.user.uid}`);
  tgForm.append('document', partBlob, partFileName);

  let tgMsg: any;
  try {
    tgMsg = await callTelegramApi(
      env,
      'sendDocument',
      { method: 'POST', body: tgForm },
      110000
    );
  } catch (err: any) {
    return jsonResponse({ error: translateTelegramError(err?.message || 'Part upload failed') }, 502, corsHeaders);
  }

  const telegramFileId = String(tgMsg?.document?.file_id || '');
  const telegramMessageId = Number(tgMsg?.message_id || 0);
  const telegramReportedSize = Number(tgMsg?.document?.file_size || partBlob.size);
  if (!telegramFileId || !telegramMessageId) {
    return jsonResponse({ error: 'Telegram থেকে পার্ট file_id পাওয়া যায়নি।' }, 502, corsHeaders);
  }
  if (telegramReportedSize > 0 && telegramReportedSize !== partBlob.size) {
    return jsonResponse({ error: 'পার্ট সাইজ মেলেনি (Integrity check failed)।' }, 502, corsHeaders);
  }

  return jsonResponse(
    {
      ok: true,
      partIndex,
      size: partBlob.size,
      telegramFileId,
      telegramMessageId,
      telegramChatId: String(tgMsg?.chat?.id || cfg.channelId),
      uniqueMediaId,
    },
    200,
    corsHeaders,
    { 'X-Media-Runtime': 'cloudflare-worker' }
  );
}

async function handleMediaUploadFinalize(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  if (!cfg.botToken) {
    return jsonResponse(
      { error: 'TELEGRAM_BOT_TOKEN Cloudflare Secrets-এ সেট করা হয়নি।' },
      503,
      corsHeaders
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    uniqueMediaId?: string;
    fileName?: string;
    mimeType?: string;
    mediaType?: string;
    totalSize?: number;
    chunkSize?: number;
    category?: string;
    username?: string;
    caption?: string;
    parts?: Array<{ i?: number; fid?: string; mid?: number; s?: number }>;
  };

  const rawUniqueId = String(body.uniqueMediaId || '').trim();
  const uniqueMediaId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawUniqueId) ? rawUniqueId : generateId('sc');
  const categoryKey = getSafeCategory(body.category);
  const resolved = resolveMimeAndType(String(body.mimeType || 'video/mp4'), String(body.fileName || 'video.mp4'), body.mediaType);
  if (!resolved.valid) {
    return jsonResponse({ error: 'অসমর্থিত মিডিয়া ফরম্যাট।' }, 415, corsHeaders);
  }

  const manifestCandidate: ChunkedMediaManifest = {
    v: 1,
    type: 'chunked-telegram-media',
    uniqueMediaId,
    mediaType: resolved.mediaType,
    mimeType: resolved.mimeType,
    fileName: String(body.fileName || `media.${getSafeExtensionForMime(resolved.mimeType, resolved.mediaType)}`).slice(0, 120),
    totalSize: Number(body.totalSize || 0),
    chunkSize: Number(body.chunkSize || CHUNK_PART_BYTES),
    parts: Array.isArray(body.parts)
      ? body.parts.map((p) => ({
          i: Number(p?.i),
          fid: String(p?.fid || ''),
          mid: Number(p?.mid),
          s: Number(p?.s),
        }))
      : [],
  };

  const validated = validateChunkedManifest(manifestCandidate);
  if (!validated) {
    return jsonResponse({ error: 'মাল্টি-পার্ট ম্যানিফেস্ট ডেটা অসম্পূর্ণ বা অবৈধ।' }, 400, corsHeaders);
  }

  const manifestJson = JSON.stringify(validated);
  const manifestBlob = new Blob([manifestJson], { type: 'application/json' });
  const manifestFileName = `sc_manifest_${uniqueMediaId}.json`;
  const username = String(body.username || auth.user.email?.split('@')[0] || 'user')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 40) || 'user';
  const userCaption = String(body.caption || '').trim();

  const tgForm = new FormData();
  tgForm.append('chat_id', cfg.channelId);
  tgForm.append(
    'caption',
    [
      `#${categoryKey} #${validated.mediaType} #chunked_manifest`,
      `ID: ${uniqueMediaId}`,
      `Parts: ${validated.parts.length} | Size: ${(validated.totalSize / (1024 * 1024)).toFixed(1)} MB`,
      `User: @${username}`,
      `UID: ${auth.user.uid}`,
      userCaption ? userCaption.slice(0, 600) : '',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1020)
  );
  tgForm.append('document', manifestBlob, manifestFileName);

  let tgMsg: any;
  try {
    tgMsg = await callTelegramApi(env, 'sendDocument', { method: 'POST', body: tgForm }, 60000);
  } catch (err: any) {
    return jsonResponse({ error: translateTelegramError(err?.message || 'Manifest upload failed') }, 502, corsHeaders);
  }

  const manifestFileId = String(tgMsg?.document?.file_id || '');
  const manifestMessageId = Number(tgMsg?.message_id || 0);
  if (!manifestFileId || !manifestMessageId) {
    return jsonResponse({ error: 'Telegram ম্যানিফেস্ট file_id পাওয়া যায়নি।' }, 502, corsHeaders);
  }

  // Pre-warm in-isolate manifest cache for instant first play
  manifestCache.set(manifestFileId, {
    expiresAt: Date.now() + MANIFEST_CACHE_TTL_MS,
    manifest: validated,
  });

  const mediaUrl = `/api/media/stream/${manifestFileId}?mid=${encodeURIComponent(uniqueMediaId)}&type=${validated.mediaType}&chunked=1`;
  return jsonResponse(
    {
      ok: true,
      chunked: true,
      partCount: validated.parts.length,
      uniqueMediaId,
      mediaUrl,
      mediaType: validated.mediaType,
      mimeType: validated.mimeType,
      fileSize: validated.totalSize,
      telegramFileId: manifestFileId,
      telegramMessageId: manifestMessageId,
      telegramChatId: String(tgMsg?.chat?.id || cfg.channelId),
      category: categoryKey,
    },
    200,
    corsHeaders,
    { 'X-Media-Runtime': 'cloudflare-worker' }
  );
}

async function handleMediaUploadCleanupParts(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
  const cfg = getConfig(env);
  if (!cfg.botToken) return jsonResponse({ ok: true, skipped: true }, 200, corsHeaders);

  const body = (await request.json().catch(() => ({}))) as { messageIds?: number[]; chatId?: string };
  const ids = Array.isArray(body.messageIds)
    ? body.messageIds.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_CHUNKED_PARTS)
    : [];
  const chatId = String(body.chatId || cfg.channelId);

  let deleted = 0;
  for (let i = 0; i < ids.length; i += 5) {
    const batch = ids.slice(i, i + 5);
    await Promise.all(
      batch.map((message_id) =>
        callTelegramApi(env, 'deleteMessage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, message_id }),
        })
          .then(() => { deleted += 1; })
          .catch(() => {})
      )
    );
  }
  return jsonResponse({ ok: true, deleted }, 200, corsHeaders);
}

async function handleMediaDelete(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const body = (await request.json().catch(() => ({}))) as {
    telegramMessageId?: number | string;
    telegramChatId?: string;
    postId?: string;
    uniqueMediaId?: string;
  };
  const msgIdNum = Number(body.telegramMessageId || 0);
  if (!Number.isInteger(msgIdNum) || msgIdNum <= 0) {
    return jsonResponse({ ok: true, skipped: true, reason: 'No telegramMessageId stored' }, 200, corsHeaders);
  }

  const cfg = getConfig(env);
  if (!auth.user.isAdmin) {
    let authorized = false;
    if (body.postId) {
      const post = await firestoreRestGet(cfg.firebaseProjectId, 'posts', String(body.postId), auth.user.bearerToken);
      authorized = Boolean(post && String(post.authorId || '') === auth.user.uid);
    }
    if (!authorized) {
      try {
        const queryResp = await fetch(`${firestoreBaseUrl(cfg.firebaseProjectId)}:runQuery`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${auth.user.bearerToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'posts' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'telegramMessageId' },
                  op: 'EQUAL',
                  value: { integerValue: String(msgIdNum) },
                },
              },
              limit: 2,
            },
          }),
        });
        const rows = (await queryResp.json().catch(() => [])) as any[];
        const docs = Array.isArray(rows) ? rows.map((r) => decodeFirestoreDoc(r?.document)).filter(Boolean) : [];
        if (docs.length > 0 && docs.every((d: any) => String(d.authorId || '') === auth.user!.uid)) {
          authorized = true;
        }
      } catch {}
    }
    if (!authorized) {
      return jsonResponse({ error: 'এই মিডিয়াটি ডিলিট করার অনুমতি আপনার নেই।' }, 403, corsHeaders);
    }
  }

  try {
    await callTelegramApi(env, 'deleteMessage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: String(body.telegramChatId || cfg.channelId),
        message_id: msgIdNum,
      }),
    });
    return jsonResponse({ ok: true, deleted: true, telegramMessageId: msgIdNum }, 200, corsHeaders);
  } catch (err: any) {
    return jsonResponse(
      { ok: true, deleted: false, warning: sanitizeTelegramText(err?.message || 'Cleanup skipped') },
      200,
      corsHeaders
    );
  }
}

async function updateTelegramDeletedCaption(
  env: WorkerEnv,
  params: {
    chatId: string;
    messageId: number;
    originalCaption: string;
    videoId: string;
    username: string;
    mode: 'add' | 'remove';
  }
): Promise<{ status: 'updated' | 'failed' | 'skipped'; error?: string }> {
  const cfg = getConfig(env);
  if (!cfg.botToken) return { status: 'skipped', error: 'TELEGRAM_BOT_TOKEN সেট করা নেই।' };
  if (!Number.isInteger(params.messageId) || params.messageId <= 0) {
    return { status: 'skipped', error: 'telegramMessageId সংরক্ষিত নেই।' };
  }

  const baseClean = String(params.originalCaption || '')
    .replace(/^\[DELETED\]\s*/i, '')
    .trim();
  const nextCaption =
    params.mode === 'add'
      ? `[DELETED] #deleted_archive\nVideoID: ${params.videoId}\nOwner: @${params.username || 'user'}\nStatus: DELETED (Retained in Archive)\n${baseClean}`.slice(0, 1020)
      : (baseClean || `VideoID: ${params.videoId}`).slice(0, 1020);

  try {
    await callTelegramApi(env, 'editMessageCaption', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: params.chatId || cfg.channelId,
        message_id: params.messageId,
        caption: nextCaption,
      }),
    });
    return { status: 'updated' };
  } catch (err: any) {
    return { status: 'failed', error: sanitizeTelegramText(err?.message || 'Telegram caption update failed') };
  }
}

async function signPostMediaUrls(
  env: WorkerEnv,
  post: Record<string, any>,
  uid: string,
  scope: 'private' | 'admin'
): Promise<Record<string, any>> {
  const appendToken = async (raw: any) => {
    if (typeof raw !== 'string') return raw;
    const match = raw.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
    if (!match?.[1]) return raw;
    const token = await signMediaAccessToken(env, match[1], uid, scope);
    if (!token) return raw;
    const sep = raw.includes('?') ? '&' : '?';
    return raw.includes('token=') ? raw : `${raw}${sep}token=${encodeURIComponent(token)}`;
  };
  const cloned = { ...post };
  if (cloned.videoUrl) cloned.videoUrl = await appendToken(cloned.videoUrl);
  if (cloned.imageUrl) cloned.imageUrl = await appendToken(cloned.imageUrl);
  if (cloned.coverImageUrl) cloned.coverImageUrl = await appendToken(cloned.coverImageUrl);
  if (cloned.audioUrl) cloned.audioUrl = await appendToken(cloned.audioUrl);
  if (Array.isArray(cloned.mediaItems)) {
    cloned.mediaItems = await Promise.all(
      cloned.mediaItems.map(async (item: any) => ({
        ...item,
        url: item?.url ? await appendToken(item.url) : item?.url,
        coverImageUrl: item?.coverImageUrl ? await appendToken(item.coverImageUrl) : item?.coverImageUrl,
      }))
    );
  }
  return cloned;
}

async function adjustAuthorPostCount(
  projectId: string,
  authorId: string,
  delta: number,
  bearerToken: string
): Promise<void> {
  if (!authorId || !delta) return;
  try {
    const userDoc = await firestoreRestGet(projectId, 'users', authorId, bearerToken);
    if (!userDoc) return;
    const next = Math.max(0, Math.max(0, Number(userDoc.postsCount) || 0) + delta);
    await fetch(
      `${firestoreBaseUrl(projectId)}/users/${encodeURIComponent(authorId)}?updateMask.fieldPaths=postsCount&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            postsCount: { integerValue: String(next) },
            updatedAt: { stringValue: new Date().toISOString() },
          },
        }),
      }
    );
  } catch {}
}

function collectPostFileIds(post: Record<string, any> | null | undefined): string[] {
  if (!post || typeof post !== 'object') return [];
  const ids = new Set<string>();
  const addId = (raw: any) => {
    if (typeof raw === 'string' && TELEGRAM_FILE_ID_REGEX.test(raw.trim())) ids.add(raw.trim());
  };
  const extract = (rawUrl: any) => {
    if (typeof rawUrl !== 'string') return;
    const match = rawUrl.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
    if (match?.[1]) ids.add(match[1]);
  };
  addId(post.telegramFileId);
  addId(post.coverTelegramFileId);
  extract(post.videoUrl);
  extract(post.imageUrl);
  extract(post.coverImageUrl);
  extract(post.audioUrl);
  if (Array.isArray(post.mediaItems)) {
    for (const item of post.mediaItems) {
      addId(item?.telegramFileId);
      addId(item?.coverTelegramFileId);
      extract(item?.url);
      extract(item?.coverImageUrl);
    }
  }
  return Array.from(ids);
}

async function handleVideoPrivacy(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  const body = (await request.json().catch(() => ({}))) as { postId?: string; privacy?: string };
  const postId = String(body.postId || '').trim();
  const targetPrivacy = String(body.privacy || '').trim().toLowerCase();

  if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
    return jsonResponse({ error: 'অবৈধ ভিডিও আইডি।' }, 400, corsHeaders);
  }
  if (targetPrivacy !== 'public' && targetPrivacy !== 'private') {
    return jsonResponse({ error: 'privacy অবশ্যই public অথবা private হতে হবে।' }, 400, corsHeaders);
  }

  const publicDoc = await firestoreRestGet(cfg.firebaseProjectId, 'posts', postId, auth.user.bearerToken);
  const privateDoc = publicDoc
    ? null
    : await firestoreRestGet(cfg.firebaseProjectId, 'privateVideos', postId, auth.user.bearerToken);
  const sourcePost = publicDoc || privateDoc;
  if (!sourcePost) return jsonResponse({ error: 'ভিডিওটি পাওয়া যায়নি।' }, 404, corsHeaders);

  const ownerUid = String(sourcePost.authorId || '');
  if (!ownerUid || (ownerUid !== auth.user.uid && !auth.user.isAdmin)) {
    return jsonResponse({ error: 'শুধুমাত্র ভিডিওর মালিক বা এডমিন প্রাইভেসি পরিবর্তন করতে পারবেন।' }, 403, corsHeaders);
  }

  const updatedPost: Record<string, any> = {
    ...sourcePost,
    id: postId,
    audience: targetPrivacy,
    privacyStatus: targetPrivacy,
    deletionStatus: 'active',
    storageRetentionStatus: 'active',
    updatedAt: new Date().toISOString(),
  };

  if (targetPrivacy === 'private') {
    await firestoreRestSet(cfg.firebaseProjectId, 'privateVideos', postId, updatedPost, auth.user.bearerToken);
    await firestoreRestDelete(cfg.firebaseProjectId, 'posts', postId, auth.user.bearerToken);
  } else {
    const res = await firestoreRestSet(cfg.firebaseProjectId, 'posts', postId, updatedPost, auth.user.bearerToken);
    if (!res.ok) return jsonResponse({ error: 'ভিডিওটি পাবলিক করতে ডেটাবেস আপডেট ব্যর্থ হয়েছে।' }, 500, corsHeaders);
    await firestoreRestDelete(cfg.firebaseProjectId, 'privateVideos', postId, auth.user.bearerToken);
  }

  const responsePost =
    targetPrivacy === 'private'
      ? await signPostMediaUrls(env, updatedPost, auth.user.uid, auth.user.isAdmin ? 'admin' : 'private')
      : updatedPost;

  return jsonResponse({ ok: true, postId, privacyStatus: targetPrivacy, post: responsePost }, 200, corsHeaders);
}

async function handlePrivateVideosList(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  try {
    const resp = await fetch(`${firestoreBaseUrl(cfg.firebaseProjectId)}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.user.bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'privateVideos' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'authorId' },
              op: 'EQUAL',
              value: { stringValue: auth.user.uid },
            },
          },
          limit: 200,
        },
      }),
    });
    const rows = (await resp.json().catch(() => [])) as any[];
    const items: Record<string, any>[] = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const doc = decodeFirestoreDoc(row?.document);
      if (doc && doc.deletionStatus !== 'deleted') {
        items.push(await signPostMediaUrls(env, doc, auth.user.uid, auth.user.isAdmin ? 'admin' : 'private'));
      }
    }
    return jsonResponse(
      { ok: true, videos: items },
      200,
      corsHeaders,
      { 'Cache-Control': 'private, no-store' }
    );
  } catch {
    return jsonResponse({ ok: true, videos: [] }, 200, corsHeaders, { 'Cache-Control': 'private, no-store' });
  }
}

async function handleVideoDelete(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  const body = (await request.json().catch(() => ({}))) as {
    postId?: string;
    reason?: string;
    skipAuthorCountDecrement?: boolean;
  };
  const postId = String(body.postId || '').trim();
  const reason = String(body.reason || 'Deleted by owner').trim().slice(0, 300);

  if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
    return jsonResponse({ error: 'অবৈধ ভিডিও আইডি।' }, 400, corsHeaders);
  }

  const fsArchive = await firestoreRestGet(cfg.firebaseProjectId, 'deletedVideoArchives', postId, auth.user.bearerToken);
  if (fsArchive && fsArchive.deletionStatus === 'deleted') {
    return jsonResponse(
      {
        ok: true,
        alreadyDeleted: true,
        videoId: postId,
        storageRetentionStatus: 'retained',
        telegramCaptionStatus: fsArchive.telegramCaptionStatus || 'updated',
      },
      200,
      corsHeaders
    );
  }

  const publicDoc = await firestoreRestGet(cfg.firebaseProjectId, 'posts', postId, auth.user.bearerToken);
  const privateDoc = publicDoc
    ? null
    : await firestoreRestGet(cfg.firebaseProjectId, 'privateVideos', postId, auth.user.bearerToken);
  const sourcePost = publicDoc || privateDoc;

  if (!sourcePost) {
    return jsonResponse({ error: 'ভিডিওটি পাওয়া যায়নি বা আগেই মুছে ফেলা হয়েছে।' }, 404, corsHeaders);
  }

  const ownerUid = String(sourcePost.authorId || '');
  if (!ownerUid || (ownerUid !== auth.user.uid && !auth.user.isAdmin)) {
    return jsonResponse({ error: 'এই ভিডিওটি ডিলিট করার অনুমতি আপনার নেই।' }, 403, corsHeaders);
  }

  const nowIso = new Date().toISOString();
  const tgChannelId = String(sourcePost.telegramChatId || cfg.channelId);
  const tgMessageId = Number(sourcePost.telegramMessageId) || 0;
  const coverTgMessageId = Number(sourcePost.coverTelegramMessageId) || 0;
  const originalCaption = String(sourcePost.caption || '');
  const ownerUsername = String(sourcePost.authorUsername || 'user');
  const prevPrivacy: 'public' | 'private' =
    sourcePost.audience === 'private' || sourcePost.privacyStatus === 'private' ? 'private' : 'public';

  const initialCaptionStatus: 'pending' | 'skipped' =
    cfg.botToken && Number.isInteger(tgMessageId) && tgMessageId > 0 ? 'pending' : 'skipped';
  const initialCaptionError =
    initialCaptionStatus === 'skipped'
      ? !cfg.botToken
        ? 'TELEGRAM_BOT_TOKEN সেট করা নেই।'
        : 'telegramMessageId সংরক্ষিত নেই।'
      : undefined;

  const archiveEntry: Record<string, any> = {
    archiveId: postId,
    videoId: postId,
    ownerId: ownerUid,
    ownerUsername,
    ownerDisplayName: String(sourcePost.authorDisplayName || ownerUsername),
    telegramChannelId: tgChannelId,
    telegramMessageId: tgMessageId,
    coverTelegramMessageId: coverTgMessageId || undefined,
    telegramFileId: String(sourcePost.telegramFileId || ''),
    coverTelegramFileId: sourcePost.coverTelegramFileId || undefined,
    uniqueMediaId: sourcePost.uniqueMediaId || undefined,
    originalCaption,
    originalUploadDate: String(sourcePost.createdAt || nowIso),
    duration: Number(sourcePost.duration) || undefined,
    likesCount: Number(sourcePost.likesCount) || 0,
    commentsCount: Number(sourcePost.commentsCount) || 0,
    savesCount: Number(sourcePost.savesCount) || 0,
    viewsCount: Number(sourcePost.viewsCount) || 0,
    privacyStatus: prevPrivacy,
    deletionStatus: 'deleted',
    deletedAt: nowIso,
    deletionOwnerId: auth.user.uid,
    deletionOwnerUsername: String(auth.user.email?.split('@')[0] || ownerUsername),
    deletionReason: reason,
    storageRetentionStatus: 'retained',
    telegramCaptionStatus: initialCaptionStatus,
    telegramCaptionError: initialCaptionError,
    mediaIds: collectPostFileIds(sourcePost),
    originalPost: sourcePost,
  };

  const [archiveRes, publicDeleted, privateDeleted] = await Promise.all([
    firestoreRestSet(cfg.firebaseProjectId, 'deletedVideoArchives', postId, archiveEntry, auth.user.bearerToken),
    publicDoc
      ? firestoreRestDelete(cfg.firebaseProjectId, 'posts', postId, auth.user.bearerToken)
      : Promise.resolve(true),
    privateDoc
      ? firestoreRestDelete(cfg.firebaseProjectId, 'privateVideos', postId, auth.user.bearerToken)
      : Promise.resolve(true),
  ]);

  if (!publicDeleted || !privateDeleted) {
    return jsonResponse(
      { error: 'ভিডিওটি ডেটাবেস থেকে মুছে ফেলা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।' },
      500,
      corsHeaders
    );
  }

  // Run slow background tasks AFTER returning immediate HTTP response so UI never hangs
  ctx.waitUntil(
    (async () => {
      if (body.skipAuthorCountDecrement !== true) {
        await adjustAuthorPostCount(cfg.firebaseProjectId, ownerUid, -1, auth.user!.bearerToken);
      }
      if (initialCaptionStatus === 'pending') {
        const capRes = await updateTelegramDeletedCaption(env, {
          chatId: tgChannelId,
          messageId: tgMessageId,
          originalCaption,
          videoId: postId,
          username: ownerUsername,
          mode: 'add',
        });
        await firestoreRestSet(
          cfg.firebaseProjectId,
          'deletedVideoArchives',
          postId,
          {
            ...archiveEntry,
            telegramCaptionStatus: capRes.status,
            telegramCaptionError: capRes.error,
            telegramCaptionUpdatedAt: capRes.status === 'updated' ? new Date().toISOString() : undefined,
          },
          auth.user!.bearerToken
        );
      }
      if (coverTgMessageId > 0 && coverTgMessageId !== tgMessageId) {
        await updateTelegramDeletedCaption(env, {
          chatId: tgChannelId,
          messageId: coverTgMessageId,
          originalCaption: `[COVER] ${originalCaption}`,
          videoId: postId,
          username: ownerUsername,
          mode: 'add',
        });
      }
    })()
  );

  return jsonResponse(
    {
      ok: true,
      videoId: postId,
      deletionStatus: 'deleted',
      storageRetentionStatus: 'retained',
      archiveSyncStatus: archiveRes.ok ? 'synced' : 'local_fallback',
      telegramMessageId: tgMessageId,
      telegramCaptionStatus: initialCaptionStatus,
      telegramCaptionError: initialCaptionError,
    },
    200,
    corsHeaders
  );
}

function formatNominatimResult(item: any): LocationSuggestion | null {
  if (!item || typeof item !== 'object') return null;
  const addr = item.address || {};
  const primary = String(
    item.name ||
      addr.amenity ||
      addr.tourism ||
      addr.building ||
      addr.neighbourhood ||
      addr.suburb ||
      addr.village ||
      addr.town ||
      addr.city ||
      addr.county ||
      addr.state_district ||
      addr.state ||
      addr.country ||
      ''
  ).trim();
  if (!primary) return null;

  const subParts = Array.from(
    new Set(
      [addr.suburb, addr.village, addr.town, addr.city, addr.state_district, addr.state, addr.country]
        .map((p) => String(p || '').trim())
        .filter((p) => p && p.toLowerCase() !== primary.toLowerCase())
    )
  );
  const subtitle = subParts.slice(0, 3).join(', ') || String(item.display_name || '').trim();
  const fullLabel = (subParts.length > 0 ? `${primary}, ${subParts[0]}` : primary).slice(0, 120);
  const displayName = subtitle && subtitle !== primary ? `${primary}, ${subtitle}` : String(item.display_name || primary);
  return {
    id: String(item.place_id || `${item.lat || ''},${item.lon || ''}:${primary}`),
    name: primary,
    subtitle,
    fullLabel,
    displayName,
    lat: item.lat ? String(item.lat) : undefined,
    lon: item.lon ? String(item.lon) : undefined,
    type: item.type ? String(item.type) : undefined,
  };
}

async function handleLocationSearch(
  url: URL,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 120);
  if (q.length < 2) return jsonResponse({ ok: true, results: [] }, 200, corsHeaders);

  const lang = String(url.searchParams.get('lang') || 'bn,en').replace(/[^a-zA-Z0-9,-]/g, '').slice(0, 20) || 'bn,en';
  const cacheKey = `${lang}:${q.toLowerCase()}`;
  const cached = locationSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return jsonResponse({ ok: true, results: cached.results }, 200, corsHeaders);
  }

  try {
    const osmUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=15&accept-language=${encodeURIComponent(
      lang
    )}&q=${encodeURIComponent(q)}`;
    const resp = await fetch(osmUrl, {
      headers: { 'User-Agent': 'SocialCityApp/1.0 (location-search)', Accept: 'application/json' },
    });
    if (!resp.ok) return jsonResponse({ ok: true, results: [] }, 200, corsHeaders);
    const raw = (await resp.json().catch(() => [])) as any[];
    const seen = new Set<string>();
    const results: LocationSuggestion[] = [];
    for (const item of Array.isArray(raw) ? raw : []) {
      const formatted = formatNominatimResult(item);
      if (!formatted) continue;
      const key = `${formatted.name.toLowerCase()}|${formatted.subtitle.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(formatted);
    }
    if (locationSearchCache.size > 300) {
      const first = locationSearchCache.keys().next().value;
      if (first) locationSearchCache.delete(first);
    }
    locationSearchCache.set(cacheKey, { expiresAt: Date.now() + LOCATION_CACHE_TTL_MS, results });
    return jsonResponse({ ok: true, results }, 200, corsHeaders);
  } catch {
    return jsonResponse({ ok: true, results: [] }, 200, corsHeaders);
  }
}

async function handleLocationReverse(
  url: URL,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return jsonResponse({ ok: false, error: 'অবৈধ লোকেশন কোঅর্ডিনেট।' }, 400, corsHeaders);
  }

  const lang = String(url.searchParams.get('lang') || 'bn,en').replace(/[^a-zA-Z0-9,-]/g, '').slice(0, 20) || 'bn,en';
  try {
    const osmUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=${encodeURIComponent(
      lang
    )}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`;
    const resp = await fetch(osmUrl, {
      headers: { 'User-Agent': 'SocialCityApp/1.0 (location-reverse)', Accept: 'application/json' },
    });
    if (!resp.ok) return jsonResponse({ ok: true, location: null, nearby: [] }, 200, corsHeaders);
    const data = (await resp.json().catch(() => null)) as any;
    const primary = formatNominatimResult(data);
    const addr = data?.address || {};
    const nearby = Array.from(
      new Set(
        [
          addr.neighbourhood,
          addr.suburb,
          addr.village,
          addr.town,
          addr.city,
          addr.state_district,
          addr.state,
          addr.country,
        ]
          .map((p) => String(p || '').trim())
          .filter(Boolean)
      )
    ).slice(0, 8);
    return jsonResponse({ ok: true, location: primary, nearby }, 200, corsHeaders);
  } catch {
    return jsonResponse({ ok: true, location: null, nearby: [] }, 200, corsHeaders);
  }
}

async function handleAppInfo(
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const cfg = getConfig(env);
  const active = await firestoreRestGet(cfg.firebaseProjectId, 'appSettings', 'androidApk');
  const parts = Array.isArray(active?.parts) ? active.parts : [];
  return jsonResponse(
    {
      ok: true,
      available: Boolean(active && parts.length > 0),
      unlimitedSize: true,
      maxUploadBytes: null,
      partSizeBytes: cfg.isLocalBotApi ? 45 * 1024 * 1024 : 18 * 1024 * 1024,
      storageMode: cfg.isLocalBotApi ? 'local-bot-api' : 'telegram-cloud-multipart',
      telegramConfigured: Boolean(cfg.botToken),
      apk:
        active && parts.length > 0
          ? {
              fileName: active.fileName,
              versionName: active.versionName,
              releaseNotes: active.releaseNotes,
              fileSize: active.fileSize,
              partCount: active.partCount || parts.length,
              updatedAt: active.updatedAt,
              updatedByUsername: active.updatedByUsername,
              downloadUrl: '/api/app/download',
            }
          : null,
    },
    200,
    corsHeaders,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleAppDownload(
  request: Request,
  env: WorkerEnv,
  isHead: boolean,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const cfg = getConfig(env);
  if (!cfg.botToken) {
    return jsonResponse({ error: 'TELEGRAM_BOT_TOKEN সেট করা হয়নি।' }, 503, corsHeaders);
  }
  const active = await firestoreRestGet(cfg.firebaseProjectId, 'appSettings', 'androidApk');
  const parts: Array<{ fileId: string; size?: number }> = Array.isArray(active?.parts) ? active.parts : [];
  if (!active || parts.length === 0) {
    return jsonResponse({ error: 'কোনো APK ফাইল আপলোড করা নেই।' }, 404, corsHeaders);
  }

  const safeName = String(active.fileName || 'SocialCity.apk').replace(/[^\w.-]/g, '_');
  const headers: Record<string, string> = {
    ...corsHeaders,
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${safeName}"`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };
  if (Number(active.fileSize) > 0) {
    headers['Content-Length'] = String(Number(active.fileSize));
  }
  if (isHead) return new Response(null, { status: 200, headers });

  // Single-part APK supports HTTP Range resume for Android DownloadManager
  if (parts.length === 1 && parts[0]?.fileId) {
    const singleFileId = parts[0].fileId;
    let resolved = await resolveTelegramFilePath(env, singleFileId);
    const upstreamHeaders: Record<string, string> = {};
    const rawRange = (request.headers.get('range') || '').trim();
    if (rawRange) upstreamHeaders.Range = rawRange;
    const makeUrl = (fp: string) => `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${fp.replace(/^\/+/, '')}`;
    let upstream = await fetch(makeUrl(resolved.filePath), { headers: upstreamHeaders });
    if (upstream.status === 404) {
      filePathCache.delete(singleFileId);
      resolved = await resolveTelegramFilePath(env, singleFileId);
      upstream = await fetch(makeUrl(resolved.filePath), { headers: upstreamHeaders });
    }
    if (!upstream.ok && upstream.status !== 206) {
      return jsonResponse({ error: 'Telegram Storage থেকে APK ডাউনলোড করা যায়নি।' }, upstream.status || 502, corsHeaders);
    }
    const cl = upstream.headers.get('content-length');
    const cr = upstream.headers.get('content-range');
    if (cl) headers['Content-Length'] = cl;
    if (cr) headers['Content-Range'] = cr;
    return new Response(upstream.body, { status: upstream.status, headers });
  }

  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  (async () => {
    const writer = writable.getWriter();
    try {
      for (const part of parts) {
        if (!part?.fileId) continue;
        let resolved = await resolveTelegramFilePath(env, part.fileId);
        let upstream = await fetch(`${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`);
        if (upstream.status === 404) {
          filePathCache.delete(part.fileId);
          resolved = await resolveTelegramFilePath(env, part.fileId);
          upstream = await fetch(`${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`);
        }
        if (!upstream.ok || !upstream.body) {
          throw new Error(`APK part download failed (${upstream.status})`);
        }
        const reader = upstream.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) await writer.write(value);
        }
      }
      await writer.close();
    } catch (err) {
      await writer.abort(err).catch(() => {});
    }
  })();

  return new Response(readable, { status: 200, headers });
}

async function handleAppDelete(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
  if (!auth.user.isAdmin) {
    return jsonResponse({ error: 'শুধুমাত্র এডমিন APK মুছে ফেলতে পারবেন।' }, 403, corsHeaders);
  }
  const cfg = getConfig(env);
  const active = await firestoreRestGet(cfg.firebaseProjectId, 'appSettings', 'androidApk', auth.user.bearerToken);
  const parts: Array<{ messageId?: number; chatId?: string }> = Array.isArray(active?.parts) ? active.parts : [];
  if (cfg.botToken) {
    for (const part of parts) {
      const mid = Number(part?.messageId || 0);
      if (Number.isInteger(mid) && mid > 0) {
        await callTelegramApi(env, 'deleteMessage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: String(part.chatId || cfg.channelId), message_id: mid }),
        }).catch(() => {});
      }
    }
  }
  await firestoreRestDelete(cfg.firebaseProjectId, 'appSettings', 'androidApk', auth.user.bearerToken);
  return jsonResponse({ ok: true, deleted: true }, 200, corsHeaders);
}

async function handleAdminDeletedVideosList(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
  if (!auth.user.isAdmin) {
    return jsonResponse({ error: 'শুধুমাত্র এডমিন ডিলিট আর্কাইভ দেখতে পারবেন।' }, 403, corsHeaders);
  }
  const cfg = getConfig(env);
  const url = new URL(request.url);
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();

  const [fsEntries, auditEntries] = await Promise.all([
    firestoreRestList(cfg.firebaseProjectId, 'deletedVideoArchives', auth.user.bearerToken, 200),
    firestoreRestList(cfg.firebaseProjectId, 'videoArchiveAuditLogs', auth.user.bearerToken, 100),
  ]);

  let items = fsEntries
    .map((entry) => {
      const vid = String(entry.videoId || entry.id || '');
      return {
        ...entry,
        videoId: vid,
        deletedPreviewSvgDataUrl:
          entry.deletedPreviewSvgDataUrl ||
          buildDeletedOverlayPreviewSvgDataUrl({
            videoId: vid,
            username: String(entry.ownerUsername || 'user'),
            messageId: Number(entry.telegramMessageId) || 0,
            deletedAt: String(entry.deletedAt || new Date().toISOString()),
            caption: String(entry.originalCaption || ''),
          }),
      };
    })
    .filter((item) => item.videoId)
    .sort((a: any, b: any) => (Date.parse(String(b.deletedAt || '')) || 0) - (Date.parse(String(a.deletedAt || '')) || 0));

  if (q) {
    items = items.filter((item: any) =>
      String(item.ownerUsername || '').toLowerCase().includes(q) ||
      String(item.ownerDisplayName || '').toLowerCase().includes(q) ||
      String(item.videoId || '').toLowerCase().includes(q) ||
      String(item.telegramMessageId || '').toLowerCase().includes(q) ||
      String(item.originalCaption || '').toLowerCase().includes(q)
    );
  }

  const adminUid = auth.user.uid;
  const appendSigned = async (raw: any) => {
    if (typeof raw !== 'string') return undefined;
    const match = raw.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
    if (!match?.[1]) return raw;
    const token = await signMediaAccessToken(env, match[1], adminUid, 'admin');
    if (!token) return raw;
    const sep = raw.includes('?') ? '&' : '?';
    return raw.includes('token=') ? raw : `${raw}${sep}token=${encodeURIComponent(token)}`;
  };

  const archives = await Promise.all(
    items.map(async (entry: any) => ({
      ...entry,
      adminPreviewVideoUrl: entry.originalPost?.videoUrl ? await appendSigned(entry.originalPost.videoUrl) : undefined,
      adminPreviewImageUrl:
        entry.originalPost?.coverImageUrl || entry.originalPost?.imageUrl
          ? await appendSigned(entry.originalPost.coverImageUrl || entry.originalPost.imageUrl)
          : undefined,
    }))
  );

  const auditLogs = auditEntries
    .sort((a: any, b: any) => (Date.parse(String(b.createdAt || '')) || 0) - (Date.parse(String(a.createdAt || '')) || 0))
    .slice(0, 100);

  return jsonResponse(
    { ok: true, total: archives.length, archives, auditLogs },
    200,
    corsHeaders,
    { 'Cache-Control': 'private, no-store' }
  );
}

async function handleAdminRetryCaption(
  request: Request,
  env: WorkerEnv,
  postId: string,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
  if (!auth.user.isAdmin) {
    return jsonResponse({ error: 'শুধুমাত্র এডমিন এই কাজটি করতে পারবেন।' }, 403, corsHeaders);
  }
  const cfg = getConfig(env);
  const entry = await firestoreRestGet(cfg.firebaseProjectId, 'deletedVideoArchives', postId, auth.user.bearerToken);
  if (!entry) return jsonResponse({ error: 'আর্কাইভ রেকর্ড পাওয়া যায়নি।' }, 404, corsHeaders);

  const captionRes = await updateTelegramDeletedCaption(env, {
    chatId: String(entry.telegramChannelId || cfg.channelId),
    messageId: Number(entry.telegramMessageId) || 0,
    originalCaption: String(entry.originalCaption || ''),
    videoId: postId,
    username: String(entry.ownerUsername || 'user'),
    mode: 'add',
  });

  await firestoreRestSet(
    cfg.firebaseProjectId,
    'deletedVideoArchives',
    postId,
    {
      ...entry,
      telegramCaptionStatus: captionRes.status,
      telegramCaptionError: captionRes.error,
      telegramCaptionUpdatedAt: captionRes.status === 'updated' ? new Date().toISOString() : entry.telegramCaptionUpdatedAt,
    },
    auth.user.bearerToken
  );

  return jsonResponse(
    { ok: true, telegramCaptionStatus: captionRes.status, telegramCaptionError: captionRes.error },
    200,
    corsHeaders
  );
}

async function handleAdminRestoreVideo(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext,
  postId: string,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, false);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
  if (!auth.user.isAdmin) {
    return jsonResponse({ error: 'শুধুমাত্র এডমিন ভিডিও পুনরুদ্ধার করতে পারবেন।' }, 403, corsHeaders);
  }
  const cfg = getConfig(env);
  const entry = await firestoreRestGet(cfg.firebaseProjectId, 'deletedVideoArchives', postId, auth.user.bearerToken);
  if (!entry || !entry.originalPost) {
    return jsonResponse({ error: 'পুনরুদ্ধারের জন্য আর্কাইভ রেকর্ড পাওয়া যায়নি।' }, 404, corsHeaders);
  }

  const restoreAsPrivate = entry.privacyStatus === 'private';
  const restoredPost: Record<string, any> = {
    ...entry.originalPost,
    id: postId,
    isArchived: false,
    audience: restoreAsPrivate ? 'private' : 'public',
    privacyStatus: restoreAsPrivate ? 'private' : 'public',
    deletionStatus: 'active',
    deletion_status: 'active',
    storageRetentionStatus: 'active',
    storage_retention_status: 'active',
    updatedAt: new Date().toISOString(),
  };

  const setRes = await firestoreRestSet(
    cfg.firebaseProjectId,
    restoreAsPrivate ? 'privateVideos' : 'posts',
    postId,
    restoredPost,
    auth.user.bearerToken
  );
  if (!setRes.ok) {
    return jsonResponse({ error: 'ভিডিওটি পুনরুদ্ধার করতে ডেটাবেস আপডেট ব্যর্থ হয়েছে।' }, 500, corsHeaders);
  }

  await firestoreRestDelete(cfg.firebaseProjectId, 'deletedVideoArchives', postId, auth.user.bearerToken);

  ctx.waitUntil(
    (async () => {
      await adjustAuthorPostCount(cfg.firebaseProjectId, String(entry.ownerId || ''), 1, auth.user!.bearerToken);
      if (Number(entry.telegramMessageId) > 0) {
        await updateTelegramDeletedCaption(env, {
          chatId: String(entry.telegramChannelId || cfg.channelId),
          messageId: Number(entry.telegramMessageId),
          originalCaption: String(entry.originalCaption || ''),
          videoId: postId,
          username: String(entry.ownerUsername || 'user'),
          mode: 'remove',
        });
      }
    })()
  );

  return jsonResponse({ ok: true, videoId: postId, privacyStatus: restoreAsPrivate ? 'private' : 'public' }, 200, corsHeaders);
}

function roundMoney(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100) / 100;
}

async function handleBoostValidateOrder(
  request: Request,
  env: WorkerEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const auth = await requireAuthUser(request, env, true);
  if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);

  const cfg = getConfig(env);
  const body = (await request.json().catch(() => ({}))) as any;
  const targetPostId = String(body.targetPostId || '').trim();
  const paymentMethod = String(body.paymentMethod || '').trim().toLowerCase();
  const trxIdUpper = String(body.trxId || '').trim().toUpperCase().replace(/\s+/g, '');
  const screenshotUrl = String(body.screenshotUrl || '').trim();
  const rawServices = Array.isArray(body.services) ? body.services : [];

  if (!targetPostId || targetPostId.length > 128) {
    return jsonResponse({ error: 'সঠিক পোস্ট বা ভিডিও নির্বাচন করা হয়নি।' }, 400, corsHeaders);
  }
  if (!['bkash', 'nagad', 'rocket'].includes(paymentMethod)) {
    return jsonResponse({ error: 'অবৈধ পেমেন্ট মেথড নির্বাচন করা হয়েছে।' }, 400, corsHeaders);
  }
  if (!/^[A-Z0-9_-]{4,64}$/.test(trxIdUpper)) {
    return jsonResponse({ error: 'সঠিক Transaction ID প্রদান করুন।' }, 400, corsHeaders);
  }
  if (!screenshotUrl || !/^(\/(?!\/)|https?:\/\/)/i.test(screenshotUrl)) {
    return jsonResponse({ error: 'পেমেন্ট স্ক্রিনশট আপলোড করা আবশ্যক।' }, 400, corsHeaders);
  }
  if (rawServices.length === 0 || rawServices.length > 5) {
    return jsonResponse({ error: 'কমপক্ষে একটি Boost সার্ভিস নির্বাচন করুন।' }, 400, corsHeaders);
  }

  const [pricingData, paymentsData, postData, trxExisting] = await Promise.all([
    firestoreRestGet(cfg.firebaseProjectId, 'boostSettings', 'pricing', auth.user.bearerToken),
    firestoreRestGet(cfg.firebaseProjectId, 'boostSettings', 'payments', auth.user.bearerToken),
    firestoreRestGet(cfg.firebaseProjectId, 'posts', targetPostId, auth.user.bearerToken),
    firestoreRestGet(cfg.firebaseProjectId, 'boostTrxRegistry', `${paymentMethod}_${trxIdUpper}`, auth.user.bearerToken),
  ]);

  if (trxExisting) {
    return jsonResponse({ error: 'এই Transaction ID ইতিমধ্যে জমা দেওয়া হয়েছে।' }, 409, corsHeaders);
  }
  if (!pricingData || !paymentsData) {
    return jsonResponse({ error: 'এডমিন এখনো Boost সেটিংস কনফিগার করেননি।' }, 503, corsHeaders);
  }
  if (!postData) {
    return jsonResponse({ error: 'নির্বাচিত পোস্ট বা ভিডিওটি আর পাওয়া যাচ্ছে না।' }, 404, corsHeaders);
  }

  const postOwnerId = String(postData.authorId || postData.userId || '');
  if (!pricingData.allowPromotionOnOtherUsersPosts && postOwnerId !== auth.user.uid && !auth.user.isAdmin) {
    return jsonResponse({ error: 'আপনি শুধুমাত্র আপনার নিজের পোস্ট বা ভিডিও Boost করতে পারবেন।' }, 403, corsHeaders);
  }

  const methodCfg = paymentsData.methods?.[paymentMethod];
  const destNumber = String(methodCfg?.number || '').trim();
  if (!methodCfg || methodCfg.enabled !== true || methodCfg.visible !== true || !destNumber) {
    return jsonResponse({ error: 'নির্বাচিত পেমেন্ট মেথডটি বর্তমানে বন্ধ।' }, 400, corsHeaders);
  }

  const multRaw = Number(pricingData.discountMultiplier);
  const multiplier = Number.isFinite(multRaw) && multRaw > 0 && multRaw <= 2 ? multRaw : 0.5;
  const currency = pricingData.currency === 'USD' ? 'USD' : 'BDT';
  const allowMultiple = pricingData.allowMultipleServicesPerOrder !== false;

  const screenshotMimeType = String(body.screenshotMimeType || '').trim().toLowerCase();
  const screenshotFileSize = Number(body.screenshotFileSize || 0);
  if (screenshotMimeType && !new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']).has(screenshotMimeType)) {
    return jsonResponse({ error: 'শুধুমাত্র JPG, JPEG, PNG অথবা WEBP স্ক্রিনশট গ্রহণযোগ্য।' }, 400, corsHeaders);
  }
  if (screenshotFileSize > 10 * 1024 * 1024) {
    return jsonResponse({ error: 'স্ক্রিনশট ফাইলের সাইজ সর্বোচ্চ 10MB হতে পারবে।' }, 400, corsHeaders);
  }
  if (!allowMultiple && rawServices.length > 1) {
    return jsonResponse({ error: 'প্রতি অর্ডারে শুধুমাত্র একটি Boost সার্ভিস নেওয়া যাবে।' }, 400, corsHeaders);
  }

  const seenTypes = new Set<string>();
  const validatedServices: any[] = [];
  let referenceTotalAmount = 0;
  let totalAmount = 0;

  for (const item of rawServices) {
    const sType = String(item?.serviceType || '').trim().toLowerCase();
    if (!['likes', 'comments', 'followers', 'saves', 'reposts'].includes(sType) || seenTypes.has(sType)) {
      return jsonResponse({ error: 'অবৈধ বা ডুপ্লিকেট Boost সার্ভিস নির্বাচন করা হয়েছে।' }, 400, corsHeaders);
    }
    seenTypes.add(sType);
    const sCfg = pricingData.services?.[sType];
    if (!sCfg || sCfg.enabled !== true) {
      return jsonResponse({ error: `${sType} সার্ভিসটি বর্তমানে বন্ধ রয়েছে।` }, 400, corsHeaders);
    }
    const packageId = typeof item?.packageId === 'string' && item.packageId.trim() ? item.packageId.trim() : null;
    let qty = 0;
    let refTotal = 0;
    let subTotal = 0;
    let isCustom = false;
    let packageLabel: string | undefined;

    if (packageId) {
      const pkg = (Array.isArray(sCfg.packages) ? sCfg.packages : []).find((p: any) => p?.id === packageId && p?.enabled !== false);
      if (!pkg) return jsonResponse({ error: 'নির্বাচিত প্যাকেজটি বর্তমানে উপলব্ধ নয়।' }, 400, corsHeaders);
      qty = Math.max(1, Math.floor(Number(pkg.quantity) || 0));
      packageLabel = typeof pkg.label === 'string' ? pkg.label.trim() : undefined;
      const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
      refTotal = roundMoney(Number(pkg.referencePrice) > 0 ? Number(pkg.referencePrice) : unitRef * qty);
      subTotal = Number.isFinite(Number(pkg.fixedPrice)) && Number(pkg.fixedPrice) >= 0
        ? roundMoney(Number(pkg.fixedPrice))
        : roundMoney(refTotal * multiplier);
    } else {
      isCustom = true;
      if (sCfg.customEnabled !== true) {
        return jsonResponse({ error: `${sCfg.label || sType}-এ কাস্টম পরিমাণ বন্ধ রয়েছে।` }, 400, corsHeaders);
      }
      qty = Number(item?.quantity);
      if (!Number.isInteger(qty) || qty < 1) return jsonResponse({ error: 'কাস্টম পরিমাণ কমপক্ষে ১ হতে হবে।' }, 400, corsHeaders);
      const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
      if (unitRef <= 0) return jsonResponse({ error: `${sCfg.label || sType}-এর ইউনিট মূল্য এখনো সেট করা হয়নি।` }, 400, corsHeaders);
      refTotal = roundMoney(qty * unitRef);
      subTotal = roundMoney(refTotal * multiplier);
    }

    if (subTotal <= 0) {
      return jsonResponse({ error: `${sCfg.label || sType}-এর মূল্য ০ এর বেশি হতে হবে।` }, 400, corsHeaders);
    }

    referenceTotalAmount = roundMoney(referenceTotalAmount + refTotal);
    totalAmount = roundMoney(totalAmount + subTotal);
    validatedServices.push({
      serviceType: sType,
      label: String(sCfg.label || sType),
      packageId,
      ...(packageLabel ? { packageLabel } : {}),
      isCustom,
      requestedQuantity: qty,
      deliveredQuantity: 0,
      remainingQuantity: qty,
      unitReferencePrice: qty > 0 ? roundMoney(refTotal / qty) : 0,
      unitPrice: qty > 0 ? roundMoney(subTotal / qty) : 0,
      referenceTotal: refTotal,
      subtotal: subTotal,
      fulfillmentStatus: 'Pending',
    });
  }

  if (totalAmount <= 0) {
    return jsonResponse({ error: 'মোট মূল্য ০ এর বেশি হতে হবে।' }, 400, corsHeaders);
  }
  const reportedPaid = Number(body.amountPaidReported ?? totalAmount);
  if (!Number.isFinite(reportedPaid) || Math.abs(reportedPaid - totalAmount) > 0.5) {
    return jsonResponse(
      {
        error: `মূল্য পরিবর্তন হয়েছে বা মেলেনি। বর্তমান মোট প্রদেয় পরিমাণ: ${currency === 'USD' ? '$' : '৳'}${totalAmount}`,
        expectedTotalAmount: totalAmount,
      },
      400,
      corsHeaders
    );
  }

  return jsonResponse(
    {
      ok: true,
      validated: {
        currency,
        discountMultiplierSnapshot: multiplier,
        referenceTotalAmount,
        totalAmount,
        paymentDestinationNumber: destNumber,
        paymentAccountType: String(methodCfg.accountType || 'Personal'),
        trxIdUpper,
        targetPostOwnerId: postOwnerId,
        targetPostOwnerUsername: String(postData.authorUsername || ''),
        targetPostMediaType: String(postData.mediaType || (postData.videoUrl ? 'video' : 'image')),
        targetPostIsReel: Boolean(postData.isReel),
        targetPostThumbnailUrl: String(postData.coverImageUrl || postData.imageUrl || ''),
        targetPostCaption: String(postData.caption || '').slice(0, 300),
        services: validatedServices,
      },
    },
    200,
    corsHeaders
  );
}

async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  ctx: WorkerExecutionContext
): Promise<Response> {
  const corsHeaders = getCorsHeaders(request, env);
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const cfg = getConfig(env);

  if (path === '/api/health' && method === 'GET') {
    return jsonResponse(
      {
        ok: true,
        runtime: 'cloudflare-worker',
        telegramConfigured: Boolean(cfg.botToken),
        storageMode: cfg.isLocalBotApi ? 'local-bot-api' : 'telegram-cloud-bot-api',
        maxUploadBytes: cfg.maxUploadBytes,
        maxDownloadBytes: cfg.maxDownloadBytes,
        channelId: cfg.channelId,
        channelUsername: CHANNEL_USERNAME,
        firebaseProjectId: cfg.firebaseProjectId,
      },
      200,
      corsHeaders,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (path === '/api/auth/upload-token' && method === 'POST') {
    const auth = await requireAuthUser(request, env, true);
    if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
    return jsonResponse(
      { ok: true, token: auth.user.bearerToken, uid: auth.user.uid, expiresIn: 3600 },
      200,
      corsHeaders,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (path === '/api/telegram/status' && method === 'GET') {
    return jsonResponse(
      {
        ok: true,
        configured: Boolean(cfg.botToken),
        channelId: cfg.channelId,
        channelUsername: CHANNEL_USERNAME,
        channelLink: CHANNEL_LINK,
        storageMode: cfg.isLocalBotApi ? 'local-bot-api' : 'telegram-cloud-bot-api',
        chunkedUploadEnabled: true,
        chunkPartBytes: CHUNK_PART_BYTES,
        directUploadMaxBytes: cfg.isLocalBotApi ? cfg.maxUploadBytes : DIRECT_UPLOAD_SAFE_MAX_BYTES,
        maxUploadBytes: Math.max(cfg.maxUploadBytes, MAX_CHUNKED_TOTAL_BYTES),
        maxDownloadBytes: Math.max(cfg.maxDownloadBytes, MAX_CHUNKED_TOTAL_BYTES),
      },
      200,
      corsHeaders,
      { 'Cache-Control': 'no-store' }
    );
  }

  if (path === '/api/telegram/verify' && method === 'GET') {
    const basePayload = {
      ok: false,
      configured: Boolean(cfg.botToken),
      botTokenValid: false,
      botUsername: undefined as string | undefined,
      channelId: cfg.channelId,
      channelUsername: CHANNEL_USERNAME,
      channelLink: CHANNEL_LINK,
      channelReachable: false,
      channelTitle: undefined as string | undefined,
      botStatus: undefined as string | undefined,
      botIsAdmin: false,
      canPostMessages: false,
      canDeleteMessages: false,
      errorDetail: undefined as string | undefined,
    };

    if (!cfg.botToken) {
      return jsonResponse(
        {
          ...basePayload,
          errorDetail: 'সার্ভারে TELEGRAM_BOT_TOKEN সেট করা হয়নি। Cloudflare Secrets-এ বট টোকেন যুক্ত করুন।',
        },
        200,
        corsHeaders,
        { 'Cache-Control': 'no-store' }
      );
    }

    try {
      const me = await callTelegramApi(env, 'getMe');
      basePayload.botTokenValid = Boolean(me?.id);
      basePayload.botUsername = me?.username ? `@${me.username}` : undefined;
      try {
        const chat = await callTelegramApi(env, 'getChat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: cfg.channelId }),
        });
        basePayload.channelReachable = Boolean(chat?.id);
        basePayload.channelTitle = chat?.title || undefined;
        if (me?.id) {
          const member = await callTelegramApi(env, 'getChatMember', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: cfg.channelId, user_id: me.id }),
          });
          const status = String(member?.status || '');
          basePayload.botStatus = status || undefined;
          const isCreator = status === 'creator';
          const isAdmin = status === 'administrator' || isCreator;
          basePayload.botIsAdmin = isAdmin;
          basePayload.canPostMessages = isCreator || Boolean(member?.can_post_messages);
          basePayload.canDeleteMessages = isCreator || Boolean(member?.can_delete_messages);
          if (!isAdmin) {
            basePayload.errorDetail = `বটটি (${basePayload.botUsername || 'Bot'}) এখনো চ্যানেলে (${CHANNEL_USERNAME}) Admin নয়।`;
          } else if (!basePayload.canPostMessages) {
            basePayload.errorDetail = `বটটির চ্যানেলে (${CHANNEL_USERNAME}) Post Messages অনুমতি চালু নেই।`;
          } else {
            basePayload.ok = true;
          }
        }
      } catch (chatErr: any) {
        basePayload.errorDetail = translateTelegramError(chatErr?.message || 'Channel check failed');
      }
      return jsonResponse(basePayload, 200, corsHeaders, { 'Cache-Control': 'no-store' });
    } catch (err: any) {
      return jsonResponse(
        { ...basePayload, errorDetail: translateTelegramError(err?.message || 'Bot token check failed') },
        200,
        corsHeaders,
        { 'Cache-Control': 'no-store' }
      );
    }
  }

  // Media stream & warm (decode safely)
  const streamMatch = path.match(/^\/api\/media\/stream\/([^/]+)$/);
  if (streamMatch && (method === 'GET' || method === 'HEAD')) {
    let decodedId = streamMatch[1];
    try {
      decodedId = decodeURIComponent(streamMatch[1]);
    } catch {}
    return handleMediaStream(request, env, ctx, decodedId, method === 'HEAD', corsHeaders);
  }

  const warmMatch = path.match(/^\/api\/media\/warm\/([^/]+)$/);
  if (warmMatch && method === 'GET') {
    let fileId = warmMatch[1];
    try {
      fileId = decodeURIComponent(warmMatch[1]);
    } catch {}
    if (cfg.botToken && TELEGRAM_FILE_ID_REGEX.test(fileId)) {
      ctx.waitUntil(resolveTelegramFilePath(env, fileId).catch(() => {}));
    }
    return jsonResponse({ ok: true, warming: true }, 202, corsHeaders, { 'Cache-Control': 'no-store' });
  }

  if (path === '/api/media/upload' && method === 'POST') {
    return handleMediaUpload(request, env, corsHeaders);
  }

  if (path === '/api/media/upload-part' && method === 'POST') {
    return handleMediaUploadPart(request, env, corsHeaders);
  }

  if (path === '/api/media/upload-finalize' && method === 'POST') {
    return handleMediaUploadFinalize(request, env, corsHeaders);
  }

  if (path === '/api/media/upload-cleanup-parts' && method === 'POST') {
    return handleMediaUploadCleanupParts(request, env, corsHeaders);
  }

  // Tell client whether to use single direct upload (<=19MB) or multi-part Telegram manifest (>19MB, up to 2GB!)
  if (path === '/api/media/upload-init' && method === 'POST') {
    const auth = await requireAuthUser(request, env, true);
    if (!auth.user) return jsonResponse({ error: auth.error }, auth.status || 401, corsHeaders);
    const body = (await request.json().catch(() => ({}))) as { totalSize?: number };
    const totalSize = Number(body.totalSize || 0);
    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      return jsonResponse({ error: 'অবৈধ ফাইলের সাইজ।' }, 400, corsHeaders);
    }
    if (totalSize > MAX_CHUNKED_TOTAL_BYTES) {
      const limitMb = Math.round(MAX_CHUNKED_TOTAL_BYTES / (1024 * 1024));
      return jsonResponse(
        { error: `ফাইলের সাইজ সর্বোচ্চ সীমা (${limitMb} MB) অতিক্রম করেছে।` },
        413,
        corsHeaders
      );
    }
    if (totalSize > DIRECT_UPLOAD_SAFE_MAX_BYTES && !cfg.isLocalBotApi) {
      return jsonResponse(
        {
          ok: true,
          useMultipartManifest: true,
          chunkPartBytes: CHUNK_PART_BYTES,
          maxTotalBytes: MAX_CHUNKED_TOTAL_BYTES,
        },
        200,
        corsHeaders
      );
    }
    return jsonResponse(
      {
        ok: false,
        useDirectUpload: true,
        maxDirectBytes: cfg.isLocalBotApi ? cfg.maxUploadBytes : DIRECT_UPLOAD_SAFE_MAX_BYTES,
        error: 'Direct upload required on Cloudflare Workers',
      },
      200,
      corsHeaders
    );
  }

  if (
    (path === '/api/media/upload-chunk' || path === '/api/media/upload-complete') &&
    method === 'POST'
  ) {
    return jsonResponse(
      { ok: false, useDirectUpload: true, error: 'অনুগ্রহ করে পুনরায় আপলোড শুরু করুন (Direct Upload মোড)।' },
      400,
      corsHeaders
    );
  }

  if (path.startsWith('/api/media/upload-status/') && method === 'GET') {
    return jsonResponse({ ok: false, status: 'error', error: 'আপলোড জব পাওয়া যায়নি।' }, 404, corsHeaders);
  }

  if (path === '/api/media/delete' && method === 'POST') {
    return handleMediaDelete(request, env, corsHeaders);
  }

  if (path === '/api/videos/privacy' && method === 'POST') {
    return handleVideoPrivacy(request, env, corsHeaders);
  }

  if (path === '/api/videos/private' && method === 'GET') {
    return handlePrivateVideosList(request, env, corsHeaders);
  }

  if (path === '/api/videos/delete' && method === 'POST') {
    return handleVideoDelete(request, env, ctx, corsHeaders);
  }

  // Admin Deleted Video Archive Routes
  if (path === '/api/admin/deleted-videos' && method === 'GET') {
    return handleAdminDeletedVideosList(request, env, corsHeaders);
  }

  const retryCaptionMatch = path.match(/^\/api\/admin\/deleted-videos\/([A-Za-z0-9_-]{3,128})\/retry-caption$/);
  if (retryCaptionMatch && method === 'POST') {
    return handleAdminRetryCaption(request, env, retryCaptionMatch[1], corsHeaders);
  }

  const restoreVideoMatch = path.match(/^\/api\/admin\/deleted-videos\/([A-Za-z0-9_-]{3,128})\/restore$/);
  if (restoreVideoMatch && method === 'POST') {
    return handleAdminRestoreVideo(request, env, ctx, restoreVideoMatch[1], corsHeaders);
  }

  const videoGetMatch = path.match(/^\/api\/videos\/([A-Za-z0-9_-]{3,128})$/);
  if (videoGetMatch && method === 'GET') {
    const postId = videoGetMatch[1];
    const bearer = getBearerToken(request);
    const pub = await firestoreRestGet(cfg.firebaseProjectId, 'posts', postId, bearer || undefined);
    if (pub) return jsonResponse({ ok: true, post: pub }, 200, corsHeaders);
    if (bearer) {
      const auth = await requireAuthUser(request, env, false);
      if (auth.user) {
        const priv = await firestoreRestGet(cfg.firebaseProjectId, 'privateVideos', postId, auth.user.bearerToken);
        if (priv && (String(priv.authorId || '') === auth.user.uid || auth.user.isAdmin)) {
          return jsonResponse(
            { ok: true, post: await signPostMediaUrls(env, priv, auth.user.uid, auth.user.isAdmin ? 'admin' : 'private') },
            200,
            corsHeaders
          );
        }
      }
    }
    return jsonResponse({ error: 'ভিডিওটি পাওয়া যায়নি।' }, 404, corsHeaders);
  }

  if (path === '/api/locations/search' && method === 'GET') {
    return handleLocationSearch(url, corsHeaders);
  }

  if (path === '/api/locations/reverse' && method === 'GET') {
    return handleLocationReverse(url, corsHeaders);
  }

  if (path === '/api/app/info' && method === 'GET') {
    return handleAppInfo(env, corsHeaders);
  }

  if (path === '/api/app/download' && (method === 'GET' || method === 'HEAD')) {
    return handleAppDownload(request, env, method === 'HEAD', corsHeaders);
  }

  if (path === '/api/app/delete' && method === 'POST') {
    return handleAppDelete(request, env, corsHeaders);
  }

  if (
    (path === '/api/app/upload-init' || path === '/api/app/upload-chunk' || path === '/api/app/upload-complete') &&
    method === 'POST'
  ) {
    return jsonResponse(
      {
        error:
          'বড় APK ফাইল মাল্টি-পার্ট আপলোড করতে Node ব্যাকএন্ড (server.ts) প্রয়োজন। Cloudflare-এ APK ডাউনলোড ও মুছে ফেলা সরাসরি কাজ করে।',
      },
      501,
      corsHeaders
    );
  }

  if (path.startsWith('/api/app/upload-status/') && method === 'GET') {
    return jsonResponse({ ok: false, status: 'error', error: 'APK আপলোড জব পাওয়া যায়নি।' }, 404, corsHeaders);
  }

  if (path === '/api/boost/validate-order' && method === 'POST') {
    return handleBoostValidateOrder(request, env, corsHeaders);
  }

  return jsonResponse({ error: `API route not found: ${method} ${path}` }, 404, corsHeaders);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, ctx);
      } catch (err: any) {
        const corsHeaders = getCorsHeaders(request, env);
        return jsonResponse(
          { error: sanitizeTelegramText(err?.message || 'Internal server error') },
          500,
          corsHeaders
        );
      }
    }
    return env.ASSETS.fetch(request);
  },
};
