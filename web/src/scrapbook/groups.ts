/** A named group: of pages, or of layers on the page it belongs to. */
export interface Group {
  id: string;
  /** Empty for a group of pages */
  page_id: string | null;
  name: string;
  is_locked: boolean;
}

/** Anything that can be in a group: a page or a layer. */
export interface Member {
  id: string;
  group_id: string | null;
}

/** One line in the drawer: a group's heading, or a single page or layer. */
export interface Line<T> {
  key: string;
  group: Group | null;
  heading: boolean;
  /** Everything in the group for a heading, otherwise just the one */
  members: T[];
}

const has = <T extends Member>(some: T[]) => {
  const ids = new Set(some.map((one) => one.id));
  return (one: Member) => ids.has(one.id);
};

/** Lists things with their groups' headings. Groups in `closed` show only the heading. */
export function linesOf<T extends Member>(order: T[], groups: Group[], closed: Set<string>): Line<T>[] {
  const known = new Map(groups.map((group) => [group.id, group]));
  const seen = new Set<string>();
  return order.flatMap((one): Line<T>[] => {
    const group = known.get(one.group_id ?? "");
    if (!group) return [{ key: one.id, group: null, heading: false, members: [one] }];
    if (seen.has(group.id)) return [];
    seen.add(group.id);
    const members = order.filter((other) => other.group_id === group.id);
    const inside = members.map((member) => ({ key: member.id, group, heading: false, members: [member] }));
    return [{ key: group.id, group, heading: true, members }, ...(closed.has(group.id) ? [] : inside)];
  });
}

/** How many lines move together when this one is dragged. */
export function lengthOf<T>(lines: Line<T>[], index: number): number {
  const line = lines[index]!;
  if (!line.heading) return 1;
  let end = index + 1;
  while (lines[end] && !lines[end]!.heading && lines[end]!.group?.id === line.group!.id) end++;
  return end - index;
}

/**
 * What the order becomes when a line is dropped at `to`, counting without the lines being moved.
 * Dropping something among a group's members puts it in the group.
 */
export function arrange<T extends Member>(lines: Line<T>[], from: number, to: number) {
  const held = lines[from]!;
  const count = lengthOf(lines, from);
  const rest = lines.filter((_, i) => i < from || i >= from + count);
  const isInside = (line?: Line<T>) => Boolean(line?.group && !line.heading);

  let group_id = held.heading ? held.group!.id : null;
  if (held.heading) {
    // Groups don't go inside each other, so go past this one or stop before it
    while (isInside(rest[to])) to += to > from ? 1 : -1;
  } else if (isInside(rest[to])) {
    group_id = rest[to]!.group!.id;
  } else if (held.group && rest[to - 1]?.group?.id === held.group.id) {
    // Still at the end of the group it was in
    group_id = held.group.id;
  }

  const moving = has(held.members);
  const order: T[] = [];
  rest.forEach((line, i) => {
    if (i === to) order.push(...held.members);
    // An open group's members have lines of their own
    if (!line.heading) order.push(...line.members);
    else if (!(isInside(rest[i + 1]) && rest[i + 1]!.group!.id === line.group!.id)) order.push(...line.members.filter((member) => !moving(member)));
  });
  if (to >= rest.length) order.push(...held.members);
  return { order, moved: held.members, group_id };
}

/** Puts things into an order at `at`, or just after the group that spot is in the middle of. */
export function insertAt<T extends Member>(order: T[], at: number, added: T[]): T[] {
  const joining = added[0]?.group_id ?? null;
  while (order[at - 1]?.group_id && order[at - 1]!.group_id === order[at]?.group_id && order[at]!.group_id !== joining) at++;
  return [...order.slice(0, at), ...added, ...order.slice(at)];
}

/** Brings things together where `anchor` is now. */
export function gather<T extends Member>(order: T[], members: T[], anchor: T): T[] {
  const chosen = has(members);
  const at = order.slice(0, order.indexOf(anchor)).filter((one) => !chosen(one)).length;
  return insertAt(order.filter((one) => !chosen(one)), at, order.filter(chosen));
}

/** The group these make up all of, if there is one. */
export function wholeGroup<T extends Member>(some: T[], all: T[], groups: Group[]): Group | null {
  const id = some[0]?.group_id;
  if (!id || some.some((one) => one.group_id !== id)) return null;
  if (all.filter((one) => one.group_id === id).length !== some.length) return null;
  return groups.find((group) => group.id === id) ?? null;
}

/** One step forward or back, staying inside a group and stepping over whole ones. Null at the end. */
export function nudge<T extends Member>(order: T[], members: T[], way: 1 | -1): T[] | null {
  const chosen = has(members);
  const rest = order.filter((one) => !chosen(one));
  const moved = order.filter(chosen);
  let at = order.slice(0, order.findIndex(chosen)).length;
  const next = () => (way === 1 ? rest[at] : rest[at - 1]);
  const passed = next();
  if (!passed) return null;

  const home = moved.length === 1 ? moved[0]!.group_id : null;
  if (home && rest.some((one) => one.group_id === home)) {
    if (passed.group_id !== home) return null;
    at += way;
  } else {
    do at += way;
    while (passed.group_id && next()?.group_id === passed.group_id);
  }
  return [...rest.slice(0, at), ...moved, ...rest.slice(at)];
}

/**
 * New numbers for a new order, as few as possible: usually only what moved.
 * Everything is counted again if there's no room in between.
 */
export function renumber<T extends { id: string }>(order: T[], moved: T[], numberOf: (one: T) => number): Map<string, number> {
  const ids = new Set(moved.map((one) => one.id));
  const at = order.findIndex((one) => ids.has(one.id));
  const [before, after] = [order[at - 1], order[at + moved.length]];
  const low = before ? numberOf(before) : after ? numberOf(after) - moved.length - 1 : 0;
  const high = after ? numberOf(after) : low + moved.length + 1;
  const between = (high - low) / (moved.length + 1);
  const next = new Map(order.slice(at, at + moved.length).map((one, i) => [one.id, low + between * (i + 1)]));
  const number = (one: T) => next.get(one.id) ?? numberOf(one);
  const inOrder = order.every((one, i) => i === 0 || number(order[i - 1]!) < number(one));
  return inOrder ? next : new Map(order.map((one, i) => [one.id, i + 1]));
}

/** Copies, with whole groups copied into new groups. Others come out on their own. */
export function copyMembers<T extends Member>(some: T[], all: T[], groups: Group[], page_id: string | null) {
  const copied = new Map<string, Group>();
  for (const group of groups) {
    const members = some.filter((one) => one.group_id === group.id);
    if (members.length > 0 && wholeGroup(members, all, groups)) {
      copied.set(group.id, { id: crypto.randomUUID(), page_id, name: group.name, is_locked: group.is_locked });
    }
  }
  return {
    groups: [...copied.values()],
    members: some.map((one) => ({ ...one, id: crypto.randomUUID(), group_id: copied.get(one.group_id ?? "")?.id ?? null })),
  };
}
