import { useEffect, useState } from "react";
import { everyPhoto } from "../lib/media";
import { play } from "../lib/sounds";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { Loading } from "../pages/Loading";
import { Avatar } from "../pages/Avatar";
import { Modal } from "../pages/Modal";
import { Page } from "../pages/Page";
import { useEvents, useMedia } from "../lib/library";
import { ArrangeTray } from "./ArrangeTray";
import { art } from "./art";
import { Book } from "./Book";
import { START, type Scope, dayOf, timeOf } from "./Changes";
import { Icon, Swatches, Tool, Trouble, inks } from "./controls";
import { Drawer, type DrawerTab, UndoRedo } from "./Drawer";
import { DrawTool, HoverArea } from "./DrawTool";
import { type BookPage, type Box, type Content, type PageItem, type Stroke, PAGE, fitInside, frameAround, lineUp, mirrorAll, moveAll, photoHeight, toDrawing, transformAll } from "./geometry";
import { type PageChange, type PageState, goneSince, rewind, rewindBook } from "./pageLog";
import { shapes } from "./shapes";
import { type Pen, Sheet, boxOnPage } from "./Sheet";
import { ShapePanel, TextPanel } from "./Styles";
import { DrawTray, ImagesTray, type Spot, StickersTray } from "./Trays";
import { type BookData, type Clip, useBook } from "./useBook";
import { BOOK, usePageLog } from "./usePageLog";
import { useTogether } from "./useTogether";

const pens = [{ name: "Thin", width: 6 }, { name: "Medium", width: 14 }, { name: "Thick", width: 32 }];

