import { type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";

interface Props<T> {
  items: T[];
  keyOf: (item: T) => string;
  nameOf: (item: T, index: number) => string;
  /** How many rows move along with this one, itself included */
  lengthOf?: (index: number) => number;
  /** Locked rows can't be dragged or swiped away */
  isFixed?: (item: T) => boolean;
  /** `to` is where it ends up, counting without the rows that moved */
  onMove: (from: number, to: number) => void;
  onRemove: (item: T) => void;
  children: (item: T, index: number) => ReactNode;
}

/** A list whose rows can be dragged into a new order by their grip or moved with the arrow keys, and swiped left to remove. */
export function Sortable<T>({ items, keyOf, nameOf, lengthOf = () => 1, isFixed = () => false, onMove, onRemove, children }: Props<T>) {
  const list = useRef<HTMLUListElement>(null);
  const start = useRef<{ y: number; tops: number[]; heights: number[]; gap: number } | null>(null);
  const [drag, setDrag] = useState<{ from: number; length: number; to: number; by: number } | null>(null);

  const scroller = () => list.current!.closest<HTMLElement>(".drawer-scroll") ?? list.current!.parentElement!;

  function grab(event: PointerEvent<HTMLButtonElement>, from: number) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rows = [...list.current!.children] as HTMLElement[];
    const tops = rows.map((row) => row.offsetTop);
    const heights = rows.map((row) => row.offsetHeight);
    const gap = rows.length > 1 ? tops[1]! - tops[0]! - heights[0]! : 0;
    start.current = { y: event.clientY + scroller().scrollTop, tops, heights, gap };
    setDrag({ from, length: lengthOf(from), to: from, by: 0 });
  }

  function pull(event: PointerEvent) {
    if (!start.current || !drag) return;
    // Near an edge, scroll the list along
    const edge = scroller().getBoundingClientRect();
    if (event.clientY < edge.top + 40) scroller().scrollTop -= 8;
    if (event.clientY > edge.bottom - 40) scroller().scrollTop += 8;

    const { y, tops, heights } = start.current;
    const by = event.clientY + scroller().scrollTop - y;
    const { from, length } = drag;
    const last = from + length - 1;
    const [top, bottom] = [tops[from]! + by, tops[last]! + heights[last]! + by];
    const middle = (i: number) => tops[i]! + heights[i]! / 2;
    const above = tops.filter((_, i) => i < from && middle(i) < top).length;
    const below = tops.filter((_, i) => i > last && middle(i) < bottom).length;
    setDrag({ ...drag, to: above + below, by });
  }

  function drop() {
    start.current = null;
    if (drag && drag.to !== drag.from) onMove(drag.from, drag.to);
    setDrag(null);
  }

  const isHeld = (index: number) => Boolean(drag && index >= drag.from && index < drag.from + drag.length);
  function shift(index: number): number {
    if (!drag || !start.current) return 0;
    const { from, length, to, by } = drag;
    if (isHeld(index)) return by;
    const { tops, heights, gap } = start.current;
    const last = from + length - 1;
    const room = tops[last]! + heights[last]! - tops[from]! + gap;
    if (index > last && index - length < to) return -room;
    if (index < from && index >= to) return room;
    return 0;
  }

  function onKey(event: KeyboardEvent, index: number) {
    const way = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (!way) return;
    event.preventDefault();
    event.stopPropagation();
    const to = index + way;
    if (to >= 0 && to <= items.length - lengthOf(index)) onMove(index, to);
  }

  return (
    <ul ref={list} className={`sortable ${drag ? "dragging" : ""}`}>
      {items.map((item, i) => (
        <li key={keyOf(item)} className={isHeld(i) ? "held" : ""} style={{ transform: drag ? `translateY(${shift(i)}px)` : undefined }}>
          <Swipe disabled={isFixed(item)} onRemove={() => onRemove(item)}>
            <button
              className="grip"
              disabled={isFixed(item)}
              aria-label={`Move ${nameOf(item, i)}. Use the up and down arrows.`}
              onPointerDown={(event) => grab(event, i)}
              onPointerMove={pull}
              onPointerUp={drop}
              onPointerCancel={drop}
              onKeyDown={(event) => onKey(event, i)}
            >
              <svg viewBox="0 0 16 24" aria-hidden="true"><path d="M5 5v.01M11 5v.01M5 12v.01M11 12v.01M5 19v.01M11 19v.01" /></svg>
            </button>
            {children(item, i)}
          </Swipe>
        </li>
      ))}
    </ul>
  );
}

/** How far a row stays open, showing its Remove button, in pixels */
const OPEN = 84;

/** A short swipe left shows Remove. A long one removes straight away. */
function Swipe({ disabled, onRemove, children }: { disabled: boolean; onRemove: () => void; children: ReactNode }) {
  const start = useRef<{ x: number; y: number; by: number; width: number } | null>(null);
  const swiping = useRef(false);
  const [by, setBy] = useState(0);
  const [sliding, setSliding] = useState(false);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    swiping.current = false;
    if (disabled || (event.pointerType === "mouse" && event.button !== 0) || (event.target as Element).closest(".grip")) return;
    start.current = { x: event.clientX, y: event.clientY, by, width: event.currentTarget.offsetWidth };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!start.current) return;
    const [dx, dy] = [event.clientX - start.current.x, event.clientY - start.current.y];
    if (!swiping.current) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      swiping.current = true;
      setSliding(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setBy(Math.max(-start.current.width, Math.min(0, start.current.by + dx)));
  }
  function finish(event: PointerEvent, cancelled = false) {
    const from = start.current;
    start.current = null;
    setSliding(false);
    if (!from || !swiping.current) return;
    const end = cancelled ? from.by : from.by + event.clientX - from.x;
    if (end < -from.width * 0.6) {
      setBy(-from.width);
      setTimeout(onRemove, 160);
    } else setBy(end < -OPEN / 2 ? -OPEN : 0);
  }
  /** Letting go of a swipe isn't a tap, and a tap on an open row closes it */
  function onClickCapture(event: MouseEvent) {
    if (!swiping.current && by === 0) return;
    event.stopPropagation();
    event.preventDefault();
    if (!swiping.current) setBy(0);
    swiping.current = false;
  }

  return (
    <div className={`swipe ${by < 0 ? "open" : ""}`}>
      <button className="swipe-remove" tabIndex={by < 0 ? 0 : -1} aria-hidden={by === 0} onClick={onRemove}>Remove</button>
      <div
        className={`swipe-row ${sliding ? "sliding" : ""}`}
        style={{ transform: by ? `translateX(${by}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finish(event)}
        onPointerCancel={(event) => finish(event, true)}
        onClickCapture={onClickCapture}
      >
        {children}
      </div>
    </div>
  );
}
