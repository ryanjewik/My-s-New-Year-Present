import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { RemoveButton } from "../pages/Modal";
import { art } from "./art";
import { Chips, CopyTo, Icon, Swatches, Trouble, papers } from "./controls";
import { type BookPage, type PageItem, inLayers } from "./geometry";
import { GroupedList, type Pick } from "./GroupedList";
import { ShapeArt, drawingPath, shapes } from "./shapes";
import { Sheet } from "./Sheet";
import type { BookData } from "./useBook";

export type DrawerTab = "layers" | "pages";

interface Props {
  book: BookData;
  current: BookPage;
  /** The layers picked on the current page */
  selected: string[];
  onSelect: (ids: string[]) => void;
  /** Goes to a page */
  onGo: (pageId: string) => void;
  onCopyTo: (items: PageItem[], pageId: string) => void;
}

/** The tabs on the left edge, and the drawer they open. */
export function Drawer({ tab, onTab, ...props }: Props & { tab: DrawerTab | null; onTab: (tab: DrawerTab | null) => void }) {
  const { book, current } = props;
  return (
    <aside className={`drawer ${tab ? "open" : ""}`}>
      <div className="drawer-tabs">
        {(["layers", "pages"] as const).map((name) => (
          <button key={name} className={name === "layers" ? "pink" : "blue"} aria-expanded={tab === name} onClick={() => onTab(tab === name ? null : name)}>
            {name === "layers" ? "Layers" : "Pages"}
          </button>
        ))}
      </div>
      {tab && (
        <div className="drawer-body paper">
          <div className="drawer-title">
            <h2>{tab === "layers" ? "Layers" : "Pages"}{tab === "layers" && <small>{pageName(book, current)}</small>}</h2>
            <UndoRedo book={book} />
            <button className="round" onClick={() => onTab(null)} aria-label="Close"><Icon d="M9 9L23 23M23 9L9 23" /></button>
          </div>
          {tab === "layers" ? <Layers key={current.id} {...props} /> : <Pages {...props} />}
          {book.failed && <Trouble />}
        </div>
      )}
    </aside>
  );
}

export function UndoRedo({ book, disabled = false }: { book: BookData; disabled?: boolean }) {
  return (
    <>
      <button className="round undo" onClick={() => void book.undo()} disabled={!book.canUndo || disabled} aria-label="Undo"><Icon d="M8 13H20A6 6 0 0 1 20 25H12M8 13L13 8M8 13L13 18" /></button>
      <button className="round" onClick={() => void book.redo()} disabled={!book.canRedo || disabled} aria-label="Redo"><Icon d="M24 13H12A6 6 0 0 0 12 25H20M24 13L19 8M24 13L19 18" /></button>
    </>
  );
}

export const pageName = (book: BookData, page: BookPage) => page.title || `Page ${book.pages.indexOf(page) + 1}`;

/** What a layer is called until it's given a name */
function kindOf({ type, content }: PageItem): string {
  if (type === "text") return content.text || "Text";
  if (type === "sticker") return art[content.art ?? ""]?.label ?? "Sticker";
  if (type === "shape") return shapes[content.shape ?? ""]?.label ?? "Shape";
  return type === "photo" ? "Photo" : "Drawing";
}

function LayerPicture({ item, url }: { item: PageItem; url?: string }) {
  const { type, content } = item;
  if (type === "text") return <span style={{ color: content.color }}>T</span>;
  if (type === "shape") return <ShapeArt content={content} width={item.width} height={item.height} />;
  if (type === "drawing") {
    const [width, height] = content.drawn ?? [1, 1];
    return <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true"><path d={drawingPath(content)} fill="none" stroke={content.strokes?.[0]?.color} strokeWidth={Math.max(width, height) / 18} strokeLinecap="round" /></svg>;
  }
  if (content.art) return art[content.art]?.picture ?? null;
  return url ? <img src={url} alt="" /> : null;
}

/** Adds to what's picked, or takes away if it's all picked already. */
function repick(old: string[], ids: string[], how: Pick): string[] {
  if (how === "only") return ids;
  return ids.every((id) => old.includes(id)) ? old.filter((id) => !ids.includes(id)) : [...new Set([...old, ...ids])];
}

