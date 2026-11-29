import { useId, useState } from 'react';
import { useMotionAllowed } from '@presentation/hooks/useMotionAllowed';
import stationery from './assets/wedding-stationery.webp';
import './StationeryIllustration.css';

// In the original 960 × 640 artwork the sprig emerges behind the card at (736, 310).
const sprigOutline = 'M668 25H917V242L881 263 821 268 814 278Q787 303 747 315L738 319 688 104 674 102Z';

export function StationeryIllustration() {
  const id = useId();
  const allowed = useMotionAllowed();
  const [loaded, setLoaded] = useState(false);
  const [finished, setFinished] = useState(false);
  const shuffling = allowed && loaded && !finished;

  return (
    <div className="relative h-full min-h-28" aria-hidden="true">
      <div className="dashboard-stationery" data-shuffling={shuffling || undefined}>
        <img className="dashboard-stationery-still" src={stationery} alt="" width={960} height={640}
          onLoad={() => setLoaded(true)} />
        {shuffling && (
          <svg className="dashboard-stationery-stage" viewBox="0 0 960 640">
            <defs>
              <image id={id + '-art'} href={stationery} width="960" height="640" />
              <clipPath id={id + '-sprig'}><path d={sprigOutline} /></clipPath>
              <clipPath id={id + '-paper'}>
                <path clipRule="evenodd" d={'M0 0H960V640H0Z ' + sprigOutline} />
              </clipPath>
            </defs>
            <g className="dashboard-stationery-stack"
              onAnimationEnd={(event) => { if (event.target === event.currentTarget) setFinished(true); }}>
              <g className="dashboard-stationery-sprig">
                <use href={'#' + id + '-art'} clipPath={'url(#' + id + '-sprig)'} />
              </g>
              <use href={'#' + id + '-art'} clipPath={'url(#' + id + '-paper)'} />
            </g>
          </svg>
        )}
      </div>
    </div>
  );
}
