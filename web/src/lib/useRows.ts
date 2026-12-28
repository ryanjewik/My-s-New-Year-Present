import { useCallback, useEffect, useRef, useState } from "react";
import { type DataSource, type Table, getData } from "./data";

const REFRESH_EVERY = 60_000;

/** Every list on screen, so they can all be told to look again. */
const onScreen = new Set<() => Promise<void>>();
export const reloadRows = () => onScreen.forEach((refresh) => void refresh());

/** The last rows of each table, so coming back to a page shows them straight away. */
const remembered = new Map<unknown, unknown[]>();

/**
 * One table's rows. Changes made here show at once and are undone if saving fails.
 * Reloads every so often, and on coming back to the app, for the other person's changes.
 * `pick` must be a stable function.
 */
export function useRows<Row extends { id: string }>(pick: (data: DataSource) => Table<Row>, every = REFRESH_EVERY) {
  const [rows, setRows] = useState<Row[] | null>(() => (remembered.get(pick) as Row[] | undefined) ?? null);
  const [failed, setFailed] = useState(false);
  // A reload that overlaps a change made here could bring back the old version, so it's ignored.
  const changes = useRef({ saving: 0, count: 0 });

  useEffect(() => {
    if (rows) remembered.set(pick, rows);
  }, [pick, rows]);

  const refresh = useCallback(async () => {
    try {
      const before = changes.current.count;
      const latest = await pick(await getData()).list();
      if (changes.current.saving === 0 && changes.current.count === before) setRows(latest);
      setFailed(false);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }, [pick]);

  useEffect(() => {
    void refresh();
    onScreen.add(refresh);
    const refreshIfSeen = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", refreshIfSeen);
    const timer = setInterval(refreshIfSeen, every);
    return () => {
      onScreen.delete(refresh);
      document.removeEventListener("visibilitychange", refreshIfSeen);
      clearInterval(timer);
    };
  }, [refresh, every]);

  /** Ignores reloads until the returned function is called. */
  function hold() {
    changes.current.saving++;
    changes.current.count++;
    return () => {
      changes.current.saving--;
      changes.current.count++;
    };
  }

  async function saving<T>(action: () => Promise<T>): Promise<T> {
    const release = hold();
    try {
      return await action();
    } finally {
      release();
    }
  }

  // These throw when they fail, so the form that asked can say so.
  const add = async (values: Partial<Row>) => {
    const row = await saving(async () => pick(await getData()).add(values));
    // Undo can put back a row that was never dropped from the list here
    setRows((all) => [...(all ?? []).filter((old) => old.id !== row.id), row]);
    return row;
  };
  const change = async (id: string, values: Partial<Row>) => {
    const old = rows?.find((row) => row.id === id);
    const put = (next: Row) => setRows((all) => (all ?? []).map((row) => (row.id === id ? next : row)));
    if (old) put({ ...old, ...values });
    try {
      put(await saving(async () => pick(await getData()).change(id, values)));
    } catch (error) {
      if (old) put(old);
      throw error;
    }
  };
  const remove = async (id: string) => {
    const old = rows?.find((row) => row.id === id);
    setRows((all) => (all ?? []).filter((row) => row.id !== id));
    try {
      await saving(async () => pick(await getData()).remove(id));
    } catch (error) {
      if (old) setRows((all) => [...(all ?? []), old]);
      throw error;
    }
  };

  /** Changes only what's on screen. The scrapbook saves separately, because its changes can span tables. */
  const edit = (change: <Any extends { id: string }>(rows: Any[]) => Any[]) => setRows((all) => change(all ?? []));

  /** `rows` is null until the first load. `failed` only matters while it is. */
  return { rows, failed: failed && rows === null, add, change, remove, edit, hold, refresh };
}
