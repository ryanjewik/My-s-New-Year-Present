import { Link } from "../Link";
import { getData } from "../lib/data";
import { isDemo, signOut } from "../lib/neon";
import { photoUrls } from "../lib/photos";
import { allowSong } from "../lib/song";
import { showUploads } from "../lib/uploads";
import { useLoad } from "../lib/useLoad";
import { BucketWidget } from "./BucketList";
import { Countdown } from "./Countdown";
import { Couple } from "./Couple";
import { Loading } from "./Loading";
import { Photo, pictureReady } from "./Photo";
import { Petals, SakuraCorner } from "./Sakura";
import { SoundButton } from "./SoundButton";

async function loadCover() {
  const id = await (await getData()).getCoverPhotoId();
  const url = id ? (await photoUrls([id], "display"))[id] : undefined;
  // Also waits for the photo itself, so there's never an empty frame
  if (url) await pictureReady(url);
  return url;
}

/** Our photo, or the paper couple until there is one. */
function Cover() {
  const photo = useLoad(loadCover);
  if (photo.status === "loading") return <div className="cover"><Loading inline label="Loading our photo" /></div>;
  if (photo.status === "error" || !photo.value) return <Couple />;
  return <Photo className="cover" src={photo.value} alt="The two of us" />;
}

export function Home() {
  return (
    <main className="page home">
      <Petals />
      <SakuraCorner />

      <div className="leaf">
        <Link to="/wrapped" className="wrapped-card paper taped" onClick={allowSong}>
          <h1>Wrapped</h1>
          <Cover />
          <span className="year">2026</span>
        </Link>
        <div className="visit-row">
          <Countdown />
          <button className="add-card paper" aria-label="Add photos" onClick={() => showUploads(true)}>
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5V27M5 16H27" /></svg>
          </button>
        </div>
      </div>

      <div className="leaf">
        <nav className="tiles">
          <Link to="/timeline" className="tile pink paper">
            <span className="mini-branch" aria-hidden="true"><i /><i /><i /></span>
            <span className="title-timeline">Timeline</span>
          </Link>
          <Link to="/scrapbook" className="tile green paper">
            <span className="mini-page" aria-hidden="true"><i /><img src="/blossom.svg" alt="" /></span>
            <span className="title-scrapbook">Scrapbook</span>
          </Link>
        </nav>
        <BucketWidget />
        <footer>
          <SoundButton what="effects" className="round" />
          {isDemo ? (
            <small>Sample data. Changes aren't saved.</small>
          ) : (
            <button className="link" onClick={signOut}>Sign out</button>
          )}
        </footer>
      </div>
    </main>
  );
}
