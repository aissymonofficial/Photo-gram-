import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import { openAsBlob } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'photo-a2213';
const DEFAULT_CHANNEL_ID = '-1006045397288';
const CHANNEL_USERNAME = '@aissocialcity';
const CHANNEL_LINK = 'https://t.me/aissocialcity';

const UPLOAD_TMP_DIR = '/tmp/social-city-uploads';
const CHUNK_TMP_DIR = '/tmp/social-city-chunks';
const REGISTRY_FILE = '/tmp/social-city-media-registry.json';

fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
fs.mkdirSync(CHUNK_TMP_DIR, { recursive: true });

function getTelegramConfig() {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
  const apiBaseUrl = (process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org').trim().replace(/\/+$/, '');
  const isLocalBotApi = !apiBaseUrl.startsWith('https://api.telegram.org');
  const maxUploadBytes = isLocalBotApi ? 2000 * 1024 * 1024 : 50 * 1024 * 1024;
  const maxDownloadBytes = isLocalBotApi ? 2000 * 1024 * 1024 : 20 * 1024 * 1024;
  return {
    botToken,
    channelId,
    apiBaseUrl,
    isLocalBotApi,
    maxUploadBytes,
    maxDownloadBytes,
  };
}

// ============================================================================
// Firebase ID Token Verification (RS256 via Google Public x509 Certs)
// ============================================================================
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase auth certificates (${resp.status})`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  const padded = pad ? normalized + '='.repeat(4 - pad) : normalized;
  return Buffer.from(padded, 'base64');
}

interface VerifiedUser {
  uid: string;
  email?: string;
  isFirebaseToken?: boolean;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedUser;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('অবৈধ টোকেন ফরম্যাট।');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('অবৈধ টোকেন অ্যালগরিদম।');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.sub || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('অবৈধ প্রজেক্ট টোকেন।');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('অবৈধ টোকেন ইস্যুয়ার।');
  }
  if (!payload.exp || payload.exp < nowSec) {
    throw new Error('লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে।');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    certsExpiresAt = 0;
    const freshCerts = await getFirebasePublicCerts();
    const freshPem = freshCerts[header.kid];
    if (!freshPem) {
      throw new Error('সার্ভার সার্টিফিকেট মেলেনি।');
    }
    const ok = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(freshPem, decodeBase64Url(sigB64));
    if (!ok) throw new Error('টোকেন সিগনেচার বৈধ নয়।');
  } else {
    const ok = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(certPem, decodeBase64Url(sigB64));
    if (!ok) throw new Error('টোকেন সিগনেচার বৈধ নয়।');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    isFirebaseToken: true,
  };
}

const SESSION_HMAC_KEY = crypto
  .createHash('sha256')
  .update(`social-city-upload-session:${process.env.TELEGRAM_BOT_TOKEN || FIREBASE_PROJECT_ID}`)
  .digest();

function signUploadSessionToken(uid: string, email?: string): string {
  const payload = {
    uid,
    email: email || undefined,
    exp: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(payloadB64).digest('base64url');
  return `sc_sess.${payloadB64}.${sigB64}`;
}

function verifyUploadSessionToken(token: string): VerifiedUser | null {
  if (!token.startsWith('sc_sess.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_HMAC_KEY).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    uid?: string;
    email?: string;
    exp?: number;
  };
  if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return {
    uid: payload.uid,
    email: payload.email,
    isFirebaseToken: false,
  };
}

async function verifyFirestoreRegisteredUser(uid: string, email?: string): Promise<boolean> {
  if (!uid || uid.length > 128) return false;
  const safeUid = encodeURIComponent(uid);
  const cleanEmail = (email || '').trim().toLowerCase();

  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`
    );
    if (userResp.ok) {
      const docData = (await userResp.json().catch(() => null)) as any;
      const status = String(docData?.fields?.accountStatus?.stringValue || 'active').toLowerCase();
      if (status === 'banned') return false;
      return true;
    }
  } catch {}

  try {
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/adminUsers/${safeUid}`
    );
    if (adminResp.ok) return true;
  } catch {}

  if (cleanEmail) {
    try {
      const qResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: 'users' }],
              where: {
                fieldFilter: {
                  field: { fieldPath: 'emailLower' },
                  op: 'EQUAL',
                  value: { stringValue: cleanEmail },
                },
              },
              limit: 1,
            },
          }),
        }
      );
      if (qResp.ok) {
        const rows = (await qResp.json().catch(() => [])) as Array<{ document?: { fields?: Record<string, any> } }>;
        if (Array.isArray(rows) && rows.some((r) => Boolean(r.document?.fields))) {
          return true;
        }
      }
    } catch {}
  }

  return false;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুমোদিত লগইন সেশন প্রয়োজন। অনুগ্রহ করে পুনরায় লগইন করুন।' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'অনুমোদিত লগইন সেশন পাওয়া যায়নি।' });
    return;
  }

  if (token.startsWith('sc_sess.')) {
    const sessUser = verifyUploadSessionToken(token);
    if (sessUser) {
      req.authUser = sessUser;
      next();
      return;
    }
    res.status(401).json({ error: 'সেশন মেয়াদোত্তীর্ণ হয়েছে। আবার চেষ্টা করুন।' });
    return;
  }

  try {
    const fbUser = await verifyFirebaseIdToken(token);
    req.authUser = { ...fbUser, isFirebaseToken: true };
    next();
  } catch (err: any) {
    res.status(401).json({ error: err?.message || 'অবৈধ বা মেয়াদোত্তীর্ণ লগইন টোকেন।' });
  }
}

// ============================================================================
// Media Registry & Deduplication Cache
// ============================================================================
interface MediaRecord {
  uniqueMediaId: string;
  ownerUid: string;
  telegramFileId: string;
  telegramMessageId: number;
  telegramChatId: string;
  category: string;
  mediaType: 'image' | 'video' | 'audio';
  mimeType: string;
  fileSize: number;
  mediaUrl: string;
  createdAt: string;
}

const mediaRegistry = new Map<string, MediaRecord>();
const idempotencyCache = new Map<string, { result: MediaRecord; expiresAt: number }>();
const filePathCache = new Map<string, { filePath: string; fileSize?: number; expiresAt: number }>();

try {
  if (fs.existsSync(REGISTRY_FILE)) {
    const raw = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8')) as MediaRecord[];
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item?.uniqueMediaId) {
          mediaRegistry.set(item.uniqueMediaId, item);
        }
      }
    }
  }
} catch {}

function persistRegistry() {
  try {
    const arr = Array.from(mediaRegistry.values()).slice(-5000);
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify(arr), 'utf8');
  } catch {}
}

// ============================================================================
// Category Mapping & Validation
// ============================================================================
const ALLOWED_CATEGORIES: Record<string, string> = {
  profile_picture: 'Profile Picture',
  cover_photo: 'Cover Photo',
  posts: 'Posts',
  reels: 'Reels',
  stories: 'Stories',
  chat_media: 'Chat Media',
  voice_notes: 'Voice Notes',
  audio_tracks: 'Audio Tracks',
  shop_media: 'Shop Media',
  other_uploads: 'Other Uploads',
};

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
]);

const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/3gpp',
  'video/ogg',
  'video/x-msvideo',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/opus',
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
]);

function resolveMimeAndType(rawMime: string, fileName: string, requestedType?: string): {
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio';
  valid: boolean;
} {
  const lowerMime = (rawMime || '').toLowerCase().split(';')[0].trim();
  const ext = path.extname(fileName || '').toLowerCase();

  if (ALLOWED_IMAGE_MIMES.has(lowerMime)) {
    return { mimeType: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime, mediaType: 'image', valid: true };
  }
  if (ALLOWED_AUDIO_MIMES.has(lowerMime)) {
    return { mimeType: lowerMime === 'audio/mp3' ? 'audio/mpeg' : lowerMime, mediaType: 'audio', valid: true };
  }
  if (ALLOWED_VIDEO_MIMES.has(lowerMime)) {
    if (requestedType === 'audio' && lowerMime === 'video/webm') {
      return { mimeType: 'audio/webm', mediaType: 'audio', valid: true };
    }
    return { mimeType: lowerMime, mediaType: 'video', valid: true };
  }

  if (['.jpg', '.jpeg'].includes(ext)) return { mimeType: 'image/jpeg', mediaType: 'image', valid: true };
  if (ext === '.png') return { mimeType: 'image/png', mediaType: 'image', valid: true };
  if (ext === '.webp') return { mimeType: 'image/webp', mediaType: 'image', valid: true };
  if (ext === '.gif') return { mimeType: 'image/gif', mediaType: 'image', valid: true };
  if (ext === '.heic' || ext === '.heif') return { mimeType: 'image/heic', mediaType: 'image', valid: true };
  if (ext === '.mp4' || ext === '.m4v') return { mimeType: 'video/mp4', mediaType: 'video', valid: true };
  if (ext === '.webm') {
    return requestedType === 'audio'
      ? { mimeType: 'audio/webm', mediaType: 'audio', valid: true }
      : { mimeType: 'video/webm', mediaType: 'video', valid: true };
  }
  if (ext === '.mov') return { mimeType: 'video/quicktime', mediaType: 'video', valid: true };
  if (ext === '.mkv') return { mimeType: 'video/x-matroska', mediaType: 'video', valid: true };
  if (ext === '.mp3') return { mimeType: 'audio/mpeg', mediaType: 'audio', valid: true };
  if (ext === '.wav') return { mimeType: 'audio/wav', mediaType: 'audio', valid: true };
  if (ext === '.ogg' || ext === '.oga' || ext === '.opus') return { mimeType: 'audio/ogg', mediaType: 'audio', valid: true };
  if (ext === '.m4a') return { mimeType: 'audio/mp4', mediaType: 'audio', valid: true };
  if (ext === '.aac') return { mimeType: 'audio/aac', mediaType: 'audio', valid: true };
  if (ext === '.flac') return { mimeType: 'audio/flac', mediaType: 'audio', valid: true };
  if (ext === '.weba') return { mimeType: 'audio/webm', mediaType: 'audio', valid: true };

  if (requestedType === 'audio' && (lowerMime.startsWith('audio/') || !lowerMime || lowerMime === 'application/octet-stream')) {
    return { mimeType: lowerMime.startsWith('audio/') ? lowerMime : 'audio/mpeg', mediaType: 'audio', valid: true };
  }
  if (requestedType === 'video' && (lowerMime.startsWith('video/') || !lowerMime || lowerMime === 'application/octet-stream')) {
    return { mimeType: lowerMime.startsWith('video/') ? lowerMime : 'video/mp4', mediaType: 'video', valid: true };
  }
  if (requestedType === 'image' && (lowerMime.startsWith('image/') || !lowerMime || lowerMime === 'application/octet-stream')) {
    return { mimeType: lowerMime.startsWith('image/') ? lowerMime : 'image/jpeg', mediaType: 'image', valid: true };
  }

  return { mimeType: lowerMime || 'application/octet-stream', mediaType: 'image', valid: false };
}

function getSafeCategory(raw?: string): string {
  const clean = (raw || 'other_uploads').toLowerCase().trim();
  return ALLOWED_CATEGORIES[clean] ? clean : 'other_uploads';
}

function buildTelegramCaption(params: {
  categoryKey: string;
  username: string;
  uid: string;
  uniqueMediaId: string;
  mediaType: 'image' | 'video' | 'audio';
  caption?: string;
}): string {
  const folderName = ALLOWED_CATEGORIES[params.categoryKey] || 'Other Uploads';
  const cleanUsername = (params.username || 'user').replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 32) || 'user';
  const isoDate = new Date().toISOString();
  const header = [
    `Social City | Folder: ${folderName}`,
    `User: @${cleanUsername} | UID: ${params.uid}`,
    `MediaID: ${params.uniqueMediaId} | Type: ${params.mediaType.toUpperCase()}`,
    `Date: ${isoDate}`,
  ].join('\n');

  const userCap = (params.caption || '').trim();
  if (!userCap) return header;
  const maxExtra = Math.max(0, 980 - header.length);
  const trimmedCap = userCap.slice(0, maxExtra);
  return `${header}\n---\n${trimmedCap}`;
}

async function computeFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function guessMimeFromPath(filePath: string): string {
  const ext = path.extname(filePath || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg' || ext === '.oga') return 'audio/ogg';
  if (ext === '.opus') return 'audio/opus';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.aac') return 'audio/aac';
  if (ext === '.flac') return 'audio/flac';
  return 'application/octet-stream';
}

// ============================================================================
// Telegram Bot API Client with Retry & Rate-Limit Handling
// ============================================================================
async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeTelegramText(raw: string): string {
  return String(raw || '').replace(/bot\d+:[A-Za-z0-9_-]+/g, 'bot[REDACTED]');
}

function translateTelegramError(rawMsg: string): string {
  const clean = sanitizeTelegramText(rawMsg);
  const lower = clean.toLowerCase();
  if (lower.includes('telegram_bot_token')) return clean;
  if (lower.includes('unauthorized') || lower.includes('not found') && lower.includes('token')) {
    return 'Telegram Bot Token সঠিক নয় বা বাতিল হয়ে গেছে। Deployment Secrets-এ সঠিক TELEGRAM_BOT_TOKEN দিন।';
  }
  if (lower.includes('chat not found') || lower.includes('peer_id_invalid')) {
    return `Telegram চ্যানেল (${CHANNEL_USERNAME} / ${DEFAULT_CHANNEL_ID}) খুঁজে পাওয়া যায়নি। বটটিকে চ্যানেলে Admin হিসেবে যোগ করুন।`;
  }
  if (
    lower.includes('not enough rights') ||
    lower.includes('need administrator rights') ||
    lower.includes('bot is not a member') ||
    lower.includes('have no rights') ||
    lower.includes('kicked')
  ) {
    return `বটটির চ্যানেলে (${CHANNEL_USERNAME}) মিডিয়া পাঠানোর Admin অনুমতি নেই। অনুগ্রহ করে Bot-কে Post Messages ও Delete Messages পারমিশন দিন।`;
  }
  if (lower.includes('photo_invalid_dimensions') || lower.includes('image_process_failed')) {
    return 'ছবির সাইজ বা রেজোলিউশন Telegram-এ প্রসেস করা যায়নি।';
  }
  if (lower.includes('request entity too large') || lower.includes('file is too big')) {
    return 'ফাইলের সাইজ Telegram Bot API-এর অনুমোদিত সীমা অতিক্রম করেছে।';
  }
  return clean || 'Telegram API সংযোগে সমস্যা হয়েছে।';
}

async function isFirestoreAdmin(uid: string, bearerToken: string): Promise<boolean> {
  if (!uid) return false;
  const safeUid = encodeURIComponent(uid);
  const headers: Record<string, string> = bearerToken && !bearerToken.startsWith('sc_sess.')
    ? { Authorization: `Bearer ${bearerToken}` }
    : {};
  try {
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/adminUsers/${safeUid}`,
      { headers }
    );
    if (adminResp.ok) {
      const doc = (await adminResp.json().catch(() => null)) as any;
      if (doc?.fields) {
        const isActive = doc.fields.isActive?.booleanValue;
        const role = String(doc.fields.role?.stringValue || '').toLowerCase();
        if (isActive !== false && (!role || ['admin', 'superadmin', 'super-admin', 'super_admin', 'moderator'].includes(role))) {
          return true;
        }
      }
    }
  } catch {
    // ignore and check users doc
  }

  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers }
    );
    if (userResp.ok) {
      const doc = (await userResp.json().catch(() => null)) as any;
      const role = String(doc?.fields?.role?.stringValue || '').toLowerCase();
      const isAdmin = doc?.fields?.isAdmin?.booleanValue === true;
      if (isAdmin || ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(role)) {
        return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function firestoreFieldMatchesMedia(
  fields: Record<string, any> | undefined,
  uniqueMediaId: string,
  msgIdNum: number
): boolean {
  if (!fields || typeof fields !== 'object') return false;

  const inspectValue = (val: any): boolean => {
    if (!val || typeof val !== 'object') return false;
    if (uniqueMediaId && typeof val.stringValue === 'string' && val.stringValue === uniqueMediaId) {
      return true;
    }
    if (msgIdNum > 0) {
      if (val.integerValue !== undefined && Number(val.integerValue) === msgIdNum) return true;
      if (val.doubleValue !== undefined && Number(val.doubleValue) === msgIdNum) return true;
    }
    if (Array.isArray(val.arrayValue?.values)) {
      for (const item of val.arrayValue.values) {
        if (inspectValue(item)) return true;
      }
    }
    if (val.mapValue?.fields) {
      for (const subVal of Object.values(val.mapValue.fields)) {
        if (inspectValue(subVal)) return true;
      }
    }
    return false;
  };

  for (const fieldVal of Object.values(fields)) {
    if (inspectValue(fieldVal)) return true;
  }
  return false;
}

async function queryCollectionByOwner(
  collectionId: string,
  ownerField: string,
  uid: string,
  bearerToken: string
): Promise<Array<{ fields?: Record<string, any> }>> {
  try {
    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (bearerToken && !bearerToken.startsWith('sc_sess.')) {
      reqHeaders.Authorization = `Bearer ${bearerToken}`;
    }
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`,
      {
        method: 'POST',
        headers: reqHeaders,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: ownerField },
                op: 'EQUAL',
                value: { stringValue: uid },
              },
            },
            limit: 100,
          },
        }),
      }
    );
    if (!resp.ok) return [];
    const rows = (await resp.json().catch(() => [])) as Array<{ document?: { fields?: Record<string, any> } }>;
    return Array.isArray(rows) ? rows.map((r) => r.document || {}).filter((d) => Boolean(d.fields)) : [];
  } catch {
    return [];
  }
}

async function verifyFirestoreMediaOwnershipOrAdmin(
  uid: string,
  bearerToken: string,
  uniqueMediaId: string,
  msgIdNum: number
): Promise<boolean> {
  if (!uid || !bearerToken) return false;
  if (await isFirestoreAdmin(uid, bearerToken)) return true;

  // Check caller's own user profile document (profile/cover photo metadata)
  try {
    const safeUid = encodeURIComponent(uid);
    const reqHeaders: Record<string, string> = {};
    if (bearerToken && !bearerToken.startsWith('sc_sess.')) {
      reqHeaders.Authorization = `Bearer ${bearerToken}`;
    }
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers: reqHeaders }
    );
    if (userResp.ok) {
      const userDoc = (await userResp.json().catch(() => null)) as any;
      if (firestoreFieldMatchesMedia(userDoc?.fields, uniqueMediaId, msgIdNum)) {
        return true;
      }
    }
  } catch {}

  const [postsDocs, storiesDocs, shopDocs] = await Promise.all([
    queryCollectionByOwner('posts', 'authorId', uid, bearerToken),
    queryCollectionByOwner('stories', 'authorId', uid, bearerToken),
    queryCollectionByOwner('shopProducts', 'sellerUid', uid, bearerToken),
  ]);

  return [...postsDocs, ...storiesDocs, ...shopDocs].some((d) =>
    firestoreFieldMatchesMedia(d.fields, uniqueMediaId, msgIdNum)
  );
}

async function callTelegramApi(
  method: string,
  initFactory: () => Promise<RequestInit> | RequestInit,
  attempts = 3
): Promise<any> {
  const { botToken, apiBaseUrl } = getTelegramConfig();
  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN সার্ভার এনভায়রনমেন্টে সেট করা হয়নি।');
  }
  const url = `${apiBaseUrl}/bot${botToken}/${method}`;

  let lastError: any = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const init = await initFactory();
      const resp = await fetch(url, init);
      const data = (await resp.json().catch(() => null)) as any;

      if (resp.status === 429 && data?.parameters?.retry_after) {
        const waitSec = Math.min(30, Number(data.parameters.retry_after) || 2);
        await sleep(waitSec * 1000);
        continue;
      }

      if (resp.status >= 500 && i < attempts - 1) {
        await sleep(800 * (i + 1));
        continue;
      }

      if (!resp.ok || !data?.ok) {
        const desc = sanitizeTelegramText(data?.description || `Telegram API error (${resp.status})`);
        throw new Error(desc);
      }

      return data.result;
    } catch (err: any) {
      const sanitizedMsg = sanitizeTelegramText(err?.message || 'Telegram API request failed');
      lastError = new Error(sanitizedMsg);
      if (i < attempts - 1) {
        await sleep(700 * (i + 1));
        continue;
      }
    }
  }
  throw lastError || new Error('Telegram API request failed');
}

function extractTelegramFileInfo(msgResult: any, preferredType: 'image' | 'video' | 'audio'): {
  fileId: string;
  mimeType?: string;
  fileSize?: number;
  width?: number;
  height?: number;
  duration?: number;
} {
  if (msgResult?.video) {
    return {
      fileId: msgResult.video.file_id,
      mimeType: msgResult.video.mime_type,
      fileSize: msgResult.video.file_size,
      width: msgResult.video.width,
      height: msgResult.video.height,
      duration: msgResult.video.duration,
    };
  }
  if (msgResult?.audio) {
    return {
      fileId: msgResult.audio.file_id,
      mimeType: msgResult.audio.mime_type,
      fileSize: msgResult.audio.file_size,
      duration: msgResult.audio.duration,
    };
  }
  if (msgResult?.voice) {
    return {
      fileId: msgResult.voice.file_id,
      mimeType: msgResult.voice.mime_type || 'audio/ogg',
      fileSize: msgResult.voice.file_size,
      duration: msgResult.voice.duration,
    };
  }
  if (msgResult?.animation) {
    return {
      fileId: msgResult.animation.file_id,
      mimeType: msgResult.animation.mime_type,
      fileSize: msgResult.animation.file_size,
      width: msgResult.animation.width,
      height: msgResult.animation.height,
      duration: msgResult.animation.duration,
    };
  }
  if (msgResult?.document) {
    return {
      fileId: msgResult.document.file_id,
      mimeType: msgResult.document.mime_type,
      fileSize: msgResult.document.file_size,
    };
  }
  if (Array.isArray(msgResult?.photo) && msgResult.photo.length > 0) {
    const largest = msgResult.photo[msgResult.photo.length - 1];
    return {
      fileId: largest.file_id,
      mimeType: 'image/jpeg',
      fileSize: largest.file_size,
      width: largest.width,
      height: largest.height,
    };
  }
  throw new Error(`Telegram upload succeeded (${preferredType}) but returned no file_id`);
}

async function uploadFileToTelegramChannel(params: {
  filePath: string;
  originalName: string;
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio';
  fileSize: number;
  categoryKey: string;
  uid: string;
  username: string;
  uniqueMediaId: string;
  caption?: string;
  width?: number;
  height?: number;
  duration?: number;
  preserveOriginalQuality?: boolean;
}): Promise<MediaRecord> {
  const { channelId, maxUploadBytes } = getTelegramConfig();

  if (params.fileSize > maxUploadBytes) {
    const limitMb = Math.round(maxUploadBytes / (1024 * 1024));
    throw new Error(`ফাইলের সাইজ সর্বোচ্চ সীমা (${limitMb} MB) অতিক্রম করেছে।`);
  }

  const tgCaption = buildTelegramCaption({
    categoryKey: params.categoryKey,
    username: params.username,
    uid: params.uid,
    uniqueMediaId: params.uniqueMediaId,
    mediaType: params.mediaType,
    caption: params.caption,
  });

  // Choose Telegram Bot API method:
  // - Video: sendVideo (supports_streaming=true) for MP4/MOV/WEBM so it streams smoothly
  // - Audio: sendVoice for voice_notes in ogg/opus, sendAudio for mp3/m4a/etc, or sendDocument fallback for wav/webm
  // - Image: sendPhoto if <= 9.5MB and not preserving uncompressed PNG/WEBP or GIF; otherwise sendDocument
  let method = 'sendPhoto';
  let fieldName = 'photo';
  const useDocumentForImage =
    params.mediaType === 'image' &&
    (params.fileSize > 9.5 * 1024 * 1024 ||
      params.mimeType === 'image/gif' ||
      params.preserveOriginalQuality);

  if (params.mediaType === 'video') {
    method = 'sendVideo';
    fieldName = 'video';
  } else if (params.mediaType === 'audio') {
    if (params.categoryKey === 'voice_notes' && (params.mimeType.includes('ogg') || params.mimeType.includes('opus'))) {
      method = 'sendVoice';
      fieldName = 'voice';
    } else if (
      params.mimeType === 'audio/mpeg' ||
      params.mimeType === 'audio/mp4' ||
      params.mimeType === 'audio/m4a' ||
      params.mimeType === 'audio/x-m4a'
    ) {
      method = 'sendAudio';
      fieldName = 'audio';
    } else {
      // Preserve exact audio bytes (webm/opus, wav, aac, ogg) losslessly in Telegram channel
      method = 'sendDocument';
      fieldName = 'document';
    }
  } else if (useDocumentForImage) {
    method = 'sendDocument';
    fieldName = 'document';
  }

  const defaultExt = params.mediaType === 'video' ? 'mp4' : params.mediaType === 'audio' ? 'mp3' : 'jpg';
  const safeFilename = (params.originalName || `${params.uniqueMediaId}.${defaultExt}`)
    .replace(/[^\w.\-]/g, '_');

  const sendViaTelegram = async (targetMethod: string, targetField: string) =>
    callTelegramApi(targetMethod, async () => {
      const blob = await openAsBlob(params.filePath, { type: params.mimeType });
      const form = new FormData();
      form.append('chat_id', channelId);
      form.append('caption', tgCaption);
      form.append(targetField, blob, safeFilename);
      if (targetMethod === 'sendVideo') {
        form.append('supports_streaming', 'true');
        if (params.width && params.width > 0) form.append('width', String(Math.round(params.width)));
        if (params.height && params.height > 0) form.append('height', String(Math.round(params.height)));
        if (params.duration && params.duration > 0) form.append('duration', String(Math.round(params.duration)));
      } else if (targetMethod === 'sendAudio' || targetMethod === 'sendVoice') {
        if (params.duration && params.duration > 0) form.append('duration', String(Math.round(params.duration)));
        if (targetMethod === 'sendAudio' && params.caption) {
          form.append('title', params.caption.slice(0, 64));
        }
      }
      return {
        method: 'POST',
        body: form,
      };
    });

  let msgResult: any;
  try {
    msgResult = await sendViaTelegram(method, fieldName);
  } catch (err: any) {
    const rawMsg = String(err?.message || '');
    const lower = rawMsg.toLowerCase();
    const isAuthOrLimitError =
      lower.includes('unauthorized') ||
      lower.includes('chat not found') ||
      lower.includes('peer_id_invalid') ||
      lower.includes('not enough rights') ||
      lower.includes('need administrator rights') ||
      lower.includes('bot is not a member') ||
      lower.includes('have no rights') ||
      lower.includes('kicked') ||
      lower.includes('request entity too large') ||
      lower.includes('file is too big') ||
      lower.includes('telegram_bot_token');
    if (method !== 'sendDocument' && !isAuthOrLimitError) {
      try {
        msgResult = await sendViaTelegram('sendDocument', 'document');
      } catch (docErr: any) {
        throw new Error(translateTelegramError(docErr?.message || rawMsg));
      }
    } else {
      throw new Error(translateTelegramError(rawMsg));
    }
  }

  const fileInfo = extractTelegramFileInfo(msgResult, params.mediaType);
  const telegramMessageId = Number(msgResult.message_id);
  const telegramChatId = String(msgResult.chat?.id || channelId);
  const mediaUrl = `/api/media/stream/${encodeURIComponent(fileInfo.fileId)}?type=${params.mediaType}&mid=${encodeURIComponent(params.uniqueMediaId)}`;

  const record: MediaRecord = {
    uniqueMediaId: params.uniqueMediaId,
    ownerUid: params.uid,
    telegramFileId: fileInfo.fileId,
    telegramMessageId,
    telegramChatId,
    category: params.categoryKey,
    mediaType: params.mediaType,
    mimeType: fileInfo.mimeType || params.mimeType,
    fileSize: fileInfo.fileSize || params.fileSize,
    mediaUrl,
    createdAt: new Date().toISOString(),
  };

  mediaRegistry.set(record.uniqueMediaId, record);
  persistRegistry();

  return record;
}

// ============================================================================
// Multer Upload Middleware
// ============================================================================
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_TMP_DIR),
    filename: (_req, file, cb) => {
      const safeExt = path.extname(file.originalname || '').replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10);
      cb(null, `up_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: {
    fileSize: 2000 * 1024 * 1024, // Enforced precisely per Bot API config in handler
  },
});

const chunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // 12MB max per chunk
  },
});

