# Social City — Full-Stack Production Dockerfile (works on Cloud Run, Render, Railway, Fly.io, VPS, Coolify)
FROM node:22-slim

# Install ffmpeg for fast video transcoding / H.264 MP4 optimization & thumbnails
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first for faster layer caching
COPY package*.json ./
RUN npm ci

# Copy application source
COPY . .

# Build frontend (`dist/`) and bundled backend (`dist-server/server.mjs`)
RUN npm run build && npm run build:server

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data

RUN mkdir -p /data

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist-server/server.mjs"]
