import { Link } from "react-router";
import { isDemo, supabase } from "../lib/supabase";
import { BucketWidget } from "./BucketList";
import { Countdown } from "./Countdown";
import { Couple } from "./Couple";
import { Petals, SakuraCorner } from "./Sakura";

export function Home() {
  return (
    <main className="page home">
      <Petals />
      <SakuraCorner />

      <div className="leaf">
        <Link to="/wrapped" className="wrapped-card paper taped">
          <h1>Wrapped</h1>
          <Couple />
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
            <button className="link" onClick={() => supabase?.auth.signOut()}>Sign out</button>
          )}
        </footer>
      </div>
    </main>
  );
}
