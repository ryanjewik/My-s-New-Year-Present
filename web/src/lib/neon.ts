import { createClient } from "@neon/neon-js/supabase";
import { databaseFetch, untilGood } from "./patient";

const url = import.meta.env.VITE_NEON_URL;

/** Logins and data. The "/supabase" client is Neon's own, with Supabase-style methods. */
export const neon = url
  ? // Logins use this site's own address so Safari keeps the cookie. See vite.config.ts.
    createClient(url, { auth: { url: `${location.origin}/neon-auth` }, dataApi: { options: { global: { fetch: databaseFetch } } } })
  : null;

/** Whoever is signed in, or null. Remembered by the client, so asking often costs nothing. */
export const getSession = async () => (await untilGood(() => neon!.auth.getSession(), ({ error }) => !error)).data.session;

/** Where photo links are kept until the tab closes */
export const LINKS = "photo-links";

export async function signOut() {
  await neon?.auth.signOut();
  sessionStorage.removeItem(LINKS);
  // A full reload, so nothing remembered is left for whoever signs in next
  location.assign("/");
}

/** Sample data is for local development only, never a deployed site. */
export const isDemo = import.meta.env.DEV && !neon;
