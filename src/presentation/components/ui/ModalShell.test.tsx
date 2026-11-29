import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ModalShell } from './ModalShell';

function mockMobileViewport(isMobile: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === '(max-width: 560px)' ? isMobile : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function dispatchPointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  props: { clientX: number; clientY: number; pointerType?: string; button?: number; pointerId?: number },
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    clientX: { value: props.clientX },
    clientY: { value: props.clientY },
    pointerType: { value: props.pointerType ?? 'mouse' },
    button: { value: props.button ?? 0 },
    pointerId: { value: props.pointerId ?? 1 },
  });
  act(() => {
    target.dispatchEvent(event);
  });
}

describe('ModalShell mobile bottom-sheet drag-to-dismiss', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.useFakeTimers();
    mockMobileViewport(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('translates and dismisses when dragging down past threshold via touch on the handle', () => {
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Test Sheet">
        <div>Sheet body</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /test sheet/i });
    const handle = dialog.querySelector('[data-sheet-handle]') as HTMLElement;
    expect(handle).toBeInTheDocument();

    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    fireEvent.touchStart(handle, { touches: [{ clientX: 100, clientY: 100 }] });
    now = 1050;
    fireEvent.touchMove(handle, { touches: [{ clientX: 100, clientY: 160 }] });

    expect(dialog.style.transform).toBe('translate3d(0, 54px, 0)');

    now = 1350;
    fireEvent.touchMove(handle, { touches: [{ clientX: 100, clientY: 250 }] });

    expect(dialog.style.transform).toBe('translate3d(0, 144px, 0)');

    fireEvent.touchEnd(handle);

    // Dismiss animates out for 180ms before calling onClose
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('snaps back without dismissing when dragged a short distance slowly', () => {
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Test Sheet">
        <div>Sheet body</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /test sheet/i });
    const handle = dialog.querySelector('[data-sheet-handle]') as HTMLElement;

    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);

    fireEvent.touchStart(handle, { touches: [{ clientX: 100, clientY: 100 }] });
    now = 1500;
    fireEvent.touchMove(handle, { touches: [{ clientX: 100, clientY: 140 }] });
    expect(dialog.style.transform).toBe('translate3d(0, 34px, 0)');

    fireEvent.touchEnd(handle);
    expect(dialog.style.transform).toBe('translate3d(0, 0, 0)');

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.style.transform).toBe('');
  });

  it('allows dragging from sheet body when scrollTop is 0, but blocks it when scrolled down', () => {
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Scrollable Sheet">
        <div data-testid="sheet-content">Long content</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /scrollable sheet/i });
    const content = screen.getByTestId('sheet-content');

    // Simulate scrolled sheet body (scrollTop > 0)
    Object.defineProperty(dialog, 'scrollTop', { value: 80, writable: true, configurable: true });

    fireEvent.touchStart(content, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 100, clientY: 260 }] });
    fireEvent.touchEnd(content);

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.style.transform).toBe('');

    // Scroll back to top (scrollTop === 0)
    dialog.scrollTop = 0;

    fireEvent.touchStart(content, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(content, { touches: [{ clientX: 100, clientY: 260 }] });
    expect(dialog.style.transform).toBe('translate3d(0, 154px, 0)');
    fireEvent.touchEnd(content);

    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports mouse pointer dragging on the handle on mobile viewports', () => {
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Pointer Sheet">
        <div>Sheet body</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /pointer sheet/i });
    const handle = dialog.querySelector('[data-sheet-handle]') as HTMLElement;

    dispatchPointer(handle, 'pointerdown', { clientX: 120, clientY: 100, pointerType: 'mouse' });
    dispatchPointer(handle, 'pointermove', { clientX: 120, clientY: 260, pointerType: 'mouse' });
    expect(dialog.style.transform).toBe('translate3d(0, 154px, 0)');
    dispatchPointer(handle, 'pointerup', { clientX: 120, clientY: 260, pointerType: 'mouse' });

    act(() => {
      vi.advanceTimersByTime(180);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not drag or dismiss on desktop viewports', () => {
    mockMobileViewport(false);
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Desktop Dialog">
        <div data-testid="desktop-body">Desktop body</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /desktop dialog/i });
    const handle = dialog.querySelector('[data-sheet-handle]') as HTMLElement;
    const body = screen.getByTestId('desktop-body');

    fireEvent.touchStart(handle, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(handle, { touches: [{ clientX: 100, clientY: 260 }] });
    fireEvent.touchEnd(handle);

    dispatchPointer(handle, 'pointerdown', { clientX: 100, clientY: 100, pointerType: 'mouse' });
    dispatchPointer(handle, 'pointermove', { clientX: 100, clientY: 260, pointerType: 'mouse' });
    dispatchPointer(handle, 'pointerup', { clientX: 100, clientY: 260, pointerType: 'mouse' });

    fireEvent.touchStart(body, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(body, { touches: [{ clientX: 100, clientY: 260 }] });
    fireEvent.touchEnd(body);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(dialog.style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets transform if onClose keeps the modal mounted (dirty form guard)', () => {
    // Keep mounted when onClose is called (e.g. Modal.tsx opens ConfirmModal instead)
    const onClose = vi.fn();
    render(
      <ModalShell onClose={onClose} ariaLabel="Dirty Form Sheet">
        <div>Form content</div>
      </ModalShell>,
    );

    const dialog = screen.getByRole('dialog', { name: /dirty form sheet/i });
    const handle = dialog.querySelector('[data-sheet-handle]') as HTMLElement;

    fireEvent.touchStart(handle, { touches: [{ clientX: 100, clientY: 100 }] });
    fireEvent.touchMove(handle, { touches: [{ clientX: 100, clientY: 260 }] });
    fireEvent.touchEnd(handle);

    act(() => {
      vi.advanceTimersByTime(180);
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.style.transform).toBe('');
  });
});
