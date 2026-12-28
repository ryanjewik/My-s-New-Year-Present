export interface Row {
  id: string;
}

export type TableName = "pages" | "pageItems" | "groups";

/** One change to one table, with enough in it to be taken back. */
export type Op =
  | {
      table: TableName;
      kind: "add" | "remove";
      rows: Row[];
      /** When removed, the database takes these away itself along with their page */
      cascades?: boolean;
    }
  | { table: TableName; kind: "change"; changes: { id: string; before: object; after: object }[] };

/** Everything one tap did, in the order it has to be saved. */
export type Step = Op[];

/** Changes to some rows. Rows that wouldn't end up different are left out. */
export function changing<T extends Row>(table: TableName, rows: T[], valuesFor: (row: T, index: number) => Partial<T>): Op {
  const changes = rows.flatMap((row, i) => {
    const after = valuesFor(row, i);
    const keys = (Object.keys(after) as (keyof T)[]).filter((key) => after[key] !== row[key]);
    if (keys.length === 0) return [];
    const pick = (from: Partial<T>) => Object.fromEntries(keys.map((key) => [key, from[key] ?? null]));
    return [{ id: row.id, before: pick(row), after: pick(after) }];
  });
  return { table, kind: "change", changes };
}

export const isEmpty = (op: Op) => (op.kind === "change" ? op.changes : op.rows).length === 0;

/** The step that takes this one back. */
export function invert(step: Step): Step {
  return step.map((op): Op =>
    op.kind === "change"
      ? { ...op, changes: op.changes.map(({ id, before, after }) => ({ id, before: after, after: before })) }
      : { ...op, kind: op.kind === "add" ? "remove" : "add" },
  ).reverse();
}

/** A table's rows after a change. */
export function applied<T extends Row>(rows: T[], op: Op): T[] {
  if (op.kind === "change") {
    const after = new Map(op.changes.map((change) => [change.id, change.after]));
    return rows.map((row) => (after.has(row.id) ? { ...row, ...after.get(row.id) } : row));
  }
  const ids = new Set(op.rows.map((row) => row.id));
  const others = rows.filter((row) => !ids.has(row.id));
  return op.kind === "add" ? [...others, ...(op.rows as T[])] : others;
}
