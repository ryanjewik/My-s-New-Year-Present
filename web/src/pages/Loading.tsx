/** A blossom that spins while something loads. Only appears if that takes long enough to notice. */
export function Loading({ label = "Loading", inline = false, starting = false }: {
  label?: string;
  /** Sits where the content will be, instead of in the middle of the screen */
  inline?: boolean;
  /** Opening the site: shows straight away, and explains itself if the database has to wake up */
  starting?: boolean;
}) {
  return (
    <div className={`loading ${inline ? "inline" : ""} ${starting ? "starting" : ""}`} role="status" aria-label={label}>
      <img src="/blossom.svg" alt="" />
      {starting && <p>Just a moment, still loading</p>}
    </div>
  );
}

/** The same blossom over a photo that isn't here yet. It centers itself on whatever is around it. */
export const Spinner = () => <span className="spinner" aria-hidden="true" />;
