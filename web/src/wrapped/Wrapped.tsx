import { type TouchEvent, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "../Link";
import { getData } from "../lib/data";
import { photoUrls } from "../lib/photos";
import { startSong, useHasSong } from "../lib/song";
import { useLoad } from "../lib/useLoad";
import { Loading } from "../pages/Loading";
import { SoundButton } from "../pages/SoundButton";
import { Slide } from "./Slide";
import type { WrappedSlide } from "./types";

const YEAR = 2026;
const colors = ["blue", "pink", "yellow", "green"];

/** How long a slide takes to leave. Matches .slide.leaving in app.css. */
const LEAVE = 320;
/** Start anyway if photos are slow, rather than leave someone waiting. */
const LONGEST_WAIT = 6000;

const loadSlides = async () => (await getData()).getWrappedSlides(YEAR);

export function Wrapped() {
  const loaded = useLoad(loadSlides);
  if (loaded.status === "loading") return <main className="player blue"><Loading label="Opening Wrapped" /></main>;
  if (loaded.status === "error") return <Closed>Couldn't load this. Refresh to try again.</Closed>;
  // Locked slides never reach the browser, so an empty list means it isn't time yet.
  if (loaded.value.length === 0) return <Closed>No peeking! This opens on New Year's Day.</Closed>;
  return <Player slides={loaded.value} />;
}

function Closed({ children }: { children: string }) {
  return (
    <main className="player blue">
      <div className="notice"><h1>{children}</h1><Link to="/" className="button">Go home</Link></div>
    </main>
  );
}

export interface Photos {
  /** Media IDs to links: small copies for the opening collage, large for the rest */
  small: Record<string, string>;
  large: Record<string, string>;
}

/** Resolves once the picture can be shown, or can't be. */
function ready(url: string) {
  const image = new Image();
  image.src = url;
  return image.decode().catch(() => {});
}

/** Null until the opening slide's photos are ready, so the collage arrives whole. */
function usePhotos(slides: WrappedSlide[]) {
  const [photos, setPhotos] = useState<Photos | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      const [first, ...rest] = slides;
      const ids = (slide: WrappedSlide) => (slide.data.photos ?? []).map((photo) => photo.media_id);
      const present = (all: (string | null)[]) => all.filter((id) => id !== null);
      const [small, large] = await Promise.all([
        photoUrls(present(ids(first!)), "thumb"),
        photoUrls(present([first!.media_id, ...rest.flatMap((slide) => [slide.media_id, ...ids(slide)])]), "display"),
      ]);
      const opening = [...Object.values(small), large[first!.media_id ?? ""]].filter((url) => url !== undefined);
      await Promise.race([Promise.all(opening.map(ready)), new Promise((resolve) => setTimeout(resolve, LONGEST_WAIT))]);
      if (active) setPhotos({ small, large });
      // The rest load while the first slides are being watched
      for (const url of Object.values(large)) await ready(url);
    }
    load().catch((error) => {
      console.error(error);
      if (active) setPhotos({ small: {}, large: {} });
    });
    return () => {
      active = false;
    };
  }, [slides]);
  return photos;
}

function Player({ slides }: { slides: WrappedSlide[] }) {
  const photos = usePhotos(slides);
  const hasSong = useHasSong();
  useEffect(startSong, []);
  const [{ index, leaving, direction }, setPlace] = useState({
    index: 0,
    leaving: null as number | null,
    direction: "forward" as "forward" | "back",
  });
  const last = slides.length - 1;

  const go = useCallback((step: 1 | -1) => {
    setPlace((place) => {
      const next = Math.min(last, Math.max(0, place.index + step));
      if (next === place.index) return place;
      return { index: next, leaving: place.index, direction: step > 0 ? "forward" : "back" };
    });
  }, [last]);

  // The old slide stays just long enough to animate away.
  useEffect(() => {
    const timer = setTimeout(() => setPlace((place) => ({ ...place, leaving: null })), LEAVE);
    return () => clearTimeout(timer);
  }, [index]);

  useEffect(() => {
    if (!photos) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, photos]);

  const touch = useRef({ x: 0, y: 0 });
  function onTouchStart(event: TouchEvent) {
    const finger = event.changedTouches[0];
    touch.current = { x: finger!.clientX, y: finger!.clientY };
  }
  function onTouchEnd(event: TouchEvent) {
    const finger = event.changedTouches[0];
    const across = finger!.clientX - touch.current.x;
    const down = finger!.clientY - touch.current.y;
    if (Math.abs(across) > 50 && Math.abs(across) > 2 * Math.abs(down)) go(across < 0 ? 1 : -1);
  }

  if (!photos) return <main className="player blue"><Loading label="Opening Wrapped" /></main>;

  const isPreview = new Date(slides[index]!.unlock_at) > new Date();
  return (
    <main
      className={`player ${colors[index % colors.length]}`}
      data-direction={direction}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {[leaving, index].filter((i) => i !== null).map((i) => {
        const slide = slides[i]!;
        return (
          // The letter sits above the tap zones so it can scroll; tapping it still moves on.
          <section
            key={slide.position}
            className={`slide slide-${slide.layout} ${i === index ? "" : "leaving"}`}
            aria-live={i === index ? "polite" : undefined}
            aria-hidden={i !== index}
            onClick={() => go(1)}
          >
            <Slide slide={slide} photos={photos} />
          </section>
        );
      })}

      <div className="progress" aria-hidden="true">
        {slides.map((s, i) => <span key={s.position} className={i <= index ? "on" : ""} />)}
      </div>
      <Link to="/" className="close" aria-label="Close">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 9L23 23M23 9L9 23" /></svg>
      </Link>
      {hasSong && <SoundButton what="song" className="close" />}
      {isPreview && <small className="preview" title="Still locked for everyone else">Preview</small>}

      <button className="tap back" onClick={() => go(-1)} disabled={index === 0} aria-label="Previous" />
      <button className="tap next" onClick={() => go(1)} disabled={index === last} aria-label="Next" />
    </main>
  );
}
