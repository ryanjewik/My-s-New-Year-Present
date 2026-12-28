import { type Content, toPath } from "./geometry";

interface Shape {
  label: string;
  /** Size when first added */
  size: [number, number];
  /** Drawn to fit any width and height, so stretching never distorts the outline */
  path: (w: number, h: number) => string;
  /** Only a line, so it always needs an outline */
  open?: boolean;
}

/** Scales points written for a 1 by 1 square. */
const corners = (points: [number, number][]) => (w: number, h: number) =>
  `M${points.map(([x, y]) => `${x * w} ${y * h}`).join("L")}Z`;

const starPoints = Array.from({ length: 10 }, (_, i): [number, number] => {
  const angle = (i * Math.PI) / 5 - Math.PI / 2;
  const reach = i % 2 ? 0.21 : 0.5;
  return [0.5 + Math.cos(angle) * reach * 1.05, 0.525 + Math.sin(angle) * reach * 1.05];
});

/** The names are saved in the database, so don't rename them. */
export const shapes: Record<string, Shape> = {
  rectangle: { label: "Rectangle", size: [400, 280], path: corners([[0, 0], [1, 0], [1, 1], [0, 1]]) },
  rounded: {
    label: "Rounded box", size: [400, 280],
    path: (w, h) => {
      const r = Math.min(w, h) * 0.18;
      return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
    },
  },
  circle: { label: "Circle", size: [320, 320], path: (w, h) => `M0 ${h / 2}A${w / 2} ${h / 2} 0 0 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 0 1 0 ${h / 2}Z` },
  triangle: { label: "Triangle", size: [340, 300], path: corners([[0.5, 0], [1, 1], [0, 1]]) },
  diamond: { label: "Diamond", size: [280, 360], path: corners([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]) },
  star: { label: "Star", size: [340, 330], path: corners(starPoints) },
  heart: {
    label: "Heart", size: [340, 310],
    path: (w, h) => `M${w / 2} ${h}C${w * 0.15} ${h * 0.72} 0 ${h * 0.52} 0 ${h * 0.29}C0 ${h * 0.1} ${w * 0.13} 0 ${w * 0.26} 0C${w * 0.37} 0 ${w * 0.46} ${h * 0.07} ${w / 2} ${h * 0.19}C${w * 0.54} ${h * 0.07} ${w * 0.63} 0 ${w * 0.74} 0C${w * 0.87} 0 ${w} ${h * 0.1} ${w} ${h * 0.29}C${w} ${h * 0.52} ${w * 0.85} ${h * 0.72} ${w / 2} ${h}Z`,
  },
  bubble: {
    label: "Speech bubble", size: [440, 320],
    path: (w, h) => {
      const [b, r] = [h * 0.78, Math.min(w, h) * 0.16];
      return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${b - r}A${r} ${r} 0 0 1 ${w - r} ${b}H${w * 0.42}L${w * 0.2} ${h}L${w * 0.24} ${b}H${r}A${r} ${r} 0 0 1 0 ${b - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
    },
  },
  arrow: { label: "Arrow", size: [420, 200], path: corners([[0, 0.32], [0.62, 0.32], [0.62, 0], [1, 0.5], [0.62, 1], [0.62, 0.68], [0, 0.68]]) },
  line: { label: "Line", size: [480, 40], path: (w, h) => `M0 ${h / 2}H${w}`, open: true },
};

export function ShapeArt({ content, width, height }: { content: Content; width: number; height: number }) {
  const shape = shapes[content.shape ?? ""];
  if (!shape) return null;
  const outline = content.outline ?? (shape.open ? "#33210f" : undefined);
  const thick = outline ? (content.outlineWidth ?? 8) : 0;
  // Inset by half the outline, so it stays inside the box
  const [w, h] = [Math.max(1, width - thick), Math.max(1, height - thick)];
  return (
    <svg viewBox={`${-thick / 2} ${-thick / 2} ${width} ${height}`} aria-hidden="true">
      <path
        d={shape.path(w, h)}
        fill={shape.open ? "none" : (content.fill ?? "transparent")}
        stroke={outline}
        strokeWidth={thick}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={content.dashed ? `${thick * 2} ${thick * 2.2}` : undefined}
      />
    </svg>
  );
}

/** A tiny picture of a drawing, for the layers list */
export const drawingPath = (content: Content) => (content.strokes ?? []).map((stroke) => toPath(stroke.points)).join("");
