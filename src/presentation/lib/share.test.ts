import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildRoomUrl, shareOrCopyRoomLink } from './share';

describe('share utils', () => {
  const originalNavigator = globalThis.navigator;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    });
  });

  it('builds canonical room url', () => {
    const url = buildRoomUrl('test-room-123', 'https://example.com/planner?tab=budget');
    expect(url).toBe('https://example.com/planner?tab=budget&room=test-room-123');
  });

  it('uses Web Share API when available', async () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        share: shareMock,
        clipboard: { writeText: vi.fn() },
      },
      configurable: true,
      writable: true,
    });

    const res = await shareOrCopyRoomLink({ roomId: 'xyz' });
    expect(res.ok).toBe(true);
    expect(res.method).toBe('share');
    expect(shareMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining('room=xyz'),
      }),
    );
  });

  it('handles AbortError gracefully without failing with clipboard', async () => {
    const abortError = new Error('Abort');
    abortError.name = 'AbortError';
    const shareMock = vi.fn().mockRejectedValue(abortError);
    const writeTextMock = vi.fn();

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        share: shareMock,
        clipboard: { writeText: writeTextMock },
      },
      configurable: true,
      writable: true,
    });

    const res = await shareOrCopyRoomLink({ roomId: 'xyz' });
    expect(res.ok).toBe(false);
    expect(res.method).toBe('share');
    expect(writeTextMock).not.toHaveBeenCalled();
  });

  it('falls back to clipboard writeText if Web Share is unavailable', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: { writeText: writeTextMock },
      },
      configurable: true,
      writable: true,
    });

    const res = await shareOrCopyRoomLink({ roomId: 'xyz' });
    expect(res.ok).toBe(true);
    expect(res.method).toBe('clipboard');
    expect(writeTextMock).toHaveBeenCalledWith(expect.stringContaining('room=xyz'));
  });

  it('returns manual fallback if both share and clipboard fail', async () => {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        clipboard: {
          writeText: vi.fn().mockRejectedValue(new Error('Permission denied')),
        },
      },
      configurable: true,
      writable: true,
    });

    const res = await shareOrCopyRoomLink({ roomId: 'xyz' });
    expect(res.ok).toBe(false);
    expect(res.method).toBe('manual');
    expect(res.url).toContain('room=xyz');
  });
});
