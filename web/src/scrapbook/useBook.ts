import { useRef, useState } from "react";
import { type DataSource, type Table, getData } from "../lib/data";
import { useRows } from "../lib/useRows";
import { type BookPage, type PageItem, PAGE, inLayers } from "./geometry";
import { type Group, type Member, copyMembers, gather, insertAt, nudge, renumber, wholeGroup } from "./groups";
import { type Op, type Step, type TableName, applied, changing, invert, isEmpty } from "./history";

/** Often enough that adding to a page together feels live. */
const REFRESH_EVERY = 5000;
const MOST_UNDOS = 50;

const pagesTable = (data: DataSource) => data.pages;
const itemsTable = (data: DataSource) => data.pageItems;
const groupsTable = (data: DataSource) => data.groups;

type ItemValues = Pick<PageItem, "page_id" | "type" | "media_id" | "content" | "x" | "y" | "width" | "height"> & Partial<PageItem>;

const blankItem = { rotation: 0, is_locked: false, name: null, group_id: null };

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
  const past = useRef<Step[]>([]);
  const future = useRef<Step[]>([]);
  /** Saves go one after another, so quick changes can't arrive in the wrong order */
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const recount = () => setCounts({ undo: past.current.length, redo: future.current.length });

  function show(step: Step) {
    for (const op of step) tables[op.table].edit((rows) => applied(rows, op));
  }

  /** Shows a step at once and saves it behind the scenes, putting things back if that fails. */
  async function save(step: Step): Promise<"saved" | "impossible" | "failed"> {
    setFailed(false);
    const used = [...new Set(step.map((op) => op.table))].map((name: TableName) => tables[name]);
    const holds = used.map((table) => table.hold());
    show(step);
    const sent = queue.current.then(async () => sendAll(await getData(), step));
    queue.current = sent.catch(() => {});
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
  async function act(...ops: Op[]): Promise<boolean> {
    const step = ops.filter((op) => !isEmpty(op));
    if (step.length === 0) return true;
    past.current = [...past.current, step].slice(-MOST_UNDOS);
    future.current = [];
    recount();
    if ((await save(step)) === "saved") return true;
    past.current = past.current.filter((other) => other !== step);
    recount();
    return false;
  }

  async function travel(from: typeof past, to: typeof past, turn: (step: Step) => Step) {
    const step = from.current.at(-1);
    if (!step) return;
    from.current = from.current.slice(0, -1);
    to.current = [...to.current, step];
    recount();
    const result = await save(turn(step));
    if (result === "saved") return;
    to.current = to.current.filter((other) => other !== step);
    // Worth another try, perhaps once the connection is back
    if (result === "failed") from.current = [...from.current, step];
    recount();
  }

  const pages = [...(pageRows.rows ?? [])].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const items = itemRows.rows ?? [];
  const groups = groupRows.rows ?? [];

  const itemsOn = (pageId: string) => items.filter((item) => item.page_id === pageId);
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
    return {
      /** Puts things in a new order, as arranged by dragging */
      arrange: (next: T[], moved: T[], group_id: string | null) =>
        act(order(next, moved, () => ({ group_id }) as Partial<T>), emptied(moved.filter((one) => one.group_id !== group_id), all)),

      group(members: T[]) {
        const group: Group = { id: crypto.randomUUID(), page_id: pageId, name: nextName(groupsOn(pageId)), is_locked: false };
        const sorted = all.filter((one) => members.includes(one));
        // Pages gather at the first one, layers at the one in front
        const next = gather(all, sorted, (table === "pages" ? sorted[0] : sorted.at(-1))!);
        return act({ table: "groups", kind: "add", rows: [group] }, order(next, sorted, () => ({ group_id: group.id }) as Partial<T>), emptied(members, all));
      },

      ungroup: (group: Group) =>
        act(
          changing<T>(table, all.filter((one) => one.group_id === group.id), () => ({ group_id: null }) as Partial<T>),
          { table: "groups", kind: "remove", rows: [group] },
        ),

      /** Locks a whole group as one, or each thing by itself. Unlocking also unlocks the group they're in. */
      lock(members: T[], is_locked: boolean) {
        const whole = wholeGroup(members, all, groups);
        const holding = groups.filter((group) => members.some((one) => one.group_id === group.id));
        if (is_locked && whole) return act(changing("groups", [whole], () => ({ is_locked })));
        return act(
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
    itemsOn,
    groupsOn,
    isPageLocked,
    isLayerLocked,
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    undo: () => travel(past, future, invert),
    redo: () => travel(future, past, (step) => step),

    pageTools: tools("pages", null, pages),
    layerTools: (pageId: string) => tools("pageItems", pageId, inLayers(itemsOn(pageId))),
    changeGroup: (group: Group, values: Partial<Group>) => act(changing("groups", [group], () => values)),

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
        changing("pages", pages, (one) => ({ position: numbers.get(one.id) ?? one.position })),
        { table: "pages", kind: "add", rows: [placed] },
      );
      return added ? page.id : null;
    },

    changePage: (page: BookPage, values: Partial<BookPage>) => act(changing("pages", [page], () => values)),

    /** Takes everything on them too */
    removePages(gone: BookPage[]) {
      const inside = gone.flatMap((page) => itemsOn(page.id));
      return act(
        { table: "pageItems", kind: "remove", rows: inside, cascades: true },
        { table: "groups", kind: "remove", rows: gone.flatMap((page) => groupsOn(page.id)), cascades: true },
        { table: "pages", kind: "remove", rows: gone },
        emptied(gone, pages),
      );
    },

    /** Copies pages with everything on them, just after the last one. Returns the first copy. */
    async copyPages(chosen: BookPage[]): Promise<string | null> {
      const sorted = pages.filter((page) => chosen.includes(page));
      const copy = copyMembers(sorted, pages, groups, null);
      const made = copy.members.map((page) => ({ ...page, is_locked: false, title: page.title && `${page.title} copy` }));
      const next = insertAt(pages, pages.indexOf(sorted.at(-1)!) + 1, made);
      const numbers = renumber(next, made, (page) => page.position);
      const contents = sorted.map((page, i) => copyMembers(itemsOn(page.id), itemsOn(page.id), groupsOn(page.id), made[i]!.id));
      const copied = await act(
        { table: "groups", kind: "add", rows: copy.groups.map((group) => ({ ...group, name: `${group.name} copy`, is_locked: false })) },
        changing("pages", pages, (page) => ({ position: numbers.get(page.id) ?? page.position })),
        { table: "pages", kind: "add", rows: made.map((page) => ({ ...page, position: numbers.get(page.id)! })) },
        { table: "groups", kind: "add", rows: contents.flatMap((content) => content.groups), cascades: true },
        { table: "pageItems", kind: "add", rows: contents.flatMap(({ members }, i) => members.map((item) => ({ ...item, page_id: made[i]!.id }))), cascades: true },
      );
      return copied ? made[0]!.id : null;
    },

    async addItem(values: ItemValues): Promise<string | null> {
      const id = crypto.randomUUID();
      const top = Math.max(0, ...itemsOn(values.page_id).map((item) => item.z_index));
      const added = await act({ table: "pageItems", kind: "add", rows: [{ ...blankItem, z_index: top + 1, ...values, id }] });
      return added ? id : null;
    },

    changeItems: (changed: PageItem[], valuesFor: (item: PageItem) => Partial<PageItem>) => act(changing("pageItems", changed, valuesFor)),

    removeItems: (gone: PageItem[]) =>
      act({ table: "pageItems", kind: "remove", rows: gone }, emptied(gone, gone[0] ? itemsOn(gone[0].page_id) : [])),

    /** One layer up or down for these, as one. Does nothing at the ends. */
    nudgeItems(moved: PageItem[], way: 1 | -1) {
      const next = nudge(inLayers(itemsOn(moved[0]!.page_id)), moved, way);
      return next ? act(order(next, moved)) : Promise.resolve(true);
    },

    /** Copies onto a page, on top of what's there. Returns the copies' IDs. */
    async copyItems(chosen: PageItem[], pageId: string): Promise<string[]> {
      const sorted = inLayers(chosen);
      const from = sorted[0]!.page_id;
      const copy = copyMembers(sorted, itemsOn(from), groups, pageId);
      const top = Math.max(0, ...itemsOn(pageId).map((item) => item.z_index));
      const shift = from === pageId ? 45 : 0;
      const made = copy.members.map((item, i) => ({
        ...item, page_id: pageId, is_locked: false, z_index: top + 1 + i,
        x: Math.min(PAGE.width, item.x + shift), y: Math.min(PAGE.height, item.y + shift),
      }));
      const copied = await act(
        { table: "groups", kind: "add", rows: copy.groups.map((group) => ({ ...group, name: from === pageId ? `${group.name} copy` : group.name, is_locked: false })) },
        { table: "pageItems", kind: "add", rows: made },
      );
      return copied ? made.map((item) => item.id) : [];
    },
  };
}

export type BookData = ReturnType<typeof useBook>;
