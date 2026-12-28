import type { WrappedSlide } from "../wrapped/types";
import { supabase } from "./supabase";

export interface DataSource {
  getNextVisit(): Promise<Date | null>;
  saveNextVisit(date: Date): Promise<void>;
  getWrappedSlides(year: number): Promise<WrappedSlide[]>;
}

function client() {
  if (!supabase) throw new Error("Supabase isn't set up. Check web/.env.local.");
  return supabase;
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
  if (import.meta.env.DEV && !supabase) return (await import("./demo")).demo;
  return live;
}
