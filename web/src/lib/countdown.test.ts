import { describe, expect, it } from "vitest";
import { formatTimeLeft, timeLeft, toInputValue } from "./countdown";

const visit = new Date("2027-01-03T14:00:00-06:00");

describe("timeLeft", () => {
  it("counts down from New Year's in Central time to the visit", () => {
    const left = timeLeft(visit, new Date("2027-01-01T00:00:00-06:00"));
    expect(left).toEqual({ days: 2, hours: 14, minutes: 0, seconds: 0 });
  });

  it("gives the same answer whatever time zone 'now' is written in", () => {
    expect(timeLeft(visit, new Date("2027-01-03T19:59:59Z"))).toEqual({
      days: 0, hours: 0, minutes: 0, seconds: 1,
    });
  });

  it("returns null at and after the visit", () => {
    expect(timeLeft(visit, visit)).toBeNull();
    expect(timeLeft(visit, new Date("2027-02-01T00:00:00Z"))).toBeNull();
  });
});

it("formats like the mockup", () => {
  expect(formatTimeLeft({ days: 13, hours: 3, minutes: 48, seconds: 24 })).toBe("13:03:48:24");
});

it("round-trips through a datetime-local input", () => {
  expect(new Date(toInputValue(visit)).getTime()).toBe(visit.getTime());
});
