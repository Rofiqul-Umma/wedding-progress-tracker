import { useEffect, useRef, type RefObject } from 'react';

export interface UseBottomSheetDragOptions {
  sheetRef: RefObject<HTMLElement | null>;
  backdropRef: RefObject<HTMLElement | null>;
  handleRef: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  maxViewportWidth?: number;
}

const DRAG_SLOP_PX = 6;
const DISMISS_DISTANCE_PX = 120;
const DISMISS_FLICK_MIN_PX = 24;
const DISMISS_VELOCITY_PX_PER_MS = 0.45;
const DISMISS_ANIM_MS = 180;
const SNAP_BACK_ANIM_MS = 240;
const DEFAULT_SHEET_HEIGHT_PX = 400;

function hasScrolledAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof Element ? target : null;
  while (node) {
    if (node.scrollTop > 0) return true;
    if (node === boundary) break;
    node = node.parentElement;
  }
  return false;
}

function isInteractiveDragBlocker(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('input[type="range"]') !== null;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Enables native-feeling mobile drag-to-dismiss on bottom-sheet dialogs:
 * - Touch dragging from the handle or from anywhere inside the sheet when `scrollTop === 0`.
 * - Mouse/pen dragging from the handle (non-touch pointers).
 * - Velocity-aware dismiss or smooth spring snap-back without React re-renders per frame.
 */
export function useBottomSheetDrag({
  sheetRef,
  backdropRef,
  handleRef,
  onDismiss,
  maxViewportWidth = 560,
}: UseBottomSheetDragOptions): void {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;

    const handle = handleRef.current;
    let animTimer: number | null = null;
    let isClosing = false;

    const isMobileSheet = (): boolean => {
      if (typeof window === 'undefined') return false;
      if (typeof window.matchMedia === 'function') {
        return window.matchMedia(`(max-width: ${maxViewportWidth}px)`).matches;
      }
      return window.innerWidth <= maxViewportWidth;
    };

    const cancelAnimTimer = () => {
      if (animTimer !== null) {
        window.clearTimeout(animTimer);
        animTimer = null;
      }
    };

    const clearStyles = () => {
      const backdrop = backdropRef.current;
      sheet.style.transition = '';
      sheet.style.transform = '';
      sheet.style.willChange = '';
      sheet.style.animation = '';
      if (backdrop) {
        backdrop.style.transition = '';
        backdrop.style.opacity = '';
        backdrop.style.animation = '';
      }
    };

    const beginDragStyles = () => {
      cancelAnimTimer();
      const backdrop = backdropRef.current;
      sheet.style.animation = 'none';
      sheet.style.transition = 'none';
      sheet.style.willChange = 'transform';
      if (backdrop) {
        backdrop.style.animation = 'none';
        backdrop.style.transition = 'none';
      }
    };

    const getSheetHeight = (): number => sheet.getBoundingClientRect().height || DEFAULT_SHEET_HEIGHT_PX;

    const applyDragOffset = (offset: number, sheetHeight: number) => {
      sheet.style.transform = `translate3d(0, ${offset}px, 0)`;
      const backdrop = backdropRef.current;
      if (backdrop) {
        const progress = Math.min(offset / sheetHeight, 1);
        backdrop.style.opacity = String(Math.max(0.2, 1 - progress * 0.8));
      }
    };

    const snapBack = () => {
      cancelAnimTimer();
      const backdrop = backdropRef.current;
      sheet.style.transition = `transform ${SNAP_BACK_ANIM_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      sheet.style.transform = 'translate3d(0, 0, 0)';
      if (backdrop) {
        backdrop.style.transition = `opacity ${SNAP_BACK_ANIM_MS}ms ease-out`;
        backdrop.style.opacity = '1';
      }
      animTimer = window.setTimeout(() => {
        animTimer = null;
        clearStyles();
      }, SNAP_BACK_ANIM_MS);
    };

    const dismiss = () => {
      cancelAnimTimer();
      if (prefersReducedMotion()) {
        clearStyles();
        onDismissRef.current();
        return;
      }
      isClosing = true;
      const backdrop = backdropRef.current;
      sheet.style.transition = `transform ${DISMISS_ANIM_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      if (backdrop) {
        backdrop.style.transition = `opacity ${DISMISS_ANIM_MS}ms ease-out`;
        backdrop.style.opacity = '0';
      }
      animTimer = window.setTimeout(() => {
        animTimer = null;
        isClosing = false;
        onDismissRef.current();
        clearStyles();
      }, DISMISS_ANIM_MS);
    };

    const shouldDismiss = (offset: number, velocityY: number, sheetHeight: number): boolean => {
      const distanceThreshold = Math.min(DISMISS_DISTANCE_PX, sheetHeight * 0.3);
      return (
        offset >= distanceThreshold ||
        (offset >= DISMISS_FLICK_MIN_PX && velocityY >= DISMISS_VELOCITY_PX_PER_MS)
      );
    };

    // Shared gesture state (one active gesture at a time: touch or non-touch pointer).
    let active = false;
    let dragging = false;
    let fromHandle = false;
    let startX = 0;
    let startY = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityY = 0;
    let currentOffset = 0;
    let activePointerId: number | null = null;

    const resetGesture = () => {
      active = false;
      dragging = false;
      fromHandle = false;
      velocityY = 0;
      currentOffset = 0;
      activePointerId = null;
    };

    const startGesture = (x: number, y: number, target: EventTarget | null, handleHit: boolean) => {
      active = true;
      dragging = false;
      fromHandle = handleHit;
      startX = x;
      startY = y;
      lastY = y;
      lastTime = performance.now();
      velocityY = 0;
      currentOffset = 0;
      void target;
    };

    const updateVelocity = (y: number, now: number) => {
      const dt = now - lastTime;
      if (dt > 0) {
        const instant = (y - lastY) / dt;
        velocityY = velocityY * 0.6 + instant * 0.4;
      }
      lastY = y;
      lastTime = now;
    };

    const finishGesture = (cancelled: boolean) => {
      const wasDragging = dragging;
      const offset = currentOffset;
      const vel = velocityY;
      resetGesture();
      if (!wasDragging) return;

      const sheetHeight = getSheetHeight();
      if (!cancelled && shouldDismiss(offset, vel, sheetHeight)) {
        dismiss();
      } else {
        snapBack();
      }
    };

    // --- Touch events on the sheet ---
    const onTouchStart = (e: TouchEvent) => {
      if (!isMobileSheet() || e.touches.length !== 1 || isClosing) return;
      const target = e.target;
      const handleHit = Boolean(handle && target instanceof Node && handle.contains(target));
      if (!handleHit && (hasScrolledAncestor(target, sheet) || isInteractiveDragBlocker(target))) {
        return;
      }
      const touch = e.touches[0];
      startGesture(touch.clientX, touch.clientY, target, handleHit);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;

      if (!dragging) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= DRAG_SLOP_PX) {
          resetGesture();
          return;
        }
        if (dy < 0 && !fromHandle) {
          resetGesture();
          return;
        }
        if (dy >= DRAG_SLOP_PX) {
          if (!fromHandle && hasScrolledAncestor(e.target, sheet)) {
            resetGesture();
            return;
          }
          dragging = true;
          beginDragStyles();
        } else {
          return;
        }
      }

      if (e.cancelable) e.preventDefault();
      updateVelocity(touch.clientY, performance.now());
      currentOffset = Math.max(0, dy - DRAG_SLOP_PX);
      applyDragOffset(currentOffset, getSheetHeight());
    };

    const onTouchEnd = () => {
      if (!active) return;
      finishGesture(false);
    };

    const onTouchCancel = () => {
      if (!active) return;
      finishGesture(true);
    };

    sheet.addEventListener('touchstart', onTouchStart, { passive: true });
    sheet.addEventListener('touchmove', onTouchMove, { passive: false });
    sheet.addEventListener('touchend', onTouchEnd, { passive: true });
    sheet.addEventListener('touchcancel', onTouchCancel, { passive: true });

    // --- Non-touch pointer events on the handle (mouse / pen) ---
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.button !== 0 || !isMobileSheet() || isClosing) return;
      activePointerId = e.pointerId;
      startGesture(e.clientX, e.clientY, e.target, true);
      try {
        handle?.setPointerCapture?.(e.pointerId);
      } catch {
        // Synthetic events in tests may lack an active pointer id.
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !active || activePointerId !== e.pointerId) return;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (dy >= DRAG_SLOP_PX) {
          dragging = true;
          beginDragStyles();
        } else {
          return;
        }
      }
      updateVelocity(e.clientY, performance.now());
      currentOffset = Math.max(0, dy - DRAG_SLOP_PX);
      applyDragOffset(currentOffset, getSheetHeight());
    };

    const releaseCapture = (pointerId: number) => {
      try {
        handle?.releasePointerCapture?.(pointerId);
      } catch {
        // Ignore if not captured.
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !active || activePointerId !== e.pointerId) return;
      releaseCapture(e.pointerId);
      finishGesture(false);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !active || activePointerId !== e.pointerId) return;
      releaseCapture(e.pointerId);
      finishGesture(true);
    };

    if (handle) {
      handle.addEventListener('pointerdown', onPointerDown);
      handle.addEventListener('pointermove', onPointerMove);
      handle.addEventListener('pointerup', onPointerUp);
      handle.addEventListener('pointercancel', onPointerCancel);
    }

    return () => {
      cancelAnimTimer();
      clearStyles();
      sheet.removeEventListener('touchstart', onTouchStart);
      sheet.removeEventListener('touchmove', onTouchMove);
      sheet.removeEventListener('touchend', onTouchEnd);
      sheet.removeEventListener('touchcancel', onTouchCancel);
      if (handle) {
        handle.removeEventListener('pointerdown', onPointerDown);
        handle.removeEventListener('pointermove', onPointerMove);
        handle.removeEventListener('pointerup', onPointerUp);
        handle.removeEventListener('pointercancel', onPointerCancel);
      }
    };
  }, [backdropRef, handleRef, maxViewportWidth, sheetRef]);
}
