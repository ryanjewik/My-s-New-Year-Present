import type { WrappedSlide } from "../wrapped/types";
import wrapped from "../wrapped/slides.2026.json";
import type { DataSource } from "./data";

let nextVisit = new Date("2027-01-03T14:00:00-06:00");

export const demo: DataSource = {
  getNextVisit: async () => nextVisit,
  saveNextVisit: async (date) => {
    nextVisit = date;
  },
  getCoverPhotoId: async () => null,
  getWrappedSlides: async () =>
    (wrapped.slides as (Partial<WrappedSlide> & { photos?: { label: string }[] })[]).map((slide, index) => ({
      position: index + 1,
      layout: slide.layout!,
      title: slide.title ?? null,
      body: slide.body ?? null,
      data: { ...slide.data, photos: slide.photos?.map(({ label }) => ({ label, media_id: null })) },
      media_id: null,
      unlock_at: wrapped.unlockAt,
    })),
};