/** What's open at the bottom, or the thing being restyled. */
type Open = "stickers" | "images" | "draw" | "arrange" | { text: PageItem | null } | { shape: PageItem } | null;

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
  const [clip, setClip] = useState<Clip | null>(null);
  const [copiedPages, setCopiedPages] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  /** The point in the page's change log being shown, if it isn't now */
  const [showing, setShowing] = useState<string | null>(null);
  /** The shapes opened because the mouse is resting on Draw, so they close when it leaves */
  const [hovering, setHovering] = useState(false);
  /** A paper color being tried out on the open page */
  const [paper, setPaper] = useState<string | null>(null);
  /** Asking whether to go back to the point being shown */
  const [confirming, setConfirming] = useState(false);
  /** Whether the log being looked at is this page's or the whole book's */
  const [scope, setScope] = useState<Scope>("page");

  // The book's own log is also how to get pages back when none are left
  const isEmptyBook = !book.loading && book.pages.length === 0;
  const realPage = book.pages.find((page) => page.id === currentId) ?? book.pages[0];
  const log = usePageLog(isEmptyBook ? BOOK : drawer === "changes" || showing ? (scope === "book" ? BOOK : (realPage?.id ?? null)) : null, book.logged);
  const showingAt = showing === START ? (log.changes?.length ?? -1) : (log.changes?.findIndex((change) => change.id === showing) ?? -1);
  const later = log.changes && showing && showingAt >= 0 ? log.changes.slice(0, showingAt).map((change) => change.ops) : null;
  const pastBook = later && scope === "book" ? rewindBook({ pages: book.pages, items: book.items, groups: book.groups }, later) : null;

  // While looking at how the book was, its pages then are the ones to turn through
  const pages = pastBook?.pages ?? book.pages;
  const at = Math.max(0, pages.findIndex((page) => page.id === currentId));
  const current = pages[at];
  const perView = twoUp ? 2 : 1;
  const first = at - (at % perView);
  const itemsOn = (pageId: string) => (pastBook ? pastBook.items.filter((item) => item.page_id === pageId) : book.itemsOn(pageId));
  const items = current ? itemsOn(current.id) : [];
  const chosen = items.filter((item) => selected.includes(item.id));
  const pageLocked = current !== undefined && book.isPageLocked(current);
  const drawing = strokes !== null;

  const now: PageState | null = current ? { page: current, items, groups: book.groupsOn(current.id) } : null;
  const past = now && later && scope === "page" ? rewind(now, later) : null;
  const isPast = past !== null || pastBook !== null;
  const { guest, point } = useTogether(realPage?.id ?? null, book.saves, book.refresh);
  const guestAt = guest ? book.pages.findIndex((page) => page.id === guest.page) : -1;
  const shownChange = log.changes?.[showingAt];
  const when = shownChange ? `${dayOf(shownChange) === "Today" ? "" : `${dayOf(shownChange)}, `}${timeOf(shownChange)}` : "the start";

  // The pages either side too, so they're ready when a page turns
  const nearby = pages.slice(Math.max(0, first - perView), first + 2 * perView);
  const urls = usePhotoUrls([...nearby.flatMap((page) => itemsOn(page.id)), ...(past?.items ?? [])].map((item) => item.media_id), "display");

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  function goTo(id: string) {
    setCurrentId(id);
    setSelected([]);
    if (scope === "page") setShowing(null);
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

  /** Copying only remembers. Letting go of the selection brings back the main tools, with Paste among them. */
  function copy(copied: PageItem[]) {
    setClip(book.copyItems(copied));
    setSelected([]);
    setOpen(null);
    setNotice(`Copied ${copied.length === 1 ? "it" : `${copied.length} layers`}. Paste here or on any page.`);
  }
  async function paste(what = clip) {
    if (!what || !current || pageLocked) return;
    setOpen(null);
    setSelected(await book.pasteItems(what, current.id));
  }

  /** Changes where the selected things are, all in one step */
  const free = chosen.filter((item) => !book.isLayerLocked(item));
  function arrange(what: string, change: (boxes: Box[]) => Box[], alter: (item: PageItem) => Partial<Content> = () => ({})) {
    const boxes = change(free.map(boxOnPage));
    const next = new Map(free.map((item, i) => [item.id, boxes[i]!]));
    void book.changeItems(what, free, (item) => {
      const { size, ...box } = next.get(item.id)!;
      const altered = alter(item);
      return { ...box, ...(Object.keys(altered).length > 0 && { content: { ...item.content, ...altered } }) };
    });
  }
  function flipOver(way: "across" | "down") {
    arrange("Flipped", (boxes) => mirrorAll(boxes, way), ({ content }) => (way === "across" ? { flipX: !content.flipX } : { flipY: !content.flipY }));
  }

  function startDrawing() {
    setOpen(null);
    setSelected([]);
    if (!twoUp) setDrawer(null);
    setStrokes([]);
  }
  async function finishDrawing() {
    const made = toDrawing(strokes ?? []);
    if (made && current && !(await book.addItem({ page_id: current.id, type: "drawing", media_id: null, ...made }))) return;
    setStrokes(null);
  }

  function saveMove(boxes: Record<string, Box>) {
    const moved = book.items.filter((item) => boxes[item.id]);
    const isOnlyMoved = moved.every((item) => boxes[item.id]!.width === item.width && boxes[item.id]!.rotation === item.rotation && (item.type === "text" || boxes[item.id]!.height === item.height));
    void book.changeItems(isOnlyMoved ? "Moved" : "Resized or turned", moved, (item) => {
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

  /** Opens one of the menus at the bottom, or closes it. On a phone there's only room for one thing at a time. */
  function toggle(name: "stickers" | "images" | "arrange") {
    if (open === name) return closeTray();
    show(name);
  }
  function show(name: "stickers" | "images" | "draw" | "arrange") {
    setOpen(name);
    setHovering(false);
    if (!twoUp) setDrawer(null);
    play("open");
  }
  function closeTray() {
    setOpen(null);
    play("close");
  }
  function showDrawer(tab: DrawerTab | null) {
    setDrawer(tab);
    if (tab !== "changes") setShowing(null);
    if (tab) setOpen(null);
    play(tab ? "open" : "close");
  }
  // On a computer the drawer sits beside the book, so it's fine to leave open
  const drawerCovers = drawer !== null && !twoUp;
  const trayCovers = open === "stickers" || open === "images" || (open === "draw" && !hovering);

  // Arrange stays open while you look, but anything outside the page and the tools closes it. The page does that itself.
  useEffect(() => {
    if (open !== "arrange") return;
    function onDown(event: PointerEvent) {
      if (!(event.target as Element).closest(".dock, .drawer, .sheets, dialog")) closeTray();
    }
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // Keyboard, for computers
  const busy = (typeof open === "object" && open !== null) || confirming;
  useEffect(() => {
    if (busy || drawing) return;
    function onKey(event: KeyboardEvent) {
      // Not while typing a name or looking at a dialog
      if ((event.target as Element).closest?.("input, select, textarea, dialog") || document.querySelector("dialog[open]")) return;
      // Nothing can be changed while looking at how a page was
      if (isPast && event.key !== "Escape") return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        const command =
          key === "y" || (key === "z" && event.shiftKey) ? book.redo
          : key === "z" ? book.undo
          : key === "a" ? () => setSelected(items.map((item) => item.id))
          : key === "c" && chosen.length ? () => copy(chosen)
          : key === "v" && clip ? () => paste()
          : key === "d" && chosen.length ? () => paste(book.copyItems(chosen))
          : key === "g" && chosen.length > 1 && current && !pageLocked ? () => {
              const tools = book.layerTools(current.id);
              const whole = tools.whole(chosen);
              return whole ? tools.ungroup(whole) : tools.group(chosen);
            }
          : null;
        if (!command) return;
        event.preventDefault();
        void command();
      } else if (event.key === "Escape") {
        setSelected([]);
        setOpen(null);
        setShowing(null);
      } else if (free.length && !pageLocked && event.key.startsWith("Arrow")) {
        event.preventDefault();
        const by = event.shiftKey ? 40 : 8;
        const [x, y] = { ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] }[event.key]!;
        arrange("Moved", (boxes) => moveAll(boxes, x!, y!));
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
    const removal = log.changes?.find((change) => goneSince(change, book.pages).length > 0);
    return (
      <Page title="Scrapbook" name="scrapbook">
        <div className="empty first-page">
          <p>{pastBook ? "The book was still empty then." : "A blank book for the two of us."}</p>
          {pastBook && <button className="button" onClick={() => setShowing(null)}>Back to now</button>}
          {!pastBook && <>
          <button className="button" onClick={() => void addPage()}>Start the first page</button>
          {removal && <button className="button quiet" onClick={() => void book.bringBack(removal)}>Bring back the pages that were removed</button>}
          {book.canUndo && <button className="link" onClick={() => void book.undo()}>Undo</button>}
          </>}
          {book.failed && <Trouble />}
        </div>
      </Page>
    );
  }

  const last = Math.min(first + perView, pages.length);
  const sheet = (page: BookPage, live: boolean) => (
    <div
      className="sheet-holder"
      onPointerDownCapture={() => live && page !== current && !drawing && goTo(page.id)}
      onPointerMove={(event) => {
        if (!live || isPast) return;
        const edge = event.currentTarget.getBoundingClientRect();
        const [x, y] = [(event.clientX - edge.left) / edge.width, (event.clientY - edge.top) / edge.height];
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) point(page.id, x * PAGE.width, y * PAGE.height);
      }}
    >
      <Sheet
        page={past && page === current ? past.page : paper && page === current ? { ...page, background_color: paper } : page}
        items={past && page === current ? past.items : itemsOn(page.id)}
        guest={live && guest?.page === page.id ? guest : undefined}
        urls={urls}
        actions={drawing || !live || pastBook || (past && page === current) ? undefined : {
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
        <UndoRedo book={book} disabled={drawing || isPast} />
        {guest && guestAt >= 0 && (
          <button className="together" onClick={() => goTo(guest.page)} title={`${guest.person.display_name} is on page ${guestAt + 1}`}>
            <Avatar person={guest.person} label={`${guest.person.display_name} is here`} />
            <span>Page {guestAt + 1}</span>
          </button>
        )}
      </div>

      <Drawer
        tab={drawer}
        onTab={showDrawer}
        book={book} current={current} selected={selected} onSelect={setSelected} onGo={goTo}
        onCopy={copy}
        onPaste={clip ? () => void paste() : undefined}
        copiedPages={copiedPages}
        onTryPaper={setPaper}
        onCopyPages={(ids) => {
          setCopiedPages(ids);
          setNotice(`Copied ${ids.length === 1 ? "the page" : `${ids.length} pages`}. Paste puts ${ids.length === 1 ? "it" : "them"} after the page that's open.`);
        }}
        log={log}
        scope={scope}
        onScope={(next) => {
          setScope(next);
          setShowing(null);
        }}
        onBringBack={(change: PageChange) => {
          const [page] = goneSince(change, book.pages);
          setShowing(null);
          void book.bringBack(change).then((done) => done && page && setCurrentId(page.id));
        }}
        showing={showing}
        onShow={(id) => {
          setShowing(id);
          setSelected([]);
          setOpen(null);
          // On a phone the drawer would cover the page
          if (!twoUp && id) setDrawer(null);
        }}
      />

      {(drawerCovers || trayCovers) && (
        <div
          className="away"
          aria-hidden="true"
          onClick={() => {
            if (trayCovers) closeTray();
            if (drawerCovers) showDrawer(null);
          }}
        />
      )}

      <div className="sheets">
        <Book pages={pages} first={first} twoUp={twoUp} current={current} sheet={sheet} onAdd={() => void addPage()} />
      </div>

      {book.failed && !drawer && <Trouble />}

      <div className="dock">
        {open === "draw" && (
          <HoverArea active={hovering} onLeave={() => setOpen(null)}>
          <DrawTray
            onClose={closeTray}
            onPen={startDrawing}
            onShape={(name, spot) => {
              const { size: [width, height], open: line } = shapes[name]!;
              void place("shape", { width, height }, { shape: name, ...(line ? { outline: inks[0]!.value } : { fill: "#f5bcd9" }) }, spot);
            }}
          />
          </HoverArea>
        )}
        {open === "stickers" && (
          <StickersTray
            onClose={closeTray}
            media={media}
            events={events.rows ?? []}
            items={book.items}
            onPlace={(sticker, spot) => void place("sticker", fitInside(sticker, 460), {}, spot, sticker.id)}
            onArt={(name, spot) => {
              const width = name.startsWith("tape") ? 340 : 240;
              void place("sticker", { width, height: width * art[name]!.shape }, { art: name }, spot);
            }}
          />
        )}
        {open === "images" && (
          <ImagesTray
            onClose={closeTray}
            media={media}
            events={events.rows ?? []}
            used={new Set(book.items.flatMap((item) => item.media_id ?? []))}
            filter={filter}
            onFilter={setFilter}
            onPhoto={(photo, spot) => {
              const width = photo.height > photo.width ? 420 : 540;
              void place("photo", { width, height: photoHeight(width, photo, "polaroid") }, { frame: "polaroid" }, spot, photo.id);
            }}
          />
        )}
        {open === "arrange" && free.length > 0 && !pageLocked && (
          <ArrangeTray
            onClose={closeTray}
            chosen={free}
            onLayer={(way, allTheWay) => void book.moveThroughLayers(free, way, allTheWay)}
            onFlip={flipOver}
            onTurn={(turn) => {
              if (turn === "straight") return arrange("Straightened", (boxes) => boxes.map((box) => ({ ...box, rotation: 0 })));
              arrange("Turned", (boxes) => transformAll(boxes, boxes.length > 1 ? frameAround(boxes) : boxes[0]!, 1, turn === "left" ? -90 : 90));
            }}
            onLineUp={(side) => arrange("Lined up", (boxes) => lineUp(boxes, side, free.length === 1 || book.layerTools(current.id).whole(free) !== null))}
            onFree={(isFree) => void book.changeItems("Changed", free, ({ content }) => ({ content: { ...content, free: isFree } }))}
            onOpacity={(opacity) => void book.changeItems("Changed", free, ({ content }) => ({ content: { ...content, opacity } }))}
          />
        )}
        {notice && <p className="notice-pill" role="status">{notice}</p>}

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
            </div>
            <div className="draw-actions">
              <button className="button solid" disabled={strokes.length === 0} onClick={() => setStrokes(strokes.slice(0, -1))}><Icon d="M8 13H20A6 6 0 0 1 20 25H12M8 13L13 8M8 13L13 18" />Undo</button>
              <button className="button solid" onClick={() => setStrokes(null)}><Icon d="M9 9L23 23M23 9L9 23" />Cancel</button>
              <button className="button" disabled={strokes.length === 0} onClick={() => void finishDrawing()}><Icon d="M7 17L13 23L25 9" />Done</button>
            </div>
          </div>
        ) : pastBook || (past && now) ? (
          <div className="locked-page looking-back">
            <span role="status">{shownChange ? `After "${shownChange.summary}", ${when}` : "How it was at the start"}</span>
            <button className="button solid" onClick={() => { setShowing(null); if (!twoUp) setDrawer("changes"); }}>Cancel</button>
            <button
              className="button"
              disabled={!pastBook && pageLocked}
              onClick={() => setConfirming(true)}
            >
              Go back to this
            </button>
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
            photo={media.rows?.find((one) => one.id === chosen[0]!.media_id)}
            onEdit={() => restyle(chosen[0]!)}
            arranging={open === "arrange"}
            onArrange={() => toggle("arrange")}
            onCopy={() => copy(chosen)}
            onDone={() => { setSelected([]); setOpen(null); }}
          />
        ) : (
          <div className="toolbar" role="toolbar" aria-label="Page tools">
            <Tool color="pink" name="Stickers" d="M16 6L19 13L27 14L21 19L23 27L16 23L9 27L11 19L5 14L13 13Z" open={open === "stickers"} onClick={() => toggle("stickers")} />
            <Tool color="yellow" name="Text" d="M6 6H26M16 6V27" onClick={() => { setOpen({ text: null }); if (!twoUp) setDrawer(null); }} />
            <DrawTool
              open={open === "draw"}
              canHover={open === null}
              onDraw={startDrawing}
              onOpen={(how) => {
                if (how === "hold") return show("draw");
                setOpen("draw");
                setHovering(true);
              }}
              onClose={() => setOpen(null)}
            />
            <Tool color="blue" name="Images" d="M5 6H27V26H5ZM5 21L12 14L19 21L22 18L27 23M21 11v.01" open={open === "images"} onClick={() => toggle("images")} />
            {clip && <Tool color="pink" name="Paste" d="M11 7H7V27H25V7H21M11 4H21V10H11ZM12 18H20M16 14V22" onClick={() => void paste()} />}
          </div>
        )}
      </div>

      {confirming && isPast && (
        <Modal title="Go back to this?" onClose={() => setConfirming(false)}>
          <p>
            {pastBook
              ? `The whole book's pages will be put back the way they were at ${when}.`
              : `${current.title || `Page ${at + 1}`} will be put back the way it was at ${when}.`}
            {" "}Newer changes will be replaced, but this goes in the change log, so you can always undo it.
          </p>
          <div className="row">
            <button className="button quiet" onClick={() => setConfirming(false)}>Cancel</button>
            <button
              className="button"
              autoFocus
              onClick={() => {
                void (pastBook ? book.goBackBook(pastBook, when) : book.goBack(now!, past!, when));
                setConfirming(false);
                setShowing(null);
                setNotice(`Went back to ${when}. It's in the change log.`);
              }}
            >
              Yes, go back
            </button>
          </div>
        </Modal>
      )}
      {typeof open === "object" && open && "text" in open && (
        <TextPanel
          item={open.text}
          onClose={() => setOpen(null)}
          onSave={(content) => {
            setOpen(null);
            if (open.text) void book.changeItems("Changed", [open.text], () => ({ content }));
            else void place("text", { width: 640, height: 120 }, { size: 72, ...content });
          }}
        />
      )}
      {typeof open === "object" && open && "shape" in open && (
        <ShapePanel
          item={open.shape}
          onClose={() => setOpen(null)}
          onSave={(content) => {
            setOpen(null);
            void book.changeItems("Changed", [open.shape], () => ({ content }));
          }}
        />
      )}
    </Page>
  );
}

/** What you can do with whatever's selected: one thing, several, or a group. */
function ItemTools({ chosen, book, photo, arranging, onArrange, onEdit, onCopy, onDone }: {
  chosen: PageItem[];
  book: BookData;
  photo?: { width: number; height: number };
  arranging: boolean;
  onArrange: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDone: () => void;
}) {
  const tools = book.layerTools(chosen[0]!.page_id);
  const free = chosen.filter((item) => !book.isLayerLocked(item));
  const whole = tools.whole(chosen);
  const item = chosen.length === 1 ? chosen[0]! : null;
  // Photos have a polaroid frame and cut-outs a white outline, unless they're plain
  const plain = item?.content.frame === "plain";
  function switchFrame() {
    const frame = plain ? "polaroid" : "plain";
    void book.changeItems("Changed", [item!], ({ type, content, width }) => ({
      content: { ...content, frame },
      ...(type === "photo" && photo && { height: photoHeight(width, photo, frame) }),
    }));
  }
  return (
    <div className="toolbar item-tools" role="toolbar" aria-label={item ? "Selected item" : `${chosen.length} selected`}>
      {free.length > 0 && (
        <>
          {item?.type === "text" && <Tool color="yellow" name="Edit" d="M6 26L8 19L21 6L26 11L13 24Z" onClick={onEdit} />}
          {item?.type === "shape" && <Tool color="yellow" name="Color" d="M16 5C16 5 7 15 7 20A9 9 0 0 0 25 20C25 15 16 5 16 5Z" onClick={onEdit} />}
          {item?.media_id && <Tool color="yellow" name={item.type === "photo" ? (plain ? "Frame" : "No frame") : plain ? "Outline" : "No outline"} d="M6 5H26V27H6ZM10 9H22V20H10Z" onClick={switchFrame} />}
          {!item && (whole
            ? <Tool color="yellow" name="Ungroup" d="M5 5H16V16H5ZM19 19H27V27H19Z" onClick={() => void tools.ungroup(whole)} />
            : <Tool color="yellow" name="Group" d="M5 5H19V19H5ZM13 13H27V27H13Z" onClick={() => void tools.group(chosen)} />)}
          <Tool color="blue" name="Arrange" d="M16 5V27M5 16H27M12 9L16 5L20 9M12 23L16 27L20 23M9 12L5 16L9 20M23 12L27 16L23 20" open={arranging} onClick={onArrange} />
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
