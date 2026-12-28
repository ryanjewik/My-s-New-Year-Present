import { useEffect, useRef, useState } from "react";
import { getData } from "../lib/data";
import { type LoadedLog, withLatest, withOlder } from "./pageLog";

const REFRESH_EVERY = 5000;
/** How many changes are loaded at a time */
const PAGE_SIZE = 30;
/** In place of a page's ID, for the whole book */
export const BOOK = "book";
const idOf = (pageId: string) => (pageId === BOOK ? null : pageId);

/** A page's change log, or the book's, while it's being looked at, newest first. `logged` goes up when there's something new in it. */
export function usePageLog(pageId: string | null, logged: number) {
  const [state, setState] = useState<{ pageId: string; log: LoadedLog } | null>(null);
  const [failed, setFailed] = useState(false);
  const loadingMore = useRef(false);

  useEffect(() => {
    if (!pageId) return;
    let active = true;
    async function load() {
      try {
        const latest = await (await getData()).getPageChanges(idOf(pageId!), PAGE_SIZE);
        if (!active) return;
        setState((old) => ({ pageId: pageId!, log: withLatest(old?.pageId === pageId ? old!.log : null, latest, PAGE_SIZE) }));
        setFailed(false);
      } catch (error) {
        console.error(error);
        if (active) setFailed(true);
      }
    }
    void load();
    // The other person might be changing it too
    const timer = setInterval(() => !document.hidden && void load(), REFRESH_EVERY);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [pageId, logged]);

  const log = state && state.pageId === pageId ? state.log : null;

  async function onMore() {
    const oldest = log?.changes.at(-1);
    if (!oldest || log!.isAll || loadingMore.current) return;
    loadingMore.current = true;
    try {
      const older = await (await getData()).getPageChanges(idOf(pageId!), PAGE_SIZE, oldest.created_at);
      // Ignored if the list has moved on since
      setState((old) => (old?.pageId === pageId && old!.log.changes.at(-1)?.id === oldest.id ? { ...old!, log: withOlder(old!.log, older, PAGE_SIZE) } : old));
      setFailed(false);
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      loadingMore.current = false;
    }
  }

  /** `changes` is null until it's loaded */
  return { changes: log?.changes ?? null, isAll: log?.isAll ?? false, failed, onMore: () => void onMore() };
}
