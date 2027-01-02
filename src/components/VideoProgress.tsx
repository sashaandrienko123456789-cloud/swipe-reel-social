import { useEffect, useRef, useState, type RefObject } from 'react';
import { Slider } from '@/components/ui/slider';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  loading: boolean;
};

function clock(seconds: number) {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

/** Local progress state avoids redrawing the entire feed on every video time update. */
export default function VideoProgress({ videoRef, loading }: Props) {
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [dragging, setDragging] = useState(false);
  const seeking = useRef(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const sync = () => {
      setDuration(Number.isFinite(video.duration) ? Math.max(0, video.duration) : 0);
      if (!seeking.current) setPosition(video.currentTime);
    };
    for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'emptied', 'seeked']) {
      video.addEventListener(event, sync);
    }
    sync();
    return () => {
      for (const event of ['timeupdate', 'durationchange', 'loadedmetadata', 'emptied', 'seeked']) {
        video.removeEventListener(event, sync);
      }
    };
  }, [videoRef]);

  function commit(value: number[]) {
    const video = videoRef.current;
    const next = value[0];
    if (video && next !== undefined && duration > 0) {
      video.currentTime = Math.min(duration, Math.max(0, next));
      setPosition(video.currentTime);
    }
    seeking.current = false;
    setDragging(false);
  }

  return (
    <div
      className="absolute inset-x-0 bottom-(--nav-h) z-10 px-2"
      data-testid="video-progress"
      onPointerDown={(event) => { event.stopPropagation(); }}
      onPointerMove={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onPointerCancel={() => { seeking.current = false; setDragging(false); }}
      onTouchStart={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {dragging && <span className="absolute bottom-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/70 px-3 py-1 text-sm font-semibold tabular-nums text-white">{clock(position)} / {clock(duration)}</span>}
      <Slider
        aria-label="Перемотка видео"
        aria-valuetext={`${clock(position)} из ${clock(duration)}`}
        className={`flash-seek h-7 ${dragging ? 'is-seeking' : ''}`}
        min={0}
        max={duration || 1}
        step={0.1}
        disabled={duration <= 0}
        value={[Math.min(position, duration)]}
        onValueChange={(value) => {
          seeking.current = true;
          setDragging(true);
          setPosition(value[0] ?? 0);
        }}
        onValueCommit={commit}
      />
      {loading && <div role="status" aria-label="Загрузка видео" data-testid="buffering" className="flash-buffer pointer-events-none absolute inset-x-2 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/15"><span /></div>}
    </div>
  );
}