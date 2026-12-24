import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { setMuted } from '@/lib/sound';

type Props<T extends { id: string }> = {
  items: T[];
  index: number;
  onIndexChange: (index: number) => void;
  renderItem: (item: T, active: boolean) => ReactNode;
  keyboard?: boolean | undefined;
};

const DRAG_START_PX = 10;

/** Vertical swipe feed that keeps only the previous, current and next item mounted. */
export default function SwipeFeed<T extends { id: string }>({ items, index, onIndexChange, renderItem, keyboard = true }: Props<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ y: number; id: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const wheelLockedUntil = useRef(0);
  const [drag, setDrag] = useState(0);
  const [dragging, setDragging] = useState(false);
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
    gesture.current = { y: event.clientY, id: event.pointerId, moved: false };
    suppressClick.current = false;
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    let dy = event.clientY - current.y;
    if (!current.moved) {
      if (Math.abs(dy) < DRAG_START_PX) return;
      current.moved = true;
      setDragging(true);
      try {
        containerRef.current?.setPointerCapture(event.pointerId);
      } catch {
        // capture is best effort
      }
    }
    if ((index === 0 && dy > 0) || (index === last && dy < 0)) dy *= 0.3;
    setDrag(dy);
  }

  function endGesture(event: PointerEvent<HTMLDivElement>, cancelled: boolean) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    gesture.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    setDragging(false);
    setDrag(0);
    if (cancelled) return;
    const dy = event.clientY - current.y;
    const threshold = Math.min(90, (containerRef.current?.clientHeight ?? 600) * 0.15);
    setMuted(false);
    if (dy < -threshold) go(1);
    else if (dy > threshold) go(-1);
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
      {items.map((item, itemIndex) =>
        Math.abs(itemIndex - index) <= 1 ? (
          <div
            key={item.id}
            className="absolute inset-0"
            style={{
              transform: `translate3d(0, calc(${(itemIndex - index) * 100}% + ${drag}px), 0)`,
              transition: dragging ? 'none' : 'transform 300ms cubic-bezier(0.2, 0.8, 0.2, 1)',
            }}
          >
            {renderItem(item, itemIndex === index)}
          </div>
        ) : null
      )}
    </div>
  );
}
