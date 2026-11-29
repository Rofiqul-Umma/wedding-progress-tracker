import { useEffect, useState } from 'react';
import couplePlanning from './assets/couple-planning.webp';
import coupleMotion from './assets/couple-blink-and-glance.mp4';

type Playback = 'still' | 'loading' | 'playing';

export function AuthIllustration() {
  const [playback, setPlayback] = useState<Playback>('still');

  useEffect(() => {
    const motion = window.matchMedia?.('(prefers-reduced-motion: no-preference)');
    if (!motion?.matches) return;

    setPlayback('loading');
    const handleChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setPlayback('still');
    };
    motion.addEventListener('change', handleChange);
    return () => motion.removeEventListener('change', handleChange);
  }, []);

  const showStill = () => setPlayback('still');

  return (
    <div className="auth-illustration" aria-hidden="true">
      <div className="auth-illustration-frame" data-playing={playback === 'playing' || undefined}>
        <img src={couplePlanning} alt="" width={777} height={690} />
        {playback !== 'still' && (
          <video
            src={coupleMotion}
            width={778}
            height={690}
            autoPlay
            muted
            playsInline
            disablePictureInPicture
            tabIndex={-1}
            onPlaying={() => setPlayback((current) => current === 'loading' ? 'playing' : current)}
            onPause={showStill}
            onEnded={showStill}
            onError={showStill}
          />
        )}
      </div>
    </div>
  );
}
