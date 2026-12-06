import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { taskStage, type TaskStage } from '@domain/value-objects/taskStage';
import { TaskDetail } from '@presentation/components/dashboard/TaskDetail';
import { Button } from '@presentation/components/ui/Button';
import { IconButton } from '@presentation/components/ui/IconButton';
import { TaskStatusControl } from './TaskStatusControl';

interface TaskDetailDrawerProps {
  task: Task;
  onClose: () => void;
  onMove: (stage: TaskStage) => void;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Sticky right-hand inspection pane shown beside the Task List on wide desktop
 * viewports so checklist items, rich details, and status changes stay inline.
 */
export function TaskDetailDrawer({
  task,
  onClose,
  onMove,
  onEdit,
  onDelete,
}: TaskDetailDrawerProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <aside
      aria-label={t('detail.title')}
      className="task-detail-drawer rounded-card border border-line bg-app p-5 shadow-sm"
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
        <TaskStatusControl
          stage={taskStage(task)}
          taskName={task.title}
          showStage
          onMove={onMove}
        />
        <IconButton
          icon="close"
          label={t('tasks.drawer.closeAria')}
          onClick={onClose}
        />
      </div>

      <TaskDetail variant="preview" task={task} />

      <div className="mt-6 flex gap-2.5 border-t border-line pt-4">
        <Button variant="default" icon="edit" onClick={onEdit} className="flex-1">
          {t('common.edit')}
        </Button>
        <Button variant="dangerGhost" icon="delete" onClick={onDelete}>
          {t('common.delete')}
        </Button>
      </div>
    </aside>
  );
}
