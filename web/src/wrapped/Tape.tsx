import type { CSSProperties } from "react";

/** Where the strips go: middle of the strip in % of the photo, and its angle. */
const styles = {
  top: [[50, 0, -4]],
  slant: [[50, 0, 38]],
  corner: [[96, 4, 42]],
  corners: [[4, 3, -42], [96, 3, 42], [96, 97, -42], [4, 97, 42]],
  "top corners": [[6, 3, -40], [94, 3, 40]],
  opposite: [[4, 4, -45], [96, 96, -45]],
  sides: [[0, 38, 86], [100, 58, 95]],
  cross: [[50, 0, 24], [50, 0, -24]],
} satisfies Record<string, [x: number, y: number, angle: number][]>;

type Style = keyof typeof styles;
const isStyle = (name: string): name is Style => name in styles;
const colors = ["pink", "blue", "yellow", "green", "lilac", "kraft"];
const patterns = ["plain", "stripes", "dots", "gingham"];

/** For photos that don't say: these take turns */
const usual = ["top yellow stripes", "corner blue", "slant pink dots", "top corners green", "cross lilac", "corner kraft gingham"];

/**
 * Washi tape holding a photo down. `look` is a style, then a color and maybe a pattern, like "corners blue stripes".
 * Without one, `turn` picks from the usual ones.
 */
export function Tape({ look, turn = 0 }: { look?: string; turn?: number }) {
  const words = (look ?? usual[turn % usual.length]!).split(" ");
  const color = words.find((word) => colors.includes(word)) ?? "pink";
  const pattern = words.find((word) => patterns.includes(word)) ?? "plain";
  const name = words.filter((word) => word !== color && word !== pattern).join(" ");
  return styles[isStyle(name) ? name : "top"].map(([x, y, angle], i) => (
    <i key={i} className={`tape ${color} ${pattern}`} aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, "--angle": `${angle}deg` } as CSSProperties} />
  ));
}
