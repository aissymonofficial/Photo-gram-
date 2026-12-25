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
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const execFileAsync = promisify(execFile);
const FFMPEG_VIDEO_THREADS = String(Math.min(4, Math.max(2, os.cpus().length || 2)));
const HAS_NICE_BIN = fs.existsSync('/usr/bin/nice') || fs.existsSync('/bin/nice');

// Serialize heavy video transcodes (max 1 concurrent) so background uploads never starve live Reels/Feed streaming
let videoTranscodeTail: Promise<void> = Promise.resolve();
async function runVideoTranscodeExclusive<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const gate = new Promise<void>((res) => {
    release = res;
  });
  const prev = videoTranscodeTail;
  videoTranscodeTail = prev.then(() => gate, () => gate);
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'photo-a2213';
const DEFAULT_CHANNEL_ID = '-1006045397288';
const CHANNEL_USERNAME = '@aissocialcity';
const CHANNEL_LINK = 'https://t.me/aissocialcity';

const DATA_DIR = (process.env.DATA_DIR || '/tmp').trim().replace(/\/+$/, '') || '/tmp';
const UPLOAD_TMP_DIR = path.join(DATA_DIR, 'social-city-uploads');
const CHUNK_TMP_DIR = path.join(DATA_DIR, 'social-city-chunks');
const MEDIA_CACHE_DIR = path.join(DATA_DIR, 'social-city-media-cache');
const REGISTRY_FILE = path.join(DATA_DIR, 'social-city-media-registry.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
fs.mkdirSync(CHUNK_TMP_DIR, { recursive: true });
fs.mkdirSync(MEDIA_CACHE_DIR, { recursive: true });

function getTelegramConfig() {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
  const apiBaseUrl = (process.env.TELEGRAM_API_BASE_URL || 'https://api.telegram.org').trim().replace(/\/+$/, '');
  const isLocalBotApi = !apiBaseUrl.startsWith('https://api.telegram.org');
  // Public Telegram Bot API caps getFile downloads at 20MB; align upload cap unless using a Local Bot API server
  const maxUploadBytes = isLocalBotApi ? 2000 * 1024 * 1024 : 20 * 1024 * 1024;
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

const verifiedIdTokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser> {
  const nowMs = Date.now();
  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = verifiedIdTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > nowMs) {
    return cached.user;
  }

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
  const nowSec = Math.floor(nowMs / 1000);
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

  const verifiedUser: VerifiedUser = {
    uid: payload.sub,
    email: payload.email,
    isFirebaseToken: true,
  };
  const tokenExpMs = payload.exp * 1000;
  const cacheUntil = Math.min(tokenExpMs - 5000, nowMs + 5 * 60 * 1000);
  if (cacheUntil > nowMs) {
    if (verifiedIdTokenCache.size > 500) {
      const oldestKey = verifiedIdTokenCache.keys().next().value;
      if (oldestKey) verifiedIdTokenCache.delete(oldestKey);
    }
    verifiedIdTokenCache.set(tokenHash, { user: verifiedUser, expiresAt: cacheUntil });
  }
  return verifiedUser;
}

const SESSION_SECRET_RAW = (process.env.SESSION_SECRET || process.env.SESSION_HMAC_SECRET || '').trim();
const SESSION_HMAC_KEY: Buffer = SESSION_SECRET_RAW
  ? crypto.createHash('sha256').update(`social-city-upload-session:${SESSION_SECRET_RAW}`).digest()
  : crypto.randomBytes(32);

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

const bannedStatusCache = new Map<string, { banned: boolean; expiresAt: number }>();

async function isAccountBannedInFirestore(uid: string, bearerToken: string): Promise<boolean> {
  if (!uid || uid.length > 128) return false;
  const now = Date.now();
  const cached = bannedStatusCache.get(uid);
  if (cached && cached.expiresAt > now) {
    return cached.banned;
  }

  const safeUid = encodeURIComponent(uid);
  const headers: Record<string, string> =
    bearerToken && !bearerToken.startsWith('sc_sess.')
      ? { Authorization: `Bearer ${bearerToken}` }
      : {};
  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers, signal: AbortSignal.timeout(4000) }
    );
    if (userResp.ok) {
      const docData = (await userResp.json().catch(() => null)) as any;
      const status = String(docData?.fields?.accountStatus?.stringValue || 'active').toLowerCase();
      const banned = status === 'banned' || status === 'suspended';
      if (bannedStatusCache.size > 1000) {
        const oldest = bannedStatusCache.keys().next().value;
        if (oldest) bannedStatusCache.delete(oldest);
      }
      bannedStatusCache.set(uid, { banned, expiresAt: now + 60_000 });
      return banned;
    }
  } catch {}
  return false;
}

async function verifyFirestoreRegisteredUser(uid: string, email?: string, bearerToken?: string): Promise<boolean> {
  if (!uid || uid.length > 128) return false;
  const safeUid = encodeURIComponent(uid);
  const cleanEmail = (email || '').trim().toLowerCase();
  const headers: Record<string, string> =
    bearerToken && !bearerToken.startsWith('sc_sess.')
      ? { Authorization: `Bearer ${bearerToken}` }
      : {};

  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5000) }
    );
    if (userResp.ok) {
      const docData = (await userResp.json().catch(() => null)) as any;
      const status = String(docData?.fields?.accountStatus?.stringValue || 'active').toLowerCase();
      if (status === 'banned' || status === 'suspended') return false;
      return true;
    }
  } catch {}

  try {
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/adminUsers/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5000) }
    );
    if (adminResp.ok) return true;
  } catch {}

  if (cleanEmail) {
    try {
      const qResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          signal: AbortSignal.timeout(5000),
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
      const banned = await isAccountBannedInFirestore(sessUser.uid, '');
      if (banned) {
        res.status(403).json({ error: 'আপনার অ্যাকাউন্ট স্থগিত বা ব্যান করা হয়েছে।' });
        return;
      }
      req.authUser = sessUser;
      next();
      return;
    }
    res.status(401).json({ error: 'সেশন মেয়াদোত্তীর্ণ হয়েছে। আবার চেষ্টা করুন।' });
    return;
  }

  try {
    const fbUser = await verifyFirebaseIdToken(token);
    const banned = await isAccountBannedInFirestore(fbUser.uid, token);
    if (banned) {
      res.status(403).json({ error: 'আপনার অ্যাকাউন্ট স্থগিত বা ব্যান করা হয়েছে।' });
      return;
    }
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

function guessMimeFromPath(filePath: string, mediaTypeHint?: string): string {
  const ext = path.extname(filePath || '').toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.mp4' || ext === '.m4v') return mediaTypeHint === 'audio' ? 'audio/mp4' : 'video/mp4';
  if (ext === '.webm') return mediaTypeHint === 'audio' ? 'audio/webm' : 'video/webm';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg' || ext === '.oga') return 'audio/ogg';
  if (ext === '.opus') return 'audio/opus';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.aac') return 'audio/aac';
  if (ext === '.flac') return 'audio/flac';
  const lower = String(filePath || '').replace(/^\/+/, '').toLowerCase();
  if (lower.startsWith('photos/')) return 'image/jpeg';
  if (lower.startsWith('videos/') || lower.startsWith('animations/') || lower.startsWith('video_notes/')) {
    return 'video/mp4';
  }
  if (lower.startsWith('voice/')) return 'audio/ogg';
  if (lower.startsWith('music/') || lower.startsWith('audio/')) return 'audio/mpeg';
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
      { headers, signal: AbortSignal.timeout(5000) }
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
      { headers, signal: AbortSignal.timeout(5000) }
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
        signal: AbortSignal.timeout(5000),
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
      { headers: reqHeaders, signal: AbortSignal.timeout(5000) }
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
      const timeoutSignal = AbortSignal.timeout(method.startsWith('send') ? 120000 : 30000);
      const signal = init.signal
        ? (typeof AbortSignal.any === 'function'
            ? AbortSignal.any([init.signal, timeoutSignal])
            : init.signal)
        : timeoutSignal;
      const resp = await fetch(url, { ...init, signal });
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

interface ProbedVideoMeta {
  formatName: string;
  vCodec: string;
  aCodec: string;
  pixFmt?: string;
  profile?: string;
  width?: number;
  height?: number;
  duration?: number;
  fps?: number;
}

function parseFrameRate(raw?: string): number | undefined {
  if (!raw || raw === '0/0') return undefined;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const single = Number(raw);
  return Number.isFinite(single) && single > 0 ? single : undefined;
}

async function probeVideoFile(filePath: string): Promise<ProbedVideoMeta | null> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout || '{}') as any;
    const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
    const vStream = streams.find((s: any) => s?.codec_type === 'video');
    const aStream = streams.find((s: any) => s?.codec_type === 'audio');
    if (!vStream) return null;

    let width = Number(vStream.width) || undefined;
    let height = Number(vStream.height) || undefined;
    const rotTag = Number(vStream?.tags?.rotate ?? 0);
    const sideRotation = Array.isArray(vStream?.side_data_list)
      ? Number(vStream.side_data_list.find((d: any) => typeof d?.rotation === 'number')?.rotation ?? 0)
      : 0;
    const rotation = Math.abs(rotTag || sideRotation);
    if (width && height && (rotation === 90 || rotation === 270)) {
      const tmp = width;
      width = height;
      height = tmp;
    }

    const rawDur = Number(vStream?.duration ?? parsed?.format?.duration ?? 0);
    const duration = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur * 10) / 10 : undefined;
    const fps = parseFrameRate(vStream?.avg_frame_rate) || parseFrameRate(vStream?.r_frame_rate);

    return {
      formatName: String(parsed?.format?.format_name || '').toLowerCase(),
      vCodec: String(vStream.codec_name || '').toLowerCase(),
      aCodec: String(aStream?.codec_name || '').toLowerCase(),
      pixFmt: String(vStream.pix_fmt || '').toLowerCase() || undefined,
      profile: String(vStream.profile || '').toLowerCase() || undefined,
      width,
      height,
      duration,
      fps,
    };
  } catch {
    return null;
  }
}

async function mp4HasFaststart(filePath: string): Promise<boolean> {
  let fh: fsp.FileHandle | null = null;
  try {
    fh = await fsp.open(filePath, 'r');
    const st = await fh.stat();
    let offset = 0;
    const hdr = Buffer.alloc(16);
    let safetyBoxes = 0;

    while (offset + 8 <= st.size && safetyBoxes < 128) {
      safetyBoxes += 1;
      const { bytesRead } = await fh.read(hdr, 0, 16, offset);
      if (bytesRead < 8) break;

      const size32 = hdr.readUInt32BE(0);
      const boxType = hdr.toString('ascii', 4, 8);
      let boxSize = size32;
      if (size32 === 1) {
        if (bytesRead < 16) break;
        boxSize = Number(hdr.readBigUInt64BE(8));
      } else if (size32 === 0) {
        boxSize = st.size - offset;
      }

      if (boxType === 'moov') return true;
      if (boxType === 'mdat') return false;
      if (!Number.isFinite(boxSize) || boxSize < 8) break;
      offset += boxSize;
    }
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {});
  }
  return false;
}

function parseFfmpegTimeSec(line: string): number | null {
  const m = line.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

async function runFfmpeg(
  args: string[],
  timeoutMs = 180000,
  opts?: { durationSec?: number; onProgressRatio?: (ratio: number) => void }
): Promise<void> {
  const spawnCmd = HAS_NICE_BIN ? 'nice' : 'ffmpeg';
  const spawnArgs = HAS_NICE_BIN ? ['-n', '10', 'ffmpeg', ...args] : args;

  if (!opts?.onProgressRatio) {
    try {
      await execFileAsync(spawnCmd, spawnArgs, {
        timeout: timeoutMs,
        maxBuffer: 8 * 1024 * 1024,
      });
    } catch (err: any) {
      if (HAS_NICE_BIN && err?.code === 'ENOENT') {
        await execFileAsync('ffmpeg', args, {
          timeout: timeoutMs,
          maxBuffer: 8 * 1024 * 1024,
        });
        return;
      }
      throw err;
    }
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(spawnCmd, spawnArgs, { stdio: ['ignore', 'ignore', 'pipe'] });
    let finished = false;
    let errTail = '';

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        child.kill('SIGKILL');
      } catch {}
      reject(new Error('FFmpeg timed out'));
    }, timeoutMs);

    child.stderr?.on('data', (chunk: Buffer) => {
      const txt = chunk.toString('utf8');
      errTail = (errTail + txt).slice(-1200);
      if (opts.durationSec && opts.durationSec > 0) {
        const sec = parseFfmpegTimeSec(txt);
        if (sec !== null && Number.isFinite(sec)) {
          opts.onProgressRatio!(Math.min(1, Math.max(0, sec / opts.durationSec)));
        }
      }
    });

    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (code === 0) {
        opts.onProgressRatio!(1);
        resolve();
      } else {
        reject(new Error(errTail || `FFmpeg exited with code ${code}`));
      }
    });
  });
}