// ============================================================================
// Express App Setup
// ============================================================================
const app = express();
app.use(express.json({ limit: '2mb' }));

// Mint upload session token for verified Firestore-registered Social City accounts
app.post('/api/auth/upload-token', async (req: Request, res: Response) => {
  try {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!uid || uid.startsWith('demo_user_') || uid.length > 128) {
      res.status(401).json({ error: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
      return;
    }
    const verified = await verifyFirestoreRegisteredUser(uid, email);
    if (!verified) {
      res.status(401).json({ error: 'আপনার অ্যাকাউন্ট যাচাই করা যায়নি। অনুগ্রহ করে পুনরায় লগইন করুন।' });
      return;
    }
    const token = signUploadSessionToken(uid, email);
    res.json({ ok: true, token });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Session verification failed' });
  }
});

// Health & Telegram Status (Zero secrets exposed)
app.get('/api/telegram/status', (_req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    configured: Boolean(cfg.botToken),
    channelId: cfg.channelId,
    channelUsername: CHANNEL_USERNAME,
    channelLink: CHANNEL_LINK,
    storageMode: cfg.isLocalBotApi ? 'local-bot-api' : 'telegram-cloud-bot-api',
    maxUploadBytes: cfg.maxUploadBytes,
    maxDownloadBytes: cfg.maxDownloadBytes,
  });
});

