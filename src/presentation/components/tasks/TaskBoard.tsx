import { useId, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { itemIcon } from '@domain/value-objects/icons';
import { categoryColor } from '@domain/value-objects/status';
import { TASK_STAGES, taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { Icon } from '@presentation/components/ui/Icon';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { tint } from '@presentation/lib/cn';
import { TaskActions } from './TaskActions';
import { TaskDue } from './TaskDue';
import { TaskStatusControl } from './TaskStatusControl';

const TASK_DRAG_TYPE = 'application/x-evermore-task';
const STAGE_ICONS: Record<TaskStage, string> = {
  todo: 'format_list_bulleted',
  inProgress: 'schedule',
  done: 'check',
};

interface TaskBoardProps {
  tasks: readonly Task[];
  showNoMatches: boolean;
  onAdd: (stage: TaskStage) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, stage: TaskStage) => boolean;
  onOpen: (id: string) => void;
}

function byDueDate(a: Task, b: Task): number {
  return (a.due || '9999').localeCompare(b.due || '9999') || a.id.localeCompare(b.id, 'en');
}

export function TaskBoard({ tasks, showNoMatches, onAdd, onEdit, onDelete, onMove, onOpen }: TaskBoardProps) {
  const { t } = useTranslation();
  const boardId = useId();
  const drag = useRef<{ id: string; stage: TaskStage } | null>(null);
  const pendingFocus = useRef<{ id: string; stage: TaskStage } | null>(null);
  const [dropTarget, setDropTarget] = useState<TaskStage | null>(null);
  const grouped: Record<TaskStage, Task[]> = { todo: [], inProgress: [], done: [] };

  for (const task of tasks) grouped[taskStage(task)].push(task);

  useLayoutEffect(() => {
    const moved = pendingFocus.current;
    if (!moved) return;
    pendingFocus.current = null;

    const destination = document.getElementById(`${boardId}-${moved.stage}`);
    const control = document.getElementById(`${boardId}-move-${moved.id}`);
    if (control && destination?.contains(control)) control.focus();
    else destination?.focus();
  }, [boardId, tasks]);

  function move(id: string, stage: TaskStage) {
    if (onMove(id, stage)) pendingFocus.current = { id, stage };
  }

  function endDrag() {
    drag.current = null;
    setDropTarget(null);
  }

  function startDrag(event: DragEvent, task: Task, stage: TaskStage) {
    drag.current = { id: task.id, stage };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
    const card = event.currentTarget.closest('.task-board-card');
    if (card) {
      const { left, top } = card.getBoundingClientRect();
      event.dataTransfer.setDragImage(card, event.clientX - left, event.clientY - top);
    }
  }

  function dragOver(event: DragEvent, stage: TaskStage) {
    if (!drag.current || drag.current.stage === stage) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(stage);
  }

  function leaveColumn(event: DragEvent, stage: TaskStage) {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    setDropTarget((target) => (target === stage ? null : target));
  }

  function drop(event: DragEvent, stage: TaskStage) {
    const source = drag.current;
    if (!source) return;
    event.preventDefault();
    endDrag();
    if (source.stage !== stage && event.dataTransfer.getData(TASK_DRAG_TYPE) === source.id) {
      move(source.id, stage);
    }
  }

  return (
    <div className="task-board">
      {showNoMatches && <EmptyRow>{t('tasks.noFilter')}</EmptyRow>}
      <div className="task-board-columns">
        {TASK_STAGES.map((stage) => (
          <section
            key={stage}
            id={`${boardId}-${stage}`}
            aria-labelledby={`${boardId}-${stage}-title`}
            tabIndex={-1}
            className="task-board-column"
            data-stage={stage}
            data-drop-target={dropTarget === stage || undefined}
            onDragOver={(event) => dragOver(event, stage)}
            onDragLeave={(event) => leaveColumn(event, stage)}
            onDrop={(event) => drop(event, stage)}
          >
            <h2 id={`${boardId}-${stage}-title`} className="task-board-heading">
              <span className="task-board-stage-icon"><Icon name={STAGE_ICONS[stage]} size={16} /></span>
              {t(`tasks.stage.${stage}`)}
              <span className="task-board-count">{grouped[stage].length}</span>
            </h2>
            {grouped[stage].length > 0 && (
              <ul className="task-board-cards" role="list">
                {grouped[stage].sort(byDueDate).map((task) => (
                  <TaskBoardCard
                    key={task.id}
                    task={task}
                    stage={stage}
                    moveId={`${boardId}-move-${task.id}`}
                    onOpen={() => onOpen(task.id)}
                    onEdit={() => onEdit(task)}
                    onDelete={() => onDelete(task.id)}
                    onMove={(next) => move(task.id, next)}
                    onDragStart={(event) => startDrag(event, task, stage)}
                    onDragEnd={endDrag}
                  />
                ))}
              </ul>
            )}
            <button
              type="button"
              className="task-board-add"
              aria-label={t('tasks.board.addToStage', { stage: t(`tasks.stage.${stage}`) })}
              onClick={() => onAdd(stage)}
            >
              <Icon name="add" size={17} />
              {t('topbar.addTask')}
            </button>
          </section>
        ))}
      </div>
    </div>
  );
}

interface TaskBoardCardProps {
  task: Task;
  stage: TaskStage;
  moveId: string;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (stage: TaskStage) => void;
  onDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
}

function TaskBoardCard({
  task, stage, moveId, onOpen, onEdit, onDelete, onMove, onDragStart, onDragEnd,
}: TaskBoardCardProps) {
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
  const color = categoryColor(task.cat);

  return (
    <li className="task-board-card">
      <div className="task-board-card-header">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('preview.viewAria', { name: task.title })}
          className="task-board-title"
        >
          {task.title}
        </button>
        <span
          aria-hidden="true"
          draggable
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          className="task-board-grip"
        >
          <Icon name="drag_indicator" size={17} />
        </span>
      </div>

      {task.description && (
        <p className="mt-1.5 line-clamp-2 text-[13px] leading-snug wrap-anywhere text-muted">
          {task.description}
        </p>
      )}

      <div className="task-board-tags">
        <span className="task-board-tag" style={{ backgroundColor: tint(color) }}>
          <Icon name={itemIcon(task.icon, task.cat)} size={13} />
          {categoryLabel(task.cat) || t('tasks.task')}
        </span>
      </div>

      <div className="task-board-footer">
        <TaskDue task={task} />
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-1">
          <TaskStatusControl id={moveId} stage={stage} taskName={task.title} onMove={onMove} />
          <TaskActions task={task} onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>
    </li>
  );
}
