import { type CSSProperties, type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { Photo } from "../pages/Photo";
import { art } from "./art";
import { type Box, type BookPage, type Content, type PageItem, type Point, type Stroke, PAGE, frameAround, inLayers, isFree, moveAll, pinchAll, scaleBy, stretch, toPath, transformAll, turnBy } from "./geometry";
import { ShapeArt } from "./shapes";
import type { Guest } from "./useTogether";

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

type Handle = "corner" | "turn" | "width" | "height";
/** Which handles one thing gets. Text only stretches sideways, since its height follows the words. */
function handlesFor(item: PageItem): Handle[] {
  if (item.type === "text") return ["turn", "width", "corner"];
  return isFree(item) ? ["turn", "width", "height", "corner"] : ["turn", "corner"];
}

/** Where something is on the page that's open. Asks the browser how tall text is. */
export function boxOnPage(item: PageItem): Box {
  const { id, type, x, y, width, height, rotation, content } = item;
  const words = type === "text" ? document.querySelector<HTMLElement>(`.sheets [data-item="${id}"]`) : null;
  const wide = words?.closest<HTMLElement>("[data-page]")?.clientWidth;
  return { x, y, width, height: words && wide ? (words.offsetHeight / wide) * PAGE.width : height, rotation, size: type === "text" ? content.size : undefined };
}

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
  /** The other person, if they're pointing at this page */
  guest?: Guest;
  /** Set while drawing. Everything else is off until it's done. */
  drawing?: { pen: Pen; strokes: Stroke[]; onStroke: (stroke: Stroke) => void };
}

/** Finger wobble, in page units, that still counts as a tap. */
const WOBBLE = 8;
const across = (n: number) => `${(n / PAGE.width) * 100}cqw`;