/** The buttons for picking several at once. */
function PickBar({ picking, onPicking, all, picked, onPicked }: { picking: boolean; onPicking: (on: boolean) => void; all: string[]; picked: string[]; onPicked: (ids: string[]) => void }) {
  const everything = picked.length === all.length;
  return (
    <div className="chips pick-bar">
      <button aria-pressed={picking} onClick={() => { onPicking(!picking); if (picking) onPicked([]); }}>{picking ? "Done" : "Select"}</button>
      {picking && <button onClick={() => onPicked(everything ? [] : all)}>{everything ? "None" : "All"}</button>}
    </div>
  );
}

function Layers({ book, current, selected, onSelect, onCopyTo }: Props) {
  const [picking, setPicking] = useState(false);
  // What's in front goes at the top of the list
  const layers = inLayers(book.itemsOn(current.id)).reverse();
  const urls = usePhotoUrls(layers.map((item) => item.media_id), "thumb");
  const tools = book.layerTools(current.id);
  const chosen = layers.filter((item) => selected.includes(item.id));
  const free = chosen.filter((item) => !book.isLayerLocked(item));
  const whole = tools.whole(chosen);
  const only = chosen.length === 1 && !whole ? chosen[0]! : null;
  const pageLocked = book.isPageLocked(current);

  if (layers.length === 0) return <div className="drawer-scroll"><p>Nothing on this page yet.</p></div>;
  return (
    <>
      <PickBar picking={picking} onPicking={setPicking} all={layers.map((item) => item.id)} picked={selected} onPicked={onSelect} />
      <div className="drawer-scroll">
        <GroupedList
          items={layers}
          groups={book.groupsOn(current.id)}
          picked={new Set(selected)}
          picking={picking}
          onPick={(ids, how) => onSelect(repick(chosen.map((item) => item.id), ids, how))}
          nameOf={(item) => item.name || kindOf(item)}
          isLocked={(item) => pageLocked || book.isLayerLocked(item)}
          onLock={(items, locked) => void (pageLocked ? book.pageTools.lock([current], false) : tools.lock(items, locked))}
          onArrange={(order, moved, groupId) => void tools.arrange([...order].reverse(), moved, groupId)}
          onRemove={(items) => void book.removeItems(items)}
          picture={(item) => <span className="layer-picture"><LayerPicture item={item} url={urls[item.media_id ?? ""]} /></span>}
        />
      </div>
      {chosen.length > 0 && !pageLocked && (
        <Details
          key={whole?.id ?? only?.id ?? "several"}
          count={chosen.length}
          name={whole ? { value: whole.name, onSave: (name) => name && void book.changeGroup(whole, { name }) }
            : only ? { value: only.name ?? "", placeholder: kindOf(only), onSave: (name) => void book.changeItems([only], () => ({ name: name || null })) } : undefined}
        >
          <div className="details-row">
            <div className="chips">
              {whole ? <button onClick={() => void tools.ungroup(whole)}>Ungroup</button> : !only && <button onClick={() => void tools.group(chosen)}>Group</button>}
              <CopyTo book={book} current={current} nameOf={(page) => pageName(book, page)} onCopy={(pageId) => onCopyTo(chosen, pageId)} />
              <button onClick={() => void tools.lock(chosen, free.length > 0)}>{free.length > 0 ? "Lock" : "Unlock"}</button>
            </div>
            <Removal count={chosen.length} free={free.length} onRemove={() => void book.removeItems(free)} />
          </div>
        </Details>
      )}
    </>
  );
}

