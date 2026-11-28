import { useId, useRef, type ReactNode } from 'react';
import { cn } from '@presentation/lib/cn';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  badge?: number;
  content: ReactNode;
}

interface TabsProps<T extends string> {
  ariaLabel: string;
  value: T;
  onChange: (value: T) => void;
  items: TabItem<T>[];
  className?: string;
}

/**
 * Accessible tabbed interface following the `tabs` modern-web-guidance guide:
 * - Native `<button type="button" role="tab">` elements inside `role="tablist"`.
 * - `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation with roving tabindex.
 * - Selected state styled via `[aria-selected="true"]::after` shape underline.
 * - Panels use `aria-labelledby` (no `aria-controls`) and keep styling inside a child wrapper.
 */
export function Tabs<T extends string>({
  ariaLabel,
  value,
  onChange,
  items,
  className,
}: TabsProps<T>) {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(e: React.KeyboardEvent, idx: number) {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = items.length - 1;
    else return;

    e.preventDefault();
    const target = items[nextIdx];
    onChange(target.id);
    const btn = tabRefs.current[nextIdx];
    btn?.focus();
    btn?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  return (
    <div className={cn('grid gap-4', className)}>
      <div role="tablist" aria-label={ariaLabel} className="mwg-tablist">
        {items.map((item, idx) => {
          const selected = item.id === value;
          const tabId = `${baseId}-tab-${item.id}`;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              id={tabId}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              onKeyDown={(e) => onKeyDown(e, idx)}
              className="inline-flex items-center gap-2 transition-colors hover:text-ink"
            >
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="inline-grid min-w-[18px] place-items-center rounded-full bg-warn-soft px-1.5 py-px text-[11px] font-bold text-warn tnum">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {items.map((item) => {
        const selected = item.id === value;
        const tabId = `${baseId}-tab-${item.id}`;
        return (
          <div
            key={item.id}
            role="tabpanel"
            aria-labelledby={tabId}
            hidden={!selected}
          >
            {selected && <div className="min-w-0">{item.content}</div>}
          </div>
        );
      })}
    </div>
  );
}
