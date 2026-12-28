import { Page } from "./Page";

export function AddPhotos() {
  return (
    <Page title="Add photos" name="add">
      <div className="drop paper">
        <div className="stack" aria-hidden="true">
          <div className="polaroid small"><div className="picture" /></div>
          <div className="polaroid small"><div className="picture" /></div>
          <div className="polaroid small"><div className="picture empty">photo</div></div>
        </div>
        <p>Photos you add will show up on the timeline and in the scrapbook.</p>
        <button className="button" disabled>Choose photos</button>
      </div>
    </Page>
  );
}
