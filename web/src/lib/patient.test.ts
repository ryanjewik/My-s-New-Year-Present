import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { databaseFetch, patientFetch, untilGood } from "./patient";

const answers = (...list: (number | Error)[]) => {
  const fake = vi.fn(async () => {
    const next = list.length > 1 ? list.shift()! : list[0]!;
    if (next instanceof Error) throw next;
    return new Response(null, { status: next });
  });
  vi.stubGlobal("fetch", fake);
  return fake;
};
/** Lets all the waiting pass at once. */
async function finish<T>(work: Promise<T>) {
  const settled = work.then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.runAllTimersAsync();
  return settled;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("keeps asking while the database wakes up", async () => {
  const fake = answers(new Error("offline"), 503, 401, 404, 200);
  expect(await finish(patientFetch("/photos"))).toMatchObject({ value: { status: 200 } });
  expect(fake).toHaveBeenCalledTimes(5);
});

test("takes no for an answer", async () => {
  const fake = answers(403);
  expect(await finish(patientFetch("/photos"))).toMatchObject({ value: { status: 403 } });
  expect(fake).toHaveBeenCalledTimes(1);
});

test("gives up in the end, saying what went wrong", async () => {
  answers(new Error("offline"));
  expect(await finish(patientFetch("/photos"))).toMatchObject({ error: new Error("offline") });
});

test("asks again when there's no answer at all", async () => {
  const fake = vi.fn((_url: unknown, init?: RequestInit) =>
    fake.mock.calls.length > 1
      ? Promise.resolve(new Response(null, { status: 200 }))
      : new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("too slow")))));
  vi.stubGlobal("fetch", fake);
  expect(await finish(patientFetch("/photos"))).toMatchObject({ value: { status: 200 } });
  expect(fake).toHaveBeenCalledTimes(2);
});

test("never saves twice", async () => {
  const fake = answers(503);
  await finish(databaseFetch("/visits", { method: "POST" }));
  expect(fake).toHaveBeenCalledTimes(1);
});

test("stops at the first good answer", async () => {
  let n = 0;
  expect(await finish(untilGood(async () => ++n, (answer) => answer === 3))).toEqual({ value: 3 });
});
