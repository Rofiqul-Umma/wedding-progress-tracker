import { useId, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { itemIcon } from '@domain/value-objects/icons';
import { categoryColor } from '@domain/value-objects/status';
import { TASK_STAGES, taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { stripNoteFormatting } from '@domain/services/noteFormat';
import { EmptyRow } from '@presentation/components/ui/EmptyState';
import { Icon } from '@presentation/components/ui/Icon';
import { useCategoryLabel } from '@presentation/hooks/useCategoryLabel';
import { cn, tint } from '@presentation/lib/cn';
import { TaskActions } from './TaskActions';
import { TaskChecklistBar } from './TaskChecklistBar';
import { TaskDue } from './TaskDue';
import { TaskStatusControl } from './TaskStatusControl';

const TASK_DRAG_TYPE = 'application/x-evermore-task';
const INTERACTIVE_SELECTOR = 'a,button,input,select,textarea,label,details,[popover]';
const STAGE_ICONS: Record<TaskStage, string> = {
  todo: 'format_list_bulleted',
  inProgress: 'schedule',
  done: 'check',
};

interface TaskBoardProps {
  tasks: readonly Task[];
  dense?: boolean;
  stages?: readonly TaskStage[];
  showNoMatches: boolean;
  onAdd: (stage: TaskStage) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, stage: TaskStage) => boolean;
  onOpen: (id: string) => void;
}

export function TaskBoard({
  tasks,
  dense = false,
  stages = TASK_STAGES,
  showNoMatches,
  onAdd,
  onEdit,
  onDelete,
  onMove,
  onOpen,
}: TaskBoardProps) {
  const { t } = useTranslation();
  const boardId = useId();
  const drag = useRef<{ id: string; stage: TaskStage } | null>(null);
  const pendingFocus = useRef<{ id: string; stage: TaskStage } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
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
    setDraggingId(null);
    setDropTarget(null);
  }

  function startDrag(event: DragEvent, task: Task, stage: TaskStage, fromCard?: boolean) {
    if (fromCard && (event.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) {
      event.preventDefault();
      return;
    }
    drag.current = { id: task.id, stage };
    setDraggingId(task.id);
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
      {showNoMatches && (
        <div className="mb-3">
          <EmptyRow>{t('tasks.noFilter')}</EmptyRow>
        </div>
      )}
      <div className="task-board-columns" data-count={stages.length}>
        {stages.map((stage) => {
          const stageLabel = t(`tasks.stage.${stage}`);
          return (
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
              <div className="task-board-column-header">
                <h2 id={`${boardId}-${stage}-title`} className="task-board-heading">
                  <span className="task-board-stage-icon">
                    <Icon name={STAGE_ICONS[stage]} size={15} />
                  </span>
                  <span className="min-w-0 wrap-anywhere">{stageLabel}</span>
                  <span className="task-board-count">{grouped[stage].length}</span>
                </h2>
                <button
                  type="button"
                  className="task-board-header-add"
                  aria-label={t('tasks.board.addToStage', { stage: stageLabel })}
                  title={t('tasks.board.addToStage', { stage: stageLabel })}
                  onClick={() => onAdd(stage)}
                >
                  <Icon name="add" size={16} />
                </button>
              </div>
              {grouped[stage].length > 0 ? (
                <ul className="task-board-cards" role="list">
                  {grouped[stage].map((task) => (
                    <TaskBoardCard
                      key={task.id}
                      task={task}
                      dense={dense}
                      stage={stage}
                      moveId={`${boardId}-move-${task.id}`}
                      dragging={draggingId === task.id}
                      onOpen={() => onOpen(task.id)}
                      onEdit={() => onEdit(task)}
                      onDelete={() => onDelete(task.id)}
                      onMove={(next) => move(task.id, next)}
                      onCardDragStart={(event) => startDrag(event, task, stage, true)}
                      onGripDragStart={(event) => {
                        event.stopPropagation();
                        startDrag(event, task, stage);
                      }}
                      onDragEnd={endDrag}
                    />
                  ))}
                </ul>
              ) : (
                <p className="task-board-empty">
                  {t('tasks.board.emptyColumn', { stage: stageLabel })}
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

interface TaskBoardCardProps {
  task: Task;
  dense: boolean;
  stage: TaskStage;
  moveId: string;
  dragging: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMove: (stage: TaskStage) => void;
  onCardDragStart: (event: DragEvent) => void;
  onGripDragStart: (event: DragEvent) => void;
  onDragEnd: () => void;
}

function TaskBoardCard({
  task,
  dense,
  stage,
  moveId,
  dragging,
  onOpen,
  onEdit,
  onDelete,
  onMove,
  onCardDragStart,
  onGripDragStart,
  onDragEnd,
}: TaskBoardCardProps) {
  const { t } = useTranslation();
  const categoryLabel = useCategoryLabel();
  const color = categoryColor(task.cat);
  const descriptionSnippet = !dense && task.description ? stripNoteFormatting(task.description).trim() : '';

  return (
    <li
      className={cn('task-board-card', dense && 'task-board-card-dense')}
      draggable
      data-dragging={dragging || undefined}
      data-done={stage === 'done' || undefined}
      onDragStart={onCardDragStart}
      onDragEnd={onDragEnd}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return;
        onOpen();
      }}
    >
      <div className="mb-2">
        <TaskDue task={task} />
      </div>

      <div className="task-board-card-header">
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('preview.viewAria', { name: task.title })}
          className={cn('task-board-title', stage === 'done' && 'text-muted line-through')}
        >
          {task.title}
        </button>
        <span
          aria-hidden="true"
          draggable
          onDragStart={onGripDragStart}
          onDragEnd={onDragEnd}
          className="task-board-grip"
        >
          <Icon name="drag_indicator" size={17} />
        </span>
      </div>

      {descriptionSnippet && (
        <p className={cn('mt-1.5 line-clamp-2 text-[13px] leading-snug wrap-anywhere', stage === 'done' ? 'text-faint' : 'text-muted')}>
          {descriptionSnippet}
        </p>
      )}

      <div className="task-board-tags items-center">
        <span className="task-board-tag" style={{ backgroundColor: tint(color), color }}>
          <Icon name={itemIcon(task.icon, task.cat)} size={13} />
          {categoryLabel(task.cat) || t('tasks.task')}
        </span>
        {dense && <TaskChecklistBar description={task.description} compact />}
      </div>

      {!dense && <TaskChecklistBar description={task.description} className="mt-2.5" />}

      <div className="task-board-footer">
        <TaskStatusControl id={moveId} stage={stage} taskName={task.title} onMove={onMove} />
        <TaskActions task={task} menu={dense} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </li>
  );
}
