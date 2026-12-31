import { type FormEvent, useEffect, useState } from "react";
import { type TimeLeft, formatTimeLeft, timeLeft, toInputValue } from "../lib/countdown";
import type { DataSource } from "../lib/data";
import { useRows } from "../lib/useRows";
import { type Visit, nowAndNext, plannedVisits } from "../lib/visits";
import { Couple } from "./Couple";
import { Loading } from "./Loading";
import { Modal, RemoveButton } from "./Modal";

const visitsTable = (data: DataSource) => data.visits;
export const useVisits = () => useRows(visitsTable);

/** The current time, updated every second. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const units = ["days", "hrs", "min", "sec"];

export function Clock({ left }: { left: TimeLeft }) {
  return (
    <span className="clock" role="timer">
      {formatTimeLeft(left).split(":").map((value, i) => (
        <span key={units[i]}><strong>{value}</strong> <small>{units[i]}</small></span>
      ))}
    </span>
  );
}

/** A little tear-off calendar page. Blank until there's a date. */
function CalendarPage({ date }: { date: Date | null }) {
  return (
    <span className="calendar-page" aria-hidden="true">
      <span>{date ? date.toLocaleDateString(undefined, { month: "short" }) : "?"}</span>
      <strong>{date ? date.getDate() : "?"}</strong>
    </span>
  );
}

const dayAndTime = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });

export function Countdown() {
  const visits = useVisits();
  const now = useNow();
  const [open, setOpen] = useState(false);

  if (visits.failed) {
    return <div className="countdown paper"><small>Couldn't load the countdown. Refresh to try again.</small></div>;
  }
  if (!visits.rows) return <div className="countdown paper"><Loading inline label="Loading the countdown" /></div>;

  const { current, upcoming } = nowAndNext(visits.rows, now);
  const next = upcoming[0];
  const starts = next ? new Date(next.starts_at) : null;
  const left = starts && timeLeft(starts, now);
  const more = upcoming.length - 1;

  return (
    <>
      <button className="countdown paper" onClick={() => setOpen(true)}>
        <span className="visit">
          {current ? <Couple /> : <CalendarPage date={starts} />}
          <span>
            <strong>{current ? "We're together!" : next ? "until I see you" : "When's our next visit?"}</strong>
            <small>
              {current
                ? current.title || (starts ? `Next: ${day.format(starts)}` : "Tap to plan the next one")
                : starts
                  ? next!.title || dayAndTime.format(starts)
                  : "Tap to plan one"}
            </small>
          </span>
        </span>
        {!current && left && <Clock left={left} />}
        {!current && more > 0 && <small className="stamp">+{more} more planned</small>}
      </button>
      {open && <VisitsDialog visits={visits} onClose={() => setOpen(false)} />}
    </>
  );
}

function VisitsDialog({ visits, onClose }: { visits: ReturnType<typeof useVisits>; onClose: () => void }) {
  const planned = plannedVisits(visits.rows ?? [], new Date());
  const [editing, setEditing] = useState<Visit | "new" | null>(planned.length ? null : "new");

  if (editing) {
    const visit = editing === "new" ? null : editing;
    const back = () => (planned.length ? setEditing(null) : onClose());
    return (
      <Modal title={visit ? "Change visit" : "Plan a visit"} onClose={onClose}>
        <VisitForm
          visit={visit}
          onCancel={back}
          onSave={async (values) => {
            await (visit ? visits.change(visit.id, values) : visits.add(values));
            setEditing(null);
          }}
          onRemove={visit && (async () => {
            await visits.remove(visit.id);
            setEditing(null);
          })}
        />
      </Modal>
    );
  }

  return (
    <Modal title="Our visits" onClose={onClose}>
      {planned.length === 0 && <p>Nothing planned yet.</p>}
      <ul className="visit-list">
        {planned.map((visit) => (
          <li key={visit.id}>
            <button className="visit" onClick={() => setEditing(visit)}>
              <CalendarPage date={new Date(visit.starts_at)} />
              <span>
                <strong>{visit.title || "Seeing you"}</strong>
                <small>
                  {dayAndTime.format(new Date(visit.starts_at))}
                  {visit.ends_at && ` to ${day.format(new Date(visit.ends_at))}`}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="button quiet" onClick={onClose}>Done</button>
        <button className="button" onClick={() => setEditing("new")}>Plan another</button>
      </div>
    </Modal>
  );
}

/** Splits a time into what the date and time boxes need. */
const split = (date: Date) => {
  const [on, at] = toInputValue(date).split("T");
  return { on: on!, at: at! };
};
const join = ({ on, at }: { on: string; at: string }) => new Date(`${on}T${at}`);

function VisitForm({ visit, onSave, onRemove, onCancel }: {
  visit: Visit | null;
  onSave: (values: Partial<Visit>) => Promise<void>;
  onRemove: (() => Promise<void>) | null;
  onCancel: () => void;
}) {
  const [starts, setStarts] = useState(visit ? split(new Date(visit.starts_at)) : { on: "", at: "12:00" });
  const [ends, setEnds] = useState(visit?.ends_at ? split(new Date(visit.ends_at)) : null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Keeps the form open with a message if saving fails. */
  async function attempt(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      console.error(cause);
      setError("Couldn't save that. Try again.");
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title")).trim();
    if (ends && join(ends) <= join(starts)) return setError("The end needs to be after the start.");
    void attempt(() =>
      onSave({
        starts_at: join(starts).toISOString(),
        ends_at: ends ? join(ends).toISOString() : null,
        title: title || null,
      }),
    );
  }

  return (
    <form onSubmit={submit}>
      <div className="visit">
        <CalendarPage date={starts.on ? join({ ...starts, at: "12:00" }) : null} />
        <label>
          What's the plan?
          <input name="title" maxLength={80} placeholder="optional" defaultValue={visit?.title ?? ""} />
        </label>
      </div>

      <DayAndTime label="Starts" value={starts} onChange={setStarts} />
      {ends ? (
        <div>
          <DayAndTime label="Ends" value={ends} onChange={setEnds} />
          <button type="button" className="link" onClick={() => setEnds(null)}>No end time</button>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setEnds({ ...starts })}>Add an end time</button>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        {onRemove && <RemoveButton onRemove={() => attempt(onRemove)} />}
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button" disabled={busy}>Save</button>
      </div>
    </form>
  );
}

function DayAndTime({ label, value, onChange }: {
  label: string;
  value: { on: string; at: string };
  onChange: (value: { on: string; at: string }) => void;
}) {
  return (
    <fieldset className="day-and-time">
      <legend>{label}</legend>
      <input type="date" required aria-label={`${label} on`} value={value.on} onChange={(e) => onChange({ ...value, on: e.target.value })} />
      <input type="time" required aria-label={`${label} at`} value={value.at} onChange={(e) => onChange({ ...value, at: e.target.value })} />
    </fieldset>
  );
}
