import { type Profile, getData } from "./data";
import { useLoad } from "./useLoad";

async function load() {
  const data = await getData();
  const [profiles, me] = await Promise.all([data.getProfiles(), data.getMe()]);
  return { people: new Map(profiles.map((one) => [one.id, one])), me };
}

const nobody = { people: new Map<string, Profile>(), me: null as string | null };

/** The two of us, by ID, and which one is signed in here. Empty until it's loaded. */
export function usePeople() {
  const loaded = useLoad(load);
  return loaded.status === "ready" ? loaded.value : nobody;
}
