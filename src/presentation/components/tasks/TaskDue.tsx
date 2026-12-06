import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { daysUntil } from '@domain/services/schedule';
import { Icon } from '@presentation/components/ui/Icon';
import { useFormat } from '@presentation/hooks/useFormat';
import { cn } from '@presentation/lib/cn';

const SHORT_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };

export function TaskDue({ task, compact }: { task: Task; compact?: boolean }) {
  const { t } = useTranslation();
  const { date } = useFormat();
  const dueIn = daysUntil(task.due);
  const overdue = dueIn !== null && dueIn < 0;
  const dateLabel = dueIn === null ? t('tasks.noDate') : date(task.due, SHORT_DATE);
  if (compact) {
    return (
      <span className="min-w-0 text-xs text-muted wrap-anywhere">
        {dueIn === 0 && !task.done ? t('tasks.today') : dateLabel}
        {overdue && !task.done && (
          <span className="ms-1 font-semibold text-bad">{t('tasks.filterOverdue')}</span>
        )}
      </span>
    );
  }

  let urgency: string | undefined;
  if (!task.done && dueIn !== null && dueIn <= 14) {
    if (dueIn < 0) urgency = t('tasks.overdueShort', { count: -dueIn });
    else urgency = dueIn === 0 ? t('tasks.today') : t('tasks.inDays', { count: dueIn });
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <Icon name="event_note" size={15} />
        {dateLabel}
      </span>
      {urgency && (
        <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-bold', overdue ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn')}>
          {urgency}
        </span>
      )}
    </div>
  );
}
