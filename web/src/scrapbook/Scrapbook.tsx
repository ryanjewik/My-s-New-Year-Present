import { useEffect, useRef, useState } from "react";
import { everyPhoto } from "../lib/media";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { Loading } from "../pages/Loading";
import { Page } from "../pages/Page";
import { useEvents, useMedia } from "../pages/Timeline";
import { art } from "./art";
import { Book } from "./Book";
import { Icon, Swatches, Tool, Trouble, inks } from "./controls";
import { Drawer, type DrawerTab, UndoRedo } from "./Drawer";
import { type BookPage, type Box, type Content, type PageItem, type Stroke, PAGE, photoHeight, toDrawing } from "./geometry";
import { shapes } from "./shapes";
import { type Pen, Sheet } from "./Sheet";
import { ShapePanel, TextPanel } from "./Styles";
import { AddTray, DrawTray, type Spot } from "./Trays";
import { type BookData, useBook } from "./useBook";

const pens = [{ name: "Thin", width: 6 }, { name: "Medium", width: 14 }, { name: "Thick", width: 32 }];

/** What's open at the bottom, or the thing being restyled. */
type Open = "add" | "draw" | { text: PageItem | null } | { shape: PageItem } | null;

/** True when there's room for two pages. */
function useOpenBook() {
  const query = "(min-width: 48rem) and (min-aspect-ratio: 1 / 1)";
  const [open, setOpen] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setOpen(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return open;
}

export function Scrapbook() {
  const book = useBook();
  const media = useMedia();
  const events = useEvents();
  const twoUp = useOpenBook();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState<Open>(null);
  const [drawer, setDrawer] = useState<DrawerTab | null>(null);
  const [pen, setPen] = useState<Pen>({ color: inks[1]!.value, width: 14 });
  const [strokes, setStrokes] = useState<Stroke[] | null>(null);
  // Kept here so closing the photos doesn't forget them
  const [filter, setFilter] = useState(everyPhoto);
  const clipboard = useRef<PageItem[]>([]);

  const { pages } = book;
  const at = Math.max(0, pages.findIndex((page) => page.id === currentId));
  const current = pages[at];
  const perView = twoUp ? 2 : 1;
  const first = at - (at % perView);
  const items = current ? book.itemsOn(current.id) : [];
  const chosen = items.filter((item) => selected.includes(item.id));
  const pageLocked = current !== undefined && book.isPageLocked(current);
  const drawing = strokes !== null;

  // The pages either side too, so they're ready when a page turns
  const nearby = pages.slice(Math.max(0, first - perView), first + 2 * perView);
  const urls = usePhotoUrls(nearby.flatMap((page) => book.itemsOn(page.id).map((item) => item.media_id)), "display");

  function goTo(id: string) {
    setCurrentId(id);
    setSelected([]);
  }
  function flip(by: 1 | -1) {
    const next = pages[first + by * perView];
    if (next) goTo(next.id);
  }
  async function addPage() {
    const id = await book.addPage();
    if (id) goTo(id);
  }

  /** Puts something new where it was dropped, or near the middle if it was only tapped. */
  async function place(type: PageItem["type"], size: { width: number; height: number }, content: Content, spot?: Spot, media_id: string | null = null) {
    const page = pages.find((one) => one.id === spot?.pageId) ?? current;
    if (!page) return;
    // Going there shows that it's locked, and how to unlock it
    if (book.isPageLocked(page)) return goTo(page.id);
    const count = book.itemsOn(page.id).length;
    const nudge = (count % 5) * 45 - 90;
    const id = await book.addItem({
      page_id: page.id, type, media_id, content, ...size,
      x: spot?.x ?? PAGE.width / 2 + nudge, y: spot?.y ?? PAGE.height / 2 + nudge,
      // Photos and stickers land a little crooked, so the page looks handmade
      rotation: type === "photo" || type === "sticker" ? (count % 2 ? 1 : -1) * 3 : 0,
    });
    if (!id) return;
    setCurrentId(page.id);
    setSelected([id]);
    setOpen(null);
  }

  async function copyTo(copied: PageItem[], pageId: string) {
    const ids = await book.copyItems(copied, pageId);
    if (ids.length === 0) return;
    setCurrentId(pageId);
    setSelected(ids);
  }

  async function finishDrawing() {
    const made = toDrawing(strokes ?? []);
    if (made && current && !(await book.addItem({ page_id: current.id, type: "drawing", media_id: null, ...made }))) return;
    setStrokes(null);
  }

  function saveMove(boxes: Record<string, Box>) {
    void book.changeItems(book.items.filter((item) => boxes[item.id]), (item) => {
      const { size, ...box } = boxes[item.id]!;
      return { ...box, ...(size && size !== item.content.size && { content: { ...item.content, size } }) };
    });
  }

  /** Tapping something in a group takes the whole group. Tapping it again picks it out. */
  function select(page: BookPage, id: string | null): string[] {
    const all = book.itemsOn(page.id);
    const item = all.find((one) => one.id === id);
    const ids = !item ? [] : item.group_id ? all.filter((one) => one.group_id === item.group_id).map((one) => one.id) : [item.id];
    setSelected(ids);
    setOpen(null);
    return ids;
  }

  function restyle(item: PageItem) {
    if (book.isLayerLocked(item)) return;
    if (item.type === "text") setOpen({ text: item });
    if (item.type === "shape") setOpen({ shape: item });
  }

  // Keyboard, for computers
  const busy = typeof open === "object" && open !== null;
  useEffect(() => {
    if (busy || drawing) return;
    function onKey(event: KeyboardEvent) {
      // Not while typing a name or looking at a dialog
      if ((event.target as Element).closest?.("input, select, textarea, dialog") || document.querySelector("dialog[open]")) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        const command =
          key === "y" || (key === "z" && event.shiftKey) ? book.redo
          : key === "z" ? book.undo
          : key === "a" ? () => setSelected(items.map((item) => item.id))
          : key === "c" && chosen.length ? () => void (clipboard.current = chosen)
          : key === "v" && clipboard.current.length && current && !pageLocked ? () => copyTo(clipboard.current, current.id)
          : null;
        if (!command) return;
        event.preventDefault();
        void command();
      } else if (event.key === "Escape") {
        setSelected([]);
        setOpen(null);
      } else if (chosen.length && !pageLocked && (event.key === "Delete" || event.key === "Backspace")) {
        event.preventDefault();
        void book.removeItems(chosen.filter((item) => !book.isLayerLocked(item)));
      } else if (!chosen.length && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        flip(event.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (book.loading) return <Page title="Scrapbook" name="scrapbook"><Loading label="Opening the scrapbook" /></Page>;
  if (book.unavailable) return <Page title="Scrapbook" name="scrapbook"><p className="empty">Couldn't open the scrapbook. Refresh to try again.</p></Page>;
  if (!current) {
    return (
      <Page title="Scrapbook" name="scrapbook">
        <div className="empty first-page">
          <p>A blank book for the two of us.</p>
          <button className="button" onClick={() => void addPage()}>Start the first page</button>
          {book.canUndo && <button className="link" onClick={() => void book.undo()}>Undo</button>}
          {book.failed && <Trouble />}
        </div>
      </Page>
    );
  }

  const last = Math.min(first + perView, pages.length);
  const sheet = (page: BookPage, live: boolean) => (
    <div className="sheet-holder" onPointerDownCapture={() => live && page !== current && !drawing && goTo(page.id)}>
      <Sheet
        page={page}
        items={book.itemsOn(page.id)}
        urls={urls}
        actions={drawing || !live ? undefined : {
          selected: page === current ? chosen.map((item) => item.id) : [],
          onSelect: (id) => select(page, id),
          onMove: saveMove,
          isLocked: (item) => book.isPageLocked(page) || book.isLayerLocked(item),
          onOpen: (item) => (chosen.length > 1 ? setSelected([item.id]) : restyle(item)),
          onFlip: flip,
        }}
        drawing={drawing && page === current ? { pen, strokes, onStroke: (stroke) => setStrokes((all) => [...(all ?? []), stroke]) } : undefined}
      />
    </div>
  );

  return (
    <Page title="Scrapbook" name="scrapbook">
      <div className="book-bar">
        <button className="round" onClick={() => flip(-1)} disabled={first === 0 || drawing} aria-label="Previous page"><Icon d="M20 7L11 16L20 25" /></button>
        <span>{last - first > 1 ? `Pages ${first + 1} and ${last}` : `Page ${first + 1}`} of {pages.length}</span>
        <button className="round" onClick={() => flip(1)} disabled={last >= pages.length || drawing} aria-label="Next page"><Icon d="M12 7L21 16L12 25" /></button>
        <UndoRedo book={book} disabled={drawing} />
      </div>

      <Drawer tab={drawer} onTab={setDrawer} book={book} current={current} selected={selected} onSelect={setSelected} onGo={goTo} onCopyTo={(some, pageId) => void copyTo(some, pageId)} />

      <div className="sheets">
        <Book pages={pages} first={first} twoUp={twoUp} current={current} sheet={sheet} onAdd={() => void addPage()} />
      </div>

      {book.failed && !drawer && <Trouble />}

      <div className="dock">
        {open === "draw" && (
          <DrawTray
            onPen={() => {
              setOpen(null);
              setSelected([]);
              setStrokes([]);
            }}
            onShape={(name, spot) => {
              const { size: [width, height], open: line } = shapes[name]!;
              void place("shape", { width, height }, { shape: name, ...(line ? { outline: inks[0]!.value } : { fill: "#f5bcd9" }) }, spot);
            }}
          />
        )}
        {open === "add" && (
          <AddTray
            media={media}
            events={events.rows ?? []}
            used={new Set(book.items.flatMap((item) => item.media_id ?? []))}
            filter={filter}
            onFilter={setFilter}
            onPhoto={(photo, spot) => {
              const width = photo.height > photo.width ? 420 : 540;
              void place("photo", { width, height: photoHeight(width, photo, "polaroid") }, { frame: "polaroid" }, spot, photo.id);
            }}
            onArt={(name, spot) => {
              const width = name.startsWith("tape") ? 340 : 240;
              void place("sticker", { width, height: width * art[name]!.shape }, { art: name }, spot);
            }}
          />
        )}

        {drawing ? (
          <div className="tools">
            <div className="tool-row">
              <Swatches label="Pen color" colors={inks} value={pen.color} onChange={(color) => color && setPen({ ...pen, color })} />
            </div>
            <div className="tool-row">
              {pens.map(({ name, width }) => (
                <button key={name} className="nib" aria-label={`${name} pen`} aria-pressed={pen.width === width} onClick={() => setPen({ ...pen, width })}>
                  <i style={{ width: 4 + width / 2, height: 4 + width / 2, background: pen.color }} />
                </button>
              ))}
              <button className="link" disabled={strokes.length === 0} onClick={() => setStrokes(strokes.slice(0, -1))}>Undo line</button>
              <button className="button quiet" onClick={() => setStrokes(null)}>Cancel</button>
              <button className="button" onClick={() => void finishDrawing()}>Done</button>
            </div>
          </div>
        ) : pageLocked ? (
          <div className="locked-page">
            <span>This page is locked.</span>
            <button className="button quiet" onClick={() => void book.pageTools.lock([current], false)}>Unlock</button>
          </div>
        ) : chosen.length > 0 ? (
          <ItemTools
            chosen={chosen}
            book={book}
            photo={media.rows?.find((photo) => photo.id === chosen[0]!.media_id)}
            onEdit={() => restyle(chosen[0]!)}
            onCopy={() => void copyTo(chosen, current.id)}
            onDone={() => setSelected([])}
          />
        ) : (
          <div className="toolbar" role="toolbar" aria-label="Page tools">
            <Tool color="pink" name="Pages" d="M5 7H27M5 16H27M5 25H27" open={drawer === "pages"} onClick={() => setDrawer(drawer === "pages" ? null : "pages")} />
            <Tool color="yellow" name="Text" d="M6 6H26M16 6V27" onClick={() => setOpen({ text: null })} />
            <Tool color="green" name="Draw" d="M5 27C11 27 9 21 14 19L25 7L28 10L17 21C16 25 11 28 5 27" open={open === "draw"} onClick={() => setOpen(open === "draw" ? null : "draw")} />
            <Tool color="blue" name="Add" d="M16 5V27M5 16H27" open={open === "add"} onClick={() => setOpen(open === "add" ? null : "add")} />
          </div>
        )}
      </div>

      {busy && "text" in open && (
        <TextPanel
          item={open.text}
          onClose={() => setOpen(null)}
          onSave={(content) => {
            setOpen(null);
            if (open.text) void book.changeItems([open.text], () => ({ content }));
            else void place("text", { width: 640, height: 120 }, { size: 72, ...content });
          }}
        />
      )}
      {busy && "shape" in open && (
        <ShapePanel
          item={open.shape}
          onClose={() => setOpen(null)}
          onSave={(content) => {
            setOpen(null);
            void book.changeItems([open.shape], () => ({ content }));
          }}
        />
      )}
    </Page>
  );
}

/** What you can do with whatever's selected: one thing, several, or a group. */
function ItemTools({ chosen, book, photo, onEdit, onCopy, onDone }: {
  chosen: PageItem[];
  book: BookData;
  photo?: { width: number; height: number };
  onEdit: () => void;
  onCopy: () => void;
  onDone: () => void;
}) {
  const tools = book.layerTools(chosen[0]!.page_id);
  const free = chosen.filter((item) => !book.isLayerLocked(item));
  const whole = tools.whole(chosen);
  const item = chosen.length === 1 ? chosen[0]! : null;
  const frame = item?.content.frame ?? "polaroid";
  function switchFrame() {
    const next = frame === "polaroid" ? "plain" : "polaroid";
    void book.changeItems([item!], ({ content, width }) => ({ content: { ...content, frame: next }, ...(photo && { height: photoHeight(width, photo, next) }) }));
  }
  return (
    <div className="toolbar item-tools" role="toolbar" aria-label={item ? "Selected item" : `${chosen.length} selected`}>
      {free.length > 0 && (
        <>
          {item?.type === "text" && <Tool color="yellow" name="Edit" d="M6 26L8 19L21 6L26 11L13 24Z" onClick={onEdit} />}
          {item?.type === "shape" && <Tool color="yellow" name="Color" d="M16 5C16 5 7 15 7 20A9 9 0 0 0 25 20C25 15 16 5 16 5Z" onClick={onEdit} />}
          {item?.type === "photo" && <Tool color="yellow" name={frame === "polaroid" ? "No frame" : "Frame"} d="M6 5H26V27H6ZM10 9H22V20H10Z" onClick={switchFrame} />}
          {!item && (whole
            ? <Tool color="yellow" name="Ungroup" d="M5 5H16V16H5ZM19 19H27V27H19Z" onClick={() => void tools.ungroup(whole)} />
            : <Tool color="yellow" name="Group" d="M5 5H19V19H5ZM13 13H27V27H13Z" onClick={() => void tools.group(chosen)} />)}
          <Tool color="blue" name="Up" d="M16 25V7M9 14L16 7L23 14" onClick={() => void book.nudgeItems(chosen, 1)} />
          <Tool color="blue" name="Down" d="M16 7V25M9 18L16 25L23 18" onClick={() => void book.nudgeItems(chosen, -1)} />
          <Tool color="blue" name="Copy" d="M11 11H26V27H11ZM21 11V5H6V21H11" onClick={onCopy} />
        </>
      )}
      <Tool
        color="green"
        name={free.length > 0 ? "Lock" : "Unlock"}
        d={free.length > 0 ? "M8 15H24V27H8ZM11 15V11A5 5 0 0 1 21 11V15" : "M8 15H24V27H8ZM12 15V10A4 4 0 0 1 20 8"}
        onClick={() => void tools.lock(chosen, free.length > 0)}
      />
      {free.length > 0 && <Tool color="pink" name="Remove" d="M8 10H24M13 10V6H19V10M10 10L11 27H21L22 10" onClick={() => void book.removeItems(free)} />}
      <Tool color="pink" name="Done" d="M7 17L13 23L25 9" onClick={onDone} />
    </div>
  );
}
