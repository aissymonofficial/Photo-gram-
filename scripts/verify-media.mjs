/**
 * Automated Media Architecture & Cloudflare Worker Regression Test Suite
 * Tests:
 *  - Shared mediaUrl helpers (video/image classification, poster extraction)
 *  - Bundled worker.ts against real Telegram Bot API (using local .env token)
 *  - MIME inference on extensionless Telegram paths (photos/file_*, videos/file_*)
 *  - Range requests (206 start/mid/tail & 416 with valid Content-Range header)
 *  - Simulated Cloudflare Edge Cache full hit + Range slicing + cache safety
 *  - CORS / CORP / X-Media-* headers & private token rejection
 *  - Missing TELEGRAM_BOT_TOKEN degradation (503 JSON, never 200 HTML)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';

// Minimal .env loader (never prints secrets)
function loadDotEnv() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const dotEnv = loadDotEnv();
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || dotEnv.TELEGRAM_BOT_TOKEN || '';
const CHANNEL_ID = process.env.TELEGRAM_CHANNEL_ID || dotEnv.TELEGRAM_CHANNEL_ID || '-1006045397288';

// Known real public Telegram file_ids from Firestore `photo-a2213`
const REAL_IMAGE_FILE_ID = 'AgACAgUAAyEGAAMBaFVxKAADB2sXBBlGNuYRFkOZFz-ih1CwODHTAAJMEmsbjwABuVR0jXSfD1vMiAEAAwIAA3kAAz0E';
const REAL_VIDEO_FILE_ID = 'BAACAgUAAyEGAAMBaFVxKAADCWsXBlL1c6DwETN8uiD0f0-pDtWTAAJmJAACjwABuVT30BwryFuHXj0E';
const REAL_VIDEO_SIZE = 1687523;
const REAL_IMAGE_SIZE = 174499;

const workerBundlePath = '/tmp/worker_verify_bundle.mjs';
const helperBundlePath = '/tmp/media_url_verify_bundle.mjs';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n      ${err?.message || err}`);
  }
}

try {
  // 1. Bundle worker.ts and src/utils/mediaUrl.ts with esbuild
  execSync(`npx --yes esbuild worker.ts --bundle --platform=neutral --format=esm --outfile=${workerBundlePath}`, {
    stdio: 'pipe',
  });
  execSync(`npx --yes esbuild src/utils/mediaUrl.ts --bundle --platform=neutral --format=esm --outfile=${helperBundlePath}`, {
    stdio: 'pipe',
  });

  const mediaUrl = await import(`file://${helperBundlePath}?t=${Date.now()}`);
  const workerMod = await import(`file://${workerBundlePath}?t=${Date.now()}`);
  const worker = workerMod.default;

  // 2. Unit tests for src/utils/mediaUrl.ts
  await test('mediaUrl: classifies video stream URLs with ?type=video', () => {
    assert.equal(mediaUrl.isVideoStreamUrl(`/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video&mid=abc`), true);
    assert.equal(mediaUrl.isVideoStreamUrl('https://cdn.example.com/clip.mp4'), true);
    assert.equal(mediaUrl.isVideoStreamUrl('data:video/mp4;base64,AAAA'), true);
  });

  await test('mediaUrl: classifies image stream URLs & rejects video-in-image', () => {
    assert.equal(mediaUrl.isVideoStreamUrl(`/api/media/stream/${REAL_IMAGE_FILE_ID}?type=image&mid=abc`), false);
    assert.equal(mediaUrl.isVideoStreamUrl(`/api/media/stream/${REAL_VIDEO_FILE_ID}?mid=abc`), true);
    assert.equal(mediaUrl.isImageLikeUrl('blob:https://example.com/1234'), false);
    assert.equal(mediaUrl.isImageLikeUrl(`/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video`), false);
    assert.equal(mediaUrl.isImageLikeUrl(`/api/media/stream/${REAL_IMAGE_FILE_ID}?type=image`), true);
  });

  await test('mediaUrl: getPostImageThumb never returns video URL from legacy corrupted post', () => {
    const legacyPost = {
      mediaType: 'video',
      imageUrl: `/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video&mid=x`,
      coverImageUrl: `/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video&mid=x`,
      videoUrl: `/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video&mid=x`,
    };
    assert.equal(mediaUrl.getPostImageThumb(legacyPost), '');
    assert.equal(mediaUrl.getPostVideoUrl(legacyPost), legacyPost.videoUrl);
    assert.equal(mediaUrl.withVideoPosterFragment(legacyPost.videoUrl), `${legacyPost.videoUrl}#t=0.1`);
  });

  await test('mediaUrl: getPostImageThumb prefers real cover image over videoUrl', () => {
    const goodPost = {
      mediaType: 'video',
      imageUrl: `/api/media/stream/${REAL_IMAGE_FILE_ID}?type=image&mid=cov`,
      coverImageUrl: `/api/media/stream/${REAL_IMAGE_FILE_ID}?type=image&mid=cov`,
      videoUrl: `/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video&mid=vid`,
    };
    assert.equal(mediaUrl.getPostImageThumb(goodPost), goodPost.coverImageUrl);
  });

  // Mock Cloudflare Edge Cache & ExecutionContext
  const memCache = new Map();
  globalThis.caches = {
    default: {
      async match(req) {
        const key = typeof req === 'string' ? req : req.url;
        const rangeHeader = typeof req === 'string' ? '' : (req.headers.get('range') || '');
        if (rangeHeader) return memCache.get(`${key}::${rangeHeader}`)?.clone() || undefined;
        const hit = memCache.get(key);
        return hit ? hit.clone() : undefined;
      },
      async put(req, resp) {
        const key = typeof req === 'string' ? req : req.url;
        const buf = await resp.arrayBuffer();
        memCache.set(key, new Response(buf, { status: resp.status, headers: resp.headers }));
      },
    },
  };

  const pendingWaitUntil = [];
  const makeCtx = () => ({
    waitUntil(p) {
      pendingWaitUntil.push(Promise.resolve(p).catch(() => {}));
    },
    passThroughOnException() {},
  });

  const baseEnv = {
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_CHANNEL_ID: CHANNEL_ID,
    TELEGRAM_API_BASE_URL: 'https://api.telegram.org',
    FIREBASE_PROJECT_ID: 'photo-a2213',
  };

  // 3. Worker contract tests without TELEGRAM_BOT_TOKEN
  await test('worker: /api/health reports telegramConfigured: false when secret missing', async () => {
    const req = new Request('https://social-city.example.workers.dev/api/health');
    const resp = await worker.fetch(req, { ...baseEnv, TELEGRAM_BOT_TOKEN: '' }, makeCtx());
    assert.equal(resp.status, 200);
    const json = await resp.json();
    assert.equal(json.ok, true);
    assert.equal(json.runtime, 'cloudflare-worker');
    assert.equal(json.telegramConfigured, false);
    assert.equal(json.storageMode, 'telegram-cloud-bot-api');
    assert.equal(json.maxUploadBytes, 20 * 1024 * 1024);
  });

  await test('worker: /api/media/stream returns 503 JSON (not HTML) when token missing', async () => {
    const req = new Request(`https://social-city.example.workers.dev/api/media/stream/${REAL_IMAGE_FILE_ID}?type=image`);
    const resp = await worker.fetch(req, { ...baseEnv, TELEGRAM_BOT_TOKEN: '' }, makeCtx());
    assert.equal(resp.status, 503);
    assert.match(resp.headers.get('content-type') || '', /application\/json/);
  });

  await test('worker: OPTIONS preflight exposes Range and diagnostic media headers', async () => {
    const req = new Request(`https://social-city.example.workers.dev/api/media/stream/${REAL_VIDEO_FILE_ID}`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://social-city.pages.dev' },
    });
    const resp = await worker.fetch(req, baseEnv, makeCtx());
    assert.equal(resp.status, 204);
    const expose = (resp.headers.get('access-control-expose-headers') || '').toLowerCase();
    assert.match(expose, /content-range/);
    assert.match(expose, /accept-ranges/);
    assert.match(expose, /x-media-source/);
    assert.match(expose, /x-media-runtime/);
    assert.equal(resp.headers.get('cross-origin-resource-policy'), 'cross-origin');
  });

  await test('worker: rejects invalid fileId with 400 and invalid private token with 403', async () => {
    const badReq = new Request('https://social-city.example.workers.dev/api/media/stream/bad!');
    const badResp = await worker.fetch(badReq, baseEnv, makeCtx());
    assert.equal(badResp.status, 400);

    if (BOT_TOKEN) {
      const privReq = new Request(`https://social-city.example.workers.dev/api/media/stream/${REAL_IMAGE_FILE_ID}?token=123.uid.private.invalidsig`);
      const privResp = await worker.fetch(privReq, baseEnv, makeCtx());
      assert.equal(privResp.status, 403);
    }
  });

  // 4. Live Telegram Bot API tests through bundled worker.ts
  if (!BOT_TOKEN) {
    console.log('SKIP  live Telegram tests (TELEGRAM_BOT_TOKEN not present in .env)');
  } else {
    await test('worker (live): /api/health reports telegramConfigured: true', async () => {
      const resp = await worker.fetch(new Request('https://social-city.example.workers.dev/api/health'), baseEnv, makeCtx());
      assert.equal(resp.status, 200);
      const json = await resp.json();
      assert.equal(json.telegramConfigured, true);
      assert.equal(json.maxDownloadBytes, 20 * 1024 * 1024);
    });

    await test('worker (live): image WITHOUT ?type= infers image/jpeg from photos/ path & populates Edge Cache', async () => {
      const url = `https://social-city.example.workers.dev/api/media/stream/${REAL_IMAGE_FILE_ID}`;
      const resp = await worker.fetch(new Request(url), baseEnv, makeCtx());
      assert.equal(resp.status, 200);
      assert.equal(resp.headers.get('content-type'), 'image/jpeg');
      assert.equal(resp.headers.get('accept-ranges'), 'bytes');
      assert.equal(resp.headers.get('x-media-runtime'), 'cloudflare-worker');
      assert.equal(resp.headers.get('x-media-source'), 'telegram-origin');
      const body = await resp.arrayBuffer();
      assert.equal(body.byteLength, REAL_IMAGE_SIZE);
      await Promise.all(pendingWaitUntil.splice(0));

      // Verify second fetch hits Edge Cache
      const hitResp = await worker.fetch(new Request(url), baseEnv, makeCtx());
      assert.equal(hitResp.status, 200);
      assert.equal(hitResp.headers.get('x-media-source'), 'edge-cache');
      assert.equal(hitResp.headers.get('content-type'), 'image/jpeg');

      // Verify Range request slices cached full 200 response cleanly
      const rangeResp = await worker.fetch(new Request(url, { headers: { Range: 'bytes=0-1023' } }), baseEnv, makeCtx());
      assert.equal(rangeResp.status, 206);
      assert.equal(rangeResp.headers.get('x-media-source'), 'edge-cache-sliced');
      assert.equal(rangeResp.headers.get('content-range'), `bytes 0-1023/${REAL_IMAGE_SIZE}`);
      const sliceBuf = await rangeResp.arrayBuffer();
      assert.equal(sliceBuf.byteLength, 1024);
    });

    await test('worker (live): video WITHOUT ?type= infers video/mp4 from videos/ path on Range 206', async () => {
      const url = `https://social-city.example.workers.dev/api/media/stream/${REAL_VIDEO_FILE_ID}`;
      const resp = await worker.fetch(new Request(url, { headers: { Range: 'bytes=0-1023' } }), baseEnv, makeCtx());
      assert.equal(resp.status, 206);
      assert.equal(resp.headers.get('content-type'), 'video/mp4');
      assert.equal(resp.headers.get('content-range'), `bytes 0-1023/${REAL_VIDEO_SIZE}`);
      const buf = await resp.arrayBuffer();
      assert.equal(buf.byteLength, 1024);
    });

    await test('worker (live): video HEAD returns 200 video/mp4 with full Content-Length', async () => {
      const url = `https://social-city.example.workers.dev/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video`;
      const resp = await worker.fetch(new Request(url, { method: 'HEAD' }), baseEnv, makeCtx());
      assert.equal(resp.status, 200);
      assert.equal(resp.headers.get('content-type'), 'video/mp4');
      assert.equal(resp.headers.get('content-length'), String(REAL_VIDEO_SIZE));
      assert.equal(resp.headers.get('accept-ranges'), 'bytes');
    });

    await test('worker (live): video mid & tail Range requests return exact byte slices', async () => {
      const url = `https://social-city.example.workers.dev/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video`;
      const mid = await worker.fetch(new Request(url, { headers: { Range: 'bytes=500000-501023' } }), baseEnv, makeCtx());
      assert.equal(mid.status, 206);
      assert.equal(mid.headers.get('content-range'), `bytes 500000-501023/${REAL_VIDEO_SIZE}`);
      assert.equal((await mid.arrayBuffer()).byteLength, 1024);

      const tail = await worker.fetch(new Request(url, { headers: { Range: 'bytes=1687000-1687522' } }), baseEnv, makeCtx());
      assert.equal(tail.status, 206);
      assert.equal(tail.headers.get('content-range'), `bytes 1687000-1687522/${REAL_VIDEO_SIZE}`);
      assert.equal((await tail.arrayBuffer()).byteLength, 523);
    });

    await test('worker (live): unsatisfiable Range returns 416 WITH valid Content-Range bytes */total', async () => {
      const url = `https://social-city.example.workers.dev/api/media/stream/${REAL_VIDEO_FILE_ID}?type=video`;
      const resp = await worker.fetch(new Request(url, { headers: { Range: 'bytes=99999999-' } }), baseEnv, makeCtx());
      assert.equal(resp.status, 416);
      assert.equal(resp.headers.get('content-range'), `bytes */${REAL_VIDEO_SIZE}`);
      assert.equal(resp.headers.get('accept-ranges'), 'bytes');
    });

    await test('worker: unauthenticated /api/media/upload returns 401 JSON', async () => {
      const form = new FormData();
      form.append('file', new Blob(['hello'], { type: 'image/jpeg' }), 'test.jpg');
      const resp = await worker.fetch(
        new Request('https://social-city.example.workers.dev/api/media/upload', { method: 'POST', body: form }),
        baseEnv,
        makeCtx()
      );
      assert.equal(resp.status, 401);
      assert.match(resp.headers.get('content-type') || '', /application\/json/);
    });
  }

  // 5. Multi-part chunked Telegram manifest tests (simulated Telegram Bot API — zero spam to real channel)
  await test('worker (chunked manifest): /api/telegram/status exposes 2 GB chunked upload capability', async () => {
    const resp = await worker.fetch(new Request('https://social-city.example.workers.dev/api/telegram/status'), baseEnv, makeCtx());
    assert.equal(resp.status, 200);
    const json = await resp.json();
    assert.equal(json.chunkedUploadEnabled, true);
    assert.equal(json.chunkPartBytes, 8 * 1024 * 1024);
    assert.equal(json.maxUploadBytes, 2 * 1024 * 1024 * 1024);
  });

  await test('worker (chunked manifest): HEAD, full 200, single-part & cross-boundary 206 Range, tail 206, and 416', async () => {
    const realFetch = globalThis.fetch;
    const part0 = new Uint8Array(1000).map((_, i) => i % 251);
    const part1 = new Uint8Array(1000).map((_, i) => (i + 77) % 251);
    const part2 = new Uint8Array(500).map((_, i) => (i + 153) % 251);
    const fullBytes = new Uint8Array(2500);
    fullBytes.set(part0, 0);
    fullBytes.set(part1, 1000);
    fullBytes.set(part2, 2000);

    const manifestObj = {
      v: 1,
      type: 'chunked-telegram-media',
      uniqueMediaId: 'sc_chunk_test_001',
      mediaType: 'video',
      mimeType: 'video/mp4',
      fileName: 'big_movie.mp4',
      totalSize: 2500,
      chunkSize: 1000,
      parts: [
        { i: 0, fid: 'BQAC_TEST_PART_ZERO_0001', mid: 101, s: 1000 },
        { i: 1, fid: 'BQAC_TEST_PART_ONE__0002', mid: 102, s: 1000 },
        { i: 2, fid: 'BQAC_TEST_PART_TWO__0003', mid: 103, s: 500 },
      ],
    };
    const manifestFid = 'BQAC_TEST_MANIFEST_9999';
    const fileMap = new Map([
      [manifestFid, { path: 'documents/sc_manifest_sc_chunk_test_001.json', data: new TextEncoder().encode(JSON.stringify(manifestObj)) }],
      ['BQAC_TEST_PART_ZERO_0001', { path: 'documents/sc_part_0.bin', data: part0 }],
      ['BQAC_TEST_PART_ONE__0002', { path: 'documents/sc_part_1.bin', data: part1 }],
      ['BQAC_TEST_PART_TWO__0003', { path: 'documents/sc_part_2.bin', data: part2 }],
    ]);

    const fetchedParts = [];
    const mockEnv = { ...baseEnv, TELEGRAM_BOT_TOKEN: '123456:TEST_FAKE_TOKEN_FOR_MOCK_ONLY' };
    globalThis.fetch = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input.url;
      if (urlStr.includes('/getFile')) {
        const body = JSON.parse(init?.body || '{}');
        const entry = fileMap.get(body.file_id);
        if (!entry) return new Response(JSON.stringify({ ok: false, description: 'not found' }), { status: 404 });
        return new Response(JSON.stringify({ ok: true, result: { file_id: body.file_id, file_path: entry.path, file_size: entry.data.byteLength } }), { status: 200 });
      }
      if (urlStr.includes('/file/bot')) {
        const fp = urlStr.split('/file/bot')[1].split('/').slice(1).join('/');
        const hit = [...fileMap.entries()].find(([, v]) => v.path === fp);
        if (!hit) return new Response('not found', { status: 404 });
        const [fid, entry] = hit;
        if (fid !== manifestFid) fetchedParts.push(fid);
        const rangeHeader = init?.headers?.Range || init?.headers?.range || '';
        if (rangeHeader) {
          const m = rangeHeader.match(/bytes=(\d+)-(\d*)/);
          if (m) {
            const s = Number(m[1]);
            const e = m[2] ? Math.min(Number(m[2]), entry.data.byteLength - 1) : entry.data.byteLength - 1;
            const sub = entry.data.subarray(s, e + 1);
            return new Response(sub, {
              status: 206,
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(sub.byteLength),
                'Content-Range': `bytes ${s}-${e}/${entry.data.byteLength}`,
              },
            });
          }
        }
        return new Response(entry.data, {
          status: 200,
          headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(entry.data.byteLength) },
        });
      }
      return realFetch(input, init);
    };

    try {
      const streamUrl = `https://social-city.example.workers.dev/api/media/stream/${manifestFid}?type=video&chunked=1`;

      // HEAD probe
      const headResp = await worker.fetch(new Request(streamUrl, { method: 'HEAD' }), mockEnv, makeCtx());
      assert.equal(headResp.status, 200);
      assert.equal(headResp.headers.get('content-type'), 'video/mp4');
      assert.equal(headResp.headers.get('content-length'), '2500');
      assert.equal(headResp.headers.get('x-media-mode'), 'chunked-manifest');

      // Full GET (all 3 parts stitched byte-for-byte)
      fetchedParts.length = 0;
      const fullResp = await worker.fetch(new Request(streamUrl), mockEnv, makeCtx());
      assert.equal(fullResp.status, 200);
      assert.equal(fullResp.headers.get('content-length'), '2500');
      const gotFull = new Uint8Array(await fullResp.arrayBuffer());
      assert.deepEqual(gotFull, fullBytes);
      assert.deepEqual(fetchedParts, ['BQAC_TEST_PART_ZERO_0001', 'BQAC_TEST_PART_ONE__0002', 'BQAC_TEST_PART_TWO__0003']);

      // Single-part Range (MUST only fetch part 0!)
      fetchedParts.length = 0;
      const r1 = await worker.fetch(new Request(streamUrl, { headers: { Range: 'bytes=200-499' } }), mockEnv, makeCtx());
      assert.equal(r1.status, 206);
      assert.equal(r1.headers.get('content-range'), 'bytes 200-499/2500');
      assert.deepEqual(new Uint8Array(await r1.arrayBuffer()), fullBytes.subarray(200, 500));
      assert.deepEqual(fetchedParts, ['BQAC_TEST_PART_ZERO_0001']);

      // Cross-boundary Range spanning part 0 + part 1
      fetchedParts.length = 0;
      const r2 = await worker.fetch(new Request(streamUrl, { headers: { Range: 'bytes=800-1399' } }), mockEnv, makeCtx());
      assert.equal(r2.status, 206);
      assert.equal(r2.headers.get('content-range'), 'bytes 800-1399/2500');
      assert.deepEqual(new Uint8Array(await r2.arrayBuffer()), fullBytes.subarray(800, 1400));
      assert.deepEqual(fetchedParts, ['BQAC_TEST_PART_ZERO_0001', 'BQAC_TEST_PART_ONE__0002']);

      // Spanning all 3 parts (bytes 500-2199)
      fetchedParts.length = 0;
      const r3 = await worker.fetch(new Request(streamUrl, { headers: { Range: 'bytes=500-2199' } }), mockEnv, makeCtx());
      assert.equal(r3.status, 206);
      assert.equal(r3.headers.get('content-range'), 'bytes 500-2199/2500');
      assert.deepEqual(new Uint8Array(await r3.arrayBuffer()), fullBytes.subarray(500, 2200));
      assert.equal(fetchedParts.length, 3);

      // Tail Range (ONLY fetches part 2!)
      fetchedParts.length = 0;
      const r4 = await worker.fetch(new Request(streamUrl, { headers: { Range: 'bytes=2200-2499' } }), mockEnv, makeCtx());
      assert.equal(r4.status, 206);
      assert.equal(r4.headers.get('content-range'), 'bytes 2200-2499/2500');
      assert.deepEqual(new Uint8Array(await r4.arrayBuffer()), fullBytes.subarray(2200, 2500));
      assert.deepEqual(fetchedParts, ['BQAC_TEST_PART_TWO__0003']);

      // Unsatisfiable Range returns 416 with exact Content-Range
      const r416 = await worker.fetch(new Request(streamUrl, { headers: { Range: 'bytes=9999-' } }), mockEnv, makeCtx());
      assert.equal(r416.status, 416);
      assert.equal(r416.headers.get('content-range'), 'bytes */2500');
    } finally {
      globalThis.fetch = realFetch;
    }
  });
} finally {
  try { fs.unlinkSync(workerBundlePath); } catch {}
  try { fs.unlinkSync(helperBundlePath); } catch {}
}

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