async function normalizeVideoForStreaming(params: {
  inputPath: string;
  mimeType: string;
  fileSize: number;
  maxUploadBytes: number;
  width?: number;
  height?: number;
  duration?: number;
  preserveOriginalQuality?: boolean;
  onProgress?: (pct: number, stage: string) => void;
}): Promise<{
  uploadPath: string;
  tempOutputPath: string | null;
  mimeType: string;
  fileSize: number;
  width?: number;
  height?: number;
  duration?: number;
}> {
  const targetMaxBytes = Math.max(1024 * 1024, params.maxUploadBytes - 512 * 1024);
  const probed = await probeVideoFile(params.inputPath);
  const vCodec = probed?.vCodec || '';
  const aCodec = probed?.aCodec || '';
  const dur = probed?.duration || params.duration;

  const isMp4Container =
    probed?.formatName?.includes('mp4') ||
    probed?.formatName?.includes('m4v') ||
    params.mimeType === 'video/mp4';
  const isRemuxSafeContainer =
    isMp4Container ||
    Boolean(probed?.formatName?.includes('mov')) ||
    Boolean(probed?.formatName?.includes('matroska')) ||
    Boolean(probed?.formatName?.includes('webm'));
  const isBrowserSafePixFmt =
    !probed?.pixFmt || probed.pixFmt === 'yuv420p' || probed.pixFmt === 'yuvj420p';
  const isBrowserSafeH264 =
    vCodec === 'h264' && isBrowserSafePixFmt && !(probed?.profile || '').includes('high 10');
  const isBrowserSafeAudio = !aCodec || aCodec === 'aac' || aCodec === 'mp3';

  const estimatedBytesPerSec = dur && dur > 0 ? params.fileSize / dur : 0;
  // Pass-through or faststart-remux ANY 8-bit yuv420p H.264 video under Telegram's limit up to 1080p
  // (up to ~20.8 Mbps), avoiding slow software libx264 re-encoding on standard phone videos.
  const isAlreadyEfficientBitrate =
    (estimatedBytesPerSec > 0 ? estimatedBytesPerSec <= 2600 * 1024 : true) &&
    Math.max(probed?.width || 0, probed?.height || 0) <= 1920 &&
    Math.min(probed?.width || 0, probed?.height || 0) <= 1088;

  // Tier 1 (0ms) & Tier 2 (<1s stream-copy remux): video + audio are already browser-safe
  if (
    isRemuxSafeContainer &&
    isBrowserSafeH264 &&
    isBrowserSafeAudio &&
    params.fileSize <= targetMaxBytes &&
    isAlreadyEfficientBitrate
  ) {
    if (isMp4Container) {
      const alreadyFaststart = await mp4HasFaststart(params.inputPath);
      if (alreadyFaststart) {
        return {
          uploadPath: params.inputPath,
          tempOutputPath: null,
          mimeType: 'video/mp4',
          fileSize: params.fileSize,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur,
        };
      }
    }

    params.onProgress?.(93, 'ফাস্ট-স্টার্ট প্রস্তুত হচ্ছে...');
    const remuxPath = path.join(
      UPLOAD_TMP_DIR,
      `norm_remux_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`
    );
    try {
      await runFfmpeg([
        '-y',
        '-i',
        params.inputPath,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0?',
        '-sn',
        '-dn',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        '-f',
        'mp4',
        remuxPath,
      ]);
      const remuxStat = await fsp.stat(remuxPath);
      if (remuxStat.size > 0 && remuxStat.size <= params.maxUploadBytes) {
        return {
          uploadPath: remuxPath,
          tempOutputPath: remuxPath,
          mimeType: 'video/mp4',
          fileSize: remuxStat.size,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur,
        };
      }
      await fsp.unlink(remuxPath).catch(() => {});
    } catch {
      await fsp.unlink(remuxPath).catch(() => {});
    }
  }

  // Tier 3 (~1s): H.264 video is already browser-safe & within size, only audio needs AAC transcoding (e.g. WebM H264+Opus or PCM/AC3)
  if (
    isRemuxSafeContainer &&
    isBrowserSafeH264 &&
    !isBrowserSafeAudio &&
    params.fileSize <= targetMaxBytes &&
    isAlreadyEfficientBitrate
  ) {
    params.onProgress?.(92, 'অডিও অপটিমাইজ হচ্ছে...');
    const audioFixPath = path.join(
      UPLOAD_TMP_DIR,
      `norm_acopy_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`
    );
    try {
      await runFfmpeg(
        [
          '-y',
          '-i',
          params.inputPath,
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-sn',
          '-dn',
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-ac',
          '2',
          '-ar',
          '44100',
          '-movflags',
          '+faststart',
          '-f',
          'mp4',
          audioFixPath,
        ],
        60000
      );
      const fixStat = await fsp.stat(audioFixPath);
      if (fixStat.size > 0 && fixStat.size <= params.maxUploadBytes) {
        return {
          uploadPath: audioFixPath,
          tempOutputPath: audioFixPath,
          mimeType: 'video/mp4',
          fileSize: fixStat.size,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur,
        };
      }
      await fsp.unlink(audioFixPath).catch(() => {});
    } catch {
      await fsp.unlink(audioFixPath).catch(() => {});
    }
  }

  const transcodePath = path.join(
    UPLOAD_TMP_DIR,
    `norm_h264_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`
  );

  // Calculate bitrate budget upfront so videos finish in ONE single ultrafast multi-threaded pass
  const safeDur = dur && dur > 0 ? Math.max(1, dur) : undefined;
  const preliminaryTotalKbps = safeDur
    ? Math.floor((targetMaxBytes * 8 * 0.85) / safeDur / 1000)
    : undefined;
  const audioKbps = aCodec ? (preliminaryTotalKbps && preliminaryTotalKbps < 650 ? 64 : 96) : 0;
  const budgetVideoKbps = preliminaryTotalKbps
    ? Math.max(180, preliminaryTotalKbps - audioKbps)
    : undefined;

  const capVideoKbps = params.preserveOriginalQuality ? 2100 : 1350;
  const useConstrainedBitrate = Boolean(budgetVideoKbps && budgetVideoKbps < capVideoKbps);

  // Orientation-aware scaling (supports both 9:16 portrait Reels and 16:9 landscape videos cleanly)
  const shortSideMax =
    budgetVideoKbps && budgetVideoKbps < 520
      ? 480
      : params.preserveOriginalQuality && (!budgetVideoKbps || budgetVideoKbps >= 950)
      ? 1080
      : 720;
  const longSideMax = shortSideMax === 1080 ? 1920 : shortSideMax === 720 ? 1280 : 854;
  const targetCapFps = budgetVideoKbps && budgetVideoKbps < 520 ? 24 : 30;
  const needsFpsCap = Boolean(probed?.fps && probed.fps > targetCapFps + 2);

  const pW = probed?.width || 0;
  const pH = probed?.height || 0;
  const maxBoxW = pW >= pH ? longSideMax : shortSideMax;
  const maxBoxH = pW >= pH ? shortSideMax : longSideMax;
  const alreadyFitsEvenDimensions =
    pW > 0 &&
    pH > 0 &&
    pW <= maxBoxW &&
    pH <= maxBoxH &&
    pW % 2 === 0 &&
    pH % 2 === 0;
  const baseScale = `scale='if(gte(iw,ih),min(${longSideMax},iw),min(${shortSideMax},iw))':'if(gte(iw,ih),min(${shortSideMax},ih),min(${longSideMax},ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
  const vfChain = [
    ...(alreadyFitsEvenDimensions ? [] : [baseScale]),
    ...(needsFpsCap ? [`fps=${targetCapFps}`] : []),
  ].join(',');

  const ffmpegTimeoutMs = Math.min(600000, Math.max(240000, Math.round((safeDur || 60) * 5000)));

  try {
    return await runVideoTranscodeExclusive(async () => {
      params.onProgress?.(91, 'ভিডিও অপটিমাইজ হচ্ছে...');
      const rateControlArgs = useConstrainedBitrate
        ? [
            '-b:v',
            `${budgetVideoKbps}k`,
            '-maxrate',
            `${Math.round(budgetVideoKbps! * 1.2)}k`,
            '-bufsize',
            `${budgetVideoKbps! * 2}k`,
          ]
        : [
            '-crf',
            params.preserveOriginalQuality ? '22' : '24',
            '-maxrate',
            params.preserveOriginalQuality ? '2100k' : '1350k',
            '-bufsize',
            params.preserveOriginalQuality ? '4200k' : '2700k',
          ];

      await runFfmpeg(
        [
          '-y',
          '-i',
          params.inputPath,
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-sn',
          '-dn',
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-threads',
          FFMPEG_VIDEO_THREADS,
          ...rateControlArgs,
          '-g',
          '24',
          '-keyint_min',
          '12',
          '-sc_threshold',
          '0',
          '-profile:v',
          'main',
          '-level',
          '4.0',
          '-pix_fmt',
          'yuv420p',
          ...(vfChain ? ['-vf', vfChain] : []),
          '-c:a',
          'aac',
          '-b:a',
          `${audioKbps || 96}k`,
          '-ac',
          audioKbps === 64 ? '1' : '2',
          '-ar',
          '44100',
          '-movflags',
          '+faststart',
          '-f',
          'mp4',
          transcodePath,
        ],
        ffmpegTimeoutMs,
        safeDur
          ? {
              durationSec: safeDur,
              onProgressRatio: (ratio) => {
                params.onProgress?.(91 + Math.round(ratio * 4), 'ভিডিও অপটিমাইজ হচ্ছে...');
              },
            }
          : undefined
      );

      let outStat = await fsp.stat(transcodePath);

      // Emergency size-fit fallback when metadata duration was missing/inaccurate and output exceeded cap
      if (outStat.size > targetMaxBytes) {
        const probedOut = await probeVideoFile(transcodePath);
        const exactDur = Math.max(1, probedOut?.duration || dur || 30);
        const tightTotalKbps = Math.floor((targetMaxBytes * 8 * 0.82) / exactDur / 1000);
        const tightAudioKbps = aCodec ? (tightTotalKbps < 320 ? 48 : tightTotalKbps < 650 ? 64 : 96) : 0;
        const tightVideoKbps = Math.max(85, tightTotalKbps - tightAudioKbps);
        const tightScale =
          tightVideoKbps < 260
            ? "scale='if(gte(iw,ih),min(640,iw),min(360,iw))':'if(gte(iw,ih),min(360,ih),min(640,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=20"
            : tightVideoKbps < 520
            ? "scale='if(gte(iw,ih),min(854,iw),min(480,iw))':'if(gte(iw,ih),min(480,ih),min(854,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=24"
            : tightVideoKbps < 900
            ? "scale='if(gte(iw,ih),min(1280,iw),min(720,iw))':'if(gte(iw,ih),min(720,ih),min(1280,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30"
            : baseScale;

        params.onProgress?.(94, 'ফাইল সাইজ সমন্বয় হচ্ছে...');
        const tightPath = path.join(
          UPLOAD_TMP_DIR,
          `norm_fit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp4`
        );
        await runFfmpeg(
          [
            '-y',
            '-i',
            params.inputPath,
            '-map',
            '0:v:0',
            '-map',
            '0:a:0?',
            '-sn',
            '-dn',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-threads',
            FFMPEG_VIDEO_THREADS,
            '-b:v',
            `${tightVideoKbps}k`,
            '-maxrate',
            `${Math.round(tightVideoKbps * 1.12)}k`,
            '-bufsize',
            `${tightVideoKbps * 2}k`,
            '-g',
            '24',
            '-keyint_min',
            '12',
            '-sc_threshold',
            '0',
            '-profile:v',
            'main',
            '-level',
            '4.0',
            '-pix_fmt',
            'yuv420p',
            '-vf',
            tightScale,
            '-c:a',
            'aac',
            '-b:a',
            `${tightAudioKbps || 64}k`,
            '-ac',
            tightAudioKbps <= 64 ? '1' : '2',
            '-ar',
            '44100',
            '-movflags',
            '+faststart',
            '-f',
            'mp4',
            tightPath,
          ],
          ffmpegTimeoutMs,
          {
            durationSec: exactDur,
            onProgressRatio: (ratio) => {
              params.onProgress?.(94 + Math.round(ratio * 2), 'ফাইল সাইজ সমন্বয় হচ্ছে...');
            },
          }
        );
        await fsp.unlink(transcodePath).catch(() => {});
        await fsp.rename(tightPath, transcodePath);
        outStat = await fsp.stat(transcodePath);
      }

      if (outStat.size > 0) {
        const finalProbe = await probeVideoFile(transcodePath);
        return {
          uploadPath: transcodePath,
          tempOutputPath: transcodePath,
          mimeType: 'video/mp4',
          fileSize: outStat.size,
          width: finalProbe?.width || probed?.width || params.width,
          height: finalProbe?.height || probed?.height || params.height,
          duration: finalProbe?.duration || dur,
        };
      }
      await fsp.unlink(transcodePath).catch(() => {});
      return {
        uploadPath: params.inputPath,
        tempOutputPath: null,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        width: probed?.width || params.width,
        height: probed?.height || params.height,
        duration: dur,
      };
    });
  } catch (ffmpegErr: any) {
    console.warn('Video normalization skipped, using original file:', ffmpegErr?.message || ffmpegErr);
    await fsp.unlink(transcodePath).catch(() => {});
  }

  return {
    uploadPath: params.inputPath,
    tempOutputPath: null,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    width: probed?.width || params.width,
    height: probed?.height || params.height,
    duration: dur,
  };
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
  onProgress?: (pct: number, stage: string) => void;
}): Promise<MediaRecord> {
  const { channelId, maxUploadBytes } = getTelegramConfig();

  let effectivePath = params.filePath;
  let tempNormalizedPath: string | null = null;
  let effectiveMime = params.mimeType;
  let effectiveSize = params.fileSize;
  let effectiveWidth = params.width;
  let effectiveHeight = params.height;
  let effectiveDuration = params.duration;
  let effectiveOriginalName = params.originalName;

  try {
    if (params.mediaType === 'video') {
      const normalized = await normalizeVideoForStreaming({
        inputPath: params.filePath,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        maxUploadBytes,
        width: params.width,
        height: params.height,
        duration: params.duration,
        preserveOriginalQuality: params.preserveOriginalQuality,
        onProgress: params.onProgress,
      });
      effectivePath = normalized.uploadPath;
      tempNormalizedPath = normalized.tempOutputPath;
      effectiveMime = normalized.mimeType;
      effectiveSize = normalized.fileSize;
      effectiveWidth = normalized.width;
      effectiveHeight = normalized.height;
      effectiveDuration = normalized.duration;
      if (effectiveMime === 'video/mp4') {
        const base = path.basename(effectiveOriginalName || params.uniqueMediaId, path.extname(effectiveOriginalName || ''));
        effectiveOriginalName = `${base || params.uniqueMediaId}.mp4`;
      }
    } else if (params.mediaType === 'audio') {
      const lowerMime = (effectiveMime || '').toLowerCase();
      const isVoiceCapture =
        params.categoryKey === 'voice_notes' ||
        lowerMime.includes('webm') ||
        lowerMime.includes('ogg') ||
        lowerMime.includes('wav') ||
        lowerMime.includes('opus');
      const needsUniversalMp3 =
        isVoiceCapture ||
        (lowerMime !== 'audio/mpeg' &&
          lowerMime !== 'audio/mp3' &&
          lowerMime !== 'audio/mp4' &&
          lowerMime !== 'audio/m4a' &&
          lowerMime !== 'audio/x-m4a');
      if (needsUniversalMp3) {
        const mp3Path = path.join(
          UPLOAD_TMP_DIR,
          `norm_aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.mp3`
        );
        try {
          await runFfmpeg([
            '-y',
            '-i',
            params.filePath,
            '-vn',
            '-af',
            'highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '128k',
            '-ar',
            '44100',
            '-ac',
            '1',
            mp3Path,
          ], 45000);
        } catch {
          // Fallback without loudnorm for ultra-short (<0.4s) or edge-case clips
          await runFfmpeg([
            '-y',
            '-i',
            params.filePath,
            '-vn',
            '-af',
            'volume=1.5',
            '-c:a',
            'libmp3lame',
            '-b:a',
            '128k',
            '-ar',
            '44100',
            '-ac',
            '1',
            mp3Path,
          ], 45000).catch(() => {});
        }
        try {
          const mp3Stat = await fsp.stat(mp3Path);
          if (mp3Stat.size > 0 && mp3Stat.size <= maxUploadBytes) {
            effectivePath = mp3Path;
            tempNormalizedPath = mp3Path;
            effectiveMime = 'audio/mpeg';
            effectiveSize = mp3Stat.size;
            const base = path.basename(effectiveOriginalName || params.uniqueMediaId, path.extname(effectiveOriginalName || ''));
            effectiveOriginalName = `${base || params.uniqueMediaId}.mp3`;
          } else {
            await fsp.unlink(mp3Path).catch(() => {});
          }
        } catch {
          await fsp.unlink(mp3Path).catch(() => {});
        }
      }
    }

    if (effectiveSize > maxUploadBytes) {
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
    (effectiveSize > 9.5 * 1024 * 1024 ||
      effectiveMime === 'image/gif' ||
      params.preserveOriginalQuality);

  if (params.mediaType === 'video') {
    method = 'sendVideo';
    fieldName = 'video';
  } else if (params.mediaType === 'audio') {
    if (
      effectiveMime === 'audio/mpeg' ||
      effectiveMime === 'audio/mp3' ||
      effectiveMime === 'audio/mp4' ||
      effectiveMime === 'audio/m4a' ||
      effectiveMime === 'audio/x-m4a'
    ) {
      method = 'sendAudio';
      fieldName = 'audio';
    } else if (params.categoryKey === 'voice_notes' && (effectiveMime.includes('ogg') || effectiveMime.includes('opus'))) {
      method = 'sendVoice';
      fieldName = 'voice';
    } else {
      // Preserve raw bytes fallback if ffmpeg wasn't able to transcode
      method = 'sendDocument';
      fieldName = 'document';
    }
  } else if (useDocumentForImage) {
    method = 'sendDocument';
    fieldName = 'document';
  }

  const defaultExt = params.mediaType === 'video' ? 'mp4' : params.mediaType === 'audio' ? 'mp3' : 'jpg';
  const safeFilename = (effectiveOriginalName || `${params.uniqueMediaId}.${defaultExt}`)
    .replace(/[^\w.\-]/g, '_');

  const sendViaTelegram = async (targetMethod: string, targetField: string) =>
    callTelegramApi(targetMethod, async () => {
      const blob = await openAsBlob(effectivePath, { type: effectiveMime });
      const form = new FormData();
      form.append('chat_id', channelId);
      form.append('caption', tgCaption);
      form.append(targetField, blob, safeFilename);
      if (targetMethod === 'sendVideo') {
        form.append('supports_streaming', 'true');
        if (effectiveWidth && effectiveWidth > 0) form.append('width', String(Math.round(effectiveWidth)));
        if (effectiveHeight && effectiveHeight > 0) form.append('height', String(Math.round(effectiveHeight)));
        if (effectiveDuration && effectiveDuration > 0) form.append('duration', String(Math.round(effectiveDuration)));
      } else if (targetMethod === 'sendAudio' || targetMethod === 'sendVoice') {
        if (effectiveDuration && effectiveDuration > 0) form.append('duration', String(Math.round(effectiveDuration)));
        if (targetMethod === 'sendAudio' && params.caption) {
          form.append('title', params.caption.slice(0, 64));
        }
      }
      return {
        method: 'POST',
        body: form,
      };
    });

  params.onProgress?.(96, 'প্রসেসিং...');
  let uploadTick = 96;
  const uploadHeartbeat = setInterval(() => {
    uploadTick = Math.min(98, uploadTick + 1);
    params.onProgress?.(uploadTick, 'আপলোড সম্পন্ন হচ্ছে...');
  }, 1200);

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
  } finally {
    clearInterval(uploadHeartbeat);
  }

  const fileInfo = extractTelegramFileInfo(msgResult, params.mediaType);
  const telegramMessageId = Number(msgResult.message_id);
  const telegramChatId = String(msgResult.chat?.id || channelId);
  const mediaUrl = `/api/media/stream/${encodeURIComponent(fileInfo.fileId)}?type=${params.mediaType}&mid=${encodeURIComponent(params.uniqueMediaId)}`;
  const finalMime =
    params.mediaType === 'video' && effectiveMime === 'video/mp4'
      ? 'video/mp4'
      : fileInfo.mimeType || effectiveMime;
  const finalSize = fileInfo.fileSize || effectiveSize;

  // Immediately warm local LRU disk cache with uploaded bytes so playback starts in <2ms without re-fetching from Telegram
  await seedMediaCacheFromLocalFile({
    fileId: fileInfo.fileId,
    sourcePath: effectivePath,
    filePath: safeFilename,
    mimeType: finalMime,
    size: effectiveSize,
  });

  const record: MediaRecord = {
    uniqueMediaId: params.uniqueMediaId,
    ownerUid: params.uid,
    telegramFileId: fileInfo.fileId,
    telegramMessageId,
    telegramChatId,
    category: params.categoryKey,
    mediaType: params.mediaType,
    mimeType: finalMime,
    fileSize: finalSize,
    mediaUrl,
    createdAt: new Date().toISOString(),
  };

  mediaRegistry.set(record.uniqueMediaId, record);
  persistRegistry();

  return record;
  } finally {
    if (tempNormalizedPath) {
      await fsp.unlink(tempNormalizedPath).catch(() => {});
    }
  }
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
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  // Allow cross-origin video/image/audio playback from Netlify, Vercel, Cloudflare Pages, APK WebView, or custom domains
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  const allowedOriginsRaw = (process.env.ALLOWED_ORIGINS || '').trim();
  const reqOrigin = String(req.headers.origin || '').trim();
  if (allowedOriginsRaw && allowedOriginsRaw !== '*') {
    const allowList = allowedOriginsRaw
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    if (reqOrigin && allowList.includes(reqOrigin.replace(/\/+$/, ''))) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, Range, X-Upload-Session, X-Chunk-Index, X-Idempotency-Key, Cache-Control, Accept, X-Requested-With'
  );
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Accept-Ranges, Content-Range, Content-Length, Content-Type, Content-Disposition, X-Media-Cache'
  );
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: '2mb' }));

// Health check endpoint for Cloud Run, Render, Railway, Fly.io, Docker, and uptime monitors
app.get('/api/health', (_req: Request, res: Response) => {
  const cfg = getTelegramConfig();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    service: 'social-city',
    uptimeSec: Math.floor(process.uptime()),
    nodeVersion: process.version,
    firebaseProjectId: FIREBASE_PROJECT_ID,
    telegramConfigured: Boolean(cfg.botToken),
    channelId: cfg.channelId,
    dataDir: DATA_DIR,
    env: process.env.NODE_ENV || 'development',
  });
});

// Lightweight in-memory rate limiter for auth & media mutation endpoints
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
function createRateLimiter(bucketPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const entry = rateLimitBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({ error: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' });
      return;
    }
    entry.count += 1;
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateLimitBuckets.entries()) {
    if (v.resetAt <= now) rateLimitBuckets.delete(k);
  }
}, 5 * 60 * 1000).unref();

const authTokenLimiter = createRateLimiter('auth_token', 30, 60_000);
const mediaMutationLimiter = createRateLimiter('media_mut', 120, 60_000);
const chunkUploadLimiter = createRateLimiter('media_chunk', 600, 60_000);
const verifyLimiter = createRateLimiter('tg_verify', 15, 60_000);

// Mint upload session token ONLY after verifying a real Firebase RS256 ID token
app.post('/api/auth/upload-token', authTokenLimiter, async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'অবৈধ অথরাইজেশন হেডার। অনুগ্রহ করে প্রথমে লগইন করুন।' });
      return;
    }
    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken || idToken.startsWith('sc_sess.')) {
      res.status(401).json({ error: 'মূল Firebase লগইন টোকেন প্রয়োজন।' });
      return;
    }

    const fbUser = await verifyFirebaseIdToken(idToken);
    if (!fbUser?.uid || fbUser.uid.startsWith('demo_user_')) {
      res.status(401).json({ error: 'অবৈধ ইউজার সেশন।' });
      return;
    }

    const registered = await verifyFirestoreRegisteredUser(fbUser.uid, fbUser.email, idToken);
    if (!registered) {
      res.status(403).json({ error: 'আপনার অ্যাকাউন্ট যাচাই করা যায়নি বা স্থগিত করা হয়েছে।' });
      return;
    }

    const token = signUploadSessionToken(fbUser.uid, fbUser.email);
    res.json({ ok: true, token, uid: fbUser.uid });
  } catch {
    res.status(401).json({ error: 'Session verification failed' });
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
    chunkedUploadEnabled: true,
    chunkPartBytes: CHUNK_PART_BYTES_SERVER,
    directUploadMaxBytes: cfg.isLocalBotApi ? cfg.maxUploadBytes : DIRECT_UPLOAD_SAFE_MAX_BYTES_SERVER,
    maxUploadBytes: Math.max(cfg.maxUploadBytes, MAX_CHUNKED_TOTAL_BYTES_SERVER),
    maxDownloadBytes: Math.max(cfg.maxDownloadBytes, MAX_CHUNKED_TOTAL_BYTES_SERVER),
  });
});

// Live Telegram Bot & Channel Permission Verification (Zero secrets exposed)
app.get('/api/telegram/verify', verifyLimiter, async (_req: Request, res: Response) => {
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
app.post('/api/media/upload', mediaMutationLimiter, requireAuth, upload.single('file'), async (req: AuthedRequest, res: Response) => {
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
    const maxRawIntakeBytes =
      resolved.mediaType === 'video' ? Math.max(cfg.maxUploadBytes, 500 * 1024 * 1024) : cfg.maxUploadBytes;
    if (req.file.size > maxRawIntakeBytes) {
      const limitMb = Math.round(maxRawIntakeBytes / (1024 * 1024));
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

const CHUNK_PART_BYTES_SERVER = 8 * 1024 * 1024;
const DIRECT_UPLOAD_SAFE_MAX_BYTES_SERVER = 19 * 1024 * 1024;
const MAX_CHUNKED_PART_BYTES_SERVER = 18 * 1024 * 1024;
const MAX_CHUNKED_TOTAL_BYTES_SERVER = 2 * 1024 * 1024 * 1024;
const MAX_CHUNKED_PARTS_SERVER = 512;

interface ServerChunkManifestPart {
  i: number;
  fid: string;
  mid: number;
  s: number;
}

interface ServerChunkedMediaManifest {
  v: 1;
  type: 'chunked-telegram-media';
  uniqueMediaId: string;
  mediaType: 'image' | 'video' | 'audio';
  mimeType: string;
  fileName: string;
  totalSize: number;
  chunkSize: number;
  parts: ServerChunkManifestPart[];
}

const serverManifestCache = new Map<string, { expiresAt: number; manifest: ServerChunkedMediaManifest }>();
const partUploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CHUNKED_PART_BYTES_SERVER },
});

function validateServerChunkedManifest(raw: unknown): ServerChunkedMediaManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Partial<ServerChunkedMediaManifest>;
  if (m.v !== 1 || m.type !== 'chunked-telegram-media') return null;
  if (!Array.isArray(m.parts) || m.parts.length === 0 || m.parts.length > MAX_CHUNKED_PARTS_SERVER) return null;
  const totalSize = Number(m.totalSize || 0);
  if (!Number.isSafeInteger(totalSize) || totalSize <= 0 || totalSize > MAX_CHUNKED_TOTAL_BYTES_SERVER) return null;

  const sorted = [...m.parts].sort((a, b) => Number(a?.i) - Number(b?.i));
  let sum = 0;
  const parts: ServerChunkManifestPart[] = [];
  for (let idx = 0; idx < sorted.length; idx++) {
    const p = sorted[idx];
    if (!p || Number(p.i) !== idx) return null;
    const fid = String(p.fid || '').trim();
    const mid = Number(p.mid || 0);
    const s = Number(p.s || 0);
    if (!/^[A-Za-z0-9_-]{8,256}$/.test(fid)) return null;
    if (!Number.isInteger(mid) || mid <= 0) return null;
    if (!Number.isSafeInteger(s) || s <= 0 || s > MAX_CHUNKED_PART_BYTES_SERVER + 1024 * 1024) return null;
    sum += s;
    parts.push({ i: idx, fid, mid, s });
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
    fileName: String(m.fileName || 'media.mp4'),
    totalSize,
    chunkSize: Number(m.chunkSize) > 0 ? Number(m.chunkSize) : CHUNK_PART_BYTES_SERVER,
    parts,
  };
}

async function loadServerChunkedManifest(
  fileId: string,
  preResolved?: { filePath: string; fileSize?: number }
): Promise<ServerChunkedMediaManifest | null> {
  const cached = serverManifestCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) return cached.manifest;
  const cfg = getTelegramConfig();
  if (!cfg.botToken) return null;
  const resolved = preResolved || (await resolveTelegramFilePath(fileId));
  const fileUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;
  const resp = await fetch(fileUrl, { signal: AbortSignal.timeout(15000) });
  if (!resp.ok) return null;
  const text = await resp.text();
  if (!text || text.length > 512 * 1024) return null;
  const manifest = validateServerChunkedManifest(JSON.parse(text));
  if (!manifest) return null;
  serverManifestCache.set(fileId, { expiresAt: Date.now() + 30 * 60 * 1000, manifest });
  if (serverManifestCache.size > 300) {
    const oldest = serverManifestCache.keys().next().value;
    if (oldest) serverManifestCache.delete(oldest);
  }
  return manifest;
}

async function streamServerChunkedManifest(
  req: Request,
  res: Response,
  fileId: string,
  isHead: boolean,
  isRestricted: boolean,
  preResolved?: { filePath: string; fileSize?: number }
): Promise<boolean> {
  let manifest: ServerChunkedMediaManifest | null = null;
  try {
    manifest = await loadServerChunkedManifest(fileId, preResolved);
  } catch {
    return false;
  }
  if (!manifest) return false;

  const cfg = getTelegramConfig();
  const totalSize = manifest.totalSize;
  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';

  res.setHeader('Content-Type', manifest.mimeType || 'video/mp4');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Vary', 'Range');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader(
    'Cache-Control',
    isRestricted ? 'private, no-store' : 'public, max-age=31536000, immutable'
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Media-Mode', 'chunked-manifest');

  let start = 0;
  let end = totalSize - 1;
  let isPartial = false;

  if (rawRange) {
    const parsed = parseHttpRange(rawRange, totalSize);
    if (parsed === 'unsatisfiable') {
      res.status(416);
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      res.end();
      return true;
    }
    if (parsed) {
      start = parsed.start;
      end = parsed.openEnded ? totalSize - 1 : parsed.end;
      isPartial = true;
    }
  }

  const contentLength = end - start + 1;
  res.status(isPartial ? 206 : 200);
  res.setHeader('Content-Length', String(contentLength));
  if (isPartial) {
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
  }
  if (isHead) {
    res.end();
    return true;
  }

  let closed = false;
  req.on('close', () => { closed = true; });

  const slices: Array<{ part: ServerChunkManifestPart; partStart: number; partEnd: number }> = [];
  let cursor = 0;
  for (const part of manifest.parts) {
    const gStart = cursor;
    const gEnd = cursor + part.s - 1;
    cursor += part.s;
    if (gEnd < start) continue;
    if (gStart > end) break;
    slices.push({
      part,
      partStart: Math.max(0, start - gStart),
      partEnd: Math.min(part.s - 1, end - gStart),
    });
  }

  try {
    for (const slice of slices) {
      if (closed || res.writableEnded || res.destroyed) break;
      const expectedSlice = slice.partEnd - slice.partStart + 1;
      let resolvedPart = await resolveTelegramFilePath(slice.part.fid);
      const needsSubRange = slice.partStart > 0 || slice.partEnd < slice.part.s - 1;
      const headers: Record<string, string> = needsSubRange
        ? { Range: `bytes=${slice.partStart}-${slice.partEnd}` }
        : {};
      const makeUrl = (fp: string) =>
        `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${fp.replace(/^\/+/, '')}`;
      let partResp = await fetch(makeUrl(resolvedPart.filePath), { headers });
      if (partResp.status === 404) {
        filePathCache.delete(slice.part.fid);
        resolvedPart = await resolveTelegramFilePath(slice.part.fid);
        partResp = await fetch(makeUrl(resolvedPart.filePath), { headers });
      }
      if ((!partResp.ok && partResp.status !== 206) || !partResp.body) {
        throw new Error(`Part #${slice.part.i} unavailable`);
      }

      const reader = partResp.body.getReader();
      let skipped = 0;
      let emitted = 0;
      const mustSkip = needsSubRange && partResp.status === 200 ? slice.partStart : 0;
      try {
        while (!closed && !res.writableEnded && !res.destroyed) {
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
          const remaining = expectedSlice - emitted;
          if (remaining <= 0) break;
          const out = view.byteLength > remaining ? view.subarray(0, remaining) : view;
          const ok = res.write(Buffer.from(out.buffer, out.byteOffset, out.byteLength));
          emitted += out.byteLength;
          if (!ok) {
            await new Promise<void>((resolve) => {
              const onReady = () => { res.off('drain', onReady); res.off('close', onReady); resolve(); };
              res.on('drain', onReady);
              res.on('close', onReady);
            });
          }
          if (emitted >= expectedSlice) break;
        }
      } finally {
        reader.cancel().catch(() => {});
      }
    }
    if (!closed && !res.writableEnded) res.end();
  } catch {
    if (!closed && !res.writableEnded) res.end();
  }
  return true;
}

app.post('/api/media/upload-part', chunkUploadLimiter, requireAuth, partUploadMemory.single('part'), async (req: AuthedRequest, res: Response) => {
  try {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'TELEGRAM_BOT_TOKEN সেট করা হয়নি।' });
      return;
    }
    const file = req.file;
    if (!file || !file.buffer || file.size <= 0) {
      res.status(400).json({ error: 'কোনো পার্ট ডেটা পাওয়া যায়নি।' });
      return;
    }
    const rawUniqueId = String(req.body?.uniqueMediaId || '').trim();
    const uniqueMediaId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawUniqueId) ? rawUniqueId : `sc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const partIndex = Number(req.body?.partIndex);
    const totalParts = Number(req.body?.totalParts);
    if (!Number.isInteger(partIndex) || partIndex < 0 || partIndex >= MAX_CHUNKED_PARTS_SERVER) {
      res.status(400).json({ error: 'অবৈধ partIndex।' });
      return;
    }
    if (!Number.isInteger(totalParts) || totalParts < 1 || totalParts > MAX_CHUNKED_PARTS_SERVER || partIndex >= totalParts) {
      res.status(400).json({ error: 'অবৈধ totalParts।' });
      return;
    }
    const categoryKey = String(req.body?.category || 'posts').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'posts';
    const partFileName = `sc_part_${uniqueMediaId}_${String(partIndex).padStart(4, '0')}.bin`;

    const tgForm = new FormData();
    tgForm.append('chat_id', cfg.channelId);
    tgForm.append('caption', `#${categoryKey} #chunk_part\nID: ${uniqueMediaId}\nPart: ${partIndex + 1}/${totalParts}\nUID: ${req.authUser!.uid}`);
    tgForm.append('document', new Blob([new Uint8Array(file.buffer)], { type: 'application/octet-stream' }), partFileName);

    const resp = await fetch(`${cfg.apiBaseUrl}/bot${cfg.botToken}/sendDocument`, {
      method: 'POST',
      body: tgForm,
      signal: AbortSignal.timeout(110000),
    });
    const data = (await resp.json().catch(() => null)) as any;
    if (!resp.ok || !data?.ok) {
      res.status(502).json({ error: translateTelegramError(data?.description || `Telegram HTTP ${resp.status}`) });
      return;
    }
    const tgMsg = data.result;
    const telegramFileId = String(tgMsg?.document?.file_id || '');
    const telegramMessageId = Number(tgMsg?.message_id || 0);
    if (!telegramFileId || !telegramMessageId) {
      res.status(502).json({ error: 'Telegram থেকে পার্ট file_id পাওয়া যায়নি।' });
      return;
    }
    res.json({
      ok: true,
      partIndex,
      size: file.size,
      telegramFileId,
      telegramMessageId,
      telegramChatId: String(tgMsg?.chat?.id || cfg.channelId),
      uniqueMediaId,
    });
  } catch (err: any) {
    res.status(500).json({ error: translateTelegramError(err?.message || 'Part upload failed') });
  }
});

