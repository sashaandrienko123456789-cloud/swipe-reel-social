import { useEffect, useState, type CSSProperties } from 'react';
import { Zap } from 'lucide-react';
import { SLIDE_SECONDS, transitionFor } from '@/lib/photos';

type Props = {
  photos: string[];
  /** False freezes the animation and the change of frames. */
  playing: boolean;
  /** Auto-edit: Ken Burns, neon pulse, light flares and particles. Off shows the photos plainly. */
  animated: boolean;
};

const PARTICLES = [
  { left: 6, delay: 0, seconds: 5, size: 16, bolt: true, color: '#22d3ee' },
  { left: 16, delay: 1.5, seconds: 6, size: 6, bolt: false, color: '#f472b6' },
  { left: 27, delay: 3, seconds: 4.5, size: 12, bolt: true, color: '#a855f7' },
  { left: 38, delay: 0.5, seconds: 7, size: 5, bolt: false, color: '#ffffff' },
  { left: 49, delay: 2.5, seconds: 5.5, size: 18, bolt: true, color: '#f472b6' },
  { left: 58, delay: 4, seconds: 6.5, size: 6, bolt: false, color: '#22d3ee' },
  { left: 67, delay: 1, seconds: 5, size: 14, bolt: true, color: '#fde047' },
  { left: 76, delay: 3.5, seconds: 7, size: 5, bolt: false, color: '#a855f7' },
  { left: 85, delay: 2, seconds: 4.5, size: 16, bolt: true, color: '#22d3ee' },
  { left: 93, delay: 0.8, seconds: 6, size: 6, bolt: false, color: '#f472b6' },
] as const;

/** One photo or a series shown as a living clip; used by the publishing preview and by every feed. */
export default function PhotoMontage({ photos, playing, animated }: Props) {
  const [slide, setSlide] = useState(0);
  const [wide, setWide] = useState<Record<string, boolean>>({});
  const count = photos.length;

  useEffect(() => {
    setSlide(0);
  }, [count]);

  useEffect(() => {
    if (!playing || count < 2) return;
    const id = window.setInterval(() => setSlide((value) => value + 1), SLIDE_SECONDS * 1000);
    return () => window.clearInterval(id);
  }, [playing, count]);

  if (count === 0) return null;

  const renderSlide = (n: number) => {
    const src = photos[n % count];
    if (!src) return null;
    const enter = n === 0 ? '' : `montage-in-${animated ? transitionFor(n) : 'dissolve'}`;
    const contain = wide[src] === true;
    return (
      <div key={n} className={`montage-slide ${enter}`}>
        {contain && <img src={src} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />}
        <img
          src={src}
          alt=""
          draggable={false}
          onLoad={(event) => {
            const element = event.currentTarget;
            if (element.naturalWidth > element.naturalHeight) setWide((value) => (value[src] ? value : { ...value, [src]: true }));
          }}
          className={`absolute inset-0 h-full w-full ${contain ? 'object-contain' : 'object-cover'} ${animated ? `montage-kb montage-kb-${n % 4}` : ''}`}
        />
      </div>
    );
  };

  const flash = animated && slide > 0 && transitionFor(slide) === 'flash';

  return (
    <div
      className={`absolute inset-0 overflow-hidden bg-black ${count === 1 ? 'montage-single' : ''}`}
      role="img"
      aria-label={count > 1 ? `Фото ${(slide % count) + 1} из ${count}` : 'Фото'}
      data-testid="photo-montage"
      data-animated={animated}
      data-slide={slide % count}
      style={{ '--montage-state': playing ? 'running' : 'paused' } as CSSProperties}
    >
      {slide > 0 && renderSlide(slide - 1)}
      {renderSlide(slide)}
      {flash && <div key={`flash-${slide}`} className="montage-flash" />}
      {animated && (
        <>
          <div className="montage-glow" />
          <div className="montage-neon" />
          {PARTICLES.map((particle, index) => (
            <span
              key={index}
              className="montage-particle"
              style={{ left: `${particle.left}%`, color: particle.color, animationDelay: `${particle.delay}s`, animationDuration: `${particle.seconds}s` }}
            >
              {particle.bolt ? (
                <Zap style={{ width: particle.size, height: particle.size }} fill="currentColor" strokeWidth={0} />
              ) : (
                <span className="block rounded-full bg-current" style={{ width: particle.size, height: particle.size }} />
              )}
            </span>
          ))}
        </>
      )}
      {count > 1 && (
        <div className="pointer-events-none absolute inset-x-0 top-[calc(env(safe-area-inset-top)+52px)] flex justify-center gap-1">
          {photos.map((_, index) => (
            <span key={index} className={`h-1 w-6 rounded-full ${index === slide % count ? 'bg-white' : 'bg-white/35'}`} />
          ))}
        </div>
      )}
    </div>
  );
}
