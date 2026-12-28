import { type CSSProperties, type PointerEvent, useRef, useState } from "react";
import { art } from "./art";
import { type Box, type BookPage, type Content, type PageItem, type Point, type Stroke, PAGE, dragHandle, inLayers, move, moveAll, pinch, stretch, toPath } from "./geometry";
import { ShapeArt } from "./shapes";

export const fonts: Record<string, { label: string; family: string }> = {
  hand: { label: "Neat", family: "Mali, cursive" },
  script: { label: "Script", family: "Caveat, cursive" },
  plain: { label: "Plain", family: "Nunito, sans-serif" },
  serif: { label: "Classic", family: "Georgia, serif" },
};

export function textStyle(content: Content): CSSProperties {
  return {
    fontFamily: fonts[content.font ?? "hand"]?.family,
    fontWeight: content.bold ? 700 : 400,
    fontStyle: content.italic ? "italic" : "normal",
    textDecoration: content.underline ? "underline" : undefined,
    color: content.color,
    textAlign: content.align,
  };
}

type Handle = "corner" | "width" | "height";
/** Which handles each kind of thing gets. Text only stretches sideways, since its height follows the words. */
const handles: Partial<Record<PageItem["type"], Handle[]>> = { text: ["width", "corner"], shape: ["width", "height", "corner"] };

export interface Pen {
  color: string;
  width: number;
}

/** Things someone can do on a page. Left out when the page is only being shown. */
export interface Actions {
  selected: string[];
  /** Says what's selected now: tapping something in a group selects the whole group */
  onSelect: (id: string | null) => string[];
  onMove: (boxes: Record<string, Box>) => void;
  isLocked: (item: PageItem) => boolean;
  /** Tapped again while already selected */
  onOpen: (item: PageItem) => void;
  onFlip: (way: 1 | -1) => void;
}

interface Props {
  page: BookPage;
  items: PageItem[];
  urls: Record<string, string>;
  actions?: Actions;
  /** Set while drawing. Everything else is off until it's done. */
  drawing?: { pen: Pen; strokes: Stroke[]; onStroke: (stroke: Stroke) => void };
}

/** Finger wobble, in page units, that still counts as a tap. */
const WOBBLE = 8;
const across = (n: number) => `${(n / PAGE.width) * 100}cqw`;

