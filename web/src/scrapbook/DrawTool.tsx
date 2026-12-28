import { type ReactNode, useEffect, useRef } from "react";
import { Icon } from "./controls";

/** How long to rest a finger on it, or a mouse over it, before the shapes open */
const HOLD = 350;
const HOVER = 180;
/** Long enough to move the mouse from the button up to the menu */
const LEAVE = 350;

/**
 * Tapping it starts drawing. Holding it, or resting the mouse on it, opens the brush and shapes.
 * `children` is that menu, while it's open.
 */
export function DrawTool({ open, canHover, onDraw, onOpen, onClose }: {
  open: boolean;
  /** False while another menu is open, so passing over this one doesn't replace it */
  canHover: boolean;
  onDraw: () => void;
  onOpen: (how: "hover" | "hold") => void;
  onClose: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = useRef({ x: 0, y: 0 });
  /** The finger opened the menu, so letting go isn't a tap too */
  const held = useRef(false);
  /** The mouse has been noticed since it came over the button */
  const resting = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wait = (time: number, then: () => void) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(then, time);
  };

  return (
    <button
      className="green draw-tool"
      aria-expanded={open}
      aria-haspopup="true"
      title="Click to draw. Rest here for shapes."
      onContextMenu={(event) => event.preventDefault()}
      onPointerEnter={(event) => {
        start.current = { x: event.clientX, y: event.clientY };
        resting.current = false;
      }}
      onPointerLeave={(event) => event.pointerType === "mouse" && clearTimeout(timer.current)}
      onPointerDown={(event) => {
        held.current = false;
        resting.current = true;
        start.current = { x: event.clientX, y: event.clientY };
        if (event.pointerType === "mouse") return clearTimeout(timer.current);
        wait(HOLD, () => {
          held.current = true;
          navigator.vibrate?.(12);
          onOpen("hold");
        });
      }}
      onPointerMove={(event) => {
        const moved = Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y);
        if (event.pointerType !== "mouse") {
          if (moved > 10) clearTimeout(timer.current);
        } else if (moved > 2 && canHover && !resting.current && event.buttons === 0) {
          // Only once the mouse moves: this button can also turn up underneath one that's sitting still
          resting.current = true;
          wait(HOVER, () => onOpen("hover"));
        }
      }}
      onPointerUp={() => clearTimeout(timer.current)}
      onPointerCancel={() => clearTimeout(timer.current)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "ArrowUp") onOpen("hold");
        else onClose();
      }}
      onClick={() => {
        clearTimeout(timer.current);
        if (!held.current) onDraw();
        held.current = false;
      }}
    >
      <Icon d="M5 27C11 27 9 21 14 19L25 7L28 10L17 21C16 25 11 28 5 27" />
      Draw
    </button>
  );
}

/** Closes what's inside once the mouse has left both it and the button. */
export function HoverArea({ active, onLeave, children }: { active: boolean; onLeave: () => void; children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef(onLeave);
  latest.current = onLeave;
  useEffect(() => {
    if (!active) return;
    function onMove(event: PointerEvent) {
      // Dragging a shape onto the page leaves the menu on purpose
      const isNear = event.buttons > 0 || (event.target as Element).closest?.(".tray, .draw-tool");
      if (isNear) {
        clearTimeout(timer.current);
        timer.current = undefined;
      } else timer.current ??= setTimeout(() => latest.current(), LEAVE);
    }
    document.addEventListener("pointermove", onMove);
    return () => {
      document.removeEventListener("pointermove", onMove);
      clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [active]);
  return children;
}
