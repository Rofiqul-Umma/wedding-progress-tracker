import { useState } from 'react';
import { useMotionAllowed } from '@presentation/hooks/useMotionAllowed';
import couplePlanning from './assets/couple-planning.webp';
import eyeMotion from './assets/couple-eye-motion.webp';

export function AuthIllustration() {
  const allowed = useMotionAllowed();
  const [portraitLoaded, setPortraitLoaded] = useState(false);
  const [overlayFailed, setOverlayFailed] = useState(false);

  return (
    <div className="auth-illustration" aria-hidden="true">
      <div className="auth-illustration-frame">
        <img src={couplePlanning} alt="" width={777} height={690} onLoad={() => setPortraitLoaded(true)} />
        {allowed && portraitLoaded && !overlayFailed && (
          <img className="auth-eye-motion" src={eyeMotion} alt="" width={777} height={690}
            onError={() => setOverlayFailed(true)} />
        )}
      </div>
    </div>
  );
}
