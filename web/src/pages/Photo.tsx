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

/** A photo that fades in once it's ready, with a spinning blossom until then. */
export function Photo({ src, alt, className = "", lazy = false, style }: { src: string; alt: string; className?: string; lazy?: boolean; style?: CSSProperties }) {
  const [shown, setShown] = useState<string | null>(seen.has(src) ? src : null);
  const ready = shown === src;
  const show = () => {
    seen.add(src);
    setShown(src);
  };
  return (
    <>
      {!ready && <Spinner />}
      <img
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
        // Nothing more to wait for
        onError={() => setShown(src)}
      />
    </>
  );
}
