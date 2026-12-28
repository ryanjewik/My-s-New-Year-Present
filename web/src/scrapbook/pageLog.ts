import type { BookPage, PageItem } from "./geometry";
import type { Group } from "./groups";
import { type Op, type Step, applied, invert, isEmpty } from "./history";

/** One entry in a page's change log. */
export interface PageChange {
  id: string;
  page_id: string;
  summary: string;
  ops: Step;
  created_by: string | null;
  created_at: string;
}

/** Everything on a page at one moment. */
export interface PageState {
  page: BookPage;
  items: PageItem[];
  groups: Group[];
}

/** What counts as part of a page. Its place in the book doesn't. */
const LOOK = ["title", "background_color", "background_style"] as const;
const LAYER = ["type", "media_id", "x", "y", "width", "height", "rotation", "z_index", "is_locked", "content", "name", "group_id"] as const;
const GROUP = ["name", "is_locked"] as const;

/** Splits a step into what it did to each page. Pages it added or removed are left out: they have nothing to go back to. */
export function byPage(step: Step, items: PageItem[], groups: Group[]): Map<string, Step> {
  const pages = new Map<string, Step>();
  const whole = new Set(step.flatMap((op) => (op.table === "pages" && op.kind !== "change" ? op.rows.map((row) => row.id) : [])));
  const homes = new Map([...items, ...groups].map((row) => [row.id, row.page_id]));
  const put = <T>(all: T[], pageOf: (one: T) => string | null | undefined, make: (some: T[]) => Op) => {
    const split = new Map<string, T[]>();
    for (const one of all) {
      const id = pageOf(one);
      if (id && !whole.has(id)) split.set(id, [...(split.get(id) ?? []), one]);
    }
    for (const [id, some] of split) pages.set(id, [...(pages.get(id) ?? []), make(some)]);
  };

  for (const op of step) {
    if (op.kind !== "change") {
      if (op.table !== "pages") put(op.rows as (PageItem | Group)[], (row) => row.page_id, (rows) => ({ ...op, rows }));
    } else if (op.table === "pages") {
      const only = (values: object) => Object.fromEntries(Object.entries(values).filter(([key]) => (LOOK as readonly string[]).includes(key)));
      const looks = op.changes.map((change) => ({ ...change, before: only(change.before), after: only(change.after) }));
      put(looks.filter((change) => Object.keys(change.after).length > 0), (change) => change.id, (changes) => ({ ...op, changes }));
    } else {
      put(op.changes, (change) => homes.get(change.id), (changes) => ({ ...op, changes }));
    }
  }
  return pages;
}

/** How a page was before the changes that came later, which are listed newest first. */
export function rewind(now: PageState, later: Step[]): PageState {
  const rows = { pages: [now.page], pageItems: now.items, groups: now.groups };
  for (const step of later) {
    for (const op of invert(step)) {
      if (op.table === "pages") rows.pages = applied(rows.pages, op);
      else if (op.table === "pageItems") rows.pageItems = applied(rows.pageItems, op);
      else rows.groups = applied(rows.groups, op);
    }
  }
  return { page: rows.pages[0]!, items: rows.pageItems, groups: rows.groups };
}

/** Whether two saved values are the same, whatever order their parts are in. A missing part is the same as an empty one. */
function isSame(a: unknown, b: unknown): boolean {
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return (a ?? null) === (b ?? null);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => isSame((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

/** The step that turns one version of a page into another, in an order the database accepts. */
export function stepBetween(now: PageState, then: PageState): Step {
  const missing = <T extends { id: string }>(from: T[], other: T[]) => from.filter((row) => !other.some((one) => one.id === row.id));
  const changed = <T extends { id: string }>(table: Op["table"], rows: T[], target: T[], keys: readonly (keyof T)[]): Op => ({
    table, kind: "change",
    changes: rows.flatMap((row) => {
      const goal = target.find((one) => one.id === row.id);
      const different = goal ? keys.filter((key) => !isSame(row[key], goal[key])) : [];
      const pick = (from: T) => Object.fromEntries(different.map((key) => [key, from[key] ?? null]));
      return different.length ? [{ id: row.id, before: pick(row), after: pick(goal!) }] : [];
    }),
  });
  const step: Step = [
    { table: "groups", kind: "add", rows: missing(then.groups, now.groups) },
    changed("pages", [now.page], [then.page], LOOK),
    changed("groups", now.groups, then.groups, GROUP),
    changed("pageItems", now.items, then.items, LAYER),
    { table: "pageItems", kind: "add", rows: missing(then.items, now.items) },
    { table: "pageItems", kind: "remove", rows: missing(now.items, then.items) },
    { table: "groups", kind: "remove", rows: missing(now.groups, then.groups) },
  ];
  return step.filter((op) => !isEmpty(op));
}

export interface Entry {
  /** The newest of the changes it stands for */
  change: PageChange;
  count: number;
}

/** Runs of the same small change, like nudging something into place, become one entry. Newest first, like the log. */
export function condense(changes: PageChange[], within = 2 * 60_000): Entry[] {
  const entries: (Entry & { oldest: number })[] = [];
  for (const change of changes) {
    const last = entries.at(-1);
    const time = Date.parse(change.created_at);
    if (last && last.change.summary === change.summary && last.change.created_by === change.created_by && last.oldest - time < within) {
      last.count++;
      last.oldest = time;
    } else entries.push({ change, count: 1, oldest: time });
  }
  return entries.map(({ change, count }) => ({ change, count }));
}

/** The part of a log that's been loaded, newest first with nothing missing in between. */
export interface LoadedLog {
  changes: PageChange[];
  /** Whether it goes back to the very first change */
  isAll: boolean;
}

/** Puts the newest changes on top of what's loaded. Starts over if there's a gap, since going back needs every change on the way. */
export function withLatest(loaded: LoadedLog | null, latest: PageChange[], pageSize: number): LoadedLog {
  const at = loaded ? latest.findIndex((change) => change.id === loaded.changes[0]?.id) : -1;
  if (loaded && at >= 0) return at === 0 ? loaded : { ...loaded, changes: [...latest.slice(0, at), ...loaded.changes] };
  return { changes: latest, isAll: latest.length < pageSize };
}

/** Adds the changes from just before the oldest one that's loaded. */
export function withOlder(loaded: LoadedLog, older: PageChange[], pageSize: number): LoadedLog {
  const known = new Set(loaded.changes.map((change) => change.id));
  return { changes: [...loaded.changes, ...older.filter((change) => !known.has(change.id))], isAll: older.length < pageSize };
}