// Live Telegram Bot & Channel Permission Verification (Zero secrets exposed)
app.get('/api/telegram/verify', async (_req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  res.setHeader('Cache-Control', 'no-store');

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
    res.json({
      ...basePayload,
      errorDetail: 'সার্ভারে TELEGRAM_BOT_TOKEN সেট করা হয়নি। Deployment Secrets-এ বট টোকেন যুক্ত করুন।',
    });
    return;
  }

  try {
    const me = await callTelegramApi('getMe', () => ({ method: 'GET' }), 1);
    basePayload.botTokenValid = Boolean(me?.id);
    basePayload.botUsername = me?.username ? `@${me.username}` : undefined;

    try {
      const chat = await callTelegramApi(
        'getChat',
        () => ({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: cfg.channelId }),
        }),
        1
      );
      basePayload.channelReachable = Boolean(chat?.id);
      basePayload.channelTitle = chat?.title || undefined;

      if (me?.id) {
        const member = await callTelegramApi(
          'getChatMember',
          () => ({
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: cfg.channelId, user_id: me.id }),
          }),
          1
        );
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

    res.json(basePayload);
  } catch (err: any) {
    res.json({
      ...basePayload,
      errorDetail: translateTelegramError(err?.message || 'Bot token check failed'),
    });
  }
});

