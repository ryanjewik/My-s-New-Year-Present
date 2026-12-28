import { useState } from "react";
import { Modal } from "../pages/Modal";
import { Chips, Swatches, fills, inks, isLight } from "./controls";
import type { Content, PageItem } from "./geometry";
import { ShapeArt, shapes } from "./shapes";
import { fonts, textStyle } from "./Sheet";

const outlines = { thin: 4, medium: 8, thick: 18 };
type Thickness = keyof typeof outlines;

/** Color, thickness and dashes for the line around something. */
function OutlineOptions({ content, onChange, none = true }: { content: Content; onChange: (values: Content) => void; none?: boolean }) {
  const thickness = (Object.keys(outlines) as Thickness[]).find((name) => outlines[name] === (content.outlineWidth ?? 8)) ?? "medium";
  return (
    <>
      <Swatches label="Outline color" none={none} colors={inks} value={content.outline} onChange={(outline) => onChange({ outline })} />
      {content.outline && (
        <div className="chip-rows">
          <Chips options={{ thin: "Thin", medium: "Medium", thick: "Thick" }} value={thickness} onChange={(name) => onChange({ outlineWidth: outlines[name] })} />
          <Chips options={{ solid: "Solid", dashed: "Dashed" }} value={content.dashed ? "dashed" : "solid"} onChange={(name) => onChange({ dashed: name === "dashed" })} />
        </div>
      )}
    </>
  );
}

export function TextPanel({ item, onSave, onClose }: { item: PageItem | null; onSave: (content: Content) => void; onClose: () => void }) {
  const [content, setContent] = useState<Content>(item?.content ?? { text: "", font: "hand", color: inks[0]!.value, align: "center" });
  const change = (values: Content) => setContent((old) => ({ ...old, ...values }));
  const text = content.text ?? "";
  // Light text needs something behind it to be readable while typing
  const backdrop = content.fill ?? (isLight(content.color) ? "#8a7a66" : undefined);

  return (
    <Modal title={item ? "Change text" : "Add text"} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onSave({ ...content, text: text.trim() }); }}>
        <textarea
          aria-label="Text"
          autoFocus
          required
          rows={3}
          maxLength={600}
          value={text}
          onChange={(event) => change({ text: event.target.value })}
          style={{
            ...textStyle(content),
            fontSize: "1.4rem",
            background: backdrop,
            border: content.outline ? `${Math.max(1, (content.outlineWidth ?? 8) / 3)}px ${content.dashed ? "dashed" : "solid"} ${content.outline}` : undefined,
          }}
        />
        <div className="chip-rows">
          <div className="chips styles">
            <button type="button" aria-label="Bold" aria-pressed={Boolean(content.bold)} onClick={() => change({ bold: !content.bold })}><b>B</b></button>
            <button type="button" aria-label="Italic" aria-pressed={Boolean(content.italic)} onClick={() => change({ italic: !content.italic })}><i>I</i></button>
            <button type="button" aria-label="Underline" aria-pressed={Boolean(content.underline)} onClick={() => change({ underline: !content.underline })}><u>U</u></button>
          </div>
          <Chips options={{ left: "Left", center: "Center", right: "Right" }} value={content.align ?? "center"} onChange={(align) => change({ align })} />
        </div>
        <Chips
          options={Object.fromEntries(Object.entries(fonts).map(([name, { label, family }]) => [name, <span key={name} style={{ fontFamily: family }}>{label}</span>]))}
          value={content.font ?? "hand"}
          onChange={(font) => change({ font })}
        />
        <fieldset><legend>Text color</legend><Swatches label="Text color" colors={inks} value={content.color} onChange={(color) => change({ color })} /></fieldset>
        <fieldset><legend>Background</legend><Swatches label="Background" none colors={fills} value={content.fill} onChange={(fill) => change({ fill })} /></fieldset>
        <fieldset><legend>Outline</legend><OutlineOptions content={content} onChange={change} /></fieldset>
        <div className="row">
          <button type="button" className="button quiet" onClick={onClose}>Cancel</button>
          <button className="button" disabled={!text.trim()}>{item ? "Save" : "Add"}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ShapePanel({ item, onSave, onClose }: { item: PageItem; onSave: (content: Content) => void; onClose: () => void }) {
  const [content, setContent] = useState(item.content);
  const change = (values: Content) => setContent((old) => ({ ...old, ...values }));
  const open = shapes[content.shape ?? ""]?.open;
  return (
    <Modal title="Change shape" onClose={onClose}>
      <div className="shape-preview"><ShapeArt content={content} width={item.width} height={item.height} /></div>
      {!open && <fieldset><legend>Color</legend><Swatches label="Color" none={Boolean(content.outline)} colors={fills} value={content.fill} onChange={(fill) => change({ fill })} /></fieldset>}
      <fieldset><legend>{open ? "Line" : "Outline"}</legend><OutlineOptions content={content} onChange={change} none={!open && Boolean(content.fill)} /></fieldset>
      <div className="row">
        <button className="button quiet" onClick={onClose}>Cancel</button>
        <button className="button" onClick={() => onSave(content)}>Save</button>
      </div>
    </Modal>
  );
}
