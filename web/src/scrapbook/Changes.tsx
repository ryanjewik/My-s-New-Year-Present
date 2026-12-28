import { useEffect, useRef } from "react";
import type { Profile } from "../lib/data";
import { type PageChange, condense } from "./pageLog";

/** The entry for how a page was before anything in the log */
export const START = "start";

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
export const timeOf = (change: PageChange) => new Date(change.created_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export function dayOf(change: PageChange): string {
  const [date, today] = [new Date(change.created_at), new Date()];
  if (sameDay(date, today)) return "Today";
  if (sameDay(date, new Date(today.getTime() - 86_400_000))) return "Yesterday";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: date.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

/** What's been done to a page, newest first. Tapping an entry shows the page as it was then. */
export function Changes({ changes, isAll, failed, onMore, people, showing, onShow }: {
  changes: PageChange[] | null;
  /** Whether everything has been loaded */
  isAll: boolean;
  /** Loads some older ones */
  onMore: () => void;
  failed: boolean;
  people: Map<string, Profile>;
  /** The entry being shown, if it isn't the page as it is now */
  showing: string | null;
  onShow: (id: string | null) => void;
}) {
  // The end of the list coming into view loads some more
  const end = useRef<HTMLLIElement>(null);
  const more = useRef(onMore);
  more.current = onMore;
  const count = changes?.length;
  useEffect(() => {
    if (!end.current) return;
    const watcher = new IntersectionObserver(([seen]) => seen!.isIntersecting && more.current(), { root: end.current.closest(".drawer-scroll"), rootMargin: "300px" });
    watcher.observe(end.current);
    return () => watcher.disconnect();
  }, [count, isAll]);

  if (!changes) return <div className="drawer-scroll"><p>{failed ? "Couldn't load the changes. Check your connection." : "Loading changes..."}</p></div>;
  if (changes.length === 0) return <div className="drawer-scroll"><p>Nothing here yet. Whatever either of you changes on this page from now on is listed here, and you can go back to any point.</p></div>;

  const entries = condense(changes);
  return (
    <div className="drawer-scroll">
      <ol className="changes">
        {entries.map(({ change, count }, i) => {
          const person = people.get(change.created_by ?? "");
          const day = dayOf(change);
          const newDay = i === 0 || dayOf(entries[i - 1]!.change) !== day;
          // The newest one is the page as it is now
          const isOn = i === 0 ? showing === null : showing === change.id;
          return (
            <li key={change.id}>
              {newDay && <h3>{day}</h3>}
              <button className="change" aria-pressed={isOn} onClick={() => onShow(i === 0 ? null : change.id)}>
                <i style={{ background: person?.color }} aria-hidden="true" />
                <span>
                  {change.summary}{count > 1 && ` (${count} times)`}
                  <small>{[person?.display_name, timeOf(change), i === 0 && "now"].filter(Boolean).join(", ")}</small>
                </span>
              </button>
            </li>
          );
        })}
        {!isAll && <li ref={end} className="loading-more" role="status">{failed ? <>Couldn't load more. <button className="link" onClick={onMore}>Try again</button></> : "Loading more..."}</li>}
        {isAll && <li>
          <button className="change" aria-pressed={showing === START} onClick={() => onShow(START)}>
            <i aria-hidden="true" />
            <span>Before all of this</span>
          </button>
        </li>}
      </ol>
    </div>
  );
}
