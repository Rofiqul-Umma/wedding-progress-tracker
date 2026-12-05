import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TASK_STAGES, type TaskStage } from '@domain/value-objects/taskStage';
import { Icon } from '@presentation/components/ui/Icon';
import { cn } from '@presentation/lib/cn';

const STAGE_STYLE: Record<TaskStage, string> = {
  todo: 'bg-panel text-ink-2',
  inProgress: 'bg-info-soft text-ink',
  done: 'bg-lime-soft text-lime-ink',
};

const CONTROL = 'inline-flex min-h-8 items-center gap-1 rounded-md px-2 py-1 text-left text-xs font-bold hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink [@media(pointer:coarse)]:min-h-9';

interface TaskStatusControlProps {
  stage: TaskStage;
  taskName: string;
  showStage?: boolean;
  id?: string;
  onMove: (stage: TaskStage) => void;
}

export function TaskStatusControl({ stage, taskName, showStage, id, onMove }: TaskStatusControlProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionsId = useId();
  const currentStage = t(`tasks.stage.${stage}`);

  function close() {
    setExpanded(false);
    trigger.current?.focus();
  }

  return (
    <div
      className="min-w-0"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !expanded) return;
        event.preventDefault();
        event.stopPropagation();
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
        onClick={() => setExpanded((current) => !current)}
        className={cn(CONTROL, showStage ? STAGE_STYLE[stage] : 'text-muted')}
      >
        {showStage ? currentStage : t('tasks.move')}
        <Icon name="expand_more" size={15} className={expanded ? 'rotate-180' : undefined} />
      </button>
      <div id={optionsId} hidden={!expanded} className={cn('mt-1 flex-wrap gap-1', expanded && 'flex')}>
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
