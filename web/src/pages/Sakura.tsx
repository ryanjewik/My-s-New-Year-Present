import type { CSSProperties } from "react";

/** The branch in the corner of the page. Drawn by scripts/sakura.mjs. */
export function SakuraCorner() {
  return <img className="sakura" src="/sakura-corner.svg" alt="" width="700" height="1080" />;
}

// Spread out by fixed steps instead of Math.random, so petals never bunch up.
const petals = Array.from({ length: 9 }, (_, i) => {
  const spread = (step: number) => (i * step) % 1;
  return {
    left: `${Math.round(8 + spread(0.618) * 92)}%`,
    "--size": `${Math.round(11 + spread(0.37) * 11)}px`,
    "--fall": `${(9 + spread(0.71) * 8).toFixed(1)}s`,
    "--sway": `${(2.6 + spread(0.53) * 2.4).toFixed(1)}s`,
    "--delay": `${(-spread(0.283) * 17).toFixed(1)}s`,
  } as CSSProperties;
});

/** Falling petals for the home page. They pass behind everything else. */
export function Petals() {
  return (
    <div className="petals" aria-hidden="true">
      {petals.map((style, i) => <span key={i} style={style}><i /></span>)}
    </div>
  );
}
