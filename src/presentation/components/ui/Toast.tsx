import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Icon } from './Icon';
import { cn } from '@presentation/lib/cn';

export interface ToastOptions {
  icon?: string;
  action?: string;
  onAction?: () => void;
}

type ToastFn = (msg: string, opts?: ToastOptions) => void;

const ToastContext = createContext<ToastFn | null>(null);

interface ToastData {
  msg: string;
  icon: string;
  action?: string;
  onAction?: () => void;
  show: boolean;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ToastData>({
    msg: '',
    icon: 'check_circle',
    show: false,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback<ToastFn>((msg, opts = {}) => {
    if (timer.current) clearTimeout(timer.current);
    setData({
      msg,
      icon: opts.icon || 'check_circle',
      action: opts.action,
      onAction: opts.onAction,
      show: true,
    });
    timer.current = setTimeout(
      () => setData((d) => ({ ...d, show: false })),
      opts.action ? 5000 : 2400,
    );
  }, []);

  const runAction = () => {
    if (timer.current) clearTimeout(timer.current);
    setData((d) => ({ ...d, show: false }));
    data.onAction?.();
  };

  const pauseTimer = () => {
    if (timer.current) clearTimeout(timer.current);
  };

  const resumeTimer = () => {
    if (!data.show) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(
      () => setData((d) => ({ ...d, show: false })),
      data.action ? 3000 : 1500,
    );
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-hidden={!data.show || undefined}
        onMouseEnter={pauseTimer}
        onMouseLeave={resumeTimer}
        onFocus={pauseTimer}
        onBlur={resumeTimer}
        className={cn(
          // Lifted above the home indicator, and width-capped so a long
          // message wraps instead of running under the curved edges.
          'fixed bottom-[calc(1.5rem+var(--sa-bottom))] left-1/2 z-[200] flex w-max max-w-[calc(100vw-2.5rem-var(--sa-left)-var(--sa-right))] -translate-x-1/2 items-center gap-2.5 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-on-ink shadow-lg transition-all duration-300',
          data.show ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0',
          (!data.show || !data.action) && 'pointer-events-none',
        )}
      >
        <Icon name={data.icon} size={18} className="text-lime-on-ink" />
        <span className="min-w-0">{data.msg}</span>
        {data.action && (
          <button
            type="button"
            tabIndex={data.show ? 0 : -1}
            onClick={runAction}
            className="ml-1.5 flex-none rounded-[9px] bg-lime px-3 py-1.5 text-[13px] font-bold text-on-lime transition-colors hover:bg-lime-2"
          >
            {data.action}
          </button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
}