app.post('/api/media/upload-finalize', mediaMutationLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'TELEGRAM_BOT_TOKEN সেট করা হয়নি।' });
      return;
    }
    const body = req.body || {};
    const rawUniqueId = String(body.uniqueMediaId || '').trim();
    const uniqueMediaId = /^[a-zA-Z0-9_-]{6,80}$/.test(rawUniqueId) ? rawUniqueId : `sc_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const categoryKey = String(body.category || 'posts').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'posts';
    const resolved = resolveMimeAndType(String(body.mimeType || 'video/mp4'), String(body.fileName || 'video.mp4'), body.mediaType);
    if (!resolved.valid) {
      res.status(415).json({ error: 'অসমর্থিত মিডিয়া ফরম্যাট।' });
      return;
    }
    const validated = validateServerChunkedManifest({
      v: 1,
      type: 'chunked-telegram-media',
      uniqueMediaId,
      mediaType: resolved.mediaType,
      mimeType: resolved.mimeType,
      fileName: String(body.fileName || 'media.mp4').slice(0, 120),
      totalSize: Number(body.totalSize || 0),
      chunkSize: Number(body.chunkSize || CHUNK_PART_BYTES_SERVER),
      parts: Array.isArray(body.parts) ? body.parts : [],
    });
    if (!validated) {
      res.status(400).json({ error: 'মাল্টি-পার্ট ম্যানিফেস্ট ডেটা অসম্পূর্ণ বা অবৈধ।' });
      return;
    }
    const username = String(body.username || req.authUser!.email?.split('@')[0] || 'user')
      .replace(/[^a-zA-Z0-9_.-]/g, '')
      .slice(0, 40) || 'user';
    const tgForm = new FormData();
    tgForm.append('chat_id', cfg.channelId);
    tgForm.append(
      'caption',
      [
        `#${categoryKey} #${validated.mediaType} #chunked_manifest`,
        `ID: ${uniqueMediaId}`,
        `Parts: ${validated.parts.length} | Size: ${(validated.totalSize / (1024 * 1024)).toFixed(1)} MB`,
        `User: @${username}`,
        `UID: ${req.authUser!.uid}`,
        body.caption ? String(body.caption).slice(0, 600) : '',
      ].filter(Boolean).join('\n').slice(0, 1020)
    );
    tgForm.append(
      'document',
      new Blob([JSON.stringify(validated)], { type: 'application/json' }),
      `sc_manifest_${uniqueMediaId}.json`
    );

    const resp = await fetch(`${cfg.apiBaseUrl}/bot${cfg.botToken}/sendDocument`, {
      method: 'POST',
      body: tgForm,
      signal: AbortSignal.timeout(60000),
    });
    const data = (await resp.json().catch(() => null)) as any;
    if (!resp.ok || !data?.ok) {
      res.status(502).json({ error: translateTelegramError(data?.description || `Telegram HTTP ${resp.status}`) });
      return;
    }
    const tgMsg = data.result;
    const manifestFileId = String(tgMsg?.document?.file_id || '');
    const manifestMessageId = Number(tgMsg?.message_id || 0);
    if (!manifestFileId || !manifestMessageId) {
      res.status(502).json({ error: 'Telegram ম্যানিফেস্ট file_id পাওয়া যায়নি।' });
      return;
    }
    serverManifestCache.set(manifestFileId, {
      expiresAt: Date.now() + 30 * 60 * 1000,
      manifest: validated,
    });
    const mediaUrl = `/api/media/stream/${manifestFileId}?mid=${encodeURIComponent(uniqueMediaId)}&type=${validated.mediaType}&chunked=1`;
    res.json({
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
    });
  } catch (err: any) {
    res.status(500).json({ error: translateTelegramError(err?.message || 'Manifest finalize failed') });
  }
});

app.post('/api/media/upload-cleanup-parts', mediaMutationLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.json({ ok: true, skipped: true });
      return;
    }
    const ids: number[] = Array.isArray(req.body?.messageIds)
      ? req.body.messageIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0).slice(0, MAX_CHUNKED_PARTS_SERVER)
      : [];
    const chatId = String(req.body?.chatId || cfg.channelId);
    let deleted = 0;
    for (let i = 0; i < ids.length; i += 5) {
      await Promise.all(
        ids.slice(i, i + 5).map((message_id) =>
          fetch(`${cfg.apiBaseUrl}/bot${cfg.botToken}/deleteMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, message_id }),
          })
            .then((r) => { if (r.ok) deleted += 1; })
            .catch(() => {})
        )
      );
    }
    res.json({ ok: true, deleted });
  } catch {
    res.json({ ok: true, deleted: 0 });
  }
});

const chunkSessions = new Map<string, ChunkSession>();

app.post('/api/media/upload-init', mediaMutationLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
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
    if (!cfg.botToken) {
      res.status(503).json({ error: 'TELEGRAM_BOT_TOKEN সার্ভার এনভায়রনমেন্টে সেট করা হয়নি।' });
      return;
    }
    const maxRawIntakeBytes = Math.max(cfg.maxUploadBytes, MAX_CHUNKED_TOTAL_BYTES_SERVER);

    if (!Number.isFinite(sizeNum) || sizeNum <= 0 || sizeNum > maxRawIntakeBytes) {
      const limitMb = Math.round(maxRawIntakeBytes / (1024 * 1024));
      res.status(413).json({ error: `ফাইলের সাইজ অনুমোদিত সীমার (১ বাইট - ${limitMb} MB) মধ্যে হতে হবে।` });
      return;
    }
    if (sizeNum > DIRECT_UPLOAD_SAFE_MAX_BYTES_SERVER && !cfg.isLocalBotApi) {
      res.json({
        ok: true,
        useMultipartManifest: true,
        chunkPartBytes: CHUNK_PART_BYTES_SERVER,
        maxTotalBytes: MAX_CHUNKED_TOTAL_BYTES_SERVER,
      });
      return;
    }
    if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 5000) {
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

app.post('/api/media/upload-chunk', chunkUploadLimiter, requireAuth, chunkUpload.single('chunk'), async (req: AuthedRequest, res: Response) => {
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

interface UploadCompletionJob {
  jobId: string;
  uid: string;
  status: 'processing' | 'done' | 'error';
  stage: string;
  progress: number;
  record?: MediaRecord;
  error?: string;
  createdAt: number;
}

const uploadJobs = new Map<string, UploadCompletionJob>();

app.post('/api/media/upload-complete', mediaMutationLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
  const uid = req.authUser!.uid;
  const uploadId = String(req.body?.uploadId || '');
  const session = chunkSessions.get(uploadId);

  if (!session || session.uid !== uid) {
    res.status(404).json({ error: 'Upload session not found or unauthorized' });
    return;
  }

  for (let i = 0; i < session.totalChunks; i++) {
    if (!session.receivedChunks.has(i)) {
      res.status(400).json({ error: `Chunk #${i} অনুপস্থিত। অনুগ্রহ করে রিট্রাই করুন।`, missingChunk: i });
      return;
    }
  }

  chunkSessions.delete(uploadId);
  const preserveOriginalQuality = req.body?.preserveOriginalQuality === true;
  const jobId = `job_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  const job: UploadCompletionJob = {
    jobId,
    uid,
    status: 'processing',
    stage: 'প্রসেসিং...',
    progress: 90,
    createdAt: Date.now(),
  };
  uploadJobs.set(jobId, job);

  const assembledPath = path.join(UPLOAD_TMP_DIR, `assembled_${uploadId}_${crypto.randomBytes(4).toString('hex')}`);

  void (async () => {
    try {
      const writeStream = fs.createWriteStream(assembledPath, { highWaterMark: 1024 * 1024 });
      const writeErrorPromise = new Promise<never>((_resolve, reject) => {
        writeStream.once('error', reject);
      });
      for (let i = 0; i < session.totalChunks; i++) {
        const partPath = path.join(session.dirPath, `${i}.part`);
        const rs = fs.createReadStream(partPath, { highWaterMark: 1024 * 1024 });
        for await (const chunk of rs) {
          if (!writeStream.write(chunk)) {
            await Promise.race([
              writeErrorPromise,
              new Promise<void>((resolve) => writeStream.once('drain', resolve)),
            ]);
          }
        }
        await fsp.unlink(partPath).catch(() => {});
      }
      await new Promise<void>((resolve, reject) => {
        writeStream.once('error', reject);
        writeStream.end(() => resolve());
      });

      job.progress = 91;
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
        preserveOriginalQuality,
        onProgress: (pct, stage) => {
          job.progress = Math.max(job.progress, pct);
          if (stage) job.stage = stage;
        },
      });

      job.status = 'done';
      job.progress = 100;
      job.stage = 'সম্পন্ন ✓';
      job.record = record;
    } catch (err: any) {
      console.error('Chunk assemble/upload error:', err?.message || err);
      job.status = 'error';
      job.error = err?.message || 'ফাইল আপলোড সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
    } finally {
      await fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
      await fsp.unlink(assembledPath).catch(() => {});
    }
  })();

  res.status(202).json({ ok: true, pending: true, jobId });
});

app.get('/api/media/upload-status/:jobId', requireAuth, (req: AuthedRequest, res: Response) => {
  const uid = req.authUser!.uid;
  const jobId = String(req.params.jobId || '');
  const job = uploadJobs.get(jobId);

  if (!job || job.uid !== uid) {
    res.status(404).json({ ok: false, error: 'Upload job not found or expired' });
    return;
  }

  if (job.status === 'done' && job.record) {
    res.json({
      ok: true,
      status: 'done',
      progress: 100,
      stage: job.stage,
      ...job.record,
    });
    return;
  }

  if (job.status === 'error') {
    res.status(500).json({
      ok: false,
      status: 'error',
      error: job.error || 'ফাইল আপলোড সম্পন্ন করা যায়নি।',
    });
    return;
  }

  res.json({
    ok: true,
    status: 'processing',
    progress: job.progress,
    stage: job.stage,
  });
});

// ============================================================================
// Secure Media Streaming Proxy (Single-Producer Disk Cache + Tail-Streaming 206 Range)
// ============================================================================
interface CachedMediaMeta {
  fileId: string;
  binPath: string;
  filePath: string;
  mimeType: string;
  size: number;
  lastAccessedAt: number;
}

interface ActiveMediaDownload {
  fileId: string;
  partPath: string;
  binPath: string;
  metaPath: string;
  filePath: string;
  mimeType: string;
  totalSize: number;
  downloadedBytes: number;
  headersReady: boolean;
  done: boolean;
  error: Error | null;
  listeners: Set<() => void>;
  promise: Promise<CachedMediaMeta>;
}

const MAX_CACHE_TOTAL_BYTES = 800 * 1024 * 1024;
const MAX_SINGLE_CACHED_FILE_BYTES = 35 * 1024 * 1024;
const cachedMediaIndex = new Map<string, CachedMediaMeta>();
const activeMediaDownloads = new Map<string, ActiveMediaDownload>();
let activeBackgroundWarmCount = 0;

function getMediaCacheKey(fileId: string): string {
  return crypto.createHash('sha256').update(fileId).digest('hex').slice(0, 40);
}

function getCacheFilePaths(fileId: string): { binPath: string; metaPath: string; partPath: string } {
  const key = getMediaCacheKey(fileId);
  return {
    binPath: path.join(MEDIA_CACHE_DIR, `${key}.bin`),
    metaPath: path.join(MEDIA_CACHE_DIR, `${key}.json`),
    partPath: path.join(MEDIA_CACHE_DIR, `${key}.part`),
  };
}

function loadCachedMediaFromDisk(fileId: string): CachedMediaMeta | null {
  const inMem = cachedMediaIndex.get(fileId);
  if (inMem && fs.existsSync(inMem.binPath)) {
    inMem.lastAccessedAt = Date.now();
    return inMem;
  }
  const { binPath, metaPath } = getCacheFilePaths(fileId);
  try {
    if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
      const stat = fs.statSync(binPath);
      const parsed = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Partial<CachedMediaMeta>;
      if (stat.size > 0) {
        const entry: CachedMediaMeta = {
          fileId,
          binPath,
          filePath: String(parsed.filePath || ''),
          mimeType: String(parsed.mimeType || 'application/octet-stream'),
          size: stat.size,
          lastAccessedAt: Date.now(),
        };
        cachedMediaIndex.set(fileId, entry);
        return entry;
      }
    }
  } catch {}
  return null;
}

async function seedMediaCacheFromLocalFile(params: {
  fileId: string;
  sourcePath: string;
  filePath: string;
  mimeType: string;
  size: number;
}): Promise<void> {
  if (!params.fileId || params.size <= 0 || params.size > MAX_SINGLE_CACHED_FILE_BYTES) {
    return;
  }
  const { binPath, metaPath } = getCacheFilePaths(params.fileId);
  const tmpPath = `${binPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    try {
      await fsp.link(params.sourcePath, tmpPath);
    } catch {
      await fsp.copyFile(params.sourcePath, tmpPath);
    }
    await fsp.rename(tmpPath, binPath);
    const stat = await fsp.stat(binPath);
    const entry: CachedMediaMeta = {
      fileId: params.fileId,
      binPath,
      filePath: params.filePath,
      mimeType: params.mimeType,
      size: stat.size,
      lastAccessedAt: Date.now(),
    };
    await fsp.writeFile(metaPath, JSON.stringify(entry), 'utf8').catch(() => {});
    cachedMediaIndex.set(params.fileId, entry);
    void evictMediaCacheIfNeeded();
  } catch {
    await fsp.unlink(tmpPath).catch(() => {});
  }
}

async function evictMediaCacheIfNeeded(): Promise<void> {
  try {
    const entries = await fsp.readdir(MEDIA_CACHE_DIR);
    const binStats: Array<{ binPath: string; metaPath: string; size: number; mtimeMs: number }> = [];
    let totalSize = 0;

    for (const name of entries) {
      if (!name.endsWith('.bin')) continue;
      const binPath = path.join(MEDIA_CACHE_DIR, name);
      const metaPath = binPath.replace(/\.bin$/, '.json');
      try {
        const st = await fsp.stat(binPath);
        totalSize += st.size;
        binStats.push({ binPath, metaPath, size: st.size, mtimeMs: st.atimeMs || st.mtimeMs });
      } catch {}
    }

    if (totalSize <= MAX_CACHE_TOTAL_BYTES) return;
    binStats.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const item of binStats) {
      if (totalSize <= MAX_CACHE_TOTAL_BYTES * 0.8) break;
      await fsp.unlink(item.binPath).catch(() => {});
      await fsp.unlink(item.metaPath).catch(() => {});
      for (const [k, v] of cachedMediaIndex.entries()) {
        if (v.binPath === item.binPath) cachedMediaIndex.delete(k);
      }
      totalSize -= item.size;
    }
  } catch {}
}

function resolveEffectiveMime(params: {
  filePath: string;
  mid: string;
  requestedKind: string;
  upstreamMime?: string;
}): string {
  const { filePath, mid, requestedKind, upstreamMime = '' } = params;
  const registryMime = mid ? mediaRegistry.get(mid)?.mimeType : undefined;
  const queryType =
    requestedKind === 'video'
      ? 'video/mp4'
      : requestedKind === 'audio'
      ? 'audio/mpeg'
      : requestedKind === 'image'
      ? 'image/jpeg'
      : '';
  const guessedMime = guessMimeFromPath(filePath, requestedKind);
  const rawFinalMime =
    registryMime && registryMime !== 'application/octet-stream'
      ? registryMime
      : upstreamMime && upstreamMime !== 'application/octet-stream'
      ? upstreamMime
      : guessedMime !== 'application/octet-stream'
      ? guessedMime
      : queryType || 'application/octet-stream';

  let finalMime =
    rawFinalMime.startsWith('image/') ||
    rawFinalMime.startsWith('video/') ||
    rawFinalMime.startsWith('audio/')
      ? rawFinalMime
      : queryType || 'application/octet-stream';

  if (requestedKind === 'audio' && finalMime === 'video/webm') {
    finalMime = 'audio/webm';
  } else if (requestedKind === 'audio' && finalMime === 'video/mp4') {
    finalMime = 'audio/mp4';
  }
  return finalMime;
}

function parseHttpRange(
  rangeHeader: string | undefined,
  totalSize: number
): { start: number; end: number; openEnded: boolean } | 'unsatisfiable' | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return 'unsatisfiable';

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return 'unsatisfiable';

  let start = 0;
  let end = totalSize - 1;
  let openEnded = false;

  if (!startStr && endStr) {
    const suffixLen = Number(endStr);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return 'unsatisfiable';
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    openEnded = !endStr;
    end = endStr ? Math.min(totalSize - 1, Number(endStr)) : totalSize - 1;
  }

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    start >= totalSize
  ) {
    return 'unsatisfiable';
  }

  return { start, end, openEnded };
}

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

function notifyActiveDownload(active: ActiveMediaDownload) {
  for (const listener of active.listeners) {
    try {
      listener();
    } catch {}
  }
}

function startOrGetActiveDownload(params: {
  fileId: string;
  botToken: string;
  apiBaseUrl: string;
  mid: string;
  requestedKind: string;
  resolved: { filePath: string; fileSize?: number };
}): ActiveMediaDownload {
  const existing = activeMediaDownloads.get(params.fileId);
  if (existing) return existing;

  const { binPath, metaPath, partPath } = getCacheFilePaths(params.fileId);
  const initialMime = resolveEffectiveMime({
    filePath: params.resolved.filePath,
    mid: params.mid,
    requestedKind: params.requestedKind,
  });

  const active: ActiveMediaDownload = {
    fileId: params.fileId,
    partPath: `${partPath}.${crypto.randomBytes(4).toString('hex')}`,
    binPath,
    metaPath,
    filePath: params.resolved.filePath,
    mimeType: initialMime,
    totalSize: Number(params.resolved.fileSize || 0),
    downloadedBytes: 0,
    headersReady: false,
    done: false,
    error: null,
    listeners: new Set<() => void>(),
    promise: null as any,
  };

  active.promise = (async () => {
    let lastErr: any = null;

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        let idleTimer: NodeJS.Timeout | null = null;
        let maxTimer: NodeJS.Timeout | null = null;
        let writeFh: fsp.FileHandle | null = null;

        const resetIdleTimer = () => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            controller.abort(new Error('Upstream media read timeout'));
          }, 35000);
        };
        maxTimer = setTimeout(() => {
          controller.abort(new Error('Upstream media download exceeded timeout'));
        }, 120000);
        resetIdleTimer();

        try {
          let currentResolved = params.resolved;
          if (attempt > 0) {
            filePathCache.delete(params.fileId);
            currentResolved = await resolveTelegramFilePath(params.fileId);
          }

          let upstreamUrl = `${params.apiBaseUrl}/file/bot${params.botToken}/${currentResolved.filePath.replace(/^\/+/, '')}`;
          let upstreamResp = await fetch(upstreamUrl, { signal: controller.signal });

          if (upstreamResp.status === 404) {
            filePathCache.delete(params.fileId);
            currentResolved = await resolveTelegramFilePath(params.fileId);
            upstreamUrl = `${params.apiBaseUrl}/file/bot${params.botToken}/${currentResolved.filePath.replace(/^\/+/, '')}`;
            upstreamResp = await fetch(upstreamUrl, { signal: controller.signal });
          }

          if (!upstreamResp.ok || !upstreamResp.body) {
            const err: any = new Error(`Upstream media unavailable (${upstreamResp.status})`);
            err.status = upstreamResp.status;
            throw err;
          }

          const upstreamMime = upstreamResp.headers.get('content-type') || '';
          const headerLen = Number(upstreamResp.headers.get('content-length') || 0);
          active.filePath = currentResolved.filePath;
          active.mimeType = resolveEffectiveMime({
            filePath: currentResolved.filePath,
            mid: params.mid,
            requestedKind: params.requestedKind,
            upstreamMime,
          });
          active.totalSize = headerLen > 0 ? headerLen : Number(currentResolved.fileSize || 0);
          active.downloadedBytes = 0;
          writeFh = await fsp.open(active.partPath, 'w+');
          active.headersReady = true;
          notifyActiveDownload(active);

          const nodeStream = Readable.fromWeb(upstreamResp.body as any);
          for await (const rawChunk of nodeStream) {
            const buf = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
            resetIdleTimer();
            if (buf.length === 0) continue;

            let offset = 0;
            while (offset < buf.length) {
              const wr = await writeFh.write(
                buf,
                offset,
                buf.length - offset,
                active.downloadedBytes + offset
              );
              offset += wr.bytesWritten;
            }
            active.downloadedBytes += buf.length;
            notifyActiveDownload(active);
          }

          await writeFh.close().catch(() => {});
          writeFh = null;

          if (active.downloadedBytes <= 0) {
            throw new Error('Empty upstream media response');
          }

          await fsp.rename(active.partPath, binPath);
          let finalCachedSize = active.downloadedBytes;
          // Only rewrite faststart moov order when no live client is actively tail-streaming byte offsets
          if (active.mimeType === 'video/mp4' && active.listeners.size === 0) {
            try {
              const hasFaststart = await mp4HasFaststart(binPath);
              if (!hasFaststart) {
                const fastPath = `${binPath}.${crypto.randomBytes(4).toString('hex')}.fast.mp4`;
                await runFfmpeg([
                  '-y',
                  '-i',
                  binPath,
                  '-c',
                  'copy',
                  '-movflags',
                  '+faststart',
                  '-f',
                  'mp4',
                  fastPath,
                ], 60000);
                const fastStat = await fsp.stat(fastPath);
                if (fastStat.size > 0) {
                  await fsp.rename(fastPath, binPath);
                  finalCachedSize = fastStat.size;
                } else {
                  await fsp.unlink(fastPath).catch(() => {});
                }
              }
            } catch {}
          }
          const entry: CachedMediaMeta = {
            fileId: params.fileId,
            binPath,
            filePath: active.filePath,
            mimeType: active.mimeType,
            size: finalCachedSize,
            lastAccessedAt: Date.now(),
          };
          await fsp.writeFile(metaPath, JSON.stringify(entry), 'utf8').catch(() => {});
          cachedMediaIndex.set(params.fileId, entry);
          active.totalSize = finalCachedSize;
          active.done = true;
          notifyActiveDownload(active);
          void evictMediaCacheIfNeeded();
          return entry;
        } catch (err: any) {
          lastErr = err;
          await writeFh?.close().catch(() => {});
          await fsp.unlink(active.partPath).catch(() => {});
          if (err?.status === 404 || err?.status === 413 || attempt === 1) {
            throw err;
          }
        } finally {
          if (idleTimer) clearTimeout(idleTimer);
          if (maxTimer) clearTimeout(maxTimer);
        }
      }
      throw lastErr || new Error('Failed to cache upstream media');
    } catch (err: any) {
      await fsp.unlink(active.partPath).catch(() => {});
      active.error = err instanceof Error ? err : new Error(String(err?.message || 'Download failed'));
      active.done = true;
      notifyActiveDownload(active);
      throw active.error;
    } finally {
      activeMediaDownloads.delete(params.fileId);
    }
  })();

  active.promise.catch(() => {});
  activeMediaDownloads.set(params.fileId, active);
  return active;
}

