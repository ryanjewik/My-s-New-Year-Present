import { art } from "./art";
import type { PageItem } from "./geometry";
import { shapes } from "./shapes";

/** What a layer is called until it's given a name */
export function kindOf({ type, content }: PageItem): string {
  if (type === "text") return content.text || "Text";
  if (type === "sticker") return art[content.art ?? ""]?.label ?? "Sticker";
  if (type === "shape") return shapes[content.shape ?? ""]?.label ?? "Shape";
  return type === "photo" ? "Photo" : "Drawing";
}

export const layerName = (item: PageItem) => item.name || kindOf(item);

/** For the change log: a name, or how many */
export function nameAll(items: PageItem[]): string {
  if (items.length !== 1) return `${items.length} layers`;
  const name = layerName(items[0]!);
  return name.length > 30 ? `${name.slice(0, 28)}...` : name;
}
