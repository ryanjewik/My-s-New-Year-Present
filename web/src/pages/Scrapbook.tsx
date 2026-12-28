import { useState } from "react";
import { Page } from "./Page";

const tools = [
  { name: "Pages", color: "pink", icon: "M5 7H27M5 16H27M5 25H27" },
  { name: "Text", color: "yellow", icon: "M6 6H26M16 6V27" },
  { name: "Draw", color: "green", icon: "M5 27C11 27 9 21 14 19L25 7L28 10L17 21C16 25 11 28 5 27" },
  { name: "Add", color: "blue", icon: "M16 5V27M5 16H27" },
];

/** The page editor's layout, with sample pieces so the page isn't bare. */
export function Scrapbook() {
  // Picking a tool only highlights it until the editor is built.
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <Page title="Scrapbook" name="scrapbook" soon>
      <div className="album-page paper">
        <figure className="polaroid small one"><div className="picture empty">photo</div><figcaption>us!</figcaption></figure>
        <p className="scrap">write something here</p>
        <img className="sticker two" src="/blossom.svg" alt="" />
        <figure className="polaroid small three"><div className="picture empty">photo</div></figure>
      </div>
      <div className="toolbar" role="toolbar" aria-label="Page tools">
        {tools.map(({ name, color, icon }) => (
          <button
            key={name}
            className={color}
            aria-pressed={picked === name}
            onClick={() => setPicked(picked === name ? null : name)}
          >
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d={icon} /></svg>
            {name}
          </button>
        ))}
      </div>
    </Page>
  );
}
