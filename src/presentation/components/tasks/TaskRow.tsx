import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { itemIcon } from '@domain/value-objects/icons';
import { categoryColor } from '@domain/value-objects/status';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { Avatar } from '@presentation/components/ui/Avatar';
import { Check } from '@presentation/components/ui/Check';
import { Row } from '@presentation/components/ui/Row';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { cn, tint } from '@presentation/lib/cn';
import { TaskActions } from './TaskActions';
import { TaskChecklistBar } from './TaskChecklistBar';
import { TaskDue } from './TaskDue';
import { TaskStatusControl } from './TaskStatusControl';

interface TaskRowProps {
  task: Task;
  compact?: boolean;
  dense?: boolean;
  selected?: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMove: (stage: TaskStage) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskRow({
  task,
  compact = false,
  dense = false,
  selected = false,
  onToggle,
  onOpen,
  onMove,
  onEdit,
  onDelete,
}: TaskRowProps) {
  const { t } = useTranslation();
  const catLabel = useCategoryLabel();
  const color = categoryColor(task.cat);
  const descriptionSnippet = !compact && !dense && task.description
    ? stripNoteFormatting(task.description).trim()
    : '';
  const statusControl = (
    <TaskStatusControl
      stage={taskStage(task)}
      taskName={task.title}
      showStage
      compact={compact}
      onMove={onMove}
    />
  );

  return (
    <Row
      className={cn(
        'task-list-row',
        compact && 'task-list-row-compact',
        dense && 'task-list-row-dense',
        selected && 'bg-panel/80 ring-1 ring-inset ring-line-2',
      )}
      onActivate={onOpen}
      activateId={`task-row-${task.id}`}
      activateLabel={t('preview.viewAria', { name: task.title })}
    >
      <Check
        checked={task.done}
        onChange={onToggle}
        label={`${task.done ? t('tasks.markTodo') : t('tasks.markComplete')}: ${task.title}`}
        touchTarget={compact}
      />
      {!compact && !dense && (
        <div className="task-list-avatar">
          <Avatar color={color} icon={itemIcon(task.icon, task.cat)} />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'line-clamp-2 text-[14.5px] font-bold wrap-anywhere',
            compact && 'leading-snug',
            task.done && 'text-faint line-through',
          )}
        >
          {task.title}
        </div>
        {compact ? (
          <div className="flex flex-wrap items-center gap-x-1.5">
            <TaskDue task={task} compact />
            {statusControl}
          </div>
        ) : (
          <>
            {descriptionSnippet && (
              <p
                className={cn(
                  'mt-0.5 line-clamp-2 text-[13px] leading-snug wrap-anywhere',
                  task.done ? 'text-faint' : 'text-muted',
                )}
              >
                {descriptionSnippet}
              </p>
            )}
            <div className={cn('flex flex-wrap items-center gap-1.5', descriptionSnippet ? 'mt-1.5' : 'mt-1')}>
              <span
                className={cn(
                  'inline-flex max-w-full items-center rounded-[5px] px-[7px] py-[2px] text-[11px] font-bold leading-[1.35]',
                  task.done && 'opacity-70',
                )}
                style={{ backgroundColor: tint(color), color }}
              >
                <span className="truncate">{catLabel(task.cat) || t('tasks.task')}</span>
              </span>
              <TaskChecklistBar description={task.description} compact />
            </div>
          </>
        )}
      </div>
      {!compact && (
        <div className="task-list-controls">
          <TaskDue task={task} />
          {statusControl}
          <TaskActions task={task} variant="list" menu={dense} onEdit={onEdit} onDelete={onDelete} />
        </div>
      )}
    </Row>
  );
}
