import { useSyncExternalStore } from "react";
import { isMuted, onMuteChange } from "./mute";
import { songUrl } from "./photos";

const VOLUME = 0.8;
const FADE_IN = 1200;
const FADE_OUT = 700;
/** A moment of nothing, to get a phone's permission to play while it's being tapped */
const SILENCE = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";

// One player for the whole visit: iPhones give permission to a player, not to the page
let player: HTMLAudioElement | undefined;
let link: string | null = null;
let linkedAt = 0;
/** Links last an hour */
const REUSE_FOR = 50 * 60 * 1000;
/** The link the player has now. Its own `src` can be spelled differently, and setting that again starts the song over. */
let loaded: string | null = null;
/** Wrapped is open */
let wanted = false;
let fading: ReturnType<typeof setInterval> | undefined;

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function getPlayer() {
  if (player) return player;
  player = new Audio();
  player.loop = true;
  // Ask for another link next time
  player.addEventListener("error", () => {
    link = loaded = null;
    tell();
  });
  return player;
}

/** Counts for itself how far it is, because iPhones ignore volume changes and always say 1. */
function fade(to: number, time: number, after?: () => void) {
  clearInterval(fading);
  const audio = getPlayer();
  const from = audio.volume;
  const start = performance.now();
  fading = setInterval(() => {
    const done = Math.min(1, (performance.now() - start) / time);
    audio.volume = from + (to - from) * done;
    if (done < 1) return;
    clearInterval(fading);
    after?.();
  }, 50);
}

/** Plays if it should be playing. Safe to call as often as you like. */
function update() {
  const audio = getPlayer();
  if (!wanted || !link) return;
  if (isMuted("song") || document.hidden) return audio.pause();
  if (loaded !== link) audio.src = loaded = link;
  if (!audio.paused) return;
  audio.volume = 0;
  // Refused until the first tap, and then `update` runs again
  audio.play().then(() => wanted && fade(VOLUME, FADE_IN), () => {});
}

/** Call this while the link to Wrapped is being tapped, so the song can start by itself once it opens. */
export function allowSong() {
  const audio = getPlayer();
  if (isMuted("song") || !audio.paused) return;
  if (loaded) return; // it already has permission
  audio.src = SILENCE;
  audio.play().catch(() => {});
}

/** Plays our song until the function it returns is called. */
export function startSong() {
  wanted = true;
  clearInterval(fading);
  // Back before it had faded away
  if (loaded && !getPlayer().paused) fade(VOLUME, FADE_IN);
  if (link && Date.now() - linkedAt < REUSE_FOR) update();
  else {
    songUrl().then((url) => {
      link = url;
      linkedAt = Date.now();
      tell();
      update();
    }).catch(console.error); // Wrapped is still good without it
  }
  const taps = ["click", "keydown", "touchend"] as const;
  taps.forEach((tap) => window.addEventListener(tap, update));
  document.addEventListener("visibilitychange", update);
  const stopListening = onMuteChange(update);
  return () => {
    wanted = false;
    taps.forEach((tap) => window.removeEventListener(tap, update));
    document.removeEventListener("visibilitychange", update);
    stopListening();
    fade(0, FADE_OUT, () => {
      if (wanted) return;
      getPlayer().pause();
      getPlayer().currentTime = 0;
    });
  };
}

/** False if there's no song, so there's nothing to mute */
export const useHasSong = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => link !== null);
