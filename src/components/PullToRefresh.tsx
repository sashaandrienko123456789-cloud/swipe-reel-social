import { useId, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { PULL_THRESHOLD, pullOffset, pullProgress, shouldRefresh } from '@/lib/pull';

type Props = {
  /** True while the data of the current screen is being reloaded. */
  refreshing: boolean;
  /** Turns the gesture off, for example when the feed is not on its first video. */
  disabled?: boolean | undefined;
  onRefresh: () => void;
  children: ReactNode;
};

const RING = 2 * Math.PI * 17;

/** Pull the screen down from its very top to reload it; shows a neon bolt inside a progress ring. */
export default function PullToRefresh({ refreshing, disabled = false, onRefresh, children }: Props) {
  const gradientId = `ptr${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const gesture = useRef<{ x: number; y: number; id: number; scrollers: Element[] } | null>(null);
  const distance = useRef(0);
  const [pull, setPull] = useState(0);

  function update(next: number) {
    distance.current = next;
    setPull(next);
  }

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0];
    if (disabled || refreshing || event.touches.length !== 1 || !touch) {
      gesture.current = null;
      return;
    }
    // Every element between the finger and this wrapper must be scrolled to its very top.
    const scrollers: Element[] = [];
    let node = event.target instanceof Element ? event.target : null;
    while (node && node !== event.currentTarget) {
      scrollers.push(node);
      node = node.parentElement;
    }
    if (scrollers.some((element) => element.scrollTop > 0)) return;
    gesture.current = { x: touch.clientX, y: touch.clientY, id: touch.identifier, scrollers };
  }

  function onTouchMove(event: TouchEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current) return;
    const touch = Array.from(event.touches).find((item) => item.identifier === current.id);
    if (!touch || current.scrollers.some((element) => element.scrollTop > 0)) {
      gesture.current = null;
      update(0);
      return;
    }
    const dy = touch.clientY - current.y;
    const dx = touch.clientX - current.x;
    if (distance.current === 0 && Math.abs(dx) > Math.abs(dy)) return;
    update(Math.max(0, dy));
  }

  function onTouchEnd(cancelled: boolean) {
    if (!gesture.current) return;
    gesture.current = null;
    const pulled = distance.current;
    update(0);
    if (!cancelled && shouldRefresh(pulled)) onRefresh();
  }

  const offset = refreshing ? PULL_THRESHOLD : pullOffset(pull);
  const progress = refreshing ? 0.7 : pullProgress(pull);
  const state = refreshing ? 'refreshing' : pull === 0 ? 'idle' : shouldRefresh(pull) ? 'ready' : 'pulling';

  return (
    <div className="contents" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={() => onTouchEnd(false)} onTouchCancel={() => onTouchEnd(true)}>
      {children}
      <div
        role="status"
        data-testid="pull-indicator"
        data-state={state}
        className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top)] z-[44] flex justify-center"
        style={{
          transform: `translateY(${offset - 44}px)`,
          opacity: Math.min(1, offset / 40),
          transition: pull > 0 ? 'none' : 'transform 0.25s ease-out, opacity 0.25s ease-out',
        }}
      >
        {refreshing && <span className="sr-only">Обновление…</span>}
        <span
          className="relative flex h-10 w-10 items-center justify-center rounded-full bg-black/75 backdrop-blur-md"
          style={{ boxShadow: `0 0 ${state === 'pulling' ? 8 : 14}px rgba(34, 211, 238, 0.65), 0 0 22px rgba(236, 72, 153, 0.4)` }}
        >
          <svg viewBox="0 0 40 40" aria-hidden="true" className={`absolute inset-0 h-full w-full ${refreshing ? 'animate-spin' : ''}`}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#22d3ee" />
                <stop offset="0.4" stopColor="#a855f7" />
                <stop offset="0.75" stopColor="#ec4899" />
                <stop offset="1" stopColor="#facc15" />
              </linearGradient>
            </defs>
            <circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2.5" />
            <circle
              cx="20"
              cy="20"
              r="17"
              fill="none"
              stroke={`url(#${gradientId})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={`${progress * RING} ${RING}`}
              transform="rotate(-90 20 20)"
            />
          </svg>
          <span className={`flash-shimmer flash-bolt h-5 w-3 ${refreshing || state === 'ready' ? 'flash-shimmer-busy' : ''}`} />
        </span>
      </div>
    </div>
  );
}
