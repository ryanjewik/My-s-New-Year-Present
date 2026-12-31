import { type CSSProperties, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "../Link";
import { type BucketItem, byRelevance, whenLabel } from "../lib/bucket";
import { toInputValue } from "../lib/countdown";
import type { DataSource } from "../lib/data";
import { play } from "../lib/sounds";
import { useRows } from "../lib/useRows";
import { nowAndNext } from "../lib/visits";
import { useVisits } from "./Countdown";
import { usePeople } from "../lib/people";
import { Avatar } from "./Avatar";
import { Loading } from "./Loading";
import { Modal, RemoveButton } from "./Modal";
import { Page } from "./Page";

const WIDGET_ITEMS = 3;
/** Long enough for the petals and the row folding away. Matches "just-done" in app.css. */
const LINGER = 1700;
/** Where each petal flies to, in rem, and how much it spins */
const burst = [[-1.6, -2.4, -120], [-0.4, -3.1, 80], [0.9, -3, 200], [2.2, -2.3, -60], [3, -1, 150], [2.7, 0.7, -200], [1.2, 1.7, 100], [-0.5, 1.6, -90], [-1.7, 0.4, 170]] as const;

const bucketTable = (data: DataSource) => data.bucketList;

function useBucketList() {
  const { rows, failed, add, change, remove } = useRows(bucketTable);
  // Items just ticked off stay put for a moment, so you can see it happen.
  const [lingering, setLingering] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function toggle(item: BucketItem) {
    setError(false);
    const settle = () => setLingering((ids) => ids.filter((id) => id !== item.id));
    if (!item.done_at) {
      setLingering((ids) => [...ids, item.id]);
      play("done");
    }
    try {
      await change(item.id, { done_at: item.done_at ? null : new Date().toISOString() });
      timers.current.push(window.setTimeout(settle, LINGER));
    } catch (cause) {
      console.error(cause);
      settle();
      setError(true);
    }
  }

  const all = rows ?? [];
  return {
    loading: rows === null && !failed,
    failed,
    error,
    open: byRelevance(all.filter((item) => !item.done_at || lingering.includes(item.id)), new Date()),
    done: all
      .filter((item) => item.done_at && !lingering.includes(item.id))
      .sort((a, b) => b.done_at!.localeCompare(a.done_at!)),
    isJustDone: (item: BucketItem) => item.done_at !== null && lingering.includes(item.id),
    add, change, remove, toggle,
  };
}

function Item({ item, justDone, onToggle, children }: { item: BucketItem; justDone: boolean; onToggle: () => void; children: ReactNode }) {
  const person = usePeople().people.get(item.created_by ?? "");
  return (
    <li className={`${item.done_at ? "done" : ""} ${justDone ? "just-done" : ""}`}>
      {justDone && (
        <span className="burst" aria-hidden="true">
          {burst.map(([x, y, spin], i) => <i key={i} style={{ "--x": `${x}rem`, "--y": `${y}rem`, "--spin": `${spin}deg` } as CSSProperties} />)}
        </span>
      )}
      <button className="box" role="checkbox" aria-checked={Boolean(item.done_at)} aria-label={`Done: ${item.title}`} onClick={onToggle} />
      {children}
      <Avatar person={person} label={`Added by ${person?.display_name}`} />
      <small>
        {item.done_at ? (
          new Date(item.done_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })
        ) : (
          <>
            <span role="img" aria-label={`Importance ${item.importance} of 3`}>{"♥".repeat(item.importance)}</span>{" "}
            {whenLabel(item.target_date, new Date())}
          </>
        )}
      </small>
    </li>
  );
}

const Trouble = () => <p className="error" role="alert">Couldn't save that. Try again.</p>;

