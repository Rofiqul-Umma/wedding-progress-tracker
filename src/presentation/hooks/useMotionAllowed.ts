import { useEffect, useState } from 'react';

export function useMotionAllowed() {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: no-preference)');
    if (!media) return;
    setAllowed(media.matches);
    const onChange = (event: MediaQueryListEvent) => setAllowed(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return allowed;
}
