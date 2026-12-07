/**
 * Validates user-supplied or admin-supplied external URLs to allow only safe http/https schemes
 * and block dangerous URI schemes such as javascript:, data:, vbscript:, or file:.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject any control characters or whitespace inside scheme checks
  const cleaned = trimmed.replace(/[\u0000-\u001F\u007F]/g, '');
  if (!cleaned) return null;

  // Explicitly disallow dangerous schemes before normalization
  if (/^(javascript|data|vbscript|file|blob):/i.test(cleaned)) {
    return null;
  }

  let candidate = cleaned;
  if (!/^https?:\/\//i.test(candidate)) {
    // Allow protocol-relative or bare domain strings only when they have no scheme prefix
    if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
      return null;
    }
    candidate = candidate.startsWith('//') ? `https:${candidate}` : `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.includes(' ')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