function sendCachedMediaResponse(
  req: Request,
  res: Response,
  cached: CachedMediaMeta,
  mid: string,
  requestedKind: string,
  isHead: boolean,
  isRestricted = false
) {
  const finalMime = resolveEffectiveMime({
    filePath: cached.filePath,
    mid,
    requestedKind,
    upstreamMime: cached.mimeType,
  });

  res.setHeader('Content-Type', finalMime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Vary', 'Range');
  res.setHeader('ETag', `"${getMediaCacheKey(cached.fileId)}-${cached.size}"`);
  res.setHeader(
    'Cache-Control',
    isRestricted ? 'private, no-store' : 'public, max-age=86400, stale-while-revalidate=604800'
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.query.download === '1') {
    const safeName = String(
      req.query.filename || path.basename(cached.filePath) || 'social-city-media'
    ).replace(/[^\w.\-]/g, '_');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  }

  const parsedRange = parseHttpRange(
    typeof req.headers.range === 'string' ? req.headers.range : undefined,
    cached.size
  );

  if (parsedRange === 'unsatisfiable') {
    res.status(416);
    res.setHeader('Content-Range', `bytes */${cached.size}`);
    res.end();
    return;
  }

  // Stream the full remaining cached file seamlessly on open-ended Range requests (up to 25MB)
  // so <video> never hits artificial EOF stalls or extra re-handshake delays.
  const MAX_OPEN_ENDED_WINDOW_BYTES = 25 * 1024 * 1024;
  if (parsedRange) {
    const { start, openEnded } = parsedRange;
    const end = openEnded
      ? Math.min(cached.size - 1, start + MAX_OPEN_ENDED_WINDOW_BYTES - 1)
      : parsedRange.end;
    const chunkLen = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${cached.size}`);
    res.setHeader('Content-Length', String(chunkLen));
    if (isHead) {
      res.end();
      return;
    }
    const stream = fs.createReadStream(cached.binPath, {
      start,
      end,
      highWaterMark: 256 * 1024,
    });
    res.on('close', () => {
      if (!res.writableEnded && !stream.destroyed) stream.destroy();
    });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500);
      res.end();
    });
    stream.pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(cached.size));
  if (isHead) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(cached.binPath, { highWaterMark: 256 * 1024 });
  res.on('close', () => {
    if (!res.writableEnded && !stream.destroyed) stream.destroy();
  });
  stream.on('error', () => {
    if (!res.headersSent) res.status(500);
    res.end();
  });
  stream.pipe(res);
}

async function tryFastTailRangeProxy(params: {
  res: Response;
  fileId: string;
  botToken: string;
  apiBaseUrl: string;
  filePath: string;
  rawRange: string;
  finalMime: string;
  isRestricted?: boolean;
}): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const url = `${params.apiBaseUrl}/file/bot${params.botToken}/${params.filePath.replace(/^\/+/, '')}`;
    const resp = await fetch(url, {
      headers: { Range: params.rawRange },
      signal: controller.signal,
    });
    if (resp.status !== 206 || !resp.body) {
      controller.abort();
      return false;
    }

    params.res.setHeader('Content-Type', params.finalMime);
    params.res.setHeader('Accept-Ranges', 'bytes');
    params.res.setHeader('Vary', 'Range');
    params.res.setHeader(
      'Cache-Control',
      params.isRestricted ? 'private, no-store' : 'public, max-age=86400, stale-while-revalidate=604800'
    );
    params.res.setHeader('X-Content-Type-Options', 'nosniff');
    const cr = resp.headers.get('content-range');
    const cl = resp.headers.get('content-length');
    params.res.status(206);
    if (cr) params.res.setHeader('Content-Range', cr);
    if (cl) params.res.setHeader('Content-Length', cl);

    const nodeStream = Readable.fromWeb(resp.body as any);
    params.res.on('close', () => {
      if (!params.res.writableEnded) {
        controller.abort();
        nodeStream.destroy();
      }
    });
    await new Promise<void>((resolve) => {
      nodeStream.on('end', resolve);
      nodeStream.on('error', resolve);
      params.res.on('close', resolve);
      nodeStream.pipe(params.res);
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function streamFromActiveDownload(params: {
  req: Request;
  res: Response;
  active: ActiveMediaDownload;
  botToken: string;
  apiBaseUrl: string;
  rawRange: string;
  mid: string;
  requestedKind: string;
  isRestricted?: boolean;
}): Promise<void> {
  const { req, res, active, botToken, apiBaseUrl, rawRange, mid, requestedKind, isRestricted = false } = params;

  let clientClosed = false;
  let wakeWaiter: (() => void) | null = null;

  const listener = () => {
    wakeWaiter?.();
  };
  active.listeners.add(listener);

  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
      wakeWaiter?.();
    }
  });

  const waitForSignal = (timeoutMs = 20000) =>
    new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (wakeWaiter === finish) wakeWaiter = null;
        resolve();
      };
      const timer = setTimeout(finish, timeoutMs);
      wakeWaiter = finish;
    });

  let readFh: fsp.FileHandle | null = null;
  try {
    // Wait briefly for Telegram response headers so Content-Type & Content-Length/Content-Range are exact
    while (!clientClosed && !active.headersReady && !active.done) {
      await waitForSignal(15000);
    }
    if (clientClosed) return;

    // If download finished cleanly while waiting, delegate straight to instant disk cache handler
    const completed = loadCachedMediaFromDisk(active.fileId);
    if (completed && active.done && !active.error) {
      sendCachedMediaResponse(req, res, completed, mid, requestedKind, false, isRestricted);
      return;
    }

    if (active.error && !active.headersReady) {
      if (!res.headersSent) {
        const errStatus = (active.error as any)?.status;
        res.status(errStatus === 404 || errStatus === 413 ? errStatus : 502).json({
          error: active.error.message || 'Media stream unavailable',
        });
      }
      return;
    }

    const totalSize = active.totalSize;
    const finalMime = resolveEffectiveMime({
      filePath: active.filePath,
      mid,
      requestedKind,
      upstreamMime: active.mimeType,
    });

    let start = 0;
    let end = totalSize > 0 ? totalSize - 1 : Number.POSITIVE_INFINITY;
    let statusCode = 200;

    if (rawRange && totalSize > 0) {
      const parsed = parseHttpRange(rawRange, totalSize);
      if (parsed === 'unsatisfiable') {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }
      if (parsed) {
        start = parsed.start;
        end = parsed.openEnded
          ? Math.min(totalSize - 1, start + 25 * 1024 * 1024 - 1)
          : parsed.end;
        statusCode = 206;

        // Fast-path for far-tail MP4 moov atom probes while the single download is early in the file
        if (start > active.downloadedBytes + 1024 * 1024 && end - start + 1 <= 2 * 1024 * 1024) {
          const served = await tryFastTailRangeProxy({
            res,
            fileId: active.fileId,
            botToken,
            apiBaseUrl,
            filePath: active.filePath,
            rawRange,
            finalMime,
            isRestricted,
          });
          if (served || clientClosed) return;
        }
      }
    }

    res.setHeader('Content-Type', finalMime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Vary', 'Range');
    res.setHeader(
      'Cache-Control',
      isRestricted ? 'private, no-store' : 'public, max-age=86400, stale-while-revalidate=604800'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.query.download === '1') {
      const safeName = String(
        req.query.filename || path.basename(active.filePath) || 'social-city-media'
      ).replace(/[^\w.\-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }

    if (statusCode === 206 && totalSize > 0) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(end - start + 1));
    } else {
      res.status(200);
      if (totalSize > 0) {
        res.setHeader('Content-Length', String(totalSize));
      }
    }

    const readBuf = Buffer.allocUnsafe(256 * 1024);
    let cursor = start;

    // On a fresh substantive stream from byte 0 (skip tiny header probes like bytes=0-1), wait briefly
    // for an initial 320KB GOP cushion so <video> receives an immediate multi-frame burst.
    const requestedSpan = Number.isFinite(end) ? end - start + 1 : Number.POSITIVE_INFINITY;
    if (start === 0 && !active.done && requestedSpan >= 65536) {
      const cushionTarget = Math.min(totalSize > 0 ? totalSize : 320 * 1024, 320 * 1024);
      const cushionDeadline = Date.now() + 700;
      while (!clientClosed && !active.done && active.downloadedBytes < cushionTarget) {
        const remain = cushionDeadline - Date.now();
        if (remain <= 0) break;
        await waitForSignal(remain);
      }
      if (clientClosed) return;
      const doneNow = loadCachedMediaFromDisk(active.fileId);
      if (doneNow && active.done && !active.error && !res.headersSent) {
        sendCachedMediaResponse(req, res, doneNow, mid, requestedKind, false, isRestricted);
        return;
      }
    }

    while (!clientClosed && cursor <= end) {
      const available = active.downloadedBytes;
      if (cursor < available) {
        if (!readFh) {
          try {
            readFh = await fsp.open(active.partPath, 'r');
          } catch {
            readFh = await fsp.open(active.binPath, 'r');
          }
        }
        const remainingInRange = Number.isFinite(end) ? end - cursor + 1 : readBuf.length;
        const toRead = Math.min(readBuf.length, available - cursor, remainingInRange);
        if (toRead <= 0) break;

        const { bytesRead } = await readFh.read(readBuf, 0, toRead, cursor);
        if (bytesRead <= 0) {
          if (active.done) break;
          await waitForSignal(1000);
          continue;
        }

        cursor += bytesRead;
        const chunk = Buffer.from(readBuf.subarray(0, bytesRead));
        if (clientClosed || res.writableEnded || res.destroyed) break;

        const canContinue = res.write(chunk);
        if (!canContinue) {
          await new Promise<void>((resolve) => {
            const onReady = () => {
              res.off('drain', onReady);
              res.off('close', onReady);
              resolve();
            };
            res.on('drain', onReady);
            res.on('close', onReady);
          });
        }
        continue;
      }

      if (active.done) {
        if (cursor < active.downloadedBytes) continue;
        break;
      }

      await waitForSignal(15000);
    }

    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  } catch (err: any) {
    if (!clientClosed && !res.writableEnded) {
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || 'Media stream failed' });
      } else {
        res.end();
      }
    }
  } finally {
    active.listeners.delete(listener);
    await readFh?.close().catch(() => {});
  }
}

async function handleMediaStreamRequest(req: Request, res: Response, isHead: boolean) {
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

    // Strict backend access control for private & soft-deleted videos
    const accessCheck = await authorizeMediaFileStream(req, fileId);
    if (!accessCheck.allowed) {
      res.status(accessCheck.status).json({ error: accessCheck.error });
      return;
    }

    const mid = typeof req.query.mid === 'string' ? req.query.mid.trim() : '';
    const requestedKind = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : '';
    const isChunkedHint = req.query.chunked === '1';
    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';

    // Fast path for chunked multi-part Telegram manifests (large videos > 19MB)
    if (isChunkedHint) {
      const handled = await streamServerChunkedManifest(req, res, fileId, isHead, Boolean(accessCheck.isRestricted));
      if (handled) return;
    }

    // 1. Instant hit from local LRU disk cache (<2ms for all range seeks & loops)
    const cached = loadCachedMediaFromDisk(fileId);
    if (cached) {
      sendCachedMediaResponse(req, res, cached, mid, requestedKind, isHead, Boolean(accessCheck.isRestricted));
      return;
    }

    // 2. If already downloading in-flight, tail directly from the shared .part file
    const existingActive = activeMediaDownloads.get(fileId);
    if (existingActive && !isHead) {
      await streamFromActiveDownload({
        req,
        res,
        active: existingActive,
        botToken: cfg.botToken,
        apiBaseUrl: cfg.apiBaseUrl,
        rawRange,
        mid,
        requestedKind,
        isRestricted: Boolean(accessCheck.isRestricted),
      });
      return;
    }

    // 3. Resolve Telegram file_path cleanly
    let resolved: { filePath: string; fileSize?: number };
    try {
      resolved = await resolveTelegramFilePath(fileId);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.toLowerCase().includes('file is too big')) {
        res.status(413).json({ error: 'ফাইলটির সাইজ ২০ মেগাবাইটের বেশি হওয়ায় সরাসরি স্ট্রিম করা যাচ্ছে না।' });
        return;
      }
      throw err;
    }

    // Auto-detect chunked manifests even when ?chunked=1 query param was omitted
    if (
      !isChunkedHint &&
      (resolved.filePath.toLowerCase().includes('sc_manifest_') || resolved.filePath.toLowerCase().endsWith('.json'))
    ) {
      const handled = await streamServerChunkedManifest(req, res, fileId, isHead, Boolean(accessCheck.isRestricted), resolved);
      if (handled) return;
    }

    // 4. Handle lightweight HEAD probes without triggering a full file download
    if (isHead) {
      const headMime = resolveEffectiveMime({
        filePath: resolved.filePath,
        mid,
        requestedKind,
      });
      res.setHeader('Content-Type', headMime);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Vary', 'Range');
      res.setHeader(
        'Cache-Control',
        accessCheck.isRestricted ? 'private, no-store' : 'public, max-age=86400, stale-while-revalidate=604800'
      );
      if (resolved.fileSize && resolved.fileSize > 0) {
        if (rawRange) {
          const parsed = parseHttpRange(rawRange, resolved.fileSize);
          if (parsed && parsed !== 'unsatisfiable') {
            const end = parsed.openEnded ? resolved.fileSize - 1 : parsed.end;
            res.status(206);
            res.setHeader('Content-Range', `bytes ${parsed.start}-${end}/${resolved.fileSize}`);
            res.setHeader('Content-Length', String(end - parsed.start + 1));
            res.end();
            return;
          }
        }
        res.status(200);
        res.setHeader('Content-Length', String(resolved.fileSize));
      } else {
        res.status(200);
      }
      res.end();
      return;
    }

    const cacheEligible = !resolved.fileSize || resolved.fileSize <= MAX_SINGLE_CACHED_FILE_BYTES;

    // 5. Shared single-producer disk download + tail-streaming response (supports ALL Range seeks)
    if (cacheEligible) {
      const active = startOrGetActiveDownload({
        fileId,
        botToken: cfg.botToken,
        apiBaseUrl: cfg.apiBaseUrl,
        mid,
        requestedKind,
        resolved,
      });
      await streamFromActiveDownload({
        req,
        res,
        active,
        botToken: cfg.botToken,
        apiBaseUrl: cfg.apiBaseUrl,
        rawRange,
        mid,
        requestedKind,
        isRestricted: Boolean(accessCheck.isRestricted),
      });
      return;
    }

    // 6. Direct upstream pass-through for oversized (>25MB) files when using Local Bot API
    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    let activeResolved = resolved;
    const upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${activeResolved.filePath.replace(/^\/+/, '')}`;
    const upstreamHeaders: Record<string, string> = {};
    if (rawRange) {
      upstreamHeaders.Range = rawRange;
    }

    let upstreamResp = await fetch(upstreamUrl, {
      method: 'GET',
      headers: upstreamHeaders,
      signal: controller.signal,
    });
    if (upstreamResp.status === 404) {
      filePathCache.delete(fileId);
      activeResolved = await resolveTelegramFilePath(fileId);
      const retryUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${activeResolved.filePath.replace(/^\/+/, '')}`;
      upstreamResp = await fetch(retryUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });
    }

    if (!upstreamResp.ok && upstreamResp.status !== 206) {
      res.status(upstreamResp.status).json({ error: 'Media stream unavailable' });
      return;
    }

    const finalMime = resolveEffectiveMime({
      filePath: activeResolved.filePath,
      mid,
      requestedKind,
      upstreamMime: upstreamResp.headers.get('content-type') || '',
    });

    res.setHeader('Content-Type', finalMime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Vary', 'Range');
    res.setHeader(
      'Cache-Control',
      accessCheck.isRestricted ? 'private, no-store' : 'public, max-age=3600, stale-while-revalidate=86400'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const contentLength = upstreamResp.headers.get('content-length');
    const contentRange = upstreamResp.headers.get('content-range');

    if (!upstreamResp.body) {
      res.status(upstreamResp.status);
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);
      res.end();
      return;
    }

    const totalFromUpstream = Number(contentLength || activeResolved.fileSize || 0);
    if (rawRange && upstreamResp.status === 200 && totalFromUpstream > 0) {
      const parsedRange = parseHttpRange(rawRange, totalFromUpstream);
      if (parsedRange === 'unsatisfiable') {
        controller.abort();
        res.status(416);
        res.setHeader('Content-Range', `bytes */${totalFromUpstream}`);
        res.end();
        return;
      }
      if (parsedRange) {
        const { start, end } = parsedRange;
        const sliceLen = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalFromUpstream}`);
        res.setHeader('Content-Length', String(sliceLen));

        const nodeStream = Readable.fromWeb(upstreamResp.body as any);
        let offset = 0;
        nodeStream.on('data', (chunk: Buffer) => {
          const chunkStart = offset;
          const chunkEnd = offset + chunk.length - 1;
          offset += chunk.length;

          if (chunkEnd < start) return;
          if (chunkStart > end) {
            nodeStream.destroy();
            if (!res.writableEnded) res.end();
            return;
          }

          const sliceFrom = Math.max(0, start - chunkStart);
          const sliceTo = Math.min(chunk.length, end - chunkStart + 1);
          const part = sliceFrom === 0 && sliceTo === chunk.length ? chunk : chunk.subarray(sliceFrom, sliceTo);
          if (part.length > 0 && !res.writableEnded && !res.destroyed) {
            const ok = res.write(part);
            if (!ok) {
              nodeStream.pause();
              res.once('drain', () => {
                if (!nodeStream.destroyed) nodeStream.resume();
              });
            }
          }
          if (chunkEnd >= end) {
            nodeStream.destroy();
            if (!res.writableEnded) res.end();
          }
        });
        nodeStream.on('end', () => {
          if (!res.writableEnded) res.end();
        });
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502);
          if (!res.writableEnded) res.end();
        });
        return;
      }
    }

    res.status(upstreamResp.status);
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    const nodeStream = Readable.fromWeb(upstreamResp.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (err?.name === 'AbortError') return;
    console.error('Media stream error:', err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || 'মিডিয়া লোড করা যায়নি।' });
    }
  }
}

app.get('/api/media/warm/:fileId', (req: Request, res: Response) => {
  const fileId = String(req.params.fileId || '').trim();
  if (!/^[A-Za-z0-9_-]{8,256}$/.test(fileId)) {
    res.status(400).json({ ok: false });
    return;
  }
  const existingDisk = loadCachedMediaFromDisk(fileId);
  if (existingDisk) {
    res.json({ ok: true, cached: true, progress: 100, size: existingDisk.size });
    return;
  }
  const activeInFlight = activeMediaDownloads.get(fileId);
  if (activeInFlight) {
    const pct =
      activeInFlight.totalSize > 0
        ? Math.min(99, Math.round((activeInFlight.downloadedBytes / activeInFlight.totalSize) * 100))
        : 10;
    res.status(202).json({ ok: true, cached: false, warming: true, progress: pct });
    return;
  }
  const priority = String(req.query.priority || 'normal').toLowerCase();
  let hasActiveUploadJob = chunkSessions.size > 0;
  if (!hasActiveUploadJob) {
    for (const j of uploadJobs.values()) {
      if (j.status === 'processing') {
        hasActiveUploadJob = true;
        break;
      }
    }
  }
  // Never starve foreground video playback or active uploads with parallel background warms
  if (
    priority !== 'high' &&
    (activeBackgroundWarmCount >= 1 || activeMediaDownloads.size >= 2 || hasActiveUploadJob)
  ) {
    res.status(202).json({ ok: true, cached: false, deferred: true });
    return;
  }
  const cfg = getTelegramConfig();
  if (!cfg.botToken) {
    res.status(503).json({ ok: false });
    return;
  }
  const mid = typeof req.query.mid === 'string' ? req.query.mid.trim() : '';
  const requestedKind = typeof req.query.type === 'string' ? req.query.type.trim().toLowerCase() : 'video';
  activeBackgroundWarmCount += 1;
  void (async () => {
    try {
      const resolved = await resolveTelegramFilePath(fileId);
      if (!resolved.fileSize || resolved.fileSize <= MAX_SINGLE_CACHED_FILE_BYTES) {
        const active = startOrGetActiveDownload({
          fileId,
          botToken: cfg.botToken,
          apiBaseUrl: cfg.apiBaseUrl,
          mid,
          requestedKind,
          resolved,
        });
        await active.promise;
      }
    } catch {} finally {
      activeBackgroundWarmCount = Math.max(0, activeBackgroundWarmCount - 1);
    }
  })();
  res.status(202).json({ ok: true, cached: false, warming: true });
});

app.head('/api/media/stream/:fileId', (req: Request, res: Response) => {
  void handleMediaStreamRequest(req, res, true);
});

app.get('/api/media/stream/:fileId', (req: Request, res: Response) => {
  void handleMediaStreamRequest(req, res, false);
});

// ============================================================================
// Delete / Orphaned Upload Cleanup
// ============================================================================
app.post('/api/media/delete', mediaMutationLimiter, requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const uid = req.authUser!.uid;
    const bearerToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const { telegramMessageId, uniqueMediaId } = req.body || {};

    let msgIdNum = telegramMessageId ? Number(telegramMessageId) : 0;
    const cleanUniqueMediaId = typeof uniqueMediaId === 'string' ? uniqueMediaId.trim() : '';
    let chatId = getTelegramConfig().channelId;

    if (!cleanUniqueMediaId && (!Number.isInteger(msgIdNum) || msgIdNum <= 0)) {
      res.status(400).json({ error: 'ডিলিট করার জন্য সঠিক uniqueMediaId অথবা telegramMessageId প্রয়োজন।' });
      return;
    }

    if (cleanUniqueMediaId && mediaRegistry.has(cleanUniqueMediaId)) {
      const rec = mediaRegistry.get(cleanUniqueMediaId)!;
      if (rec.ownerUid !== uid) {
        const isAdmin = await isFirestoreAdmin(uid, bearerToken);
        if (!isAdmin) {
          res.status(403).json({ error: 'এই মিডিয়াটি ডিলিট করার অনুমতি আপনার নেই।' });
          return;
        }
      }
      msgIdNum = msgIdNum || rec.telegramMessageId;
      chatId = rec.telegramChatId || chatId;
      mediaRegistry.delete(cleanUniqueMediaId);
      persistRegistry();
    } else {
      const authorized = await verifyFirestoreMediaOwnershipOrAdmin(
        uid,
        bearerToken,
        cleanUniqueMediaId,
        msgIdNum
      );
      if (!authorized) {
        res.status(403).json({ error: 'এই মিডিয়াটি ডিলিট করার অনুমতি আপনার নেই।' });
        return;
      }
      chatId = getTelegramConfig().channelId;
    }

    if (!msgIdNum || !Number.isInteger(msgIdNum) || msgIdNum <= 0) {
      res.json({ ok: true, skipped: true, reason: 'No telegramMessageId stored' });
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

// Cleanup stale temp chunks and completed upload jobs periodically
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, session] of chunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      chunkSessions.delete(id);
      fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
    }
  }
  const jobCutoff = Date.now() - 30 * 60 * 1000;
  for (const [jobId, job] of uploadJobs.entries()) {
    if (job.createdAt < jobCutoff) {
      uploadJobs.delete(jobId);
    }
  }
}, 15 * 60 * 1000).unref();

// ============================================================================
// Boost Marketplace Server-Side Authoritative Order Validation Route
// ============================================================================
function decodeFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(decodeFirestoreValue)
      : [];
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

function decodeFirestoreDoc(docJson: any): Record<string, any> | null {
  if (!docJson?.fields || typeof docJson.fields !== 'object') return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function roundBoostMoney(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100) / 100;
}

