import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TASK_STAGES, type TaskStage } from '@domain/value-objects/taskStage';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';

const STAGE_STYLE: Record<TaskStage, string> = {
  todo: 'bg-panel text-ink-2',
  inProgress: 'bg-info-soft text-info',
  done: 'bg-lime-soft text-lime-ink',
};

const CONTROL =
  'inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-left text-xs font-bold whitespace-nowrap hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink [@media(pointer:coarse)]:min-h-9';

const COMPACT_STAGE_TEXT: Record<TaskStage, string> = {
  todo: 'text-muted',
  inProgress: 'text-info',
  done: 'text-lime-ink',
};

function supportsNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    typeof HTMLElement.prototype.showPopover === 'function'
  );
}

interface TaskStatusControlProps {
  stage: TaskStage;
  taskName: string;
  showStage?: boolean;
  compact?: boolean;
  id?: string;
  onMove: (stage: TaskStage) => void;
}

export function TaskStatusControl({ stage, taskName, showStage, compact, id, onMove }: TaskStatusControlProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const optionsId = useId();
  const currentStage = t(`tasks.stage.${stage}`);
  const nativePopover = supportsNativePopover();

  useEffect(() => {
    if (!nativePopover) return;
    const popover = popoverRef.current;
    if (!popover) return;
    const onToggle = (event: Event) => {
      setExpanded((event as ToggleEvent).newState === 'open');
    };
    popover.addEventListener('toggle', onToggle);
    return () => popover.removeEventListener('toggle', onToggle);
  }, [nativePopover]);

  function close() {
    if (nativePopover) {
      try {
        popoverRef.current?.hidePopover();
      } catch {
        // Ignore if already closed.
      }
    }
    setExpanded(false);
    trigger.current?.focus();
  }

  const triggerProps = nativePopover
    ? ({ popovertarget: optionsId } as Record<string, string>)
    : {};
  const popoverProps = nativePopover
    ? ({ popover: 'auto' } as Record<string, string>)
    : {};

  return (
    <div
      className="relative min-w-0"
      onBlur={(event) => {
        if (!nativePopover && !event.currentTarget.contains(event.relatedTarget)) {
          setExpanded(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !expanded) return;
        event.stopPropagation();
        if (nativePopover) return;
        event.preventDefault();
        close();
      }}
    >
      <button
        ref={trigger}
        id={id}
        type="button"
        aria-label={showStage
          ? t('tasks.changeStatusAria', { name: taskName, stage: currentStage })
          : t('tasks.moveAria', { name: taskName })}
        aria-expanded={expanded}
        aria-controls={optionsId}
        onClick={nativePopover ? undefined : () => setExpanded((current) => !current)}
        {...triggerProps}
        className={compact ? cn(
          'inline-flex min-h-8 max-w-full items-center gap-0.5 rounded-md px-1 text-left text-xs font-semibold wrap-anywhere hover:bg-panel focus-visible:outline-2 focus-visible:outline-ink',
          COMPACT_STAGE_TEXT[stage],
        ) : cn(CONTROL, showStage ? STAGE_STYLE[stage] : 'text-muted')}
      >
        {showStage ? currentStage : t('tasks.move')}
        <Icon name="expand_more" size={compact ? 13 : 15} className={cn('transition-transform', expanded && 'rotate-180')} />
      </button>
      <div
        ref={popoverRef}
        id={optionsId}
        hidden={nativePopover ? undefined : !expanded}
        onClick={(event) => event.stopPropagation()}
        {...popoverProps}
        className={cn(
          'task-status-popover',
          !nativePopover && 'task-status-popover-fallback',
          !nativePopover && expanded && 'flex',
        )}
      >
        {TASK_STAGES.filter((next) => next !== stage).map((next) => (
          <button
            key={next}
            type="button"
            onClick={() => {
              close();
              onMove(next);
            }}
            className={cn(CONTROL, STAGE_STYLE[next])}
          >
            {t(`tasks.stage.${next}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
