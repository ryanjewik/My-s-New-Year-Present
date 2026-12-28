import { expect, it } from "vitest";
import { overall } from "./uploadProgress";

it("sums up a batch, with big photos counting for more", () => {
  const sizes = [1, 3, 4];
  const uploads = [{ status: "added", progress: 1 }, { status: "adding", progress: 0.5 }, { status: "waiting", progress: 0 }] as const;
  const going = overall([...uploads], (i) => sizes[i]!);
  expect(going).toMatchObject({ total: 3, added: 1, failed: 0, busy: true });
  expect(going.progress).toBeCloseTo(2.5 / 8);
});

it("finishes even when some photos fail", () => {
  expect(overall([{ status: "added", progress: 1 }, { status: "failed", progress: 0.2 }], () => 1)).toMatchObject({ failed: 1, busy: false, progress: 1 });
  expect(overall([], () => 1)).toMatchObject({ total: 0, busy: false, progress: 0 });
});