app.post('/api/boost/validate-order', mediaMutationLimiter, requireAuth, express.json({ limit: '64kb' }), async (req: AuthedRequest, res: Response) => {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const callerUid = req.authUser?.uid || '';
    if (!callerUid || !bearerToken || bearerToken.startsWith('sc_sess.')) {
      res.status(401).json({ error: 'অর্ডার যাচাই করতে পুনরায় লগইন করুন।' });
      return;
    }

    const body = req.body || {};
    const targetPostId = typeof body.targetPostId === 'string' ? body.targetPostId.trim() : '';
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.trim().toLowerCase() : '';
    const trxIdRaw = typeof body.trxId === 'string' ? body.trxId.trim() : '';
    const trxIdUpper = trxIdRaw.toUpperCase().replace(/\s+/g, '');
    const screenshotUrl = typeof body.screenshotUrl === 'string' ? body.screenshotUrl.trim() : '';
    const screenshotMimeType = typeof body.screenshotMimeType === 'string' ? body.screenshotMimeType.trim().toLowerCase() : '';
    const screenshotFileSize = Number(body.screenshotFileSize || 0);
    const rawServices = Array.isArray(body.services) ? body.services : [];

    if (!targetPostId || targetPostId.length > 128) {
      res.status(400).json({ error: 'সঠিক পোস্ট বা ভিডিও নির্বাচন করা হয়নি।' });
      return;
    }
    if (!['bkash', 'nagad', 'rocket'].includes(paymentMethod)) {
      res.status(400).json({ error: 'অবৈধ পেমেন্ট মেথড নির্বাচন করা হয়েছে।' });
      return;
    }
    if (!/^[A-Z0-9_-]{4,64}$/.test(trxIdUpper)) {
      res.status(400).json({ error: 'সঠিক Transaction ID প্রদান করুন (৪–৬৪ অক্ষর; শুধুমাত্র A-Z, 0-9, _ বা -)।' });
      return;
    }
    if (!screenshotUrl || !/^(\/(?!\/)|https?:\/\/)/i.test(screenshotUrl)) {
      res.status(400).json({ error: 'পেমেন্ট স্ক্রিনশট আপলোড করা আবশ্যক।' });
      return;
    }
    const allowedScreenshotMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (screenshotMimeType && !allowedScreenshotMimes.has(screenshotMimeType)) {
      res.status(400).json({ error: 'শুধুমাত্র JPG, JPEG, PNG অথবা WEBP স্ক্রিনশট গ্রহণযোগ্য।' });
      return;
    }
    if (screenshotFileSize > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'স্ক্রিনশট ফাইলের সাইজ সর্বোচ্চ 10MB হতে পারবে।' });
      return;
    }
    if (rawServices.length === 0 || rawServices.length > 5) {
      res.status(400).json({ error: 'কমপক্ষে একটি Boost সার্ভিস নির্বাচন করুন।' });
      return;
    }

    const fsHeaders = { Authorization: `Bearer ${bearerToken}` };
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

    const [pricingResp, paymentsResp, postResp, trxResp] = await Promise.all([
      fetch(`${baseUrl}/boostSettings/pricing`, { headers: fsHeaders, signal: AbortSignal.timeout(7000) }),
      fetch(`${baseUrl}/boostSettings/payments`, { headers: fsHeaders, signal: AbortSignal.timeout(7000) }),
      fetch(`${baseUrl}/posts/${encodeURIComponent(targetPostId)}`, { headers: fsHeaders, signal: AbortSignal.timeout(7000) }),
      fetch(`${baseUrl}/boostTrxRegistry/${encodeURIComponent(`${paymentMethod}_${trxIdUpper}`)}`, { headers: fsHeaders, signal: AbortSignal.timeout(7000) }),
    ]);

    if (trxResp.ok) {
      res.status(409).json({ error: 'এই Transaction ID ইতিমধ্যে জমা দেওয়া হয়েছে। অনুগ্রহ করে সঠিক নতুন TrxID দিন।' });
      return;
    }
    if (trxResp.status !== 404) {
      res.status(503).json({ error: 'Transaction ID যাচাই করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।' });
      return;
    }

    if (!pricingResp.ok || !paymentsResp.ok) {
      res.status(503).json({ error: 'এডমিন এখনো Boost পেমেন্ট বা প্রাইসিং সেটিংস কনফিগার করেননি।' });
      return;
    }
    if (!postResp.ok) {
      res.status(404).json({ error: 'নির্বাচিত পোস্ট বা ভিডিওটি আর পাওয়া যাচ্ছে না।' });
      return;
    }

    const pricingData = decodeFirestoreDoc(await pricingResp.json().catch(() => null));
    const paymentsData = decodeFirestoreDoc(await paymentsResp.json().catch(() => null));
    const postData = decodeFirestoreDoc(await postResp.json().catch(() => null));

    if (!pricingData || !paymentsData || !postData) {
      res.status(400).json({ error: 'Boost সেটিংস বা পোস্ট ডেটা পড়া যায়নি।' });
      return;
    }

    // Check target post ownership eligibility (owners, authorized admins, or when admin enables promoting others' posts)
    const postOwnerId = String(postData.authorId || postData.userId || '');
    const allowOthers = Boolean(pricingData.allowPromotionOnOtherUsersPosts);
    if (!allowOthers && postOwnerId !== callerUid) {
      const callerIsAdmin = await isFirestoreAdmin(callerUid, bearerToken);
      if (!callerIsAdmin) {
        res.status(403).json({ error: 'আপনি শুধুমাত্র আপনার নিজের পোস্ট বা ভিডিও Boost করতে পারবেন।' });
        return;
      }
    }

    // Validate selected payment method is enabled, visible, and configured by Admin
    const methodCfg = paymentsData.methods?.[paymentMethod];
    const destNumber = typeof methodCfg?.number === 'string' ? methodCfg.number.trim() : '';
    if (!methodCfg || methodCfg.enabled !== true || methodCfg.visible !== true || !destNumber) {
      res.status(400).json({ error: 'নির্বাচিত পেমেন্ট মেথডটি বর্তমানে বন্ধ বা অনুপলব্ধ।' });
      return;
    }

    // Recompute authoritative pricing from Firestore boostSettings/pricing
    const multiplierRaw = Number(pricingData.discountMultiplier);
    const multiplier = Number.isFinite(multiplierRaw) && multiplierRaw > 0 && multiplierRaw <= 2 ? multiplierRaw : 0.5;
    const currency = pricingData.currency === 'USD' ? 'USD' : 'BDT';
    const allowMultiple = pricingData.allowMultipleServicesPerOrder !== false;

    if (!allowMultiple && rawServices.length > 1) {
      res.status(400).json({ error: 'প্রতি অর্ডারে শুধুমাত্র একটি Boost সার্ভিস নেওয়া যাবে।' });
      return;
    }

    const seenTypes = new Set<string>();
    const validatedServices: any[] = [];
    let referenceTotalAmount = 0;
    let totalAmount = 0;

    for (const item of rawServices) {
      const sType = String(item?.serviceType || '').trim().toLowerCase();
      if (!['likes', 'comments', 'followers', 'saves', 'reposts'].includes(sType) || seenTypes.has(sType)) {
        res.status(400).json({ error: 'অবৈধ বা ডুপ্লিকেট Boost সার্ভিস নির্বাচন করা হয়েছে।' });
        return;
      }
      seenTypes.add(sType);

      const sCfg = pricingData.services?.[sType];
      if (!sCfg || sCfg.enabled !== true) {
        res.status(400).json({ error: `${sType} সার্ভিসটি বর্তমানে বন্ধ রয়েছে।` });
        return;
      }

      const packageId = typeof item?.packageId === 'string' && item.packageId.trim() ? item.packageId.trim() : null;
      const rawCustomQty = Number(item?.quantity);

      let qty = 0;
      let refTotal = 0;
      let subTotal = 0;
      let isCustom = false;
      let packageLabel: string | undefined;

      if (packageId) {
        const pkgs = Array.isArray(sCfg.packages) ? sCfg.packages : [];
        const pkg = pkgs.find((p: any) => p?.id === packageId && p?.enabled !== false);
        if (!pkg) {
          res.status(400).json({ error: `${sCfg.label || sType}-এর নির্বাচিত প্যাকেজটি বর্তমানে উপলব্ধ নয়।` });
          return;
        }
        qty = Math.max(1, Math.floor(Number(pkg.quantity) || 0));
        packageLabel = typeof pkg.label === 'string' && pkg.label.trim() ? pkg.label.trim() : undefined;
        const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
        const pkgRef = Number(pkg.referencePrice) > 0 ? Number(pkg.referencePrice) : unitRef * qty;
        refTotal = roundBoostMoney(pkgRef);
        const hasFixed = pkg.fixedPrice !== undefined && pkg.fixedPrice !== null && Number.isFinite(Number(pkg.fixedPrice)) && Number(pkg.fixedPrice) >= 0;
        subTotal = hasFixed ? roundBoostMoney(Number(pkg.fixedPrice)) : roundBoostMoney(refTotal * multiplier);
      } else {
        isCustom = true;
        if (sCfg.customEnabled !== true) {
          res.status(400).json({ error: `${sCfg.label || sType}-এ কাস্টম পরিমাণ বন্ধ রয়েছে।` });
          return;
        }
        if (!Number.isFinite(rawCustomQty) || !Number.isInteger(rawCustomQty) || rawCustomQty < 1) {
          res.status(400).json({ error: `${sCfg.label || sType}-এর কাস্টম পরিমাণ কমপক্ষে ১ হতে হবে।` });
          return;
        }
        // Allow unlimited custom quantity above 1 (no artificial max cap)
        const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
        if (unitRef <= 0) {
          res.status(400).json({ error: `${sCfg.label || sType}-এর ইউনিট রেফারেন্স মূল্য এখনো সেট করা হয়নি।` });
          return;
        }
        qty = rawCustomQty;
        refTotal = roundBoostMoney(qty * unitRef);
        subTotal = roundBoostMoney(refTotal * multiplier);
      }

      if (subTotal <= 0) {
        res.status(400).json({ error: `${sCfg.label || sType}-এর মূল্য ০ এর বেশি হতে হবে।` });
        return;
      }

      referenceTotalAmount = roundBoostMoney(referenceTotalAmount + refTotal);
      totalAmount = roundBoostMoney(totalAmount + subTotal);

      validatedServices.push({
        serviceType: sType,
        label: String(sCfg.label || sType),
        packageId,
        ...(packageLabel ? { packageLabel } : {}),
        isCustom,
        requestedQuantity: qty,
        deliveredQuantity: 0,
        remainingQuantity: qty,
        unitReferencePrice: qty > 0 ? roundBoostMoney((refTotal / qty) * 100) / 100 : 0,
        unitPrice: qty > 0 ? roundBoostMoney((subTotal / qty) * 100) / 100 : 0,
        referenceTotal: refTotal,
        subtotal: subTotal,
        fulfillmentStatus: 'Pending',
      });
    }

    if (totalAmount <= 0) {
      res.status(400).json({ error: 'মোট মূল্য ০ এর বেশি হতে হবে।' });
      return;
    }

    const reportedPaid = Number(body.amountPaidReported ?? totalAmount);
    if (!Number.isFinite(reportedPaid) || Math.abs(reportedPaid - totalAmount) > 0.5) {
      res.status(400).json({
        error: `মূল্য পরিবর্তন হয়েছে বা মেলেনি। বর্তমান মোট প্রদেয় পরিমাণ: ${currency === 'USD' ? '$' : '৳'}${totalAmount}`,
        expectedTotalAmount: totalAmount,
      });
      return;
    }

    res.json({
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
    });
  } catch (err: any) {
    console.error('[Boost validate-order] error:', err);
    res.status(500).json({ error: 'অর্ডার যাচাই করতে সার্ভার সমস্যা হয়েছে। আবার চেষ্টা করুন।' });
  }
});

// ============================================================================
// Android App (APK) Release System — Admin Upload to Telegram & Direct Download
// ============================================================================
const ACTIVE_APK_META_FILE = path.join(DATA_DIR, 'social-city-active-apk.json');
const APK_CHUNK_TMP_DIR = path.join(DATA_DIR, 'social-city-apk-chunks');
fs.mkdirSync(APK_CHUNK_TMP_DIR, { recursive: true });

// Public Telegram Cloud Bot API caps individual getFile downloads at 20 MB.
// By automatically splitting larger APKs into ordered 18 MB parts inside the
// existing Telegram Storage Channel, admins can upload APKs of ANY size and
// users download one seamless byte-for-byte identical .apk file.
const TELEGRAM_CLOUD_APK_PART_BYTES = 18 * 1024 * 1024;
const TELEGRAM_LOCAL_APK_PART_BYTES = 1900 * 1024 * 1024;
const TELEGRAM_FILE_ID_REGEX = /^[A-Za-z0-9_-]{8,256}$/;

interface ApkTelegramPart {
  index: number;
  fileId: string;
  messageId: number;
  chatId: string;
  size: number;
}

interface ActiveApkMetadata {
  fileName: string;
  versionName: string;
  releaseNotes: string;
  fileSize: number;
  mimeType: string;
  telegramFileId: string;
  telegramMessageId: number;
  telegramChatId: string;
  partCount: number;
  parts: ApkTelegramPart[];
  sha256?: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByUsername: string;
}

let cachedActiveApk: ActiveApkMetadata | null = null;
let apkFirestoreNextCheckAt = 0;
let apkLastDeletedAtMs = 0;
const adminUidVerifyCache = new Map<string, { ok: boolean; expiresAt: number }>();

const APK_FS_SYNC_OK_TTL_MS = 30_000;
const APK_FS_SYNC_ERR_TTL_MS = 60_000;
const ADMIN_CACHE_OK_TTL_MS = 60_000;
const ADMIN_CACHE_DENY_TTL_MS = 10_000;
const APK_TG_UPLOAD_CONCURRENCY = 2;

function sanitizeApkFileName(raw: string): string {
  const base = path.basename(String(raw || 'social-city.apk')).trim();
  const cleaned = base
    .replace(/[^\w.\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^\.+/, '');
  const withExt = cleaned.toLowerCase().endsWith('.apk') ? cleaned : `${cleaned || 'social-city'}.apk`;
  return withExt.slice(0, 120);
}

function normalizeApkMetadata(raw: any): ActiveApkMetadata | null {
  if (!raw || typeof raw !== 'object') return null;

  const fallbackChatId = String(raw.telegramChatId || '');
  let parts: ApkTelegramPart[] = [];

  if (Array.isArray(raw.parts) && raw.parts.length > 0) {
    const parsedParts: ApkTelegramPart[] = [];
    for (let i = 0; i < raw.parts.length; i++) {
      const p = raw.parts[i];
      const fileId = typeof p?.fileId === 'string' ? p.fileId.trim() : '';
      const size = Math.max(0, Number(p?.size) || 0);
      if (!TELEGRAM_FILE_ID_REGEX.test(fileId) || size <= 0) {
        return null;
      }
      parsedParts.push({
        index: Number.isInteger(Number(p?.index)) ? Number(p.index) : i,
        fileId,
        messageId: Number(p?.messageId) || 0,
        chatId: String(p?.chatId || fallbackChatId),
        size,
      });
    }
    parsedParts.sort((a, b) => a.index - b.index);
    parts = parsedParts;
  } else if (
    typeof raw.telegramFileId === 'string' &&
    TELEGRAM_FILE_ID_REGEX.test(raw.telegramFileId)
  ) {
    const fileSize = Math.max(0, Number(raw.fileSize) || 0);
    parts = [
      {
        index: 0,
        fileId: raw.telegramFileId,
        messageId: Number(raw.telegramMessageId) || 0,
        chatId: fallbackChatId,
        size: fileSize,
      },
    ];
  }

  if (parts.length === 0) return null;

  const partsTotalSize = parts.reduce((sum, p) => sum + p.size, 0);
  const declaredFileSize = Math.max(0, Number(raw.fileSize) || 0);
  const fileSize = parts.length > 1 ? partsTotalSize : declaredFileSize || partsTotalSize;

  return {
    fileName: sanitizeApkFileName(String(raw.fileName || 'social-city.apk')),
    versionName: String(raw.versionName || '').slice(0, 40),
    releaseNotes: String(raw.releaseNotes || '').slice(0, 600),
    fileSize,
    mimeType: 'application/vnd.android.package-archive',
    telegramFileId: parts[0].fileId,
    telegramMessageId: parts[0].messageId,
    telegramChatId: parts[0].chatId || fallbackChatId,
    partCount: parts.length,
    parts,
    sha256: typeof raw.sha256 === 'string' ? raw.sha256.slice(0, 80) : undefined,
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
    updatedByUid: String(raw.updatedByUid || ''),
    updatedByUsername: String(raw.updatedByUsername || 'admin'),
  };
}

function loadActiveApkFromDisk(): ActiveApkMetadata | null {
  if (cachedActiveApk && cachedActiveApk.parts.length > 0) return cachedActiveApk;
  try {
    if (!fs.existsSync(ACTIVE_APK_META_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(ACTIVE_APK_META_FILE, 'utf8'));
    if (raw && raw.deleted === true && Number(raw.deletedAtMs) > 0) {
      apkLastDeletedAtMs = Math.max(apkLastDeletedAtMs, Number(raw.deletedAtMs));
      return null;
    }
    const normalized = normalizeApkMetadata(raw);
    if (normalized) {
      cachedActiveApk = normalized;
      return cachedActiveApk;
    }
  } catch {}
  return null;
}

function persistActiveApkToDisk(meta: ActiveApkMetadata | null): void {
  cachedActiveApk = meta;
  try {
    const tmp = `${ACTIVE_APK_META_FILE}.tmp`;
    if (!meta) {
      apkLastDeletedAtMs = Date.now();
      fs.writeFileSync(tmp, JSON.stringify({ deleted: true, deletedAtMs: apkLastDeletedAtMs }), 'utf8');
      fs.renameSync(tmp, ACTIVE_APK_META_FILE);
      return;
    }
    fs.writeFileSync(tmp, JSON.stringify(meta), 'utf8');
    fs.renameSync(tmp, ACTIVE_APK_META_FILE);
  } catch {}
}

async function resolveActiveApkMetadata(): Promise<ActiveApkMetadata | null> {
  // Use fast in-memory/disk cache with TTL so /api/app/info and /api/app/download respond in <5ms
  const diskMeta = loadActiveApkFromDisk();
  const now = Date.now();
  if (now < apkFirestoreNextCheckAt) {
    return diskMeta;
  }

  try {
    const fsUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/appSettings/androidApk`;
    const resp = await fetch(fsUrl, { signal: AbortSignal.timeout(2500) });
    if (resp.ok) {
      apkFirestoreNextCheckAt = now + APK_FS_SYNC_OK_TTL_MS;
      const decoded = decodeFirestoreDoc(await resp.json().catch(() => null));
      const fsMeta = normalizeApkMetadata(decoded);
      if (fsMeta) {
        const fsTs = Date.parse(fsMeta.updatedAt) || 0;
        if (apkLastDeletedAtMs > fsTs) {
          return null;
        }
        const diskTs = diskMeta ? Date.parse(diskMeta.updatedAt) || 0 : 0;
        if (diskMeta && diskTs > fsTs) {
          return diskMeta;
        }
        persistActiveApkToDisk(fsMeta);
        return fsMeta;
      }
    } else {
      apkFirestoreNextCheckAt = now + (resp.status === 404 ? APK_FS_SYNC_OK_TTL_MS : APK_FS_SYNC_ERR_TTL_MS);
    }
  } catch {
    apkFirestoreNextCheckAt = now + APK_FS_SYNC_ERR_TTL_MS;
  }
  return diskMeta;
}

function deleteTelegramPartsBestEffort(parts: ApkTelegramPart[], defaultChannelId: string): void {
  for (const part of parts) {
    if (part.messageId > 0) {
      callTelegramApi(
        'deleteMessage',
        () => ({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: part.chatId || defaultChannelId,
            message_id: part.messageId,
          }),
        }),
        1
      ).catch(() => {});
    }
    try {
      const oldPaths = getCacheFilePaths(part.fileId);
      cachedMediaIndex.delete(part.fileId);
      fsp.unlink(oldPaths.binPath).catch(() => {});
      fsp.unlink(oldPaths.metaPath).catch(() => {});
    } catch {}
  }
}

async function requireAdminBearer(req: AuthedRequest, res: Response): Promise<string | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুমোদন ব্যর্থ: প্রথমে এডমিন অ্যাকাউন্টে লগইন করুন।' });
    return null;
  }
  const bearerToken = authHeader.slice('Bearer '.length).trim();
  if (!bearerToken || bearerToken.startsWith('sc_sess.')) {
    res.status(401).json({ error: 'মূল Firebase এডমিন সেশন টোকেন প্রয়োজন।' });
    return null;
  }
  try {
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified?.uid || verified.uid.startsWith('demo_user_')) {
      res.status(401).json({ error: 'অবৈধ এডমিন সেশন।' });
      return null;
    }
    const now = Date.now();
    const cached = adminUidVerifyCache.get(verified.uid);
    let adminOk: boolean;
    if (cached && cached.expiresAt > now) {
      adminOk = cached.ok;
    } else {
      adminOk = await isFirestoreAdmin(verified.uid, bearerToken);
      adminUidVerifyCache.set(verified.uid, {
        ok: adminOk,
        expiresAt: now + (adminOk ? ADMIN_CACHE_OK_TTL_MS : ADMIN_CACHE_DENY_TTL_MS),
      });
    }
    if (!adminOk) {
      res.status(403).json({ error: 'শুধুমাত্র অনুমোদিত এডমিন এই কাজটি করতে পারবেন।' });
      return null;
    }
    req.authUser = verified;
    return bearerToken;
  } catch {
    res.status(401).json({ error: 'এডমিন সেশন যাচাই করা যায়নি।' });
    return null;
  }
}

async function hasZipMagicHeader(filePath: string): Promise<boolean> {
  let fh: fsp.FileHandle | null = null;
  try {
    fh = await fsp.open(filePath, 'r');
    const buf = Buffer.alloc(4);
    const { bytesRead } = await fh.read(buf, 0, 4, 0);
    if (bytesRead < 4) return false;
    // Standard Android APK files are ZIP archives starting with PK\x03\x04
    return buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {});
  }
}

interface ApkChunkSession {
  uploadId: string;
  uid: string;
  username: string;
  fileName: string;
  versionName: string;
  releaseNotes: string;
  totalSize: number;
  totalChunks: number;
  receivedChunks: Set<number>;
  dirPath: string;
  createdAt: number;
}

interface ApkUploadJob {
  jobId: string;
  uid: string;
  status: 'processing' | 'done' | 'error';
  stage: string;
  progress: number;
  apk?: ActiveApkMetadata;
  error?: string;
  createdAt: number;
}

const apkChunkSessions = new Map<string, ApkChunkSession>();
const apkUploadJobs = new Map<string, ApkUploadJob>();
const apkDownloadLimiter = createRateLimiter('apk_download', 60, 60_000);

setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, session] of apkChunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      apkChunkSessions.delete(id);
      fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
    }
  }
  const jobCutoff = Date.now() - 30 * 60 * 1000;
  for (const [jobId, job] of apkUploadJobs.entries()) {
    if (job.createdAt < jobCutoff) {
      apkUploadJobs.delete(jobId);
    }
  }
}, 15 * 60 * 1000).unref();

// Public APK info (zero secrets exposed; no artificial file-size limit)
app.get('/api/app/info', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = getTelegramConfig();
  const active = await resolveActiveApkMetadata();
  res.json({
    ok: true,
    available: Boolean(active && active.parts.length > 0),
    unlimitedSize: true,
    maxUploadBytes: null,
    partSizeBytes: cfg.isLocalBotApi ? TELEGRAM_LOCAL_APK_PART_BYTES : TELEGRAM_CLOUD_APK_PART_BYTES,
    storageMode: cfg.isLocalBotApi ? 'local-bot-api' : 'telegram-cloud-multipart',
    telegramConfigured: Boolean(cfg.botToken),
    apk: active
      ? {
          fileName: active.fileName,
          versionName: active.versionName,
          releaseNotes: active.releaseNotes,
          fileSize: active.fileSize,
          partCount: active.partCount,
          updatedAt: active.updatedAt,
          updatedByUsername: active.updatedByUsername,
          downloadUrl: '/api/app/download',
        }
      : null,
  });
});

// Admin-only: initialize chunked APK upload (accepts any valid .apk size)
app.post('/api/app/upload-init', mediaMutationLimiter, express.json({ limit: '64kb' }), async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  try {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'TELEGRAM_BOT_TOKEN সার্ভার এনভায়রনমেন্টে সেট করা হয়নি।' });
      return;
    }

    const body = req.body || {};
    const rawFileName = String(body.fileName || '').trim();
    if (!rawFileName.toLowerCase().endsWith('.apk')) {
      res.status(415).json({ error: 'শুধুমাত্র বৈধ Android .apk ফাইল আপলোড করা যাবে।' });
      return;
    }
    const fileName = sanitizeApkFileName(rawFileName);
    const totalSize = Number(body.totalSize || 0);
    const totalChunks = Number(body.totalChunks || 1);
    const versionName = String(body.versionName || '').trim().slice(0, 40);
    const releaseNotes = String(body.releaseNotes || '').trim().slice(0, 600);
    const username = String(body.username || req.authUser?.email?.split('@')[0] || 'admin').slice(0, 60);

    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      res.status(400).json({ error: 'নির্বাচিত APK ফাইলটি খালি বা অবৈধ।' });
      return;
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 20000) {
      res.status(400).json({ error: 'অবৈধ chunk সংখ্যা।' });
      return;
    }

    const uploadId = `apk_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const baseDir = path.resolve(APK_CHUNK_TMP_DIR);
    const dirPath = path.resolve(baseDir, uploadId);
    if (!dirPath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: 'অবৈধ আপলোড পাথ।' });
      return;
    }
    await fsp.mkdir(dirPath, { recursive: true });

    apkChunkSessions.set(uploadId, {
      uploadId,
      uid: req.authUser!.uid,
      username,
      fileName,
      versionName,
      releaseNotes,
      totalSize,
      totalChunks,
      receivedChunks: new Set<number>(),
      dirPath,
      createdAt: Date.now(),
    });

    res.json({ ok: true, uploadId, fileName });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'APK আপলোড শুরু করা যায়নি।' });
  }
});

