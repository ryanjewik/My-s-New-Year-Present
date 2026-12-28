import { useRef, useState } from "react";
import { type DataSource, type Table, getData } from "../lib/data";
import { useRows } from "../lib/useRows";
import { play } from "../lib/sounds";
import { type BookPage, type PageItem, inLayers, moveAll } from "./geometry";
import { type Group, type Member, copyMembers, gather, insertAt, nudge, renumber, wholeGroup } from "./groups";
import { type Op, type Step, type TableName, applied, changing, invert, isEmpty } from "./history";
import { nameAll } from "./names";
import { type BookState, type PageChange, type PageState, bringingBack, byBook, byPage, stepBetween, stepBetweenBooks } from "./pageLog";

/** Often enough that adding to a page together feels live. */
const REFRESH_EVERY = 5000;
const MOST_UNDOS = 50;

const pagesTable = (data: DataSource) => data.pages;
const itemsTable = (data: DataSource) => data.pageItems;
const groupsTable = (data: DataSource) => data.groups;

type ItemValues = Pick<PageItem, "page_id" | "type" | "media_id" | "content" | "x" | "y" | "width" | "height"> & Partial<PageItem>;

const blankItem = { rotation: 0, is_locked: false, name: null, group_id: null };

/** Something done to the book, with what it's called in the change log. */
interface Done {
  summary: string;
  step: Step;
}

/** Layers that have been copied, as they were then, with any whole groups among them. */
export interface Clip {
  items: PageItem[];
  groups: Group[];
}

/** Saves one change. Throws if any of it didn't work. */
async function send(data: DataSource, op: Op) {
  const table = data[op.table] as Table<{ id: string }>;
  if (op.kind !== "change") {
    if (op.kind === "add") await table.addMany(op.rows);
    else if (!op.cascades) await table.removeMany(op.rows.map((row) => row.id));
    return;
  }
  const results = await Promise.allSettled(op.changes.map(({ id, after }) => table.change(id, after)));
  const wrong = results.find((result) => result.status === "rejected");
  if (wrong) throw wrong.reason;
}

/** Saves a whole step. If it stops partway, takes back what was already saved. */
async function sendAll(data: DataSource, step: Step) {
  const saved: Step = [];
  try {
    for (const op of step) {
      await send(data, op);
      saved.push(op);
    }
  } catch (error) {
    for (const op of invert(saved)) await send(data, op).catch(console.error);
    throw error;
  }
}

