/**
 * Validate that an external URL is safe to render in an <a href="..."> tag.
 * Allows only `http:` and `https:` protocols to prevent XSS (e.g. `javascript:`, `data:`).
 * Returns the normalized URL string, or null if invalid or unsafe.
 */
export function safeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    // If it has a scheme (e.g., "javascript:", "file:", "data:", "http:"), parse directly
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    const target = hasScheme ? trimmed : `https://${trimmed}`;
    const parsed = new URL(target);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}
