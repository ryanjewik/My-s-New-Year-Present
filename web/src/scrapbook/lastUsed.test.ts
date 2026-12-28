import { expect, it } from "vitest";
import type { Media } from "../lib/media";
import type { PageItem } from "./geometry";
import { byLastUsed } from "./lastUsed";

const made = (id: string, created_at: string) => ({ id, created_at }) as Media;
const placed = (what: { art?: string; media_id?: string }, created_at: string, type = "sticker") =>
  ({ type, media_id: what.media_id ?? null, content: { art: what.art }, created_at }) as PageItem;
const order = (items: PageItem[]) => byLastUsed([made("us", "2026-12-28T10:00:00Z"), made("cat", "2026-12-28T11:00:00Z")], ["heart", "star", "sun"], items).map((sticker) => sticker.key).join(" ");

it("lists new stickers first, then drawn ones in their usual order", () => {
  expect(order([])).toBe("cat us heart star sun");
});

it("moves whatever was used last to the front, drawn or not", () => {
  expect(order([placed({ art: "star" }, "2026-12-28T12:00:00+00:00"), placed({ media_id: "us" }, "2026-12-28T13:00:00Z"), placed({ media_id: "us" }, "2026-12-01T00:00:00Z")])).toBe("us star cat heart sun");
  expect(order([placed({ art: "star" }, "2026-12-28T12:00:00Z"), placed({ art: "sun" }, "2026-12-28T12:00:01Z")])).toBe("sun star cat us heart");
  expect(order([placed({ media_id: "us" }, "2026-12-28T13:00:00Z", "photo")])).toBe("cat us heart star sun");
});
