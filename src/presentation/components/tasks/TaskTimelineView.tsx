import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { groupTasksForTimeline, type TaskTimelineBucketKey } from '@domain/services/schedule';
import { itemIcon } from '@domain/value-objects/icons';
import { categoryColor } from '@domain/value-objects/status';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Card } from '@presentation/components/ui/Card';
import { Check } from '@presentation/components/ui/Check';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { Row } from '@presentation/components/ui/Row';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { cn, tint } from '@presentation/lib/cn';
import { TaskActions } from './TaskActions';
import { TaskChecklistBar } from './TaskChecklistBar';
import { TaskDue } from './TaskDue';
import { TaskStatusControl } from './TaskStatusControl';

interface TaskTimelineViewProps {
  tasks: readonly Task[];
  onToggle: (task: Task) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, stage: TaskStage) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

const BUCKET_DOT: Record<TaskTimelineBucketKey, string> = {
  overdue: 'bg-bad',
  soon: 'bg-warn',
  upcoming: 'bg-info',
  unscheduled: 'bg-faint',
  done: 'bg-ok',
};

export function TaskTimelineView({
  tasks,
  onToggle,
  onOpen,
  onMove,
  onEdit,
  onDelete,
}: TaskTimelineViewProps) {
  const { t } = useTranslation();
  const catLabel = useCategoryLabel();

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
          <Card className="task-list">
            <div className="task-list-grid">
              {group.tasks.map((task) => {
                const color = categoryColor(task.cat);
                const snippet = task.description
                  ? stripNoteFormatting(task.description).trim()
                  : '';

                return (
                  <Row
                    key={task.id}
                    className="task-list-row"
                    onActivate={() => onOpen(task.id)}
                    activateLabel={t('preview.viewAria', { name: task.title })}
                  >
                    <Check
                      checked={task.done}
                      onChange={() => onToggle(task)}
                      label={`${task.done ? t('tasks.markTodo') : t('tasks.markComplete')}: ${task.title}`}
                    />
                    <Avatar color={color} icon={itemIcon(task.icon, task.cat)} />
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          'line-clamp-2 text-[14.5px] font-bold wrap-anywhere',
                          task.done && 'text-faint line-through',
                        )}
                      >
                        {task.title}
                      </div>
                      {snippet && (
                        <p
                          className={cn(
                            'mt-0.5 line-clamp-2 text-[13px] leading-snug wrap-anywhere',
                            task.done ? 'text-faint' : 'text-muted',
                          )}
                        >
                          {snippet}
                        </p>
                      )}
                      <div
                        className={cn(
                          'flex flex-wrap items-center gap-1.5',
                          snippet ? 'mt-1.5' : 'mt-1',
                        )}
                      >
                        <span
                          className={cn(
                            'inline-flex max-w-full items-center rounded-[5px] px-[7px] py-[2px] text-[11px] font-bold leading-[1.35]',
                            task.done && 'opacity-70',
                          )}
                          style={{ backgroundColor: tint(color), color }}
                        >
                          <span className="truncate">
                            {catLabel(task.cat) || t('tasks.task')}
                          </span>
                        </span>
                        <TaskChecklistBar description={task.description} compact />
                      </div>
                    </div>
                    <div className="task-list-controls">
                      <TaskDue task={task} />
                      <TaskStatusControl
                        stage={taskStage(task)}
                        taskName={task.title}
                        showStage
                        onMove={(stage) => onMove(task.id, stage)}
                      />
                      <TaskActions
                        task={task}
                        variant="list"
                        onEdit={() => onEdit(task)}
                        onDelete={() => onDelete(task.id)}
                      />
                    </div>
                  </Row>
                );
              })}
            </div>
          </Card>
        </div>
      ))}
    </div>
  );
}
