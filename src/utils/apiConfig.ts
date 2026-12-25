// Universal API & Media Base URL router so Social City works on ANY host:
// - Full-stack Node host (AI Studio, Cloud Run, Render, Railway, Fly.io, VPS, Docker):
//   Leave VITE_API_BASE_URL empty -> uses same-origin `/api/...`.
// - Split deploy (Frontend on Netlify / Vercel / Cloudflare Pages / GitHub Pages + Backend on Node host):
//   Set VITE_API_BASE_URL="https://your-backend-url.com" -> ALL `/api/...` fetches, XHR uploads,
//   and stored `/api/media/stream/...` video/image/audio elements route cleanly to the backend.

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');

export const API_BASE_URL = RAW_API_BASE;

export function isApiPath(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  if (rawUrl.startsWith('/api/')) return true;
  if (API_BASE_URL && rawUrl.startsWith(`${API_BASE_URL}/api/`)) return true;
  return false;
}

export function isMediaStreamUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  if (rawUrl.startsWith('/api/media/stream/')) return true;
  if (API_BASE_URL && rawUrl.startsWith(`${API_BASE_URL}/api/media/stream/`)) return true;
  return false;
}

export function resolveApiUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  if (rawUrl.startsWith('/api/')) {
    return API_BASE_URL ? `${API_BASE_URL}${rawUrl}` : rawUrl;
  }
  return rawUrl;
}

export function extractMediaStreamFileId(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const match = rawUrl.match(/\/api\/media\/stream\/([A-Za-z0-9_-]{8,256})/);
  return match?.[1] || null;
}

let installed = false;

/**
 * Installs a transparent global `/api/*` router when VITE_API_BASE_URL is configured.
 * Leaves same-origin deployments completely untouched (zero runtime overhead).
 */
export function installGlobalApiRouter(): void {
  if (installed || typeof window === 'undefined' || !API_BASE_URL) return;
  installed = true;

  // 1. Intercept window.fetch for `/api/*`
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return origFetch(resolveApiUrl(input), init);
    }
    if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
      return origFetch(`${API_BASE_URL}${input.pathname}${input.search}`, init);
    }
    if (typeof Request !== 'undefined' && input instanceof Request) {
      try {
        const reqUrl = new URL(input.url);
        if (reqUrl.origin === window.location.origin && reqUrl.pathname.startsWith('/api/')) {
          return origFetch(new Request(`${API_BASE_URL}${reqUrl.pathname}${reqUrl.search}`, input), init);
        }
      } catch {}
    }
    return origFetch(input, init);
  };

  // 2. Intercept XMLHttpRequest.open for direct & chunked uploads
  const origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null
  ) {
    let targetUrl: string | URL = url;
    if (typeof url === 'string' && url.startsWith('/api/')) {
      targetUrl = resolveApiUrl(url);
    } else if (url instanceof URL && url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
      targetUrl = `${API_BASE_URL}${url.pathname}${url.search}`;
    }
    return origXhrOpen.call(this, method, targetUrl as any, async ?? true, username, password);
  };

  // 3. Rewrite DOM media attributes (`src`, `href`, `poster`) pointing to `/api/*`
  const rewriteAttr = (el: Element, attr: 'src' | 'href' | 'poster') => {
    const val = el.getAttribute(attr);
    if (val && val.startsWith('/api/')) {
      el.setAttribute(attr, resolveApiUrl(val));
    }
  };

  const rewriteSubtree = (root: ParentNode) => {
    root.querySelectorAll('img[src^="/api/"], video[src^="/api/"], audio[src^="/api/"], source[src^="/api/"]').forEach((el) => {
      rewriteAttr(el, 'src');
    });
    root.querySelectorAll('video[poster^="/api/"]').forEach((el) => {
      rewriteAttr(el, 'poster');
    });
    root.querySelectorAll('a[href^="/api/"]').forEach((el) => {
      rewriteAttr(el, 'href');
    });
  };

  // Hook property setters so React/imperative DOM assignments rewrite immediately before network request
  const hookProperty = (proto: any, prop: 'src' | 'href' | 'poster') => {
    const desc = Object.getOwnPropertyDescriptor(proto, prop);
    if (!desc?.set || !desc?.get) return;
    Object.defineProperty(proto, prop, {
      configurable: true,
      enumerable: desc.enumerable,
      get() {
        return desc.get!.call(this);
      },
      set(val: any) {
        if (typeof val === 'string' && val.startsWith('/api/')) {
          desc.set!.call(this, resolveApiUrl(val));
          return;
        }
        desc.set!.call(this, val);
      },
    });
  };

  try {
    const origSetAttribute = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
      const lower = String(name || '').toLowerCase();
      if (
        (lower === 'src' || lower === 'href' || lower === 'poster') &&
        typeof value === 'string' &&
        value.startsWith('/api/')
      ) {
        return origSetAttribute.call(this, name, resolveApiUrl(value));
      }
      return origSetAttribute.call(this, name, value);
    };
  } catch {}

  try {
    hookProperty(HTMLImageElement.prototype, 'src');
    hookProperty(HTMLMediaElement.prototype, 'src');
    hookProperty(HTMLSourceElement.prototype, 'src');
    hookProperty(HTMLVideoElement.prototype, 'poster');
    hookProperty(HTMLAnchorElement.prototype, 'href');
  } catch {}

  if (typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.target instanceof Element) {
          const attr = m.attributeName;
          if (attr === 'src' || attr === 'href' || attr === 'poster') {
            rewriteAttr(m.target, attr);
          }
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((node) => {
            if (node instanceof Element) {
              rewriteAttr(node, 'src');
              rewriteAttr(node, 'href');
              rewriteAttr(node, 'poster');
              rewriteSubtree(node);
            }
          });
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'href', 'poster'],
    });
  }
}
