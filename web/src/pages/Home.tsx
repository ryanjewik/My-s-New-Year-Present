import { useCallback } from "react";
import { Link } from "react-router";
import { getData } from "../lib/data";
import { isDemo } from "../lib/neon";
import { photoUrls } from "../lib/photos";
import { useLoad } from "../lib/useLoad";
import { BucketWidget } from "./BucketList";
import { Countdown } from "./Countdown";
import { Couple } from "./Couple";
import { Petals, SakuraCorner } from "./Sakura";

/** Our photo, or the paper couple until there is one. */
function Cover() {
  const photo = useLoad(
    useCallback(async () => {
      const id = await (await getData()).getCoverPhotoId();
      return id ? (await photoUrls([id], "display"))[id] : undefined;
    }, []),
  );
  if (photo.status === "loading") return <div className="cover" aria-busy="true" />;
  if (photo.status === "error" || !photo.value) return <Couple />;
  return <img className="cover" src={photo.value} alt="The two of us" />;
}

export function Home({ onSignOut }: { onSignOut: () => void }) {
  return (
    <main className="page home">
      <Petals />
      <SakuraCorner />

      <div className="leaf">
        <Link to="/wrapped" className="wrapped-card paper taped">
          <h1>Wrapped</h1>
          <Cover />
          <span className="year">2026</span>
        </Link>
        <div className="visit-row">
          <Countdown />
          <Link to="/add" className="add-card paper" aria-label="Add photos">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5V27M5 16H27" /></svg>
          </Link>
        </div>
      </div>

      <div className="leaf">
        <nav className="tiles">
          <Link to="/timeline" className="tile pink paper">
            <span className="mini-branch" aria-hidden="true"><i /><i /><i /></span>
            Timeline
          </Link>
          <Link to="/scrapbook" className="tile green paper">
            <span className="mini-page" aria-hidden="true"><i /><img src="/blossom.svg" alt="" /></span>
            Scrapbook
          </Link>
        </nav>
        <BucketWidget />
        <footer>
          {isDemo ? (
            <small>Sample data. Changes aren't saved.</small>
          ) : (
            <button className="link" onClick={onSignOut}>Sign out</button>
          )}
        </footer>
      </div>
    </main>
  );
}
