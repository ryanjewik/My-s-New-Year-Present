import { type ReactNode } from "react";
import { Chips, Icon } from "./controls";
import { type PageItem, type Side, isFree } from "./geometry";
import { useSwipeAway } from "./useSwipeAway";

export type Turn = "left" | "right" | "straight";

const sides: Record<Side, [label: string, d: string]> = {
  left: ["Left", "M6 5V27M11 10H26M11 20H20"],
  center: ["Center", "M16 5V27M8 10H24M11 20H21"],
  right: ["Right", "M26 5V27M6 10H21M12 20H21"],
  top: ["Top", "M5 6H27M10 11V26M20 11V20"],
  middle: ["Middle", "M5 16H27M10 8V24M20 11V21"],
  bottom: ["Bottom", "M5 26H27M10 6V21M20 12V21"],
};
const solid = { "1": "None", "0.75": "A little", "0.5": "Half", "0.25": "A lot" };

/** Everything about how the selected things sit on the page. Opens from Arrange. */
export function ArrangeTray({ chosen, onLayer, onFlip, onTurn, onLineUp, onFree, onOpacity, onClose }: {
  onClose: () => void;
  chosen: PageItem[];
  onLayer: (way: 1 | -1, allTheWay: boolean) => void;
  onFlip: (way: "across" | "down") => void;
  onTurn: (turn: Turn) => void;
  onLineUp: (side: Side) => void;
  onFree: (free: boolean) => void;
  onOpacity: (opacity: number) => void;
}) {
  const item = chosen.length === 1 ? chosen[0]! : null;
  const opacity = String(chosen[0]!.content.opacity ?? 1) as keyof typeof solid;
  const swipe = useSwipeAway("down", onClose);
  return (
    <div className="tray paper arrange" {...swipe}>
      <Row name="Layer">
        <Small label="To the front" d="M8 5H24M16 27V11M9 18L16 11L23 18" onClick={() => onLayer(1, true)} />
        <Small label="Up one" d="M16 26V8M9 15L16 8L23 15" onClick={() => onLayer(1, false)} />
        <Small label="Down one" d="M16 6V24M9 17L16 24L23 17" onClick={() => onLayer(-1, false)} />
        <Small label="To the back" d="M8 27H24M16 5V21M9 14L16 21L23 14" onClick={() => onLayer(-1, true)} />
      </Row>
      <Row name="Flip and turn">
        <Small label="Flip sideways" d="M16 5V27M12 9L4 23H12ZM20 9L28 23H20Z" onClick={() => onFlip("across")} />
        <Small label="Flip upside down" d="M5 16H27M9 12L23 4V12ZM9 20L23 28V20Z" onClick={() => onFlip("down")} />
        <Small label="Turn left" d="M9 12A9 9 0 1 1 7 19M8 5V12H15" onClick={() => onTurn("left")} />
        <Small label="Turn right" d="M23 12A9 9 0 1 0 25 19M24 5V12H17" onClick={() => onTurn("right")} />
        <Small label="Straighten" d="M6 9H26V23H6ZM3 28H29" onClick={() => onTurn("straight")} />
      </Row>
      <Row name="Line up">
        {(Object.keys(sides) as Side[]).map((side) => <Small key={side} label={sides[side][0]} d={sides[side][1]} onClick={() => onLineUp(side)} />)}
      </Row>
      {item && item.type !== "text" && (
        <Row name="Proportions">
          <Chips options={{ locked: "Locked", free: "Stretch freely" }} value={isFree(item) ? "free" : "locked"} onChange={(value) => onFree(value === "free")} />
        </Row>
      )}
      <Row name="See-through"><Chips options={solid} value={opacity} onChange={(value) => onOpacity(Number(value))} /></Row>
    </div>
  );
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="arrange-row" role="group" aria-label={name}><span>{name}</span><div>{children}</div></div>
);
const Small = ({ label, d, onClick }: { label: string; d: string; onClick: () => void }) => (
  <button className="small-tool" aria-label={label} title={label} onClick={onClick}><Icon d={d} /></button>
);
