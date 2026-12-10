import { useEffect, useState, useSyncExternalStore } from 'react';
import { Dumbbell, Pause, Play } from 'lucide-react';

const motionPreference = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(motionPreference);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(motionPreference).matches;
}

interface Props {
  images?: string[];
  demoUrl?: string;
  name: string;
  size?: 'thumb' | 'hero';
}

export function ExerciseMedia(props: Props) {
  return <ExerciseMediaPreview key={JSON.stringify(props.images)} {...props} />;
}

function ExerciseMediaPreview({ images, demoUrl, name, size = 'hero' }: Props) {
  const [frame, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion);
  const playing = !paused && !reducedMotion;
  const [failed, setFailed] = useState(false);

  const hasMulti = Boolean(images && images.length > 1);

  useEffect(() => {
    if (size !== 'hero' || !hasMulti || !playing || failed) return;
    const iv = setInterval(() => {
      setFrame((f) => (f + 1) % (images?.length || 1));
    }, 1050);
    return () => clearInterval(iv);
  }, [size, hasMulti, playing, failed, images?.length]);

  if (!images || images.length === 0 || failed) {
    if (size === 'thumb') {
      return (
        <div className="w-11 h-11 rounded-md bg-[var(--kilo-overlay)]/5 border border-[var(--kilo-line)] flex items-center justify-center shrink-0 text-[var(--kilo-dim)]">
          <Dumbbell aria-hidden="true" className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="w-full rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-workout-line)] p-4 text-center text-[var(--kilo-secondary)]">
        {demoUrl ? (
          <a href={demoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--kilo-accent-bright)] hover:underline">
            <Play aria-hidden="true" className="h-4 w-4" /> Watch demonstration (opens in a new tab)
          </a>
        ) : <span className="text-sm">{failed ? 'Demonstration image could not load' : 'Demonstration unavailable for this exercise'}</span>}
      </div>
    );
  }

  if (size === 'thumb') {
    return (
      <div className="w-11 h-11 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] overflow-hidden shrink-0">
        <img
          src={images[0]}
          alt=""
          width={44}
          height={44}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-56 sm:h-64 rounded-md bg-[var(--kilo-canvas)] border border-[var(--kilo-line)] overflow-hidden group">
      <img
        src={images[frame] || images[0]}
        alt={hasMulti ? `${name}, ${frame === 0 ? 'start' : 'end'} position` : name}
        width={512}
        height={512}
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-black"
      />
      {hasMulti && (
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur text-[10px] font-bold text-white border border-[var(--kilo-line)]">
            {frame === 0 ? 'START' : 'END'}
          </span>
          {!playing && (
            <button
              type="button"
              onClick={() => setFrame((current) => (current + 1) % images.length)}
              className="px-2 py-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-xs text-white border border-[var(--kilo-line)]"
            >
              Next position
            </button>
          )}
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPaused((current) => !current)}
              aria-label={playing ? 'Pause movement demonstration' : 'Play movement demonstration'}
              className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-white border border-[var(--kilo-line)]"
            >
              {playing ? <Pause aria-hidden="true" className="w-3.5 h-3.5" /> : <Play aria-hidden="true" className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
