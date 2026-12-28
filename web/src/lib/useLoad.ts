import { useEffect, useState } from "react";

type State<T> = { status: "loading" } | { status: "error" } | { status: "ready"; value: T };

/** The last result of each loader, so coming back to a page shows it straight away. */
const remembered = new Map<() => Promise<unknown>, unknown>();

/** Runs `load`, which must be defined outside the component. Refreshes in the background when it has run before. */
export function useLoad<T>(load: () => Promise<T>): State<T> {
  const [state, setState] = useState<State<T>>(() =>
    remembered.has(load) ? { status: "ready", value: remembered.get(load) as T } : { status: "loading" },
  );

  useEffect(() => {
    let active = true;
    load().then(
      (value) => {
        remembered.set(load, value);
        if (active) setState({ status: "ready", value });
      },
      (error) => {
        console.error(error);
        if (active) setState((old) => (old.status === "ready" ? old : { status: "error" }));
      },
    );
    return () => {
      active = false;
    };
  }, [load]);

  return state;
}
