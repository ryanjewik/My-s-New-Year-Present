import { describe, expect, it } from "vitest";
import type { BookPage, PageItem } from "./geometry";
import type { Group } from "./groups";
import { type Step, applied, changing } from "./history";
import { type PageChange, type PageState, byPage, condense, rewind, stepBetween, withLatest, withOlder } from "./pageLog";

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
