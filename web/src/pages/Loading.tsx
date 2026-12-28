/** A quiet pause. Only appears if loading takes long enough to notice. */
export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="loading" role="status" aria-label={label}>
      <img src="/blossom.svg" alt="" />
    </div>
  );
}