// Admin-only: upload single APK chunk
app.post('/api/app/upload-chunk', chunkUploadLimiter, chunkUpload.single('chunk'), async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  try {
    const uploadId = String(req.body?.uploadId || '');
    const chunkIndex = Number(req.body?.chunkIndex);
    const session = apkChunkSessions.get(uploadId);

    if (!session || session.uid !== req.authUser!.uid) {
      res.status(404).json({ error: 'APK আপলোড সেশন পাওয়া যায়নি বা অনুমোদিত নয়।' });
      return;
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      res.status(400).json({ error: 'অবৈধ chunk ইনডেক্স।' });
      return;
    }
    if (!req.file?.buffer) {
      res.status(400).json({ error: 'Chunk ডেটা পাওয়া যায়নি।' });
      return;
    }

    const resolvedDir = path.resolve(session.dirPath);
    const chunkPath = path.resolve(resolvedDir, `${chunkIndex}.part`);
    if (!chunkPath.startsWith(resolvedDir + path.sep)) {
      res.status(400).json({ error: 'অবৈধ ফাইল পাথ।' });
      return;
    }

    // Fast-fail if the very first chunk isn't a valid ZIP/APK archive header
    if (chunkIndex === 0) {
      const buf = req.file.buffer;
      if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
        res.status(415).json({ error: 'নির্বাচিত ফাইলটি বৈধ Android APK (ZIP প্যাকেজ) নয়।' });
        return;
      }
    }

    await fsp.writeFile(chunkPath, req.file.buffer);
    session.receivedChunks.add(chunkIndex);

    res.json({
      ok: true,
      chunkIndex,
      receivedCount: session.receivedChunks.size,
      totalChunks: session.totalChunks,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'APK chunk আপলোড ব্যর্থ হয়েছে।' });
  }
});

// Admin-only: verify ZIP/APK signature, split seamlessly into <=18MB parts for Telegram Cloud Storage, and replace active APK
app.post('/api/app/upload-complete', mediaMutationLimiter, express.json({ limit: '64kb' }), async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  const uploadId = String(req.body?.uploadId || '');
  const session = apkChunkSessions.get(uploadId);
  if (!session || session.uid !== req.authUser!.uid) {
    res.status(404).json({ error: 'APK আপলোড সেশন পাওয়া যায়নি বা অনুমোদিত নয়।' });
    return;
  }

  for (let i = 0; i < session.totalChunks; i++) {
    if (!session.receivedChunks.has(i)) {
      res.status(400).json({ error: `Chunk #${i} অনুপস্থিত। অনুগ্রহ করে পুনরায় চেষ্টা করুন।`, missingChunk: i });
      return;
    }
  }

  apkChunkSessions.delete(uploadId);
  const jobId = `apkjob_${Date.now()}_${crypto.randomBytes(5).toString('hex')}`;
  const job: ApkUploadJob = {
    jobId,
    uid: session.uid,
    status: 'processing',
    stage: 'APK ফাইল যাচাই করা হচ্ছে...',
    progress: 56,
    createdAt: Date.now(),
  };
  apkUploadJobs.set(jobId, job);

  void (async () => {
    const cfg = getTelegramConfig();
    const partLimitBytes = cfg.isLocalBotApi ? TELEGRAM_LOCAL_APK_PART_BYTES : TELEGRAM_CLOUD_APK_PART_BYTES;
    const estimatedParts = Math.max(1, Math.ceil(session.totalSize / partLimitBytes));
    const isMultiPart = estimatedParts > 1;
    const baseName = session.fileName.replace(/\.apk$/i, '');

    const uploadedParts: ApkTelegramPart[] = [];
    const inFlightUploads = new Set<Promise<void>>();
    const pendingTempFiles = new Set<string>();
    let currentPartPath: string | null = null;
    let currentPartFd: fsp.FileHandle | null = null;
    let currentPartSize = 0;
    let totalBytesProcessed = 0;
    let completedPartsCount = 0;
    let firstUploadErr: any = null;
    const sha256 = crypto.createHash('sha256');
    let firstPartCacheSource: string | null = null;

    const updateProgressStage = (activeLabel?: string) => {
      if (isMultiPart) {
        job.stage =
          activeLabel ||
          `Telegram Storage-এ আপলোড হচ্ছে (${completedPartsCount}/${estimatedParts} সম্পন্ন)...`;
      } else {
        job.stage = 'Telegram Storage-এ আপলোড হচ্ছে...';
      }
      job.progress = Math.min(97, Math.round(58 + (completedPartsCount / estimatedParts) * 39));
    };

    const uploadFinishedPart = async (partIndex: number, filePath: string, byteSize: number) => {
      updateProgressStage(
        isMultiPart
          ? `Telegram Storage-এ আপলোড হচ্ছে (পার্ট ${partIndex + 1}/${estimatedParts})...`
          : 'Telegram Storage-এ আপলোড হচ্ছে...'
      );

      const partFileName = isMultiPart
        ? `${baseName}.part${String(partIndex + 1).padStart(3, '0')}.apkpart`
        : session.fileName;
      const partMime = isMultiPart ? 'application/octet-stream' : 'application/vnd.android.package-archive';

      const captionLines = [
        isMultiPart ? '#app_apk_part #social_city_android' : '#app_apk #social_city_android',
        `File: ${session.fileName}`,
        isMultiPart ? `Part: ${partIndex + 1}/${estimatedParts}` : '',
        session.versionName ? `Version: ${session.versionName}` : '',
        `UploadedBy: @${session.username}`,
        partIndex === 0 && session.releaseNotes ? `Notes: ${session.releaseNotes.slice(0, 200)}` : '',
      ].filter(Boolean);
      const tgCaption = captionLines.join('\n').slice(0, 1000);

      const msgResult = await callTelegramApi('sendDocument', async () => {
        const blob = await openAsBlob(filePath, { type: partMime });
        const form = new FormData();
        form.append('chat_id', cfg.channelId);
        form.append('caption', tgCaption);
        form.append('document', blob, partFileName);
        return { method: 'POST', body: form };
      });

      const docObj = msgResult?.document;
      if (!docObj?.file_id) {
        throw new Error(`Telegram Storage থেকে পার্ট ${partIndex + 1}-এর file_id পাওয়া যায়নি।`);
      }

      uploadedParts.push({
        index: partIndex,
        fileId: String(docObj.file_id),
        messageId: Number(msgResult.message_id) || 0,
        chatId: String(msgResult.chat?.id || cfg.channelId),
        size: byteSize,
      });

      completedPartsCount += 1;
      updateProgressStage();
    };

    try {
      const firstChunkPath = path.resolve(session.dirPath, '0.part');
      const validZip = await hasZipMagicHeader(firstChunkPath);
      if (!validZip) {
        throw new Error('নির্বাচিত ফাইলটি বৈধ Android APK (ZIP প্যাকেজ) নয়।');
      }

      const openNextPart = async (partIdx: number) => {
        const pPath = path.resolve(
          UPLOAD_TMP_DIR,
          `apk_part_${Date.now()}_${partIdx}_${crypto.randomBytes(4).toString('hex')}.bin`
        );
        pendingTempFiles.add(pPath);
        currentPartPath = pPath;
        currentPartFd = await fsp.open(pPath, 'w');
        currentPartSize = 0;
      };

      const enqueueCurrentPart = async (partIdx: number) => {
        if (!currentPartFd || !currentPartPath) return;
        const pathToUpload = currentPartPath;
        const sizeToUpload = currentPartSize;
        await currentPartFd.close();
        currentPartFd = null;
        currentPartPath = null;
        currentPartSize = 0;

        if (sizeToUpload <= 0) {
          pendingTempFiles.delete(pathToUpload);
          await fsp.unlink(pathToUpload).catch(() => {});
          return;
        }

        if (firstUploadErr) {
          pendingTempFiles.delete(pathToUpload);
          await fsp.unlink(pathToUpload).catch(() => {});
          throw firstUploadErr;
        }

        const task = (async () => {
          try {
            await uploadFinishedPart(partIdx, pathToUpload, sizeToUpload);
            if (!isMultiPart && partIdx === 0) {
              firstPartCacheSource = pathToUpload;
            } else {
              pendingTempFiles.delete(pathToUpload);
              await fsp.unlink(pathToUpload).catch(() => {});
            }
          } catch (err) {
            if (!firstUploadErr) firstUploadErr = err;
            pendingTempFiles.delete(pathToUpload);
            await fsp.unlink(pathToUpload).catch(() => {});
          }
        })();

        inFlightUploads.add(task);
        void task.finally(() => {
          inFlightUploads.delete(task);
        });

        while (inFlightUploads.size >= APK_TG_UPLOAD_CONCURRENCY) {
          await Promise.race(inFlightUploads);
          if (firstUploadErr) throw firstUploadErr;
        }
      };

      let partIndex = 0;
      await openNextPart(partIndex);

      for (let i = 0; i < session.totalChunks; i++) {
        if (firstUploadErr) throw firstUploadErr;
        const chunkPath = path.resolve(session.dirPath, `${i}.part`);
        const chunkBuf = await fsp.readFile(chunkPath);
        await fsp.unlink(chunkPath).catch(() => {});

        sha256.update(chunkBuf);
        totalBytesProcessed += chunkBuf.length;

        let offset = 0;
        while (offset < chunkBuf.length) {
          if (!currentPartFd) {
            await openNextPart(partIndex);
          }
          const remainingInPart = partLimitBytes - currentPartSize;
          const take = Math.min(remainingInPart, chunkBuf.length - offset);
          await currentPartFd!.write(chunkBuf, offset, take);
          currentPartSize += take;
          offset += take;

          if (currentPartSize >= partLimitBytes) {
            await enqueueCurrentPart(partIndex);
            partIndex++;
          }
        }
      }

      if (currentPartSize > 0) {
        await enqueueCurrentPart(partIndex);
      } else if (currentPartFd) {
        await currentPartFd.close().catch(() => {});
        currentPartFd = null;
        if (currentPartPath) {
          pendingTempFiles.delete(currentPartPath);
          await fsp.unlink(currentPartPath).catch(() => {});
          currentPartPath = null;
        }
      }

      await Promise.all(Array.from(inFlightUploads));
      if (firstUploadErr) throw firstUploadErr;

      if (totalBytesProcessed <= 0 || uploadedParts.length === 0) {
        throw new Error('APK ফাইলটি খালি বা সংরক্ষণ করা যায়নি।');
      }

      // Guarantee strict byte-order regardless of which concurrent part finished first
      uploadedParts.sort((a, b) => a.index - b.index);

      const prevApk = await resolveActiveApkMetadata();

      const newMeta: ActiveApkMetadata = {
        fileName: session.fileName,
        versionName: session.versionName,
        releaseNotes: session.releaseNotes,
        fileSize: totalBytesProcessed,
        mimeType: 'application/vnd.android.package-archive',
        telegramFileId: uploadedParts[0].fileId,
        telegramMessageId: uploadedParts[0].messageId,
        telegramChatId: uploadedParts[0].chatId || cfg.channelId,
        partCount: uploadedParts.length,
        parts: uploadedParts,
        sha256: sha256.digest('hex'),
        updatedAt: new Date().toISOString(),
        updatedByUid: session.uid,
        updatedByUsername: session.username,
      };

      if (!isMultiPart && firstPartCacheSource && uploadedParts.length === 1) {
        await seedMediaCacheFromLocalFile({
          fileId: uploadedParts[0].fileId,
          sourcePath: firstPartCacheSource,
          filePath: newMeta.fileName,
          mimeType: newMeta.mimeType,
          size: totalBytesProcessed,
        });
      }

      apkLastDeletedAtMs = 0;
      apkFirestoreNextCheckAt = Date.now() + APK_FS_SYNC_OK_TTL_MS;
      persistActiveApkToDisk(newMeta);

      // Best-effort cleanup of previous APK parts only AFTER new APK is safely active
      if (prevApk) {
        const newIds = new Set(uploadedParts.map((p) => p.fileId));
        const staleParts = prevApk.parts.filter((p) => !newIds.has(p.fileId));
        if (staleParts.length > 0) {
          deleteTelegramPartsBestEffort(staleParts, cfg.channelId);
        }
      }

      job.status = 'done';
      job.progress = 100;
      job.stage = 'সম্পন্ন ✓';
      job.apk = newMeta;
    } catch (err: any) {
      await Promise.allSettled(Array.from(inFlightUploads));
      console.error('APK upload error:', err?.message || err);
      // Roll back newly uploaded Telegram parts on partial failure so previous live APK stays intact
      if (uploadedParts.length > 0) {
        deleteTelegramPartsBestEffort(uploadedParts, cfg.channelId);
      }
      job.status = 'error';
      job.error = err?.message || 'APK আপলোড সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
    } finally {
      if (currentPartFd) {
        await currentPartFd.close().catch(() => {});
      }
      if (currentPartPath) {
        pendingTempFiles.delete(currentPartPath);
        await fsp.unlink(currentPartPath).catch(() => {});
      }
      for (const tempPath of pendingTempFiles) {
        await fsp.unlink(tempPath).catch(() => {});
      }
      if (firstPartCacheSource) {
        await fsp.unlink(firstPartCacheSource).catch(() => {});
      }
      await fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {});
    }
  })();

  res.status(202).json({ ok: true, pending: true, jobId });
});

// Admin-only: poll APK upload job status
app.get('/api/app/upload-status/:jobId', async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  const jobId = String(req.params.jobId || '');
  const job = apkUploadJobs.get(jobId);
  if (!job || job.uid !== req.authUser!.uid) {
    res.status(404).json({ error: 'আপলোড স্ট্যাটাস পাওয়া যায়নি।' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    apk: job.apk,
    error: job.error,
  });
});

// Admin-only: remove active APK & all Telegram parts (best-effort)
app.post('/api/app/delete', mediaMutationLimiter, async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  const prev = await resolveActiveApkMetadata();
  const cfg = getTelegramConfig();
  if (prev && prev.parts.length > 0 && cfg.botToken) {
    deleteTelegramPartsBestEffort(prev.parts, cfg.channelId);
  }
  apkFirestoreNextCheckAt = Date.now() + APK_FS_SYNC_ERR_TTL_MS;
  persistActiveApkToDisk(null);
  res.json({ ok: true });
});

async function writeChunkWithBackpressure(res: Response, chunk: Uint8Array): Promise<void> {
  if (res.writableEnded || res.destroyed) return;
  if (!res.write(chunk)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => {
        res.removeListener('close', onClose);
        resolve();
      };
      const onClose = () => {
        res.removeListener('drain', onDrain);
        reject(new Error('CLIENT_ABORT'));
      };
      res.once('drain', onDrain);
      res.once('close', onClose);
    });
  }
}

async function fetchTelegramPartStream(
  cfg: ReturnType<typeof getTelegramConfig>,
  fileId: string,
  localStart: number,
  localEnd: number,
  partSize: number,
  signal: AbortSignal
): Promise<{ resp: globalThis.Response; needsManualSlice: boolean }> {
  const isFullPart = localStart === 0 && localEnd === partSize - 1;
  const headers: Record<string, string> = {};
  if (!isFullPart) {
    headers.Range = `bytes=${localStart}-${localEnd}`;
  }

  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt++) {
    const resolved = await resolveTelegramFilePath(fileId);
    const url = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;
    const resp = await fetch(url, { method: 'GET', headers, signal });
    if (resp.ok || resp.status === 206) {
      const needsManualSlice = !isFullPart && resp.status === 200;
      return { resp, needsManualSlice };
    }
    lastStatus = resp.status;
    if (resp.status === 404 && attempt === 0) {
      filePathCache.delete(fileId);
      continue;
    }
    if (resp.status >= 500 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 400));
      continue;
    }
    break;
  }
  throw new Error(`Telegram part download failed (${lastStatus})`);
}

// Public direct APK download stream from Telegram Storage Server (supports single & multi-part, HEAD & Range)
async function handleApkDownload(req: Request, res: Response, isHead: boolean) {
  try {
    const active = await resolveActiveApkMetadata();
    if (!active || active.parts.length === 0) {
      res.status(404).json({ error: 'এখনো কোনো Android App (APK) আপলোড করা হয়নি।' });
      return;
    }

    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: 'Telegram Storage কনফিগার করা হয়নি।' });
      return;
    }

    const safeFileName = sanitizeApkFileName(active.fileName);
    const setApkHeaders = (contentLen?: number) => {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'no-store');
      if (contentLen !== undefined && contentLen >= 0) {
        res.setHeader('Content-Length', String(contentLen));
      }
    };

    // Fast path for single-part APKs cached on local disk
    if (active.parts.length === 1) {
      const singleFileId = active.parts[0].fileId;
      const diskCached = loadCachedMediaFromDisk(singleFileId);
      if (diskCached && diskCached.size > 0) {
        const rawRange = req.headers.range;
        const parsed = parseHttpRange(rawRange, diskCached.size);
        if (parsed === 'unsatisfiable') {
          res.status(416);
          res.setHeader('Content-Range', `bytes */${diskCached.size}`);
          res.end();
          return;
        }
        setApkHeaders(parsed ? parsed.end - parsed.start + 1 : diskCached.size);
        if (parsed) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${parsed.start}-${parsed.end}/${diskCached.size}`);
        } else {
          res.status(200);
        }
        if (isHead) {
          res.end();
          return;
        }
        const stream = parsed
          ? fs.createReadStream(diskCached.binPath, { start: parsed.start, end: parsed.end })
          : fs.createReadStream(diskCached.binPath);
        stream.on('error', () => {
          if (!res.headersSent) res.status(500);
          if (!res.writableEnded) res.end();
        });
        stream.pipe(res);
        return;
      }
    }

    // Unified single-part & multi-part streaming from Telegram Storage Server
    const totalSize =
      active.parts.length > 1
        ? active.parts.reduce((sum, p) => sum + p.size, 0)
        : active.fileSize || active.parts[0].size;

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    if (totalSize > 0) {
      const parsed = parseHttpRange(req.headers.range, totalSize);
      if (parsed === 'unsatisfiable') {
        res.status(416);
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        res.end();
        return;
      }

      const rangeStart = parsed ? parsed.start : 0;
      const rangeEnd = parsed ? parsed.end : totalSize - 1;
      const contentLen = rangeEnd - rangeStart + 1;

      setApkHeaders(contentLen);
      if (parsed) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${rangeStart}-${rangeEnd}/${totalSize}`);
      } else {
        res.status(200);
      }

      if (isHead) {
        res.end();
        return;
      }

      let cursor = 0;
      for (const part of active.parts) {
        const partGlobalStart = cursor;
        const partGlobalEnd = cursor + part.size - 1;
        cursor += part.size;

        if (partGlobalEnd < rangeStart) continue;
        if (partGlobalStart > rangeEnd) break;

        const localStart = Math.max(0, rangeStart - partGlobalStart);
        const localEnd = Math.min(part.size - 1, rangeEnd - partGlobalStart);
        const expectedBytes = localEnd - localStart + 1;

        const { resp: upstreamResp, needsManualSlice } = await fetchTelegramPartStream(
          cfg,
          part.fileId,
          localStart,
          localEnd,
          part.size,
          controller.signal
        );

        if (!upstreamResp.body) {
          throw new Error('Telegram Storage returned empty stream');
        }

        const reader = upstreamResp.body.getReader();
        let skipped = 0;
        let emitted = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value || value.byteLength === 0) continue;

            if (needsManualSlice) {
              let view = value;
              if (skipped < localStart) {
                const toSkip = Math.min(localStart - skipped, view.byteLength);
                skipped += toSkip;
                if (toSkip >= view.byteLength) continue;
                view = view.subarray(toSkip);
              }
              const remaining = expectedBytes - emitted;
              if (remaining <= 0) break;
              const slice = view.byteLength > remaining ? view.subarray(0, remaining) : view;
              await writeChunkWithBackpressure(res, slice);
              emitted += slice.byteLength;
              if (emitted >= expectedBytes) break;
            } else {
              await writeChunkWithBackpressure(res, value);
              emitted += value.byteLength;
            }
          }
        } finally {
          reader.cancel().catch(() => {});
        }
      }

      if (!res.writableEnded) res.end();
      return;
    }

    // Rare fallback when legacy single-part metadata had fileSize === 0
    const singleFileId = active.parts[0].fileId;
    let resolved = await resolveTelegramFilePath(singleFileId);
    const upstreamHeaders: Record<string, string> = {};
    if (req.headers.range) upstreamHeaders.Range = req.headers.range;
    let upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;
    let upstreamResp = await fetch(upstreamUrl, {
      method: isHead ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      signal: controller.signal,
    });
    if (upstreamResp.status === 404) {
      filePathCache.delete(singleFileId);
      resolved = await resolveTelegramFilePath(singleFileId);
      upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, '')}`;
      upstreamResp = await fetch(upstreamUrl, {
        method: isHead ? 'HEAD' : 'GET',
        headers: upstreamHeaders,
        signal: controller.signal,
      });
    }
    if (!upstreamResp.ok && upstreamResp.status !== 206) {
      res.status(upstreamResp.status).json({ error: 'Telegram Storage থেকে APK ডাউনলোড করা যায়নি।' });
      return;
    }
    const contentLength = Number(upstreamResp.headers.get('content-length') || resolved.fileSize || 0);
    const contentRange = upstreamResp.headers.get('content-range');
    setApkHeaders(contentLength > 0 ? contentLength : undefined);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    res.status(upstreamResp.status);
    if (isHead || !upstreamResp.body) {
      res.end();
      return;
    }
    const nodeStream = Readable.fromWeb(upstreamResp.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502);
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (err?.name === 'AbortError' || err?.message === 'CLIENT_ABORT') return;
    console.error('[APK download] error:', err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'APK ডাউনলোড করতে সার্ভার সমস্যা হয়েছে।' });
    } else if (!res.writableEnded) {
      res.destroy();
    }
  }
}

app.head('/api/app/download', apkDownloadLimiter, (req: Request, res: Response) => {
  void handleApkDownload(req, res, true);
});

app.get('/api/app/download', apkDownloadLimiter, (req: Request, res: Response) => {
  void handleApkDownload(req, res, false);
});

// ============================================================================
// Private Videos + Permanent Telegram Deleted Video Archive System
// ============================================================================
const PRIVATE_VIDEOS_FILE = path.join(DATA_DIR, 'social-city-private-videos.json');
const DELETED_VIDEO_ARCHIVE_FILE = path.join(DATA_DIR, 'social-city-deleted-video-archive.json');
const VIDEO_AUDIT_LOG_FILE = path.join(DATA_DIR, 'social-city-video-audit-logs.json');

const VIDEO_ACCESS_SECRET = crypto
  .createHash('sha256')
  .update(
    `sc_video_access_v1:${
      process.env.VIDEO_ACCESS_SECRET ||
      process.env.TELEGRAM_BOT_TOKEN ||
      crypto.randomBytes(32).toString('hex')
    }`
  )
  .digest();

const videoMutationLimiter = createRateLimiter('video_mut', 60, 60_000);
const privateVideosMap = new Map<string, Record<string, any>>();
const deletedArchiveMap = new Map<string, DeletedVideoArchiveEntry>();
const videoAuditLogs: VideoArchiveAuditLog[] = [];
const privateMediaFileOwners = new Map<string, string>(); // fileId -> ownerUid
const deletedMediaFileIds = new Set<string>();

interface DeletedVideoArchiveEntry {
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
  originalPost: Record<string, any>;
}

interface VideoArchiveAuditLog {
  id: string;
  action: 'SET_PRIVATE' | 'SET_PUBLIC' | 'SOFT_DELETE_VIDEO' | 'RETRY_DELETED_CAPTION' | 'RESTORE_DELETED_VIDEO';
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

function collectPostFileIds(post: Record<string, any> | null | undefined): string[] {
  if (!post || typeof post !== 'object') return [];
  const ids = new Set<string>();
  const addId = (raw: any) => {
    if (typeof raw === 'string' && TELEGRAM_FILE_ID_REGEX.test(raw.trim())) {
      ids.add(raw.trim());
    }
  };
  const extractFromUrl = (rawUrl: any) => {
    if (typeof rawUrl !== 'string') return;
    const match = rawUrl.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
    if (match?.[1]) ids.add(match[1]);
  };
  addId(post.telegramFileId);
  addId(post.coverTelegramFileId);
  extractFromUrl(post.videoUrl);
  extractFromUrl(post.imageUrl);
  extractFromUrl(post.coverImageUrl);
  extractFromUrl(post.audioUrl);
  addId(post.audioMediaMeta?.telegramFileId);
  if (Array.isArray(post.mediaItems)) {
    for (const item of post.mediaItems) {
      addId(item?.telegramFileId);
      addId(item?.coverTelegramFileId);
      extractFromUrl(item?.url);
      extractFromUrl(item?.coverImageUrl);
    }
  }
  return Array.from(ids);
}

function rebuildRestrictedMediaIndices() {
  privateMediaFileOwners.clear();
  for (const post of privateVideosMap.values()) {
    const ownerUid = String(post.authorId || '');
    if (!ownerUid) continue;
    for (const fid of collectPostFileIds(post)) {
      privateMediaFileOwners.set(fid, ownerUid);
    }
  }
  deletedMediaFileIds.clear();
  for (const entry of deletedArchiveMap.values()) {
    for (const fid of entry.mediaIds || []) {
      if (fid) deletedMediaFileIds.add(fid);
    }
    for (const fid of collectPostFileIds(entry.originalPost)) {
      deletedMediaFileIds.add(fid);
    }
  }
}

function loadVideoPrivacyStoresFromDisk() {
  try {
    if (fs.existsSync(PRIVATE_VIDEOS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PRIVATE_VIDEOS_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.id) privateVideosMap.set(String(item.id), item);
        }
      }
    }
  } catch {}
  try {
    if (fs.existsSync(DELETED_VIDEO_ARCHIVE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DELETED_VIDEO_ARCHIVE_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.videoId) deletedArchiveMap.set(String(item.videoId), item);
        }
      }
    }
  } catch {}
  try {
    if (fs.existsSync(VIDEO_AUDIT_LOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VIDEO_AUDIT_LOG_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        videoAuditLogs.push(...parsed.slice(0, 500));
      }
    }
  } catch {}
  rebuildRestrictedMediaIndices();
}

function persistPrivateVideosToDisk() {
  try {
    const tmp = `${PRIVATE_VIDEOS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(privateVideosMap.values())), 'utf8');
    fs.renameSync(tmp, PRIVATE_VIDEOS_FILE);
  } catch {}
}

