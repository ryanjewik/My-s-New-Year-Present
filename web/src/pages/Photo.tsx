import { useState } from "react";

/** A photo that fades in once it's ready, instead of popping in or painting in strips. */
export function Photo({ src, alt, className = "", lazy = false }: { src: string; alt: string; className?: string; lazy?: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    <img
      className={`photo-fade ${ready ? "ready" : ""} ${className}`}
      src={src}
      alt={alt}
      decoding="async"
      loading={lazy ? "lazy" : undefined}
      // Photos already in the browser's cache may finish before onLoad is attached
      ref={(image) => {
        if (image?.complete && image.naturalWidth) setReady(true);
      }}
      onLoad={() => setReady(true)}
    />
  );
}