/** Every page, everything on them and their groups, with undo and redo. */
export function useBook() {
  const pageRows = useRows(pagesTable, REFRESH_EVERY);
  const itemRows = useRows(itemsTable, REFRESH_EVERY);
  const groupRows = useRows(groupsTable, REFRESH_EVERY);
  const tables = { pages: pageRows, pageItems: itemRows, groups: groupRows };
  const [failed, setFailed] = useState(false);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });
  /** Goes up each time something is added to the change log */
  const [logged, setLogged] = useState(0);
  /** Goes up each time something is saved, so the other person can be told */
  const [saves, setSaves] = useState(0);
  const past = useRef<Done[]>([]);
  const future = useRef<Done[]>([]);
  /** Saves go one after another, so quick changes can't arrive in the wrong order */
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  /** The highest layer given out on each page, so things added in a hurry never share one */
  const tops = useRef(new Map<string, number>());

  const recount = () => setCounts({ undo: past.current.length, redo: future.current.length });

  function show(step: Step) {
    for (const op of step) tables[op.table].edit((rows) => applied(rows, op));
  }

  /** Shows a step at once and saves it behind the scenes, putting things back if that fails. */
  async function save({ summary, step }: Done): Promise<"saved" | "impossible" | "failed"> {
    setFailed(false);
    const changes: Pick<PageChange, "page_id" | "summary" | "ops">[] = [...byPage(step, items, groups)].map(([page_id, ops]) => ({ page_id, summary, ops }));
    const toBook = byBook(step, groups);
    if (toBook.length > 0) changes.push({ page_id: null, summary, ops: toBook });
    const used = [...new Set(step.map((op) => op.table))].map((name: TableName) => tables[name]);
    const holds = used.map((table) => table.hold());
    show(step);
    const sent = queue.current.then(async () => sendAll(await getData(), step));
    // The change itself matters more than its line in the log, so failing here isn't a failure
    queue.current = sent.then(async () => {
      if (changes.length > 0) await (await getData()).addPageChanges(changes);
      setLogged((count) => count + 1);
      setSaves((count) => count + 1);
    }).catch(console.error);
    try {
      await sent;
      holds.forEach((release) => release());
      return "saved";
    } catch (error) {
      console.error(error);
      setFailed(true);
      show(invert(step));
      holds.forEach((release) => release());
      // Part of it may have been saved, so look again
      used.forEach((table) => void table.refresh());
      // Codes starting with 23 mean it no longer fits, such as when the page it was on is gone
      return (error as { code?: string }).code?.startsWith("23") ? "impossible" : "failed";
    }
  }

  /** Does something new, remembering how to take it back. Returns false if it didn't save. */
  async function act(summary: string, ...ops: Op[]): Promise<boolean> {
    const step = ops.filter((op) => !isEmpty(op));
    if (step.length === 0) return true;
    const done = { summary, step };
    const isNew = step.some((op) => op.kind === "add" && op.table !== "groups");
    if (isNew) play("place");
    else if (step.some((op) => op.kind === "remove" && op.table !== "groups")) play("remove");
    past.current = [...past.current, done].slice(-MOST_UNDOS);
    future.current = [];
    recount();
    if ((await save(done)) === "saved") return true;
    past.current = past.current.filter((other) => other !== done);
    recount();
    return false;
  }

  async function travel(from: typeof past, to: typeof past, turn: (done: Done) => Done) {
    const done = from.current.at(-1);
    if (!done) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, done];
    recount();
    const result = await save(turn(done));
    if (result === "saved") return;
    to.current = to.current.filter((other) => other !== done);
    // Worth another try, perhaps once the connection is back
    if (result === "failed") from.current = [...from.current, done];
    recount();
  }

  const pages = [...(pageRows.rows ?? [])].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const items = itemRows.rows ?? [];
  const groups = groupRows.rows ?? [];

  /** What pages are called in the change log */
  function namePages(some: BookPage[]): string {
    if (some.length !== 1) return `${some.length} pages`;
    const at = pages.indexOf(some[0]!);
    return some[0]!.title || (at >= 0 ? `page ${at + 1}` : "a page");
  }

  const itemsOn = (pageId: string) => items.filter((item) => item.page_id === pageId);
  /** Takes the next layers above everything on a page, and returns the first */
  function onTop(pageId: string, count = 1): number {
    const top = Math.max(0, tops.current.get(pageId) ?? 0, ...itemsOn(pageId).map((item) => item.z_index));
    tops.current.set(pageId, top + count);
    return top + 1;
  }
  const groupsOn = (pageId: string | null) => groups.filter((group) => group.page_id === pageId);
  const inLockedGroup = (one: Member) => groups.some((group) => group.id === one.group_id && group.is_locked);
  const isPageLocked = (page: BookPage) => page.is_locked || inLockedGroup(page);
  const isLayerLocked = (item: PageItem) => item.is_locked || inLockedGroup(item);

  /** Changes to the numbers that keep pages or layers in order */
  function order<T extends BookPage | PageItem>(next: T[], moved: T[], values: (one: T) => Partial<T> = () => ({})): Op {
    const isPages = "position" in next[0]!;
    const numbers = renumber(next, moved, (one) => ("position" in one ? one.position : one.z_index));
    return changing<T>(isPages ? "pages" : "pageItems", next, (one) => {
      const number = numbers.get(one.id);
      return { ...(number !== undefined && (isPages ? { position: number } : { z_index: number })), ...(moved.includes(one) && values(one)) } as Partial<T>;
    });
  }

  /** Groups left with nothing in them once these have gone */
  const emptied = <T extends Member>(leaving: T[], all: T[], keep?: string): Op => ({
    table: "groups", kind: "remove",
    rows: groups.filter((group) => {
      const members = all.filter((one) => one.group_id === group.id);
      return group.id !== keep && members.length > 0 && members.every((one) => leaving.includes(one));
    }),
  });

  const nextName = (among: Group[]) => {
    const numbers = among.map((group) => Number(group.name.match(/^Group (\d+)$/)?.[1] ?? 0));
    return `Group ${Math.max(0, ...numbers) + 1}`;
  };

  /** The same steps work for pages and layers. `all` is in order. */
  function tools<T extends BookPage | PageItem>(table: "pages" | "pageItems", pageId: string | null, all: T[]) {
    const name = (some: T[]) => (table === "pages" ? namePages(some as BookPage[]) : nameAll(some as PageItem[]));
    return {
      /** Puts things in a new order, as arranged by dragging */
      arrange: (next: T[], moved: T[], group_id: string | null) =>
        act(`${table === "pages" ? "Moved" : "Reordered"} ${name(moved)}`, order(next, moved, () => ({ group_id }) as Partial<T>), emptied(moved.filter((one) => one.group_id !== group_id), all)),

      group(members: T[]) {
        const group: Group = { id: crypto.randomUUID(), page_id: pageId, name: nextName(groupsOn(pageId)), is_locked: false };
        const sorted = all.filter((one) => members.includes(one));
        // Pages gather at the first one, layers at the one in front
        const next = gather(all, sorted, (table === "pages" ? sorted[0] : sorted.at(-1))!);
        return act(`Grouped ${name(sorted)}`, { table: "groups", kind: "add", rows: [group] }, order(next, sorted, () => ({ group_id: group.id }) as Partial<T>), emptied(members, all));
      },

      ungroup: (group: Group) =>
        act(
          `Ungrouped ${group.name}`,
          changing<T>(table, all.filter((one) => one.group_id === group.id), () => ({ group_id: null }) as Partial<T>),
          { table: "groups", kind: "remove", rows: [group] },
        ),

      /** Locks a whole group as one, or each thing by itself. Unlocking also unlocks the group they're in. */
      lock(members: T[], is_locked: boolean) {
        const whole = wholeGroup(members, all, groups);
        const holding = groups.filter((group) => members.some((one) => one.group_id === group.id));
        const summary = `${is_locked ? "Locked" : "Unlocked"} ${whole?.name ?? name(members)}`;
        if (is_locked && whole) return act(summary, changing("groups", [whole], () => ({ is_locked })));
        return act(
          summary,
          changing<T>(table, members, () => ({ is_locked }) as Partial<T>),
          ...(is_locked ? [] : [changing("groups", holding, () => ({ is_locked }))]),
        );
      },

      whole: (members: T[]) => wholeGroup(members, all, groups),
    };
  }

  return {
    loading: (pageRows.rows === null || itemRows.rows === null || groupRows.rows === null) && !pageRows.failed && !itemRows.failed && !groupRows.failed,
    unavailable: pageRows.failed || itemRows.failed || groupRows.failed,
    failed,
    pages,
    items,
    groups,
    itemsOn,
    groupsOn,
    isPageLocked,
    isLayerLocked,
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    undo: () => travel(past, future, ({ summary, step }) => ({ summary: `Undid "${summary}"`, step: invert(step) })),
    redo: () => travel(future, past, ({ summary, step }) => ({ summary: `Redid "${summary}"`, step })),
    logged,
    saves,
    /** Looks for the other person's changes right now */
    refresh() {
      Object.values(tables).forEach((table) => void table.refresh());
      setLogged((count) => count + 1);
    },
    /** Gives the book the pages and order it had. What's on pages that are still here stays as it is. */
    goBackBook: (then: BookState, when: string) => act(`Went back to ${when}`, ...stepBetweenBooks({ pages, items, groups }, then)),
    /** Brings back pages that a change in the log removed. */
    bringBack: (change: PageChange) => act(`Brought back ${change.summary.match(/Removed ([^"]+)/)?.[1] ?? "a page"}`, ...bringingBack(change, { pages, items, groups })),
    /** Makes a page the way it was. That goes in the log like anything else, so it can be undone too. */
    goBack: (now: PageState, then: PageState, when: string) => act(`Went back to ${when}`, ...stepBetween(now, then)),

    pageTools: tools("pages", null, pages),
    layerTools: (pageId: string) => tools("pageItems", pageId, inLayers(itemsOn(pageId))),
    changeGroup: (group: Group, values: Partial<Group>) => act(`Renamed ${group.name}`, changing("groups", [group], () => values)),

    /** A new page after this one, in the same group and with the same paper, or at the end of the book. */
    async addPage(after?: BookPage): Promise<string | null> {
      const like = after ?? pages.at(-1);
      const page: BookPage = {
        id: crypto.randomUUID(), title: null, is_locked: false, position: 0,
        group_id: after && !inLockedGroup(after) ? after.group_id : null,
        background_color: like?.background_color ?? "#fffdf8",
        background_style: like?.background_style ?? "plain",
      };
      const next = insertAt(pages, after ? pages.indexOf(after) + 1 : pages.length, [page]);
      const numbers = renumber(next, [page], (one) => one.position);
      const placed: BookPage = { ...page, position: numbers.get(page.id)! };
      const added = await act(
        `Added page ${next.indexOf(page) + 1}`,
        changing("pages", pages, (one) => ({ position: numbers.get(one.id) ?? one.position })),
        { table: "pages", kind: "add", rows: [placed] },
      );
      return added ? page.id : null;
    },

    changePage: (page: BookPage, values: Partial<BookPage>) => act("title" in values ? `Renamed ${namePages([page])}${values.title ? ` to ${values.title}` : ""}` : "Changed the paper", changing("pages", [page], () => values)),

    /** Takes everything on them too */
    removePages(gone: BookPage[]) {
      const inside = gone.flatMap((page) => itemsOn(page.id));
      return act(
        `Removed ${namePages(gone)}`,
        { table: "pageItems", kind: "remove", rows: inside, cascades: true },
        { table: "groups", kind: "remove", rows: gone.flatMap((page) => groupsOn(page.id)), cascades: true },
        { table: "pages", kind: "remove", rows: gone },
        emptied(gone, pages),
      );
    },

    /** Copies pages with everything on them, just after another page. Returns the first copy. */
    async copyPages(chosen: BookPage[], after: BookPage): Promise<string | null> {
      const sorted = pages.filter((page) => chosen.includes(page));
      const copy = copyMembers(sorted, pages, groups, null);
      const made = copy.members.map((page) => ({ ...page, is_locked: false, title: page.title && `${page.title} copy` }));
      const next = insertAt(pages, pages.indexOf(after) + 1, made);
      const numbers = renumber(next, made, (page) => page.position);
      const contents = sorted.map((page, i) => copyMembers(itemsOn(page.id), itemsOn(page.id), groupsOn(page.id), made[i]!.id));
      const copied = await act(
        `Pasted ${namePages(sorted)}`,
        { table: "groups", kind: "add", rows: copy.groups.map((group) => ({ ...group, name: `${group.name} copy`, is_locked: false })) },
        changing("pages", pages, (page) => ({ position: numbers.get(page.id) ?? page.position })),
        { table: "pages", kind: "add", rows: made.map((page) => ({ ...page, position: numbers.get(page.id)! })) },
        { table: "groups", kind: "add", rows: contents.flatMap((content) => content.groups), cascades: true },
        { table: "pageItems", kind: "add", rows: contents.flatMap(({ members }, i) => members.map((item) => ({ ...item, created_at: new Date().toISOString(), page_id: made[i]!.id }))), cascades: true },
      );
      return copied ? made[0]!.id : null;
    },

    async addItem(values: ItemValues): Promise<string | null> {
      const id = crypto.randomUUID();
      const item = { ...blankItem, created_at: new Date().toISOString(), z_index: onTop(values.page_id), ...values, id } as PageItem;
      const added = await act(`Added ${nameAll([item])}`, { table: "pageItems", kind: "add", rows: [item] });
      return added ? id : null;
    },

    /** `what` starts its line in the change log, like "Moved" */
    changeItems: (what: string, changed: PageItem[], valuesFor: (item: PageItem) => Partial<PageItem>) =>
      act(`${what} ${nameAll(changed)}`, changing("pageItems", changed, valuesFor)),

    removeItems: (gone: PageItem[]) =>
      act(`Removed ${nameAll(gone)}`, { table: "pageItems", kind: "remove", rows: gone }, emptied(gone, gone[0] ? itemsOn(gone[0].page_id) : [])),

    /** Up or down through the layers, one step or all the way. Does nothing at the ends. */
    moveThroughLayers(moved: PageItem[], way: 1 | -1, allTheWay: boolean) {
      const layers = inLayers(itemsOn(moved[0]!.page_id));
      let next = nudge(layers, moved, way);
      if (!next) return Promise.resolve(true);
      for (let further = allTheWay ? nudge(next, moved, way) : null; further; further = nudge(next, moved, way)) next = further;
      return act(`Reordered ${nameAll(moved)}`, order(next, moved));
    },

    /** Remembers layers so they can be pasted, even if they're changed or removed before then */
    copyItems(chosen: PageItem[]): Clip {
      const all = itemsOn(chosen[0]!.page_id);
      return { items: inLayers(chosen), groups: groups.filter((group) => chosen.some((item) => item.group_id === group.id) && wholeGroup(chosen.filter((item) => item.group_id === group.id), all, groups)) };
    },

    /** Puts copied layers on top of a page. Returns the new ones' IDs. */
    async pasteItems(clip: Clip, pageId: string): Promise<string[]> {
      const samePage = clip.items[0]!.page_id === pageId;
      const copy = copyMembers(clip.items, clip.items, clip.groups, pageId);
      const first = onTop(pageId, clip.items.length);
      // Pasting again and again on one page steps down it, so the copies don't hide each other
      const taken = new Set(itemsOn(pageId).map((item) => `${Math.round(item.x)},${Math.round(item.y)}`));
      let shift = samePage ? 45 : 0;
      while (shift < 45 * 12 && clip.items.some((item) => taken.has(`${Math.round(item.x + shift)},${Math.round(item.y + shift)}`))) shift += 45;
      const made = moveAll(copy.members, shift, shift).map((item, i) => ({ ...item, created_at: new Date().toISOString(), page_id: pageId, is_locked: false, z_index: first + i }));
      const pasted = await act(
        `Pasted ${nameAll(clip.items)}`,
        { table: "groups", kind: "add", rows: copy.groups.map((group) => ({ ...group, name: samePage ? `${group.name} copy` : group.name, is_locked: false })) },
        { table: "pageItems", kind: "add", rows: made },
      );
      return pasted ? made.map((item) => item.id) : [];
    },
  };
}

export type BookData = ReturnType<typeof useBook>;
