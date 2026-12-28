import { expect, it, vi } from "vitest";

// The real client needs a browser
vi.mock("./neon", () => ({ neon: null, isDemo: false }));
const { sameColumns } = await import("./data");

it("saves rows together using only the columns they all have", () => {
  expect(sameColumns([{ id: 1, name: null, created_by: "me" }, { id: 2, name: "x" }])).toEqual([{ id: 1, name: null }, { id: 2, name: "x" }]);
  expect(sameColumns([])).toEqual([]);
});
