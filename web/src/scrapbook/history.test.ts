import { expect, it } from "vitest";
import { type Step, applied, changing, invert, isEmpty } from "./history";

const rows = [{ id: "a", n: 1, name: null as string | null }, { id: "b", n: 2, name: "B" }];

it("goes there and back again", () => {
  const step: Step = [
    changing("pages", rows, (row) => ({ n: row.n * 10, name: "x" })),
    { table: "pages", kind: "add", rows: [{ id: "c" }] },
    { table: "pages", kind: "remove", rows: [rows[0]!] },
  ];
  const run = (from: typeof rows, steps: Step) => steps.reduce(applied, from);
  const after = run(rows, step);
  expect(after).toEqual([{ id: "b", n: 20, name: "x" }, { id: "c" }]);
  // The removed row comes back as it was when it was removed
  expect(run(after, invert(step)).sort((a, b) => a.id.localeCompare(b.id))).toEqual(rows);
  expect(invert(invert(step))).toEqual(step);
});

it("leaves out changes that change nothing", () => {
  expect(isEmpty(changing("pages", rows, (row) => ({ n: row.n })))).toBe(true);
  expect(changing("pages", rows, () => ({ n: 2, name: undefined }))).toMatchObject({
    changes: [{ id: "a", before: { n: 1, name: null }, after: { n: 2, name: null } }, { id: "b", before: { name: "B" }, after: { name: null } }],
  });
});
