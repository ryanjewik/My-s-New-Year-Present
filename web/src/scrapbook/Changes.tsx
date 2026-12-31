import { useEffect, useRef } from "react";
import { usePeople } from "../lib/people";
import { Avatar } from "../pages/Avatar";
import { Loading } from "../pages/Loading";
import type { BookPage } from "./geometry";
import { Icon } from "./controls";
import { type PageChange, condense, goneSince } from "./pageLog";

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

/** Going back to an earlier point is a change too, and stands out in the list */
const isReturn = (change: PageChange) => change.summary.startsWith("Went back to");

export type Scope = "page" | "book";

/** What's been done to a page or to the whole book, newest first. Tapping an entry shows how it was then. */
export function Changes({ scope, onScope, pages, onBringBack, changes, isAll, failed, onMore, showing, onShow }: {
  scope: Scope;
  onScope: (scope: Scope) => void;
  /** The pages in the book now */
  pages: BookPage[];
  onBringBack: (change: PageChange) => void;
  changes: PageChange[] | null;
  /** Whether everything has been loaded */
  isAll: boolean;
  /** Loads some older ones */
  onMore: () => void;
  failed: boolean;
  /** The entry being shown, if it isn't the page as it is now */
  showing: string | null;
  onShow: (id: string | null) => void;
}) {
  const { people } = usePeople();
  const tabs = (
    <div className="chips scopes">
      <button aria-pressed={scope === "page"} onClick={() => onScope("page")}>This page</button>
      <button aria-pressed={scope === "book"} onClick={() => onScope("book")}>Whole book</button>
    </div>
  );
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

  if (!changes) return <>{tabs}<div className="drawer-scroll">{failed ? <p>Couldn't load the changes. Check your connection.</p> : <Loading inline label="Loading changes" />}</div></>;
  if (changes.length === 0) {
    return (
      <>
        {tabs}
        <div className="drawer-scroll">
          <p>{scope === "page"
            ? "Nothing here yet. Whatever either of you changes on this page from now on is listed here, and you can go back to any point."
            : "Nothing here yet. Pages that are added, removed, moved or renamed from now on are listed here, and removed ones can be brought back."}</p>
        </div>
      </>
    );
  }

  const entries = condense(changes);
  return (
    <>
      {tabs}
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
                <button className={`change ${isReturn(change) ? "return" : ""}`} aria-pressed={isOn} onClick={() => onShow(i === 0 ? null : change.id)}>
                  {person ? <Avatar person={person} /> : <i aria-hidden="true" />}
                  <span>
                    {person && <b>{person.display_name} </b>}
                    {person ? change.summary[0]!.toLowerCase() + change.summary.slice(1) : change.summary}{count > 1 && ` (${count} times)`}
                    <small>{isReturn(change) && <Icon d="M8 13H20A6 6 0 0 1 20 25H12M8 13L13 8M8 13L13 18" />}{[timeOf(change), i === 0 && "now"].filter(Boolean).join(", ")}</small>
                  </span>
                </button>
                {scope === "book" && goneSince(change, pages).length > 0 && (
                  <button className="button quiet bring-back" onClick={() => onBringBack(change)}>Bring back</button>
                )}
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
    </>
  );
}