function persistDeletedArchiveToDisk() {
  try {
    const tmp = `${DELETED_VIDEO_ARCHIVE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(deletedArchiveMap.values())), 'utf8');
    fs.renameSync(tmp, DELETED_VIDEO_ARCHIVE_FILE);
  } catch {}
}

function persistVideoAuditLogsToDisk() {
  try {
    const tmp = `${VIDEO_AUDIT_LOG_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(videoAuditLogs.slice(0, 500)), 'utf8');
    fs.renameSync(tmp, VIDEO_AUDIT_LOG_FILE);
  } catch {}
}

loadVideoPrivacyStoresFromDisk();

function signMediaAccessToken(fileId: string, uid: string, scope: 'private' | 'admin', ttlSec = 7200): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = `${fileId}.${uid}.${scope}.${exp}`;
  const sig = crypto.createHmac('sha256', VIDEO_ACCESS_SECRET).update(payload).digest('base64url');
  return `${exp}.${uid}.${scope}.${sig}`;
}

function verifyMediaAccessToken(token: string, fileId: string): { valid: boolean; uid: string; scope: 'private' | 'admin' } | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 4) return null;
    const [expStr, uid, scope, sig] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
    if (scope !== 'private' && scope !== 'admin') return null;
    const payload = `${fileId}.${uid}.${scope}.${exp}`;
    const expected = crypto.createHmac('sha256', VIDEO_ACCESS_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return { valid: true, uid, scope };
  } catch {
    return null;
  }
}

async function authorizeMediaFileStream(
  req: Request,
  fileId: string
): Promise<{ allowed: boolean; status: number; error: string; isRestricted: boolean }> {
  const isDeleted = deletedMediaFileIds.has(fileId);
  const privateOwner = privateMediaFileOwners.get(fileId);

  if (!isDeleted && !privateOwner) {
    return { allowed: true, status: 200, error: '', isRestricted: false };
  }

  // 1. Check short-lived signed query tokens
  const atok = typeof req.query.atok === 'string' ? req.query.atok.trim() : '';
  if (atok) {
    const verified = verifyMediaAccessToken(atok, fileId);
    if (verified && verified.scope === 'admin') {
      return { allowed: true, status: 200, error: '', isRestricted: true };
    }
  }
  const ptok = typeof req.query.ptok === 'string' ? req.query.ptok.trim() : '';
  if (!isDeleted && privateOwner && ptok) {
    const verified = verifyMediaAccessToken(ptok, fileId);
    if (verified && (verified.scope === 'admin' || verified.uid === privateOwner)) {
      return { allowed: true, status: 200, error: '', isRestricted: true };
    }
  }

  // 2. Check Authorization Bearer token (for direct API requests)
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer && !bearer.startsWith('sc_sess.')) {
      try {
        const user = await verifyFirebaseIdToken(bearer);
        if (user?.uid && !user.uid.startsWith('demo_user_')) {
          if (!isDeleted && privateOwner && user.uid === privateOwner) {
            return { allowed: true, status: 200, error: '', isRestricted: true };
          }
          const adminOk = await isFirestoreAdmin(user.uid, bearer);
          if (adminOk) {
            return { allowed: true, status: 200, error: '', isRestricted: true };
          }
        }
      } catch {}
    }
  }

  if (isDeleted) {
    return {
      allowed: false,
      status: 404,
      error: 'এই ভিডিওটি মুছে ফেলা হয়েছে এবং পাবলিক অ্যাক্সেস বন্ধ করা হয়েছে।',
      isRestricted: true,
    };
  }
  return {
    allowed: false,
    status: 403,
    error: 'এই প্রাইভেট ভিডিওটি দেখার অনুমতি আপনার নেই।',
    isRestricted: true,
  };
}

function appendSignedTokenToMediaUrl(rawUrl: any, uid: string, scope: 'private' | 'admin'): any {
  if (typeof rawUrl !== 'string') return rawUrl;
  const match = rawUrl.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
  if (!match?.[1]) return rawUrl;
  const fileId = match[1];
  const paramName = scope === 'admin' ? 'atok' : 'ptok';
  const tok = signMediaAccessToken(fileId, uid, scope);
  try {
    const sep = rawUrl.includes('?') ? '&' : '?';
    const cleaned = rawUrl.replace(/([?&])(ptok|atok)=[^&]*(&?)/g, (_, p1, _p2, p3) => (p3 ? p1 : '')).replace(/[?&]$/, '');
    return `${cleaned}${cleaned.includes('?') ? '&' : sep}${paramName}=${encodeURIComponent(tok)}`;
  } catch {
    return rawUrl;
  }
}

function signPostMediaUrls(post: Record<string, any>, uid: string, scope: 'private' | 'admin'): Record<string, any> {
  const cloned = { ...post };
  if (cloned.videoUrl) cloned.videoUrl = appendSignedTokenToMediaUrl(cloned.videoUrl, uid, scope);
  if (cloned.imageUrl) cloned.imageUrl = appendSignedTokenToMediaUrl(cloned.imageUrl, uid, scope);
  if (cloned.coverImageUrl) cloned.coverImageUrl = appendSignedTokenToMediaUrl(cloned.coverImageUrl, uid, scope);
  if (cloned.audioUrl) cloned.audioUrl = appendSignedTokenToMediaUrl(cloned.audioUrl, uid, scope);
  if (Array.isArray(cloned.mediaItems)) {
    cloned.mediaItems = cloned.mediaItems.map((m: any) => ({
      ...m,
      url: m?.url ? appendSignedTokenToMediaUrl(m.url, uid, scope) : m?.url,
      coverImageUrl: m?.coverImageUrl ? appendSignedTokenToMediaUrl(m.coverImageUrl, uid, scope) : m?.coverImageUrl,
    }));
  }
  return cloned;
}

function escapeXml(raw: any): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildDeletedOverlayPreviewSvgDataUrl(params: {
  videoId: string;
  username: string;
  messageId: number;
  deletedAt: string;
  caption: string;
}): string {
  const safeId = escapeXml(params.videoId.slice(0, 28));
  const safeUser = escapeXml(`@${params.username || 'user'}`);
  const safeMsg = escapeXml(params.messageId > 0 ? `TG MSG #${params.messageId}` : 'TG ARCHIVE');
  const safeDate = escapeXml(params.deletedAt.slice(0, 19).replace('T', ' ') + ' UTC');
  const safeCap = escapeXml((params.caption || 'No caption').slice(0, 48));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#171717"/>
      <stop offset="100%" stop-color="#09090b"/>
    </linearGradient>
    <pattern id="stripes" width="24" height="24" patternTransform="rotate(35)" patternUnits="userSpaceOnUse">
      <rect width="12" height="24" fill="#dc2626" fill-opacity="0.08"/>
    </pattern>
  </defs>
  <rect width="640" height="360" fill="url(#bg)"/>
  <rect width="640" height="360" fill="url(#stripes)"/>
  <rect x="18" y="18" width="604" height="324" rx="18" fill="none" stroke="#ef4444" stroke-width="3" stroke-opacity="0.65"/>
  <rect x="130" y="102" width="380" height="106" rx="16" fill="#dc2626" fill-opacity="0.92" stroke="#ffffff" stroke-width="4" transform="rotate(-5 320 155)"/>
  <text x="320" y="176" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="68" font-weight="900" letter-spacing="8" fill="#ffffff" transform="rotate(-5 320 155)">DELETED</text>
  <text x="320" y="255" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="16" font-weight="700" fill="#f5f5f5">${safeUser}  •  ${safeMsg}</text>
  <text x="320" y="282" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="13" fill="#a3a3a3">${safeCap}</text>
  <text x="320" y="314" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="600" fill="#ef4444">ID: ${safeId}  •  RETAINED: ${safeDate}</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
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
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      return { timestampValue: val.toDate().toISOString() };
    }
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined || typeof v === 'function') continue;
      fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function encodeFirestoreFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || typeof v === 'function') continue;
    fields[k] = encodeFirestoreValue(v);
  }
  return fields;
}

async function firestoreRestGet(collectionName: string, docId: string, bearerToken: string): Promise<Record<string, any> | null> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    const decoded = decodeFirestoreDoc(json);
    return decoded ? { ...decoded, id: docId } : null;
  } catch {
    return null;
  }
}

async function firestoreRestSet(
  collectionName: string,
  docId: string,
  data: Record<string, any>,
  bearerToken: string
): Promise<{ ok: boolean; status: number }> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
      signal: AbortSignal.timeout(6000),
    });
    return { ok: resp.ok, status: resp.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

async function firestoreRestDelete(collectionName: string, docId: string, bearerToken: string): Promise<boolean> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(5000),
    });
    return resp.ok || resp.status === 404;
  } catch {
    return false;
  }
}

async function firestoreRestListAdminCollection(collectionName: string, bearerToken: string): Promise<Array<Record<string, any>>> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}?pageSize=200`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return [];
    const json = (await resp.json().catch(() => null)) as any;
    if (!Array.isArray(json?.documents)) return [];
    return json.documents
      .map((d: any) => {
        const decoded = decodeFirestoreDoc(d);
        if (!decoded) return null;
        const nameParts = String(d?.name || '').split('/');
        return { ...decoded, id: nameParts[nameParts.length - 1] || decoded.videoId || decoded.id };
      })
      .filter(Boolean) as Array<Record<string, any>>;
  } catch {
    return [];
  }
}

async function requireVerifiedRealUser(req: AuthedRequest, res: Response): Promise<{ uid: string; email?: string; bearerToken: string; isAdmin: boolean } | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'অনুমোদন ব্যর্থ: অনুগ্রহ করে প্রথমে লগইন করুন।' });
    return null;
  }
  const bearerToken = authHeader.slice('Bearer '.length).trim();
  if (!bearerToken || bearerToken.startsWith('sc_sess.')) {
    res.status(401).json({ error: 'মূল Firebase সেশন টোকেন প্রয়োজন।' });
    return null;
  }
  try {
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified?.uid || verified.uid.startsWith('demo_user_')) {
      res.status(401).json({ error: 'অবৈধ ইউজার সেশন।' });
      return null;
    }
    const now = Date.now();
    const cached = adminUidVerifyCache.get(verified.uid);
    let adminOk: boolean;
    if (cached && cached.expiresAt > now) {
      adminOk = cached.ok;
    } else {
      adminOk = await isFirestoreAdmin(verified.uid, bearerToken);
      adminUidVerifyCache.set(verified.uid, {
        ok: adminOk,
        expiresAt: now + (adminOk ? ADMIN_CACHE_OK_TTL_MS : ADMIN_CACHE_DENY_TTL_MS),
      });
    }
    return { uid: verified.uid, email: verified.email, bearerToken, isAdmin: adminOk };
  } catch {
    res.status(401).json({ error: 'সেশন যাচাই করা যায়নি।' });
    return null;
  }
}

function recordVideoAuditLog(entry: Omit<VideoArchiveAuditLog, 'id' | 'createdAt'>, bearerToken: string) {
  const full: VideoArchiveAuditLog = {
    ...entry,
    id: `vaudit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  videoAuditLogs.unshift(full);
  if (videoAuditLogs.length > 500) videoAuditLogs.length = 500;
  persistVideoAuditLogsToDisk();
  void firestoreRestSet('videoArchiveAuditLogs', full.id, full, bearerToken);
}

async function updateTelegramDeletedCaption(params: {
  chatId: string;
  messageId: number;
  originalCaption: string;
  videoId: string;
  username: string;
  mode: 'add' | 'remove';
}): Promise<{ status: 'updated' | 'failed' | 'skipped'; error?: string }> {
  const cfg = getTelegramConfig();
  if (!cfg.botToken) {
    return { status: 'skipped', error: 'TELEGRAM_BOT_TOKEN সেট করা নেই।' };
  }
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
    await callTelegramApi(
      'editMessageCaption',
      () => ({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: params.chatId || cfg.channelId,
          message_id: params.messageId,
          caption: nextCaption,
        }),
      }),
      2
    );
    return { status: 'updated' };
  } catch (err: any) {
    return {
      status: 'failed',
      error: sanitizeTelegramText(err?.message || 'Telegram caption update failed'),
    };
  }
}

async function adjustAuthorPostCount(authorId: string, delta: number, bearerToken: string) {
  if (!authorId || !delta) return;
  try {
    const userDoc = await firestoreRestGet('users', authorId, bearerToken);
    if (!userDoc) return;
    const cur = Math.max(0, Number(userDoc.postsCount) || 0);
    const next = Math.max(0, cur + delta);
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(authorId)}?updateMask.fieldPaths=postsCount&updateMask.fieldPaths=updatedAt`,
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
        signal: AbortSignal.timeout(4500),
      }
    ).catch(() => {});
  } catch {}
}

// 1. Toggle Video Privacy: Public <-> Private (zero media duplication, backend-verified ownership)
app.post('/api/videos/privacy', videoMutationLimiter, express.json({ limit: '128kb' }), async (req: AuthedRequest, res: Response) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;

  try {
    const postId = String(req.body?.postId || '').trim();
    const targetPrivacy = String(req.body?.privacy || '').trim().toLowerCase();
    if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
      res.status(400).json({ error: 'অবৈধ ভিডিও আইডি।' });
      return;
    }
    if (targetPrivacy !== 'public' && targetPrivacy !== 'private') {
      res.status(400).json({ error: 'privacy অবশ্যই public অথবা private হতে হবে।' });
      return;
    }
    if (deletedArchiveMap.has(postId)) {
      res.status(404).json({ error: 'মুছে ফেলা ভিডিওর প্রাইভেসি পরিবর্তন করা যাবে না।' });
      return;
    }

    // Look up authoritative post from posts OR privateVideos
    const publicDoc = await firestoreRestGet('posts', postId, actor.bearerToken);
    const privateDocFs = publicDoc ? null : await firestoreRestGet('privateVideos', postId, actor.bearerToken);
    const privateDocLocal = publicDoc || privateDocFs ? null : privateVideosMap.get(postId) || null;
    const sourcePost = publicDoc || privateDocFs || privateDocLocal;

    if (!sourcePost) {
      res.status(404).json({ error: 'ভিডিওটি পাওয়া যায়নি।' });
      return;
    }

    const ownerUid = String(sourcePost.authorId || '');
    if (!ownerUid || (ownerUid !== actor.uid && !actor.isAdmin)) {
      res.status(403).json({ error: 'শুধুমাত্র ভিডিওর মালিক বা এডমিন প্রাইভেসি পরিবর্তন করতে পারবেন।' });
      return;
    }

    const nowIso = new Date().toISOString();
    const updatedPost: Record<string, any> = {
      ...sourcePost,
      id: postId,
      audience: targetPrivacy,
      privacyStatus: targetPrivacy,
      deletionStatus: 'active',
      storageRetentionStatus: 'active',
      updatedAt: nowIso,
    };

    if (targetPrivacy === 'private') {
      // Save full original metadata + likes/comments/saves/views inside owner-only privateVideos
      privateVideosMap.set(postId, updatedPost);
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();

      await firestoreRestSet('privateVideos', postId, updatedPost, actor.bearerToken);
      // Remove from public posts collection so NO unauthorized user can read/query it even by guessed ID
      await firestoreRestDelete('posts', postId, actor.bearerToken);
      // Never delete or duplicate Telegram media!
    } else {
      // Restore exact original document back to public posts collection without re-uploading media
      const setRes = await firestoreRestSet('posts', postId, updatedPost, actor.bearerToken);
      if (!setRes.ok) {
        res.status(500).json({ error: 'ভিডিওটি পাবলিক করতে ডেটাবেস আপডেট ব্যর্থ হয়েছে।' });
        return;
      }
      privateVideosMap.delete(postId);
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();
      await firestoreRestDelete('privateVideos', postId, actor.bearerToken);
    }

    recordVideoAuditLog(
      {
        action: targetPrivacy === 'private' ? 'SET_PRIVATE' : 'SET_PUBLIC',
        videoId: postId,
        ownerId: ownerUid,
        actorUid: actor.uid,
        actorUsername: String(sourcePost.authorUsername || actor.email?.split('@')[0] || 'user'),
        actorIsAdmin: actor.isAdmin,
        details: `Privacy changed to ${targetPrivacy}`,
        telegramMessageId: Number(sourcePost.telegramMessageId) || undefined,
      },
      actor.bearerToken
    );

    const responsePost =
      targetPrivacy === 'private'
        ? signPostMediaUrls(updatedPost, actor.uid, actor.isAdmin ? 'admin' : 'private')
        : updatedPost;

    res.json({
      ok: true,
      postId,
      privacyStatus: targetPrivacy,
      post: responsePost,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'প্রাইভেসি পরিবর্তন করা যায়নি।' });
  }
});

// 2. Owner-only Private Videos listing (returns short-lived signed URLs)
app.get('/api/videos/private', async (req: AuthedRequest, res: Response) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;

  res.setHeader('Cache-Control', 'private, no-store');
  const merged = new Map<string, Record<string, any>>();

  // Include local backend store entries owned by authenticated user
  for (const [id, p] of privateVideosMap.entries()) {
    if (String(p.authorId || '') === actor.uid && !deletedArchiveMap.has(id)) {
      merged.set(id, p);
    }
  }

  // Also query Firestore privateVideos filtered by authenticated owner UID (never trust client param)
  try {
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`;
    const resp = await fetch(queryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${actor.bearerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'privateVideos' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'authorId' },
              op: 'EQUAL',
              value: { stringValue: actor.uid },
            },
          },
          limit: 200,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const rows = (await resp.json().catch(() => [])) as any[];
      for (const row of rows) {
        if (!row?.document) continue;
        const decoded = decodeFirestoreDoc(row.document);
        if (!decoded) continue;
        const nameParts = String(row.document.name || '').split('/');
        const id = nameParts[nameParts.length - 1] || decoded.id;
        if (id && !deletedArchiveMap.has(id) && String(decoded.authorId || '') === actor.uid) {
          merged.set(id, { ...decoded, id });
          privateVideosMap.set(id, { ...decoded, id });
        }
      }
      rebuildRestrictedMediaIndices();
    }
  } catch {}

  const list = Array.from(merged.values())
    .sort((a, b) => (Date.parse(String(b.createdAt || '')) || 0) - (Date.parse(String(a.createdAt || '')) || 0))
    .map((p) => signPostMediaUrls(p, actor.uid, 'private'));

  res.json({ ok: true, videos: list });
});

