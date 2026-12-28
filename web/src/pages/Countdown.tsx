import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { type TimeLeft, formatTimeLeft, timeLeft, toInputValue } from "../lib/countdown";
import { getData } from "../lib/data";
import { useLoad } from "../lib/useLoad";

export function useNextVisit() {
  return useLoad(useCallback(async () => (await getData()).getNextVisit(), []));
}

/** The ticking numbers, or null once the visit has started. */
export function useTimeLeft(target: Date | null) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return target && timeLeft(target, now);
}

const visitFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric",
  hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

export function Countdown() {
  const loaded = useNextVisit();
  if (loaded.status === "loading") return <div className="countdown paper" aria-busy="true" />;
  if (loaded.status === "error") {
    return <div className="countdown paper"><small>Couldn't load the countdown. Refresh to try again.</small></div>;
  }
  return <CountdownCard initial={loaded.value} />;
}

const units = ["days", "hrs", "min", "sec"];

/** The time left as four little paper number cards. */
export function Clock({ left }: { left: TimeLeft }) {
  return (
    <span className="clock" role="timer">
      {formatTimeLeft(left).split(":").map((value, i) => (
        <span key={units[i]}><strong>{value}</strong> <small>{units[i]}</small></span>
      ))}
    </span>
  );
}

function CountdownCard({ initial }: { initial: Date | null }) {
  const [visit, setVisit] = useState(initial);
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const left = useTimeLeft(visit);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new Date(String(new FormData(event.currentTarget).get("visit")));
    try {
      await (await getData()).saveNextVisit(next);
      setVisit(next);
      setError(false);
      dialog.current?.close();
    } catch (cause) {
      console.error(cause);
      setError(true);
    }
  }

  return (
    <>
      <button className="countdown paper" onClick={() => dialog.current?.showModal()}>
        {left && visit ? (
          <>
            <small>until I see you</small>
            <Clock left={left} />
            <small>{visitFormat.format(visit)}</small>
          </>
        ) : (
          <>
            <strong className="together">{visit ? "We're together!" : "When's our next visit?"}</strong>
            <small>Tap to set the next one</small>
          </>
        )}
      </button>

      <dialog ref={dialog} aria-labelledby="visit-heading">
        <form className="paper" onSubmit={save}>
          <h2 id="visit-heading">Next visit</h2>
          <label>
            Date and time
            <input
              key={visit?.getTime()}
              name="visit"
              type="datetime-local"
              required
              defaultValue={visit ? toInputValue(visit) : undefined}
            />
          </label>
          <small>In your phone's time zone.</small>
          {error && <p className="error" role="alert">Couldn't save. Try again.</p>}
          <div className="row">
            <button type="button" className="button quiet" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="button">Save</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
