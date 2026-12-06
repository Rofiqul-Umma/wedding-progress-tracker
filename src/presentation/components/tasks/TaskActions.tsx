import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task } from '@domain/entities/types';
import { Icon } from '@presentation/components/ui/Icon';
import { IconButton } from '@presentation/components/ui/IconButton';
import { isImageAttachment } from '@presentation/lib/attachments';
import { downloadAttachment } from '@presentation/lib/dataUrl';
import { safeExternalUrl } from '@presentation/lib/safeUrl';
import { useUi } from '@presentation/state/UiStore';
import { cn } from '@presentation/lib/cn';

interface TaskActionsProps {
  task: Task;
  variant?: 'list' | 'board';
  menu?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function TaskActions({ task, variant = 'board', menu = false, onEdit, onDelete }: TaskActionsProps) {
  const { t } = useTranslation();
  const { openImage } = useUi();
  const url = safeExternalUrl(task.url);
  const attachment = task.attachment;
  const trigger = useRef<HTMLElement>(null);
  const focus = 'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink';
  const menuItem = `flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-left text-xs font-semibold hover:bg-panel ${focus}`;

  function viewAttachment() {
    if (!attachment) return;
    if (isImageAttachment(attachment)) openImage(attachment.data, attachment.name);
    else downloadAttachment(attachment);
  }

  if (menu) {
    return (
      <details
        className="task-actions-menu relative"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a,button')) {
            event.currentTarget.open = false;
            trigger.current?.focus();
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !event.currentTarget.open) return;
          event.stopPropagation();
          event.currentTarget.open = false;
          trigger.current?.focus();
        }}
      >
        <summary
          ref={trigger}
          aria-label={t('tasks.actionsAria', { name: task.title })}
          className={cn('size-8 cursor-pointer place-items-center rounded-lg text-muted hover:bg-panel hover:text-ink', focus)}
        >
          <Icon name="more_horiz" size={18} />
        </summary>
        <div className="task-actions-menu-popup absolute end-0 top-[calc(100%+0.25rem)] z-10 w-max min-w-32 max-w-48 rounded-lg border border-line-2 bg-app p-1 text-ink shadow-md">
          <button type="button" className={menuItem} onClick={onEdit} aria-label={t('tasks.editAria', { name: task.title })}>
            <Icon name="edit" size={15} />
            {t('common.edit')}
          </button>
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" className={menuItem}>
              <Icon name="link" size={15} />
              {t('tasks.openLink')}
            </a>
          )}
          {attachment && (
            <button type="button" className={menuItem} onClick={viewAttachment}>
              <Icon name="attach_file" size={15} />
              {t('tasks.viewFile')}
            </button>
          )}
          <button type="button" className={cn(menuItem, 'text-bad')} onClick={onDelete} aria-label={t('tasks.deleteAria', { name: task.title })}>
            <Icon name="delete" size={15} />
            {t('common.delete')}
          </button>
        </div>
      </details>
    );
  }

  const editDelete = (
    <>
      <IconButton icon="edit" onClick={onEdit} label={t('tasks.editAria', { name: task.title })} className={focus} />
      <IconButton icon="delete" onClick={onDelete} label={t('tasks.deleteAria', { name: task.title })} className={focus} danger />
    </>
  );

  return (
    <div className={`relative flex min-w-0 flex-wrap items-center gap-0.5 ${variant === 'list' ? 'task-list-actions' : ''}`}>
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
          onClick={viewAttachment}
          className={focus}
        />
      )}
      {variant === 'list' ? (
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 max-[560px]:hidden">
          {editDelete}
        </div>
      ) : (
        editDelete
      )}
    </div>
  );
}