/** The most relevant few, on the home screen. */
export function BucketWidget() {
  const { loading, failed, error, open, isJustDone, toggle } = useBucketList();
  const shown = open.slice(0, WIDGET_ITEMS);
  const more = open.length - shown.length;
  return (
    <section className="bucket-widget paper">
      <h2><Link to="/bucket-list"><span className="title-bucket">Bucket list</span></Link></h2>
      {more > 0 && <small className="stamp">+{more} more</small>}
      {failed && <p>Couldn't load the list. Refresh to try again.</p>}
      {!loading && !failed && open.length === 0 && <p>What should we do together?</p>}
      {loading && <Loading inline label="Loading the list" />}
      <ul className="bucket-items">
        {shown.map((item) => (
          <Item key={item.id} item={item} justDone={isJustDone(item)} onToggle={() => toggle(item)}><span className="what"><span className="words">{item.title}</span></span></Item>
        ))}
      </ul>
      {error && <Trouble />}
    </section>
  );
}

export function BucketList() {
  const { loading, failed, error, open, done, isJustDone, add, change, remove, toggle } = useBucketList();
  const [editing, setEditing] = useState<BucketItem | "new" | null>(null);
  const edited = editing === "new" ? null : editing;

  const rows = (items: BucketItem[]) =>
    items.map((item) => (
      <Item key={item.id} item={item} justDone={isJustDone(item)} onToggle={() => toggle(item)}>
        <button className="title what" onClick={() => setEditing(item)}>
          <span className="words">{item.title}</span>
          {item.notes && <small>{item.notes}</small>}
        </button>
      </Item>
    ));

  return (
    <Page title="Bucket list" name="bucket">
      <div className="notepad paper">
        {loading && <Loading inline label="Loading the list" />}
        {failed && <p>Couldn't load the list. Refresh to try again.</p>}
        {!loading && !failed && open.length === 0 && <p>Nothing here yet. What should we do together?</p>}
        <ul className="bucket-items">{rows(open)}</ul>
        {error && <Trouble />}
      </div>
      <button className="button add-item" disabled={loading || failed} onClick={() => setEditing("new")}>Add something</button>

      {done.length > 0 && (
        <details className="notepad paper">
          <summary>Done together ({done.length})</summary>
          <ul className="bucket-items">{rows(done)}</ul>
        </details>
      )}

      {editing && (
        <Modal title={edited ? "Change item" : "Add to the list"} onClose={() => setEditing(null)}>
          <ItemForm
            item={edited}
            onCancel={() => setEditing(null)}
            onSave={async (values) => {
              await (edited ? change(edited.id, values) : add(values));
              setEditing(null);
            }}
            onRemove={edited && (async () => {
              await remove(edited.id);
              setEditing(null);
            })}
          />
        </Modal>
      )}
    </Page>
  );
}

function ItemForm({ item, onSave, onRemove, onCancel }: {
  item: BucketItem | null;
  onSave: (values: Partial<BucketItem>) => Promise<void>;
  onRemove: (() => Promise<void>) | null;
  onCancel: () => void;
}) {
  const visits = useVisits();
  const nextVisit = nowAndNext(visits.rows ?? [], new Date()).upcoming[0];
  const visitDay = nextVisit && toInputValue(new Date(nextVisit.starts_at)).slice(0, 10);

  const [day, setDay] = useState(item?.target_date ?? "");
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch (cause) {
      console.error(cause);
      setFailed(true);
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void attempt(() =>
      onSave({
        title: String(form.get("title")).trim(),
        notes: String(form.get("notes")).trim() || null,
        importance: Number(form.get("importance")),
        target_date: day || null,
      }),
    );
  }

  return (
    <form onSubmit={submit}>
      <label>
        What do we want to do?
        <input name="title" required pattern=".*\S.*" maxLength={120} defaultValue={item?.title} />
      </label>
      <fieldset>
        <legend>How much do we want it?</legend>
        <div className="hearts">
          {[1, 2, 3].map((n) => (
            <label key={n}>
              <input type="radio" name="importance" value={n} defaultChecked={n === (item?.importance ?? 2)} />
              <span aria-hidden="true">{"♥".repeat(n)}</span>
              <span className="sr-only">{n} of 3</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        By when?
        <input type="date" value={day} onChange={(event) => setDay(event.target.value)} />
      </label>
      <div className="chips">
        <button type="button" aria-pressed={day === ""} onClick={() => setDay("")}>Someday</button>
        {visitDay && (
          <button type="button" aria-pressed={day === visitDay} onClick={() => setDay(visitDay)}>Next visit</button>
        )}
      </div>
      <label>
        Notes (optional)
        <textarea name="notes" rows={2} defaultValue={item?.notes ?? ""} />
      </label>
      {failed && <Trouble />}
      <div className="row">
        {onRemove && <RemoveButton onRemove={() => attempt(onRemove)} />}
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button" disabled={busy}>Save</button>
      </div>
    </form>
  );
}
