import { type MouseEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Icon } from "./controls";
import { type Group, type Member, arrange, lengthOf, linesOf } from "./groups";
import { Sortable } from "./Sortable";

/** How a tap changes what's picked. "sweep" is holding and dragging over several. */
export type Pick = "only" | "add" | "sweep";

const HOLD = 350;
const DOUBLE = 400;

const lockedIcon = "M8 15H24V27H8ZM11 15V11A5 5 0 0 1 21 11V15";
const unlockedIcon = "M8 15H24V27H8ZM12 15V10A4 4 0 0 1 20 8";

interface Props<T> {
  /** In the order they're listed */
  items: T[];
  groups: Group[];
  picked: Set<string>;
  /** Shows tick boxes, and every tap adds or takes away */
  picking: boolean;
  onPick: (ids: string[], how: Pick) => void;
  nameOf: (item: T) => string;
  /** The name it was given, if it has one */
  givenName: (item: T) => string | null;
  onRename: (what: T | Group, name: string) => void;
  isLocked: (item: T) => boolean;
  onLock: (items: T[], locked: boolean) => void;
  onArrange: (order: T[], moved: T[], groupId: string | null) => void;
  onRemove: (items: T[]) => void;
  picture: (item: T) => ReactNode;
}

/** Layers or pages, in groups that open and close. */
export function GroupedList<T extends Member & { is_locked: boolean }>({ items, groups, picked, picking, onPick, nameOf, givenName, onRename, isLocked, onLock, onArrange, onRemove, picture }: Props<T>) {
  const [closed, setClosed] = useState(new Set<string>());
  const lastTapped = useRef<string | null>(null);
  const lastTap = useRef({ key: "", time: 0 });
  const [renaming, setRenaming] = useState<string | null>(null);
  const lines = linesOf(items, groups, closed);
  type OneLine = (typeof lines)[number];

  const label = (line: OneLine) => (line.heading ? line.group!.name : nameOf(line.members[0]!));
  const fixed = (line: OneLine) => Boolean(line.heading && line.group!.is_locked) || line.members.every(isLocked);

  function toggle(id: string) {
    const next = new Set(closed);
    if (!next.delete(id)) next.add(id);
    setClosed(next);
  }

  const area = useRef<HTMLDivElement>(null);
  const sweep = useRef<{ key: string; x: number; y: number; on: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const swept = useRef(false);

  // While sweeping, a finger shouldn't scroll the list. React's own touch handlers aren't allowed to stop that.
  useEffect(() => {
    const element = area.current!;
    const stay = (event: TouchEvent) => sweep.current?.on && event.preventDefault();
    element.addEventListener("touchmove", stay, { passive: false });
    return () => {
      clearTimeout(sweep.current?.timer);
      element.removeEventListener("touchmove", stay);
    };
  }, []);

  function pickThrough(key: string) {
    const [from, to] = [lines.findIndex((line) => line.key === sweep.current?.key), lines.findIndex((line) => line.key === key)];
    if (from < 0 || to < 0) return;
    const between = lines.slice(Math.min(from, to), Math.max(from, to) + 1);
    onPick([...new Set(between.flatMap((line) => line.members.map((member) => member.id)))], "sweep");
  }
  function startSweep() {
    if (!sweep.current) return;
    sweep.current.on = true;
    swept.current = true;
    pickThrough(sweep.current.key);
  }
  function onDown(event: PointerEvent) {
    swept.current = false;
    const target = event.target as Element;
    const key = target.closest<HTMLElement>("[data-line]")?.dataset.line;
    if (!key || target.closest(".lock, .fold, input") || (event.pointerType === "mouse" && event.button !== 0)) return;
    clearTimeout(sweep.current?.timer);
    sweep.current = { key, x: event.clientX, y: event.clientY, on: false, timer: setTimeout(startSweep, HOLD) };
  }
  function onMove(event: PointerEvent) {
    const now = sweep.current;
    if (!now) return;
    if (!now.on) {
      const [across, down] = [Math.abs(event.clientX - now.x), Math.abs(event.clientY - now.y)];
      if (Math.max(across, down) < 8) return;
      clearTimeout(now.timer);
      // A mouse doesn't scroll by dragging, so there's no need to hold first. Sideways is a swipe.
      if (event.pointerType === "mouse" && down > across) startSweep();
      else sweep.current = null;
      return;
    }
    event.stopPropagation(); // or the row would think it's being swiped
    const scroller = area.current!.closest(".drawer-scroll");
    if (scroller) {
      const edge = scroller.getBoundingClientRect();
      if (event.clientY < edge.top + 36) scroller.scrollTop -= 8;
      if (event.clientY > edge.bottom - 36) scroller.scrollTop += 8;
    }
    const edge = area.current!.getBoundingClientRect();
    const under = document.elementFromPoint(edge.left + edge.width / 2, event.clientY)?.closest<HTMLElement>("[data-line]")?.dataset.line;
    if (under) pickThrough(under);
  }
  function endSweep() {
    clearTimeout(sweep.current?.timer);
    sweep.current = null;
  }

  function tap(event: MouseEvent, line: OneLine) {
    const time = Date.now();
    const again = lastTap.current.key === line.key && time - lastTap.current.time < DOUBLE;
    lastTap.current = { key: line.key, time };
    if (again && !picking && !fixed(line)) return setRenaming(line.key);

    const from = lines.findIndex((other) => other.key === lastTapped.current);
    lastTapped.current = line.key;
    if (event.shiftKey && from >= 0) {
      const to = lines.indexOf(line);
      const between = lines.slice(Math.min(from, to), Math.max(from, to) + 1);
      onPick([...new Set(between.flatMap((one) => one.members.map((member) => member.id)))], "only");
    } else {
      onPick(line.members.map((member) => member.id), picking || event.ctrlKey || event.metaKey ? "add" : "only");
    }
  }

  return (
    <div
      ref={area}
      onPointerDownCapture={onDown}
      onPointerMoveCapture={onMove}
      onPointerUpCapture={endSweep}
      onPointerCancelCapture={endSweep}
      onClickCapture={(event) => {
        if (!swept.current) return;
        // Letting go after dragging over several isn't a tap
        swept.current = false;
        event.stopPropagation();
        event.preventDefault();
      }}
    >
      <Sortable
        items={lines}
        keyOf={(line) => line.key}
        nameOf={label}
        lengthOf={(i) => lengthOf(lines, i)}
        isFixed={fixed}
        onMove={(from, to) => {
          const { order, moved, group_id } = arrange(lines, from, to);
          const same = order.every((one, i) => one.id === items[i]?.id) && moved.every((one) => one.group_id === group_id);
          if (!same) onArrange(order, moved, group_id);
        }}
        onRemove={(line) => onRemove(line.members)}
      >
        {(line) => {
          const on = line.members.length > 0 && line.members.every((member) => picked.has(member.id));
          const isOpen = line.heading && !closed.has(line.group!.id);
          return (
            <div data-line={line.key} className={`line ${line.heading ? "heading" : line.group ? "inside" : ""}`}>
              {line.heading && (
                <button className={`fold ${isOpen ? "open" : ""}`} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${label(line)}`} onClick={() => toggle(line.group!.id)}>
                  <Icon d="M12 8L20 16L12 24" />
                </button>
              )}
              {renaming === line.key ? (
                <div className="line-main">
                  {!line.heading && picture(line.members[0]!)}
                  <RenameField
                    value={(line.heading ? line.group!.name : givenName(line.members[0]!)) ?? ""}
                    placeholder={label(line)}
                    onDone={(name) => {
                      setRenaming(null);
                      const what = line.heading ? line.group! : line.members[0]!;
                      if (name !== null && name !== ((line.heading ? line.group!.name : givenName(line.members[0]!)) ?? "")) onRename(what, name);
                    }}
                  />
                </div>
              ) : (
                <button className="line-main" aria-pressed={on} title="Double-click to rename" onClick={(event) => tap(event, line)}>
                  {picking && <span className="tick" aria-hidden="true" />}
                  {!line.heading && picture(line.members[0]!)}
                  <span className="line-name">{label(line)}</span>
                  {line.heading && <small>{line.members.length}</small>}
                </button>
              )}
              <button className="lock" aria-pressed={fixed(line)} aria-label={`${fixed(line) ? "Unlock" : "Lock"} ${label(line)}`} onClick={() => onLock(line.members, !fixed(line))}>
                <Icon d={fixed(line) ? lockedIcon : unlockedIcon} />
              </button>
            </div>
          );
        }}
      </Sortable>
    </div>
  );
}

/** Saves on Enter or when you leave it. Escape gives up. */
function RenameField({ value, placeholder, onDone }: { value: string; placeholder: string; onDone: (name: string | null) => void }) {
  const [text, setText] = useState(value);
  const done = useRef(false);
  function finish(name: string | null) {
    if (done.current) return;
    done.current = true;
    onDone(name);
  }
  return (
    <input
      className="rename"
      aria-label="New name"
      autoFocus
      onFocus={(event) => event.target.select()}
      value={text}
      placeholder={placeholder}
      maxLength={60}
      enterKeyHint="done"
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(text.trim())}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") finish(text.trim());
        if (event.key === "Escape") finish(null);
      }}
    />
  );
}
