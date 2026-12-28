export interface BucketItem {
  id: string;
  title: string;
  /** Who added it */
  created_by: string | null;
  notes: string | null;
  /** 1 to 3, where 3 matters most */
  importance: number;
  /** A day like 2027-01-03, or null for someday */
  target_date: string | null;
  done_at: string | null;
  created_at: string;
}

const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** Whole days from today, in this device's time zone. Negative once it's past. */
export function daysUntil(day: string, now: Date): number {
  return Math.round((midnight(new Date(`${day}T00:00`)).getTime() - midnight(now).getTime()) / 86_400_000);
}

function soonness(item: BucketItem, now: Date): number {
  if (!item.target_date) return 0;
  const days = daysUntil(item.target_date, now);
  if (days <= 7) return 3;
  if (days <= 30) return 2;
  return days <= 90 ? 1 : 0;
}

/** Most relevant first: importance plus how soon. Ties go to the nearest date, then the oldest item. */
export function byRelevance(items: BucketItem[], now: Date): BucketItem[] {
  const score = (item: BucketItem) => item.importance + soonness(item, now);
  return [...items].sort(
    (a, b) =>
      score(b) - score(a) ||
      (a.target_date ?? "9999").localeCompare(b.target_date ?? "9999") ||
      a.created_at.localeCompare(b.created_at),
  );
}

export function whenLabel(day: string | null, now: Date): string {
  if (!day) return "someday";
  const days = daysUntil(day, now);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= 14) return `in ${days} days`;
  const date = new Date(`${day}T00:00`);
  const sameYear = date.getFullYear() === now.getFullYear() || days < 180;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: sameYear ? undefined : "numeric" });
}
