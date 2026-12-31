import type { WrappedSlide } from "../wrapped/types";
import type { BucketItem } from "./bucket";
import type { Media, TripEvent } from "./media";
import { getSession, neon } from "./neon";
import type { BookPage, PageItem } from "../scrapbook/geometry";
import type { Group } from "../scrapbook/groups";
import type { PageChange } from "../scrapbook/pageLog";
import type { Visit } from "./visits";

/** The everyday actions on one database table. */
export interface Table<Row extends { id: string }> {
  list(): Promise<Row[]>;
  add(values: Partial<Row>): Promise<Row>;
  addMany(rows: Partial<Row>[]): Promise<void>;
  change(id: string, values: Partial<Row>): Promise<Row>;
  remove(id: string): Promise<void>;
  /** Rows that are already gone don't count as a failure. */
  removeMany(ids: string[]): Promise<void>;
}

export interface Profile {
  id: string;
  display_name: string;
  color: string;
}

export interface DataSource {
  visits: Table<Visit>;
  bucketList: Table<BucketItem>;
  media: Table<Media>;
  events: Table<TripEvent>;
  pages: Table<BookPage>;
  pageItems: Table<PageItem>;
  groups: Table<Group>;
  getProfiles(): Promise<Profile[]>;
  /** The ID of whoever is signed in */
  getMe(): Promise<string | null>;
  /**
   * Some of a page's changes, or the whole book's without a page, newest first: the latest, or the ones just before a time.
   * They can only be added, never changed.
   */
  getPageChanges(pageId: string | null, count: number, before?: string): Promise<PageChange[]>;
  addPageChanges(changes: Pick<PageChange, "page_id" | "summary" | "ops">[]): Promise<void>;
  /** The photo on the Wrapped card, if one has been picked. */
  getCoverPhotoId(): Promise<string | null>;
  getWrappedSlides(year: number): Promise<WrappedSlide[]>;
}

/**
 * Only the columns every row has. A column that's missing from some rows would be saved as empty in them,
 * and asking for defaults instead is refused, because signed-in users can't run auth.uid() themselves.
 */
export function sameColumns<Row extends object>(rows: Row[]): Partial<Row>[] {
  const shared = Object.keys(rows[0] ?? {}).filter((key) => rows.every((row) => key in row));
  return rows.map((row) => Object.fromEntries(shared.map((key) => [key, row[key as keyof Row]])) as Partial<Row>);
}

function client() {
  if (!neon) throw new Error("Neon isn't set up. Check web/.env.local.");
  return neon;
}

function table<Row extends { id: string }>(name: string, order = "created_at"): Table<Row> {
  // Each change asks for its row back: one the access rules blocked would
  // otherwise look like it worked.
  return {
    async list() {
      const { data, error } = await client().from(name).select("*").order(order);
      if (error) throw error;
      return data as Row[];
    },
    async add(values) {
      const { data, error } = await client().from(name).insert(values).select().single();
      if (error) throw error;
      return data as Row;
    },
    async addMany(rows) {
      const { error } = await client().from(name).insert(sameColumns(rows));
      if (error) throw error;
    },
    async change(id, values) {
      const { data, error } = await client().from(name).update(values).eq("id", id).select().single();
      if (error) throw error;
      return data as Row;
    },
    async remove(id) {
      const { error } = await client().from(name).delete().eq("id", id).select().single();
      if (error) throw error;
    },
    async removeMany(ids) {
      const { error } = await client().from(name).delete().in("id", ids);
      if (error) throw error;
    },
  };
}

const live: DataSource = {
  visits: table<Visit>("visits"),
  bucketList: table<BucketItem>("bucket_list_items"),
  media: table<Media>("media"),
  events: table<TripEvent>("events"),
  pages: table<BookPage>("scrapbook_pages", "position"),
  pageItems: table<PageItem>("page_items", "z_index"),
  groups: table<Group>("scrapbook_groups"),

  async getProfiles() {
    const { data, error } = await client().from("profiles").select("*");
    if (error) throw error;
    return data;
  },
  async getMe() {
    return (await getSession())?.user.id ?? null;
  },
  async getPageChanges(pageId, count, before) {
    const all = client().from("page_changes").select("*");
    const changes = pageId ? all.eq("page_id", pageId) : all.is("page_id", null);
    const { data, error } = await (before ? changes.lt("created_at", before) : changes).order("created_at", { ascending: false }).limit(count);
    if (error) throw error;
    return data;
  },
  async addPageChanges(changes) {
    const { error } = await client().from("page_changes").insert(changes);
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
  // Every request needs a login that hasn't run out, and getting a new one can take a few tries
  if (neon) await getSession();
  return live;
}
