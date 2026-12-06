import { Icon } from './Icon';
import { cn } from '@presentation/lib/cn';

interface CheckProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  touchTarget?: boolean;
}

/** The square check toggle used for tasks and budget "paid" state. */
export function Check({ checked, onChange, label, touchTarget }: CheckProps) {
  const box = cn(
    'grid place-items-center rounded-[7px] border-2 transition-all',
    checked
      ? 'border-lime bg-lime text-on-lime'
      : 'border-line-2 bg-app text-transparent group-hover/check:border-ink hover:border-ink',
  );

  return (
    <button
      type="button"
      onClick={onChange}
      aria-pressed={checked}
      aria-label={label}
      className={cn(
        'relative flex-none touch-manipulation',
        touchTarget
          ? 'group/check grid size-11 place-items-center rounded-lg'
          : cn(box, 'min-h-6 min-w-6 [@media(pointer:coarse)]:min-h-7 [@media(pointer:coarse)]:min-w-7'),
      )}
    >
      {touchTarget ? (
        <span className={cn(box, 'size-[22px]')}>
          {checked && <Icon name="check" size={15} />}
        </span>
      ) : checked && <Icon name="check" size={16} />}
    </button>
  );
}
