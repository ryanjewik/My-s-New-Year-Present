import type { WrappedSlide } from "../wrapped/types";
import { neon } from "./neon";

export interface DataSource {
  getNextVisit(): Promise<Date | null>;
  saveNextVisit(date: Date): Promise<void>;
  /** The photo on the Wrapped card, if one has been picked. */
  getCoverPhotoId(): Promise<string | null>;
  getWrappedSlides(year: number): Promise<WrappedSlide[]>;
}

function client() {
  if (!neon) throw new Error("Neon isn't set up. Check web/.env.local.");
  return neon;
}

const live: DataSource = {
  async getNextVisit() {
    const { data, error } = await client().from("settings").select("next_visit_at").maybeSingle();
    if (error) throw error;
    return data?.next_visit_at ? new Date(data.next_visit_at) : null;
  },

  async saveNextVisit(date) {
    // Ask for the row back: a blocked update would otherwise look like a success.
    const { error } = await client()
      .from("settings")
      .update({ next_visit_at: date.toISOString() })
      .eq("id", true)
      .select()
      .single();
    if (error) throw error;
  },

  async getCoverPhotoId() {
    const { data, error } = await client().from("settings").select("cover_media_id").maybeSingle();
    if (error) throw error;
    return data?.cover_media_id ?? null;
  },

  async getWrappedSlides(year) {
    const { data, error } = await client()
      .from("wrapped_slides")
      .select("position, layout, title, body, data, media_id, unlock_at")
      .eq("year", year)
      .order("position");
    if (error) throw error;
    return data;
  },
};

export async function getData(): Promise<DataSource> {
  if (import.meta.env.DEV && !neon) return (await import("./demo")).demo;
  return live;
}
