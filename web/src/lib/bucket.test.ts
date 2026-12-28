import { expect, it } from "vitest";
import { type BucketItem, byRelevance, whenLabel } from "./bucket";

const now = new Date(2026, 11, 28, 23, 30);
const item = (title: string, importance: number, target_date: string | null = null, created_at = "2026-12-01"): BucketItem =>
  ({ id: title, title, created_by: null, notes: null, importance, target_date, done_at: null, created_at });
const order = (...items: BucketItem[]) => byRelevance(items, now).map((i) => i.title);

it("weighs importance and how soon together", () => {
  expect(order(item("someday big", 3), item("this week small", 1, "2027-01-02"), item("this week big", 3, "2027-01-03"), item("next month big", 3, "2027-01-20")))
    .toEqual(["this week big", "next month big", "this week small", "someday big"]);
});

it("keeps overdue items near the top", () => {
  expect(order(item("someday", 2), item("overdue", 2, "2026-12-20"))).toEqual(["overdue", "someday"]);
});

it("breaks ties by nearest date, then oldest", () => {
  expect(order(item("later", 2, "2027-01-03"), item("sooner", 2, "2026-12-30"))).toEqual(["sooner", "later"]);
  expect(order(item("newer", 2, null, "2026-12-20"), item("older", 2, null, "2026-12-02"))).toEqual(["older", "newer"]);
});

it("describes dates by the calendar, even late at night", () => {
  expect(whenLabel("2026-12-28", now)).toBe("today");
  expect(whenLabel("2026-12-29", now)).toBe("tomorrow");
  expect(whenLabel("2027-01-03", now)).toBe("in 6 days");
  expect(whenLabel("2026-12-27", now)).toBe("overdue");
  expect(whenLabel(null, now)).toBe("someday");
});
