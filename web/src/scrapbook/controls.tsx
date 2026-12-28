import { type ReactNode, useEffect, useRef, useState } from "react";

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

/** The rainbow button, which opens the device's own color picker. */
function AnyColor({ value, isOther, onChange, onTry }: { value?: string; isOther: boolean; onChange: (color: string) => void; onTry?: (color: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [trying, setTrying] = useState<string | null>(null);
  const latest = useRef({ onChange, onTry });
  latest.current = { onChange, onTry };
  // React can't tell choosing a color from still looking around, but the browser's own event can
  useEffect(() => {
    const element = input.current!;
    function onChosen() {
      setTrying(null);
      latest.current.onChange(element.value);
      latest.current.onTry?.(null);
    }
    element.addEventListener("change", onChosen);
    return () => {
      element.removeEventListener("change", onChosen);
      latest.current.onTry?.(null);
    };
  }, []);
  const shown = trying ?? (isOther ? value : undefined);
  return (
    <label className={`any-color ${shown ? "on" : ""}`} title="Any color">
      <input
        ref={input}
        type="color"
        aria-label="Any color"
        value={trying ?? value ?? "#e0559a"}
        onChange={(event) => {
          if (!onTry) return onChange(event.target.value);
          setTrying(event.target.value);
          onTry(event.target.value);
        }}
      />
      {shown && <i style={{ background: shown }} />}
    </label>
  );
}

/**
 * Round color buttons, ending with one for any color. With `none`, the first one clears the color.
 * Where each change is saved, pass `onTry` to hear about colors that are only being tried out. Null means that's over.
 */
export function Swatches({ label, colors, value, none, onChange, onTry }: {
  label: string;
  colors: Named[];
  value?: string;
  none?: boolean;
  onChange: (color: string | undefined) => void;
  onTry?: (color: string | null) => void;
}) {
  const isOther = Boolean(value) && !colors.some((color) => color.value === value);
  return (
    <div className="swatches" role="group" aria-label={label}>
      {none && <button type="button" className="no-color" aria-label="None" aria-pressed={!value} onClick={() => onChange(undefined)} />}
      {colors.map((color) => (
        <button type="button" key={color.value} aria-label={color.name} aria-pressed={value === color.value} style={{ background: color.value }} onClick={() => onChange(color.value)} />
      ))}
      <AnyColor value={value} isOther={isOther} onChange={onChange} onTry={onTry} />
    </div>
  );
}

/** Whether a color is too light to read on white */
export function isLight(color = "#000000"): boolean {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16));
  return red! * 0.299 + green! * 0.587 + blue! * 0.114 > 200;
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
