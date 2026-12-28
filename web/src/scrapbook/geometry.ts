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
  /** On a photo: its border. On a cut-out: "plain" leaves off the white outline. */
  frame?: "polaroid" | "plain";
  flipX?: boolean;
  flipY?: boolean;
  /** Can be stretched out of its own proportions. Shapes can unless this is false, other things only when it's true. */
  free?: boolean;
  /** 1 or missing is solid */
  opacity?: number;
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
  /** When it was put on the page */
  created_at: string;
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

const wrap = (angle: number) => ((((angle + 180) % 360) + 360) % 360) - 180;

/** Between -180 and 180, clicking into place near a right angle. */
export function tidyAngle(angle: number): number {
  const turned = wrap(angle);
  const square = Math.round(turned / 90) * 90;
  return Math.abs(turned - square) < 3 ? (square === -180 ? 180 : square) : turned;
}

const radians = (angle: number) => (angle * Math.PI) / 180;

/** Resizes and turns things together around one point, so they keep their arrangement. */
export function transformAll(boxes: Box[], around: Point, scale: number, turn: number): Box[] {
  const longest = boxes.map((box) => Math.max(box.width, box.height));
  const by = clamp(scale, Math.min(1, 50 / Math.min(...longest)), Math.max(1, (PAGE.width * 1.8) / Math.max(...longest)));
  const [cos, sin] = [Math.cos(radians(turn)) * by, Math.sin(radians(turn)) * by];
  const moved = boxes.map((box) => {
    const [dx, dy] = [box.x - around.x, box.y - around.y];
    return {
      ...box,
      x: around.x + dx * cos - dy * sin,
      y: around.y + dx * sin + dy * cos,
      width: box.width * by,
      height: box.height * by,
      ...(box.size && { size: box.size * by }),
      rotation: turn ? wrap(box.rotation + turn) : box.rotation,
    };
  });
  return moveAll(moved, 0, 0);
}

/** How far to turn, clicking into place when `frame` gets near a right angle. */
export const tidyTurn = (frame: Box, turn: number) => tidyAngle(frame.rotation + turn) - frame.rotation;

/** Dragging the corner handle: how much bigger or smaller that makes the frame. */
export const scaleBy = (frame: Box, from: Point, to: Point) => distance(frame, to) / Math.max(1, distance(frame, from));

/** Dragging the turning handle around the frame's middle. */
export const turnBy = (frame: Box, from: Point, to: Point) => tidyTurn(frame, degrees(frame, to) - degrees(frame, from));

/** Two fingers: move, resize and turn all at once. */
export function pinchAll(boxes: Box[], frame: Box, from: [Point, Point], to: [Point, Point]): Box[] {
  const [start, end] = [middle(...from), middle(...to)];
  const turned = transformAll(boxes, frame, distance(...to) / Math.max(1, distance(...from)), tidyTurn(frame, degrees(...to) - degrees(...from)));
  return moveAll(turned, end.x - start.x, end.y - start.y);
}

/** The upright box that fits around everything, however it's turned. */
export function frameAround(boxes: Box[]): Box {
  const sides = boxes.map((box) => {
    const [cos, sin] = [Math.abs(Math.cos(radians(box.rotation))), Math.abs(Math.sin(radians(box.rotation)))];
    const [across, down] = [(box.width * cos + box.height * sin) / 2, (box.width * sin + box.height * cos) / 2];
    return { left: box.x - across, right: box.x + across, top: box.y - down, bottom: box.y + down };
  });
  const [left, right] = [Math.min(...sides.map((side) => side.left)), Math.max(...sides.map((side) => side.right))];
  const [top, bottom] = [Math.min(...sides.map((side) => side.top)), Math.max(...sides.map((side) => side.bottom))];
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top, rotation: 0 };
}

/** Swaps sides around the middle of them all, like a mirror. Whoever draws them has to flip each picture too. */
export function mirrorAll<T extends Box>(boxes: T[], way: "across" | "down"): T[] {
  const { x, y } = frameAround(boxes);
  return boxes.map((box) => ({
    ...box,
    ...(way === "across" ? { x: 2 * x - box.x } : { y: 2 * y - box.y }),
    rotation: box.rotation === 180 ? 180 : 0 - box.rotation,
  }));
}

export type Side = "left" | "center" | "right" | "top" | "middle" | "bottom";

/** Lines things up along a side: with the page when they move `asOne`, otherwise with each other. */
export function lineUp<T extends Box>(boxes: T[], side: Side, asOne: boolean): T[] {
  const around = frameAround(boxes);
  const goal: Box = asOne ? { x: PAGE.width / 2, y: PAGE.height / 2, ...PAGE, rotation: 0 } : around;
  const away = (box: Box): [number, number] => {
    const own = frameAround([box]);
    const across = (goal.width - own.width) / 2;
    const down = (goal.height - own.height) / 2;
    if (side === "left") return [goal.x - across - own.x, 0];
    if (side === "right") return [goal.x + across - own.x, 0];
    if (side === "center") return [goal.x - own.x, 0];
    if (side === "top") return [0, goal.y - down - own.y];
    if (side === "bottom") return [0, goal.y + down - own.y];
    return [0, goal.y - own.y];
  };
  if (asOne) return moveAll(boxes, ...away(around));
  return boxes.map((box) => move(box, ...away(box)) as T);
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

/** A size in the same shape, with its longer side this long. */
export function fitInside({ width, height }: { width: number; height: number }, longest: number) {
  const scale = longest / Math.max(width, height);
  return { width: width * scale, height: height * scale };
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

export const isFree = ({ type, content }: PageItem) => content.free ?? type === "shape";

export const inLayers = (items: PageItem[]) => [...items].sort((a, b) => a.z_index - b.z_index || a.id.localeCompare(b.id));
