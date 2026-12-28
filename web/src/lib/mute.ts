import { useSyncExternalStore } from "react";

/** The sound effects and the Wrapped song are turned off separately, and each device remembers. */
export type Audible = "effects" | "song";

const key = (what: Audible) => `muted-${what}`;
function stored(what: Audible) {
  try {
    return localStorage.getItem(key(what)) === "yes";
  } catch {
    return false; // private browsing can refuse
  }
}

const muted: Record<Audible, boolean> = { effects: stored("effects"), song: stored("song") };
const listeners = new Set<() => void>();

export const isMuted = (what: Audible) => muted[what];

export function setMuted(what: Audible, off: boolean) {
  muted[what] = off;
  try {
    localStorage.setItem(key(what), off ? "yes" : "no");
  } catch {
    // It still works until the tab closes
  }
  listeners.forEach((listener) => listener());
}

export function onMuteChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useMuted = (what: Audible) => useSyncExternalStore(onMuteChange, () => muted[what]);
