import { type CSSProperties, useEffect, useState } from "react";
import { Link } from "react-router";
import { Clock, useNextVisit, useTimeLeft } from "../pages/Countdown";
import { Couple } from "../pages/Couple";
import type { WrappedSlide } from "./types";

export function Slide({ slide }: { slide: WrappedSlide }) {
  const { layout, title, body, data } = slide;

  switch (layout) {
    case "intro":
      return <><Couple /><h1>{title}</h1><p>{body}</p></>;

    case "big_number":
      return <><Count data={data} /><h2>{title}</h2><p>{body}</p></>;

    case "photo":
      return (
        <>
          {/* Shows an emoji until photo uploads are built and the slide has a picture. */}
          <figure className="polaroid taped"><div className="picture">{data.emoji ?? "📷"}</div></figure>
          <h2>{title}</h2>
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

    case "letter":
      return <article className="paper letter-page"><h2>{title}</h2><p>{body}</p></article>;

    case "finale":
      return <Finale title={title} body={body} />;

    default:
      return <><h2>{title}</h2><p>{body}</p></>;
  }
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

function Finale({ title, body }: Pick<WrappedSlide, "title" | "body">) {
  const visit = useNextVisit();
  const left = useTimeLeft(visit.status === "ready" ? visit.value : null);
  return (
    <>
      <Couple />
      <h2>{title}</h2>
      {left && <><p>{body}</p><Clock left={left} /></>}
      <Link to="/" className="button">Go home</Link>
    </>
  );
}
