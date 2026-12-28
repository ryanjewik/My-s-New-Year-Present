import type { WrappedSlide } from "../wrapped/types";
import wrapped from "../wrapped/slides.2026.json";
import type { DataSource } from "./data";

let nextVisit = new Date("2027-01-03T14:00:00-06:00");

export const demo: DataSource = {
  getNextVisit: async () => nextVisit,
  saveNextVisit: async (date) => {
    nextVisit = date;
  },
  getWrappedSlides: async () =>
    (wrapped.slides as Partial<WrappedSlide>[]).map((slide, index) => ({
      position: index + 1,
      layout: slide.layout!,
      title: slide.title ?? null,
      body: slide.body ?? null,
      data: slide.data ?? {},
      media_id: slide.media_id ?? null,
      unlock_at: wrapped.unlockAt,
    })),
};
