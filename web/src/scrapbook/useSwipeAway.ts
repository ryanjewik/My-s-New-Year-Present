import { type TouchEvent, useRef } from "react";

/** Far enough to mean it */
const FAR = 70;
/** Or a quick flick, in pixels per millisecond */
const FAST = 0.5;

/** Things inside a panel that use the same movement for something else */
const busy = {
  left: ".swipe, .grip, input, select, dialog",
  down: ".finger-bar, input, select, dialog",
};

/** Lets a finger push a panel away. Put what it returns on the panel. */
export function useSwipeAway(way: "left" | "down", onAway: () => void) {
  const start = useRef<{ x: number; y: number; time: number; going: boolean } | null>(null);

  function settle(panel: HTMLElement) {
    if (start.current?.going) {
      panel.style.transition = "translate 180ms ease-out";
      panel.style.translate = "";
    }
    start.current = null;
  }
  const measure = (event: TouchEvent) => {
    const finger = event.changedTouches[0]!;
    const [x, y] = [finger.clientX - start.current!.x, finger.clientY - start.current!.y];
    return way === "left" ? { along: -x, across: Math.abs(y) } : { along: y, across: Math.abs(x) };
  };

  return {
    onTouchStart(event: TouchEvent<HTMLElement>) {
      const target = event.target as Element;
      const list = target.closest(".finger-list");
      // A list that's partway down scrolls back up instead
      if (event.touches.length > 1 || target.closest(busy[way]) || (way === "down" && list && list.scrollTop > 0)) return settle(event.currentTarget);
      const finger = event.touches[0]!;
      start.current = { x: finger.clientX, y: finger.clientY, time: event.timeStamp, going: false };
    },
    onTouchMove(event: TouchEvent<HTMLElement>) {
      if (!start.current) return;
      // Something was picked up to drag onto the page
      if (document.querySelector(".drag-ghost")) return settle(event.currentTarget);
      const { along, across } = measure(event);
      if (!start.current.going) {
        if (Math.max(Math.abs(along), across) < 10) return;
        if (along < across * 1.3) return void (start.current = null);
        start.current.going = true;
        event.currentTarget.style.transition = "none";
      }
      const by = Math.max(0, along);
      event.currentTarget.style.translate = way === "left" ? `${-by}px 0` : `0 ${by}px`;
    },
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      if (!start.current?.going) return void (start.current = null);
      const { along } = measure(event);
      const speed = along / Math.max(1, event.timeStamp - start.current.time);
      if (along < FAR && !(speed > FAST && along > 25)) return settle(event.currentTarget);
      start.current = null;
      event.currentTarget.style.transition = event.currentTarget.style.translate = "";
      onAway();
    },
    onTouchCancel: (event: TouchEvent<HTMLElement>) => settle(event.currentTarget),
  };
}
