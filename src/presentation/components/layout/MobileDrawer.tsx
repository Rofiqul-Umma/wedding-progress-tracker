import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { SidebarContent } from './Sidebar';
import { useUi } from '@presentation/state/UiStore';
import { useBackDismiss } from '@presentation/hooks/useBackDismiss';
import { acquireOverlayLayer } from '@presentation/lib/overlayStack';

const FOCUSABLE = 'a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Slide-in navigation drawer for narrow viewports (replaces the old bottom bar).
 * Opened from the Topbar hamburger; closes on selection, backdrop click, or Esc.
 */
export function MobileDrawer() {
  const { t } = useTranslation();
  const { navOpen, closeNav } = useUi();
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useBackDismiss(navOpen, closeNav);

  useEffect(() => {
    if (!navOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const releaseLayer = acquireOverlayLayer(backdropRef.current);
    const first = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    const timer = window.setTimeout(() => first?.focus(), 40);
    return () => {
      window.clearTimeout(timer);
      releaseLayer();
      previouslyFocused?.focus?.();
    };
  }, [navOpen]);

  if (!navOpen) return null;

  return (
    <div
      ref={backdropRef}
      className="backdrop-fade-in fixed inset-0 z-[95] hidden bg-scrim backdrop-blur-[3px] max-[860px]:flex print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeNav();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          closeNav();
          return;
        }
        if (e.key !== 'Tab' || !panelRef.current) return;
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (!items.length) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (!panelRef.current.contains(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? lastEl : firstEl).focus();
        } else if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }}
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('nav.menu')}
        className="drawer-in flex h-full w-[264px] max-w-[82vw] flex-col overflow-y-auto bg-app shadow-lg pl-[var(--sa-left)] pt-[var(--sa-top)] pb-[var(--sa-bottom)]"
      >
        <SidebarContent onNavigate={closeNav} />
      </div>
    </div>
  );
}
