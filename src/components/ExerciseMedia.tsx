import React, { useEffect, useState } from 'react';
import { Dumbbell, Pause, Play } from 'lucide-react';

interface Props {
  images?: string[];
  name: string;
  size?: 'thumb' | 'hero';
}

export const ExerciseMedia: React.FC<Props> = ({ images, name, size = 'hero' }) => {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [failed, setFailed] = useState(false);

  const hasMulti = Boolean(images && images.length > 1);

  useEffect(() => {
    setFrame(0);
    setFailed(false);
  }, [images]);

  useEffect(() => {
    if (size !== 'hero' || !hasMulti || !playing) return;
    const iv = setInterval(() => {
      setFrame((f) => (f + 1) % (images?.length || 1));
    }, 1050);
    return () => clearInterval(iv);
  }, [size, hasMulti, playing, images?.length]);

  if (!images || images.length === 0 || failed) {
    if (size === 'thumb') {
      return (
        <div className="w-11 h-11 rounded-md bg-white/5 border border-[#2e2e2e] flex items-center justify-center shrink-0 text-[#707070]">
          <Dumbbell className="w-5 h-5" />
        </div>
      );
    }
    return (
      <div className="w-full h-44 rounded-md bg-[#121212] border border-[#2e2e2e] flex flex-col items-center justify-center text-gray-600 gap-2">
        <Dumbbell className="w-8 h-8" />
        <span className="text-xs">No demonstration preview</span>
      </div>
    );
  }

  if (size === 'thumb') {
    return (
      <div className="w-11 h-11 rounded-md bg-[#121212] border border-[#2e2e2e] overflow-hidden shrink-0">
        <img
          src={images[0]}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-56 sm:h-64 rounded-md bg-[#121212] border border-[#2e2e2e] overflow-hidden group">
      <img
        src={images[frame] || images[0]}
        alt={name}
        onError={() => setFailed(true)}
        className="w-full h-full object-contain bg-black"
      />
      {hasMulti && (
        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur text-[10px] font-bold text-[#ededed] border border-[#2e2e2e]">
            {frame === 0 ? 'START' : 'END'}
          </span>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            title={playing ? 'Pause animation' : 'Play animation'}
            className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 text-[#ededed] border border-[#2e2e2e]"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
};
