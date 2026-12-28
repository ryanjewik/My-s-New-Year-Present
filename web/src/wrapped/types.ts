export type Layout =
  | "intro"
  | "big_number"
  | "photo"
  | "road"
  | "tickets"
  | "list"
  | "letter"
  | "finale";

export interface SlideData {
  number?: number;
  prefix?: string;
  suffix?: string;
  emoji?: string;
  from?: string;
  to?: string;
  items?: { value: string; label: string }[];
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
