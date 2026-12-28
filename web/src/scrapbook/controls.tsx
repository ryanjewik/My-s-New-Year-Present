import type { ReactNode } from "react";
import type { BookPage } from "./geometry";
import type { BookData } from "./useBook";

export interface Named {
  name: string;
  value: string;
}

export const inks: Named[] = [
  { name: "Brown", value: "#33210f" }, { name: "Pink", value: "#c22f80" }, { name: "Blue", value: "#2f7fb5" },
  { name: "Green", value: "#3f8f45" }, { name: "Orange", value: "#c9742c" }, { name: "White", value: "#ffffff" },
];
export const papers: Named[] = [
  { name: "White", value: "#fffdf8" }, { name: "Cream", value: "#f3e6cc" }, { name: "Pink", value: "#fbe0ec" }, { name: "Blue", value: "#dceefa" },
  { name: "Green", value: "#e0f3dc" }, { name: "Yellow", value: "#faf5cf" }, { name: "Brown", value: "#c9a57a" }, { name: "Night", value: "#34405a" },
];
/** Soft and strong, for filling shapes and text boxes */
export const fills: Named[] = [
  { name: "White", value: "#fffdf8" }, { name: "Soft pink", value: "#f5bcd9" }, { name: "Soft blue", value: "#acd8f0" }, { name: "Soft green", value: "#bfe8b9" },
  { name: "Soft yellow", value: "#f6eda0" }, { name: "Kraft", value: "#dcbf96" }, { name: "Pink", value: "#e05a9f" }, { name: "Blue", value: "#5fa9d6" },
  { name: "Green", value: "#6fb873" }, { name: "Brown", value: "#33210f" },
];

export const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 32 32" aria-hidden="true"><path d={d} /></svg>;
export const Trouble = () => <p className="error center" role="alert">That didn't save. Check your connection and try again.</p>;

export function Tool({ color, name, d, onClick, open }: { color: string; name: string; d: string; onClick: () => void; open?: boolean }) {
  return <button className={color} onClick={onClick} aria-expanded={open}><Icon d={d} />{name}</button>;
}

/** Round color buttons. With `none`, the first one clears the color. */
export function Swatches({ label, colors, value, none, onChange }: {
  label: string;
  colors: Named[];
  value?: string;
  none?: boolean;
  onChange: (color: string | undefined) => void;
}) {
  return (
    <div className="swatches" role="group" aria-label={label}>
      {none && <button type="button" className="no-color" aria-label="None" aria-pressed={!value} onClick={() => onChange(undefined)} />}
      {colors.map((color) => (
        <button type="button" key={color.value} aria-label={color.name} aria-pressed={value === color.value} style={{ background: color.value }} onClick={() => onChange(color.value)} />
      ))}
    </div>
  );
}

/** The phone's own menu, dressed as a button, for choosing which page to copy to. */
export function CopyTo({ book, current, nameOf, onCopy }: { book: BookData; current: BookPage; nameOf: (page: BookPage) => string; onCopy: (pageId: string) => void }) {
  return (
    <select className="copy-to" aria-label="Copy to" value="" onChange={(event) => onCopy(event.target.value)}>
      <option value="" disabled hidden>Copy to</option>
      {book.pages.map((page) => (
        <option key={page.id} value={page.id} disabled={book.isPageLocked(page)}>{page === current ? "This page" : nameOf(page)}</option>
      ))}
    </select>
  );
}

export function Chips<Name extends string>({ options, value, onChange }: { options: Record<Name, ReactNode>; value: Name; onChange: (name: Name) => void }) {
  return (
    <div className="chips">
      {(Object.keys(options) as Name[]).map((name) => (
        <button type="button" key={name} aria-pressed={value === name} onClick={() => onChange(name)}>{options[name]}</button>
      ))}
    </div>
  );
}
