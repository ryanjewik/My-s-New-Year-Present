import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";

const SHORTEST = 56;

/** A list that scrolls, with a bar big enough to drag with a finger. */
export function FingerScroll({ className = "", children }: { className?: string; children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  /** Where on the thumb it was grabbed */
  const grip = useRef<number | null>(null);

  // Moved by hand rather than through React, so it keeps up with the finger
  useEffect(() => {
    const [view, track, handle] = [list.current!, bar.current!, thumb.current!];
    function draw() {
      const hidden = view.scrollHeight - view.clientHeight;
      track.hidden = hidden < 8;
      if (track.hidden) return;
      const size = Math.max(SHORTEST, (track.clientHeight * view.clientHeight) / view.scrollHeight);
      handle.style.height = `${size}px`;
      handle.style.translate = `0 ${Math.max(0, Math.min(1, view.scrollTop / hidden)) * (track.clientHeight - size)}px`;
    }
    draw();
    view.addEventListener("scroll", draw, { passive: true });
    const sizes = new ResizeObserver(draw);
    sizes.observe(view);
    sizes.observe(view.firstElementChild!);
    return () => {
      view.removeEventListener("scroll", draw);
      sizes.disconnect();
    };
  }, []);

  function follow(event: PointerEvent) {
    if (grip.current === null) return;
    const [view, track] = [list.current!, bar.current!];
    const edge = track.getBoundingClientRect();
    const room = edge.height - thumb.current!.offsetHeight;
    view.scrollTop = ((event.clientY - edge.top - grip.current) / room) * (view.scrollHeight - view.clientHeight);
  }
  const letGo = () => {
    grip.current = null;
    bar.current?.classList.remove("held");
  };

  return (
    <div className={`finger-scroll ${className}`}>
      <div className="finger-list" ref={list}><div>{children}</div></div>
      {/* The list itself can still be scrolled with a keyboard, so this is only for pointers */}
      <div
        className="finger-bar"
        ref={bar}
        aria-hidden="true"
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const handle = thumb.current!.getBoundingClientRect();
          const isOnThumb = event.clientY >= handle.top && event.clientY <= handle.bottom;
          grip.current = isOnThumb ? event.clientY - handle.top : handle.height / 2;
          event.currentTarget.classList.add("held");
          follow(event);
        }}
        onPointerMove={follow}
        onPointerUp={letGo}
        onPointerCancel={letGo}
      >
        <div className="finger-thumb" ref={thumb} />
      </div>
    </div>
  );
}
