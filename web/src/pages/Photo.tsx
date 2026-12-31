import { type CSSProperties, useState } from "react";
import { Spinner } from "./Loading";

/** Photos that have been shown before, so they don't fade in again */
const seen = new Set<string>();

/** Resolves once a picture can be shown, or can't be. */
export async function pictureReady(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode().then(() => seen.add(url), () => {});
}

/** A photo can fail to arrive on a weak connection, so it gets a few chances. */
const CHANCES = 4;

/** A photo that fades in once it's ready, with a spinning blossom until then. */
export function Photo({ src, alt, className = "", lazy = false, style }: { src: string; alt: string; className?: string; lazy?: boolean; style?: CSSProperties }) {
  const [shown, setShown] = useState<string | null>(seen.has(src) ? src : null);
  const [failures, setFailures] = useState(0);
  const ready = shown === src;
  const show = () => {
    seen.add(src);
    setShown(src);
  };
  return (
    <>
      {!ready && <Spinner />}
      <img
        // A new key makes the browser ask for it again
        key={failures}
        className={`photo-fade ${ready ? "ready" : ""} ${className}`}
        src={src}
        alt={alt}
        style={style}
        draggable={false}
        decoding="async"
        loading={lazy ? "lazy" : undefined}
        // Photos already in the browser's cache may finish before onLoad is attached
        ref={(image) => {
          if (!ready && image?.complete && image.naturalWidth) show();
        }}
        onLoad={show}
        onError={() => {
          if (failures + 1 < CHANCES) setTimeout(() => setFailures(failures + 1), 1000 * 2 ** failures);
          else setShown(src); // Nothing more to wait for
        }}
      />
    </>
  );
}
