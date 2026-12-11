import { useLayoutEffect, useRef, useState } from 'react';

/** Measure the area inside the shell's gutters and safe-area insets. */
export function useWorkspaceWidth(hasContent: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const workspace = ref.current;
    if (!workspace) return;
    const measure = () => setWidth(workspace.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    return () => observer.disconnect();
  }, [hasContent]);

  return { ref, width };
}
