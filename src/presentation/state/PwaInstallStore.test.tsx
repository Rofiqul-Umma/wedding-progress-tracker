import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  PwaInstallProvider,
  usePwaInstall,
  type BeforeInstallPromptEvent,
} from './PwaInstallStore';

function createInstallEvent(
  outcome: 'accepted' | 'dismissed' = 'accepted',
): BeforeInstallPromptEvent & { prompt: ReturnType<typeof vi.fn> } {
  const event = new Event('beforeinstallprompt', {
    cancelable: true,
  }) as BeforeInstallPromptEvent & { prompt: ReturnType<typeof vi.fn> };
  const prompt = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(event, 'platforms', { value: ['web'] });
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome, platform: 'web' }),
  });
  return event;
}

describe('PwaInstallStore', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('defaults to unavailable and not installed when no install prompt has fired', () => {
    const { result } = renderHook(() => usePwaInstall(), {
      wrapper: PwaInstallProvider,
    });

    expect(result.current.canInstall).toBe(false);
    expect(result.current.installed).toBe(false);
    expect(result.current.prompting).toBe(false);
  });

  it('captures beforeinstallprompt and marks installed when accepted', async () => {
    const { result } = renderHook(() => usePwaInstall(), {
      wrapper: PwaInstallProvider,
    });

    const installEvent = createInstallEvent('accepted');
    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(installEvent.defaultPrevented).toBe(true);
    expect(result.current.canInstall).toBe(true);

    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.install();
    });

    expect(installEvent.prompt).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('accepted');
    expect(result.current.installed).toBe(true);
    expect(result.current.canInstall).toBe(false);
    expect(result.current.prompting).toBe(false);
  });

  it('clears deferred prompt without marking installed when dismissed', async () => {
    const { result } = renderHook(() => usePwaInstall(), {
      wrapper: PwaInstallProvider,
    });

    const installEvent = createInstallEvent('dismissed');
    act(() => {
      window.dispatchEvent(installEvent);
    });

    expect(result.current.canInstall).toBe(true);

    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.install();
    });

    expect(outcome).toBe('dismissed');
    expect(result.current.installed).toBe(false);
    expect(result.current.canInstall).toBe(false);
  });

  it('marks installed on appinstalled event', () => {
    const { result } = renderHook(() => usePwaInstall(), {
      wrapper: PwaInstallProvider,
    });

    const installEvent = createInstallEvent('accepted');
    act(() => {
      window.dispatchEvent(installEvent);
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.installed).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });

  it('detects standalone display mode on mount', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(display-mode: standalone)',
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    const { result } = renderHook(() => usePwaInstall(), {
      wrapper: PwaInstallProvider,
    });

    expect(result.current.installed).toBe(true);
    expect(result.current.canInstall).toBe(false);
  });
});
