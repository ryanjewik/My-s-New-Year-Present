import { useEffect, useState } from "react";

type State<T> = { status: "loading" } | { status: "error" } | { status: "ready"; value: T };

/** Runs `load` once when the component appears. `load` must be a stable function. */
export function useLoad<T>(load: () => Promise<T>): State<T> {
  const [state, setState] = useState<State<T>>({ status: "loading" });

  useEffect(() => {
    let active = true;
    load().then(
      (value) => active && setState({ status: "ready", value }),
      (error) => {
        console.error(error);
        if (active) setState({ status: "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [load]);

  return state;
}
