import { useTranslation } from 'react-i18next';
import { taskChecklistProgress } from '@domain/services/noteFormat';
import { cn } from '@presentation/lib/cn';

interface TaskChecklistBarProps {
  description?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Displays inline checklist completion (`Progress ... 50%`) when a task's
 * description contains `- [ ]` / `- [x]` items; renders nothing otherwise.
 */
export function TaskChecklistBar({
  description,
  compact = false,
  className,
}: TaskChecklistBarProps) {
  const { t } = useTranslation();
  const progress = taskChecklistProgress(description);
  if (!progress) return null;

  const { done, total, pct } = progress;
  const complete = done === total;

  if (compact) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md bg-panel px-1.5 py-0.5 text-[11px] font-semibold text-muted tnum',
          complete && 'bg-ok-soft text-ok',
          className,
        )}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t('tasks.progress.checklistAria', { done, total })}
      >
        <span className="h-1.5 w-10 overflow-hidden rounded-full bg-line-2">
          <span
            className={cn('block h-full rounded-full transition-[width] duration-200', complete ? 'bg-ok' : 'bg-ink')}
            style={{ width: `${pct}%` }}
          />
        </span>
        <span>
          {done}/{total}
        </span>
      </span>
    );
  }

  return (
    <div className={cn('grid gap-1.5', className)}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
        <span className="text-muted">{t('tasks.progress.label')}</span>
        <span className={cn('tnum', complete ? 'text-ok' : 'text-ink-2')}>
          {done}/{total} · {pct}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t('tasks.progress.checklistAria', { done, total })}
        className="h-1.5 w-full overflow-hidden rounded-full bg-line"
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-200', complete ? 'bg-ok' : 'bg-ink')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
