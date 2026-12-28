export type Layout =
  | "intro"
  | "big_number"
  | "photo"
  | "photos"
  | "road"
  | "tickets"
  | "list"
  | "versus"
  | "letter"
  | "finale";

export interface SlideData {
  number?: number;
  prefix?: string;
  suffix?: string;
  emoji?: string;
  /** How the photo is taped down, like "corners blue stripes". See Tape.tsx. */
  tape?: string;
  from?: string;
  to?: string;
  photos?: { label: string | null; media_id: string | null }[];
  items?: { value: string; label: string }[];
  /** Said from the author's side, so "you" is the person watching. */
  versus?: { label: string; me: number; you: number }[];
}

export interface WrappedSlide {
  position: number;
  layout: Layout;
  title: string | null;
  body: string | null;
  data: SlideData;
  media_id: string | null;
  unlock_at: string;
}
