import { useEffect, useRef, useState } from "react";
import type { Profile } from "../lib/data";
import { type LiveMessage, type Line, openLine } from "../lib/live";
import { usePeople } from "../lib/people";

/** Says "still here" this often, and counts someone as gone after missing two */
const HERE_EVERY = 20_000;
const GONE_AFTER = 50_000;
/** Smooth enough with the cursor gliding in between, without a flood of messages */
const CURSOR_EVERY = 110;
const IDLE_AFTER = 6000;

export interface Guest {
  person: Profile;
  page: string;
  /** Where their cursor is on that page. Missing until they move it. */
  cursor?: { x: number; y: number; idle: boolean };
}

/** The other person, while they have the scrapbook open too. */
export function useTogether(page: string | null, saves: number, onChanged: () => void) {
  const { me, people } = usePeople();
  const [guest, setGuest] = useState<{ who: string; page: string; cursor?: { x: number; y: number; idle: boolean } } | null>(null);
  const line = useRef<Line | null>(null);
  const latest = useRef({ page, onChanged, hasGuest: false });
  latest.current = { page, onChanged, hasGuest: guest !== null };

  useEffect(() => {
    if (!me) return;
    let [leaving, idling]: (ReturnType<typeof setTimeout> | undefined)[] = [];
    const say = (message: LiveMessage) => line.current?.send(message);
    const sayHere = () => latest.current.page && !document.hidden && say({ who: me, kind: "here", page: latest.current.page });

    function hear(message: LiveMessage) {
      // Our own other phone or computer isn't company
      if (message.who === me) return;
      if (message.kind === "changed") return latest.current.onChanged();
      clearTimeout(leaving);
      if (message.kind === "gone") return setGuest(null);
      leaving = setTimeout(() => setGuest(null), GONE_AFTER);
      // They've just arrived, so tell them we're here too
      if (!latest.current.hasGuest) {
        latest.current.hasGuest = true;
        sayHere();
      }
      if (message.kind === "here") {
        setGuest((old) => ({ who: message.who, page: message.page, cursor: old?.page === message.page ? old.cursor : undefined }));
      } else {
        clearTimeout(idling);
        idling = setTimeout(() => setGuest((old) => old && { ...old, cursor: old.cursor && { ...old.cursor, idle: true } }), IDLE_AFTER);
        setGuest({ who: message.who, page: message.page, cursor: { x: message.x, y: message.y, idle: false } });
      }
    }

    line.current = openLine(hear);
    sayHere();
    const timer = setInterval(sayHere, HERE_EVERY);
    const onHide = () => (document.hidden ? say({ who: me, kind: "gone" }) : sayHere());
    const onLeave = () => say({ who: me, kind: "gone" });
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      onLeave();
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      clearInterval(timer);
      clearTimeout(leaving);
      clearTimeout(idling);
      line.current?.close();
      line.current = null;
      setGuest(null);
    };
  }, [me]);

  // Turning a page, or saving something, is worth saying straight away
  useEffect(() => {
    if (me && page) line.current?.send({ who: me, kind: "here", page });
  }, [me, page]);
  useEffect(() => {
    if (me && saves > 0) line.current?.send({ who: me, kind: "changed" });
  }, [me, saves]);

  const lastSent = useRef(0);
  const trailing = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Shares where our cursor is. Costs nothing while nobody else is here. */
  function point(onPage: string, x: number, y: number) {
    if (!me || !latest.current.hasGuest) return;
    clearTimeout(trailing.current);
    const send = () => {
      lastSent.current = Date.now();
      line.current?.send({ who: me, kind: "cursor", page: onPage, x: Math.round(x), y: Math.round(y) });
    };
    const wait = CURSOR_EVERY - (Date.now() - lastSent.current);
    // The last move always goes out, so the cursor ends up where it stopped
    if (wait <= 0) send();
    else trailing.current = setTimeout(send, wait);
  }

  const person = guest && people.get(guest.who);
  return { guest: person ? ({ person, page: guest.page, cursor: guest.cursor } satisfies Guest) : null, point };
}