function Pages({ book, current, onGo }: Props) {
  const { pages, pageTools: tools } = book;
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const urls = usePhotoUrls(pages.flatMap((page) => book.itemsOn(page.id).map((item) => item.media_id)), "thumb");

  // With nothing picked, it's about the page that's open
  const some = pages.filter((page) => picked.includes(page.id));
  const chosen = some.length > 0 || picking ? some : [current];
  const free = chosen.filter((page) => !book.isPageLocked(page));
  const whole = some.length > 0 ? tools.whole(some) : null;
  const only = chosen.length === 1 && !whole ? chosen[0]! : null;

  function pick(ids: string[], how: Pick) {
    // Just tapping a page opens it
    if (how === "only" && ids.length === 1) {
      onGo(ids[0]!);
      setPicked([]);
    } else {
      setPicked(repick(some.map((page) => page.id), ids, how));
      if (how === "add") setPicking(true);
    }
  }
  function remove(gone: BookPage[]) {
    const at = pages.indexOf(current);
    const left = pages.filter((page) => !gone.includes(page));
    const neighbor = left.find((page) => pages.indexOf(page) >= at) ?? left.at(-1);
    void book.removePages(gone);
    setPicked([]);
    if (gone.includes(current) && neighbor) onGo(neighbor.id);
  }
  async function goToNew(made: Promise<string | null>) {
    const id = await made;
    if (id) onGo(id);
  }

  return (
    <>
      <PickBar picking={picking} onPicking={setPicking} all={pages.map((page) => page.id)} picked={picked} onPicked={setPicked} />
      <div className="drawer-scroll">
        <GroupedList
          items={pages}
          groups={book.groupsOn(null)}
          picked={new Set(chosen.map((page) => page.id))}
          picking={picking}
          onPick={pick}
          nameOf={(page) => pageName(book, page)}
          isLocked={book.isPageLocked}
          onLock={(some, locked) => void tools.lock(some, locked)}
          onArrange={(order, moved, groupId) => void tools.arrange(order, moved, groupId)}
          onRemove={remove}
          picture={(page) => <span className="page-picture"><Sheet page={page} items={book.itemsOn(page.id)} urls={urls} /></span>}
        />
        <button className="link" onClick={() => void goToNew(book.addPage(current))}>Add a page after this one</button>
      </div>
      {chosen.length > 0 && (
        <Details
          key={whole?.id ?? only?.id ?? "several"}
          count={chosen.length}
          name={whole ? { value: whole.name, onSave: (name) => name && void book.changeGroup(whole, { name }) }
            : only && free.length ? { value: only.title ?? "", placeholder: pageName(book, only), onSave: (title) => void book.changePage(only, { title: title || null }) } : undefined}
        >
          {only && free.length > 0 && (
            <>
              <Swatches label="Paper color" colors={papers} value={only.background_color} onChange={(background_color) => void book.changePage(only, { background_color })} />
              <Chips options={{ plain: "Plain", lined: "Lined", grid: "Grid" }} value={only.background_style} onChange={(background_style) => void book.changePage(only, { background_style })} />
            </>
          )}
          <div className="details-row">
            <div className="chips">
              {whole ? <button onClick={() => void tools.ungroup(whole)}>Ungroup</button> : !only && <button onClick={() => void tools.group(chosen)}>Group</button>}
              <button onClick={() => { setPicked([]); void goToNew(book.copyPages(chosen)); }}>Copy</button>
              <button onClick={() => void tools.lock(chosen, free.length > 0)}>{free.length > 0 ? "Lock" : "Unlock"}</button>
            </div>
            <Removal count={chosen.length} free={free.length} onRemove={() => remove(free)} />
          </div>
        </Details>
      )}
    </>
  );
}

/** What's picked, at the bottom of the drawer: its name and what can be done with it. */
function Details({ count, name, children }: { count: number; name?: { value: string; placeholder?: string; onSave: (name: string) => void }; children: ReactNode }) {
  return (
    <div className="details">
      {name ? <NameField {...name} /> : <h3>{count === 1 ? "Locked" : `${count} selected`}</h3>}
      {children}
    </div>
  );
}

/** Saves when you leave it or press Enter. */
function NameField({ value, placeholder, onSave }: { value: string; placeholder?: string; onSave: (name: string) => void }) {
  const [text, setText] = useState(value);
  const latest = useRef({ text, value, onSave });
  latest.current = { text, value, onSave };
  function save() {
    const now = latest.current;
    const name = now.text.trim();
    if (name === now.value) return;
    now.value = name; // so leaving the field right after Enter doesn't save twice
    now.onSave(name);
  }
  // Undo, or the other person, can change it too
  useEffect(() => setText(value), [value]);
  // Tapping something else can take this field away before it's told you left it
  useEffect(() => save, []);
  return (
    <label className="name-field">
      Name
      <input value={text} placeholder={placeholder} maxLength={60} enterKeyHint="done" onChange={(event) => setText(event.target.value)} onBlur={save} onKeyDown={(event) => {
        if (event.key !== "Enter") return;
        save();
        event.currentTarget.blur();
      }} />
    </label>
  );
}

function Removal({ count, free, onRemove }: { count: number; free: number; onRemove: () => void }) {
  if (free === 0) return null;
  return (
    <div className="removal">
      <RemoveButton key={free} label={count === 1 ? "Remove" : `Remove ${free}`} onRemove={onRemove} />
      {free < count && <small>{count - free} locked, so {count - free === 1 ? "it stays" : "they stay"}</small>}
    </div>
  );
}
