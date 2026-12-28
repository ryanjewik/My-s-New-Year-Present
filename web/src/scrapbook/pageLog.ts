import type { BookPage, PageItem } from "./geometry";
import type { Group } from "./groups";
import { type Op, type Step, applied, invert, isEmpty } from "./history";

/** One entry in the change log. */
export interface PageChange {
  id: string;
  /** Empty when it's about the whole book */
  page_id: string | null;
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

/** The whole book at one moment. Its `items` and `groups` are only complete for pages that aren't in the book now. */
export interface BookState {
  pages: BookPage[];
  items: PageItem[];
  groups: Group[];
}

/** What counts as part of the book rather than of a page */
const PLACE = ["position", "group_id", "is_locked", "title"] as const;

/** The part of a step that changed the book itself: which pages there are, their order, names, locks and groups. */
export function byBook(step: Step, groups: Group[]): Step {
  const whole = new Set(step.flatMap((op) => (op.table === "pages" && op.kind !== "change" ? op.rows.map((row) => row.id) : [])));
  const pageGroups = new Set(groups.filter((group) => group.page_id === null).map((group) => group.id));
  const kept = step.map((op): Op => {
    if (op.kind !== "change") {
      if (op.table === "pages") return op;
      // What was on a page that came or went, and groups of pages
      return { ...op, rows: (op.rows as (PageItem | Group)[]).filter((row) => (row.page_id === null ? op.table === "groups" : whole.has(row.page_id))) };
    }
    if (op.table === "groups") return { ...op, changes: op.changes.filter((change) => pageGroups.has(change.id)) };
    if (op.table === "pageItems") return { ...op, changes: [] };
    const only = (values: object) => Object.fromEntries(Object.entries(values).filter(([key]) => (PLACE as readonly string[]).includes(key)));
    return { ...op, changes: op.changes.map((change) => ({ ...change, before: only(change.before), after: only(change.after) })).filter((change) => Object.keys(change.after).length > 0) };
  });
  return kept.filter((op) => !isEmpty(op));
}

/** How the book was before the changes that came later, which are listed newest first. */
export function rewindBook(now: BookState, later: Step[]): BookState {
  let { pages, items, groups } = now;
  for (const step of later) {
    for (const op of invert(step)) {
      if (op.table === "pages") pages = applied(pages, op);
      else if (op.table === "pageItems") items = applied(items, op);
      else groups = applied(groups, op);
    }
  }
  return { pages: [...pages].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)), items, groups };
}

const on = (pages: BookPage[]) => {
  const ids = new Set(pages.map((page) => page.id));
  return (row: { page_id: string | null }) => row.page_id !== null && ids.has(row.page_id);
};
const without = <T extends { id: string }>(from: T[], other: T[]) => from.filter((row) => !other.some((one) => one.id === row.id));

/** Adds pages with everything on them. A page whose group is gone comes back on its own. */
function adding(pages: BookPage[], from: BookState, pageGroups: Group[]): Step {
  const known = new Set(pageGroups.map((group) => group.id));
  return [
    { table: "pages", kind: "add", rows: pages.map((page) => (page.group_id && !known.has(page.group_id) ? { ...page, group_id: null } : page)) },
    { table: "groups", kind: "add", rows: from.groups.filter(on(pages)), cascades: true },
    { table: "pageItems", kind: "add", rows: from.items.filter(on(pages)), cascades: true },
  ];
}

/** The step that gives the book the pages, order and groups it had then. What's on pages that are in both stays as it is now. */
export function stepBetweenBooks(now: BookState, then: BookState): Step {
  const ofPages = (groups: Group[]) => groups.filter((group) => group.page_id === null);
  const [groupsNow, groupsThen] = [ofPages(now.groups), ofPages(then.groups)];
  const extra = without(now.pages, then.pages);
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
    { table: "groups", kind: "add", rows: without(groupsThen, groupsNow) },
    changed("groups", groupsNow, groupsThen, GROUP),
    changed("pages", now.pages, then.pages, PLACE),
    ...adding(without(then.pages, now.pages), then, groupsThen),
    { table: "pageItems", kind: "remove", rows: now.items.filter(on(extra)), cascades: true },
    { table: "groups", kind: "remove", rows: now.groups.filter(on(extra)), cascades: true },
    { table: "pages", kind: "remove", rows: extra },
    { table: "groups", kind: "remove", rows: without(groupsNow, groupsThen) },
  ];
  return step.filter((op) => !isEmpty(op));
}

/** Pages a change removed that still aren't in the book */
export function goneSince(change: PageChange, pages: BookPage[]): BookPage[] {
  return change.ops.flatMap((op) => (op.table === "pages" && op.kind === "remove" ? without(op.rows as BookPage[], pages) : []));
}

/** The step that brings those pages back, leaving everything done since as it is. */
export function bringingBack(change: PageChange, now: BookState): Step {
  const rows = (table: Op["table"]) => change.ops.flatMap((op) => (op.table === table && op.kind === "remove" ? op.rows : []));
  const back: BookState = { pages: goneSince(change, now.pages), items: rows("pageItems") as PageItem[], groups: rows("groups") as Group[] };
  // Groups that went along with their last page
  const groups = without(back.groups.filter((group) => group.page_id === null && back.pages.some((page) => page.group_id === group.id)), now.groups);
  const step: Step = [{ table: "groups", kind: "add", rows: groups }, ...adding(back.pages, back, [...now.groups, ...groups])];
  return step.filter((op) => !isEmpty(op));
}
