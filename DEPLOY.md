# Social City — যেকোনো জায়গায় পাবলিশ করার গাইড (Universal Deploy Guide)

কেন শুধু Netlify-এর স্ট্যাটিক সার্ভারে Telegram ও ভিডিও কাজ করে না?
- Netlify / Vercel (static) / Cloudflare Pages / GitHub Pages শুধু ফ্রন্টএন্ড (`dist/`) চালায় — এগুলোতে Express ব্যাকএন্ড (`server.ts`) চলে না।
- ফলে `/api/media/stream/...`, আপলোড, প্রাইভেট ভিডিও, ডিলিট ও APK ডাউনলোড কাজ করে না।

এখন প্রজেক্টটি **তিনভাবেই যেকোনো জায়গায়** ১০০% কাজ করবে:

---

## অপশন ০: Cloudflare Workers (এক ক্লিকে ফ্রন্টএন্ড + Telegram ব্যাকএন্ড!)
`worker.ts` এবং `wrangler.jsonc` ইতিমধ্যেই যুক্ত করা আছে — আলাদা Render/Railway সার্ভার লাগবে না।
- Build command: `bun run build`
- Deploy command: `npx wrangler deploy`
- Cloudflare Dashboard → Workers & Pages → `social-city` → **Settings → Variables and Secrets** → Secret হিসেবে যুক্ত করুন:
  - `TELEGRAM_BOT_TOKEN` = আপনার BotFather টোকেন (`@aissocialcitybot`)
- বাকি সব কনফিগ (`TELEGRAM_CHANNEL_ID`, `TELEGRAM_API_BASE_URL`, `FIREBASE_PROJECT_ID`) `wrangler.jsonc`-এ আগে থেকেই সেট করা আছে।

---

## অপশন ১ (সবচেয়ে সহজ ও রেকমেন্ডেড): Full-Stack এক জায়গায় হোস্ট করুন
একই সার্ভারে ফ্রন্টএন্ড + ব্যাকএন্ড + Telegram + `ffmpeg` ভিডিও অপ্টিমাইজেশন চলবে। আলাদা `VITE_API_BASE_URL` লাগবে না।

সাপোর্টেড প্ল্যাটফর্ম: **Render**, **Railway**, **Google Cloud Run**, **Fly.io**, **VPS / Coolify / যেকোনো Docker হোস্ট**

প্রয়োজনীয় Environment Variables (সবগুলো Secrets-এ বসান):
- `TELEGRAM_BOT_TOKEN` = আপনার BotFather টোকেন
- `TELEGRAM_CHANNEL_ID` = `-1006045397288`
- `TELEGRAM_API_BASE_URL` = `https://api.telegram.org`
- `FIREBASE_PROJECT_ID` = `photo-a2213`
- `SESSION_SECRET` = যেকোনো র‍্যান্ডম ৩২+ অক্ষরের স্ট্রিং
- `VIDEO_ACCESS_SECRET` = যেকোনো র‍্যান্ডম ৩২+ অক্ষরের স্ট্রিং
- `DATA_DIR` = `/data` (Persistent disk মাউন্ট থাকলে) অথবা `/tmp`

হেলথ চেক URL: `/api/health`

কমান্ড (Docker ছাড়া সাধারণ Node.js হোস্টে):
```bash
npm ci
npm run build
npm run build:server
npm run start:prod
```
(Node 22+ হলে সরাসরি `npm start`-ও চলবে।)

---

## অপশন ২: ফ্রন্টএন্ড Netlify / Vercel / Cloudflare Pages-এ + ব্যাকএন্ড Render / Railway / Cloud Run-এ
1. প্রথমে ব্যাকএন্ড (`server.ts`) **Render / Railway / Cloud Run**-এ ডিপ্লয় করুন (`render.yaml` / `railway.json` / `Dockerfile` ইতিমধ্যেই যুক্ত আছে) এবং তার URL কপি করুন (যেমন: `https://social-city-api.onrender.com`)।
2. আপনার Netlify / Vercel / Cloudflare Pages-এর Environment Variables-এ যুক্ত করুন:
   - `VITE_API_BASE_URL` = `https://social-city-api.onrender.com` (শেষে `/` ছাড়া)
3. সাইটটি আবার Rebuild/Deploy করুন।
   - আমাদের গ্লোবাল রাউটার (`src/utils/apiConfig.ts`) স্বয়ংক্রিয়ভাবে সব `/api/*` রিকোয়েস্ট, আপলোড, এবং আগে থেকে আপলোড করা সব ভিডিও/ছবি/অডিও স্ট্রিম ব্যাকএন্ড URL-এ পাঠিয়ে দেবে।
   - ব্যাকএন্ডে CORS ও `Cross-Origin-Resource-Policy: cross-origin` ইতিমধ্যেই চালু আছে, তাই যেকোনো ডোমেইন থেকেই ভিডিও প্লে ও সিকিং (Range) কাজ করবে।

---

## পাবলিশ করার পর শেষ ১টি কাজ (Firebase)
1. Firebase Console (`photo-a2213`) → **Authentication → Settings → Authorized domains**-এ আপনার পাবলিশ করা ডোমেইনটি যোগ করুন (না হলে লগইন কাজ করবে না)।
2. নতুন `firestore.rules` ফাইলটি Firebase Console → Firestore Database → Rules-এ Publish করুন।
