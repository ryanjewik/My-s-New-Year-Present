import { type ReactNode, useEffect, useRef, useState } from "react";
import { play } from "../lib/sounds";
import type { BookPage } from "./geometry";

/** How long a page takes to turn. Matches .turner in app.css. */
const TURN = 700;

interface Spread {
  /** Where its first page sits in the book */
  at: number;
  ids: string[];
}

/** The open book: one page on phones, two side by side when there's room, with pages that turn. */
export function Book({ pages, first, twoUp, current, sheet, onAdd }: {
  pages: BookPage[];
  first: number;
  twoUp: boolean;
  current: BookPage;
  /** Draws a page. It can only be touched when it's `live`, not mid-turn. */
  sheet: (page: BookPage, live: boolean) => ReactNode;
  onAdd: () => void;
}) {
  const size = twoUp ? 2 : 1;
  const now: Spread = { at: first, ids: pages.slice(first, first + size).map((page) => page.id) };
  const key = `${size}:${now.ids.join()}`;
  const [seen, setSeen] = useState({ key, spread: now, size });
  const [turning, setTurning] = useState<{ from: Spread; way: "onward" | "backward" } | null>(null);

  if (seen.key !== key) {
    setSeen({ key, spread: now, size });
    // Only turn a page when someone moved through the book, not when pages were moved or removed
    const from = seen.spread;
    const moved = seen.size === size && from.at !== first && pages[from.at]?.id === from.ids[0];
    setTurning(moved && !matchMedia("(prefers-reduced-motion: reduce)").matches ? { from, way: first > from.at ? "onward" : "backward" } : null);
  }
  const shown = useRef(first);
  useEffect(() => {
    if (shown.current !== first) play("page");
    shown.current = first;
  }, [first]);
  useEffect(() => {
    if (!turning) return;
    const timer = setTimeout(() => setTurning(null), TURN);
    return () => clearTimeout(timer);
  }, [turning]);

  const byId = (id: string | undefined) => pages.find((page) => page.id === id);
  const [left, right] = now.ids.map(byId);
  const [oldLeft, oldRight] = (turning?.from.ids ?? []).map(byId);

  const side = (page: BookPage | undefined) =>
    page ? sheet(page, !turning) : <button className="blank-page" onClick={onAdd} disabled={Boolean(turning)}>Add a page</button>;

  const onward = turning?.way === "onward";
  // While a page turns, what's under it is already the other spread
  const under = !turning ? [left, right]
    : twoUp ? (onward ? [oldLeft, right] : [left, oldRight])
    : [onward ? left : oldLeft];
  const front = twoUp ? (onward ? oldRight : oldLeft) : (onward ? oldLeft : left);
  const back = twoUp ? (onward ? left : right) : undefined;

  return (
    <div className={`book ${twoUp ? "two" : "one"}`}>
      <div className="book-cover" aria-hidden="true" />
      {Array.from({ length: size }, (_, i) => (
        <div key={i} className={`half ${twoUp && !turning && under[i] && under[i] === current ? "current" : ""}`}>{side(under[i])}</div>
      ))}
      {turning && (
        <div className={`turner ${turning.way}`} aria-hidden="true">
          <div className="face">{side(front)}</div>
          <div className="face back">{twoUp ? side(back) : <div className="paper-back" />}</div>
        </div>
      )}
      <div className="rings" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>
    </div>
  );
}
