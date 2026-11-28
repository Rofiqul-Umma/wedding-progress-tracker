export interface ShareOptions {
  roomId: string;
  title?: string;
  text?: string;
}

export interface ShareResult {
  ok: boolean;
  method: 'share' | 'clipboard' | 'manual';
  url: string;
}

export function buildRoomUrl(roomId: string, baseUrl?: string): string {
  const base = baseUrl || (typeof window !== 'undefined' ? window.location.href : 'http://localhost');
  const url = new URL(base);
  url.searchParams.set('room', roomId);
  return url.toString();
}

export async function copyRoomLink(roomId: string): Promise<ShareResult> {
  const url = buildRoomUrl(roomId);
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(url);
      return { ok: true, method: 'clipboard', url };
    } catch {
      // Fall through to manual copy when clipboard write fails
    }
  }
  return { ok: false, method: 'manual', url };
}

export async function shareOrCopyRoomLink(options: ShareOptions): Promise<ShareResult> {
  const url = buildRoomUrl(options.roomId);
  const title = options.title || 'Evermore — Wedding Plan';
  const text = options.text || 'Join our wedding plan on Evermore to plan together in real time';

  // 1. Try Web Share API if supported
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return { ok: true, method: 'share', url };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { ok: false, method: 'share', url };
      }
      // Fall through to clipboard if share threw another error
    }
  }

  // 2. Try Clipboard API or manual fallback
  return copyRoomLink(options.roomId);
}
