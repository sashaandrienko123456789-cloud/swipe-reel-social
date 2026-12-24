import { useEffect, useState } from 'react';

type Props = {
  onDone: () => void;
};

export default function SplashScreen({ onDone }: Props) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1600);
    const doneTimer = window.setTimeout(onDone, 1950);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div className={`flash-splash fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black transition-opacity ${fading ? 'opacity-0' : 'opacity-100'}`}>
      <div className="flash-bolt-wrap relative h-56 w-44">
        <svg viewBox="0 0 180 220" aria-label="Flash" role="img" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="flash-bolt-gradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#00f2fe" />
              <stop offset="1" stopColor="#ff007f" />
            </linearGradient>
            <filter id="flash-bolt-blur" x="-80%" y="-50%" width="260%" height="200%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>
          <path className="flash-bolt-glow flash-bolt-glow-cyan" d="M111 8 38 104h43L55 212l87-122H98Z" />
          <path className="flash-bolt-glow flash-bolt-glow-pink" d="M111 8 38 104h43L55 212l87-122H98Z" />
          <path className="flash-bolt-line" d="M111 8 38 104h43L55 212l87-122H98Z" />
        </svg>
        <div className="flash-bolt-pulse" />
      </div>
      <p className="flash-splash-title mt-3 text-4xl font-black tracking-[0.24em] text-white">Flash</p>
    </div>
  );
}
