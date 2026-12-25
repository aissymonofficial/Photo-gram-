// server.ts
import "dotenv/config";
import express from "express";
import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { openAsBlob } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import os from "node:os";
var execFileAsync = promisify(execFile);
var FFMPEG_VIDEO_THREADS = String(Math.min(4, Math.max(2, os.cpus().length || 2)));
var HAS_NICE_BIN = fs.existsSync("/usr/bin/nice") || fs.existsSync("/bin/nice");
var videoTranscodeTail = Promise.resolve();
async function runVideoTranscodeExclusive(fn) {
  let release;
  const gate = new Promise((res) => {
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
var PORT = Number(process.env.PORT) || 3e3;
var HOST = "0.0.0.0";
var FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "photo-a2213";
var DEFAULT_CHANNEL_ID = "-1006045397288";
var CHANNEL_USERNAME = "@aissocialcity";
var CHANNEL_LINK = "https://t.me/aissocialcity";
var DATA_DIR = (process.env.DATA_DIR || "/tmp").trim().replace(/\/+$/, "") || "/tmp";
var UPLOAD_TMP_DIR = path.join(DATA_DIR, "social-city-uploads");
var CHUNK_TMP_DIR = path.join(DATA_DIR, "social-city-chunks");
var MEDIA_CACHE_DIR = path.join(DATA_DIR, "social-city-media-cache");
var REGISTRY_FILE = path.join(DATA_DIR, "social-city-media-registry.json");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_TMP_DIR, { recursive: true });
fs.mkdirSync(CHUNK_TMP_DIR, { recursive: true });
fs.mkdirSync(MEDIA_CACHE_DIR, { recursive: true });
function getTelegramConfig() {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim() || DEFAULT_CHANNEL_ID;
  const apiBaseUrl = (process.env.TELEGRAM_API_BASE_URL || "https://api.telegram.org").trim().replace(/\/+$/, "");
  const isLocalBotApi = !apiBaseUrl.startsWith("https://api.telegram.org");
  const maxUploadBytes = isLocalBotApi ? 2e3 * 1024 * 1024 : 20 * 1024 * 1024;
  const maxDownloadBytes = isLocalBotApi ? 2e3 * 1024 * 1024 : 20 * 1024 * 1024;
  return {
    botToken,
    channelId,
    apiBaseUrl,
    isLocalBotApi,
    maxUploadBytes,
    maxDownloadBytes
  };
}
var cachedCerts = {};
var certsExpiresAt = 0;
async function getFirebasePublicCerts() {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase auth certificates (${resp.status})`);
  }
  const cacheControl = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = await resp.json();
  certsExpiresAt = now + maxAgeSec * 1e3;
  return cachedCerts;
}
function decodeBase64Url(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  return Buffer.from(padded, "base64");
}
var verifiedIdTokenCache = /* @__PURE__ */ new Map();
async function verifyFirebaseIdToken(idToken) {
  const nowMs = Date.now();
  const tokenHash = crypto.createHash("sha256").update(idToken).digest("hex");
  const cached = verifiedIdTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > nowMs) {
    return cached.user;
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("\u0985\u09AC\u09C8\u09A7 \u099F\u09CB\u0995\u09C7\u09A8 \u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F\u0964");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString("utf8"));
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8"));
  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("\u0985\u09AC\u09C8\u09A7 \u099F\u09CB\u0995\u09C7\u09A8 \u0985\u09CD\u09AF\u09BE\u09B2\u0997\u09B0\u09BF\u09A6\u09AE\u0964");
  }
  const nowSec = Math.floor(nowMs / 1e3);
  if (!payload.sub || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error("\u0985\u09AC\u09C8\u09A7 \u09AA\u09CD\u09B0\u099C\u09C7\u0995\u09CD\u099F \u099F\u09CB\u0995\u09C7\u09A8\u0964");
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error("\u0985\u09AC\u09C8\u09A7 \u099F\u09CB\u0995\u09C7\u09A8 \u0987\u09B8\u09CD\u09AF\u09C1\u09DF\u09BE\u09B0\u0964");
  }
  if (!payload.exp || payload.exp < nowSec) {
    throw new Error("\u09B2\u0997\u0987\u09A8 \u09B8\u09C7\u09B6\u09A8 \u09AE\u09C7\u09DF\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09B9\u09DF\u09C7\u099B\u09C7\u0964");
  }
  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    certsExpiresAt = 0;
    const freshCerts = await getFirebasePublicCerts();
    const freshPem = freshCerts[header.kid];
    if (!freshPem) {
      throw new Error("\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09B8\u09BE\u09B0\u09CD\u099F\u09BF\u09AB\u09BF\u0995\u09C7\u099F \u09AE\u09C7\u09B2\u09C7\u09A8\u09BF\u0964");
    }
    const ok = crypto.createVerify("RSA-SHA256").update(`${headerB64}.${payloadB64}`).verify(freshPem, decodeBase64Url(sigB64));
    if (!ok) throw new Error("\u099F\u09CB\u0995\u09C7\u09A8 \u09B8\u09BF\u0997\u09A8\u09C7\u099A\u09BE\u09B0 \u09AC\u09C8\u09A7 \u09A8\u09DF\u0964");
  } else {
    const ok = crypto.createVerify("RSA-SHA256").update(`${headerB64}.${payloadB64}`).verify(certPem, decodeBase64Url(sigB64));
    if (!ok) throw new Error("\u099F\u09CB\u0995\u09C7\u09A8 \u09B8\u09BF\u0997\u09A8\u09C7\u099A\u09BE\u09B0 \u09AC\u09C8\u09A7 \u09A8\u09DF\u0964");
  }
  const verifiedUser = {
    uid: payload.sub,
    email: payload.email,
    isFirebaseToken: true
  };
  const tokenExpMs = payload.exp * 1e3;
  const cacheUntil = Math.min(tokenExpMs - 5e3, nowMs + 5 * 60 * 1e3);
  if (cacheUntil > nowMs) {
    if (verifiedIdTokenCache.size > 500) {
      const oldestKey = verifiedIdTokenCache.keys().next().value;
      if (oldestKey) verifiedIdTokenCache.delete(oldestKey);
    }
    verifiedIdTokenCache.set(tokenHash, { user: verifiedUser, expiresAt: cacheUntil });
  }
  return verifiedUser;
}
var SESSION_SECRET_RAW = (process.env.SESSION_SECRET || process.env.SESSION_HMAC_SECRET || "").trim();
var SESSION_HMAC_KEY = SESSION_SECRET_RAW ? crypto.createHash("sha256").update(`social-city-upload-session:${SESSION_SECRET_RAW}`).digest() : crypto.randomBytes(32);
function signUploadSessionToken(uid, email) {
  const payload = {
    uid,
    email: email || void 0,
    exp: Math.floor(Date.now() / 1e3) + 2 * 60 * 60
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto.createHmac("sha256", SESSION_HMAC_KEY).update(payloadB64).digest("base64url");
  return `sc_sess.${payloadB64}.${sigB64}`;
}
function verifyUploadSessionToken(token) {
  if (!token.startsWith("sc_sess.")) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [, payloadB64, sigB64] = parts;
  const expectedSig = crypto.createHmac("sha256", SESSION_HMAC_KEY).update(payloadB64).digest("base64url");
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8"));
  if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1e3)) {
    return null;
  }
  return {
    uid: payload.uid,
    email: payload.email,
    isFirebaseToken: false
  };
}
var bannedStatusCache = /* @__PURE__ */ new Map();
async function isAccountBannedInFirestore(uid, bearerToken) {
  if (!uid || uid.length > 128) return false;
  const now = Date.now();
  const cached = bannedStatusCache.get(uid);
  if (cached && cached.expiresAt > now) {
    return cached.banned;
  }
  const safeUid = encodeURIComponent(uid);
  const headers = bearerToken && !bearerToken.startsWith("sc_sess.") ? { Authorization: `Bearer ${bearerToken}` } : {};
  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers, signal: AbortSignal.timeout(4e3) }
    );
    if (userResp.ok) {
      const docData = await userResp.json().catch(() => null);
      const status = String(docData?.fields?.accountStatus?.stringValue || "active").toLowerCase();
      const banned = status === "banned" || status === "suspended";
      if (bannedStatusCache.size > 1e3) {
        const oldest = bannedStatusCache.keys().next().value;
        if (oldest) bannedStatusCache.delete(oldest);
      }
      bannedStatusCache.set(uid, { banned, expiresAt: now + 6e4 });
      return banned;
    }
  } catch {
  }
  return false;
}
async function verifyFirestoreRegisteredUser(uid, email, bearerToken) {
  if (!uid || uid.length > 128) return false;
  const safeUid = encodeURIComponent(uid);
  const cleanEmail = (email || "").trim().toLowerCase();
  const headers = bearerToken && !bearerToken.startsWith("sc_sess.") ? { Authorization: `Bearer ${bearerToken}` } : {};
  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5e3) }
    );
    if (userResp.ok) {
      const docData = await userResp.json().catch(() => null);
      const status = String(docData?.fields?.accountStatus?.stringValue || "active").toLowerCase();
      if (status === "banned" || status === "suspended") return false;
      return true;
    }
  } catch {
  }
  try {
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/adminUsers/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5e3) }
    );
    if (adminResp.ok) return true;
  } catch {
  }
  if (cleanEmail) {
    try {
      const qResp = await fetch(
        `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          signal: AbortSignal.timeout(5e3),
          body: JSON.stringify({
            structuredQuery: {
              from: [{ collectionId: "users" }],
              where: {
                fieldFilter: {
                  field: { fieldPath: "emailLower" },
                  op: "EQUAL",
                  value: { stringValue: cleanEmail }
                }
              },
              limit: 1
            }
          })
        }
      );
      if (qResp.ok) {
        const rows = await qResp.json().catch(() => []);
        if (Array.isArray(rows) && rows.some((r) => Boolean(r.document?.fields))) {
          return true;
        }
      }
    } catch {
    }
  }
  return false;
}
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09B2\u0997\u0987\u09A8 \u09B8\u09C7\u09B6\u09A8 \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09C1\u09A8\u09B0\u09BE\u09DF \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    res.status(401).json({ error: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09B2\u0997\u0987\u09A8 \u09B8\u09C7\u09B6\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  if (token.startsWith("sc_sess.")) {
    const sessUser = verifyUploadSessionToken(token);
    if (sessUser) {
      const banned = await isAccountBannedInFirestore(sessUser.uid, "");
      if (banned) {
        res.status(403).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09B8\u09CD\u09A5\u0997\u09BF\u09A4 \u09AC\u09BE \u09AC\u09CD\u09AF\u09BE\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
        return;
      }
      req.authUser = sessUser;
      next();
      return;
    }
    res.status(401).json({ error: "\u09B8\u09C7\u09B6\u09A8 \u09AE\u09C7\u09DF\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
    return;
  }
  try {
    const fbUser = await verifyFirebaseIdToken(token);
    const banned = await isAccountBannedInFirestore(fbUser.uid, token);
    if (banned) {
      res.status(403).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09B8\u09CD\u09A5\u0997\u09BF\u09A4 \u09AC\u09BE \u09AC\u09CD\u09AF\u09BE\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    req.authUser = { ...fbUser, isFirebaseToken: true };
    next();
  } catch (err) {
    res.status(401).json({ error: err?.message || "\u0985\u09AC\u09C8\u09A7 \u09AC\u09BE \u09AE\u09C7\u09DF\u09BE\u09A6\u09CB\u09A4\u09CD\u09A4\u09C0\u09B0\u09CD\u09A3 \u09B2\u0997\u0987\u09A8 \u099F\u09CB\u0995\u09C7\u09A8\u0964" });
  }
}
var mediaRegistry = /* @__PURE__ */ new Map();
var idempotencyCache = /* @__PURE__ */ new Map();
var filePathCache = /* @__PURE__ */ new Map();
try {
  if (fs.existsSync(REGISTRY_FILE)) {
    const raw = JSON.parse(fs.readFileSync(REGISTRY_FILE, "utf8"));
    if (Array.isArray(raw)) {
      for (const item of raw) {
        if (item?.uniqueMediaId) {
          mediaRegistry.set(item.uniqueMediaId, item);
        }
      }
    }
  }
} catch {
}
function persistRegistry() {
  try {
    const arr = Array.from(mediaRegistry.values()).slice(-5e3);
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify(arr), "utf8");
  } catch {
  }
}
var ALLOWED_CATEGORIES = {
  profile_picture: "Profile Picture",
  cover_photo: "Cover Photo",
  posts: "Posts",
  reels: "Reels",
  stories: "Stories",
  chat_media: "Chat Media",
  voice_notes: "Voice Notes",
  audio_tracks: "Audio Tracks",
  shop_media: "Shop Media",
  other_uploads: "Other Uploads"
};
var ALLOWED_IMAGE_MIMES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/avif"
]);
var ALLOWED_VIDEO_MIMES = /* @__PURE__ */ new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "video/3gpp",
  "video/ogg",
  "video/x-msvideo"
]);
var ALLOWED_AUDIO_MIMES = /* @__PURE__ */ new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/opus",
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac"
]);
function resolveMimeAndType(rawMime, fileName, requestedType) {
  const lowerMime = (rawMime || "").toLowerCase().split(";")[0].trim();
  const ext = path.extname(fileName || "").toLowerCase();
  if (ALLOWED_IMAGE_MIMES.has(lowerMime)) {
    return { mimeType: lowerMime === "image/jpg" ? "image/jpeg" : lowerMime, mediaType: "image", valid: true };
  }
  if (ALLOWED_AUDIO_MIMES.has(lowerMime)) {
    return { mimeType: lowerMime === "audio/mp3" ? "audio/mpeg" : lowerMime, mediaType: "audio", valid: true };
  }
  if (ALLOWED_VIDEO_MIMES.has(lowerMime)) {
    if (requestedType === "audio" && lowerMime === "video/webm") {
      return { mimeType: "audio/webm", mediaType: "audio", valid: true };
    }
    return { mimeType: lowerMime, mediaType: "video", valid: true };
  }
  if ([".jpg", ".jpeg"].includes(ext)) return { mimeType: "image/jpeg", mediaType: "image", valid: true };
  if (ext === ".png") return { mimeType: "image/png", mediaType: "image", valid: true };
  if (ext === ".webp") return { mimeType: "image/webp", mediaType: "image", valid: true };
  if (ext === ".gif") return { mimeType: "image/gif", mediaType: "image", valid: true };
  if (ext === ".heic" || ext === ".heif") return { mimeType: "image/heic", mediaType: "image", valid: true };
  if (ext === ".mp4" || ext === ".m4v") return { mimeType: "video/mp4", mediaType: "video", valid: true };
  if (ext === ".webm") {
    return requestedType === "audio" ? { mimeType: "audio/webm", mediaType: "audio", valid: true } : { mimeType: "video/webm", mediaType: "video", valid: true };
  }
  if (ext === ".mov") return { mimeType: "video/quicktime", mediaType: "video", valid: true };
  if (ext === ".mkv") return { mimeType: "video/x-matroska", mediaType: "video", valid: true };
  if (ext === ".mp3") return { mimeType: "audio/mpeg", mediaType: "audio", valid: true };
  if (ext === ".wav") return { mimeType: "audio/wav", mediaType: "audio", valid: true };
  if (ext === ".ogg" || ext === ".oga" || ext === ".opus") return { mimeType: "audio/ogg", mediaType: "audio", valid: true };
  if (ext === ".m4a") return { mimeType: "audio/mp4", mediaType: "audio", valid: true };
  if (ext === ".aac") return { mimeType: "audio/aac", mediaType: "audio", valid: true };
  if (ext === ".flac") return { mimeType: "audio/flac", mediaType: "audio", valid: true };
  if (ext === ".weba") return { mimeType: "audio/webm", mediaType: "audio", valid: true };
  if (requestedType === "audio" && (lowerMime.startsWith("audio/") || !lowerMime || lowerMime === "application/octet-stream")) {
    return { mimeType: lowerMime.startsWith("audio/") ? lowerMime : "audio/mpeg", mediaType: "audio", valid: true };
  }
  if (requestedType === "video" && (lowerMime.startsWith("video/") || !lowerMime || lowerMime === "application/octet-stream")) {
    return { mimeType: lowerMime.startsWith("video/") ? lowerMime : "video/mp4", mediaType: "video", valid: true };
  }
  if (requestedType === "image" && (lowerMime.startsWith("image/") || !lowerMime || lowerMime === "application/octet-stream")) {
    return { mimeType: lowerMime.startsWith("image/") ? lowerMime : "image/jpeg", mediaType: "image", valid: true };
  }
  return { mimeType: lowerMime || "application/octet-stream", mediaType: "image", valid: false };
}
function getSafeCategory(raw) {
  const clean = (raw || "other_uploads").toLowerCase().trim();
  return ALLOWED_CATEGORIES[clean] ? clean : "other_uploads";
}
function buildTelegramCaption(params) {
  const folderName = ALLOWED_CATEGORIES[params.categoryKey] || "Other Uploads";
  const cleanUsername = (params.username || "user").replace(/[^a-zA-Z0-9_.]/g, "").slice(0, 32) || "user";
  const isoDate = (/* @__PURE__ */ new Date()).toISOString();
  const header = [
    `Social City | Folder: ${folderName}`,
    `User: @${cleanUsername} | UID: ${params.uid}`,
    `MediaID: ${params.uniqueMediaId} | Type: ${params.mediaType.toUpperCase()}`,
    `Date: ${isoDate}`
  ].join("\n");
  const userCap = (params.caption || "").trim();
  if (!userCap) return header;
  const maxExtra = Math.max(0, 980 - header.length);
  const trimmedCap = userCap.slice(0, maxExtra);
  return `${header}
---
${trimmedCap}`;
}
async function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}
function guessMimeFromPath(filePath, mediaTypeHint) {
  const ext = path.extname(filePath || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".mp4" || ext === ".m4v") return mediaTypeHint === "audio" ? "audio/mp4" : "video/mp4";
  if (ext === ".webm") return mediaTypeHint === "audio" ? "audio/webm" : "video/webm";
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".mkv") return "video/x-matroska";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg" || ext === ".oga") return "audio/ogg";
  if (ext === ".opus") return "audio/opus";
  if (ext === ".m4a") return "audio/mp4";
  if (ext === ".aac") return "audio/aac";
  if (ext === ".flac") return "audio/flac";
  return "application/octet-stream";
}
async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function sanitizeTelegramText(raw) {
  return String(raw || "").replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot[REDACTED]");
}
function translateTelegramError(rawMsg) {
  const clean = sanitizeTelegramText(rawMsg);
  const lower = clean.toLowerCase();
  if (lower.includes("telegram_bot_token")) return clean;
  if (lower.includes("unauthorized") || lower.includes("not found") && lower.includes("token")) {
    return "Telegram Bot Token \u09B8\u09A0\u09BF\u0995 \u09A8\u09DF \u09AC\u09BE \u09AC\u09BE\u09A4\u09BF\u09B2 \u09B9\u09DF\u09C7 \u0997\u09C7\u099B\u09C7\u0964 Deployment Secrets-\u098F \u09B8\u09A0\u09BF\u0995 TELEGRAM_BOT_TOKEN \u09A6\u09BF\u09A8\u0964";
  }
  if (lower.includes("chat not found") || lower.includes("peer_id_invalid")) {
    return `Telegram \u099A\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2 (${CHANNEL_USERNAME} / ${DEFAULT_CHANNEL_ID}) \u0996\u09C1\u0981\u099C\u09C7 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u09AC\u099F\u099F\u09BF\u0995\u09C7 \u099A\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2\u09C7 Admin \u09B9\u09BF\u09B8\u09C7\u09AC\u09C7 \u09AF\u09CB\u0997 \u0995\u09B0\u09C1\u09A8\u0964`;
  }
  if (lower.includes("not enough rights") || lower.includes("need administrator rights") || lower.includes("bot is not a member") || lower.includes("have no rights") || lower.includes("kicked")) {
    return `\u09AC\u099F\u099F\u09BF\u09B0 \u099A\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2\u09C7 (${CHANNEL_USERNAME}) \u09AE\u09BF\u09A1\u09BF\u09DF\u09BE \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB\u09B0 Admin \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u09A8\u09C7\u0987\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 Bot-\u0995\u09C7 Post Messages \u0993 Delete Messages \u09AA\u09BE\u09B0\u09AE\u09BF\u09B6\u09A8 \u09A6\u09BF\u09A8\u0964`;
  }
  if (lower.includes("photo_invalid_dimensions") || lower.includes("image_process_failed")) {
    return "\u099B\u09AC\u09BF\u09B0 \u09B8\u09BE\u0987\u099C \u09AC\u09BE \u09B0\u09C7\u099C\u09CB\u09B2\u09BF\u0989\u09B6\u09A8 Telegram-\u098F \u09AA\u09CD\u09B0\u09B8\u09C7\u09B8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964";
  }
  if (lower.includes("request entity too large") || lower.includes("file is too big")) {
    return "\u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u09B8\u09BE\u0987\u099C Telegram Bot API-\u098F\u09B0 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09B8\u09C0\u09AE\u09BE \u0985\u09A4\u09BF\u0995\u09CD\u09B0\u09AE \u0995\u09B0\u09C7\u099B\u09C7\u0964";
  }
  return clean || "Telegram API \u09B8\u0982\u09AF\u09CB\u0997\u09C7 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964";
}
async function isFirestoreAdmin(uid, bearerToken) {
  if (!uid) return false;
  const safeUid = encodeURIComponent(uid);
  const headers = bearerToken && !bearerToken.startsWith("sc_sess.") ? { Authorization: `Bearer ${bearerToken}` } : {};
  try {
    const adminResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/adminUsers/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5e3) }
    );
    if (adminResp.ok) {
      const doc = await adminResp.json().catch(() => null);
      if (doc?.fields) {
        const isActive = doc.fields.isActive?.booleanValue;
        const role = String(doc.fields.role?.stringValue || "").toLowerCase();
        if (isActive !== false && (!role || ["admin", "superadmin", "super-admin", "super_admin", "moderator"].includes(role))) {
          return true;
        }
      }
    }
  } catch {
  }
  try {
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers, signal: AbortSignal.timeout(5e3) }
    );
    if (userResp.ok) {
      const doc = await userResp.json().catch(() => null);
      const role = String(doc?.fields?.role?.stringValue || "").toLowerCase();
      const isAdmin = doc?.fields?.isAdmin?.booleanValue === true;
      if (isAdmin || ["admin", "superadmin", "super-admin", "super_admin"].includes(role)) {
        return true;
      }
    }
  } catch {
  }
  return false;
}
function firestoreFieldMatchesMedia(fields, uniqueMediaId, msgIdNum) {
  if (!fields || typeof fields !== "object") return false;
  const inspectValue = (val) => {
    if (!val || typeof val !== "object") return false;
    if (uniqueMediaId && typeof val.stringValue === "string" && val.stringValue === uniqueMediaId) {
      return true;
    }
    if (msgIdNum > 0) {
      if (val.integerValue !== void 0 && Number(val.integerValue) === msgIdNum) return true;
      if (val.doubleValue !== void 0 && Number(val.doubleValue) === msgIdNum) return true;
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
async function queryCollectionByOwner(collectionId, ownerField, uid, bearerToken) {
  try {
    const reqHeaders = {
      "Content-Type": "application/json"
    };
    if (bearerToken && !bearerToken.startsWith("sc_sess.")) {
      reqHeaders.Authorization = `Bearer ${bearerToken}`;
    }
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`,
      {
        method: "POST",
        headers: reqHeaders,
        signal: AbortSignal.timeout(5e3),
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath: ownerField },
                op: "EQUAL",
                value: { stringValue: uid }
              }
            },
            limit: 100
          }
        })
      }
    );
    if (!resp.ok) return [];
    const rows = await resp.json().catch(() => []);
    return Array.isArray(rows) ? rows.map((r) => r.document || {}).filter((d) => Boolean(d.fields)) : [];
  } catch {
    return [];
  }
}
async function verifyFirestoreMediaOwnershipOrAdmin(uid, bearerToken, uniqueMediaId, msgIdNum) {
  if (!uid || !bearerToken) return false;
  if (await isFirestoreAdmin(uid, bearerToken)) return true;
  try {
    const safeUid = encodeURIComponent(uid);
    const reqHeaders = {};
    if (bearerToken && !bearerToken.startsWith("sc_sess.")) {
      reqHeaders.Authorization = `Bearer ${bearerToken}`;
    }
    const userResp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${safeUid}`,
      { headers: reqHeaders, signal: AbortSignal.timeout(5e3) }
    );
    if (userResp.ok) {
      const userDoc = await userResp.json().catch(() => null);
      if (firestoreFieldMatchesMedia(userDoc?.fields, uniqueMediaId, msgIdNum)) {
        return true;
      }
    }
  } catch {
  }
  const [postsDocs, storiesDocs, shopDocs] = await Promise.all([
    queryCollectionByOwner("posts", "authorId", uid, bearerToken),
    queryCollectionByOwner("stories", "authorId", uid, bearerToken),
    queryCollectionByOwner("shopProducts", "sellerUid", uid, bearerToken)
  ]);
  return [...postsDocs, ...storiesDocs, ...shopDocs].some(
    (d) => firestoreFieldMatchesMedia(d.fields, uniqueMediaId, msgIdNum)
  );
}
async function callTelegramApi(method, initFactory, attempts = 3) {
  const { botToken, apiBaseUrl } = getTelegramConfig();
  if (!botToken) {
    throw new Error("TELEGRAM_BOT_TOKEN \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u098F\u09A8\u09AD\u09BE\u09DF\u09B0\u09A8\u09AE\u09C7\u09A8\u09CD\u099F\u09C7 \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964");
  }
  const url = `${apiBaseUrl}/bot${botToken}/${method}`;
  let lastError = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const init = await initFactory();
      const timeoutSignal = AbortSignal.timeout(method.startsWith("send") ? 12e4 : 3e4);
      const signal = init.signal ? typeof AbortSignal.any === "function" ? AbortSignal.any([init.signal, timeoutSignal]) : init.signal : timeoutSignal;
      const resp = await fetch(url, { ...init, signal });
      const data = await resp.json().catch(() => null);
      if (resp.status === 429 && data?.parameters?.retry_after) {
        const waitSec = Math.min(30, Number(data.parameters.retry_after) || 2);
        await sleep(waitSec * 1e3);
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
    } catch (err) {
      const sanitizedMsg = sanitizeTelegramText(err?.message || "Telegram API request failed");
      lastError = new Error(sanitizedMsg);
      if (i < attempts - 1) {
        await sleep(700 * (i + 1));
        continue;
      }
    }
  }
  throw lastError || new Error("Telegram API request failed");
}
function extractTelegramFileInfo(msgResult, preferredType) {
  if (msgResult?.video) {
    return {
      fileId: msgResult.video.file_id,
      mimeType: msgResult.video.mime_type,
      fileSize: msgResult.video.file_size,
      width: msgResult.video.width,
      height: msgResult.video.height,
      duration: msgResult.video.duration
    };
  }
  if (msgResult?.audio) {
    return {
      fileId: msgResult.audio.file_id,
      mimeType: msgResult.audio.mime_type,
      fileSize: msgResult.audio.file_size,
      duration: msgResult.audio.duration
    };
  }
  if (msgResult?.voice) {
    return {
      fileId: msgResult.voice.file_id,
      mimeType: msgResult.voice.mime_type || "audio/ogg",
      fileSize: msgResult.voice.file_size,
      duration: msgResult.voice.duration
    };
  }
  if (msgResult?.animation) {
    return {
      fileId: msgResult.animation.file_id,
      mimeType: msgResult.animation.mime_type,
      fileSize: msgResult.animation.file_size,
      width: msgResult.animation.width,
      height: msgResult.animation.height,
      duration: msgResult.animation.duration
    };
  }
  if (msgResult?.document) {
    return {
      fileId: msgResult.document.file_id,
      mimeType: msgResult.document.mime_type,
      fileSize: msgResult.document.file_size
    };
  }
  if (Array.isArray(msgResult?.photo) && msgResult.photo.length > 0) {
    const largest = msgResult.photo[msgResult.photo.length - 1];
    return {
      fileId: largest.file_id,
      mimeType: "image/jpeg",
      fileSize: largest.file_size,
      width: largest.width,
      height: largest.height
    };
  }
  throw new Error(`Telegram upload succeeded (${preferredType}) but returned no file_id`);
}
function parseFrameRate(raw) {
  if (!raw || raw === "0/0") return void 0;
  const parts = raw.split("/");
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Math.round(num / den * 100) / 100;
    }
  }
  const single = Number(raw);
  return Number.isFinite(single) && single > 0 ? single : void 0;
}
async function probeVideoFile(filePath) {
  try {
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath],
      { timeout: 15e3, maxBuffer: 4 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout || "{}");
    const streams = Array.isArray(parsed?.streams) ? parsed.streams : [];
    const vStream = streams.find((s) => s?.codec_type === "video");
    const aStream = streams.find((s) => s?.codec_type === "audio");
    if (!vStream) return null;
    let width = Number(vStream.width) || void 0;
    let height = Number(vStream.height) || void 0;
    const rotTag = Number(vStream?.tags?.rotate ?? 0);
    const sideRotation = Array.isArray(vStream?.side_data_list) ? Number(vStream.side_data_list.find((d) => typeof d?.rotation === "number")?.rotation ?? 0) : 0;
    const rotation = Math.abs(rotTag || sideRotation);
    if (width && height && (rotation === 90 || rotation === 270)) {
      const tmp = width;
      width = height;
      height = tmp;
    }
    const rawDur = Number(vStream?.duration ?? parsed?.format?.duration ?? 0);
    const duration = Number.isFinite(rawDur) && rawDur > 0 ? Math.round(rawDur * 10) / 10 : void 0;
    const fps = parseFrameRate(vStream?.avg_frame_rate) || parseFrameRate(vStream?.r_frame_rate);
    return {
      formatName: String(parsed?.format?.format_name || "").toLowerCase(),
      vCodec: String(vStream.codec_name || "").toLowerCase(),
      aCodec: String(aStream?.codec_name || "").toLowerCase(),
      pixFmt: String(vStream.pix_fmt || "").toLowerCase() || void 0,
      profile: String(vStream.profile || "").toLowerCase() || void 0,
      width,
      height,
      duration,
      fps
    };
  } catch {
    return null;
  }
}
async function mp4HasFaststart(filePath) {
  let fh = null;
  try {
    fh = await fsp.open(filePath, "r");
    const st = await fh.stat();
    let offset = 0;
    const hdr = Buffer.alloc(16);
    let safetyBoxes = 0;
    while (offset + 8 <= st.size && safetyBoxes < 128) {
      safetyBoxes += 1;
      const { bytesRead } = await fh.read(hdr, 0, 16, offset);
      if (bytesRead < 8) break;
      const size32 = hdr.readUInt32BE(0);
      const boxType = hdr.toString("ascii", 4, 8);
      let boxSize = size32;
      if (size32 === 1) {
        if (bytesRead < 16) break;
        boxSize = Number(hdr.readBigUInt64BE(8));
      } else if (size32 === 0) {
        boxSize = st.size - offset;
      }
      if (boxType === "moov") return true;
      if (boxType === "mdat") return false;
      if (!Number.isFinite(boxSize) || boxSize < 8) break;
      offset += boxSize;
    }
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {
    });
  }
  return false;
}
function parseFfmpegTimeSec(line) {
  const m = line.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
async function runFfmpeg(args, timeoutMs = 18e4, opts) {
  const spawnCmd = HAS_NICE_BIN ? "nice" : "ffmpeg";
  const spawnArgs = HAS_NICE_BIN ? ["-n", "10", "ffmpeg", ...args] : args;
  if (!opts?.onProgressRatio) {
    try {
      await execFileAsync(spawnCmd, spawnArgs, {
        timeout: timeoutMs,
        maxBuffer: 8 * 1024 * 1024
      });
    } catch (err) {
      if (HAS_NICE_BIN && err?.code === "ENOENT") {
        await execFileAsync("ffmpeg", args, {
          timeout: timeoutMs,
          maxBuffer: 8 * 1024 * 1024
        });
        return;
      }
      throw err;
    }
    return;
  }
  await new Promise((resolve, reject) => {
    const child = spawn(spawnCmd, spawnArgs, { stdio: ["ignore", "ignore", "pipe"] });
    let finished = false;
    let errTail = "";
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        child.kill("SIGKILL");
      } catch {
      }
      reject(new Error("FFmpeg timed out"));
    }, timeoutMs);
    child.stderr?.on("data", (chunk) => {
      const txt = chunk.toString("utf8");
      errTail = (errTail + txt).slice(-1200);
      if (opts.durationSec && opts.durationSec > 0) {
        const sec = parseFfmpegTimeSec(txt);
        if (sec !== null && Number.isFinite(sec)) {
          opts.onProgressRatio(Math.min(1, Math.max(0, sec / opts.durationSec)));
        }
      }
    });
    child.on("error", (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (code === 0) {
        opts.onProgressRatio(1);
        resolve();
      } else {
        reject(new Error(errTail || `FFmpeg exited with code ${code}`));
      }
    });
  });
}
async function normalizeVideoForStreaming(params) {
  const targetMaxBytes = Math.max(1024 * 1024, params.maxUploadBytes - 512 * 1024);
  const probed = await probeVideoFile(params.inputPath);
  const vCodec = probed?.vCodec || "";
  const aCodec = probed?.aCodec || "";
  const dur = probed?.duration || params.duration;
  const isMp4Container = probed?.formatName?.includes("mp4") || probed?.formatName?.includes("m4v") || params.mimeType === "video/mp4";
  const isRemuxSafeContainer = isMp4Container || Boolean(probed?.formatName?.includes("mov")) || Boolean(probed?.formatName?.includes("matroska")) || Boolean(probed?.formatName?.includes("webm"));
  const isBrowserSafePixFmt = !probed?.pixFmt || probed.pixFmt === "yuv420p" || probed.pixFmt === "yuvj420p";
  const isBrowserSafeH264 = vCodec === "h264" && isBrowserSafePixFmt && !(probed?.profile || "").includes("high 10");
  const isBrowserSafeAudio = !aCodec || aCodec === "aac" || aCodec === "mp3";
  const estimatedBytesPerSec = dur && dur > 0 ? params.fileSize / dur : 0;
  const isAlreadyEfficientBitrate = (estimatedBytesPerSec > 0 ? estimatedBytesPerSec <= 2600 * 1024 : true) && Math.max(probed?.width || 0, probed?.height || 0) <= 1920 && Math.min(probed?.width || 0, probed?.height || 0) <= 1088;
  if (isRemuxSafeContainer && isBrowserSafeH264 && isBrowserSafeAudio && params.fileSize <= targetMaxBytes && isAlreadyEfficientBitrate) {
    if (isMp4Container) {
      const alreadyFaststart = await mp4HasFaststart(params.inputPath);
      if (alreadyFaststart) {
        return {
          uploadPath: params.inputPath,
          tempOutputPath: null,
          mimeType: "video/mp4",
          fileSize: params.fileSize,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur
        };
      }
    }
    params.onProgress?.(93, "\u09AB\u09BE\u09B8\u09CD\u099F-\u09B8\u09CD\u099F\u09BE\u09B0\u09CD\u099F \u09AA\u09CD\u09B0\u09B8\u09CD\u09A4\u09C1\u09A4 \u09B9\u099A\u09CD\u099B\u09C7...");
    const remuxPath = path.join(
      UPLOAD_TMP_DIR,
      `norm_remux_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.mp4`
    );
    try {
      await runFfmpeg([
        "-y",
        "-i",
        params.inputPath,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-sn",
        "-dn",
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        "-f",
        "mp4",
        remuxPath
      ]);
      const remuxStat = await fsp.stat(remuxPath);
      if (remuxStat.size > 0 && remuxStat.size <= params.maxUploadBytes) {
        return {
          uploadPath: remuxPath,
          tempOutputPath: remuxPath,
          mimeType: "video/mp4",
          fileSize: remuxStat.size,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur
        };
      }
      await fsp.unlink(remuxPath).catch(() => {
      });
    } catch {
      await fsp.unlink(remuxPath).catch(() => {
      });
    }
  }
  if (isRemuxSafeContainer && isBrowserSafeH264 && !isBrowserSafeAudio && params.fileSize <= targetMaxBytes && isAlreadyEfficientBitrate) {
    params.onProgress?.(92, "\u0985\u09A1\u09BF\u0993 \u0985\u09AA\u099F\u09BF\u09AE\u09BE\u0987\u099C \u09B9\u099A\u09CD\u099B\u09C7...");
    const audioFixPath = path.join(
      UPLOAD_TMP_DIR,
      `norm_acopy_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.mp4`
    );
    try {
      await runFfmpeg(
        [
          "-y",
          "-i",
          params.inputPath,
          "-map",
          "0:v:0",
          "-map",
          "0:a:0?",
          "-sn",
          "-dn",
          "-c:v",
          "copy",
          "-c:a",
          "aac",
          "-b:a",
          "96k",
          "-ac",
          "2",
          "-ar",
          "44100",
          "-movflags",
          "+faststart",
          "-f",
          "mp4",
          audioFixPath
        ],
        6e4
      );
      const fixStat = await fsp.stat(audioFixPath);
      if (fixStat.size > 0 && fixStat.size <= params.maxUploadBytes) {
        return {
          uploadPath: audioFixPath,
          tempOutputPath: audioFixPath,
          mimeType: "video/mp4",
          fileSize: fixStat.size,
          width: probed?.width || params.width,
          height: probed?.height || params.height,
          duration: dur
        };
      }
      await fsp.unlink(audioFixPath).catch(() => {
      });
    } catch {
      await fsp.unlink(audioFixPath).catch(() => {
      });
    }
  }
  const transcodePath = path.join(
    UPLOAD_TMP_DIR,
    `norm_h264_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.mp4`
  );
  const safeDur = dur && dur > 0 ? Math.max(1, dur) : void 0;
  const preliminaryTotalKbps = safeDur ? Math.floor(targetMaxBytes * 8 * 0.85 / safeDur / 1e3) : void 0;
  const audioKbps = aCodec ? preliminaryTotalKbps && preliminaryTotalKbps < 650 ? 64 : 96 : 0;
  const budgetVideoKbps = preliminaryTotalKbps ? Math.max(180, preliminaryTotalKbps - audioKbps) : void 0;
  const capVideoKbps = params.preserveOriginalQuality ? 2100 : 1350;
  const useConstrainedBitrate = Boolean(budgetVideoKbps && budgetVideoKbps < capVideoKbps);
  const shortSideMax = budgetVideoKbps && budgetVideoKbps < 520 ? 480 : params.preserveOriginalQuality && (!budgetVideoKbps || budgetVideoKbps >= 950) ? 1080 : 720;
  const longSideMax = shortSideMax === 1080 ? 1920 : shortSideMax === 720 ? 1280 : 854;
  const targetCapFps = budgetVideoKbps && budgetVideoKbps < 520 ? 24 : 30;
  const needsFpsCap = Boolean(probed?.fps && probed.fps > targetCapFps + 2);
  const pW = probed?.width || 0;
  const pH = probed?.height || 0;
  const maxBoxW = pW >= pH ? longSideMax : shortSideMax;
  const maxBoxH = pW >= pH ? shortSideMax : longSideMax;
  const alreadyFitsEvenDimensions = pW > 0 && pH > 0 && pW <= maxBoxW && pH <= maxBoxH && pW % 2 === 0 && pH % 2 === 0;
  const baseScale = `scale='if(gte(iw,ih),min(${longSideMax},iw),min(${shortSideMax},iw))':'if(gte(iw,ih),min(${shortSideMax},ih),min(${longSideMax},ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2`;
  const vfChain = [
    ...alreadyFitsEvenDimensions ? [] : [baseScale],
    ...needsFpsCap ? [`fps=${targetCapFps}`] : []
  ].join(",");
  const ffmpegTimeoutMs = Math.min(6e5, Math.max(24e4, Math.round((safeDur || 60) * 5e3)));
  try {
    return await runVideoTranscodeExclusive(async () => {
      params.onProgress?.(91, "\u09AD\u09BF\u09A1\u09BF\u0993 \u0985\u09AA\u099F\u09BF\u09AE\u09BE\u0987\u099C \u09B9\u099A\u09CD\u099B\u09C7...");
      const rateControlArgs = useConstrainedBitrate ? [
        "-b:v",
        `${budgetVideoKbps}k`,
        "-maxrate",
        `${Math.round(budgetVideoKbps * 1.2)}k`,
        "-bufsize",
        `${budgetVideoKbps * 2}k`
      ] : [
        "-crf",
        params.preserveOriginalQuality ? "22" : "24",
        "-maxrate",
        params.preserveOriginalQuality ? "2100k" : "1350k",
        "-bufsize",
        params.preserveOriginalQuality ? "4200k" : "2700k"
      ];
      await runFfmpeg(
        [
          "-y",
          "-i",
          params.inputPath,
          "-map",
          "0:v:0",
          "-map",
          "0:a:0?",
          "-sn",
          "-dn",
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-threads",
          FFMPEG_VIDEO_THREADS,
          ...rateControlArgs,
          "-g",
          "24",
          "-keyint_min",
          "12",
          "-sc_threshold",
          "0",
          "-profile:v",
          "main",
          "-level",
          "4.0",
          "-pix_fmt",
          "yuv420p",
          ...vfChain ? ["-vf", vfChain] : [],
          "-c:a",
          "aac",
          "-b:a",
          `${audioKbps || 96}k`,
          "-ac",
          audioKbps === 64 ? "1" : "2",
          "-ar",
          "44100",
          "-movflags",
          "+faststart",
          "-f",
          "mp4",
          transcodePath
        ],
        ffmpegTimeoutMs,
        safeDur ? {
          durationSec: safeDur,
          onProgressRatio: (ratio) => {
            params.onProgress?.(91 + Math.round(ratio * 4), "\u09AD\u09BF\u09A1\u09BF\u0993 \u0985\u09AA\u099F\u09BF\u09AE\u09BE\u0987\u099C \u09B9\u099A\u09CD\u099B\u09C7...");
          }
        } : void 0
      );
      let outStat = await fsp.stat(transcodePath);
      if (outStat.size > targetMaxBytes) {
        const probedOut = await probeVideoFile(transcodePath);
        const exactDur = Math.max(1, probedOut?.duration || dur || 30);
        const tightTotalKbps = Math.floor(targetMaxBytes * 8 * 0.82 / exactDur / 1e3);
        const tightAudioKbps = aCodec ? tightTotalKbps < 320 ? 48 : tightTotalKbps < 650 ? 64 : 96 : 0;
        const tightVideoKbps = Math.max(85, tightTotalKbps - tightAudioKbps);
        const tightScale = tightVideoKbps < 260 ? "scale='if(gte(iw,ih),min(640,iw),min(360,iw))':'if(gte(iw,ih),min(360,ih),min(640,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=20" : tightVideoKbps < 520 ? "scale='if(gte(iw,ih),min(854,iw),min(480,iw))':'if(gte(iw,ih),min(480,ih),min(854,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=24" : tightVideoKbps < 900 ? "scale='if(gte(iw,ih),min(1280,iw),min(720,iw))':'if(gte(iw,ih),min(720,ih),min(1280,ih))':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30" : baseScale;
        params.onProgress?.(94, "\u09AB\u09BE\u0987\u09B2 \u09B8\u09BE\u0987\u099C \u09B8\u09AE\u09A8\u09CD\u09AC\u09DF \u09B9\u099A\u09CD\u099B\u09C7...");
        const tightPath = path.join(
          UPLOAD_TMP_DIR,
          `norm_fit_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.mp4`
        );
        await runFfmpeg(
          [
            "-y",
            "-i",
            params.inputPath,
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-sn",
            "-dn",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-threads",
            FFMPEG_VIDEO_THREADS,
            "-b:v",
            `${tightVideoKbps}k`,
            "-maxrate",
            `${Math.round(tightVideoKbps * 1.12)}k`,
            "-bufsize",
            `${tightVideoKbps * 2}k`,
            "-g",
            "24",
            "-keyint_min",
            "12",
            "-sc_threshold",
            "0",
            "-profile:v",
            "main",
            "-level",
            "4.0",
            "-pix_fmt",
            "yuv420p",
            "-vf",
            tightScale,
            "-c:a",
            "aac",
            "-b:a",
            `${tightAudioKbps || 64}k`,
            "-ac",
            tightAudioKbps <= 64 ? "1" : "2",
            "-ar",
            "44100",
            "-movflags",
            "+faststart",
            "-f",
            "mp4",
            tightPath
          ],
          ffmpegTimeoutMs,
          {
            durationSec: exactDur,
            onProgressRatio: (ratio) => {
              params.onProgress?.(94 + Math.round(ratio * 2), "\u09AB\u09BE\u0987\u09B2 \u09B8\u09BE\u0987\u099C \u09B8\u09AE\u09A8\u09CD\u09AC\u09DF \u09B9\u099A\u09CD\u099B\u09C7...");
            }
          }
        );
        await fsp.unlink(transcodePath).catch(() => {
        });
        await fsp.rename(tightPath, transcodePath);
        outStat = await fsp.stat(transcodePath);
      }
      if (outStat.size > 0) {
        const finalProbe = await probeVideoFile(transcodePath);
        return {
          uploadPath: transcodePath,
          tempOutputPath: transcodePath,
          mimeType: "video/mp4",
          fileSize: outStat.size,
          width: finalProbe?.width || probed?.width || params.width,
          height: finalProbe?.height || probed?.height || params.height,
          duration: finalProbe?.duration || dur
        };
      }
      await fsp.unlink(transcodePath).catch(() => {
      });
      return {
        uploadPath: params.inputPath,
        tempOutputPath: null,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        width: probed?.width || params.width,
        height: probed?.height || params.height,
        duration: dur
      };
    });
  } catch (ffmpegErr) {
    console.warn("Video normalization skipped, using original file:", ffmpegErr?.message || ffmpegErr);
    await fsp.unlink(transcodePath).catch(() => {
    });
  }
  return {
    uploadPath: params.inputPath,
    tempOutputPath: null,
    mimeType: params.mimeType,
    fileSize: params.fileSize,
    width: probed?.width || params.width,
    height: probed?.height || params.height,
    duration: dur
  };
}
async function uploadFileToTelegramChannel(params) {
  const { channelId, maxUploadBytes } = getTelegramConfig();
  let effectivePath = params.filePath;
  let tempNormalizedPath = null;
  let effectiveMime = params.mimeType;
  let effectiveSize = params.fileSize;
  let effectiveWidth = params.width;
  let effectiveHeight = params.height;
  let effectiveDuration = params.duration;
  let effectiveOriginalName = params.originalName;
  try {
    if (params.mediaType === "video") {
      const normalized = await normalizeVideoForStreaming({
        inputPath: params.filePath,
        mimeType: params.mimeType,
        fileSize: params.fileSize,
        maxUploadBytes,
        width: params.width,
        height: params.height,
        duration: params.duration,
        preserveOriginalQuality: params.preserveOriginalQuality,
        onProgress: params.onProgress
      });
      effectivePath = normalized.uploadPath;
      tempNormalizedPath = normalized.tempOutputPath;
      effectiveMime = normalized.mimeType;
      effectiveSize = normalized.fileSize;
      effectiveWidth = normalized.width;
      effectiveHeight = normalized.height;
      effectiveDuration = normalized.duration;
      if (effectiveMime === "video/mp4") {
        const base = path.basename(effectiveOriginalName || params.uniqueMediaId, path.extname(effectiveOriginalName || ""));
        effectiveOriginalName = `${base || params.uniqueMediaId}.mp4`;
      }
    } else if (params.mediaType === "audio") {
      const lowerMime = (effectiveMime || "").toLowerCase();
      const isVoiceCapture = params.categoryKey === "voice_notes" || lowerMime.includes("webm") || lowerMime.includes("ogg") || lowerMime.includes("wav") || lowerMime.includes("opus");
      const needsUniversalMp3 = isVoiceCapture || lowerMime !== "audio/mpeg" && lowerMime !== "audio/mp3" && lowerMime !== "audio/mp4" && lowerMime !== "audio/m4a" && lowerMime !== "audio/x-m4a";
      if (needsUniversalMp3) {
        const mp3Path = path.join(
          UPLOAD_TMP_DIR,
          `norm_aud_${Date.now()}_${crypto.randomBytes(4).toString("hex")}.mp3`
        );
        try {
          await runFfmpeg([
            "-y",
            "-i",
            params.filePath,
            "-vn",
            "-af",
            "highpass=f=80,loudnorm=I=-14:TP=-1.5:LRA=11",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "1",
            mp3Path
          ], 45e3);
        } catch {
          await runFfmpeg([
            "-y",
            "-i",
            params.filePath,
            "-vn",
            "-af",
            "volume=1.5",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "128k",
            "-ar",
            "44100",
            "-ac",
            "1",
            mp3Path
          ], 45e3).catch(() => {
          });
        }
        try {
          const mp3Stat = await fsp.stat(mp3Path);
          if (mp3Stat.size > 0 && mp3Stat.size <= maxUploadBytes) {
            effectivePath = mp3Path;
            tempNormalizedPath = mp3Path;
            effectiveMime = "audio/mpeg";
            effectiveSize = mp3Stat.size;
            const base = path.basename(effectiveOriginalName || params.uniqueMediaId, path.extname(effectiveOriginalName || ""));
            effectiveOriginalName = `${base || params.uniqueMediaId}.mp3`;
          } else {
            await fsp.unlink(mp3Path).catch(() => {
            });
          }
        } catch {
          await fsp.unlink(mp3Path).catch(() => {
          });
        }
      }
    }
    if (effectiveSize > maxUploadBytes) {
      const limitMb = Math.round(maxUploadBytes / (1024 * 1024));
      throw new Error(`\u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u09B8\u09BE\u0987\u099C \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09B8\u09C0\u09AE\u09BE (${limitMb} MB) \u0985\u09A4\u09BF\u0995\u09CD\u09B0\u09AE \u0995\u09B0\u09C7\u099B\u09C7\u0964`);
    }
    const tgCaption = buildTelegramCaption({
      categoryKey: params.categoryKey,
      username: params.username,
      uid: params.uid,
      uniqueMediaId: params.uniqueMediaId,
      mediaType: params.mediaType,
      caption: params.caption
    });
    let method = "sendPhoto";
    let fieldName = "photo";
    const useDocumentForImage = params.mediaType === "image" && (effectiveSize > 9.5 * 1024 * 1024 || effectiveMime === "image/gif" || params.preserveOriginalQuality);
    if (params.mediaType === "video") {
      method = "sendVideo";
      fieldName = "video";
    } else if (params.mediaType === "audio") {
      if (effectiveMime === "audio/mpeg" || effectiveMime === "audio/mp3" || effectiveMime === "audio/mp4" || effectiveMime === "audio/m4a" || effectiveMime === "audio/x-m4a") {
        method = "sendAudio";
        fieldName = "audio";
      } else if (params.categoryKey === "voice_notes" && (effectiveMime.includes("ogg") || effectiveMime.includes("opus"))) {
        method = "sendVoice";
        fieldName = "voice";
      } else {
        method = "sendDocument";
        fieldName = "document";
      }
    } else if (useDocumentForImage) {
      method = "sendDocument";
      fieldName = "document";
    }
    const defaultExt = params.mediaType === "video" ? "mp4" : params.mediaType === "audio" ? "mp3" : "jpg";
    const safeFilename = (effectiveOriginalName || `${params.uniqueMediaId}.${defaultExt}`).replace(/[^\w.\-]/g, "_");
    const sendViaTelegram = async (targetMethod, targetField) => callTelegramApi(targetMethod, async () => {
      const blob = await openAsBlob(effectivePath, { type: effectiveMime });
      const form = new FormData();
      form.append("chat_id", channelId);
      form.append("caption", tgCaption);
      form.append(targetField, blob, safeFilename);
      if (targetMethod === "sendVideo") {
        form.append("supports_streaming", "true");
        if (effectiveWidth && effectiveWidth > 0) form.append("width", String(Math.round(effectiveWidth)));
        if (effectiveHeight && effectiveHeight > 0) form.append("height", String(Math.round(effectiveHeight)));
        if (effectiveDuration && effectiveDuration > 0) form.append("duration", String(Math.round(effectiveDuration)));
      } else if (targetMethod === "sendAudio" || targetMethod === "sendVoice") {
        if (effectiveDuration && effectiveDuration > 0) form.append("duration", String(Math.round(effectiveDuration)));
        if (targetMethod === "sendAudio" && params.caption) {
          form.append("title", params.caption.slice(0, 64));
        }
      }
      return {
        method: "POST",
        body: form
      };
    });
    params.onProgress?.(96, "\u09AA\u09CD\u09B0\u09B8\u09C7\u09B8\u09BF\u0982...");
    let uploadTick = 96;
    const uploadHeartbeat = setInterval(() => {
      uploadTick = Math.min(98, uploadTick + 1);
      params.onProgress?.(uploadTick, "\u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u09B9\u099A\u09CD\u099B\u09C7...");
    }, 1200);
    let msgResult;
    try {
      msgResult = await sendViaTelegram(method, fieldName);
    } catch (err) {
      const rawMsg = String(err?.message || "");
      const lower = rawMsg.toLowerCase();
      const isAuthOrLimitError = lower.includes("unauthorized") || lower.includes("chat not found") || lower.includes("peer_id_invalid") || lower.includes("not enough rights") || lower.includes("need administrator rights") || lower.includes("bot is not a member") || lower.includes("have no rights") || lower.includes("kicked") || lower.includes("request entity too large") || lower.includes("file is too big") || lower.includes("telegram_bot_token");
      if (method !== "sendDocument" && !isAuthOrLimitError) {
        try {
          msgResult = await sendViaTelegram("sendDocument", "document");
        } catch (docErr) {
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
    const finalMime = params.mediaType === "video" && effectiveMime === "video/mp4" ? "video/mp4" : fileInfo.mimeType || effectiveMime;
    const finalSize = fileInfo.fileSize || effectiveSize;
    await seedMediaCacheFromLocalFile({
      fileId: fileInfo.fileId,
      sourcePath: effectivePath,
      filePath: safeFilename,
      mimeType: finalMime,
      size: effectiveSize
    });
    const record = {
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
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    mediaRegistry.set(record.uniqueMediaId, record);
    persistRegistry();
    return record;
  } finally {
    if (tempNormalizedPath) {
      await fsp.unlink(tempNormalizedPath).catch(() => {
      });
    }
  }
}
var upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_TMP_DIR),
    filename: (_req, file, cb) => {
      const safeExt = path.extname(file.originalname || "").replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10);
      cb(null, `up_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${safeExt}`);
    }
  }),
  limits: {
    fileSize: 2e3 * 1024 * 1024
    // Enforced precisely per Bot API config in handler
  }
});
var chunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024
    // 12MB max per chunk
  }
});
var app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  const allowedOriginsRaw = (process.env.ALLOWED_ORIGINS || "").trim();
  const reqOrigin = String(req.headers.origin || "").trim();
  if (allowedOriginsRaw && allowedOriginsRaw !== "*") {
    const allowList = allowedOriginsRaw.split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
    if (reqOrigin && allowList.includes(reqOrigin.replace(/\/+$/, ""))) {
      res.setHeader("Access-Control-Allow-Origin", reqOrigin);
      res.setHeader("Vary", "Origin");
    }
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, Range, X-Upload-Session, X-Chunk-Index, X-Idempotency-Key, Cache-Control, Accept, X-Requested-With"
  );
  res.setHeader(
    "Access-Control-Expose-Headers",
    "Accept-Ranges, Content-Range, Content-Length, Content-Type, Content-Disposition, X-Media-Cache"
  );
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: "2mb" }));
app.get("/api/health", (_req, res) => {
  const cfg = getTelegramConfig();
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    service: "social-city",
    uptimeSec: Math.floor(process.uptime()),
    nodeVersion: process.version,
    firebaseProjectId: FIREBASE_PROJECT_ID,
    telegramConfigured: Boolean(cfg.botToken),
    channelId: cfg.channelId,
    dataDir: DATA_DIR,
    env: process.env.NODE_ENV || "development"
  });
});
var rateLimitBuckets = /* @__PURE__ */ new Map();
function createRateLimiter(bucketPrefix, maxRequests, windowMs) {
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${bucketPrefix}:${ip}`;
    const now = Date.now();
    const entry = rateLimitBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      rateLimitBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({ error: "\u0985\u09A4\u09BF\u09B0\u09BF\u0995\u09CD\u09A4 \u0985\u09A8\u09C1\u09B0\u09CB\u09A7 \u09AA\u09BE\u09A0\u09BE\u09A8\u09CB \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0995\u09BF\u099B\u09C1\u0995\u09CD\u09B7\u09A3 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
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
}, 5 * 60 * 1e3).unref();
var authTokenLimiter = createRateLimiter("auth_token", 30, 6e4);
var mediaMutationLimiter = createRateLimiter("media_mut", 120, 6e4);
var chunkUploadLimiter = createRateLimiter("media_chunk", 600, 6e4);
var verifyLimiter = createRateLimiter("tg_verify", 15, 6e4);
app.post("/api/auth/upload-token", authTokenLimiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      res.status(401).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0985\u09A5\u09B0\u09BE\u0987\u099C\u09C7\u09B6\u09A8 \u09B9\u09C7\u09A1\u09BE\u09B0\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken || idToken.startsWith("sc_sess.")) {
      res.status(401).json({ error: "\u09AE\u09C2\u09B2 Firebase \u09B2\u0997\u0987\u09A8 \u099F\u09CB\u0995\u09C7\u09A8 \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u0964" });
      return;
    }
    const fbUser = await verifyFirebaseIdToken(idToken);
    if (!fbUser?.uid || fbUser.uid.startsWith("demo_user_")) {
      res.status(401).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0987\u0989\u099C\u09BE\u09B0 \u09B8\u09C7\u09B6\u09A8\u0964" });
      return;
    }
    const registered = await verifyFirestoreRegisteredUser(fbUser.uid, fbUser.email, idToken);
    if (!registered) {
      res.status(403).json({ error: "\u0986\u09AA\u09A8\u09BE\u09B0 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF \u09AC\u09BE \u09B8\u09CD\u09A5\u0997\u09BF\u09A4 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    const token = signUploadSessionToken(fbUser.uid, fbUser.email);
    res.json({ ok: true, token, uid: fbUser.uid });
  } catch {
    res.status(401).json({ error: "Session verification failed" });
  }
});
app.get("/api/telegram/status", (_req, res) => {
  const cfg = getTelegramConfig();
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    configured: Boolean(cfg.botToken),
    channelId: cfg.channelId,
    channelUsername: CHANNEL_USERNAME,
    channelLink: CHANNEL_LINK,
    storageMode: cfg.isLocalBotApi ? "local-bot-api" : "telegram-cloud-bot-api",
    maxUploadBytes: cfg.maxUploadBytes,
    maxDownloadBytes: cfg.maxDownloadBytes
  });
});
app.get("/api/telegram/verify", verifyLimiter, async (_req, res) => {
  const cfg = getTelegramConfig();
  res.setHeader("Cache-Control", "no-store");
  const basePayload = {
    ok: false,
    configured: Boolean(cfg.botToken),
    botTokenValid: false,
    botUsername: void 0,
    channelId: cfg.channelId,
    channelUsername: CHANNEL_USERNAME,
    channelLink: CHANNEL_LINK,
    channelReachable: false,
    channelTitle: void 0,
    botStatus: void 0,
    botIsAdmin: false,
    canPostMessages: false,
    canDeleteMessages: false,
    errorDetail: void 0
  };
  if (!cfg.botToken) {
    res.json({
      ...basePayload,
      errorDetail: "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 TELEGRAM_BOT_TOKEN \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964 Deployment Secrets-\u098F \u09AC\u099F \u099F\u09CB\u0995\u09C7\u09A8 \u09AF\u09C1\u0995\u09CD\u09A4 \u0995\u09B0\u09C1\u09A8\u0964"
    });
    return;
  }
  try {
    const me = await callTelegramApi("getMe", () => ({ method: "GET" }), 1);
    basePayload.botTokenValid = Boolean(me?.id);
    basePayload.botUsername = me?.username ? `@${me.username}` : void 0;
    try {
      const chat = await callTelegramApi(
        "getChat",
        () => ({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: cfg.channelId })
        }),
        1
      );
      basePayload.channelReachable = Boolean(chat?.id);
      basePayload.channelTitle = chat?.title || void 0;
      if (me?.id) {
        const member = await callTelegramApi(
          "getChatMember",
          () => ({
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: cfg.channelId, user_id: me.id })
          }),
          1
        );
        const status = String(member?.status || "");
        basePayload.botStatus = status || void 0;
        const isCreator = status === "creator";
        const isAdmin = status === "administrator" || isCreator;
        basePayload.botIsAdmin = isAdmin;
        basePayload.canPostMessages = isCreator || Boolean(member?.can_post_messages);
        basePayload.canDeleteMessages = isCreator || Boolean(member?.can_delete_messages);
        if (!isAdmin) {
          basePayload.errorDetail = `\u09AC\u099F\u099F\u09BF (${basePayload.botUsername || "Bot"}) \u098F\u0996\u09A8\u09CB \u099A\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2\u09C7 (${CHANNEL_USERNAME}) Admin \u09A8\u09DF\u0964`;
        } else if (!basePayload.canPostMessages) {
          basePayload.errorDetail = `\u09AC\u099F\u099F\u09BF\u09B0 \u099A\u09CD\u09AF\u09BE\u09A8\u09C7\u09B2\u09C7 (${CHANNEL_USERNAME}) Post Messages \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u099A\u09BE\u09B2\u09C1 \u09A8\u09C7\u0987\u0964`;
        } else {
          basePayload.ok = true;
        }
      }
    } catch (chatErr) {
      basePayload.errorDetail = translateTelegramError(chatErr?.message || "Channel check failed");
    }
    res.json(basePayload);
  } catch (err) {
    res.json({
      ...basePayload,
      errorDetail: translateTelegramError(err?.message || "Bot token check failed")
    });
  }
});
app.post("/api/media/upload", mediaMutationLimiter, requireAuth, upload.single("file"), async (req, res) => {
  const tempPath = req.file?.path;
  try {
    if (!req.file || !tempPath) {
      res.status(400).json({ error: "\u0995\u09CB\u09A8\u09CB \u09AE\u09BF\u09A1\u09BF\u09DF\u09BE \u09AB\u09BE\u0987\u09B2 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const uid = req.authUser.uid;
    const body = req.body || {};
    const categoryKey = getSafeCategory(body.category);
    const requestedType = body.mediaType === "video" ? "video" : body.mediaType === "audio" ? "audio" : body.mediaType === "image" ? "image" : void 0;
    const resolved = resolveMimeAndType(req.file.mimetype, req.file.originalname, requestedType);
    if (!resolved.valid) {
      res.status(415).json({ error: `\u0985\u09B8\u09AE\u09B0\u09CD\u09A5\u09BF\u09A4 \u09AB\u09BE\u0987\u09B2 \u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F (${req.file.mimetype})\u0964` });
      return;
    }
    const cfg = getTelegramConfig();
    const maxRawIntakeBytes = resolved.mediaType === "video" ? Math.max(cfg.maxUploadBytes, 500 * 1024 * 1024) : cfg.maxUploadBytes;
    if (req.file.size > maxRawIntakeBytes) {
      const limitMb = Math.round(maxRawIntakeBytes / (1024 * 1024));
      res.status(413).json({ error: `\u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u09B8\u09BE\u0987\u099C \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A \u09B8\u09C0\u09AE\u09BE (${limitMb} MB) \u0985\u09A4\u09BF\u0995\u09CD\u09B0\u09AE \u0995\u09B0\u09C7\u099B\u09C7\u0964` });
      return;
    }
    const fileHash = await computeFileSha256(tempPath);
    const idempotencyKey = String(body.idempotencyKey || `${uid}:${categoryKey}:${fileHash}`);
    const existing = idempotencyCache.get(idempotencyKey);
    if (existing && existing.expiresAt > Date.now()) {
      res.json({ ok: true, deduplicated: true, ...existing.result });
      return;
    }
    const uniqueMediaId = typeof body.uniqueMediaId === "string" && /^[a-zA-Z0-9_-]{6,80}$/.test(body.uniqueMediaId) ? body.uniqueMediaId : `sc_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
    const record = await uploadFileToTelegramChannel({
      filePath: tempPath,
      originalName: req.file.originalname,
      mimeType: resolved.mimeType,
      mediaType: resolved.mediaType,
      fileSize: req.file.size,
      categoryKey,
      uid,
      username: String(body.username || req.authUser?.email?.split("@")[0] || "user"),
      uniqueMediaId,
      caption: typeof body.caption === "string" ? body.caption : void 0,
      width: body.width ? Number(body.width) : void 0,
      height: body.height ? Number(body.height) : void 0,
      duration: body.duration ? Number(body.duration) : void 0,
      preserveOriginalQuality: body.preserveOriginalQuality === "true"
    });
    idempotencyCache.set(idempotencyKey, {
      result: record,
      expiresAt: Date.now() + 15 * 60 * 1e3
    });
    res.json({ ok: true, ...record });
  } catch (err) {
    console.error("Media upload error:", err?.message || err);
    res.status(500).json({ error: err?.message || "\u09AE\u09BF\u09A1\u09BF\u09DF\u09BE \u0986\u09AA\u09B2\u09CB\u09A1 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
  } finally {
    if (tempPath) {
      await fsp.unlink(tempPath).catch(() => {
      });
    }
  }
});
var chunkSessions = /* @__PURE__ */ new Map();
app.post("/api/media/upload-init", mediaMutationLimiter, requireAuth, async (req, res) => {
  try {
    const uid = req.authUser.uid;
    const {
      fileName = "media.mp4",
      mimeType = "video/mp4",
      totalSize = 0,
      totalChunks = 1,
      category = "posts",
      mediaType,
      uniqueMediaId,
      username = "user",
      caption,
      width,
      height,
      duration
    } = req.body || {};
    const resolved = resolveMimeAndType(String(mimeType), String(fileName), mediaType);
    if (!resolved.valid) {
      res.status(415).json({ error: `\u0985\u09B8\u09AE\u09B0\u09CD\u09A5\u09BF\u09A4 \u09AB\u09BE\u0987\u09B2 \u09AB\u09B0\u09AE\u09CD\u09AF\u09BE\u099F (${mimeType})\u0964` });
      return;
    }
    const sizeNum = Number(totalSize);
    const chunksNum = Number(totalChunks);
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: "TELEGRAM_BOT_TOKEN \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u098F\u09A8\u09AD\u09BE\u09DF\u09B0\u09A8\u09AE\u09C7\u09A8\u09CD\u099F\u09C7 \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const maxRawIntakeBytes = resolved.mediaType === "video" ? Math.max(cfg.maxUploadBytes, 500 * 1024 * 1024) : cfg.maxUploadBytes;
    if (!Number.isFinite(sizeNum) || sizeNum <= 0 || sizeNum > maxRawIntakeBytes) {
      const limitMb = Math.round(maxRawIntakeBytes / (1024 * 1024));
      res.status(413).json({ error: `\u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u09B8\u09BE\u0987\u099C \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09B8\u09C0\u09AE\u09BE\u09B0 (\u09E7 \u09AC\u09BE\u0987\u099F - ${limitMb} MB) \u09AE\u09A7\u09CD\u09AF\u09C7 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964` });
      return;
    }
    if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 5e3) {
      res.status(400).json({ error: "Invalid chunk count" });
      return;
    }
    const uploadId = `chk_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const dirPath = path.join(CHUNK_TMP_DIR, uploadId);
    await fsp.mkdir(dirPath, { recursive: true });
    const safeMediaId = typeof uniqueMediaId === "string" && /^[a-zA-Z0-9_-]{6,80}$/.test(uniqueMediaId) ? uniqueMediaId : `sc_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
    const session = {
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
      caption: typeof caption === "string" ? caption : void 0,
      width: width ? Number(width) : void 0,
      height: height ? Number(height) : void 0,
      duration: duration ? Number(duration) : void 0,
      receivedChunks: /* @__PURE__ */ new Set(),
      dirPath,
      createdAt: Date.now()
    };
    chunkSessions.set(uploadId, session);
    res.json({ ok: true, uploadId, uniqueMediaId: safeMediaId });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Chunk upload initialization failed" });
  }
});
app.post("/api/media/upload-chunk", chunkUploadLimiter, requireAuth, chunkUpload.single("chunk"), async (req, res) => {
  try {
    const uid = req.authUser.uid;
    const uploadId = String(req.body?.uploadId || "");
    const chunkIndex = Number(req.body?.chunkIndex);
    const session = chunkSessions.get(uploadId);
    if (!session || session.uid !== uid) {
      res.status(404).json({ error: "Upload session not found or unauthorized" });
      return;
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      res.status(400).json({ error: "Invalid chunk index" });
      return;
    }
    if (!req.file?.buffer) {
      res.status(400).json({ error: "Missing chunk payload" });
      return;
    }
    const chunkPath = path.join(session.dirPath, `${chunkIndex}.part`);
    await fsp.writeFile(chunkPath, req.file.buffer);
    session.receivedChunks.add(chunkIndex);
    res.json({
      ok: true,
      chunkIndex,
      receivedCount: session.receivedChunks.size,
      totalChunks: session.totalChunks
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Chunk upload failed" });
  }
});
var uploadJobs = /* @__PURE__ */ new Map();
app.post("/api/media/upload-complete", mediaMutationLimiter, requireAuth, async (req, res) => {
  const uid = req.authUser.uid;
  const uploadId = String(req.body?.uploadId || "");
  const session = chunkSessions.get(uploadId);
  if (!session || session.uid !== uid) {
    res.status(404).json({ error: "Upload session not found or unauthorized" });
    return;
  }
  for (let i = 0; i < session.totalChunks; i++) {
    if (!session.receivedChunks.has(i)) {
      res.status(400).json({ error: `Chunk #${i} \u0985\u09A8\u09C1\u09AA\u09B8\u09CD\u09A5\u09BF\u09A4\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B0\u09BF\u099F\u09CD\u09B0\u09BE\u0987 \u0995\u09B0\u09C1\u09A8\u0964`, missingChunk: i });
      return;
    }
  }
  chunkSessions.delete(uploadId);
  const preserveOriginalQuality = req.body?.preserveOriginalQuality === true;
  const jobId = `job_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
  const job = {
    jobId,
    uid,
    status: "processing",
    stage: "\u09AA\u09CD\u09B0\u09B8\u09C7\u09B8\u09BF\u0982...",
    progress: 90,
    createdAt: Date.now()
  };
  uploadJobs.set(jobId, job);
  const assembledPath = path.join(UPLOAD_TMP_DIR, `assembled_${uploadId}_${crypto.randomBytes(4).toString("hex")}`);
  void (async () => {
    try {
      const writeStream = fs.createWriteStream(assembledPath, { highWaterMark: 1024 * 1024 });
      const writeErrorPromise = new Promise((_resolve, reject) => {
        writeStream.once("error", reject);
      });
      for (let i = 0; i < session.totalChunks; i++) {
        const partPath = path.join(session.dirPath, `${i}.part`);
        const rs = fs.createReadStream(partPath, { highWaterMark: 1024 * 1024 });
        for await (const chunk of rs) {
          if (!writeStream.write(chunk)) {
            await Promise.race([
              writeErrorPromise,
              new Promise((resolve) => writeStream.once("drain", resolve))
            ]);
          }
        }
        await fsp.unlink(partPath).catch(() => {
        });
      }
      await new Promise((resolve, reject) => {
        writeStream.once("error", reject);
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
        }
      });
      job.status = "done";
      job.progress = 100;
      job.stage = "\u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u2713";
      job.record = record;
    } catch (err) {
      console.error("Chunk assemble/upload error:", err?.message || err);
      job.status = "error";
      job.error = err?.message || "\u09AB\u09BE\u0987\u09B2 \u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964";
    } finally {
      await fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {
      });
      await fsp.unlink(assembledPath).catch(() => {
      });
    }
  })();
  res.status(202).json({ ok: true, pending: true, jobId });
});
app.get("/api/media/upload-status/:jobId", requireAuth, (req, res) => {
  const uid = req.authUser.uid;
  const jobId = String(req.params.jobId || "");
  const job = uploadJobs.get(jobId);
  if (!job || job.uid !== uid) {
    res.status(404).json({ ok: false, error: "Upload job not found or expired" });
    return;
  }
  if (job.status === "done" && job.record) {
    res.json({
      ok: true,
      status: "done",
      progress: 100,
      stage: job.stage,
      ...job.record
    });
    return;
  }
  if (job.status === "error") {
    res.status(500).json({
      ok: false,
      status: "error",
      error: job.error || "\u09AB\u09BE\u0987\u09B2 \u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964"
    });
    return;
  }
  res.json({
    ok: true,
    status: "processing",
    progress: job.progress,
    stage: job.stage
  });
});
var MAX_CACHE_TOTAL_BYTES = 800 * 1024 * 1024;
var MAX_SINGLE_CACHED_FILE_BYTES = 35 * 1024 * 1024;
var cachedMediaIndex = /* @__PURE__ */ new Map();
var activeMediaDownloads = /* @__PURE__ */ new Map();
var activeBackgroundWarmCount = 0;
function getMediaCacheKey(fileId) {
  return crypto.createHash("sha256").update(fileId).digest("hex").slice(0, 40);
}
function getCacheFilePaths(fileId) {
  const key = getMediaCacheKey(fileId);
  return {
    binPath: path.join(MEDIA_CACHE_DIR, `${key}.bin`),
    metaPath: path.join(MEDIA_CACHE_DIR, `${key}.json`),
    partPath: path.join(MEDIA_CACHE_DIR, `${key}.part`)
  };
}
function loadCachedMediaFromDisk(fileId) {
  const inMem = cachedMediaIndex.get(fileId);
  if (inMem && fs.existsSync(inMem.binPath)) {
    inMem.lastAccessedAt = Date.now();
    return inMem;
  }
  const { binPath, metaPath } = getCacheFilePaths(fileId);
  try {
    if (fs.existsSync(binPath) && fs.existsSync(metaPath)) {
      const stat = fs.statSync(binPath);
      const parsed = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      if (stat.size > 0) {
        const entry = {
          fileId,
          binPath,
          filePath: String(parsed.filePath || ""),
          mimeType: String(parsed.mimeType || "application/octet-stream"),
          size: stat.size,
          lastAccessedAt: Date.now()
        };
        cachedMediaIndex.set(fileId, entry);
        return entry;
      }
    }
  } catch {
  }
  return null;
}
async function seedMediaCacheFromLocalFile(params) {
  if (!params.fileId || params.size <= 0 || params.size > MAX_SINGLE_CACHED_FILE_BYTES) {
    return;
  }
  const { binPath, metaPath } = getCacheFilePaths(params.fileId);
  const tmpPath = `${binPath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    try {
      await fsp.link(params.sourcePath, tmpPath);
    } catch {
      await fsp.copyFile(params.sourcePath, tmpPath);
    }
    await fsp.rename(tmpPath, binPath);
    const stat = await fsp.stat(binPath);
    const entry = {
      fileId: params.fileId,
      binPath,
      filePath: params.filePath,
      mimeType: params.mimeType,
      size: stat.size,
      lastAccessedAt: Date.now()
    };
    await fsp.writeFile(metaPath, JSON.stringify(entry), "utf8").catch(() => {
    });
    cachedMediaIndex.set(params.fileId, entry);
    void evictMediaCacheIfNeeded();
  } catch {
    await fsp.unlink(tmpPath).catch(() => {
    });
  }
}
async function evictMediaCacheIfNeeded() {
  try {
    const entries = await fsp.readdir(MEDIA_CACHE_DIR);
    const binStats = [];
    let totalSize = 0;
    for (const name of entries) {
      if (!name.endsWith(".bin")) continue;
      const binPath = path.join(MEDIA_CACHE_DIR, name);
      const metaPath = binPath.replace(/\.bin$/, ".json");
      try {
        const st = await fsp.stat(binPath);
        totalSize += st.size;
        binStats.push({ binPath, metaPath, size: st.size, mtimeMs: st.atimeMs || st.mtimeMs });
      } catch {
      }
    }
    if (totalSize <= MAX_CACHE_TOTAL_BYTES) return;
    binStats.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const item of binStats) {
      if (totalSize <= MAX_CACHE_TOTAL_BYTES * 0.8) break;
      await fsp.unlink(item.binPath).catch(() => {
      });
      await fsp.unlink(item.metaPath).catch(() => {
      });
      for (const [k, v] of cachedMediaIndex.entries()) {
        if (v.binPath === item.binPath) cachedMediaIndex.delete(k);
      }
      totalSize -= item.size;
    }
  } catch {
  }
}
function resolveEffectiveMime(params) {
  const { filePath, mid, requestedKind, upstreamMime = "" } = params;
  const registryMime = mid ? mediaRegistry.get(mid)?.mimeType : void 0;
  const queryType = requestedKind === "video" ? "video/mp4" : requestedKind === "audio" ? "audio/mpeg" : requestedKind === "image" ? "image/jpeg" : "";
  const guessedMime = guessMimeFromPath(filePath, requestedKind);
  const rawFinalMime = registryMime && registryMime !== "application/octet-stream" ? registryMime : upstreamMime && upstreamMime !== "application/octet-stream" ? upstreamMime : guessedMime !== "application/octet-stream" ? guessedMime : queryType || "application/octet-stream";
  let finalMime = rawFinalMime.startsWith("image/") || rawFinalMime.startsWith("video/") || rawFinalMime.startsWith("audio/") ? rawFinalMime : queryType || "application/octet-stream";
  if (requestedKind === "audio" && finalMime === "video/webm") {
    finalMime = "audio/webm";
  } else if (requestedKind === "audio" && finalMime === "video/mp4") {
    finalMime = "audio/mp4";
  }
  return finalMime;
}
function parseHttpRange(rangeHeader, totalSize) {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "unsatisfiable";
  const [, startStr, endStr] = match;
  if (!startStr && !endStr) return "unsatisfiable";
  let start = 0;
  let end = totalSize - 1;
  let openEnded = false;
  if (!startStr && endStr) {
    const suffixLen = Number(endStr);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return "unsatisfiable";
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = Number(startStr);
    openEnded = !endStr;
    end = endStr ? Math.min(totalSize - 1, Number(endStr)) : totalSize - 1;
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || start >= totalSize) {
    return "unsatisfiable";
  }
  return { start, end, openEnded };
}
async function resolveTelegramFilePath(fileId) {
  const cached = filePathCache.get(fileId);
  if (cached && cached.expiresAt > Date.now()) {
    return { filePath: cached.filePath, fileSize: cached.fileSize };
  }
  const tgFile = await callTelegramApi("getFile", () => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ file_id: fileId })
  }));
  if (!tgFile?.file_path) {
    throw new Error("Telegram did not return a downloadable file_path");
  }
  const entry = {
    filePath: String(tgFile.file_path),
    fileSize: tgFile.file_size ? Number(tgFile.file_size) : void 0,
    expiresAt: Date.now() + 45 * 60 * 1e3
  };
  filePathCache.set(fileId, entry);
  return { filePath: entry.filePath, fileSize: entry.fileSize };
}
function notifyActiveDownload(active) {
  for (const listener of active.listeners) {
    try {
      listener();
    } catch {
    }
  }
}
function startOrGetActiveDownload(params) {
  const existing = activeMediaDownloads.get(params.fileId);
  if (existing) return existing;
  const { binPath, metaPath, partPath } = getCacheFilePaths(params.fileId);
  const initialMime = resolveEffectiveMime({
    filePath: params.resolved.filePath,
    mid: params.mid,
    requestedKind: params.requestedKind
  });
  const active = {
    fileId: params.fileId,
    partPath: `${partPath}.${crypto.randomBytes(4).toString("hex")}`,
    binPath,
    metaPath,
    filePath: params.resolved.filePath,
    mimeType: initialMime,
    totalSize: Number(params.resolved.fileSize || 0),
    downloadedBytes: 0,
    headersReady: false,
    done: false,
    error: null,
    listeners: /* @__PURE__ */ new Set(),
    promise: null
  };
  active.promise = (async () => {
    let lastErr = null;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        let idleTimer = null;
        let maxTimer = null;
        let writeFh = null;
        const resetIdleTimer = () => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            controller.abort(new Error("Upstream media read timeout"));
          }, 35e3);
        };
        maxTimer = setTimeout(() => {
          controller.abort(new Error("Upstream media download exceeded timeout"));
        }, 12e4);
        resetIdleTimer();
        try {
          let currentResolved = params.resolved;
          if (attempt > 0) {
            filePathCache.delete(params.fileId);
            currentResolved = await resolveTelegramFilePath(params.fileId);
          }
          let upstreamUrl = `${params.apiBaseUrl}/file/bot${params.botToken}/${currentResolved.filePath.replace(/^\/+/, "")}`;
          let upstreamResp = await fetch(upstreamUrl, { signal: controller.signal });
          if (upstreamResp.status === 404) {
            filePathCache.delete(params.fileId);
            currentResolved = await resolveTelegramFilePath(params.fileId);
            upstreamUrl = `${params.apiBaseUrl}/file/bot${params.botToken}/${currentResolved.filePath.replace(/^\/+/, "")}`;
            upstreamResp = await fetch(upstreamUrl, { signal: controller.signal });
          }
          if (!upstreamResp.ok || !upstreamResp.body) {
            const err = new Error(`Upstream media unavailable (${upstreamResp.status})`);
            err.status = upstreamResp.status;
            throw err;
          }
          const upstreamMime = upstreamResp.headers.get("content-type") || "";
          const headerLen = Number(upstreamResp.headers.get("content-length") || 0);
          active.filePath = currentResolved.filePath;
          active.mimeType = resolveEffectiveMime({
            filePath: currentResolved.filePath,
            mid: params.mid,
            requestedKind: params.requestedKind,
            upstreamMime
          });
          active.totalSize = headerLen > 0 ? headerLen : Number(currentResolved.fileSize || 0);
          active.downloadedBytes = 0;
          writeFh = await fsp.open(active.partPath, "w+");
          active.headersReady = true;
          notifyActiveDownload(active);
          const nodeStream = Readable.fromWeb(upstreamResp.body);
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
          await writeFh.close().catch(() => {
          });
          writeFh = null;
          if (active.downloadedBytes <= 0) {
            throw new Error("Empty upstream media response");
          }
          await fsp.rename(active.partPath, binPath);
          let finalCachedSize = active.downloadedBytes;
          if (active.mimeType === "video/mp4" && active.listeners.size === 0) {
            try {
              const hasFaststart = await mp4HasFaststart(binPath);
              if (!hasFaststart) {
                const fastPath = `${binPath}.${crypto.randomBytes(4).toString("hex")}.fast.mp4`;
                await runFfmpeg([
                  "-y",
                  "-i",
                  binPath,
                  "-c",
                  "copy",
                  "-movflags",
                  "+faststart",
                  "-f",
                  "mp4",
                  fastPath
                ], 6e4);
                const fastStat = await fsp.stat(fastPath);
                if (fastStat.size > 0) {
                  await fsp.rename(fastPath, binPath);
                  finalCachedSize = fastStat.size;
                } else {
                  await fsp.unlink(fastPath).catch(() => {
                  });
                }
              }
            } catch {
            }
          }
          const entry = {
            fileId: params.fileId,
            binPath,
            filePath: active.filePath,
            mimeType: active.mimeType,
            size: finalCachedSize,
            lastAccessedAt: Date.now()
          };
          await fsp.writeFile(metaPath, JSON.stringify(entry), "utf8").catch(() => {
          });
          cachedMediaIndex.set(params.fileId, entry);
          active.totalSize = finalCachedSize;
          active.done = true;
          notifyActiveDownload(active);
          void evictMediaCacheIfNeeded();
          return entry;
        } catch (err) {
          lastErr = err;
          await writeFh?.close().catch(() => {
          });
          await fsp.unlink(active.partPath).catch(() => {
          });
          if (err?.status === 404 || err?.status === 413 || attempt === 1) {
            throw err;
          }
        } finally {
          if (idleTimer) clearTimeout(idleTimer);
          if (maxTimer) clearTimeout(maxTimer);
        }
      }
      throw lastErr || new Error("Failed to cache upstream media");
    } catch (err) {
      await fsp.unlink(active.partPath).catch(() => {
      });
      active.error = err instanceof Error ? err : new Error(String(err?.message || "Download failed"));
      active.done = true;
      notifyActiveDownload(active);
      throw active.error;
    } finally {
      activeMediaDownloads.delete(params.fileId);
    }
  })();
  active.promise.catch(() => {
  });
  activeMediaDownloads.set(params.fileId, active);
  return active;
}
function sendCachedMediaResponse(req, res, cached, mid, requestedKind, isHead, isRestricted = false) {
  const finalMime = resolveEffectiveMime({
    filePath: cached.filePath,
    mid,
    requestedKind,
    upstreamMime: cached.mimeType
  });
  res.setHeader("Content-Type", finalMime);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Vary", "Range");
  res.setHeader("ETag", `"${getMediaCacheKey(cached.fileId)}-${cached.size}"`);
  res.setHeader(
    "Cache-Control",
    isRestricted ? "private, no-store" : "public, max-age=86400, stale-while-revalidate=604800"
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.query.download === "1") {
    const safeName = String(
      req.query.filename || path.basename(cached.filePath) || "social-city-media"
    ).replace(/[^\w.\-]/g, "_");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
  }
  const parsedRange = parseHttpRange(
    typeof req.headers.range === "string" ? req.headers.range : void 0,
    cached.size
  );
  if (parsedRange === "unsatisfiable") {
    res.status(416);
    res.setHeader("Content-Range", `bytes */${cached.size}`);
    res.end();
    return;
  }
  const MAX_OPEN_ENDED_WINDOW_BYTES = 25 * 1024 * 1024;
  if (parsedRange) {
    const { start, openEnded } = parsedRange;
    const end = openEnded ? Math.min(cached.size - 1, start + MAX_OPEN_ENDED_WINDOW_BYTES - 1) : parsedRange.end;
    const chunkLen = end - start + 1;
    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${cached.size}`);
    res.setHeader("Content-Length", String(chunkLen));
    if (isHead) {
      res.end();
      return;
    }
    const stream2 = fs.createReadStream(cached.binPath, {
      start,
      end,
      highWaterMark: 256 * 1024
    });
    res.on("close", () => {
      if (!res.writableEnded && !stream2.destroyed) stream2.destroy();
    });
    stream2.on("error", () => {
      if (!res.headersSent) res.status(500);
      res.end();
    });
    stream2.pipe(res);
    return;
  }
  res.status(200);
  res.setHeader("Content-Length", String(cached.size));
  if (isHead) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(cached.binPath, { highWaterMark: 256 * 1024 });
  res.on("close", () => {
    if (!res.writableEnded && !stream.destroyed) stream.destroy();
  });
  stream.on("error", () => {
    if (!res.headersSent) res.status(500);
    res.end();
  });
  stream.pipe(res);
}
async function tryFastTailRangeProxy(params) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9e3);
  try {
    const url = `${params.apiBaseUrl}/file/bot${params.botToken}/${params.filePath.replace(/^\/+/, "")}`;
    const resp = await fetch(url, {
      headers: { Range: params.rawRange },
      signal: controller.signal
    });
    if (resp.status !== 206 || !resp.body) {
      controller.abort();
      return false;
    }
    params.res.setHeader("Content-Type", params.finalMime);
    params.res.setHeader("Accept-Ranges", "bytes");
    params.res.setHeader("Vary", "Range");
    params.res.setHeader(
      "Cache-Control",
      params.isRestricted ? "private, no-store" : "public, max-age=86400, stale-while-revalidate=604800"
    );
    params.res.setHeader("X-Content-Type-Options", "nosniff");
    const cr = resp.headers.get("content-range");
    const cl = resp.headers.get("content-length");
    params.res.status(206);
    if (cr) params.res.setHeader("Content-Range", cr);
    if (cl) params.res.setHeader("Content-Length", cl);
    const nodeStream = Readable.fromWeb(resp.body);
    params.res.on("close", () => {
      if (!params.res.writableEnded) {
        controller.abort();
        nodeStream.destroy();
      }
    });
    await new Promise((resolve) => {
      nodeStream.on("end", resolve);
      nodeStream.on("error", resolve);
      params.res.on("close", resolve);
      nodeStream.pipe(params.res);
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
async function streamFromActiveDownload(params) {
  const { req, res, active, botToken, apiBaseUrl, rawRange, mid, requestedKind, isRestricted = false } = params;
  let clientClosed = false;
  let wakeWaiter = null;
  const listener = () => {
    wakeWaiter?.();
  };
  active.listeners.add(listener);
  res.on("close", () => {
    if (!res.writableEnded) {
      clientClosed = true;
      wakeWaiter?.();
    }
  });
  const waitForSignal = (timeoutMs = 2e4) => new Promise((resolve) => {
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
  let readFh = null;
  try {
    while (!clientClosed && !active.headersReady && !active.done) {
      await waitForSignal(15e3);
    }
    if (clientClosed) return;
    const completed = loadCachedMediaFromDisk(active.fileId);
    if (completed && active.done && !active.error) {
      sendCachedMediaResponse(req, res, completed, mid, requestedKind, false, isRestricted);
      return;
    }
    if (active.error && !active.headersReady) {
      if (!res.headersSent) {
        const errStatus = active.error?.status;
        res.status(errStatus === 404 || errStatus === 413 ? errStatus : 502).json({
          error: active.error.message || "Media stream unavailable"
        });
      }
      return;
    }
    const totalSize = active.totalSize;
    const finalMime = resolveEffectiveMime({
      filePath: active.filePath,
      mid,
      requestedKind,
      upstreamMime: active.mimeType
    });
    let start = 0;
    let end = totalSize > 0 ? totalSize - 1 : Number.POSITIVE_INFINITY;
    let statusCode = 200;
    if (rawRange && totalSize > 0) {
      const parsed = parseHttpRange(rawRange, totalSize);
      if (parsed === "unsatisfiable") {
        res.status(416);
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        res.end();
        return;
      }
      if (parsed) {
        start = parsed.start;
        end = parsed.openEnded ? Math.min(totalSize - 1, start + 25 * 1024 * 1024 - 1) : parsed.end;
        statusCode = 206;
        if (start > active.downloadedBytes + 1024 * 1024 && end - start + 1 <= 2 * 1024 * 1024) {
          const served = await tryFastTailRangeProxy({
            res,
            fileId: active.fileId,
            botToken,
            apiBaseUrl,
            filePath: active.filePath,
            rawRange,
            finalMime,
            isRestricted
          });
          if (served || clientClosed) return;
        }
      }
    }
    res.setHeader("Content-Type", finalMime);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Vary", "Range");
    res.setHeader(
      "Cache-Control",
      isRestricted ? "private, no-store" : "public, max-age=86400, stale-while-revalidate=604800"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.query.download === "1") {
      const safeName = String(
        req.query.filename || path.basename(active.filePath) || "social-city-media"
      ).replace(/[^\w.\-]/g, "_");
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    }
    if (statusCode === 206 && totalSize > 0) {
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
      res.setHeader("Content-Length", String(end - start + 1));
    } else {
      res.status(200);
      if (totalSize > 0) {
        res.setHeader("Content-Length", String(totalSize));
      }
    }
    const readBuf = Buffer.allocUnsafe(256 * 1024);
    let cursor = start;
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
            readFh = await fsp.open(active.partPath, "r");
          } catch {
            readFh = await fsp.open(active.binPath, "r");
          }
        }
        const remainingInRange = Number.isFinite(end) ? end - cursor + 1 : readBuf.length;
        const toRead = Math.min(readBuf.length, available - cursor, remainingInRange);
        if (toRead <= 0) break;
        const { bytesRead } = await readFh.read(readBuf, 0, toRead, cursor);
        if (bytesRead <= 0) {
          if (active.done) break;
          await waitForSignal(1e3);
          continue;
        }
        cursor += bytesRead;
        const chunk = Buffer.from(readBuf.subarray(0, bytesRead));
        if (clientClosed || res.writableEnded || res.destroyed) break;
        const canContinue = res.write(chunk);
        if (!canContinue) {
          await new Promise((resolve) => {
            const onReady = () => {
              res.off("drain", onReady);
              res.off("close", onReady);
              resolve();
            };
            res.on("drain", onReady);
            res.on("close", onReady);
          });
        }
        continue;
      }
      if (active.done) {
        if (cursor < active.downloadedBytes) continue;
        break;
      }
      await waitForSignal(15e3);
    }
    if (!clientClosed && !res.writableEnded) {
      res.end();
    }
  } catch (err) {
    if (!clientClosed && !res.writableEnded) {
      if (!res.headersSent) {
        res.status(502).json({ error: err?.message || "Media stream failed" });
      } else {
        res.end();
      }
    }
  } finally {
    active.listeners.delete(listener);
    await readFh?.close().catch(() => {
    });
  }
}
async function handleMediaStreamRequest(req, res, isHead) {
  try {
    const fileId = String(req.params.fileId || "").trim();
    if (!/^[A-Za-z0-9_-]{8,256}$/.test(fileId)) {
      res.status(400).json({ error: "Invalid media file identifier" });
      return;
    }
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: "Media storage bot token not configured" });
      return;
    }
    const accessCheck = await authorizeMediaFileStream(req, fileId);
    if (!accessCheck.allowed) {
      res.status(accessCheck.status).json({ error: accessCheck.error });
      return;
    }
    const mid = typeof req.query.mid === "string" ? req.query.mid.trim() : "";
    const requestedKind = typeof req.query.type === "string" ? req.query.type.trim().toLowerCase() : "";
    const rawRange = typeof req.headers.range === "string" ? req.headers.range.trim() : "";
    const cached = loadCachedMediaFromDisk(fileId);
    if (cached) {
      sendCachedMediaResponse(req, res, cached, mid, requestedKind, isHead, Boolean(accessCheck.isRestricted));
      return;
    }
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
        isRestricted: Boolean(accessCheck.isRestricted)
      });
      return;
    }
    let resolved;
    try {
      resolved = await resolveTelegramFilePath(fileId);
    } catch (err) {
      const msg = String(err?.message || "");
      if (msg.toLowerCase().includes("file is too big")) {
        res.status(413).json({ error: "\u09AB\u09BE\u0987\u09B2\u099F\u09BF\u09B0 \u09B8\u09BE\u0987\u099C \u09E8\u09E6 \u09AE\u09C7\u0997\u09BE\u09AC\u09BE\u0987\u099F\u09C7\u09B0 \u09AC\u09C7\u09B6\u09BF \u09B9\u0993\u09DF\u09BE\u09DF \u09B8\u09B0\u09BE\u09B8\u09B0\u09BF \u09B8\u09CD\u099F\u09CD\u09B0\u09BF\u09AE \u0995\u09B0\u09BE \u09AF\u09BE\u099A\u09CD\u099B\u09C7 \u09A8\u09BE\u0964" });
        return;
      }
      throw err;
    }
    if (isHead) {
      const headMime = resolveEffectiveMime({
        filePath: resolved.filePath,
        mid,
        requestedKind
      });
      res.setHeader("Content-Type", headMime);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Vary", "Range");
      res.setHeader(
        "Cache-Control",
        accessCheck.isRestricted ? "private, no-store" : "public, max-age=86400, stale-while-revalidate=604800"
      );
      if (resolved.fileSize && resolved.fileSize > 0) {
        if (rawRange) {
          const parsed = parseHttpRange(rawRange, resolved.fileSize);
          if (parsed && parsed !== "unsatisfiable") {
            const end = parsed.openEnded ? resolved.fileSize - 1 : parsed.end;
            res.status(206);
            res.setHeader("Content-Range", `bytes ${parsed.start}-${end}/${resolved.fileSize}`);
            res.setHeader("Content-Length", String(end - parsed.start + 1));
            res.end();
            return;
          }
        }
        res.status(200);
        res.setHeader("Content-Length", String(resolved.fileSize));
      } else {
        res.status(200);
      }
      res.end();
      return;
    }
    const cacheEligible = !resolved.fileSize || resolved.fileSize <= MAX_SINGLE_CACHED_FILE_BYTES;
    if (cacheEligible) {
      const active = startOrGetActiveDownload({
        fileId,
        botToken: cfg.botToken,
        apiBaseUrl: cfg.apiBaseUrl,
        mid,
        requestedKind,
        resolved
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
        isRestricted: Boolean(accessCheck.isRestricted)
      });
      return;
    }
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    let activeResolved = resolved;
    const upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${activeResolved.filePath.replace(/^\/+/, "")}`;
    const upstreamHeaders = {};
    if (rawRange) {
      upstreamHeaders.Range = rawRange;
    }
    let upstreamResp = await fetch(upstreamUrl, {
      method: "GET",
      headers: upstreamHeaders,
      signal: controller.signal
    });
    if (upstreamResp.status === 404) {
      filePathCache.delete(fileId);
      activeResolved = await resolveTelegramFilePath(fileId);
      const retryUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${activeResolved.filePath.replace(/^\/+/, "")}`;
      upstreamResp = await fetch(retryUrl, {
        method: "GET",
        headers: upstreamHeaders,
        signal: controller.signal
      });
    }
    if (!upstreamResp.ok && upstreamResp.status !== 206) {
      res.status(upstreamResp.status).json({ error: "Media stream unavailable" });
      return;
    }
    const finalMime = resolveEffectiveMime({
      filePath: activeResolved.filePath,
      mid,
      requestedKind,
      upstreamMime: upstreamResp.headers.get("content-type") || ""
    });
    res.setHeader("Content-Type", finalMime);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Vary", "Range");
    res.setHeader(
      "Cache-Control",
      accessCheck.isRestricted ? "private, no-store" : "public, max-age=3600, stale-while-revalidate=86400"
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    const contentLength = upstreamResp.headers.get("content-length");
    const contentRange = upstreamResp.headers.get("content-range");
    if (!upstreamResp.body) {
      res.status(upstreamResp.status);
      if (contentLength) res.setHeader("Content-Length", contentLength);
      if (contentRange) res.setHeader("Content-Range", contentRange);
      res.end();
      return;
    }
    const totalFromUpstream = Number(contentLength || activeResolved.fileSize || 0);
    if (rawRange && upstreamResp.status === 200 && totalFromUpstream > 0) {
      const parsedRange = parseHttpRange(rawRange, totalFromUpstream);
      if (parsedRange === "unsatisfiable") {
        controller.abort();
        res.status(416);
        res.setHeader("Content-Range", `bytes */${totalFromUpstream}`);
        res.end();
        return;
      }
      if (parsedRange) {
        const { start, end } = parsedRange;
        const sliceLen = end - start + 1;
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${totalFromUpstream}`);
        res.setHeader("Content-Length", String(sliceLen));
        const nodeStream2 = Readable.fromWeb(upstreamResp.body);
        let offset = 0;
        nodeStream2.on("data", (chunk) => {
          const chunkStart = offset;
          const chunkEnd = offset + chunk.length - 1;
          offset += chunk.length;
          if (chunkEnd < start) return;
          if (chunkStart > end) {
            nodeStream2.destroy();
            if (!res.writableEnded) res.end();
            return;
          }
          const sliceFrom = Math.max(0, start - chunkStart);
          const sliceTo = Math.min(chunk.length, end - chunkStart + 1);
          const part = sliceFrom === 0 && sliceTo === chunk.length ? chunk : chunk.subarray(sliceFrom, sliceTo);
          if (part.length > 0 && !res.writableEnded && !res.destroyed) {
            const ok = res.write(part);
            if (!ok) {
              nodeStream2.pause();
              res.once("drain", () => {
                if (!nodeStream2.destroyed) nodeStream2.resume();
              });
            }
          }
          if (chunkEnd >= end) {
            nodeStream2.destroy();
            if (!res.writableEnded) res.end();
          }
        });
        nodeStream2.on("end", () => {
          if (!res.writableEnded) res.end();
        });
        nodeStream2.on("error", () => {
          if (!res.headersSent) res.status(502);
          if (!res.writableEnded) res.end();
        });
        return;
      }
    }
    res.status(upstreamResp.status);
    if (contentLength) res.setHeader("Content-Length", contentLength);
    if (contentRange) res.setHeader("Content-Range", contentRange);
    const nodeStream = Readable.fromWeb(upstreamResp.body);
    nodeStream.on("error", () => {
      if (!res.headersSent) res.status(502);
      res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (err?.name === "AbortError") return;
    console.error("Media stream error:", err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: err?.message || "\u09AE\u09BF\u09A1\u09BF\u09DF\u09BE \u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    }
  }
}
app.get("/api/media/warm/:fileId", (req, res) => {
  const fileId = String(req.params.fileId || "").trim();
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
    const pct = activeInFlight.totalSize > 0 ? Math.min(99, Math.round(activeInFlight.downloadedBytes / activeInFlight.totalSize * 100)) : 10;
    res.status(202).json({ ok: true, cached: false, warming: true, progress: pct });
    return;
  }
  const priority = String(req.query.priority || "normal").toLowerCase();
  let hasActiveUploadJob = chunkSessions.size > 0;
  if (!hasActiveUploadJob) {
    for (const j of uploadJobs.values()) {
      if (j.status === "processing") {
        hasActiveUploadJob = true;
        break;
      }
    }
  }
  if (priority !== "high" && (activeBackgroundWarmCount >= 1 || activeMediaDownloads.size >= 2 || hasActiveUploadJob)) {
    res.status(202).json({ ok: true, cached: false, deferred: true });
    return;
  }
  const cfg = getTelegramConfig();
  if (!cfg.botToken) {
    res.status(503).json({ ok: false });
    return;
  }
  const mid = typeof req.query.mid === "string" ? req.query.mid.trim() : "";
  const requestedKind = typeof req.query.type === "string" ? req.query.type.trim().toLowerCase() : "video";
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
          resolved
        });
        await active.promise;
      }
    } catch {
    } finally {
      activeBackgroundWarmCount = Math.max(0, activeBackgroundWarmCount - 1);
    }
  })();
  res.status(202).json({ ok: true, cached: false, warming: true });
});
app.head("/api/media/stream/:fileId", (req, res) => {
  void handleMediaStreamRequest(req, res, true);
});
app.get("/api/media/stream/:fileId", (req, res) => {
  void handleMediaStreamRequest(req, res, false);
});
app.post("/api/media/delete", mediaMutationLimiter, requireAuth, async (req, res) => {
  try {
    const uid = req.authUser.uid;
    const bearerToken = (req.headers.authorization || "").slice("Bearer ".length).trim();
    const { telegramMessageId, uniqueMediaId } = req.body || {};
    let msgIdNum = telegramMessageId ? Number(telegramMessageId) : 0;
    const cleanUniqueMediaId = typeof uniqueMediaId === "string" ? uniqueMediaId.trim() : "";
    let chatId = getTelegramConfig().channelId;
    if (!cleanUniqueMediaId && (!Number.isInteger(msgIdNum) || msgIdNum <= 0)) {
      res.status(400).json({ error: "\u09A1\u09BF\u09B2\u09BF\u099F \u0995\u09B0\u09BE\u09B0 \u099C\u09A8\u09CD\u09AF \u09B8\u09A0\u09BF\u0995 uniqueMediaId \u0985\u09A5\u09AC\u09BE telegramMessageId \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u0964" });
      return;
    }
    if (cleanUniqueMediaId && mediaRegistry.has(cleanUniqueMediaId)) {
      const rec = mediaRegistry.get(cleanUniqueMediaId);
      if (rec.ownerUid !== uid) {
        const isAdmin = await isFirestoreAdmin(uid, bearerToken);
        if (!isAdmin) {
          res.status(403).json({ error: "\u098F\u0987 \u09AE\u09BF\u09A1\u09BF\u09DF\u09BE\u099F\u09BF \u09A1\u09BF\u09B2\u09BF\u099F \u0995\u09B0\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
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
        res.status(403).json({ error: "\u098F\u0987 \u09AE\u09BF\u09A1\u09BF\u09DF\u09BE\u099F\u09BF \u09A1\u09BF\u09B2\u09BF\u099F \u0995\u09B0\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
        return;
      }
      chatId = getTelegramConfig().channelId;
    }
    if (!msgIdNum || !Number.isInteger(msgIdNum) || msgIdNum <= 0) {
      res.json({ ok: true, skipped: true, reason: "No telegramMessageId stored" });
      return;
    }
    try {
      await callTelegramApi("deleteMessage", () => ({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: msgIdNum
        })
      }), 1);
      res.json({ ok: true, deleted: true, telegramMessageId: msgIdNum });
    } catch (tgErr) {
      res.json({
        ok: true,
        deleted: false,
        warning: tgErr?.message || "Telegram message cleanup skipped"
      });
    }
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to delete media" });
  }
});
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1e3;
  for (const [id, session] of chunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      chunkSessions.delete(id);
      fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {
      });
    }
  }
  const jobCutoff = Date.now() - 30 * 60 * 1e3;
  for (const [jobId, job] of uploadJobs.entries()) {
    if (job.createdAt < jobCutoff) {
      uploadJobs.delete(jobId);
    }
  }
}, 15 * 60 * 1e3).unref();
function decodeFirestoreValue(val) {
  if (!val || typeof val !== "object") return void 0;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("nullValue" in val) return null;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    return Array.isArray(val.arrayValue?.values) ? val.arrayValue.values.map(decodeFirestoreValue) : [];
  }
  if ("mapValue" in val) {
    const out = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return void 0;
}
function decodeFirestoreDoc(docJson) {
  if (!docJson?.fields || typeof docJson.fields !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}
function roundBoostMoney(amount) {
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return Math.round(amount * 100) / 100;
}
app.post("/api/boost/validate-order", mediaMutationLimiter, requireAuth, express.json({ limit: "64kb" }), async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const callerUid = req.authUser?.uid || "";
    if (!callerUid || !bearerToken || bearerToken.startsWith("sc_sess.")) {
      res.status(401).json({ error: "\u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09A4\u09C7 \u09AA\u09C1\u09A8\u09B0\u09BE\u09DF \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    const body = req.body || {};
    const targetPostId = typeof body.targetPostId === "string" ? body.targetPostId.trim() : "";
    const paymentMethod = typeof body.paymentMethod === "string" ? body.paymentMethod.trim().toLowerCase() : "";
    const trxIdRaw = typeof body.trxId === "string" ? body.trxId.trim() : "";
    const trxIdUpper = trxIdRaw.toUpperCase().replace(/\s+/g, "");
    const screenshotUrl = typeof body.screenshotUrl === "string" ? body.screenshotUrl.trim() : "";
    const screenshotMimeType = typeof body.screenshotMimeType === "string" ? body.screenshotMimeType.trim().toLowerCase() : "";
    const screenshotFileSize = Number(body.screenshotFileSize || 0);
    const rawServices = Array.isArray(body.services) ? body.services : [];
    if (!targetPostId || targetPostId.length > 128) {
      res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 \u09AA\u09CB\u09B8\u09CD\u099F \u09AC\u09BE \u09AD\u09BF\u09A1\u09BF\u0993 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    if (!["bkash", "nagad", "rocket"].includes(paymentMethod)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AE\u09C7\u09A5\u09A1 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    if (!/^[A-Z0-9_-]{4,64}$/.test(trxIdUpper)) {
      res.status(400).json({ error: "\u09B8\u09A0\u09BF\u0995 Transaction ID \u09AA\u09CD\u09B0\u09A6\u09BE\u09A8 \u0995\u09B0\u09C1\u09A8 (\u09EA\u2013\u09EC\u09EA \u0985\u0995\u09CD\u09B7\u09B0; \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 A-Z, 0-9, _ \u09AC\u09BE -)\u0964" });
      return;
    }
    if (!screenshotUrl || !/^(\/(?!\/)|https?:\/\/)/i.test(screenshotUrl)) {
      res.status(400).json({ error: "\u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8\u09B6\u099F \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u0986\u09AC\u09B6\u09CD\u09AF\u0995\u0964" });
      return;
    }
    const allowedScreenshotMimes = /* @__PURE__ */ new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
    if (screenshotMimeType && !allowedScreenshotMimes.has(screenshotMimeType)) {
      res.status(400).json({ error: "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 JPG, JPEG, PNG \u0985\u09A5\u09AC\u09BE WEBP \u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8\u09B6\u099F \u0997\u09CD\u09B0\u09B9\u09A3\u09AF\u09CB\u0997\u09CD\u09AF\u0964" });
      return;
    }
    if (screenshotFileSize > 10 * 1024 * 1024) {
      res.status(400).json({ error: "\u09B8\u09CD\u0995\u09CD\u09B0\u09BF\u09A8\u09B6\u099F \u09AB\u09BE\u0987\u09B2\u09C7\u09B0 \u09B8\u09BE\u0987\u099C \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A 10MB \u09B9\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u0964" });
      return;
    }
    if (rawServices.length === 0 || rawServices.length > 5) {
      res.status(400).json({ error: "\u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u098F\u0995\u099F\u09BF Boost \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    const fsHeaders = { Authorization: `Bearer ${bearerToken}` };
    const baseUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
    const [pricingResp, paymentsResp, postResp, trxResp] = await Promise.all([
      fetch(`${baseUrl}/boostSettings/pricing`, { headers: fsHeaders, signal: AbortSignal.timeout(7e3) }),
      fetch(`${baseUrl}/boostSettings/payments`, { headers: fsHeaders, signal: AbortSignal.timeout(7e3) }),
      fetch(`${baseUrl}/posts/${encodeURIComponent(targetPostId)}`, { headers: fsHeaders, signal: AbortSignal.timeout(7e3) }),
      fetch(`${baseUrl}/boostTrxRegistry/${encodeURIComponent(`${paymentMethod}_${trxIdUpper}`)}`, { headers: fsHeaders, signal: AbortSignal.timeout(7e3) })
    ]);
    if (trxResp.ok) {
      res.status(409).json({ error: "\u098F\u0987 Transaction ID \u0987\u09A4\u09BF\u09AE\u09A7\u09CD\u09AF\u09C7 \u099C\u09AE\u09BE \u09A6\u09C7\u0993\u09DF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09B8\u09A0\u09BF\u0995 \u09A8\u09A4\u09C1\u09A8 TrxID \u09A6\u09BF\u09A8\u0964" });
      return;
    }
    if (trxResp.status !== 404) {
      res.status(503).json({ error: "Transaction ID \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09A4\u09C7 \u09B8\u09BE\u09AE\u09DF\u09BF\u0995 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u098F\u0995\u099F\u09C1 \u09AA\u09B0 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
      return;
    }
    if (!pricingResp.ok || !paymentsResp.ok) {
      res.status(503).json({ error: "\u098F\u09A1\u09AE\u09BF\u09A8 \u098F\u0996\u09A8\u09CB Boost \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AC\u09BE \u09AA\u09CD\u09B0\u09BE\u0987\u09B8\u09BF\u0982 \u09B8\u09C7\u099F\u09BF\u0982\u09B8 \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0 \u0995\u09B0\u09C7\u09A8\u09A8\u09BF\u0964" });
      return;
    }
    if (!postResp.ok) {
      res.status(404).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09CB\u09B8\u09CD\u099F \u09AC\u09BE \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u0986\u09B0 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u099A\u09CD\u099B\u09C7 \u09A8\u09BE\u0964" });
      return;
    }
    const pricingData = decodeFirestoreDoc(await pricingResp.json().catch(() => null));
    const paymentsData = decodeFirestoreDoc(await paymentsResp.json().catch(() => null));
    const postData = decodeFirestoreDoc(await postResp.json().catch(() => null));
    if (!pricingData || !paymentsData || !postData) {
      res.status(400).json({ error: "Boost \u09B8\u09C7\u099F\u09BF\u0982\u09B8 \u09AC\u09BE \u09AA\u09CB\u09B8\u09CD\u099F \u09A1\u09C7\u099F\u09BE \u09AA\u09DC\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const postOwnerId = String(postData.authorId || postData.userId || "");
    const allowOthers = Boolean(pricingData.allowPromotionOnOtherUsersPosts);
    if (!allowOthers && postOwnerId !== callerUid) {
      const callerIsAdmin = await isFirestoreAdmin(callerUid, bearerToken);
      if (!callerIsAdmin) {
        res.status(403).json({ error: "\u0986\u09AA\u09A8\u09BF \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09BF\u099C\u09C7\u09B0 \u09AA\u09CB\u09B8\u09CD\u099F \u09AC\u09BE \u09AD\u09BF\u09A1\u09BF\u0993 Boost \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
        return;
      }
    }
    const methodCfg = paymentsData.methods?.[paymentMethod];
    const destNumber = typeof methodCfg?.number === "string" ? methodCfg.number.trim() : "";
    if (!methodCfg || methodCfg.enabled !== true || methodCfg.visible !== true || !destNumber) {
      res.status(400).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09C7\u09AE\u09C7\u09A8\u09CD\u099F \u09AE\u09C7\u09A5\u09A1\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09A8\u09CD\u09A7 \u09AC\u09BE \u0985\u09A8\u09C1\u09AA\u09B2\u09AC\u09CD\u09A7\u0964" });
      return;
    }
    const multiplierRaw = Number(pricingData.discountMultiplier);
    const multiplier = Number.isFinite(multiplierRaw) && multiplierRaw > 0 && multiplierRaw <= 2 ? multiplierRaw : 0.5;
    const currency = pricingData.currency === "USD" ? "USD" : "BDT";
    const allowMultiple = pricingData.allowMultipleServicesPerOrder !== false;
    if (!allowMultiple && rawServices.length > 1) {
      res.status(400).json({ error: "\u09AA\u09CD\u09B0\u09A4\u09BF \u0985\u09B0\u09CD\u09A1\u09BE\u09B0\u09C7 \u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u098F\u0995\u099F\u09BF Boost \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09A8\u09C7\u0993\u09DF\u09BE \u09AF\u09BE\u09AC\u09C7\u0964" });
      return;
    }
    const seenTypes = /* @__PURE__ */ new Set();
    const validatedServices = [];
    let referenceTotalAmount = 0;
    let totalAmount = 0;
    for (const item of rawServices) {
      const sType = String(item?.serviceType || "").trim().toLowerCase();
      if (!["likes", "comments", "followers", "saves", "reposts"].includes(sType) || seenTypes.has(sType)) {
        res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AC\u09BE \u09A1\u09C1\u09AA\u09CD\u09B2\u09BF\u0995\u09C7\u099F Boost \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09A8 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
        return;
      }
      seenTypes.add(sType);
      const sCfg = pricingData.services?.[sType];
      if (!sCfg || sCfg.enabled !== true) {
        res.status(400).json({ error: `${sType} \u09B8\u09BE\u09B0\u09CD\u09AD\u09BF\u09B8\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u09AC\u09A8\u09CD\u09A7 \u09B0\u09DF\u09C7\u099B\u09C7\u0964` });
        return;
      }
      const packageId = typeof item?.packageId === "string" && item.packageId.trim() ? item.packageId.trim() : null;
      const rawCustomQty = Number(item?.quantity);
      let qty = 0;
      let refTotal = 0;
      let subTotal = 0;
      let isCustom = false;
      let packageLabel;
      if (packageId) {
        const pkgs = Array.isArray(sCfg.packages) ? sCfg.packages : [];
        const pkg = pkgs.find((p) => p?.id === packageId && p?.enabled !== false);
        if (!pkg) {
          res.status(400).json({ error: `${sCfg.label || sType}-\u098F\u09B0 \u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AA\u09CD\u09AF\u09BE\u0995\u09C7\u099C\u099F\u09BF \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8\u09C7 \u0989\u09AA\u09B2\u09AC\u09CD\u09A7 \u09A8\u09DF\u0964` });
          return;
        }
        qty = Math.max(1, Math.floor(Number(pkg.quantity) || 0));
        packageLabel = typeof pkg.label === "string" && pkg.label.trim() ? pkg.label.trim() : void 0;
        const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
        const pkgRef = Number(pkg.referencePrice) > 0 ? Number(pkg.referencePrice) : unitRef * qty;
        refTotal = roundBoostMoney(pkgRef);
        const hasFixed = pkg.fixedPrice !== void 0 && pkg.fixedPrice !== null && Number.isFinite(Number(pkg.fixedPrice)) && Number(pkg.fixedPrice) >= 0;
        subTotal = hasFixed ? roundBoostMoney(Number(pkg.fixedPrice)) : roundBoostMoney(refTotal * multiplier);
      } else {
        isCustom = true;
        if (sCfg.customEnabled !== true) {
          res.status(400).json({ error: `${sCfg.label || sType}-\u098F \u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u09AC\u09A8\u09CD\u09A7 \u09B0\u09DF\u09C7\u099B\u09C7\u0964` });
          return;
        }
        if (!Number.isFinite(rawCustomQty) || !Number.isInteger(rawCustomQty) || rawCustomQty < 1) {
          res.status(400).json({ error: `${sCfg.label || sType}-\u098F\u09B0 \u0995\u09BE\u09B8\u09CD\u099F\u09AE \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3 \u0995\u09AE\u09AA\u0995\u09CD\u09B7\u09C7 \u09E7 \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964` });
          return;
        }
        const unitRef = Math.max(0, Number(sCfg.referencePricePerUnit) || 0);
        if (unitRef <= 0) {
          res.status(400).json({ error: `${sCfg.label || sType}-\u098F\u09B0 \u0987\u0989\u09A8\u09BF\u099F \u09B0\u09C7\u09AB\u09BE\u09B0\u09C7\u09A8\u09CD\u09B8 \u09AE\u09C2\u09B2\u09CD\u09AF \u098F\u0996\u09A8\u09CB \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964` });
          return;
        }
        qty = rawCustomQty;
        refTotal = roundBoostMoney(qty * unitRef);
        subTotal = roundBoostMoney(refTotal * multiplier);
      }
      if (subTotal <= 0) {
        res.status(400).json({ error: `${sCfg.label || sType}-\u098F\u09B0 \u09AE\u09C2\u09B2\u09CD\u09AF \u09E6 \u098F\u09B0 \u09AC\u09C7\u09B6\u09BF \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964` });
        return;
      }
      referenceTotalAmount = roundBoostMoney(referenceTotalAmount + refTotal);
      totalAmount = roundBoostMoney(totalAmount + subTotal);
      validatedServices.push({
        serviceType: sType,
        label: String(sCfg.label || sType),
        packageId,
        ...packageLabel ? { packageLabel } : {},
        isCustom,
        requestedQuantity: qty,
        deliveredQuantity: 0,
        remainingQuantity: qty,
        unitReferencePrice: qty > 0 ? roundBoostMoney(refTotal / qty * 100) / 100 : 0,
        unitPrice: qty > 0 ? roundBoostMoney(subTotal / qty * 100) / 100 : 0,
        referenceTotal: refTotal,
        subtotal: subTotal,
        fulfillmentStatus: "Pending"
      });
    }
    if (totalAmount <= 0) {
      res.status(400).json({ error: "\u09AE\u09CB\u099F \u09AE\u09C2\u09B2\u09CD\u09AF \u09E6 \u098F\u09B0 \u09AC\u09C7\u09B6\u09BF \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
      return;
    }
    const reportedPaid = Number(body.amountPaidReported ?? totalAmount);
    if (!Number.isFinite(reportedPaid) || Math.abs(reportedPaid - totalAmount) > 0.5) {
      res.status(400).json({
        error: `\u09AE\u09C2\u09B2\u09CD\u09AF \u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u09B9\u09DF\u09C7\u099B\u09C7 \u09AC\u09BE \u09AE\u09C7\u09B2\u09C7\u09A8\u09BF\u0964 \u09AC\u09B0\u09CD\u09A4\u09AE\u09BE\u09A8 \u09AE\u09CB\u099F \u09AA\u09CD\u09B0\u09A6\u09C7\u09DF \u09AA\u09B0\u09BF\u09AE\u09BE\u09A3: ${currency === "USD" ? "$" : "\u09F3"}${totalAmount}`,
        expectedTotalAmount: totalAmount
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
        paymentAccountType: String(methodCfg.accountType || "Personal"),
        trxIdUpper,
        targetPostOwnerId: postOwnerId,
        targetPostOwnerUsername: String(postData.authorUsername || ""),
        targetPostMediaType: String(postData.mediaType || (postData.videoUrl ? "video" : "image")),
        targetPostIsReel: Boolean(postData.isReel),
        targetPostThumbnailUrl: String(postData.coverImageUrl || postData.imageUrl || ""),
        targetPostCaption: String(postData.caption || "").slice(0, 300),
        services: validatedServices
      }
    });
  } catch (err) {
    console.error("[Boost validate-order] error:", err);
    res.status(500).json({ error: "\u0985\u09B0\u09CD\u09A1\u09BE\u09B0 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09A4\u09C7 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964" });
  }
});
var ACTIVE_APK_META_FILE = path.join(DATA_DIR, "social-city-active-apk.json");
var APK_CHUNK_TMP_DIR = path.join(DATA_DIR, "social-city-apk-chunks");
fs.mkdirSync(APK_CHUNK_TMP_DIR, { recursive: true });
var TELEGRAM_CLOUD_APK_PART_BYTES = 18 * 1024 * 1024;
var TELEGRAM_LOCAL_APK_PART_BYTES = 1900 * 1024 * 1024;
var TELEGRAM_FILE_ID_REGEX = /^[A-Za-z0-9_-]{8,256}$/;
var cachedActiveApk = null;
var apkFirestoreNextCheckAt = 0;
var apkLastDeletedAtMs = 0;
var adminUidVerifyCache = /* @__PURE__ */ new Map();
var APK_FS_SYNC_OK_TTL_MS = 3e4;
var APK_FS_SYNC_ERR_TTL_MS = 6e4;
var ADMIN_CACHE_OK_TTL_MS = 6e4;
var ADMIN_CACHE_DENY_TTL_MS = 1e4;
var APK_TG_UPLOAD_CONCURRENCY = 2;
function sanitizeApkFileName(raw) {
  const base = path.basename(String(raw || "social-city.apk")).trim();
  const cleaned = base.replace(/[^\w.\-]/g, "_").replace(/_+/g, "_").replace(/^\.+/, "");
  const withExt = cleaned.toLowerCase().endsWith(".apk") ? cleaned : `${cleaned || "social-city"}.apk`;
  return withExt.slice(0, 120);
}
function normalizeApkMetadata(raw) {
  if (!raw || typeof raw !== "object") return null;
  const fallbackChatId = String(raw.telegramChatId || "");
  let parts = [];
  if (Array.isArray(raw.parts) && raw.parts.length > 0) {
    const parsedParts = [];
    for (let i = 0; i < raw.parts.length; i++) {
      const p = raw.parts[i];
      const fileId = typeof p?.fileId === "string" ? p.fileId.trim() : "";
      const size = Math.max(0, Number(p?.size) || 0);
      if (!TELEGRAM_FILE_ID_REGEX.test(fileId) || size <= 0) {
        return null;
      }
      parsedParts.push({
        index: Number.isInteger(Number(p?.index)) ? Number(p.index) : i,
        fileId,
        messageId: Number(p?.messageId) || 0,
        chatId: String(p?.chatId || fallbackChatId),
        size
      });
    }
    parsedParts.sort((a, b) => a.index - b.index);
    parts = parsedParts;
  } else if (typeof raw.telegramFileId === "string" && TELEGRAM_FILE_ID_REGEX.test(raw.telegramFileId)) {
    const fileSize2 = Math.max(0, Number(raw.fileSize) || 0);
    parts = [
      {
        index: 0,
        fileId: raw.telegramFileId,
        messageId: Number(raw.telegramMessageId) || 0,
        chatId: fallbackChatId,
        size: fileSize2
      }
    ];
  }
  if (parts.length === 0) return null;
  const partsTotalSize = parts.reduce((sum, p) => sum + p.size, 0);
  const declaredFileSize = Math.max(0, Number(raw.fileSize) || 0);
  const fileSize = parts.length > 1 ? partsTotalSize : declaredFileSize || partsTotalSize;
  return {
    fileName: sanitizeApkFileName(String(raw.fileName || "social-city.apk")),
    versionName: String(raw.versionName || "").slice(0, 40),
    releaseNotes: String(raw.releaseNotes || "").slice(0, 600),
    fileSize,
    mimeType: "application/vnd.android.package-archive",
    telegramFileId: parts[0].fileId,
    telegramMessageId: parts[0].messageId,
    telegramChatId: parts[0].chatId || fallbackChatId,
    partCount: parts.length,
    parts,
    sha256: typeof raw.sha256 === "string" ? raw.sha256.slice(0, 80) : void 0,
    updatedAt: String(raw.updatedAt || (/* @__PURE__ */ new Date()).toISOString()),
    updatedByUid: String(raw.updatedByUid || ""),
    updatedByUsername: String(raw.updatedByUsername || "admin")
  };
}
function loadActiveApkFromDisk() {
  if (cachedActiveApk && cachedActiveApk.parts.length > 0) return cachedActiveApk;
  try {
    if (!fs.existsSync(ACTIVE_APK_META_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(ACTIVE_APK_META_FILE, "utf8"));
    if (raw && raw.deleted === true && Number(raw.deletedAtMs) > 0) {
      apkLastDeletedAtMs = Math.max(apkLastDeletedAtMs, Number(raw.deletedAtMs));
      return null;
    }
    const normalized = normalizeApkMetadata(raw);
    if (normalized) {
      cachedActiveApk = normalized;
      return cachedActiveApk;
    }
  } catch {
  }
  return null;
}
function persistActiveApkToDisk(meta) {
  cachedActiveApk = meta;
  try {
    const tmp = `${ACTIVE_APK_META_FILE}.tmp`;
    if (!meta) {
      apkLastDeletedAtMs = Date.now();
      fs.writeFileSync(tmp, JSON.stringify({ deleted: true, deletedAtMs: apkLastDeletedAtMs }), "utf8");
      fs.renameSync(tmp, ACTIVE_APK_META_FILE);
      return;
    }
    fs.writeFileSync(tmp, JSON.stringify(meta), "utf8");
    fs.renameSync(tmp, ACTIVE_APK_META_FILE);
  } catch {
  }
}
async function resolveActiveApkMetadata() {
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
function deleteTelegramPartsBestEffort(parts, defaultChannelId) {
  for (const part of parts) {
    if (part.messageId > 0) {
      callTelegramApi(
        "deleteMessage",
        () => ({
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: part.chatId || defaultChannelId,
            message_id: part.messageId
          })
        }),
        1
      ).catch(() => {
      });
    }
    try {
      const oldPaths = getCacheFilePaths(part.fileId);
      cachedMediaIndex.delete(part.fileId);
      fsp.unlink(oldPaths.binPath).catch(() => {
      });
      fsp.unlink(oldPaths.metaPath).catch(() => {
      });
    } catch {
    }
  }
}
async function requireAdminBearer(req, res) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5: \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u098F\u09A1\u09AE\u09BF\u09A8 \u0985\u09CD\u09AF\u09BE\u0995\u09BE\u0989\u09A8\u09CD\u099F\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return null;
  }
  const bearerToken = authHeader.slice("Bearer ".length).trim();
  if (!bearerToken || bearerToken.startsWith("sc_sess.")) {
    res.status(401).json({ error: "\u09AE\u09C2\u09B2 Firebase \u098F\u09A1\u09AE\u09BF\u09A8 \u09B8\u09C7\u09B6\u09A8 \u099F\u09CB\u0995\u09C7\u09A8 \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u0964" });
    return null;
  }
  try {
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified?.uid || verified.uid.startsWith("demo_user_")) {
      res.status(401).json({ error: "\u0985\u09AC\u09C8\u09A7 \u098F\u09A1\u09AE\u09BF\u09A8 \u09B8\u09C7\u09B6\u09A8\u0964" });
      return null;
    }
    const now = Date.now();
    const cached = adminUidVerifyCache.get(verified.uid);
    let adminOk;
    if (cached && cached.expiresAt > now) {
      adminOk = cached.ok;
    } else {
      adminOk = await isFirestoreAdmin(verified.uid, bearerToken);
      adminUidVerifyCache.set(verified.uid, {
        ok: adminOk,
        expiresAt: now + (adminOk ? ADMIN_CACHE_OK_TTL_MS : ADMIN_CACHE_DENY_TTL_MS)
      });
    }
    if (!adminOk) {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u098F\u09A1\u09AE\u09BF\u09A8 \u098F\u0987 \u0995\u09BE\u099C\u099F\u09BF \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return null;
    }
    req.authUser = verified;
    return bearerToken;
  } catch {
    res.status(401).json({ error: "\u098F\u09A1\u09AE\u09BF\u09A8 \u09B8\u09C7\u09B6\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return null;
  }
}
async function hasZipMagicHeader(filePath) {
  let fh = null;
  try {
    fh = await fsp.open(filePath, "r");
    const buf = Buffer.alloc(4);
    const { bytesRead } = await fh.read(buf, 0, 4, 0);
    if (bytesRead < 4) return false;
    return buf[0] === 80 && buf[1] === 75 && buf[2] === 3 && buf[3] === 4;
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {
    });
  }
}
var apkChunkSessions = /* @__PURE__ */ new Map();
var apkUploadJobs = /* @__PURE__ */ new Map();
var apkDownloadLimiter = createRateLimiter("apk_download", 60, 6e4);
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1e3;
  for (const [id, session] of apkChunkSessions.entries()) {
    if (session.createdAt < cutoff) {
      apkChunkSessions.delete(id);
      fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {
      });
    }
  }
  const jobCutoff = Date.now() - 30 * 60 * 1e3;
  for (const [jobId, job] of apkUploadJobs.entries()) {
    if (job.createdAt < jobCutoff) {
      apkUploadJobs.delete(jobId);
    }
  }
}, 15 * 60 * 1e3).unref();
app.get("/api/app/info", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const cfg = getTelegramConfig();
  const active = await resolveActiveApkMetadata();
  res.json({
    ok: true,
    available: Boolean(active && active.parts.length > 0),
    unlimitedSize: true,
    maxUploadBytes: null,
    partSizeBytes: cfg.isLocalBotApi ? TELEGRAM_LOCAL_APK_PART_BYTES : TELEGRAM_CLOUD_APK_PART_BYTES,
    storageMode: cfg.isLocalBotApi ? "local-bot-api" : "telegram-cloud-multipart",
    telegramConfigured: Boolean(cfg.botToken),
    apk: active ? {
      fileName: active.fileName,
      versionName: active.versionName,
      releaseNotes: active.releaseNotes,
      fileSize: active.fileSize,
      partCount: active.partCount,
      updatedAt: active.updatedAt,
      updatedByUsername: active.updatedByUsername,
      downloadUrl: "/api/app/download"
    } : null
  });
});
app.post("/api/app/upload-init", mediaMutationLimiter, express.json({ limit: "64kb" }), async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  try {
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: "TELEGRAM_BOT_TOKEN \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u098F\u09A8\u09AD\u09BE\u09DF\u09B0\u09A8\u09AE\u09C7\u09A8\u09CD\u099F\u09C7 \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const body = req.body || {};
    const rawFileName = String(body.fileName || "").trim();
    if (!rawFileName.toLowerCase().endsWith(".apk")) {
      res.status(415).json({ error: "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u09AC\u09C8\u09A7 Android .apk \u09AB\u09BE\u0987\u09B2 \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7\u0964" });
      return;
    }
    const fileName = sanitizeApkFileName(rawFileName);
    const totalSize = Number(body.totalSize || 0);
    const totalChunks = Number(body.totalChunks || 1);
    const versionName = String(body.versionName || "").trim().slice(0, 40);
    const releaseNotes = String(body.releaseNotes || "").trim().slice(0, 600);
    const username = String(body.username || req.authUser?.email?.split("@")[0] || "admin").slice(0, 60);
    if (!Number.isFinite(totalSize) || totalSize <= 0) {
      res.status(400).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 APK \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u0996\u09BE\u09B2\u09BF \u09AC\u09BE \u0985\u09AC\u09C8\u09A7\u0964" });
      return;
    }
    if (!Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > 2e4) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 chunk \u09B8\u0982\u0996\u09CD\u09AF\u09BE\u0964" });
      return;
    }
    const uploadId = `apk_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const baseDir = path.resolve(APK_CHUNK_TMP_DIR);
    const dirPath = path.resolve(baseDir, uploadId);
    if (!dirPath.startsWith(baseDir + path.sep)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0986\u09AA\u09B2\u09CB\u09A1 \u09AA\u09BE\u09A5\u0964" });
      return;
    }
    await fsp.mkdir(dirPath, { recursive: true });
    apkChunkSessions.set(uploadId, {
      uploadId,
      uid: req.authUser.uid,
      username,
      fileName,
      versionName,
      releaseNotes,
      totalSize,
      totalChunks,
      receivedChunks: /* @__PURE__ */ new Set(),
      dirPath,
      createdAt: Date.now()
    });
    res.json({ ok: true, uploadId, fileName });
  } catch (err) {
    res.status(500).json({ error: err?.message || "APK \u0986\u09AA\u09B2\u09CB\u09A1 \u09B6\u09C1\u09B0\u09C1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  }
});
app.post("/api/app/upload-chunk", chunkUploadLimiter, chunkUpload.single("chunk"), async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  try {
    const uploadId = String(req.body?.uploadId || "");
    const chunkIndex = Number(req.body?.chunkIndex);
    const session = apkChunkSessions.get(uploadId);
    if (!session || session.uid !== req.authUser.uid) {
      res.status(404).json({ error: "APK \u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09C7\u09B6\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF \u09AC\u09BE \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09A8\u09DF\u0964" });
      return;
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= session.totalChunks) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 chunk \u0987\u09A8\u09A1\u09C7\u0995\u09CD\u09B8\u0964" });
      return;
    }
    if (!req.file?.buffer) {
      res.status(400).json({ error: "Chunk \u09A1\u09C7\u099F\u09BE \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const resolvedDir = path.resolve(session.dirPath);
    const chunkPath = path.resolve(resolvedDir, `${chunkIndex}.part`);
    if (!chunkPath.startsWith(resolvedDir + path.sep)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AB\u09BE\u0987\u09B2 \u09AA\u09BE\u09A5\u0964" });
      return;
    }
    if (chunkIndex === 0) {
      const buf = req.file.buffer;
      if (buf.length < 4 || buf[0] !== 80 || buf[1] !== 75 || buf[2] !== 3 || buf[3] !== 4) {
        res.status(415).json({ error: "\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u09AC\u09C8\u09A7 Android APK (ZIP \u09AA\u09CD\u09AF\u09BE\u0995\u09C7\u099C) \u09A8\u09DF\u0964" });
        return;
      }
    }
    await fsp.writeFile(chunkPath, req.file.buffer);
    session.receivedChunks.add(chunkIndex);
    res.json({
      ok: true,
      chunkIndex,
      receivedCount: session.receivedChunks.size,
      totalChunks: session.totalChunks
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "APK chunk \u0986\u09AA\u09B2\u09CB\u09A1 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
  }
});
app.post("/api/app/upload-complete", mediaMutationLimiter, express.json({ limit: "64kb" }), async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  const uploadId = String(req.body?.uploadId || "");
  const session = apkChunkSessions.get(uploadId);
  if (!session || session.uid !== req.authUser.uid) {
    res.status(404).json({ error: "APK \u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09C7\u09B6\u09A8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF \u09AC\u09BE \u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09BF\u09A4 \u09A8\u09DF\u0964" });
    return;
  }
  for (let i = 0; i < session.totalChunks; i++) {
    if (!session.receivedChunks.has(i)) {
      res.status(400).json({ error: `Chunk #${i} \u0985\u09A8\u09C1\u09AA\u09B8\u09CD\u09A5\u09BF\u09A4\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09C1\u09A8\u09B0\u09BE\u09DF \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964`, missingChunk: i });
      return;
    }
  }
  apkChunkSessions.delete(uploadId);
  const jobId = `apkjob_${Date.now()}_${crypto.randomBytes(5).toString("hex")}`;
  const job = {
    jobId,
    uid: session.uid,
    status: "processing",
    stage: "APK \u09AB\u09BE\u0987\u09B2 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09B9\u099A\u09CD\u099B\u09C7...",
    progress: 56,
    createdAt: Date.now()
  };
  apkUploadJobs.set(jobId, job);
  void (async () => {
    const cfg = getTelegramConfig();
    const partLimitBytes = cfg.isLocalBotApi ? TELEGRAM_LOCAL_APK_PART_BYTES : TELEGRAM_CLOUD_APK_PART_BYTES;
    const estimatedParts = Math.max(1, Math.ceil(session.totalSize / partLimitBytes));
    const isMultiPart = estimatedParts > 1;
    const baseName = session.fileName.replace(/\.apk$/i, "");
    const uploadedParts = [];
    const inFlightUploads = /* @__PURE__ */ new Set();
    const pendingTempFiles = /* @__PURE__ */ new Set();
    let currentPartPath = null;
    let currentPartFd = null;
    let currentPartSize = 0;
    let totalBytesProcessed = 0;
    let completedPartsCount = 0;
    let firstUploadErr = null;
    const sha256 = crypto.createHash("sha256");
    let firstPartCacheSource = null;
    const updateProgressStage = (activeLabel) => {
      if (isMultiPart) {
        job.stage = activeLabel || `Telegram Storage-\u098F \u0986\u09AA\u09B2\u09CB\u09A1 \u09B9\u099A\u09CD\u099B\u09C7 (${completedPartsCount}/${estimatedParts} \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8)...`;
      } else {
        job.stage = "Telegram Storage-\u098F \u0986\u09AA\u09B2\u09CB\u09A1 \u09B9\u099A\u09CD\u099B\u09C7...";
      }
      job.progress = Math.min(97, Math.round(58 + completedPartsCount / estimatedParts * 39));
    };
    const uploadFinishedPart = async (partIndex, filePath, byteSize) => {
      updateProgressStage(
        isMultiPart ? `Telegram Storage-\u098F \u0986\u09AA\u09B2\u09CB\u09A1 \u09B9\u099A\u09CD\u099B\u09C7 (\u09AA\u09BE\u09B0\u09CD\u099F ${partIndex + 1}/${estimatedParts})...` : "Telegram Storage-\u098F \u0986\u09AA\u09B2\u09CB\u09A1 \u09B9\u099A\u09CD\u099B\u09C7..."
      );
      const partFileName = isMultiPart ? `${baseName}.part${String(partIndex + 1).padStart(3, "0")}.apkpart` : session.fileName;
      const partMime = isMultiPart ? "application/octet-stream" : "application/vnd.android.package-archive";
      const captionLines = [
        isMultiPart ? "#app_apk_part #social_city_android" : "#app_apk #social_city_android",
        `File: ${session.fileName}`,
        isMultiPart ? `Part: ${partIndex + 1}/${estimatedParts}` : "",
        session.versionName ? `Version: ${session.versionName}` : "",
        `UploadedBy: @${session.username}`,
        partIndex === 0 && session.releaseNotes ? `Notes: ${session.releaseNotes.slice(0, 200)}` : ""
      ].filter(Boolean);
      const tgCaption = captionLines.join("\n").slice(0, 1e3);
      const msgResult = await callTelegramApi("sendDocument", async () => {
        const blob = await openAsBlob(filePath, { type: partMime });
        const form = new FormData();
        form.append("chat_id", cfg.channelId);
        form.append("caption", tgCaption);
        form.append("document", blob, partFileName);
        return { method: "POST", body: form };
      });
      const docObj = msgResult?.document;
      if (!docObj?.file_id) {
        throw new Error(`Telegram Storage \u09A5\u09C7\u0995\u09C7 \u09AA\u09BE\u09B0\u09CD\u099F ${partIndex + 1}-\u098F\u09B0 file_id \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964`);
      }
      uploadedParts.push({
        index: partIndex,
        fileId: String(docObj.file_id),
        messageId: Number(msgResult.message_id) || 0,
        chatId: String(msgResult.chat?.id || cfg.channelId),
        size: byteSize
      });
      completedPartsCount += 1;
      updateProgressStage();
    };
    try {
      const firstChunkPath = path.resolve(session.dirPath, "0.part");
      const validZip = await hasZipMagicHeader(firstChunkPath);
      if (!validZip) {
        throw new Error("\u09A8\u09BF\u09B0\u09CD\u09AC\u09BE\u099A\u09BF\u09A4 \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u09AC\u09C8\u09A7 Android APK (ZIP \u09AA\u09CD\u09AF\u09BE\u0995\u09C7\u099C) \u09A8\u09DF\u0964");
      }
      const openNextPart = async (partIdx) => {
        const pPath = path.resolve(
          UPLOAD_TMP_DIR,
          `apk_part_${Date.now()}_${partIdx}_${crypto.randomBytes(4).toString("hex")}.bin`
        );
        pendingTempFiles.add(pPath);
        currentPartPath = pPath;
        currentPartFd = await fsp.open(pPath, "w");
        currentPartSize = 0;
      };
      const enqueueCurrentPart = async (partIdx) => {
        if (!currentPartFd || !currentPartPath) return;
        const pathToUpload = currentPartPath;
        const sizeToUpload = currentPartSize;
        await currentPartFd.close();
        currentPartFd = null;
        currentPartPath = null;
        currentPartSize = 0;
        if (sizeToUpload <= 0) {
          pendingTempFiles.delete(pathToUpload);
          await fsp.unlink(pathToUpload).catch(() => {
          });
          return;
        }
        if (firstUploadErr) {
          pendingTempFiles.delete(pathToUpload);
          await fsp.unlink(pathToUpload).catch(() => {
          });
          throw firstUploadErr;
        }
        const task = (async () => {
          try {
            await uploadFinishedPart(partIdx, pathToUpload, sizeToUpload);
            if (!isMultiPart && partIdx === 0) {
              firstPartCacheSource = pathToUpload;
            } else {
              pendingTempFiles.delete(pathToUpload);
              await fsp.unlink(pathToUpload).catch(() => {
              });
            }
          } catch (err) {
            if (!firstUploadErr) firstUploadErr = err;
            pendingTempFiles.delete(pathToUpload);
            await fsp.unlink(pathToUpload).catch(() => {
            });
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
        await fsp.unlink(chunkPath).catch(() => {
        });
        sha256.update(chunkBuf);
        totalBytesProcessed += chunkBuf.length;
        let offset = 0;
        while (offset < chunkBuf.length) {
          if (!currentPartFd) {
            await openNextPart(partIndex);
          }
          const remainingInPart = partLimitBytes - currentPartSize;
          const take = Math.min(remainingInPart, chunkBuf.length - offset);
          await currentPartFd.write(chunkBuf, offset, take);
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
        await currentPartFd.close().catch(() => {
        });
        currentPartFd = null;
        if (currentPartPath) {
          pendingTempFiles.delete(currentPartPath);
          await fsp.unlink(currentPartPath).catch(() => {
          });
          currentPartPath = null;
        }
      }
      await Promise.all(Array.from(inFlightUploads));
      if (firstUploadErr) throw firstUploadErr;
      if (totalBytesProcessed <= 0 || uploadedParts.length === 0) {
        throw new Error("APK \u09AB\u09BE\u0987\u09B2\u099F\u09BF \u0996\u09BE\u09B2\u09BF \u09AC\u09BE \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964");
      }
      uploadedParts.sort((a, b) => a.index - b.index);
      const prevApk = await resolveActiveApkMetadata();
      const newMeta = {
        fileName: session.fileName,
        versionName: session.versionName,
        releaseNotes: session.releaseNotes,
        fileSize: totalBytesProcessed,
        mimeType: "application/vnd.android.package-archive",
        telegramFileId: uploadedParts[0].fileId,
        telegramMessageId: uploadedParts[0].messageId,
        telegramChatId: uploadedParts[0].chatId || cfg.channelId,
        partCount: uploadedParts.length,
        parts: uploadedParts,
        sha256: sha256.digest("hex"),
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        updatedByUid: session.uid,
        updatedByUsername: session.username
      };
      if (!isMultiPart && firstPartCacheSource && uploadedParts.length === 1) {
        await seedMediaCacheFromLocalFile({
          fileId: uploadedParts[0].fileId,
          sourcePath: firstPartCacheSource,
          filePath: newMeta.fileName,
          mimeType: newMeta.mimeType,
          size: totalBytesProcessed
        });
      }
      apkLastDeletedAtMs = 0;
      apkFirestoreNextCheckAt = Date.now() + APK_FS_SYNC_OK_TTL_MS;
      persistActiveApkToDisk(newMeta);
      if (prevApk) {
        const newIds = new Set(uploadedParts.map((p) => p.fileId));
        const staleParts = prevApk.parts.filter((p) => !newIds.has(p.fileId));
        if (staleParts.length > 0) {
          deleteTelegramPartsBestEffort(staleParts, cfg.channelId);
        }
      }
      job.status = "done";
      job.progress = 100;
      job.stage = "\u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u2713";
      job.apk = newMeta;
    } catch (err) {
      await Promise.allSettled(Array.from(inFlightUploads));
      console.error("APK upload error:", err?.message || err);
      if (uploadedParts.length > 0) {
        deleteTelegramPartsBestEffort(uploadedParts, cfg.channelId);
      }
      job.status = "error";
      job.error = err?.message || "APK \u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09AE\u09CD\u09AA\u09A8\u09CD\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964";
    } finally {
      if (currentPartFd) {
        await currentPartFd.close().catch(() => {
        });
      }
      if (currentPartPath) {
        pendingTempFiles.delete(currentPartPath);
        await fsp.unlink(currentPartPath).catch(() => {
        });
      }
      for (const tempPath of pendingTempFiles) {
        await fsp.unlink(tempPath).catch(() => {
        });
      }
      if (firstPartCacheSource) {
        await fsp.unlink(firstPartCacheSource).catch(() => {
        });
      }
      await fsp.rm(session.dirPath, { recursive: true, force: true }).catch(() => {
      });
    }
  })();
  res.status(202).json({ ok: true, pending: true, jobId });
});
app.get("/api/app/upload-status/:jobId", async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  const jobId = String(req.params.jobId || "");
  const job = apkUploadJobs.get(jobId);
  if (!job || job.uid !== req.authUser.uid) {
    res.status(404).json({ error: "\u0986\u09AA\u09B2\u09CB\u09A1 \u09B8\u09CD\u099F\u09CD\u09AF\u09BE\u099F\u09BE\u09B8 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    apk: job.apk,
    error: job.error
  });
});
app.post("/api/app/delete", mediaMutationLimiter, async (req, res) => {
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
async function writeChunkWithBackpressure(res, chunk) {
  if (res.writableEnded || res.destroyed) return;
  if (!res.write(chunk)) {
    await new Promise((resolve, reject) => {
      const onDrain = () => {
        res.removeListener("close", onClose);
        resolve();
      };
      const onClose = () => {
        res.removeListener("drain", onDrain);
        reject(new Error("CLIENT_ABORT"));
      };
      res.once("drain", onDrain);
      res.once("close", onClose);
    });
  }
}
async function fetchTelegramPartStream(cfg, fileId, localStart, localEnd, partSize, signal) {
  const isFullPart = localStart === 0 && localEnd === partSize - 1;
  const headers = {};
  if (!isFullPart) {
    headers.Range = `bytes=${localStart}-${localEnd}`;
  }
  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt++) {
    const resolved = await resolveTelegramFilePath(fileId);
    const url = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, "")}`;
    const resp = await fetch(url, { method: "GET", headers, signal });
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
async function handleApkDownload(req, res, isHead) {
  try {
    const active = await resolveActiveApkMetadata();
    if (!active || active.parts.length === 0) {
      res.status(404).json({ error: "\u098F\u0996\u09A8\u09CB \u0995\u09CB\u09A8\u09CB Android App (APK) \u0986\u09AA\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const cfg = getTelegramConfig();
    if (!cfg.botToken) {
      res.status(503).json({ error: "Telegram Storage \u0995\u09A8\u09AB\u09BF\u0997\u09BE\u09B0 \u0995\u09B0\u09BE \u09B9\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const safeFileName = sanitizeApkFileName(active.fileName);
    const setApkHeaders = (contentLen) => {
      res.setHeader("Content-Type", "application/vnd.android.package-archive");
      res.setHeader("Content-Disposition", `attachment; filename="${safeFileName}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "no-store");
      if (contentLen !== void 0 && contentLen >= 0) {
        res.setHeader("Content-Length", String(contentLen));
      }
    };
    if (active.parts.length === 1) {
      const singleFileId2 = active.parts[0].fileId;
      const diskCached = loadCachedMediaFromDisk(singleFileId2);
      if (diskCached && diskCached.size > 0) {
        const rawRange = req.headers.range;
        const parsed = parseHttpRange(rawRange, diskCached.size);
        if (parsed === "unsatisfiable") {
          res.status(416);
          res.setHeader("Content-Range", `bytes */${diskCached.size}`);
          res.end();
          return;
        }
        setApkHeaders(parsed ? parsed.end - parsed.start + 1 : diskCached.size);
        if (parsed) {
          res.status(206);
          res.setHeader("Content-Range", `bytes ${parsed.start}-${parsed.end}/${diskCached.size}`);
        } else {
          res.status(200);
        }
        if (isHead) {
          res.end();
          return;
        }
        const stream = parsed ? fs.createReadStream(diskCached.binPath, { start: parsed.start, end: parsed.end }) : fs.createReadStream(diskCached.binPath);
        stream.on("error", () => {
          if (!res.headersSent) res.status(500);
          if (!res.writableEnded) res.end();
        });
        stream.pipe(res);
        return;
      }
    }
    const totalSize = active.parts.length > 1 ? active.parts.reduce((sum, p) => sum + p.size, 0) : active.fileSize || active.parts[0].size;
    const controller = new AbortController();
    res.on("close", () => {
      if (!res.writableEnded) controller.abort();
    });
    if (totalSize > 0) {
      const parsed = parseHttpRange(req.headers.range, totalSize);
      if (parsed === "unsatisfiable") {
        res.status(416);
        res.setHeader("Content-Range", `bytes */${totalSize}`);
        res.end();
        return;
      }
      const rangeStart = parsed ? parsed.start : 0;
      const rangeEnd = parsed ? parsed.end : totalSize - 1;
      const contentLen = rangeEnd - rangeStart + 1;
      setApkHeaders(contentLen);
      if (parsed) {
        res.status(206);
        res.setHeader("Content-Range", `bytes ${rangeStart}-${rangeEnd}/${totalSize}`);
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
        const { resp: upstreamResp2, needsManualSlice } = await fetchTelegramPartStream(
          cfg,
          part.fileId,
          localStart,
          localEnd,
          part.size,
          controller.signal
        );
        if (!upstreamResp2.body) {
          throw new Error("Telegram Storage returned empty stream");
        }
        const reader = upstreamResp2.body.getReader();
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
          reader.cancel().catch(() => {
          });
        }
      }
      if (!res.writableEnded) res.end();
      return;
    }
    const singleFileId = active.parts[0].fileId;
    let resolved = await resolveTelegramFilePath(singleFileId);
    const upstreamHeaders = {};
    if (req.headers.range) upstreamHeaders.Range = req.headers.range;
    let upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, "")}`;
    let upstreamResp = await fetch(upstreamUrl, {
      method: isHead ? "HEAD" : "GET",
      headers: upstreamHeaders,
      signal: controller.signal
    });
    if (upstreamResp.status === 404) {
      filePathCache.delete(singleFileId);
      resolved = await resolveTelegramFilePath(singleFileId);
      upstreamUrl = `${cfg.apiBaseUrl}/file/bot${cfg.botToken}/${resolved.filePath.replace(/^\/+/, "")}`;
      upstreamResp = await fetch(upstreamUrl, {
        method: isHead ? "HEAD" : "GET",
        headers: upstreamHeaders,
        signal: controller.signal
      });
    }
    if (!upstreamResp.ok && upstreamResp.status !== 206) {
      res.status(upstreamResp.status).json({ error: "Telegram Storage \u09A5\u09C7\u0995\u09C7 APK \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const contentLength = Number(upstreamResp.headers.get("content-length") || resolved.fileSize || 0);
    const contentRange = upstreamResp.headers.get("content-range");
    setApkHeaders(contentLength > 0 ? contentLength : void 0);
    if (contentRange) res.setHeader("Content-Range", contentRange);
    res.status(upstreamResp.status);
    if (isHead || !upstreamResp.body) {
      res.end();
      return;
    }
    const nodeStream = Readable.fromWeb(upstreamResp.body);
    nodeStream.on("error", () => {
      if (!res.headersSent) res.status(502);
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    if (err?.name === "AbortError" || err?.message === "CLIENT_ABORT") return;
    console.error("[APK download] error:", err?.message || err);
    if (!res.headersSent) {
      res.status(500).json({ error: "APK \u09A1\u09BE\u0989\u09A8\u09B2\u09CB\u09A1 \u0995\u09B0\u09A4\u09C7 \u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0 \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    } else if (!res.writableEnded) {
      res.destroy();
    }
  }
}
app.head("/api/app/download", apkDownloadLimiter, (req, res) => {
  void handleApkDownload(req, res, true);
});
app.get("/api/app/download", apkDownloadLimiter, (req, res) => {
  void handleApkDownload(req, res, false);
});
var PRIVATE_VIDEOS_FILE = path.join(DATA_DIR, "social-city-private-videos.json");
var DELETED_VIDEO_ARCHIVE_FILE = path.join(DATA_DIR, "social-city-deleted-video-archive.json");
var VIDEO_AUDIT_LOG_FILE = path.join(DATA_DIR, "social-city-video-audit-logs.json");
var VIDEO_ACCESS_SECRET = crypto.createHash("sha256").update(
  `sc_video_access_v1:${process.env.VIDEO_ACCESS_SECRET || process.env.TELEGRAM_BOT_TOKEN || crypto.randomBytes(32).toString("hex")}`
).digest();
var videoMutationLimiter = createRateLimiter("video_mut", 60, 6e4);
var privateVideosMap = /* @__PURE__ */ new Map();
var deletedArchiveMap = /* @__PURE__ */ new Map();
var videoAuditLogs = [];
var privateMediaFileOwners = /* @__PURE__ */ new Map();
var deletedMediaFileIds = /* @__PURE__ */ new Set();
function collectPostFileIds(post) {
  if (!post || typeof post !== "object") return [];
  const ids = /* @__PURE__ */ new Set();
  const addId = (raw) => {
    if (typeof raw === "string" && TELEGRAM_FILE_ID_REGEX.test(raw.trim())) {
      ids.add(raw.trim());
    }
  };
  const extractFromUrl = (rawUrl) => {
    if (typeof rawUrl !== "string") return;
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
    const ownerUid = String(post.authorId || "");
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
      const parsed = JSON.parse(fs.readFileSync(PRIVATE_VIDEOS_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.id) privateVideosMap.set(String(item.id), item);
        }
      }
    }
  } catch {
  }
  try {
    if (fs.existsSync(DELETED_VIDEO_ARCHIVE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DELETED_VIDEO_ARCHIVE_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item?.videoId) deletedArchiveMap.set(String(item.videoId), item);
        }
      }
    }
  } catch {
  }
  try {
    if (fs.existsSync(VIDEO_AUDIT_LOG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VIDEO_AUDIT_LOG_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        videoAuditLogs.push(...parsed.slice(0, 500));
      }
    }
  } catch {
  }
  rebuildRestrictedMediaIndices();
}
function persistPrivateVideosToDisk() {
  try {
    const tmp = `${PRIVATE_VIDEOS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(privateVideosMap.values())), "utf8");
    fs.renameSync(tmp, PRIVATE_VIDEOS_FILE);
  } catch {
  }
}
function persistDeletedArchiveToDisk() {
  try {
    const tmp = `${DELETED_VIDEO_ARCHIVE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Array.from(deletedArchiveMap.values())), "utf8");
    fs.renameSync(tmp, DELETED_VIDEO_ARCHIVE_FILE);
  } catch {
  }
}
function persistVideoAuditLogsToDisk() {
  try {
    const tmp = `${VIDEO_AUDIT_LOG_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(videoAuditLogs.slice(0, 500)), "utf8");
    fs.renameSync(tmp, VIDEO_AUDIT_LOG_FILE);
  } catch {
  }
}
loadVideoPrivacyStoresFromDisk();
function signMediaAccessToken(fileId, uid, scope, ttlSec = 7200) {
  const exp = Math.floor(Date.now() / 1e3) + ttlSec;
  const payload = `${fileId}.${uid}.${scope}.${exp}`;
  const sig = crypto.createHmac("sha256", VIDEO_ACCESS_SECRET).update(payload).digest("base64url");
  return `${exp}.${uid}.${scope}.${sig}`;
}
function verifyMediaAccessToken(token, fileId) {
  try {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 4) return null;
    const [expStr, uid, scope, sig] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1e3)) return null;
    if (scope !== "private" && scope !== "admin") return null;
    const payload = `${fileId}.${uid}.${scope}.${exp}`;
    const expected = crypto.createHmac("sha256", VIDEO_ACCESS_SECRET).update(payload).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return { valid: true, uid, scope };
  } catch {
    return null;
  }
}
async function authorizeMediaFileStream(req, fileId) {
  const isDeleted = deletedMediaFileIds.has(fileId);
  const privateOwner = privateMediaFileOwners.get(fileId);
  if (!isDeleted && !privateOwner) {
    return { allowed: true, status: 200, error: "", isRestricted: false };
  }
  const atok = typeof req.query.atok === "string" ? req.query.atok.trim() : "";
  if (atok) {
    const verified = verifyMediaAccessToken(atok, fileId);
    if (verified && verified.scope === "admin") {
      return { allowed: true, status: 200, error: "", isRestricted: true };
    }
  }
  const ptok = typeof req.query.ptok === "string" ? req.query.ptok.trim() : "";
  if (!isDeleted && privateOwner && ptok) {
    const verified = verifyMediaAccessToken(ptok, fileId);
    if (verified && (verified.scope === "admin" || verified.uid === privateOwner)) {
      return { allowed: true, status: 200, error: "", isRestricted: true };
    }
  }
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer && !bearer.startsWith("sc_sess.")) {
      try {
        const user = await verifyFirebaseIdToken(bearer);
        if (user?.uid && !user.uid.startsWith("demo_user_")) {
          if (!isDeleted && privateOwner && user.uid === privateOwner) {
            return { allowed: true, status: 200, error: "", isRestricted: true };
          }
          const adminOk = await isFirestoreAdmin(user.uid, bearer);
          if (adminOk) {
            return { allowed: true, status: 200, error: "", isRestricted: true };
          }
        }
      } catch {
      }
    }
  }
  if (isDeleted) {
    return {
      allowed: false,
      status: 404,
      error: "\u098F\u0987 \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09DF\u09C7\u099B\u09C7 \u098F\u09AC\u0982 \u09AA\u09BE\u09AC\u09B2\u09BF\u0995 \u0985\u09CD\u09AF\u09BE\u0995\u09CD\u09B8\u09C7\u09B8 \u09AC\u09A8\u09CD\u09A7 \u0995\u09B0\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964",
      isRestricted: true
    };
  }
  return {
    allowed: false,
    status: 403,
    error: "\u098F\u0987 \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u099F \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A6\u09C7\u0996\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964",
    isRestricted: true
  };
}
function appendSignedTokenToMediaUrl(rawUrl, uid, scope) {
  if (typeof rawUrl !== "string") return rawUrl;
  const match = rawUrl.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
  if (!match?.[1]) return rawUrl;
  const fileId = match[1];
  const paramName = scope === "admin" ? "atok" : "ptok";
  const tok = signMediaAccessToken(fileId, uid, scope);
  try {
    const sep = rawUrl.includes("?") ? "&" : "?";
    const cleaned = rawUrl.replace(/([?&])(ptok|atok)=[^&]*(&?)/g, (_, p1, _p2, p3) => p3 ? p1 : "").replace(/[?&]$/, "");
    return `${cleaned}${cleaned.includes("?") ? "&" : sep}${paramName}=${encodeURIComponent(tok)}`;
  } catch {
    return rawUrl;
  }
}
function signPostMediaUrls(post, uid, scope) {
  const cloned = { ...post };
  if (cloned.videoUrl) cloned.videoUrl = appendSignedTokenToMediaUrl(cloned.videoUrl, uid, scope);
  if (cloned.imageUrl) cloned.imageUrl = appendSignedTokenToMediaUrl(cloned.imageUrl, uid, scope);
  if (cloned.coverImageUrl) cloned.coverImageUrl = appendSignedTokenToMediaUrl(cloned.coverImageUrl, uid, scope);
  if (cloned.audioUrl) cloned.audioUrl = appendSignedTokenToMediaUrl(cloned.audioUrl, uid, scope);
  if (Array.isArray(cloned.mediaItems)) {
    cloned.mediaItems = cloned.mediaItems.map((m) => ({
      ...m,
      url: m?.url ? appendSignedTokenToMediaUrl(m.url, uid, scope) : m?.url,
      coverImageUrl: m?.coverImageUrl ? appendSignedTokenToMediaUrl(m.coverImageUrl, uid, scope) : m?.coverImageUrl
    }));
  }
  return cloned;
}
function escapeXml(raw) {
  return String(raw ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function buildDeletedOverlayPreviewSvgDataUrl(params) {
  const safeId = escapeXml(params.videoId.slice(0, 28));
  const safeUser = escapeXml(`@${params.username || "user"}`);
  const safeMsg = escapeXml(params.messageId > 0 ? `TG MSG #${params.messageId}` : "TG ARCHIVE");
  const safeDate = escapeXml(params.deletedAt.slice(0, 19).replace("T", " ") + " UTC");
  const safeCap = escapeXml((params.caption || "No caption").slice(0, 48));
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
  <text x="320" y="255" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="16" font-weight="700" fill="#f5f5f5">${safeUser}  \u2022  ${safeMsg}</text>
  <text x="320" y="282" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="13" fill="#a3a3a3">${safeCap}</text>
  <text x="320" y="314" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="11" font-weight="600" fill="#ef4444">ID: ${safeId}  \u2022  RETAINED: ${safeDate}</text>
</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}
function encodeFirestoreValue(val) {
  if (val === null || val === void 0) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { integerValue: "0" };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === "object") {
    if (typeof val.toDate === "function") {
      return { timestampValue: val.toDate().toISOString() };
    }
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === void 0 || typeof v === "function") continue;
      fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}
function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === void 0 || typeof v === "function") continue;
    fields[k] = encodeFirestoreValue(v);
  }
  return fields;
}
async function firestoreRestGet(collectionName, docId, bearerToken) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(5e3)
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    const decoded = decodeFirestoreDoc(json);
    return decoded ? { ...decoded, id: docId } : null;
  } catch {
    return null;
  }
}
async function firestoreRestSet(collectionName, docId, data, bearerToken) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${bearerToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ fields: encodeFirestoreFields(data) }),
      signal: AbortSignal.timeout(6e3)
    });
    return { ok: resp.ok, status: resp.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
async function firestoreRestDelete(collectionName, docId, bearerToken) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(5e3)
    });
    return resp.ok || resp.status === 404;
  } catch {
    return false;
  }
}
async function firestoreRestListAdminCollection(collectionName, bearerToken) {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${encodeURIComponent(collectionName)}?pageSize=200`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(6e3)
    });
    if (!resp.ok) return [];
    const json = await resp.json().catch(() => null);
    if (!Array.isArray(json?.documents)) return [];
    return json.documents.map((d) => {
      const decoded = decodeFirestoreDoc(d);
      if (!decoded) return null;
      const nameParts = String(d?.name || "").split("/");
      return { ...decoded, id: nameParts[nameParts.length - 1] || decoded.videoId || decoded.id };
    }).filter(Boolean);
  } catch {
    return [];
  }
}
async function requireVerifiedRealUser(req, res) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u0985\u09A8\u09C1\u09AE\u09CB\u09A6\u09A8 \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5: \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u09AA\u09CD\u09B0\u09A5\u09AE\u09C7 \u09B2\u0997\u0987\u09A8 \u0995\u09B0\u09C1\u09A8\u0964" });
    return null;
  }
  const bearerToken = authHeader.slice("Bearer ".length).trim();
  if (!bearerToken || bearerToken.startsWith("sc_sess.")) {
    res.status(401).json({ error: "\u09AE\u09C2\u09B2 Firebase \u09B8\u09C7\u09B6\u09A8 \u099F\u09CB\u0995\u09C7\u09A8 \u09AA\u09CD\u09B0\u09DF\u09CB\u099C\u09A8\u0964" });
    return null;
  }
  try {
    const verified = await verifyFirebaseIdToken(bearerToken);
    if (!verified?.uid || verified.uid.startsWith("demo_user_")) {
      res.status(401).json({ error: "\u0985\u09AC\u09C8\u09A7 \u0987\u0989\u099C\u09BE\u09B0 \u09B8\u09C7\u09B6\u09A8\u0964" });
      return null;
    }
    const now = Date.now();
    const cached = adminUidVerifyCache.get(verified.uid);
    let adminOk;
    if (cached && cached.expiresAt > now) {
      adminOk = cached.ok;
    } else {
      adminOk = await isFirestoreAdmin(verified.uid, bearerToken);
      adminUidVerifyCache.set(verified.uid, {
        ok: adminOk,
        expiresAt: now + (adminOk ? ADMIN_CACHE_OK_TTL_MS : ADMIN_CACHE_DENY_TTL_MS)
      });
    }
    return { uid: verified.uid, email: verified.email, bearerToken, isAdmin: adminOk };
  } catch {
    res.status(401).json({ error: "\u09B8\u09C7\u09B6\u09A8 \u09AF\u09BE\u099A\u09BE\u0987 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return null;
  }
}
function recordVideoAuditLog(entry, bearerToken) {
  const full = {
    ...entry,
    id: `vaudit_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  videoAuditLogs.unshift(full);
  if (videoAuditLogs.length > 500) videoAuditLogs.length = 500;
  persistVideoAuditLogsToDisk();
  void firestoreRestSet("videoArchiveAuditLogs", full.id, full, bearerToken);
}
async function updateTelegramDeletedCaption(params) {
  const cfg = getTelegramConfig();
  if (!cfg.botToken) {
    return { status: "skipped", error: "TELEGRAM_BOT_TOKEN \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964" };
  }
  if (!Number.isInteger(params.messageId) || params.messageId <= 0) {
    return { status: "skipped", error: "telegramMessageId \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09BF\u09A4 \u09A8\u09C7\u0987\u0964" };
  }
  const baseClean = String(params.originalCaption || "").replace(/^\[DELETED\]\s*/i, "").trim();
  const nextCaption = params.mode === "add" ? `[DELETED] #deleted_archive
VideoID: ${params.videoId}
Owner: @${params.username || "user"}
Status: DELETED (Retained in Archive)
${baseClean}`.slice(0, 1020) : (baseClean || `VideoID: ${params.videoId}`).slice(0, 1020);
  try {
    await callTelegramApi(
      "editMessageCaption",
      () => ({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: params.chatId || cfg.channelId,
          message_id: params.messageId,
          caption: nextCaption
        })
      }),
      2
    );
    return { status: "updated" };
  } catch (err) {
    return {
      status: "failed",
      error: sanitizeTelegramText(err?.message || "Telegram caption update failed")
    };
  }
}
async function adjustAuthorPostCount(authorId, delta, bearerToken) {
  if (!authorId || !delta) return;
  try {
    const userDoc = await firestoreRestGet("users", authorId, bearerToken);
    if (!userDoc) return;
    const cur = Math.max(0, Number(userDoc.postsCount) || 0);
    const next = Math.max(0, cur + delta);
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${encodeURIComponent(authorId)}?updateMask.fieldPaths=postsCount&updateMask.fieldPaths=updatedAt`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${bearerToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          fields: {
            postsCount: { integerValue: String(next) },
            updatedAt: { stringValue: (/* @__PURE__ */ new Date()).toISOString() }
          }
        }),
        signal: AbortSignal.timeout(4500)
      }
    ).catch(() => {
    });
  } catch {
  }
}
app.post("/api/videos/privacy", videoMutationLimiter, express.json({ limit: "128kb" }), async (req, res) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;
  try {
    const postId = String(req.body?.postId || "").trim();
    const targetPrivacy = String(req.body?.privacy || "").trim().toLowerCase();
    if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AD\u09BF\u09A1\u09BF\u0993 \u0986\u0987\u09A1\u09BF\u0964" });
      return;
    }
    if (targetPrivacy !== "public" && targetPrivacy !== "private") {
      res.status(400).json({ error: "privacy \u0985\u09AC\u09B6\u09CD\u09AF\u0987 public \u0985\u09A5\u09AC\u09BE private \u09B9\u09A4\u09C7 \u09B9\u09AC\u09C7\u0964" });
      return;
    }
    if (deletedArchiveMap.has(postId)) {
      res.status(404).json({ error: "\u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09AD\u09BF\u09A1\u09BF\u0993\u09B0 \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u09B8\u09BF \u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09AC\u09C7 \u09A8\u09BE\u0964" });
      return;
    }
    const publicDoc = await firestoreRestGet("posts", postId, actor.bearerToken);
    const privateDocFs = publicDoc ? null : await firestoreRestGet("privateVideos", postId, actor.bearerToken);
    const privateDocLocal = publicDoc || privateDocFs ? null : privateVideosMap.get(postId) || null;
    const sourcePost = publicDoc || privateDocFs || privateDocLocal;
    if (!sourcePost) {
      res.status(404).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
      return;
    }
    const ownerUid = String(sourcePost.authorId || "");
    if (!ownerUid || ownerUid !== actor.uid && !actor.isAdmin) {
      res.status(403).json({ error: "\u09B6\u09C1\u09A7\u09C1\u09AE\u09BE\u09A4\u09CD\u09B0 \u09AD\u09BF\u09A1\u09BF\u0993\u09B0 \u09AE\u09BE\u09B2\u09BF\u0995 \u09AC\u09BE \u098F\u09A1\u09AE\u09BF\u09A8 \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u09B8\u09BF \u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u0995\u09B0\u09A4\u09C7 \u09AA\u09BE\u09B0\u09AC\u09C7\u09A8\u0964" });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const updatedPost = {
      ...sourcePost,
      id: postId,
      audience: targetPrivacy,
      privacyStatus: targetPrivacy,
      deletionStatus: "active",
      storageRetentionStatus: "active",
      updatedAt: nowIso
    };
    if (targetPrivacy === "private") {
      privateVideosMap.set(postId, updatedPost);
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();
      await firestoreRestSet("privateVideos", postId, updatedPost, actor.bearerToken);
      await firestoreRestDelete("posts", postId, actor.bearerToken);
    } else {
      const setRes = await firestoreRestSet("posts", postId, updatedPost, actor.bearerToken);
      if (!setRes.ok) {
        res.status(500).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AA\u09BE\u09AC\u09B2\u09BF\u0995 \u0995\u09B0\u09A4\u09C7 \u09A1\u09C7\u099F\u09BE\u09AC\u09C7\u09B8 \u0986\u09AA\u09A1\u09C7\u099F \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
        return;
      }
      privateVideosMap.delete(postId);
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();
      await firestoreRestDelete("privateVideos", postId, actor.bearerToken);
    }
    recordVideoAuditLog(
      {
        action: targetPrivacy === "private" ? "SET_PRIVATE" : "SET_PUBLIC",
        videoId: postId,
        ownerId: ownerUid,
        actorUid: actor.uid,
        actorUsername: String(sourcePost.authorUsername || actor.email?.split("@")[0] || "user"),
        actorIsAdmin: actor.isAdmin,
        details: `Privacy changed to ${targetPrivacy}`,
        telegramMessageId: Number(sourcePost.telegramMessageId) || void 0
      },
      actor.bearerToken
    );
    const responsePost = targetPrivacy === "private" ? signPostMediaUrls(updatedPost, actor.uid, actor.isAdmin ? "admin" : "private") : updatedPost;
    res.json({
      ok: true,
      postId,
      privacyStatus: targetPrivacy,
      post: responsePost
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "\u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u09B8\u09BF \u09AA\u09B0\u09BF\u09AC\u09B0\u09CD\u09A4\u09A8 \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  }
});
app.get("/api/videos/private", async (req, res) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;
  res.setHeader("Cache-Control", "private, no-store");
  const merged = /* @__PURE__ */ new Map();
  for (const [id, p] of privateVideosMap.entries()) {
    if (String(p.authorId || "") === actor.uid && !deletedArchiveMap.has(id)) {
      merged.set(id, p);
    }
  }
  try {
    const queryUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`;
    const resp = await fetch(queryUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${actor.bearerToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "privateVideos" }],
          where: {
            fieldFilter: {
              field: { fieldPath: "authorId" },
              op: "EQUAL",
              value: { stringValue: actor.uid }
            }
          },
          limit: 200
        }
      }),
      signal: AbortSignal.timeout(5e3)
    });
    if (resp.ok) {
      const rows = await resp.json().catch(() => []);
      for (const row of rows) {
        if (!row?.document) continue;
        const decoded = decodeFirestoreDoc(row.document);
        if (!decoded) continue;
        const nameParts = String(row.document.name || "").split("/");
        const id = nameParts[nameParts.length - 1] || decoded.id;
        if (id && !deletedArchiveMap.has(id) && String(decoded.authorId || "") === actor.uid) {
          merged.set(id, { ...decoded, id });
          privateVideosMap.set(id, { ...decoded, id });
        }
      }
      rebuildRestrictedMediaIndices();
    }
  } catch {
  }
  const list = Array.from(merged.values()).sort((a, b) => (Date.parse(String(b.createdAt || "")) || 0) - (Date.parse(String(a.createdAt || "")) || 0)).map((p) => signPostMediaUrls(p, actor.uid, "private"));
  res.json({ ok: true, videos: list });
});
app.post("/api/videos/delete", videoMutationLimiter, express.json({ limit: "128kb" }), async (req, res) => {
  const actor = await requireVerifiedRealUser(req, res);
  if (!actor) return;
  try {
    const postId = String(req.body?.postId || "").trim();
    const reason = String(req.body?.reason || "Deleted by owner").trim().slice(0, 300);
    if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
      res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AD\u09BF\u09A1\u09BF\u0993 \u0986\u0987\u09A1\u09BF\u0964" });
      return;
    }
    const existingArchive = deletedArchiveMap.get(postId);
    if (existingArchive) {
      res.json({
        ok: true,
        alreadyDeleted: true,
        videoId: postId,
        storageRetentionStatus: "retained",
        telegramCaptionStatus: existingArchive.telegramCaptionStatus
      });
      return;
    }
    const fsArchive = await firestoreRestGet("deletedVideoArchives", postId, actor.bearerToken);
    if (fsArchive && fsArchive.deletionStatus === "deleted") {
      res.json({
        ok: true,
        alreadyDeleted: true,
        videoId: postId,
        storageRetentionStatus: "retained",
        telegramCaptionStatus: fsArchive.telegramCaptionStatus || "updated"
      });
      return;
    }
    const publicDoc = await firestoreRestGet("posts", postId, actor.bearerToken);
    const privateDocFs = publicDoc ? null : await firestoreRestGet("privateVideos", postId, actor.bearerToken);
    const privateDocLocal = publicDoc || privateDocFs ? null : privateVideosMap.get(postId) || null;
    const sourcePost = publicDoc || privateDocFs || privateDocLocal;
    if (!sourcePost) {
      res.status(404).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF \u09AC\u09BE \u0986\u0997\u09C7\u0987 \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
    const ownerUid = String(sourcePost.authorId || "");
    if (!ownerUid || ownerUid !== actor.uid && !actor.isAdmin) {
      res.status(403).json({ error: "\u098F\u0987 \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A1\u09BF\u09B2\u09BF\u099F \u0995\u09B0\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    const cfg = getTelegramConfig();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const tgChannelId = String(sourcePost.telegramChatId || cfg.channelId);
    const tgMessageId = Number(sourcePost.telegramMessageId) || 0;
    const coverTgMessageId = Number(sourcePost.coverTelegramMessageId) || 0;
    const originalCaption = String(sourcePost.caption || "");
    const ownerUsername = String(sourcePost.authorUsername || "user");
    const prevPrivacy = sourcePost.audience === "private" || sourcePost.privacyStatus === "private" ? "private" : "public";
    const initialCaptionStatus = cfg.botToken && Number.isInteger(tgMessageId) && tgMessageId > 0 ? "pending" : "skipped";
    const initialCaptionError = initialCaptionStatus === "skipped" ? !cfg.botToken ? "TELEGRAM_BOT_TOKEN \u09B8\u09C7\u099F \u0995\u09B0\u09BE \u09A8\u09C7\u0987\u0964" : "telegramMessageId \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09BF\u09A4 \u09A8\u09C7\u0987\u0964" : void 0;
    const deletedPreviewSvgDataUrl = buildDeletedOverlayPreviewSvgDataUrl({
      videoId: postId,
      username: ownerUsername,
      messageId: tgMessageId,
      deletedAt: nowIso,
      caption: originalCaption
    });
    const mediaIds = collectPostFileIds(sourcePost);
    const archiveEntry = {
      archiveId: postId,
      videoId: postId,
      ownerId: ownerUid,
      ownerUsername,
      ownerDisplayName: String(sourcePost.authorDisplayName || ownerUsername),
      telegramChannelId: tgChannelId,
      telegramMessageId: tgMessageId,
      coverTelegramMessageId: coverTgMessageId > 0 ? coverTgMessageId : void 0,
      telegramFileId: String(sourcePost.telegramFileId || ""),
      coverTelegramFileId: sourcePost.coverTelegramFileId ? String(sourcePost.coverTelegramFileId) : void 0,
      uniqueMediaId: sourcePost.uniqueMediaId ? String(sourcePost.uniqueMediaId) : void 0,
      originalCaption,
      originalUploadDate: String(sourcePost.createdAt || nowIso),
      duration: typeof sourcePost.duration === "number" ? sourcePost.duration : void 0,
      likesCount: Math.max(0, Number(sourcePost.likesCount) || 0),
      commentsCount: Math.max(0, Number(sourcePost.commentsCount) || 0),
      savesCount: Math.max(0, Number(sourcePost.savesCount) || 0),
      viewsCount: Math.max(0, Number(sourcePost.viewsCount) || 0),
      privacyStatus: prevPrivacy,
      deletionStatus: "deleted",
      deletedAt: nowIso,
      deletionOwnerId: actor.uid,
      deletionOwnerUsername: actor.isAdmin ? "admin" : ownerUsername,
      deletionReason: reason,
      storageRetentionStatus: "retained",
      telegramCaptionStatus: initialCaptionStatus,
      telegramCaptionError: initialCaptionError,
      deletedPreviewSvgDataUrl,
      mediaIds,
      originalPost: {
        ...sourcePost,
        id: postId,
        deletionStatus: "deleted",
        deletion_status: "deleted",
        deletedAt: nowIso,
        deleted_at: nowIso,
        deletionOwnerId: actor.uid,
        deletion_owner_id: actor.uid,
        storageRetentionStatus: "retained",
        storage_retention_status: "retained"
      }
    };
    deletedArchiveMap.set(postId, archiveEntry);
    privateVideosMap.delete(postId);
    persistDeletedArchiveToDisk();
    persistPrivateVideosToDisk();
    rebuildRestrictedMediaIndices();
    const [archiveWriteRes, publicDeleted, privateDeleted] = await Promise.all([
      firestoreRestSet(
        "deletedVideoArchives",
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
          deletion_status: "deleted",
          deleted_at: nowIso,
          deletion_owner_id: actor.uid,
          storage_retention_status: "retained"
        },
        actor.bearerToken
      ),
      firestoreRestDelete("posts", postId, actor.bearerToken),
      firestoreRestDelete("privateVideos", postId, actor.bearerToken)
    ]);
    if (!archiveWriteRes.ok) {
      console.warn("[videos/delete] deletedVideoArchives Firestore write status:", archiveWriteRes.status, postId);
    }
    if (!publicDeleted || !privateDeleted) {
      deletedArchiveMap.delete(postId);
      if (prevPrivacy === "private" && privateDocLocal) {
        privateVideosMap.set(postId, privateDocLocal);
      }
      persistDeletedArchiveToDisk();
      persistPrivateVideosToDisk();
      rebuildRestrictedMediaIndices();
      res.status(500).json({
        error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A1\u09C7\u099F\u09BE\u09AC\u09C7\u09B8 \u09A5\u09C7\u0995\u09C7 \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964 \u0985\u09A8\u09C1\u0997\u09CD\u09B0\u09B9 \u0995\u09B0\u09C7 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
      });
      return;
    }
    res.json({
      ok: true,
      videoId: postId,
      deletionStatus: "deleted",
      storageRetentionStatus: "retained",
      archiveSyncStatus: archiveWriteRes.ok ? "synced" : "local_fallback",
      telegramMessageId: tgMessageId,
      telegramCaptionStatus: initialCaptionStatus,
      telegramCaptionError: initialCaptionError
    });
    if (req.body?.skipAuthorCountDecrement !== true) {
      void adjustAuthorPostCount(ownerUid, -1, actor.bearerToken);
    }
    void (async () => {
      let finalCaptionStatus = initialCaptionStatus === "pending" ? "failed" : "skipped";
      let finalCaptionError = initialCaptionError;
      let updatedAtIso;
      if (initialCaptionStatus === "pending") {
        const captionResult = await updateTelegramDeletedCaption({
          chatId: tgChannelId,
          messageId: tgMessageId,
          originalCaption,
          videoId: postId,
          username: ownerUsername,
          mode: "add"
        });
        finalCaptionStatus = captionResult.status;
        finalCaptionError = captionResult.error;
        if (captionResult.status === "updated") {
          updatedAtIso = (/* @__PURE__ */ new Date()).toISOString();
        }
        const cur = deletedArchiveMap.get(postId);
        if (cur) {
          const nextEntry = {
            ...cur,
            telegramCaptionStatus: finalCaptionStatus,
            telegramCaptionError: finalCaptionError,
            telegramCaptionUpdatedAt: updatedAtIso
          };
          deletedArchiveMap.set(postId, nextEntry);
          persistDeletedArchiveToDisk();
          void firestoreRestSet("deletedVideoArchives", postId, nextEntry, actor.bearerToken);
        }
      }
      if (coverTgMessageId > 0 && coverTgMessageId !== tgMessageId) {
        void updateTelegramDeletedCaption({
          chatId: tgChannelId,
          messageId: coverTgMessageId,
          originalCaption: `[COVER] ${originalCaption}`,
          videoId: postId,
          username: ownerUsername,
          mode: "add"
        });
      }
      recordVideoAuditLog(
        {
          action: "SOFT_DELETE_VIDEO",
          videoId: postId,
          ownerId: ownerUid,
          actorUid: actor.uid,
          actorUsername: ownerUsername,
          actorIsAdmin: actor.isAdmin,
          details: `Soft-deleted; Telegram media retained (${finalCaptionStatus}${finalCaptionError ? ": " + finalCaptionError : ""})`,
          telegramMessageId: tgMessageId || void 0,
          telegramCaptionStatus: finalCaptionStatus
        },
        actor.bearerToken
      );
    })();
  } catch (err) {
    res.status(500).json({ error: err?.message || "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A1\u09BF\u09B2\u09BF\u099F \u0995\u09B0\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
  }
});
app.get("/api/videos/:postId", async (req, res) => {
  const postId = String(req.params.postId || "").trim();
  if (!postId || !/^[A-Za-z0-9_-]{3,128}$/.test(postId)) {
    res.status(400).json({ error: "\u0985\u09AC\u09C8\u09A7 \u09AD\u09BF\u09A1\u09BF\u0993 \u0986\u0987\u09A1\u09BF\u0964" });
    return;
  }
  let actor = null;
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer && !bearer.startsWith("sc_sess.")) {
      try {
        const verified = await verifyFirebaseIdToken(bearer);
        if (verified?.uid && !verified.uid.startsWith("demo_user_")) {
          const isAdmin = await isFirestoreAdmin(verified.uid, bearer);
          actor = { uid: verified.uid, isAdmin, bearerToken: bearer };
        }
      } catch {
      }
    }
  }
  if (deletedArchiveMap.has(postId)) {
    if (actor?.isAdmin) {
      const entry = deletedArchiveMap.get(postId);
      res.setHeader("Cache-Control", "private, no-store");
      res.json({
        ok: true,
        deletionStatus: "deleted",
        archive: {
          ...entry,
          originalPost: signPostMediaUrls(entry.originalPost, actor.uid, "admin")
        }
      });
      return;
    }
    res.status(404).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
    return;
  }
  const localPrivate = privateVideosMap.get(postId);
  if (localPrivate) {
    if (!actor || actor.uid !== String(localPrivate.authorId) && !actor.isAdmin) {
      res.status(403).json({ error: "\u098F\u0987 \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u099F \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A6\u09C7\u0996\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
      return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.json({
      ok: true,
      privacyStatus: "private",
      post: signPostMediaUrls(localPrivate, actor.uid, actor.isAdmin ? "admin" : "private")
    });
    return;
  }
  const bearerForRead = actor?.bearerToken || "";
  const pubUrl = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/posts/${encodeURIComponent(postId)}`;
  try {
    const resp = await fetch(pubUrl, {
      headers: bearerForRead ? { Authorization: `Bearer ${bearerForRead}` } : {},
      signal: AbortSignal.timeout(4500)
    });
    if (resp.ok) {
      const decoded = decodeFirestoreDoc(await resp.json().catch(() => null));
      if (decoded) {
        const isDeleted = decoded.deletionStatus === "deleted" || decoded.deletion_status === "deleted";
        const isPriv = decoded.audience === "private" || decoded.privacyStatus === "private";
        if (isDeleted) {
          if (!actor?.isAdmin) {
            res.status(404).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
            return;
          }
        }
        if (isPriv && (!actor || actor.uid !== String(decoded.authorId) && !actor.isAdmin)) {
          res.status(403).json({ error: "\u098F\u0987 \u09AA\u09CD\u09B0\u09BE\u0987\u09AD\u09C7\u099F \u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09A6\u09C7\u0996\u09BE\u09B0 \u0985\u09A8\u09C1\u09AE\u09A4\u09BF \u0986\u09AA\u09A8\u09BE\u09B0 \u09A8\u09C7\u0987\u0964" });
          return;
        }
        res.json({ ok: true, post: { ...decoded, id: postId } });
        return;
      }
    }
  } catch {
  }
  res.status(404).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
});
app.get("/api/admin/deleted-videos", async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  res.setHeader("Cache-Control", "private, no-store");
  const q = String(req.query.q || "").trim().toLowerCase();
  const merged = /* @__PURE__ */ new Map();
  for (const [id, entry] of deletedArchiveMap.entries()) {
    merged.set(id, entry);
  }
  const fsEntries = await firestoreRestListAdminCollection("deletedVideoArchives", bearerToken);
  for (const raw of fsEntries) {
    const vid = String(raw.videoId || raw.id || "");
    if (!vid || merged.has(vid)) continue;
    const entry = raw;
    merged.set(vid, {
      ...entry,
      videoId: vid,
      deletedPreviewSvgDataUrl: entry.deletedPreviewSvgDataUrl || buildDeletedOverlayPreviewSvgDataUrl({
        videoId: vid,
        username: String(entry.ownerUsername || "user"),
        messageId: Number(entry.telegramMessageId) || 0,
        deletedAt: String(entry.deletedAt || (/* @__PURE__ */ new Date()).toISOString()),
        caption: String(entry.originalCaption || "")
      })
    });
  }
  let items = Array.from(merged.values()).sort(
    (a, b) => (Date.parse(String(b.deletedAt || "")) || 0) - (Date.parse(String(a.deletedAt || "")) || 0)
  );
  if (q) {
    items = items.filter((item) => {
      return String(item.ownerUsername || "").toLowerCase().includes(q) || String(item.ownerDisplayName || "").toLowerCase().includes(q) || String(item.videoId || "").toLowerCase().includes(q) || String(item.telegramMessageId || "").toLowerCase().includes(q) || String(item.originalCaption || "").toLowerCase().includes(q);
    });
  }
  const adminUid = req.authUser.uid;
  const responseItems = items.map((entry) => ({
    ...entry,
    adminPreviewVideoUrl: entry.originalPost?.videoUrl ? appendSignedTokenToMediaUrl(entry.originalPost.videoUrl, adminUid, "admin") : void 0,
    adminPreviewImageUrl: entry.originalPost?.coverImageUrl || entry.originalPost?.imageUrl ? appendSignedTokenToMediaUrl(entry.originalPost.coverImageUrl || entry.originalPost.imageUrl, adminUid, "admin") : void 0
  }));
  res.json({
    ok: true,
    total: responseItems.length,
    archives: responseItems,
    auditLogs: videoAuditLogs.slice(0, 100)
  });
});
app.post("/api/admin/deleted-videos/:postId/retry-caption", mediaMutationLimiter, async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  const postId = String(req.params.postId || "").trim();
  const entry = deletedArchiveMap.get(postId) || await firestoreRestGet("deletedVideoArchives", postId, bearerToken);
  if (!entry) {
    res.status(404).json({ error: "\u0986\u09B0\u09CD\u0995\u09BE\u0987\u09AD \u09B0\u09C7\u0995\u09B0\u09CD\u09A1 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const captionRes = await updateTelegramDeletedCaption({
    chatId: entry.telegramChannelId,
    messageId: Number(entry.telegramMessageId) || 0,
    originalCaption: entry.originalCaption,
    videoId: postId,
    username: entry.ownerUsername,
    mode: "add"
  });
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const updated = {
    ...entry,
    telegramCaptionStatus: captionRes.status,
    telegramCaptionError: captionRes.error,
    telegramCaptionUpdatedAt: captionRes.status === "updated" ? nowIso : entry.telegramCaptionUpdatedAt
  };
  deletedArchiveMap.set(postId, updated);
  persistDeletedArchiveToDisk();
  await firestoreRestSet("deletedVideoArchives", postId, updated, bearerToken);
  recordVideoAuditLog(
    {
      action: "RETRY_DELETED_CAPTION",
      videoId: postId,
      ownerId: entry.ownerId,
      actorUid: req.authUser.uid,
      actorUsername: req.authUser.email?.split("@")[0] || "admin",
      actorIsAdmin: true,
      details: `Retried Telegram [DELETED] caption: ${captionRes.status}${captionRes.error ? " - " + captionRes.error : ""}`,
      telegramMessageId: entry.telegramMessageId || void 0,
      telegramCaptionStatus: captionRes.status
    },
    bearerToken
  );
  res.json({ ok: true, telegramCaptionStatus: captionRes.status, telegramCaptionError: captionRes.error });
});
app.post("/api/admin/deleted-videos/:postId/restore", mediaMutationLimiter, async (req, res) => {
  const bearerToken = await requireAdminBearer(req, res);
  if (!bearerToken) return;
  const postId = String(req.params.postId || "").trim();
  const entry = deletedArchiveMap.get(postId) || await firestoreRestGet("deletedVideoArchives", postId, bearerToken);
  if (!entry || !entry.originalPost) {
    res.status(404).json({ error: "\u09AA\u09C1\u09A8\u09B0\u09C1\u09A6\u09CD\u09A7\u09BE\u09B0\u09C7\u09B0 \u099C\u09A8\u09CD\u09AF \u0986\u09B0\u09CD\u0995\u09BE\u0987\u09AD \u09B0\u09C7\u0995\u09B0\u09CD\u09A1 \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF\u0964" });
    return;
  }
  const restoreAsPrivate = entry.privacyStatus === "private";
  const restoredPost = {
    ...entry.originalPost,
    id: postId,
    isArchived: false,
    audience: restoreAsPrivate ? "private" : "public",
    privacyStatus: restoreAsPrivate ? "private" : "public",
    deletionStatus: "active",
    deletion_status: "active",
    storageRetentionStatus: "active",
    storage_retention_status: "active",
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  if (restoreAsPrivate) {
    privateVideosMap.set(postId, restoredPost);
    persistPrivateVideosToDisk();
    await firestoreRestSet("privateVideos", postId, restoredPost, bearerToken);
  } else {
    const setRes = await firestoreRestSet("posts", postId, restoredPost, bearerToken);
    if (!setRes.ok) {
      res.status(500).json({ error: "\u09AD\u09BF\u09A1\u09BF\u0993\u099F\u09BF \u09AA\u09C1\u09A8\u09B0\u09C1\u09A6\u09CD\u09A7\u09BE\u09B0 \u0995\u09B0\u09A4\u09C7 \u09A1\u09C7\u099F\u09BE\u09AC\u09C7\u09B8 \u0986\u09AA\u09A1\u09C7\u099F \u09AC\u09CD\u09AF\u09B0\u09CD\u09A5 \u09B9\u09DF\u09C7\u099B\u09C7\u0964" });
      return;
    }
  }
  deletedArchiveMap.delete(postId);
  persistDeletedArchiveToDisk();
  rebuildRestrictedMediaIndices();
  await firestoreRestDelete("deletedVideoArchives", postId, bearerToken);
  await adjustAuthorPostCount(entry.ownerId, 1, bearerToken);
  if (entry.telegramMessageId > 0) {
    void updateTelegramDeletedCaption({
      chatId: entry.telegramChannelId,
      messageId: entry.telegramMessageId,
      originalCaption: entry.originalCaption,
      videoId: postId,
      username: entry.ownerUsername,
      mode: "remove"
    });
  }
  recordVideoAuditLog(
    {
      action: "RESTORE_DELETED_VIDEO",
      videoId: postId,
      ownerId: entry.ownerId,
      actorUid: req.authUser.uid,
      actorUsername: req.authUser.email?.split("@")[0] || "admin",
      actorIsAdmin: true,
      details: `Restored video as ${restoreAsPrivate ? "private" : "public"}`,
      telegramMessageId: entry.telegramMessageId || void 0
    },
    bearerToken
  );
  res.json({ ok: true, videoId: postId, privacyStatus: restoreAsPrivate ? "private" : "public" });
});
var locationSearchCache = /* @__PURE__ */ new Map();
var LOCATION_CACHE_TTL_MS = 5 * 60 * 1e3;
function formatNominatimResult(item) {
  if (!item) return null;
  const addr = item.address || {};
  const primary = String(
    item.name || addr.amenity || addr.tourism || addr.suburb || addr.neighbourhood || addr.village || addr.town || addr.city || addr.county || addr.state || ""
  ).trim() || String(item.display_name || "").split(",")[0].trim();
  if (!primary) return null;
  const secondaryParts = [
    addr.suburb || addr.neighbourhood || addr.village,
    addr.city || addr.town || addr.municipality || addr.county,
    addr.state_district || addr.state,
    addr.country
  ].map((p) => String(p || "").trim()).filter((p) => p && p.toLowerCase() !== primary.toLowerCase());
  const uniqueSecondary = Array.from(new Set(secondaryParts));
  const subtitle = uniqueSecondary.slice(0, 3).join(", ") || String(item.display_name || "").trim();
  const fullLabel = uniqueSecondary.length > 0 ? `${primary}, ${uniqueSecondary[0]}` : primary;
  return {
    id: String(item.place_id || `${item.lat}_${item.lon}_${primary}`),
    name: primary,
    subtitle,
    fullLabel: fullLabel.slice(0, 120),
    lat: item.lat ? String(item.lat) : void 0,
    lon: item.lon ? String(item.lon) : void 0,
    type: item.type ? String(item.type) : void 0
  };
}
app.get("/api/locations/search", async (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 120);
  if (!q || q.length < 2) {
    res.json({ ok: true, results: [] });
    return;
  }
  const lang = String(req.query.lang || "bn,en").replace(/[^a-zA-Z0-9,-]/g, "").slice(0, 20) || "bn,en";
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
        "User-Agent": "SocialCityApp/1.0 (location-search)",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!resp.ok) {
      res.json({ ok: true, results: [] });
      return;
    }
    const raw = await resp.json().catch(() => []);
    const seen = /* @__PURE__ */ new Set();
    const results = [];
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
app.get("/api/locations/reverse", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    res.status(400).json({ ok: false, error: "\u0985\u09AC\u09C8\u09A7 \u09B2\u09CB\u0995\u09C7\u09B6\u09A8 \u0995\u09CB\u0985\u09B0\u09CD\u09A1\u09BF\u09A8\u09C7\u099F\u0964" });
    return;
  }
  const lang = String(req.query.lang || "bn,en").replace(/[^a-zA-Z0-9,-]/g, "").slice(0, 20) || "bn,en";
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=16&accept-language=${encodeURIComponent(
      lang
    )}&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`;
    const resp = await fetch(url, {
      headers: {
        "User-Agent": "SocialCityApp/1.0 (location-reverse)",
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(5500)
    });
    if (!resp.ok) {
      res.json({ ok: true, location: null, nearby: [] });
      return;
    }
    const data = await resp.json().catch(() => null);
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
          addr.country
        ].map((p) => String(p || "").trim()).filter(Boolean)
      )
    );
    res.json({
      ok: true,
      location: primary,
      nearby: nearbyLabels.slice(0, 8)
    });
  } catch {
    res.json({ ok: true, location: null, nearby: [] });
  }
});
app.use("/api", (req, res) => {
  res.status(404).json({ error: `API \u09B0\u09C1\u099F \u09AA\u09BE\u0993\u09DF\u09BE \u09AF\u09BE\u09DF\u09A8\u09BF: ${req.method} ${req.originalUrl}` });
});
app.use("/api", (err, _req, res, _next) => {
  if (res.headersSent) return;
  const status = err?.code === "LIMIT_FILE_SIZE" ? 413 : Number(err?.status) || 500;
  res.status(status).json({
    error: err?.message || "\u09B8\u09BE\u09B0\u09CD\u09AD\u09BE\u09B0\u09C7 \u0986\u09AA\u09B2\u09CB\u09A1 \u09AA\u09CD\u09B0\u0995\u09CD\u09B0\u09BF\u09DF\u09BE\u09DF \u09B8\u09AE\u09B8\u09CD\u09AF\u09BE \u09B9\u09DF\u09C7\u099B\u09C7\u0964 \u0986\u09AC\u09BE\u09B0 \u099A\u09C7\u09B7\u09CD\u099F\u09BE \u0995\u09B0\u09C1\u09A8\u0964"
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const viteModule = await import("vite");
    const vite = await viteModule.createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== "true"
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(
      express.static(distDir, {
        maxAge: "7d",
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html" || base === "sw.js" || base === "registerSW.js" || base === "manifest.webmanifest" || base === "manifest.json") {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        }
      })
    );
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(path.join(distDir, "index.html"), (err) => {
        if (err && !res.headersSent) {
          res.status(500).type("text/plain").send('Build files missing. Run "npm run build" first.');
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
  httpServer.requestTimeout = 6e5;
  httpServer.keepAliveTimeout = 65e3;
  httpServer.headersTimeout = 66e3;
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Social City] Received ${signal}, shutting down gracefully...`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1e4).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}
startServer().catch((err) => {
  console.error("Failed to start Social City server:", err);
  process.exit(1);
});