export function Sheet({ page, items, urls, actions, drawing }: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  /** Where things are while they're being moved */
  const [draft, showDraft] = useState<Record<string, Box> | null>(null);
  const [line, showLine] = useState<number[]>([]);
  // The latest values, for handlers that run before React has drawn the last move
  const latest = useRef({ draft, line });
  const setDraft = (next: typeof draft) => showDraft((latest.current.draft = next));
  const setLine = (next: number[]) => showLine((latest.current.line = next));

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{
    ids: string[]; tapped: string | null; handle: Handle | null; boxes: Record<string, Box>; from: Point[]; moved: boolean; again: boolean; start: Point;
  } | null>(null);

  function toPage(event: { clientX: number; clientY: number }): Point {
    const edge = sheet.current!.getBoundingClientRect();
    return { x: ((event.clientX - edge.left) / edge.width) * PAGE.width, y: ((event.clientY - edge.top) / edge.height) * PAGE.height };
  }

  const selectedIds = actions?.selected ?? [];
  const isLocked = (item: PageItem) => actions?.isLocked(item) ?? item.is_locked;
  function boxOf(item: PageItem): Box {
    const moving = latest.current.draft?.[item.id];
    if (moving) return moving;
    const { x, y, width, height, rotation, content } = item;
    return { x, y, width, height, rotation, size: item.type === "text" ? content.size : undefined };
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((!actions && !drawing) || (event.pointerType === "mouse" && event.button !== 0)) return;
    const point = toPage(event);
    sheet.current!.setPointerCapture(event.pointerId);
    if (drawing) {
      if (pointers.current.size === 0) setLine([point.x, point.y]);
      pointers.current.set(event.pointerId, point);
      return;
    }

    pointers.current.set(event.pointerId, point);
    const target = event.target as Element;
    if (pointers.current.size === 1) {
      const handle = (target.closest<HTMLElement>("[data-handle]")?.dataset.handle as Handle | undefined) ?? null;
      const id = handle ? selectedIds[0]! : (target.closest<HTMLElement>("[data-item]")?.dataset.item ?? null);
      const again = id !== null && selectedIds.includes(id);
      const ids = again ? selectedIds : id ? actions!.onSelect(id) : [];
      gesture.current = { ids, tapped: id, handle, boxes: {}, from: [], moved: false, again, start: point };
    } else if (gesture.current && !gesture.current.tapped) {
      // Two fingers anywhere work on whatever is selected, since small things are hard to pinch
      gesture.current.ids = selectedIds;
    }
    rebase();
  }

  /** Starts measuring from here, whenever a finger is added or lifted. */
  function rebase() {
    const now = gesture.current;
    if (!now) return;
    now.boxes = Object.fromEntries(items.filter((item) => now.ids.includes(item.id) && !isLocked(item)).map((item) => [item.id, boxOf(item)]));
    gesture.current!.from = [...pointers.current.values()];
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    const point = toPage(event);
    if (drawing) {
      if (pointers.current.keys().next().value !== event.pointerId) return;
      const between = event.nativeEvent.getCoalescedEvents?.() ?? [];
      const added = (between.length ? between : [event]).map(toPage);
      const next = [...latest.current.line];
      for (const { x, y } of added) if (Math.hypot(x - next.at(-2)!, y - next.at(-1)!) > 4) next.push(x, y);
      setLine(next);
      return;
    }

    pointers.current.set(event.pointerId, point);
    const now = gesture.current;
    if (!now) return;
    if (Math.hypot(point.x - now.start.x, point.y - now.start.y) > WOBBLE || pointers.current.size > 1) now.moved = true;
    const ids = Object.keys(now.boxes);
    if (ids.length === 0 || !now.moved) return;
    const to = [...pointers.current.values()];
    const [from, first] = [now.from[0]!, to[0]!];
    if (ids.length > 1) {
      const moved = moveAll(Object.values(now.boxes), first.x - from.x, first.y - from.y);
      return setDraft(Object.fromEntries(ids.map((id, i) => [id, moved[i]!])));
    }
    const old = now.boxes[ids[0]!]!;
    const box =
      to.length > 1 ? pinch(old, [from, now.from[1]!], [first, to[1]!])
      : now.handle === "corner" ? dragHandle(old, from, first)
      : now.handle ? stretch(old, now.handle, from, first)
      : move(old, first.x - from.x, first.y - from.y);
    setDraft({ [ids[0]!]: box });
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId)) return;
    if (drawing) {
      if (pointers.current.size === 0 && latest.current.line.length > 0) {
        drawing.onStroke({ ...drawing.pen, points: latest.current.line });
        setLine([]);
      }
      return;
    }
    if (pointers.current.size > 0) return rebase();

    const done = gesture.current;
    gesture.current = null;
    if (!done || !actions) return;
    if (latest.current.draft) {
      actions.onMove(latest.current.draft);
      setDraft(null);
    } else if (!done.moved) {
      const item = items.find((one) => one.id === done.tapped);
      if (!item) actions.onSelect(null);
      else if (done.again && !done.handle) actions.onOpen(item);
    } else if (!done.tapped) {
      const moved = toPage(event).x - done.start.x;
      if (Math.abs(moved) > PAGE.width / 6) actions.onFlip(moved < 0 ? 1 : -1);
    }
  }

  return (
    <div
      ref={sheet}
      data-page={page.id}
      className={`sheet ${actions || drawing ? "live" : ""} ${drawing ? "drawing" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className={`sheet-paper ${page.background_style}`} style={{ backgroundColor: page.background_color }}>
        {inLayers(items).map((item) => {
          const box = boxOf(item);
          const selected = selectedIds.includes(item.id);
          const locked = isLocked(item);
          return (
            <div
              key={item.id}
              data-item={item.id}
              className={`item ${item.type} ${selected ? "selected" : ""} ${locked ? "locked" : ""}`}
              style={{
                left: `${(box.x / PAGE.width) * 100}%`,
                top: `${(box.y / PAGE.height) * 100}%`,
                width: across(box.width),
                height: item.type === "text" ? undefined : across(box.height),
                transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
              }}
            >
              <Piece item={item} box={box} url={urls[item.media_id ?? ""]} />
              {selected && selectedIds.length === 1 && !locked && (handles[item.type] ?? ["corner"]).map((handle) => (
                <span key={handle} data-handle={handle} className={`handle ${handle}`} aria-hidden="true">
                  {handle === "corner" && <svg viewBox="0 0 32 32"><path d="M11 21L21 11M21 17V11H15M11 15V21H17" /></svg>}
                </span>
              ))}
            </div>
          );
        })}
        {drawing && (
          <svg className="ink" viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} aria-hidden="true">
            <Strokes strokes={line.length ? [...drawing.strokes, { ...drawing.pen, points: line }] : drawing.strokes} />
          </svg>
        )}
      </div>
    </div>
  );
}

function Piece({ item: { type, content }, box, url }: { item: PageItem; box: Box; url?: string }) {
  if (type === "text") {
    const boxed = content.fill || content.outline;
    const style: CSSProperties = {
      ...textStyle(content),
      fontSize: across(box.size ?? 60),
      background: content.fill,
      border: content.outline && `${across(content.outlineWidth ?? 8)} ${content.dashed ? "dashed" : "solid"} ${content.outline}`,
      padding: boxed && "0.45em 0.6em",
      borderRadius: boxed && across(10),
    };
    return <p style={style}>{content.text}</p>;
  }
  if (type === "shape") return <ShapeArt content={content} width={box.width} height={box.height} />;
  if (type === "drawing") {
    const [width, height] = content.drawn ?? [1, 1];
    return <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><Strokes strokes={content.strokes ?? []} /></svg>;
  }
  if (type === "sticker" && content.art) return art[content.art]?.picture ?? null;
  const picture = url ? <img src={url} alt="" draggable={false} /> : <span className="waiting" />;
  return type === "photo" ? <div className={`mount ${content.frame ?? "polaroid"}`}>{picture}</div> : picture;
}

function Strokes({ strokes }: { strokes: Stroke[] }) {
  return strokes.map((stroke, i) => (
    <path key={i} d={toPath(stroke.points)} fill="none" stroke={stroke.color} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
  ));
}
