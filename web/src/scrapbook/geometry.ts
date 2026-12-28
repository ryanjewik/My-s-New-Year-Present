/** Every page is this many units, whatever the screen. Positions and sizes use them. */
export const PAGE = { width: 1080, height: 1440 };

export interface BookPage {
  id: string;
  position: number;
  background_color: string;
  background_style: "plain" | "lined" | "grid";
  /** Its name, once it's been given one */
  title: string | null;
  is_locked: boolean;
  group_id: string | null;
}

export interface Stroke {
  color: string;
  width: number;
  /** x, y, x, y... from the drawing's top left corner */
  points: number[];
}

export interface Content {
  text?: string;
  font?: string;
  size?: number;
  color?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** A shape's name */
  shape?: string;
  /** Behind text, or inside a shape. Missing means none. */
  fill?: string;
  /** The line around a text box or shape. Missing means none. */
  outline?: string;
  outlineWidth?: number;
  dashed?: boolean;
  frame?: "polaroid" | "plain";
  art?: string;
  /** The size a drawing was made at, so it can be scaled later */
  drawn?: [number, number];
  strokes?: Stroke[];
}

/** Where something is: `x` and `y` are its center. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  /** Text size, which grows along with the box */
  size?: number;
}

export interface PageItem extends Omit<Box, "size"> {
  id: string;
  page_id: string;
  type: "photo" | "sticker" | "text" | "drawing" | "shape";
  media_id: string | null;
  z_index: number;
  is_locked: boolean;
  content: Content;
  /** What it's called in the list of layers, if it's been named */
  name: string | null;
  group_id: string | null;
}

export interface Point {
  x: number;
  y: number;
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
const degrees = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Keeps the center on the page, so nothing can be lost off the edge. */
export function move(box: Box, dx: number, dy: number): Box {
  return { ...box, x: clamp(box.x + dx, 0, PAGE.width), y: clamp(box.y + dy, 0, PAGE.height) };
}

/** Moves several things together, stopping when the first one reaches the edge so they keep their shape. */
export function moveAll<T extends Point>(boxes: T[], dx: number, dy: number): T[] {
  const [xs, ys] = [boxes.map((box) => box.x), boxes.map((box) => box.y)];
  const across = clamp(dx, -Math.min(...xs), PAGE.width - Math.max(...xs));
  const down = clamp(dy, -Math.min(...ys), PAGE.height - Math.max(...ys));
  return boxes.map((box) => ({ ...box, x: box.x + across, y: box.y + down }));
}

/** Between -180 and 180, clicking into place near a right angle. */
export function tidyAngle(angle: number): number {
  const turned = ((((angle + 180) % 360) + 360) % 360) - 180;
  const square = Math.round(turned / 90) * 90;
  return Math.abs(turned - square) < 3 ? (square === -180 ? 180 : square) : turned;
}

function resize(box: Box, scale: number, turn: number): Box {
  const smallest = 50 / Math.min(box.width, box.height);
  const by = clamp(scale, Math.min(1, smallest), (PAGE.width * 1.6) / box.width);
  return {
    ...box,
    width: box.width * by,
    height: box.height * by,
    ...(box.size && { size: box.size * by }),
    rotation: tidyAngle(box.rotation + turn),
  };
}

/** Two fingers: move, resize and turn all at once. */
export function pinch(box: Box, from: [Point, Point], to: [Point, Point]): Box {
  const [start, end] = [middle(...from), middle(...to)];
  const scaled = resize(box, distance(...to) / Math.max(1, distance(...from)), degrees(...to) - degrees(...from));
  return move(scaled, end.x - start.x, end.y - start.y);
}

/** Dragging the corner handle: resize and turn around the center. */
export function dragHandle(box: Box, from: Point, to: Point): Box {
  return resize(box, distance(box, to) / Math.max(1, distance(box, from)), degrees(box, to) - degrees(box, from));
}

/** Dragging a side handle: stretch one way, with the opposite side staying put. */
export function stretch(box: Box, side: "width" | "height", from: Point, to: Point): Box {
  const turn = ((box.rotation + (side === "height" ? 90 : 0)) * Math.PI) / 180;
  const [along, down] = [Math.cos(turn), Math.sin(turn)];
  const pulled = (to.x - from.x) * along + (to.y - from.y) * down;
  const length = clamp(box[side] + pulled, 40, PAGE.height * 1.2);
  const grown = length - box[side];
  return move({ ...box, [side]: length }, (grown / 2) * along, (grown / 2) * down);
}

/** A height that suits the photo's shape. The polaroid's borders grow with it. */
export function photoHeight(width: number, photo: { width: number; height: number }, frame: Content["frame"]): number {
  const shape = photo.height / photo.width;
  return frame === "polaroid" ? width * (0.91 * shape + 0.045 + 0.16) : width * shape;
}

/** Turns loose strokes on the page into one item that fits around them. */
export function toDrawing(strokes: Stroke[]): (Omit<Box, "size"> & { content: Content }) | null {
  const xs = strokes.flatMap((s) => s.points.filter((_, i) => i % 2 === 0));
  const ys = strokes.flatMap((s) => s.points.filter((_, i) => i % 2 === 1));
  if (xs.length === 0) return null;
  const edge = Math.max(...strokes.map((s) => s.width)) / 2 + 4;
  const [left, top] = [Math.min(...xs) - edge, Math.min(...ys) - edge];
  const width = Math.round(Math.max(...xs) + edge - left);
  const height = Math.round(Math.max(...ys) + edge - top);
  return {
    x: left + width / 2,
    y: top + height / 2,
    width,
    height,
    rotation: 0,
    content: {
      drawn: [width, height],
      strokes: strokes.map((s) => ({ ...s, points: s.points.map((n, i) => Math.round(n - (i % 2 ? top : left))) })),
    },
  };
}

/** A smooth line through the points. */
export function toPath(points: number[]): string {
  const at = (i: number): [number, number] => [points[i * 2]!, points[i * 2 + 1]!];
  const count = points.length / 2;
  if (count === 0) return "";
  const [x, y] = at(0);
  // A tap is a dot
  if (count === 1) return `M${x} ${y}h.01`;
  let path = `M${x} ${y}`;
  for (let i = 1; i < count - 1; i++) {
    const [[a, b], [c, d]] = [at(i), at(i + 1)];
    path += `Q${a} ${b} ${(a + c) / 2} ${(b + d) / 2}`;
  }
  const [lastX, lastY] = at(count - 1);
  return `${path}L${lastX} ${lastY}`;
}

export const inLayers = (items: PageItem[]) => [...items].sort((a, b) => a.z_index - b.z_index || a.id.localeCompare(b.id));