export function Sheet({ page, items, urls, actions, guest, drawing }: Props) {
  const sheet = useRef<HTMLDivElement>(null);
  /** Where things are while they're being moved, and the frame around them */
  const [draft, showDraft] = useState<{ boxes: Record<string, Box>; frame: Box } | null>(null);
  const [line, showLine] = useState<number[]>([]);
  // The latest values, for handlers that run before React has drawn the last move
  const latest = useRef({ draft, line });
  const setDraft = (next: typeof draft) => showDraft((latest.current.draft = next));
  const setLine = (next: number[]) => showLine((latest.current.line = next));

  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{
    ids: string[]; tapped: string | null; handle: Handle | null; boxes: Record<string, Box>; frame: Box | null; from: Point[]; moved: boolean; again: boolean; start: Point;
  } | null>(null);

  function toPage(event: { clientX: number; clientY: number }): Point {
    const edge = sheet.current!.getBoundingClientRect();
    return { x: ((event.clientX - edge.left) / edge.width) * PAGE.width, y: ((event.clientY - edge.top) / edge.height) * PAGE.height };
  }

  const selectedIds = actions?.selected ?? [];
  const isLocked = (item: PageItem) => actions?.isLocked(item) ?? item.is_locked;
  /** Text is as tall as its words, which only the browser knows */
  const [heights, setHeights] = useState<Record<string, number>>({});
  function boxOf(item: PageItem): Box {
    const moving = latest.current.draft?.boxes[item.id];
    const isText = item.type === "text";
    const { x, y, width, height, rotation, content } = moving ? { ...item, ...moving } : item;
    return { x, y, width, height: (isText && heights[item.id]) || height, rotation, size: isText ? (moving?.size ?? content.size) : undefined };
  }
  const picked = items.filter((item) => selectedIds.includes(item.id));
  useLayoutEffect(() => {
    const wide = sheet.current!.clientWidth;
    const found = Object.fromEntries(picked.filter((item) => item.type === "text").map((item) => {
      const words = sheet.current!.querySelector<HTMLElement>(`[data-item="${item.id}"]`);
      return [item.id, words && wide ? (words.offsetHeight / wide) * PAGE.width : item.height];
    }));
    if (Object.entries(found).some(([id, height]) => Math.abs(height - (heights[id] ?? 0)) > 1)) setHeights({ ...heights, ...found });
  });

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
      gesture.current = { ids, tapped: id, handle, boxes: {}, frame: null, from: [], moved: false, again, start: point };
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
    const boxes = Object.values(now.boxes);
    now.frame = latest.current.draft?.frame ?? (boxes.length > 1 ? frameAround(boxes) : (boxes[0] ?? null));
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
    const { frame, handle } = now;
    if (!frame || !now.moved) return;
    const to = [...pointers.current.values()];
    const [from, first] = [now.from[0]!, to[0]!];
    const ids = Object.keys(now.boxes);
    // The frame goes through the same change as what's inside it
    const all = [...Object.values(now.boxes), frame];
    const next =
      to.length > 1 ? pinchAll(all, frame, [from, now.from[1]!], [first, to[1]!])
      : handle === "corner" ? transformAll(all, frame, scaleBy(frame, from, first), 0)
      : handle === "turn" ? transformAll(all, frame, 1, turnBy(frame, from, first))
      : handle ? all.map((box) => stretch(box, handle, from, first))
      : moveAll(all, first.x - from.x, first.y - from.y);
    setDraft({ boxes: Object.fromEntries(ids.map((id, i) => [id, next[i]!])), frame: next.at(-1)! });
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
      actions.onMove(latest.current.draft.boxes);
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

  const free = picked.filter((item) => !isLocked(item));
  const boxes = (free.length ? free : picked).map(boxOf);
  const frame = boxes.length === 0 ? null : (draft?.frame ?? (boxes.length > 1 ? frameAround(boxes) : boxes[0]!));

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
          // One thing alone just has the frame around it
          const selected = picked.length > 1 && selectedIds.includes(item.id);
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
            </div>
          );
        })}
        {drawing && (
          <svg className="ink" viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} aria-hidden="true">
            <Strokes strokes={line.length ? [...drawing.strokes, { ...drawing.pen, points: line }] : drawing.strokes} />
          </svg>
        )}
      </div>
      {guest?.cursor && (
        <div
          className={`guest ${guest.cursor.idle ? "idle" : ""}`}
          style={{ left: `${(guest.cursor.x / PAGE.width) * 100}%`, top: `${(guest.cursor.y / PAGE.height) * 100}%`, "--color": guest.person.color } as CSSProperties}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24"><path d="M4 2L20 12L12.5 13.5L9 21Z" /></svg>
          <span>{guest.person.display_name}</span>
        </div>
      )}
      {frame && (
        <div
          className={`frame ${free.length === 0 ? "locked" : ""}`}
          style={{
            left: `${(frame.x / PAGE.width) * 100}%`,
            top: `${(frame.y / PAGE.height) * 100}%`,
            width: across(frame.width),
            height: across(frame.height),
            transform: `translate(-50%, -50%) rotate(${frame.rotation}deg)`,
          }}
        >
          {free.length > 0 && (free.length === 1 ? handlesFor(free[0]!) : (["turn", "corner"] as Handle[])).map((handle) => (
            <span key={handle} data-handle={handle} className={`handle ${handle}`} aria-hidden="true">
              {handle === "corner" && <svg viewBox="0 0 32 32"><path d="M11 21L21 11M21 17V11H15M11 15V21H17" /></svg>}
              {handle === "turn" && <svg viewBox="0 0 32 32"><path d="M22 12A8 8 0 1 0 24 17M23 7V12H18" /></svg>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Piece(props: { item: PageItem; box: Box; url?: string }) {
  const { flipX, flipY, opacity } = props.item.content;
  const flip = flipX || flipY ? `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` : undefined;
  return <div className="piece" style={{ transform: flip, opacity }}><Picture {...props} /></div>;
}

function Picture({ item: { type, content }, box, url }: { item: PageItem; box: Box; url?: string }) {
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
    return <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true"><Strokes strokes={content.strokes ?? []} /></svg>;
  }
  if (type === "sticker" && content.art) {
    const drawn = art[content.art];
    if (!drawn) return null;
    // Drawn at its own proportions, then stretched to fit
    const natural = box.width * drawn.shape;
    return <div className="stretched" style={{ height: across(natural), transform: `scaleY(${box.height / natural})` }}>{drawn.picture}</div>;
  }
  const outlined = type === "sticker" && content.frame !== "plain";
  const picture = url ? <Photo src={url} alt="" className={outlined ? "outlined" : ""} /> : <span className="waiting" />;
  return type === "photo" ? <div className={`mount ${content.frame ?? "polaroid"}`}>{picture}</div> : picture;
}

function Strokes({ strokes }: { strokes: Stroke[] }) {
  return strokes.map((stroke, i) => (
    <path key={i} d={toPath(stroke.points)} fill="none" stroke={stroke.color} strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" />
  ));
}
