export interface Visit {
  id: string;
  starts_at: string;
  ends_at: string | null;
  title: string | null;
}

const DAY = 86_400_000;

/** A visit with no end counts as lasting a day. */
function endOf(visit: Visit): number {
  return visit.ends_at ? Date.parse(visit.ends_at) : Date.parse(visit.starts_at) + DAY;
}

/** Visits that aren't over yet, soonest first. */
export function plannedVisits(visits: Visit[], now: Date): Visit[] {
  return visits
    .filter((visit) => endOf(visit) > now.getTime())
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

/** Splits planned visits into the one happening now and the ones still to come. */
export function nowAndNext(visits: Visit[], now: Date) {
  const planned = plannedVisits(visits, now);
  const isOn = (visit: Visit) => Date.parse(visit.starts_at) <= now.getTime();
  return { current: planned.find(isOn) ?? null, upcoming: planned.filter((visit) => !isOn(visit)) };
}
