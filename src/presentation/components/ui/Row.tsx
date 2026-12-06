import type { MouseEvent, ReactNode } from 'react';
import { cn } from '@presentation/lib/cn';

// 560px is the app-wide compact breakpoint (dashboard cards, stat strip, filter
// bars), so rows switch at the same width rather than 40px later.
const BASE =
  'group flex items-center gap-[13px] border-t border-line px-[18px] py-[13px] max-[560px]:gap-2.5 max-[560px]:px-3.5 max-[560px]:py-2.5';

/** Interactive controls inside a row that should NOT trigger the row's activation. */
const INTERACTIVE = 'a,button,input,select,textarea,label,details';

/** A list row: flex layout, top divider, and a `group` for hover-reveal actions. */
export function Row({
  children,
  className,
  onActivate,
  activateLabel,
  activateId,
}: {
  children: ReactNode;
  className?: string;
  /** When set, clicking the row (outside its own controls) opens a preview. */
  onActivate?: () => void;
  activateLabel?: string;
  activateId?: string;
}) {
  if (!onActivate) {
    return <div className={cn(BASE, className)}>{children}</div>;
  }

  const handleContainerClick = (e: MouseEvent<HTMLDivElement>) => {
    // Support jsdom/synthetic clicks on non-interactive row text without double-firing
    // when clicking the overlay button or sibling row controls.
    if ((e.target as HTMLElement).closest(`${INTERACTIVE},[data-row-overlay]`)) return;
    onActivate();
  };

  return (
    <div
      data-row-interactive=""
      onClick={handleContainerClick}
      className={cn(BASE, 'relative cursor-pointer transition-colors hover:bg-panel/60', className)}
    >
      <button
        id={activateId}
        type="button"
        data-row-overlay=""
        aria-label={activateLabel}
        onClick={onActivate}
        className="absolute inset-0 z-0 rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
      />
      {children}
    </div>
  );
}