// 3. Soft-Delete Video with PERMANENT Telegram Storage Retention + [DELETED] Caption + DELETED Overlay Preview
app.post('/api/videos/delete', videoMutationLimiter, express.json({ limit: '128kb' }), async (req: AuthedRequest, res: Response) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;

  try {
    const postId = String(req.body?.postId || '').trim();
    const reason = String(req.body?.reason || 'Deleted by owner').trim().slice(0, 300);
    if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
      res.status(400).json({ error: 'অবৈধ ভিডিও আইডি।' });
      return;
    }

    // Idempotent duplicate delete protection
    const existingArchive = deletedArchiveMap.get(postId);
    if (existingArchive) {
      res.json({
        ok: true,
        alreadyDeleted: true,
        videoId: postId,
        storageRetentionStatus: 'retained',
        telegramCaptionStatus: existingArchive.telegramCaptionStatus,
      });
      return;
    }

    // Also check Firestore archive for idempotency across server restarts
    const fsArchive = await firestoreRestGet('deletedVideoArchives', postId, actor.bearerToken);
    if (fsArchive && fsArchive.deletionStatus === 'deleted') {
      res.json({
        ok: true,
        alreadyDeleted: true,
        videoId: postId,
        storageRetentionStatus: 'retained',
        telegramCaptionStatus: fsArchive.telegramCaptionStatus || 'updated',
      });
      return;
    }

    const publicDoc = await firestoreRestGet('posts', postId, actor.bearerToken);
    const privateDocFs = publicDoc ? null : await firestoreRestGet('privateVideos', postId, actor.bearerToken);
    const privateDocLocal = publicDoc || privateDocFs ? null : privateVideosMap.get(postId) || null;
    const sourcePost = publicDoc || privateDocFs || privateDocLocal;

    if (!sourcePost) {
      res.status(404).json({ error: 'ভিডিওটি পাওয়া যায়নি বা আগেই মুছে ফেলা হয়েছে।' });
      return;
    }

    const ownerUid = String(sourcePost.authorId || '');
    if (!ownerUid || (ownerUid !== actor.uid && !actor.isAdmin)) {
      res.status(403).json({ error: 'এই ভিডিওটি ডিলিট করার অনুমতি আপনার নেই।' });
      return;
    }

    const cfg = getTelegramConfig();
    const nowIso = new Date().toISOString();
    const tgChannelId = String(sourcePost.telegramChatId || cfg.channelId);
    const tgMessageId = Number(sourcePost.telegramMessageId) || 0;
    const coverTgMessageId = Number(sourcePost.coverTelegramMessageId) || 0;
    const originalCaption = String(sourcePost.caption || '');
    const ownerUsername = String(sourcePost.authorUsername || 'user');
    const prevPrivacy: 'public' | 'private' =
      sourcePost.audience === 'private' || sourcePost.privacyStatus === 'private' ? 'private' : 'public';

    // CRITICAL: NEVER call Telegram deleteMessage!
    // Return immediately after Firestore deletion; update Telegram [DELETED] caption asynchronously
    const initialCaptionStatus: 'pending' | 'skipped' =
      cfg.botToken && Number.isInteger(tgMessageId) && tgMessageId > 0 ? 'pending' : 'skipped';
    const initialCaptionError =
      initialCaptionStatus === 'skipped'
        ? !cfg.botToken
          ? 'TELEGRAM_BOT_TOKEN সেট করা নেই।'
          : 'telegramMessageId সংরক্ষিত নেই।'
        : undefined;

    const deletedPreviewSvgDataUrl = buildDeletedOverlayPreviewSvgDataUrl({
      videoId: postId,
      username: ownerUsername,
      messageId: tgMessageId,
      deletedAt: nowIso,
      caption: originalCaption,
    });

    const mediaIds = collectPostFileIds(sourcePost);
    const archiveEntry: DeletedVideoArchiveEntry = {
      archiveId: postId,
      videoId: postId,
      ownerId: ownerUid,
      ownerUsername,
      ownerDisplayName: String(sourcePost.authorDisplayName || ownerUsername),
      telegramChannelId: tgChannelId,
      telegramMessageId: tgMessageId,
      coverTelegramMessageId: coverTgMessageId > 0 ? coverTgMessageId : undefined,
      telegramFileId: String(sourcePost.telegramFileId || ''),
      coverTelegramFileId: sourcePost.coverTelegramFileId ? String(sourcePost.coverTelegramFileId) : undefined,
      uniqueMediaId: sourcePost.uniqueMediaId ? String(sourcePost.uniqueMediaId) : undefined,
      originalCaption,
      originalUploadDate: String(sourcePost.createdAt || nowIso),
      duration: typeof sourcePost.duration === 'number' ? sourcePost.duration : undefined,
      likesCount: Math.max(0, Number(sourcePost.likesCount) || 0),
      commentsCount: Math.max(0, Number(sourcePost.commentsCount) || 0),
      savesCount: Math.max(0, Number(sourcePost.savesCount) || 0),
      viewsCount: Math.max(0, Number(sourcePost.viewsCount) || 0),
      privacyStatus: prevPrivacy,
      deletionStatus: 'deleted',
      deletedAt: nowIso,
      deletionOwnerId: actor.uid,
      deletionOwnerUsername: actor.isAdmin ? 'admin' : ownerUsername,
      deletionReason: reason,
      storageRetentionStatus: 'retained',
      telegramCaptionStatus: initialCaptionStatus,
      telegramCaptionError: initialCaptionError,
      deletedPreviewSvgDataUrl,
      mediaIds,
      originalPost: {
        ...sourcePost,
        id: postId,
        deletionStatus: 'deleted',
        deletion_status: 'deleted',
        deletedAt: nowIso,
        deleted_at: nowIso,
        deletionOwnerId: actor.uid,
        deletion_owner_id: actor.uid,
        storageRetentionStatus: 'retained',
        storage_retention_status: 'retained',
      },
    };

    // Persist deterministic archive record BEFORE removing public/private app listings
    deletedArchiveMap.set(postId, archiveEntry);
    privateVideosMap.delete(postId);
    persistDeletedArchiveToDisk();
    persistPrivateVideosToDisk();
    rebuildRestrictedMediaIndices();

    // Run archive write and public/private Firestore removals in parallel for fast response
    const [archiveWriteRes, publicDeleted, privateDeleted] = await Promise.all([
      firestoreRestSet(
        'deletedVideoArchives',
        postId,
        {
          ...archiveEntry,
          video_id: postId,
          owner_id: ownerUid,
          telegram_message_id: tgMessageId,
          telegram_file_id: archiveEntry.telegramFileId,
          original_caption: originalCaption,
          original_upload_date: archiveEntry.originalUploadDate,
          privacy_status: prevPrivacy,
          deletion_status: 'deleted',
          deleted_at: nowIso,
          deletion_owner_id: actor.uid,
          storage_retention_status: 'retained',
        },
        actor.bearerToken
      ),
      firestoreRestDelete('posts', postId, actor.bearerToken),
      firestoreRestDelete('privateVideos', postId, actor.bearerToken),
    ]);
    if (!archiveWriteRes.ok) {
      console.warn('[videos/delete] deletedVideoArchives Firestore write status:', archiveWriteRes.status, postId);
    }

    if (!publicDeleted || !privateDeleted) {
      deletedArchiveMap.delete(postId);
      if (prevPrivacy === 'private' && privateDocLocal) {
        privateVideosMap.set(postId, privateDocLocal);
      }
      persistDeletedArchiveToDisk();
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();
      res.status(500).json({
        error: 'ভিডিওটি ডেটাবেস থেকে মুছে ফেলা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
      return;
    }

    // Respond immediately so the user's UI never hangs waiting on Telegram API retries
    res.json({
      ok: true,
      videoId: postId,
      deletionStatus: 'deleted',
      storageRetentionStatus: 'retained',
      archiveSyncStatus: archiveWriteRes.ok ? 'synced' : 'local_fallback',
      telegramMessageId: tgMessageId,
      telegramCaptionStatus: initialCaptionStatus,
      telegramCaptionError: initialCaptionError,
    });

    // Background tasks: decrement author post count, update Telegram [DELETED] caption, and write audit log
    if (req.body?.skipAuthorCountDecrement !== true) {
      void adjustAuthorPostCount(ownerUid, -1, actor.bearerToken);
    }

    void (async () => {
      let finalCaptionStatus: 'updated' | 'failed' | 'skipped' = initialCaptionStatus === 'pending' ? 'failed' : 'skipped';
      let finalCaptionError: string | undefined = initialCaptionError;
      let updatedAtIso: string | undefined;

      if (initialCaptionStatus === 'pending') {
        const captionResult = await updateTelegramDeletedCaption({
          chatId: tgChannelId,
          messageId: tgMessageId,
          originalCaption,
          videoId: postId,
          username: ownerUsername,
          mode: 'add',
        });
        finalCaptionStatus = captionResult.status;
        finalCaptionError = captionResult.error;
        if (captionResult.status === 'updated') {
          updatedAtIso = new Date().toISOString();
        }
        const cur = deletedArchiveMap.get(postId);
        if (cur) {
          const nextEntry: DeletedVideoArchiveEntry = {
            ...cur,
            telegramCaptionStatus: finalCaptionStatus,
            telegramCaptionError: finalCaptionError,
            telegramCaptionUpdatedAt: updatedAtIso,
          };
          deletedArchiveMap.set(postId, nextEntry);
          persistDeletedArchiveToDisk();
          void firestoreRestSet('deletedVideoArchives', postId, nextEntry, actor.bearerToken);
        }
      }

      if (coverTgMessageId > 0 && coverTgMessageId !== tgMessageId) {
        void updateTelegramDeletedCaption({
          chatId: tgChannelId,
          messageId: coverTgMessageId,
          originalCaption: `[COVER] ${originalCaption}`,
          videoId: postId,
          username: ownerUsername,
          mode: 'add',
        });
      }

      recordVideoAuditLog(
        {
          action: 'SOFT_DELETE_VIDEO',
          videoId: postId,
          ownerId: ownerUid,
          actorUid: actor.uid,
          actorUsername: ownerUsername,
          actorIsAdmin: actor.isAdmin,
          details: `Soft-deleted; Telegram media retained (${finalCaptionStatus}${finalCaptionError ? ': ' + finalCaptionError : ''})`,
          telegramMessageId: tgMessageId || undefined,
          telegramCaptionStatus: finalCaptionStatus,
        },
        actor.bearerToken
      );
    })();
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'ভিডিওটি ডিলিট করা যায়নি।' });
  }
});

// 4. Protected single-video lookup (enforces privacy & deletion rules on direct API access)
app.get('/api/videos/:postId', async (req: AuthedRequest, res: Response) => {
  const postId = String(req.params.postId || '').trim();
  if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
    res.status(400).json({ error: 'অবৈধ ভিডিও আইডি।' });
    return;
  }

  let actor: { uid: string; isAdmin: boolean; bearerToken: string } | null = null;
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer && !bearer.startsWith('sc_sess.')) {
      try {
        const verified = await verifyFirebaseIdToken(bearer);
        if (verified?.uid && !verified.uid.startsWith('demo_user_')) {
          const isAdmin = await isFirestoreAdmin(verified.uid, bearer);
          actor = { uid: verified.uid, isAdmin, bearerToken: bearer };
        }
      } catch {}
    }
  }

  if (deletedArchiveMap.has(postId)) {
    if (actor?.isAdmin) {
      const entry = deletedArchiveMap.get(postId)!;
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({
        ok: true,
        deletionStatus: 'deleted',
        archive: {
          ...entry,
          originalPost: signPostMediaUrls(entry.originalPost, actor.uid, 'admin'),
        },
      });
      return;
    }
    res.status(404).json({ error: 'ভিডিওটি মুছে ফেলা হয়েছে।' });
    return;
  }

  const localPrivate = privateVideosMap.get(postId);
  if (localPrivate) {
    if (!actor || (actor.uid !== String(localPrivate.authorId) && !actor.isAdmin)) {
      res.status(403).json({ error: 'এই প্রাইভেট ভিডিওটি দেখার অনুমতি আপনার নেই।' });
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      ok: true,
      privacyStatus: 'private',
      post: signPostMediaUrls(localPrivate, actor.uid, actor.isAdmin ? 'admin' : 'private'),
    });
    return;
  }

  // Fallback check Firestore for public/private doc
  const bearerForRead = actor?.bearerToken || '';
  const pubUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/posts/${encodeURIComponent(postId)}`;
  try {
    const resp = await fetch(pubUrl, {
      headers: bearerForRead ? { Authorization: `Bearer ${bearerForRead}` } : {},
      signal: AbortSignal.timeout(4500),
    });
    if (resp.ok) {
      const decoded = decodeFirestoreDoc(await resp.json().catch(() => null));
      if (decoded) {
        const isDeleted = decoded.deletionStatus === 'deleted' || decoded.deletion_status === 'deleted';
        const isPriv = decoded.audience === 'private' || decoded.privacyStatus === 'private';
        if (isDeleted) {
          if (!actor?.isAdmin) {
            res.status(404).json({ error: 'ভিডিওটি মুছে ফেলা হয়েছে।' });
            return;
          }
        }
        if (isPriv && (!actor || (actor.uid !== String(decoded.authorId) && !actor.isAdmin))) {
          res.status(403).json({ error: 'এই প্রাইভেট ভিডিওটি দেখার অনুমতি আপনার নেই।' });
          return;
        }
        res.json({ ok: true, post: { ...decoded, id: postId } });
        return;
      }
    }
  } catch {}

  res.status(404).json({ error: 'ভিডিওটি পাওয়া যায়নি।' });
});

// 5. Admin Panel: Deleted Video Archive list + search (username, videoId, telegramMessageId)
app.get('/api/admin/deleted-videos', async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  res.setHeader('Cache-Control', 'private, no-store');
  const q = String(req.query.q || '').trim().toLowerCase();

  // Merge Firestore archive records with local disk cache
  const merged = new Map<string, DeletedVideoArchiveEntry>();
  for (const [id, entry] of deletedArchiveMap.entries()) {
    merged.set(id, entry);
  }
  const fsEntries = await firestoreRestListAdminCollection('deletedVideoArchives', bearerToken);
  for (const raw of fsEntries) {
    const vid = String(raw.videoId || raw.id || '');
    if (!vid || merged.has(vid)) continue;
    const entry = raw as unknown as DeletedVideoArchiveEntry;
    merged.set(vid, {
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
    });
  }

  let items = Array.from(merged.values()).sort(
    (a, b) => (Date.parse(String(b.deletedAt || '')) || 0) - (Date.parse(String(a.deletedAt || '')) || 0)
  );

  if (q) {
    items = items.filter((item) => {
      return (
        String(item.ownerUsername || '').toLowerCase().includes(q) ||
        String(item.ownerDisplayName || '').toLowerCase().includes(q) ||
        String(item.videoId || '').toLowerCase().includes(q) ||
        String(item.telegramMessageId || '').toLowerCase().includes(q) ||
        String(item.originalCaption || '').toLowerCase().includes(q)
      );
    });
  }

  const adminUid = req.authUser!.uid;
  const responseItems = items.map((entry) => ({
    ...entry,
    adminPreviewVideoUrl: entry.originalPost?.videoUrl
      ? appendSignedTokenToMediaUrl(entry.originalPost.videoUrl, adminUid, 'admin')
      : undefined,
    adminPreviewImageUrl: entry.originalPost?.coverImageUrl || entry.originalPost?.imageUrl
      ? appendSignedTokenToMediaUrl(entry.originalPost.coverImageUrl || entry.originalPost.imageUrl, adminUid, 'admin')
      : undefined,
  }));

  res.json({
    ok: true,
    total: responseItems.length,
    archives: responseItems,
    auditLogs: videoAuditLogs.slice(0, 100),
  });
});

// 6. Admin Panel: Safely retry Telegram [DELETED] caption update on an archived video
app.post('/api/admin/deleted-videos/:postId/retry-caption', mediaMutationLimiter, async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  const postId = String(req.params.postId || '').trim();
  const entry = deletedArchiveMap.get(postId) || ((await firestoreRestGet('deletedVideoArchives', postId, bearerToken)) as unknown as DeletedVideoArchiveEntry | null);
  if (!entry) {
    res.status(404).json({ error: 'আর্কাইভ রেকর্ড পাওয়া যায়নি।' });
    return;
  }

  const captionRes = await updateTelegramDeletedCaption({
    chatId: entry.telegramChannelId,
    messageId: Number(entry.telegramMessageId) || 0,
    originalCaption: entry.originalCaption,
    videoId: postId,
    username: entry.ownerUsername,
    mode: 'add',
  });

  const nowIso = new Date().toISOString();
  const updated: DeletedVideoArchiveEntry = {
    ...entry,
    telegramCaptionStatus: captionRes.status,
    telegramCaptionError: captionRes.error,
    telegramCaptionUpdatedAt: captionRes.status === 'updated' ? nowIso : entry.telegramCaptionUpdatedAt,
  };
  deletedArchiveMap.set(postId, updated);
  persistDeletedArchiveToDisk();
  await firestoreRestSet('deletedVideoArchives', postId, updated, bearerToken);

  recordVideoAuditLog(
    {
      action: 'RETRY_DELETED_CAPTION',
      videoId: postId,
      ownerId: entry.ownerId,
      actorUid: req.authUser!.uid,
      actorUsername: req.authUser!.email?.split('@')[0] || 'admin',
      actorIsAdmin: true,
      details: `Retried Telegram [DELETED] caption: ${captionRes.status}${captionRes.error ? ' - ' + captionRes.error : ''}`,
      telegramMessageId: entry.telegramMessageId || undefined,
      telegramCaptionStatus: captionRes.status,
    },
    bearerToken
  );

  res.json({ ok: true, telegramCaptionStatus: captionRes.status, telegramCaptionError: captionRes.error });
});

// 7. Admin Panel: Explicitly restore an archived deleted video (preserves original ID, metadata & Telegram file)
app.post('/api/admin/deleted-videos/:postId/restore', mediaMutationLimiter, async (req: AuthedRequest, res: Response) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;

  const postId = String(req.params.postId || '').trim();
  const entry = deletedArchiveMap.get(postId) || ((await firestoreRestGet('deletedVideoArchives', postId, bearerToken)) as unknown as DeletedVideoArchiveEntry | null);
  if (!entry || !entry.originalPost) {
    res.status(404).json({ error: 'পুনরুদ্ধারের জন্য আর্কাইভ রেকর্ড পাওয়া যায়নি।' });
    return;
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

  if (restoreAsPrivate) {
    privateVideosMap.set(postId, restoredPost);
    persistPrivateVideosToDisk();
    await firestoreRestSet('privateVideos', postId, restoredPost, bearerToken);
  } else {
    const setRes = await firestoreRestSet('posts', postId, restoredPost, bearerToken);
    if (!setRes.ok) {
      res.status(500).json({ error: 'ভিডিওটি পুনরুদ্ধার করতে ডেটাবেস আপডেট ব্যর্থ হয়েছে।' });
      return;
    }
  }

  deletedArchiveMap.delete(postId);
  persistDeletedArchiveToDisk();
  rebuildRestrictedMediaIndices();
  await firestoreRestDelete('deletedVideoArchives', postId, bearerToken);
  await adjustAuthorPostCount(entry.ownerId, 1, bearerToken);

  if (entry.telegramMessageId > 0) {
    void updateTelegramDeletedCaption({
      chatId: entry.telegramChannelId,
      messageId: entry.telegramMessageId,
      originalCaption: entry.originalCaption,
      videoId: postId,
      username: entry.ownerUsername,
      mode: 'remove',
    });
  }

  recordVideoAuditLog(
    {
      action: 'RESTORE_DELETED_VIDEO',
      videoId: postId,
      ownerId: entry.ownerId,
      actorUid: req.authUser!.uid,
      actorUsername: req.authUser!.email?.split('@')[0] || 'admin',
      actorIsAdmin: true,
      details: `Restored video as ${restoreAsPrivate ? 'private' : 'public'}`,
      telegramMessageId: entry.telegramMessageId || undefined,
    },
    bearerToken
  );

  res.json({ ok: true, videoId: postId, privacyStatus: restoreAsPrivate ? 'private' : 'public' });
});

// ============================================================================
// Worldwide Location Search & Reverse Geocoding (OpenStreetMap Nominatim Proxy)
// ============================================================================
interface LocationSuggestion {
  id: string;
  name: string;
  subtitle: string;
  fullLabel: string;
  lat?: string;
  lon?: string;
  type?: string;
}

const locationSearchCache = new Map<string, { expiresAt: number; results: LocationSuggestion[] }>();
const LOCATION_CACHE_TTL_MS = 5 * 60 * 1000;

function formatNominatimResult(item: any): LocationSuggestion | null {
  if (!item) return null;
  const addr = item.address || {};
  const primary =
    String(
      item.name ||
        addr.amenity ||
        addr.tourism ||
        addr.suburb ||
        addr.neighbourhood ||
        addr.village ||
        addr.town ||
        addr.city ||
        addr.county ||
        addr.state ||
        ''
    ).trim() ||
    String(item.display_name || '')
      .split(',')[0]
      .trim();

  if (!primary) return null;

  const secondaryParts = [
    addr.suburb || addr.neighbourhood || addr.village,
    addr.city || addr.town || addr.municipality || addr.county,
    addr.state_district || addr.state,
    addr.country,
  ]
    .map((p) => String(p || '').trim())
    .filter((p) => p && p.toLowerCase() !== primary.toLowerCase());

  const uniqueSecondary = Array.from(new Set(secondaryParts));
  const subtitle = uniqueSecondary.slice(0, 3).join(', ') || String(item.display_name || '').trim();
  const fullLabel = uniqueSecondary.length > 0 ? `${primary}, ${uniqueSecondary[0]}` : primary;

  return {
    id: String(item.place_id || `${item.lat}_${item.lon}_${primary}`),
    name: primary,
    subtitle,
    fullLabel: fullLabel.slice(0, 120),
    lat: item.lat ? String(item.lat) : undefined,
    lon: item.lon ? String(item.lon) : undefined,
    type: item.type ? String(item.type) : undefined,
  };
}

app.get('/api/locations/search', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  if (!q || q.length < 2) {
    res.json({ ok: true, results: [] });
    return;
  }

  const lang = String(req.query.lang || 'bn,en').replace(/[^a-zA-Z0-9,-]/g, '').slice(0, 20) || 'bn,en';
  const cacheKey = `${lang}:${q.toLowerCase()}`;
  const cached = locationSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ ok: true, results: cached.results });
    return;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=15&accept-language=${encodeURIComponent(
      lang
    )}&q=${encodeURIComponent(q)}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'SocialCityApp/1.0 (location-search)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) {
      res.json({ ok: true, results: [] });
      return;
    }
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
      const firstKey = locationSearchCache.keys().next().value;
      if (firstKey) locationSearchCache.delete(firstKey);
    }
    locationSearchCache.set(cacheKey, { expiresAt: Date.now() + LOCATION_CACHE_TTL_MS, results });
    res.json({ ok: true, results });
  } catch {
    res.json({ ok: true, results: [] });
  }
});

app.get('/api/locations/reverse', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    res.status(400).json({ ok: false, error: 'অবৈধ লোকেশন কোঅর্ডিনেট।' });
    return;
  }

  const lang = String(req.query.lang || 'bn,en').replace(/[^a-zA-Z0-9,-]/g, '').slice(0, 20) || 'bn,en';
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=${encodeURIComponent(
      lang
    )}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'SocialCityApp/1.0 (location-reverse)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) {
      res.json({ ok: true, location: null, nearby: [] });
      return;
    }
    const data = (await resp.json().catch(() => null)) as any;
    const primary = formatNominatimResult(data);
    const addr = data?.address || {};
    const nearbyLabels = Array.from(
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
    );
    res.json({
      ok: true,
      location: primary,
      nearby: nearbyLabels.slice(0, 8),
    });
  } catch {
    res.json({ ok: true, location: null, nearby: [] });
  }
});

// Return clean JSON 404 for unknown /api/* routes (never HTML)
app.use('/api', (req: Request, res: Response) => {
  res.status(404).json({ error: `API রুট পাওয়া যায়নি: ${req.method} ${req.originalUrl}` });
});

// Ensure any unhandled /api error (including Multer size/field errors) returns clean JSON
app.use('/api', (err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const status = err?.code === 'LIMIT_FILE_SIZE' ? 413 : Number(err?.status) || 500;
  res.status(status).json({
    error: err?.message || 'সার্ভারে আপলোড প্রক্রিয়ায় সমস্যা হয়েছে। আবার চেষ্টা করুন।',
  });
});

// ============================================================================
// Frontend Vite Dev Middleware OR Production Static Serving
// ============================================================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const viteModule = await import('vite');
    const vite = await viteModule.createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base === 'manifest.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'), (err) => {
        if (err && !res.headersSent) {
          res.status(500).type('text/plain').send('Build files missing. Run "npm run build" first.');
        }
      });
    });
  }

  const httpServer = app.listen(PORT, HOST, () => {
    const cfg = getTelegramConfig();
    console.log(`[Social City] Server listening on http://${HOST}:${PORT}`);
    console.log(
      `[Social City] Telegram storage target: ${CHANNEL_USERNAME} (${cfg.channelId}) | Token configured: ${Boolean(cfg.botToken)}`
    );
  });
  httpServer.requestTimeout = 600000;
  httpServer.keepAliveTimeout = 65000;
  httpServer.headersTimeout = 66000;

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Social City] Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Social City server:', err);
  process.exit(1);
});
