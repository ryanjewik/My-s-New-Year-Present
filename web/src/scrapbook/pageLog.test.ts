import { describe, expect, it } from "vitest";
import type { BookPage, PageItem } from "./geometry";
import type { Group } from "./groups";
import { type Step, applied, changing } from "./history";
import { type BookState, type PageChange, type PageState, bringingBack, byBook, byPage, condense, goneSince, rewind, rewindBook, stepBetween, stepBetweenBooks, withLatest, withOlder } from "./pageLog";

const page = { id: "P", title: null, position: 1, background_color: "white", background_style: "plain" } as BookPage;
const item = (id: string, extra: Partial<PageItem> = {}) => ({ id, page_id: "P", type: "shape", x: 1, y: 1, content: { shape: "heart" }, group_id: null, name: null, ...extra }) as PageItem;
const group = { id: "G", page_id: "P", name: "Sky", is_locked: false } as Group;

/** Does steps one after another, keeping the log newest first */
function run(start: PageState, make: ((now: PageState) => Step)[]) {
  let now = start;
  const log: Step[] = [];
  for (const each of make) {
    const step = byPage(each(now), now.items, now.groups).get("P")!;
    log.unshift(step);
    for (const op of step) {
      if (op.table === "pages") now = { ...now, page: applied([now.page], op)[0]! };
      if (op.table === "pageItems") now = { ...now, items: applied(now.items, op) };
      if (op.table === "groups") now = { ...now, groups: applied(now.groups, op) };
    }
  }
  return { now, log };
}
const start: PageState = { page, items: [item("a"), item("b")], groups: [] };
const { now, log } = run(start, [
  (s) => [changing("pageItems", [s.items[0]!], () => ({ x: 50 }))],
  () => [{ table: "pageItems", kind: "add", rows: [item("c")] }],
  (s) => [{ table: "groups", kind: "add", rows: [group] }, changing("pageItems", s.items, () => ({ group_id: "G" }))],
  () => [changing("pages", [page], () => ({ background_color: "pink", position: 9 }))],
  (s) => [{ table: "pageItems", kind: "remove", rows: [s.items[1]!] }],
]);
const ids = (state: PageState) => state.items.map((one) => one.id).sort().join("");

describe("going back", () => {
  it("rebuilds the page as it was at any point", () => {
    expect(ids(now)).toBe("ac");
    expect(ids(rewind(now, log.slice(0, 1)))).toBe("abc");
    expect(rewind(now, log.slice(0, 2)).page.background_color).toBe("white");
    expect(rewind(now, log.slice(0, 3))).toMatchObject({ groups: [], items: [{ group_id: null }, { group_id: null }, { group_id: null }] });
    const first = rewind(now, log);
    expect([ids(first), first.items.find((one) => one.id === "a")!.x]).toEqual(["ab", 1]);
  });

  it("finds the step that gets there, and nothing when it's already there", () => {
    const step = stepBetween(now, start);
    let { items, groups, page: look } = now;
    for (const op of step) {
      if (op.table === "pageItems") items = applied(items, op);
      if (op.table === "groups") groups = applied(groups, op);
      if (op.table === "pages") look = applied([look], op)[0]!;
    }
    expect(stepBetween({ page: look, items, groups }, start)).toEqual([]);
    expect(step.map((op) => `${op.kind} ${op.table}`)).toEqual(["change pages", "change pageItems", "add pageItems", "remove pageItems", "remove groups"]);
    // The database puts the parts in its own order
    expect(stepBetween({ ...start, items: [item("a", { content: { b: 1, shape: "x" } as never }), item("b")] }, { ...start, items: [item("a", { content: { shape: "x", b: 1, fill: undefined } as never }), item("b")] })).toEqual([]);
  });
});

it("logs each page's own changes, and leaves out moved, added and removed pages", () => {
  const other = item("z", { page_id: "Q" });
  const split = byPage([changing("pageItems", [item("a"), other], () => ({ x: 9 })), changing("pages", [page], () => ({ position: 4 }))], [item("a"), other], []);
  expect([...split.keys()]).toEqual(["P", "Q"]);
  expect(split.get("P")).toHaveLength(1);
  expect(byPage([{ table: "pageItems", kind: "remove", rows: [item("a")] }, { table: "pages", kind: "remove", rows: [page] }], [], []).size).toBe(0);
});

it("shows a run of the same change once", () => {
  const change = (summary: string, minute: number, created_by = "me") => ({ id: `${minute}`, summary, created_by, created_at: new Date(Date.UTC(2026, 11, 28, 10, minute)).toISOString() }) as PageChange;
  const entries = condense([change("Moved Heart", 9), change("Moved Heart", 8), change("Moved Heart", 7), change("Moved Heart", 3), change("Added Heart", 2), change("Added Heart", 2, "you")]);
  expect(entries.map((entry) => [entry.change.id, entry.count])).toEqual([["9", 3], ["3", 1], ["2", 1], ["2", 1]]);
});

