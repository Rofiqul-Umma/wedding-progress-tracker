import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { isImageAttachment } from '@presentation/lib/attachments';
import { downloadAttachment } from '@presentation/lib/dataUrl';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import { useUi } from '@presentation/state/UiStore';

interface TaskActionsProps {
  task: Task;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskActions({ task, onEdit, onDelete }: TaskActionsProps) {
  const { t } = useTranslation();
  const { openImage } = useUi();
  const url = safeExternalUrl(task.url);
  const attachment = task.attachment;
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink';

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-0.5">
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={t('tasks.openLink')}
          aria-label={t('tasks.openLink')}
          className={`grid min-h-8 min-w-8 flex-none place-items-center rounded-[9px] text-muted hover:bg-panel-2 hover:text-ink [@media(pointer:coarse)]:min-h-9 [@media(pointer:coarse)]:min-w-9 ${focus}`}
        >
          <Icon name="link" size={18} />
        </a>
      )}
      {attachment && (
        <IconButton
          icon="attach_file"
          label={t('tasks.viewFile')}
          onClick={() => {
            if (isImageAttachment(attachment)) openImage(attachment.data, attachment.name);
            else downloadAttachment(attachment);
          }}
          className={focus}
        />
      )}
      <IconButton icon="edit" onClick={onEdit} label={t('tasks.editAria', { name: task.title })} className={focus} />
      <IconButton icon="delete" onClick={onDelete} label={t('tasks.deleteAria', { name: task.title })} className={focus} danger />
    </div>
  );
}