// Direct Multipart Media Upload to Telegram Channel
app.post('/api/media/upload', requireAuth, upload.single('file'), async (req: AuthedRequest, res: Response) => {
  const tempPath = req.file?.path;
  try {
    if (!req.file || !tempPath) {
      res.status(400).json({ error: 'কোনো মিডিয়া ফাইল পাওয়া যায়নি।' });
      return;
    }

    const uid = req.authUser!.uid;
    const body = req.body || {};
    const categoryKey = getSafeCategory(body.category);
    const requestedType =
      body.mediaType === 'video'
        ? 'video'
        : body.mediaType === 'audio'
        ? 'audio'
        : body.mediaType === 'image'
        ? 'image'
        : undefined;
    const resolved = resolveMimeAndType(req.file.mimetype, req.file.originalname, requestedType);

    if (!resolved.valid) {
      res.status(415).json({ error: `অসমর্থিত ফাইল ফরম্যাট (${req.file.mimetype})।` });
      return;
    }

    const cfg = getTelegramConfig();
    if (req.file.size > cfg.maxUploadBytes) {
      const limitMb = Math.round(cfg.maxUploadBytes / (1024 * 1024));
      res.status(413).json({ error: `ফাইলের সাইজ সর্বোচ্চ সীমা (${limitMb} MB) অতিক্রম করেছে।` });
      return;
    }

    const fileHash = await computeFileSha256(tempPath);
    const idempotencyKey = String(body.idempotencyKey || `${uid}:${categoryKey}:${fileHash}`);
    const existing = idempotencyCache.get(idempotencyKey);
    if (existing && existing.expiresAt > Date.now()) {
      res.json({ ok: true, deduplicated: true, ...existing.result });
      return;
    }

    const uniqueMediaId =
      typeof body.uniqueMediaId === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(body.uniqueMediaId)
        ? body.uniqueMediaId
        : `sc_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;

    const record = await uploadFileToTelegramChannel({
      filePath: tempPath,
      originalName: req.file.originalname,
      mimeType: resolved.mimeType,
      mediaType: resolved.mediaType,
      fileSize: req.file.size,
      categoryKey,
      uid,
      username: String(body.username || req.authUser?.email?.split('@')[0] || 'user'),
      uniqueMediaId,
      caption: typeof body.caption === 'string' ? body.caption : undefined,
      width: body.width ? Number(body.width) : undefined,
      height: body.height ? Number(body.height) : undefined,
      duration: body.duration ? Number(body.duration) : undefined,
      preserveOriginalQuality: body.preserveOriginalQuality === 'true',
    });

    idempotencyCache.set(idempotencyKey, {
      result: record,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });

    res.json({ ok: true, ...record });
  } catch (err: any) {
    console.error('Media upload error:', err?.message || err);
    res.status(500).json({ error: err?.message || 'মিডিয়া আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' });
  } finally {
    if (tempPath) {
      await fsp.unlink(tempPath).catch(() => {});
    }
  }
});

// ============================================================================
// Resumable / Chunked Upload Endpoints (For Large Videos & Unreliable Networks)
// ============================================================================
interface ChunkSession {
  uploadId: string;
  uid: string;
  username: string;
  fileName: string;
  mimeType: string;
  mediaType: 'image' | 'video' | 'audio';
  totalSize: number;
  totalChunks: number;
  categoryKey: string;
  uniqueMediaId: string;
  caption?: string;
  width?: number;
  height?: number;
  duration?: number;
  receivedChunks: Set<number>;
  dirPath: string;
  createdAt: number;
}

const chunkSessions = new Map<string, ChunkSession>();

app.post('/api/media/upload-init', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const uid = req.authUser!.uid;
    const {
      fileName = 'media.mp4',
      mimeType = 'video/mp4',
      totalSize = 0,
      totalChunks = 1,
      category = 'posts',
      mediaType,
      uniqueMediaId,
      username = 'user',
      caption,
      width,
      height,
      duration,
    } = req.body || {};

    const resolved = resolveMimeAndType(String(mimeType), String(fileName), mediaType);
    if (!resolved.valid) {
      res.status(415).json({ error: `অসমর্থিত ফাইল ফরম্যাট (${mimeType})।` });
      return;
    }

    const sizeNum = Number(totalSize);
    const chunksNum = Number(totalChunks);
    const cfg = getTelegramConfig();

    if (!Number.isFinite(sizeNum) || sizeNum <= 0 || sizeNum > cfg.maxUploadBytes) {
      const limitMb = Math.round(cfg.maxUploadBytes / (1024 * 1024));
      res.status(413).json({ error: `ফাইলের সাইজ অনুমোদিত সীমার (১ বাইট - ${limitMb} MB) মধ্যে হতে হবে।` });
      return;
    }
    if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 2000) {
      res.status(400).json({ error: 'Invalid chunk count' });
      return;
    }

    const uploadId = `chk_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const dirPath = path.join(CHUNK_TMP_DIR, uploadId);
    await fsp.mkdir(dirPath, { recursive: true });

    const safeMediaId =
      typeof uniqueMediaId === 'string' && /^[a-zA-Z0-9_-]{6,80}$/.test(uniqueMediaId)
        ? uniqueMediaId
        : `sc_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;

    const session: ChunkSession = {
      uploadId,
      uid,
      username: String(username),
      fileName: String(fileName),
      mimeType: resolved.mimeType,
      mediaType: resolved.mediaType,
      totalSize: sizeNum,
      totalChunks: chunksNum,
      categoryKey: getSafeCategory(category),
      uniqueMediaId: safeMediaId,
      caption: typeof caption === 'string' ? caption : undefined,
      width: width ? Number(width) : undefined,
      height: height ? Number(height) : undefined,
      duration: duration ? Number(duration) : undefined,
      receivedChunks: new Set<number>(),
      dirPath,
      createdAt: Date.now(),
    };

    chunkSessions.set(uploadId, session);
    res.json({ ok: true, uploadId, uniqueMediaId: safeMediaId });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Chunk upload initialization failed' });
  }
});

app.post('/api/media/upload-chunk', requireAuth, chunkUpload.single('chunk'), async (req: AuthedRequest, res: Response) => {
  try {
    const uid = req.authUser!.uid;
    const uploadId = String(req.body?.uploadId || '');
    const chunkIndex = Number(req.body?.chunkIndex);
    const session = chunkSessions.get(uploadId);

    if (!session || session.uid !== uid) {
      res.status(404).json({ error: 'Upload session not found or unauthorized' });
      return;
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      res.status(400).json({ error: 'Invalid chunk index' });
      return;
    }
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Missing chunk payload' });
      return;
    }

    const chunkPath = path.join(session.dirPath, `${chunkIndex}.part`);
    await fsp.writeFile(chunkPath, req.file.buffer);
    session.receivedChunks.add(chunkIndex);

    res.json({
      ok: true,
      chunkIndex,
      receivedCount: session.receivedChunks.size,
      totalChunks: session.totalChunks,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Chunk upload failed' });
  }
});

app.post('/api/media/upload-complete', requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.authUser!.uid;
  const uploadId = String(req.body?.uploadId || '');
  const session = chunkSessions.get(uploadId);

  if (!session || session.uid !== uid) {
    res.status(404).json({ error: 'Upload session not found or unauthorized' });
    return;
  }

  const assembledPath = path.join(UPLOAD_TMP_DIR, `assembled_${uploadId}_${crypto.randomBytes(4).toString('hex')}`);

  try {
    for (let i = 0; i < session.totalChunks; i++) {
      if (!session.receivedChunks.has(i)) {
        res.status(400).json({ error: `Chunk #${i} অনুপস্থিত। অনুগ্রহ করে রিট্রাই করুন।`, missingChunk: i });
        return;
      }
    }

    const writeStream = fs.createWriteStream(assembledPath);
    for (let i = 0; i < session.totalChunks; i++) {
      const partPath = path.join(session.dirPath, `${i}.part`);
      const buf = await fsp.readFile(partPath);
      await new Promise<void>((resolve, reject) => {
        if (!writeStream.write(buf)) {
          writeStream.once('drain', resolve);
          writeStream.once('error', reject);
        } else {
          resolve();
        }
      });
    }
    await new Promise<void>((resolve, reject) => {
      writeStream.end(() => resolve());
      writeStream.on('error', reject);
    });

    const stat = await fsp.stat(assembledPath);
    const record = await uploadFileToTelegramChannel({
      filePath: assembledPath,
      originalName: session.fileName,
      mimeType: session.mimeType,
      mediaType: session.mediaType,
      fileSize: stat.size,
      categoryKey: session.categoryKey,
      uid: session.uid,
      username: session.username,
      uniqueMediaId: session.uniqueMediaId,
      caption: session.caption,
      width: session.width,
      height: session.height,
      duration: session.duration,
      preserveOriginalQuality: req.body?.preserveOriginalQuality === true,
    });

    res.json({ ok: true, ...record });
  } catch (err: any) {
    console.error('Chunk assemble/upload error:', err?.message || err);
    res.status(500).json({ error: err?.message || 'ফাইল আপলোড সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।' });
  } finally {
    chunkSessions.delete(uploadId);
    await fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
    await fsp.unlink(assembledPath).catch(() => {});
  }
});