describe("loading a long log bit by bit", () => {
  const some = (ids: string) => [...ids].map((id) => ({ id }) as PageChange);
  const show = (log: { changes: PageChange[]; isAll: boolean }) => log.changes.map((change) => change.id).join("") + (log.isAll ? "." : "");

  it("adds newer ones on top and older ones below, until there are no more", () => {
    let log = withLatest(null, some("fed"), 3);
    expect(show(log)).toBe("fed");
    log = withLatest(log, some("hgf"), 3);
    expect(show(log)).toBe("hgfed");
    expect(withLatest(log, some("hgf"), 3)).toBe(log);
    log = withOlder(log, some("cb"), 3);
    expect(show(log)).toBe("hgfedcb.");
    expect(show(withLatest(log, some("ihg"), 3))).toBe("ihgfedcb.");
  });

  it("starts over rather than leave a gap", () => {
    expect(show(withLatest({ changes: some("cba"), isAll: true }, some("zyx"), 3))).toBe("zyx");
    expect(show(withLatest({ changes: [], isAll: true }, some("a"), 3))).toBe("a.");
  });
});

describe("the whole book", () => {
  const p = (id: string, position: number, extra: Partial<BookPage> = {}) => ({ id, position, title: null, is_locked: false, group_id: null, background_color: "white", background_style: "plain", ...extra }) as BookPage;
  const trip = { id: "T", page_id: null, name: "Trip", is_locked: false } as Group;
  const sky = { id: "S", page_id: "2", name: "Sky", is_locked: false } as Group;
  const before: BookState = { pages: [p("1", 1), p("2", 2, { group_id: "T" }), p("3", 3)], groups: [trip, sky], items: [item("a", { page_id: "1" }), item("b", { page_id: "2", group_id: "S" }), item("c", { page_id: "2" })] };
  const removal: Step = [
    { table: "pageItems", kind: "remove", rows: before.items.slice(1), cascades: true }, { table: "groups", kind: "remove", rows: [sky], cascades: true },
    { table: "pages", kind: "remove", rows: [before.pages[1]!] }, { table: "groups", kind: "remove", rows: [trip] },
  ];
  const act = (state: BookState, step: Step): BookState => ({
    pages: step.filter((op) => op.table === "pages").reduce(applied, state.pages).toSorted((a, b) => a.position - b.position),
    items: step.filter((op) => op.table === "pageItems").reduce(applied, state.items),
    groups: step.filter((op) => op.table === "groups").reduce(applied, state.groups),
  });
  const show = (state: BookState) => [state.pages.map((page) => page.id + (page.group_id ?? "")).join(" "), state.items.map((one) => one.id).sort().join(""), state.groups.map((group) => group.id).sort().join("")];
  const after = act(before, removal);
  const change = { id: "x", ops: byBook(removal, before.groups) } as PageChange;

  it("keeps all of a removed page in the log, but not what's only about a page", () => {
    expect(change.ops).toEqual(removal);
    const mixed: Step = [changing("pages", before.pages, (page) => ({ position: page.position + 1, background_color: "pink" })), changing("pageItems", before.items, () => ({ x: 4 })), changing("groups", before.groups, () => ({ name: "New" }))];
    const kept = byBook(mixed, before.groups);
    expect(kept.map((op) => op.table)).toEqual(["pages", "groups"]);
    expect(kept[0]).toMatchObject({ changes: [{ after: { position: 2 } }, {}, {}] });
    expect(JSON.stringify(kept)).not.toContain("pink");
    expect(kept[1]).toMatchObject({ changes: [{ id: "T" }] });
    expect(byBook([changing("pageItems", before.items, () => ({ x: 4 }))], before.groups)).toEqual([]);
  });

  it("brings back a removed page with everything on it, keeping what's been done since", () => {
    const later = act(after, [changing("pages", after.pages, (page) => ({ position: page.position * 10 })), { table: "pageItems", kind: "add", rows: [item("new", { page_id: "3" })] }]);
    expect(goneSince(change, later.pages).map((page) => page.id)).toEqual(["2"]);
    expect(show(act(later, bringingBack(change, later)))).toEqual(["2T 1 3", "abcnew", "ST"]);
    expect(goneSince(change, before.pages)).toEqual([]);
    expect(bringingBack(change, before)).toEqual([]);
  });

  it("brings a page back on its own when its group has gone in the meantime", () => {
    const alone = { ...change, ops: removal.slice(0, 3) };
    expect(show(act(after, bringingBack(alone, after)))).toEqual(["1 2 3", "abc", "S"]);
  });

  it("goes back to the pages, order and groups there were, leaving other pages' contents alone", () => {
    const added: Step = [{ table: "pages", kind: "add", rows: [p("4", 4)] }];
    const moved: Step = [changing("pages", after.pages, (page) => ({ position: page.id === "3" ? 0.5 : page.position }))];
    let now = act(act(after, moved), added);
    now = act(now, [{ table: "pageItems", kind: "add", rows: [item("d", { page_id: "4" }), item("e", { page_id: "1" })] }]);
    const log = [byBook(added, now.groups), byBook(moved, now.groups), change.ops];
    const then = rewindBook(now, log);
    expect(then.pages.map((page) => page.id)).toEqual(["1", "2", "3"]);
    const result = act(now, stepBetweenBooks(now, then));
    expect(show(result)).toEqual(["1 2T 3", "abce", "ST"]);
    expect(stepBetweenBooks(result, then)).toEqual([]);
    // Partway back
    expect(rewindBook(now, log.slice(0, 1)).pages.map((page) => page.id)).toEqual(["3", "1"]);
  });
});
