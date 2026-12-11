import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackDismiss } from '@presentation/hooks/useBackDismiss';
import { useBottomSheetDrag } from '@presentation/hooks/useBottomSheetDrag';
import { acquireOverlayLayer } from '@presentation/lib/overlayStack';
import { cn } from '@presentation/lib/cn';

interface ModalShellProps {
  onClose: () => void;
  children: ReactNode;
  size?: 'md' | 'lg';
  labelledBy?: string;
  ariaLabel?: string;
  backDismissActive?: boolean;
  placement?: 'center' | 'right';
}

const FOCUSABLE =
  'a[href],button:not([disabled]):not([hidden]),input:not([disabled]):not([type="hidden"]):not([hidden]),select:not([disabled]):not([hidden]),textarea:not([disabled]):not([hidden]),[tabindex]:not([tabindex="-1"]):not([hidden])';

/**
 * Backdrop + centered dialog with a focus trap, Esc/backdrop close, and stack-safe
 * `inert` management across nested dialogs.
 */
export function ModalShell({
  onClose,
  children,
  size = 'md',
  labelledBy,
  ariaLabel,
  backDismissActive = true,
  placement = 'center',
}: ModalShellProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const pointerDownOnBackdrop = useRef(false);

  useBackDismiss(backDismissActive, onClose);
  useBottomSheetDrag({
    sheetRef: dialogRef,
    backdropRef: layerRef,
    handleRef,
    onDismiss: onClose,
  });

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const releaseLayer = acquireOverlayLayer(layerRef.current);

    const dialog = dialogRef.current;
    const first = dialog?.querySelector<HTMLElement>(FOCUSABLE);
    const focusTimer = window.setTimeout(() => {
      if (first) first.focus();
      else dialog?.focus();
    }, 40);

    return () => {
      window.clearTimeout(focusTimer);
      releaseLayer();
      previouslyFocused?.focus?.();
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.closest('[hidden]'),
    );
    if (!items.length) {
      e.preventDefault();
      dialog.focus();
      return;
    }
    const firstEl = items[0];
    const lastEl = items[items.length - 1];
    const active = document.activeElement;
    if (!dialog.contains(active) || active === dialog) {
      e.preventDefault();
      (e.shiftKey ? lastEl : firstEl).focus();
    } else if (e.shiftKey && active === firstEl) {
      e.preventDefault();
      lastEl.focus();
    } else if (!e.shiftKey && active === lastEl) {
      e.preventDefault();
      firstEl.focus();
    }
  }

  const content = (
    <div
      ref={layerRef}
      className={cn(
        'backdrop-fade-in fixed inset-0 z-[100] grid bg-scrim backdrop-blur-[3px]',
        placement === 'right'
          ? 'items-stretch justify-items-end pl-[var(--sa-left)]'
          : 'place-items-center pt-[calc(1.25rem+var(--sa-top))] pb-[calc(1.25rem+var(--sa-bottom))] pl-[calc(1.25rem+var(--sa-left))] pr-[calc(1.25rem+var(--sa-right))] max-[560px]:items-end max-[560px]:px-0 max-[560px]:pb-0 max-[560px]:pt-[calc(0.75rem+var(--sa-top))]',
      )}
      onPointerDown={(e) => {
        pointerDownOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pointerDownOnBackdrop.current) {
          pointerDownOnBackdrop.current = false;
          onClose();
        }
        pointerDownOnBackdrop.current = false;
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={ariaLabel}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={cn(
          'modal-pop-in max-h-full w-full overflow-auto overscroll-contain bg-app shadow-lg focus:outline-none',
          placement === 'right'
            ? 'max-w-[28rem] border-l border-line pt-[var(--sa-top)] pr-[var(--sa-right)] pb-[var(--sa-bottom)]'
            : cn(
              'rounded-[20px] max-[560px]:max-h-[min(92dvh,100%)] max-[560px]:rounded-b-none max-[560px]:rounded-t-[22px] max-[560px]:pl-[var(--sa-left)] max-[560px]:pr-[var(--sa-right)] max-[560px]:pb-[var(--sa-bottom)]',
              size === 'lg' ? 'max-w-[560px]' : 'max-w-[520px]',
            ),
        )}
      >
        {placement === 'center' && (
          <div
            ref={handleRef}
            data-sheet-handle=""
            aria-hidden="true"
            className="hidden max-[560px]:sticky max-[560px]:top-0 max-[560px]:z-20 max-[560px]:flex max-[560px]:cursor-grab max-[560px]:touch-none max-[560px]:justify-center max-[560px]:bg-app max-[560px]:pb-1.5 max-[560px]:pt-2.5 max-[560px]:active:cursor-grabbing"
          >
            <div className="h-1 w-9 rounded-full bg-line-2" />
          </div>
        )}
        {children}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
