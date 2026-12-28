import { useEffect, useState } from "react";
import { photoUrls } from "./photos";

/** Links for a set of photos, keyed by media ID. Fills in as they arrive. */
export function usePhotoUrls(ids: (string | null)[], size: "thumb" | "display") {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const wanted = [...new Set(ids.filter((id) => id !== null))].sort().join();

  useEffect(() => {
    if (!wanted) return;
    let active = true;
    photoUrls(wanted.split(","), size).then(
      (found) => active && setUrls((old) => ({ ...old, ...found })),
      console.error,
    );
    return () => {
      active = false;
    };
  }, [wanted, size]);

  return urls;
}
