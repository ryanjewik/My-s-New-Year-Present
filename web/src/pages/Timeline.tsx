import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Page } from "./Page";

// Placeholder photos until the timeline reads the events and media tables.
const photos = ["September", "", "October", "", "November", "", "December", ""];

export function Timeline() {
  const [view, setView] = useState<"branch" | "map">("branch");
  return (
    <Page title="Timeline" name="timeline" soon>
      {view === "branch" ? <BranchView /> : <MapView />}
      <div className="book-tabs" role="group" aria-label="View">
        <button className="pink" aria-pressed={view === "branch"} onClick={() => setView("branch")}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 20Q14 13 29 15M12 17Q13 10 18 6M20 15Q22 21 27 25" /></svg>
          Branch
        </button>
        <button className="blue" aria-pressed={view === "map"} onClick={() => setView("map")}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 8L12 5L20 8L28 5V24L20 27L12 24L4 27ZM12 5V24M20 8V27" /></svg>
          Map
        </button>
      </div>
    </Page>
  );
}

function BranchView() {
  const scroller = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [canScroll, setCanScroll] = useState(false);

  const distance = () => scroller.current!.scrollWidth - scroller.current!.clientWidth;

  useEffect(() => {
    const observer = new ResizeObserver(() => setCanScroll(distance() > 1));
    observer.observe(scroller.current!);
    return () => observer.disconnect();
  }, []);

  function moveTo(next: number) {
    setProgress(next);
    scroller.current!.scrollLeft = next * distance();
  }

  return (
    <>
      <div
        ref={scroller}
        className="branch-scroll"
        tabIndex={0}
        role="region"
        aria-label="Photos, oldest first"
        onScroll={() => setProgress(scroller.current!.scrollLeft / (distance() || 1))}
      >
        <ol style={{ "--count": photos.length } as CSSProperties}>
          {photos.map((month, i) => (
            <li key={i} className={i % 2 ? "below" : "above"}>
              <figure className="polaroid small">
                <div className="picture empty">photo</div>
                <figcaption>{month}</figcaption>
              </figure>
            </li>
          ))}
        </ol>
      </div>
      {/* A blossom that rolls along a twig, in place of the browser's scrollbar */}
      <input
        className="twig-scrollbar"
        type="range"
        min="0"
        max="1"
        step="0.001"
        value={progress}
        hidden={!canScroll}
        aria-label="Move along the branch"
        aria-valuetext={`${Math.round(progress * 100)}%`}
        style={{ "--progress": progress } as CSSProperties}
        onChange={(event) => moveTo(Number(event.target.value))}
      />
    </>
  );
}

function MapView() {
  return (
    <div className="map paper">
      <svg viewBox="0 0 400 460" role="img" aria-label="A placeholder map with three pins">
        <path d="M-10 90 Q90 60 150 130 T300 170 T410 120 V-10 H-10Z" fill="#6ce764" opacity=".35" />
        <path d="M-10 330 Q80 290 170 340 T410 300 V470 H-10Z" fill="#e5e764" opacity=".5" />
        <path d="M-10 250 Q100 200 180 245 T410 220" fill="none" stroke="#64b5e7" strokeWidth="26" opacity=".6" />
        <g fill="none" stroke="#fffdf7" strokeWidth="7"><path d="M60-10 Q90 160 50 470" /><path d="M-10 390 Q200 370 410 410" /><path d="M310-10 Q270 220 340 470" /></g>
        <path d="M84 120 Q200 60 292 196 Q340 300 196 372" fill="none" stroke="#5a2c04" strokeWidth="3.5" strokeDasharray="9 8" />
        {[[84, 120], [292, 196], [196, 372]].map(([x, y]) => (
          <path key={x} transform={`translate(${x} ${y})`} d="M0 0C-8-16-20-22-20-36C-20-52-4-54 0-43C4-54 20-52 20-36C20-22 8-16 0 0Z" fill="#e764ae" stroke="#fffdf7" strokeWidth="3" />
        ))}
        <g stroke="#33210f" strokeOpacity=".12" strokeWidth="2"><path d="M133 0V460M266 0V460M0 230H400" /></g>
      </svg>
    </div>
  );
}
