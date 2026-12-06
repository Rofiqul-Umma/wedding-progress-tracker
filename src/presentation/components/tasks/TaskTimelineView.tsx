import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { groupTasksForTimeline, type TaskTimelineBucketKey } from '@domain/services/schedule';
import type { TaskStage } from '@domain/value-objects/taskStage';
import { Card } from '@presentation/components/ui/Card';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { cn } from '@presentation/lib/cn';
import { TaskRow } from './TaskRow';

interface TaskTimelineViewProps {
  tasks: readonly Task[];
  compact?: boolean;
  dense?: boolean;
  onToggle: (task: Task) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, stage: TaskStage) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

const BUCKET_DOT: Record<TaskTimelineBucketKey, string> = {
  overdue: 'bg-bad',
  today: 'bg-warn',
  soon: 'bg-warn',
  upcoming: 'bg-info',
  unscheduled: 'bg-faint',
  done: 'bg-ok',
};

export function TaskTimelineView({
  tasks,
  compact,
  dense,
  onToggle,
  onOpen,
  onMove,
  onEdit,
  onDelete,
}: TaskTimelineViewProps) {
  const { t } = useTranslation();

  if (tasks.length === 0) {
    return <EmptyRow>{t('tasks.noFilter')}</EmptyRow>;
  }

  const groups = groupTasksForTimeline(tasks);

  return (
    <div className="grid gap-4">
      {groups.map((group) => (
        <div key={group.key} className="grid gap-2">
          <div className="flex items-center gap-2 px-1">
            <span
              aria-hidden="true"
              className={cn('h-2.5 w-2.5 rounded-full', BUCKET_DOT[group.key])}
            />
            <h3 className="text-[13px] font-bold tracking-tight text-ink-2">
              {t(`tasks.timeline.${group.key}`)}
            </h3>
            <span className="rounded-md bg-panel px-1.5 py-0.5 text-[11px] font-bold text-muted tnum">
              {group.tasks.length}
            </span>
          </div>
          <Card className={cn('task-list', dense && 'task-list-dense')}>
            <div className={cn('task-list-grid', dense && 'task-list-grid-dense')}>
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  compact={compact}
                  dense={dense}
                  onToggle={() => onToggle(task)}
                  onOpen={() => onOpen(task.id)}
                  onMove={(stage) => onMove(task.id, stage)}
                  onEdit={() => onEdit(task)}
                  onDelete={() => onDelete(task.id)}
                />
              ))}
            </div>
          </Card>
        </div>
      ))}
    </div>
  );
}