// ============================================================================
// Secure Media Streaming Proxy (Zero Token Exposure + HTTP Range Support)
// ============================================================================
async function resolveTelegramFilePath(fileId: string): Promise<{ filePath: string; fileSize?: number }> {
  const cached = filePathCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return { filePath: cached.filePath, fileSize: cached.fileSize };
  }

  const tgFile = await callTelegramApi('getFile', () => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: fileId }),
  }));

  if (!tgFile?.file_path) {
    throw new Error('Telegram did not return a downloadable file_path');
  }

  const entry = {
    filePath: String(tgFile.file_path),
    fileSize: tgFile.file_size ? Number(tgFile.file_size) : undefined,
    expiresAt: Date.now() + 45 * 60 * 1000,
  };
  filePathCache.set(fileId, entry);
  return { filePath: entry.filePath, fileSize: entry.fileSize };
}

app.get('/api/media/stream/:fileId', async (req: Request, res: Response) => {
  try {
    const fileId = String(req.params.fileId || '').trim();
    if (!/^[A-Za-z0-9_-]{8,256}$/.test(fileId)) {
      res.status(400).json({ error: 'Invalid media file identifier' });
      return;
    }

    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'Media storage bot token not configured' });
      return;
    }

    const resolved = await resolveTelegramFilePath(fileId);
    const upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;

    const upstreamHeaders: Record<string, string> = {};
    if (req.headers.range) {
      upstreamHeaders.Range = String(req.headers.range);
    }

    let upstreamResp = await fetch(upstreamUrl, { headers: upstreamHeaders });
    if (upstreamResp.status === 404) {
      filePathCache.delete(fileId);
      const refreshed = await resolveTelegramFilePath(fileId);
      const retryUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${refreshed.filePath.replace(/^\/+/, '')}`;
      upstreamResp = await fetch(retryUrl, { headers: upstreamHeaders });
    }

    if (!upstreamResp.ok && upstreamResp.status !== 206) {
      res.status(upstreamResp.status).json({ error: 'Media stream unavailable' });
      return;
    }

    const mid = typeof req.query.mid === 'string' ? req.query.mid.trim() : '';
    const registryMime = mid ? mediaRegistry.get(mid)?.mimeType : undefined;
    const queryType =
      req.query.type === 'video'
        ? 'video/mp4'
        : req.query.type === 'audio'
        ? 'audio/mpeg'
        : req.query.type === 'image'
        ? 'image/jpeg'
        : '';
    const guessedMime = guessMimeFromPath(resolved.filePath);
    const upstreamMime = upstreamResp.headers.get('content-type') || '';
    const rawFinalMime =
      registryMime && registryMime !== 'application/octet-stream'
        ? registryMime
        : upstreamMime && upstreamMime !== 'application/octet-stream'
        ? upstreamMime
        : guessedMime !== 'application/octet-stream'
        ? guessedMime
        : queryType || 'application/octet-stream';
    const finalMime =
      rawFinalMime.startsWith('image/') ||
      rawFinalMime.startsWith('video/') ||
      rawFinalMime.startsWith('audio/')
        ? rawFinalMime
        : queryType || 'application/octet-stream';

    res.status(upstreamResp.status);
    res.setHeader('Content-Type', finalMime);
    res.setHeader('Accept-Ranges', upstreamResp.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');

    const contentLength = upstreamResp.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstreamResp.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.query.download === '1') {
      const safeName = String(req.query.filename || path.basename(resolved.filePath) || 'social-city-media').replace(/[^\w.\-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }

    if (!upstreamResp.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstreamResp.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    console.error('Media stream error:', err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'মিডিয়া লোড করা যায়নি।' });
    }
  }
});

// ============================================================================
// Delete / Orphaned Upload Cleanup
// ============================================================================
app.post('/api/media/delete', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const uid = req.authUser!.uid;
    const bearerToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const { telegramMessageId, uniqueMediaId } = req.body || {};

    let msgIdNum = telegramMessageId ? Number(telegramMessageId) : 0;
    let chatId = getTelegramConfig().channelId;

    if (uniqueMediaId && mediaRegistry.has(String(uniqueMediaId))) {
      const rec = mediaRegistry.get(String(uniqueMediaId))!;
      if (rec.ownerUid !== uid) {
        const isAdmin = await isFirestoreAdmin(uid, bearerToken);
        if (!isAdmin) {
          res.status(403).json({ error: 'এই মিডিয়াটি ডিলিট করার অনুমতি আপনার নেই।' });
          return;
        }
      }
      msgIdNum = msgIdNum || rec.telegramMessageId;
      chatId = rec.telegramChatId || chatId;
      mediaRegistry.delete(String(uniqueMediaId));
      persistRegistry();
    } else if (msgIdNum || uniqueMediaId) {
      const authorized = await verifyFirestoreMediaOwnershipOrAdmin(
        uid,
        bearerToken,
        uniqueMediaId ? String(uniqueMediaId) : '',
        msgIdNum
      );
      if (!authorized) {
        res.status(403).json({ error: 'এই মিডিয়াটি ডিলিট করার অনুমতি আপনার নেই।' });
        return;
      }
      chatId = getTelegramConfig().channelId;
    }

    if (!msgIdNum || !Number.isInteger(msgIdNum)) {
      res.json({ ok: true, skipped: true, reason: 'No telegramMessageId provided' });
      return;
    }

    try {
      await callTelegramApi('deleteMessage', () => ({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: msgIdNum,
        }),
      }), 1);
      res.json({ ok: true, deleted: true, telegramMessageId: msgIdNum });
    } catch (tgErr: any) {
      // Telegram restricts bot deleting channel messages older than 48h or already deleted
      res.json({
        ok: true,
        deleted: false,
        warning: tgErr?.message || 'Telegram message cleanup skipped',
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to delete media' });
  }
});

// Cleanup stale temp chunks older than 2 hours periodically
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, session] of chunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      chunkSessions.delete(id);
      fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
    }
  }
}, 30 * 60 * 1000).unref();

// ============================================================================
// Frontend Vite Dev Middleware OR Production Static Serving
// ============================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const viteModule = await import('vite');
    const vite = await viteModule.createServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { maxAge: '7d' }));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    const cfg = getTelegramConfig();
    console.log(`[Social City] Server listening on http://${HOST}:${PORT}`);
    console.log(
      `[Social City] Telegram storage target: ${CHANNEL_USERNAME} (${cfg.channelId}) | Token configured: ${Boolean(cfg.botToken)}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Social City server:', err);
  process.exit(1);
});
