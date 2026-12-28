import { type MouseEvent, type ReactNode, useRef, useState } from "react";
import { Icon } from "./controls";
import { type Group, type Member, arrange, lengthOf, linesOf } from "./groups";
import { Sortable } from "./Sortable";

/** How a tap changes what's picked */
export type Pick = "only" | "add";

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
  isLocked: (item: T) => boolean;
  onLock: (items: T[], locked: boolean) => void;
  onArrange: (order: T[], moved: T[], groupId: string | null) => void;
  onRemove: (items: T[]) => void;
  picture: (item: T) => ReactNode;
}

/** Layers or pages, in groups that open and close. */
export function GroupedList<T extends Member & { is_locked: boolean }>({ items, groups, picked, picking, onPick, nameOf, isLocked, onLock, onArrange, onRemove, picture }: Props<T>) {
  const [closed, setClosed] = useState(new Set<string>());
  const lastTapped = useRef<string | null>(null);
  const lines = linesOf(items, groups, closed);
  type OneLine = (typeof lines)[number];

  const label = (line: OneLine) => (line.heading ? line.group!.name : nameOf(line.members[0]!));
  const fixed = (line: OneLine) => Boolean(line.heading && line.group!.is_locked) || line.members.every(isLocked);

  function toggle(id: string) {
    const next = new Set(closed);
    if (!next.delete(id)) next.add(id);
    setClosed(next);
  }

  function tap(event: MouseEvent, line: OneLine) {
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
          <div className={`line ${line.heading ? "heading" : line.group ? "inside" : ""}`}>
            {line.heading && (
              <button className={`fold ${isOpen ? "open" : ""}`} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${label(line)}`} onClick={() => toggle(line.group!.id)}>
                <Icon d="M12 8L20 16L12 24" />
              </button>
            )}
            <button className="line-main" aria-pressed={on} onClick={(event) => tap(event, line)}>
              {picking && <span className="tick" aria-hidden="true" />}
              {!line.heading && picture(line.members[0]!)}
              <span className="line-name">{label(line)}</span>
              {line.heading && <small>{line.members.length}</small>}
            </button>
            <button className="lock" aria-pressed={fixed(line)} aria-label={`${fixed(line) ? "Unlock" : "Lock"} ${label(line)}`} onClick={() => onLock(line.members, !fixed(line))}>
              <Icon d={fixed(line) ? lockedIcon : unlockedIcon} />
            </button>
          </div>
        );
      }}
    </Sortable>
  );
}
