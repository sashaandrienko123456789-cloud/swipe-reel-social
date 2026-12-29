import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { setMuted } from '@/lib/sound';
import { swipeStep } from '@/lib/swipe';

type Props<T extends { id: string }> = {
  items: T[];
  index: number;
  onIndexChange: (index: number) => void;
  /** `offset` is the card's distance from the one on screen: -1 previous, 0 current, 1 next. */
  renderItem: (item: T, active: boolean, offset: number) => ReactNode;
  keyboard?: boolean | undefined;
};

const DRAG_START_PX = 6;
const SETTLE = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';

/** Vertical swipe feed that keeps only the previous, current and next card mounted; the cards decide what to load. */
export default function SwipeFeed<T extends { id: string }>({ items, index, onIndexChange, renderItem, keyboard = true }: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ y: number; id: number; moved: boolean; startedAt: number } | null>(null);
  const suppressClick = useRef(false);
  const wheelLockedUntil = useRef(0);
  const last = items.length - 1;

  const go = useCallback(
    (delta: number) => {
      const next = Math.max(0, Math.min(last, index + delta));
      if (next !== index) onIndexChange(next);
    },
    [index, last, onIndexChange]
  );

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (event.key === 'ArrowDown') go(1);
      if (event.key === 'ArrowUp') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, keyboard]);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    gesture.current = { y: event.clientY, id: event.pointerId, moved: false, startedAt: event.timeStamp };
    suppressClick.current = false;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    let dy = event.clientY - current.y;
    if (!current.moved) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      current.moved = true;
      try {
        containerRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // capture is best effort
      }
    }
    if ((index === 0 && dy > 0) || (index === last && dy < 0)) dy *= 0.3;
    // The finger moves the feed directly, without redrawing the videos on every pixel.
    const track = trackRef.current;
    if (track) {
      track.style.transition = 'none';
      track.style.transform = `translate3d(0, ${dy}px, 0)`;
    }
  }

  function endGesture(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    const track = trackRef.current;
    if (track) {
      track.style.transition = SETTLE;
      track.style.transform = 'translate3d(0, 0, 0)';
    }
    if (cancelled) return;
    const dy = event.clientY - current.y;
    setMuted(false);
    const step = swipeStep(dy, event.timeStamp - current.startedAt, containerRef.current?.clientHeight ?? 600);
    if (step !== 0) go(step);
  }

  function onWheel(event: WheelEvent<HTMLDivElement>) {
    if (Math.abs(event.deltaY) < 20 || Date.now() < wheelLockedUntil.current) return;
    wheelLockedUntil.current = Date.now() + 800;
    go(event.deltaY > 0 ? 1 : -1);
  }

  return (
    <div
      ref={containerRef}
      data-testid="swipe-feed"
      className="relative h-full w-full touch-none select-none overflow-hidden bg-black"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endGesture(event, false)}
      onPointerCancel={(event) => endGesture(event, true)}
      onWheel={onWheel}
      onClickCapture={(event) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.stopPropagation();
      }}
    >
      <div ref={trackRef} className="absolute inset-0 will-change-transform">
      {items.map((item, itemIndex) =>
        Math.abs(itemIndex - index) <= 1 ? (
          <div
            key={item.id}
            className="absolute inset-0"
            style={{
              transform: `translate3d(0, ${(itemIndex - index) * 100}%, 0)`,
              transition: SETTLE,
            }}
          >
            {renderItem(item, itemIndex === index, itemIndex - index)}
          </div>
        ) : null
      )}
      </div>
    </div>
  );
}
