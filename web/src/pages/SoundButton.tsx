import { type Audible, setMuted, useMuted } from "../lib/mute";
import { play } from "../lib/sounds";

const names: Record<Audible, string> = { effects: "sound effects", song: "music" };

/** Mutes the sound effects or the Wrapped song. */
export function SoundButton({ what, className = "" }: { what: Audible; className?: string }) {
  const muted = useMuted(what);
  const label = `${muted ? "Turn on" : "Mute"} ${names[what]}`;
  return (
    <button
      className={`sound ${className}`}
      aria-label={label}
      title={label}
      onClick={() => {
        setMuted(what, !muted);
        if (what === "effects" && muted) play("ready");
      }}
    >
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <path d="M5 12H10L17 6V26L10 20H5Z" />
        <path d={muted ? "M22 12L29 20M29 12L22 20" : "M21 12A6 6 0 0 1 21 20M24.5 8.5A11 11 0 0 1 24.5 23.5"} />
      </svg>
    </button>
  );
}
