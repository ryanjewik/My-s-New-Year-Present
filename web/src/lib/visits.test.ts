import { describe, expect, it } from "vitest";
import { type Visit, nowAndNext, plannedVisits } from "./visits";

const visit = (id: string, starts_at: string, ends_at: string | null = null): Visit => ({ id, starts_at, ends_at, title: null });
const january = visit("jan", "2027-01-03T14:00:00-06:00");
const february = visit("feb", "2027-02-13T10:00:00-06:00", "2027-02-15T18:00:00-06:00");
const at = (time: string) => nowAndNext([february, january], new Date(time));

describe("which visit to show", () => {
  it("counts down to the soonest one, whatever order they were added in", () => {
    const { current, upcoming } = at("2027-01-01T00:00:00-06:00");
    expect(current).toBeNull();
    expect(upcoming.map((v) => v.id)).toEqual(["jan", "feb"]);
  });

  it("knows when we're together, and what's after that", () => {
    const { current, upcoming } = at("2027-01-03T20:00:00-06:00");
    expect(current?.id).toBe("jan");
    expect(upcoming.map((v) => v.id)).toEqual(["feb"]);
  });

  it("moves on after a day when no end was set", () => {
    expect(at("2027-01-04T14:00:01-06:00").current).toBeNull();
  });

  it("uses the end when there is one", () => {
    expect(at("2027-02-15T17:59:00-06:00").current?.id).toBe("feb");
    expect(at("2027-02-15T18:00:00-06:00")).toEqual({ current: null, upcoming: [] });
  });
});

it("drops visits that are over", () => {
  expect(plannedVisits([january, february], new Date("2027-01-20T00:00:00Z")).map((v) => v.id)).toEqual(["feb"]);
});
