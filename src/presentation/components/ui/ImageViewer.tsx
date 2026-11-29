import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { useUi } from '@presentation/state/UiStore';
import { useBackDismiss } from '@presentation/hooks/useBackDismiss';
import { acquireOverlayLayer } from '@presentation/lib/overlayStack';
import { dataUrlToBlob } from '@presentation/lib/dataUrl';
import { downloadBlob } from '@presentation/lib/download';

export function ImageViewer() {
  const { image, closeImage } = useUi();
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Above the early return: the viewer opens on top of the preview dialog, so
  // its entry must sit on top of the preview's too.
  useBackDismiss(!!image, closeImage);

  useEffect(() => {
    if (!image) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const releaseLayer = acquireOverlayLayer(dialogRef.current);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeImage();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      releaseLayer();
      previouslyFocused?.focus?.();
    };
  }, [image, closeImage]);

  if (!image) return null;

  const save = () => {
    const blob = dataUrlToBlob(image.src);
    if (blob) downloadBlob(blob, `${image.alt || 'image'}.jpg`, blob.type);
  };

  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const buttons = Array.from(
      dialogRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    );
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (!dialogRef.current.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={image.alt}
      tabIndex={-1}
      onKeyDown={trapTab}
      className="backdrop-fade-in fixed inset-0 z-[110] grid place-items-center bg-scrim-strong backdrop-blur-[3px] pt-[calc(4.5rem+var(--sa-top))] pb-[calc(1.25rem+var(--sa-bottom))] pl-[calc(1.25rem+var(--sa-left))] pr-[calc(1.25rem+var(--sa-right))] focus:outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeImage();
      }}
    >
      <img
        src={image.src}
        alt={image.alt}
        className="image-pop-in max-h-full max-w-full rounded-[14px] object-contain shadow-lg"
      />
      {/* Offset from the notch and the rounded corner so the controls stay
          tappable on a curved-edge phone. */}
      <div className="absolute right-[calc(1.25rem+var(--sa-right))] top-[calc(1.25rem+var(--sa-top))] flex gap-2">
        <button
          type="button"
          onClick={save}
          title={t('account.download')}
          aria-label={t('account.download')}
          className="grid h-10 w-10 place-items-center rounded-full bg-app/90 text-ink transition-colors hover:bg-app"
        >
          <Icon name="download" size={20} />
        </button>
        <button
          ref={closeRef}
          type="button"
          onClick={closeImage}
          title={t('common.close')}
          aria-label={t('common.close')}
          className="grid h-10 w-10 place-items-center rounded-full bg-app/90 text-ink transition-colors hover:bg-app"
        >
          <Icon name="close" size={20} />
        </button>
      </div>
    </div>
  );
}
