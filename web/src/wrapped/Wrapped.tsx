import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { getData } from "../lib/data";
import { photoUrls } from "../lib/photos";
import { useLoad } from "../lib/useLoad";
import { Slide } from "./Slide";
import type { WrappedSlide } from "./types";

const YEAR = 2026;

export function Wrapped() {
  const loaded = useLoad(useCallback(async () => (await getData()).getWrappedSlides(YEAR), []));

  if (loaded.status === "loading") return <p className="notice">Wrapping...</p>;
  if (loaded.status === "error") {
    return <p className="notice">Couldn't load this. Refresh to try again. <Link to="/">Home</Link></p>;
  }
  // Locked slides never reach the browser, so an empty list means it isn't time yet.
  if (loaded.value.length === 0) {
    return <p className="notice">No peeking! This opens on New Year's Day. <Link to="/">Home</Link></p>;
  }
  return <Player slides={loaded.value} />;
}

const colors = ["blue", "pink", "yellow", "green"];

/** Fetches every photo up front, so slides don't pop in half empty. */
function usePhotos(slides: WrappedSlide[]) {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    const ids = slides
      .flatMap((slide) => [slide.media_id, ...(slide.data.photos ?? []).map((photo) => photo.media_id)])
      .filter((id) => id !== null);
    if (ids.length === 0) return;
    photoUrls(ids, "display").then((urls) => {
      for (const url of Object.values(urls)) new Image().src = url;
      setPhotos(urls);
    }, console.error);
  }, [slides]);
  return photos;
}

function Player({ slides }: { slides: WrappedSlide[] }) {
  const photos = usePhotos(slides);
  const [index, setIndex] = useState(0);
  const last = slides.length - 1;
  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);
  const next = useCallback(() => setIndex((i) => Math.min(last, i + 1)), [last]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") back();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back, next]);

  const slide = slides[index]!;
  const isPreview = new Date(slide.unlock_at) > new Date();

  return (
    <main className={`player ${colors[index % colors.length]}`}>
      <div className="progress" aria-hidden="true">
        {slides.map((s, i) => <span key={s.position} className={i <= index ? "on" : ""} />)}
      </div>
      <Link to="/" className="close" aria-label="Close">×</Link>
      {isPreview && <small className="preview">Preview: still locked for everyone else</small>}

      {/* The letter sits above the tap zones so it can scroll; tapping it still moves on. */}
      <section key={slide.position} className={`slide slide-${slide.layout}`} aria-live="polite" onClick={next}>
        <Slide slide={slide} photos={photos} />
      </section>

      <button className="tap back" onClick={back} disabled={index === 0} aria-label="Previous" />
      <button className="tap next" onClick={next} disabled={index === last} aria-label="Next" />
    </main>
  );
}
