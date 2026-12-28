import { type CSSProperties, useEffect, useState } from "react";
import { Link } from "../Link";
import { timeLeft } from "../lib/countdown";
import { nowAndNext } from "../lib/visits";
import { Clock, useNow, useVisits } from "../pages/Countdown";
import { Couple } from "../pages/Couple";
import { Photo } from "../pages/Photo";
import { Tape } from "./Tape";
import type { WrappedSlide } from "./types";
import type { Photos } from "./Wrapped";

export function Slide({ slide, photos: { small, large } }: { slide: WrappedSlide; photos: Photos }) {
  const { layout, title, body, data } = slide;

  switch (layout) {
    case "intro":
      return <Opening slide={slide} small={small} main={large[slide.media_id ?? ""]} />;

    case "big_number":
      return <><Count data={data} /><h2>{title}</h2><p>{body}</p></>;

    case "photo":
      return (
        <>
          <figure className={`polaroid ${slide.position % 2 ? "lean-left" : "lean-right"}`}>
            <Tape look={data.tape} turn={slide.position} />
            <Picture url={large[slide.media_id ?? ""]} fallback={data.emoji} alt={title ?? ""} />
          </figure>
          <h2>{title}</h2>
          <p>{body}</p>
        </>
      );

    case "photos":
      return (
        <>
          <h2>{title}</h2>
          <div className="collage">
            {data.photos?.map(({ label, media_id }, i) => (
              <figure key={label} className="polaroid">
                <Tape turn={slide.position + i} />
                <Picture url={large[media_id ?? ""]} alt={label ?? ""} />
                <figcaption>{label}</figcaption>
              </figure>
            ))}
          </div>
          <p>{body}</p>
        </>
      );

    case "road":
      return <><Count data={data} /><h2>{title}</h2><Road from={data.from} to={data.to} /><p>{body}</p></>;

    case "tickets":
      return <><Tickets count={data.number ?? 0} /><Count data={data} /><h2>{title}</h2><p>{body}</p></>;

    case "list":
      return (
        <>
          <h2>{title}</h2>
          <ul className="paper">
            {data.items?.map((item, i) => (
              <li key={item.label} style={{ animationDelay: `${200 + i * 250}ms` }}>
                <strong>{item.value}</strong> {item.label}
              </li>
            ))}
          </ul>
        </>
      );

    case "versus":
      return (
        <>
          <h2>{title}</h2>
          <dl className="versus paper taped">
            {data.versus?.map(({ label, me, you }, i) => (
              <div key={label} style={{ "--me": me, "--you": you, "--delay": `${300 + i * 250}ms` } as CSSProperties}>
                <dt>{label}</dt>
                <dd><small>me</small> {me}</dd>
                <dd><small>you</small> {you}</dd>
                <span className="split" aria-hidden="true"><i /><i /></span>
              </div>
            ))}
          </dl>
          <p>{body}</p>
        </>
      );

    case "letter":
      return <article className="paper letter-page"><h2>{title}</h2><p>{body}</p></article>;

    case "finale":
      return <Finale title={title} body={body} tape={data.tape} photo={large[slide.media_id ?? ""]} />;

    default:
      return <><h2>{title}</h2><p>{body}</p></>;
  }
}

/** Our photos land on the table one by one, with the two of us on top. */
function Opening({ slide, small, main }: { slide: WrappedSlide; small: Record<string, string>; main?: string }) {
  const urls = (slide.data.photos ?? []).map((photo) => small[photo.media_id ?? ""]).filter((url) => url !== undefined);
  return (
    <>
      {urls.map((url, i) => (
        <img key={url} className={`print print-${i + 1}`} src={url} alt="" style={{ "--i": i } as CSSProperties} />
      ))}
      <div className="opening-card" style={{ "--i": urls.length } as CSSProperties}>
        {main ? <img src={main} alt="The two of us" /> : <Couple />}
        <h1>{slide.title}</h1>
        <p>{slide.body}</p>
      </div>
    </>
  );
}

/** A photo in its own shape, or a placeholder until there is one. */
function Picture({ url, fallback = "📷", alt }: { url?: string; fallback?: string; alt: string }) {
  return url ? <Photo className="photo" src={url} alt={alt} /> : <div className="picture">{fallback}</div>;
}

/** Counts up from zero, then rests on the exact number. */
function Count({ data }: { data: WrappedSlide["data"] }) {
  const target = data.number ?? 0;
  const [shown, setShown] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? target : 0,
  );

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min(1, Math.max(0, now - start) / 1400);
      setShown(progress === 1 ? target : target * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

  const digits = Number.isInteger(target) ? 0 : 1;
  const format = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const label = `${data.prefix ?? ""}${format(target)}${data.suffix ?? ""}`;

  return (
    <strong className="count" style={{ "--chars": label.length } as CSSProperties} aria-label={label}>
      {data.prefix}{format(shown)}{data.suffix}
    </strong>
  );
}

function Road({ from, to }: { from?: string; to?: string }) {
  return (
    <svg className="road" viewBox="0 0 320 130" role="img" aria-label={`A road from ${from} to ${to}`}>
      <path d="M30 88 C90 10 210 120 290 34" pathLength="1" />
      <circle cx="30" cy="88" r="7" />
      <circle cx="290" cy="34" r="7" />
      <text x="8" y="116">{from}</text>
      <text x="312" y="16" textAnchor="end">{to}</text>
    </svg>
  );
}

function Tickets({ count }: { count: number }) {
  const whole = Math.floor(count);
  return (
    <div className="ticket-row" aria-hidden="true">
      {Array.from({ length: whole }, (_, i) => (
        <span key={i} style={{ animationDelay: `${i * 120}ms` }}>★</span>
      ))}
      {count > whole && <span className="half" style={{ animationDelay: `${whole * 120}ms` }} />}
    </div>
  );
}

function Finale({ title, body, tape, photo }: Pick<WrappedSlide, "title" | "body"> & { tape?: string; photo?: string }) {
  const now = useNow();
  const next = nowAndNext(useVisits().rows ?? [], now).upcoming[0];
  const left = next && timeLeft(new Date(next.starts_at), now);
  return (
    <>
      {photo ? <figure className="polaroid lean-left"><Tape look={tape} /><Picture url={photo} alt="The two of us" /></figure> : <Couple />}
      <h2>{title}</h2>
      {left && <><p>{body}</p><Clock left={left} /></>}
      <Link to="/" className="button">Go home</Link>
    </>
  );
}
