import { isMuted } from "./mute";

/** The sound effects, quietest in meaning first. When several happen at once, only the last of these is heard. */
const order = ["tap", "close", "open", "go", "page", "place", "remove", "ready", "done"] as const;
export type Sound = (typeof order)[number];

/** They're made here instead of loaded, so there's nothing to download. Everything is soft: paper, wood and a small music box. */
interface Tools {
  /** A note that fades out. `to` makes it slide. */
  note: (at: number, from: number, length: number, volume: number, to?: number) => void;
  /** Air, for anything papery, sliding from one pitch to another */
  paper: (at: number, from: number, to: number, length: number, volume: number) => void;
}
const recipes: Record<Sound, (tools: Tools) => void> = {
  tap({ note }) {
    note(0, 620, 0.05, 0.16, 430);
  },
  open({ note, paper }) {
    paper(0, 900, 2600, 0.13, 0.05);
    note(0.01, 523, 0.13, 0.09);
    note(0.07, 784, 0.18, 0.08);
  },
  close({ note, paper }) {
    paper(0, 2200, 800, 0.12, 0.04);
    note(0, 659, 0.11, 0.07);
    note(0.06, 440, 0.15, 0.07);
  },
  /** Moving around the site */
  go({ note }) {
    note(0, 392, 0.2, 0.08);
    note(0.07, 523, 0.28, 0.07);
  },
  /** A page turning in the scrapbook. Kept low, because higher air sounds like static. */
  page({ note, paper }) {
    paper(0, 320, 620, 0.24, 0.13);
    paper(0.16, 520, 240, 0.22, 0.1);
    note(0.27, 170, 0.09, 0.07, 120);
  },
  place({ note, paper }) {
    note(0, 210, 0.1, 0.24, 120);
    paper(0, 3000, 1600, 0.06, 0.1);
  },
  remove({ paper }) {
    paper(0, 3600, 1500, 0.08, 0.25);
    paper(0.07, 2700, 900, 0.09, 0.2);
    paper(0.15, 1900, 500, 0.13, 0.15);
  },
  ready({ note }) {
    note(0, 784, 0.3, 0.1);
    note(0.11, 1175, 0.45, 0.09);
  },
  done({ note, paper }) {
    [659, 831, 988, 1319].forEach((pitch, i) => note(i * 0.075, pitch, 0.5, 0.1));
    paper(0.05, 2500, 5200, 0.45, 0.025);
  },
};

let hiss: AudioBuffer | undefined;
function noise(context: BaseAudioContext) {
  if (hiss) return hiss;
  hiss = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return hiss;
}

/** Builds a sound on any context, so it can also be drawn offline and measured. */
export function perform(context: BaseAudioContext, sound: Sound, start = context.currentTime + 0.01) {
  function shaped(source: AudioScheduledSourceNode, through: AudioNode, at: number, length: number, volume: number, attack: number) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, start + at);
    gain.gain.exponentialRampToValueAtTime(volume, start + at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + at + length);
    through.connect(gain).connect(context.destination);
    source.start(start + at);
    source.stop(start + at + length + 0.02);
  }
  recipes[sound]({
    note(at, from, length, volume, to = from) {
      // A quiet octave on top makes it sound struck, like a music box, instead of electronic
      for (const [times, share] of [[1, 1], [2, 0.22]] as const) {
        const tone = context.createOscillator();
        tone.frequency.setValueAtTime(from * times, start + at);
        tone.frequency.exponentialRampToValueAtTime(to * times, start + at + length);
        shaped(tone, tone, at, length / times, volume * share, 0.004);
      }
    },
    paper(at, from, to, length, volume) {
      const air = context.createBufferSource();
      air.buffer = noise(context);
      const filter = context.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(from, start + at);
      filter.frequency.exponentialRampToValueAtTime(to, start + at + length);
      air.connect(filter);
      shaped(air, filter, at, length, volume, length * 0.3);
    },
  });
}

let context: AudioContext | undefined;
let next: Sound | undefined;

/** Plays a sound, unless they're muted or nobody has touched the page yet. */
export function play(sound: Sound) {
  if (!context || isMuted("effects")) return;
  const isWaiting = next !== undefined;
  if (!next || order.indexOf(sound) > order.indexOf(next)) next = sound;
  if (isWaiting) return;
  setTimeout(async () => {
    const chosen = next!;
    next = undefined;
    const asked = performance.now();
    if (context!.state !== "running") await context!.resume().catch(() => {});
    // A sound that turns up late is worse than none
    if (context!.state === "running" && performance.now() - asked < 300 && !isMuted("effects")) perform(context!, chosen);
  }, 0);
}

/** Every button taps and every link chimes, unless something more particular is playing. */
export function listenForTaps() {
  function onClick(event: MouseEvent) {
    if (isMuted("effects") && !(event.target as Element).closest?.(".sound")) return;
    // Browsers only allow sound once someone has touched the page
    context ??= new AudioContext({ latencyHint: "interactive" });
    if (context.state !== "running") void context.resume().catch(() => {});
    const pressed = (event.target as Element).closest?.("a, button, summary, select, label:has(input[type=radio], input[type=checkbox])");
    // Wrapped has its song
    if (!pressed || pressed.closest(".player")) return;
    play(pressed.matches("a[href]") ? "go" : "tap");
  }
  // Early, so it's heard about even when something stops the click
  window.addEventListener("click", onClick, true);
  return () => window.removeEventListener("click", onClick, true);
}
