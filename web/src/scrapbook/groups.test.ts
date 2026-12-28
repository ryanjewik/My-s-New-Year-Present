import { describe, expect, it } from "vitest";
import { type Group, arrange, copyMembers, gather, insertAt, linesOf, nudge, renumber, wholeGroup } from "./groups";

const G: Group = { id: "G", page_id: null, name: "Trip", is_locked: false };
const H: Group = { ...G, id: "H" };
/** "a Gb Gc d" -> a, b and c in group G, d */
const make = (text: string) => text.split(" ").map((word) => ({ id: word.at(-1)!, group_id: word.length > 1 ? word[0]! : null }));
const show = (order: { id: string; group_id: string | null }[]) => order.map((one) => (one.group_id ?? "") + one.id).join(" ");
const lines = (text: string, closed: string[] = []) => linesOf(make(text), [G, H], new Set(closed));
/** The new order, with the moved ones in their new group */
function drop(text: string, from: number, to: number, closed: string[] = []) {
  const { order, moved, group_id } = arrange(lines(text, closed), from, to);
  return show(order.map((one) => (moved.includes(one) ? { ...one, group_id } : one)));
}

it("lists groups with their members, or only the heading when closed", () => {
  expect(lines("a Gb Gc d").map((line) => line.key)).toEqual(["a", "G", "b", "c", "d"]);
  expect(lines("a Gb Gc d", ["G"]).map((line) => line.key)).toEqual(["a", "G", "d"]);
  // Split up by the other person editing at the same time
  expect(lines("Ga b Gc").map((line) => line.key)).toEqual(["G", "a", "c", "b"]);
});

describe("dragging", () => {
  it("joins a group when dropped inside it, and leaves when dropped outside", () => {
    expect(drop("a Gb Gc d", 0, 2)).toBe("Gb Ga Gc d");
    expect(drop("a Gb Gc d", 4, 2)).toBe("a Gd Gb Gc");
    expect(drop("a Gb Gc d", 2, 0)).toBe("b a Gc d");
    expect(drop("a Gb Gc d", 2, 4)).toBe("a Gc d b");
  });

  it("reorders inside a group, even to the end or alone", () => {
    expect(drop("a Gb Gc d", 2, 3)).toBe("a Gc Gb d");
    expect(drop("a Gb c", 2, 2)).toBe("a Gb c");
  });

  it("moves a whole group, never into another one", () => {
    expect(drop("a Gb Gc d", 1, 0)).toBe("Gb Gc a d");
    expect(drop("a Gb Gc d", 1, 2)).toBe("a d Gb Gc");
    expect(drop("Ga Hb Hc d", 0, 1)).toBe("Hb Hc Ga d");
    expect(drop("a Hb Hc Gd", 4, 3)).toBe("a Gd Hb Hc");
  });

  it("goes around a closed group", () => {
    expect(drop("a Gb Gc d", 0, 1, ["G"])).toBe("Gb Gc a d");
    expect(drop("a Gb Gc d", 1, 2, ["G"])).toBe("a d Gb Gc");
  });
});

it("never drops new things into the middle of a group they aren't in", () => {
  expect(show(insertAt(make("Ga Gb c"), 1, make("x")))).toBe("Ga Gb x c");
  expect(show(insertAt(make("Ga Gb c"), 1, make("Gx")))).toBe("Ga Gx Gb c");
});

it("gathers scattered things in one place", () => {
  const order = make("a b c d e");
  expect(show(gather(order, [order[0]!, order[3]!], order[3]!))).toBe("b c a d e");
});

it("knows when a whole group is picked", () => {
  const all = make("a Gb Gc");
  expect(wholeGroup(all.slice(1), all, [G])).toBe(G);
  expect(wholeGroup(all.slice(1, 2), all, [G])).toBeNull();
  expect(wholeGroup(all, all, [G])).toBeNull();
});

it("steps over whole groups, and stays inside its own", () => {
  const order = make("a Gb Gc d");
  const step = (ids: string, way: 1 | -1) => {
    const next = nudge(order, order.filter((one) => ids.includes(one.id)), way);
    return next && show(next);
  };
  expect(step("a", 1)).toBe("Gb Gc a d");
  expect(step("d", -1)).toBe("a d Gb Gc");
  expect(step("b", 1)).toBe("a Gc Gb d");
  expect(step("b", -1)).toBeNull();
  expect(step("bc", 1)).toBe("a d Gb Gc");
  expect(step("d", 1)).toBeNull();
});

describe("numbering", () => {
  const rows = [1, 2, 3].map((n) => ({ id: String(n), n }));
  const x = { id: "x", n: 99 };
  const y = { id: "y", n: 98 };
  const number = (order: typeof rows, moved: typeof rows) => Object.fromEntries(renumber(order, moved, (row) => row.n));

  it("only changes what moved", () => {
    expect(number([rows[0]!, x, rows[1]!, rows[2]!], [x])).toEqual({ x: 1.5 });
    expect(number([x, y, ...rows], [x, y])).toEqual({ x: -1, y: 0 });
    expect(number([...rows, x, y], [x, y])).toEqual({ x: 4, y: 5 });
  });

  it("counts again when there's no room", () => {
    const same = [{ id: "1", n: 1 }, x, { id: "2", n: 1 }];
    expect(number(same, [x])).toEqual({ 1: 1, x: 2, 2: 3 });
  });
});

it("copies whole groups as groups, and the rest on their own", () => {
  const all = make("Ga Gb Hc Hd");
  const copy = copyMembers(all.slice(0, 3), all, [G, H], "page");
  expect(copy.groups).toMatchObject([{ name: "Trip", page_id: "page" }]);
  expect(copy.members.map((one) => one.group_id)).toEqual([copy.groups[0]!.id, copy.groups[0]!.id, null]);
  expect(new Set([...copy.members, ...all].map((one) => one.id)).size).toBe(7);
});
