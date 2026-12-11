import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { TaskDetail } from '@presentation/components/dashboard/TaskDetail';
import { Button } from '@presentation/components/ui/Button';
import { Icon } from '@presentation/components/ui/Icon';
import { ModalShell } from '@presentation/components/ui/ModalShell';
import { hasActiveOverlay } from '@presentation/lib/overlayStack';
import { TaskStatusControl } from './TaskStatusControl';

interface TaskDetailDrawerProps {
  task: Task;
  mode: 'split' | 'overlay';
  onClose: () => void;
  onMove: (stage: TaskStage) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskDetailDrawer({ task, mode, onClose, onMove, onEdit, onDelete }: TaskDetailDrawerProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (mode === 'split') closeRef.current?.focus({ preventScroll: true });
  }, [mode, task.id]);

  useEffect(() => {
    if (mode !== 'split') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !hasActiveOverlay()) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, onClose]);

  const content = (
    <div className="p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <h2 id={headingId} className="min-w-0 text-base leading-snug font-bold wrap-anywhere">{task.title}</h2>
        <button
          ref={closeRef}
          type="button"
          aria-label={t('tasks.drawer.closeAria')}
          onClick={onClose}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Icon name="close" size={17} />
        </button>
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <TaskStatusControl stage={taskStage(task)} taskName={task.title} showStage onMove={onMove} />
        <Button variant="default" size="sm" icon="edit" onClick={onEdit}>{t('common.edit')}</Button>
      </div>
      <TaskDetail variant="preview" task={task} embedded />
      <div className="mt-4 flex justify-end border-t border-line pt-3">
        <Button variant="dangerGhost" size="sm" icon="delete" onClick={onDelete}>{t('common.delete')}</Button>
      </div>
    </div>
  );

  return mode === 'overlay' ? (
    <ModalShell placement="right" labelledBy={headingId} onClose={onClose}>
      {content}
    </ModalShell>
  ) : (
    <aside aria-labelledby={headingId} className="task-detail-drawer rounded-card border border-line bg-app shadow-sm">
      {content}
    </aside>
  );
}
