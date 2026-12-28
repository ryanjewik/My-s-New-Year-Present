import type { ReactNode } from "react";
import { Link } from "../Link";
import { SoundButton } from "./SoundButton";

/** The frame around every section: a way home, a title and the page itself. */
export function Page({ title, name, children }: { title: string; name: string; children: ReactNode }) {
  return (
    <main className={`page section ${name}`}>
      <header>
        <Link to="/" className="home-button">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 15L16 5L27 15M8 13V26H24V13" /></svg>
          Home
        </Link>
        <SoundButton what="effects" className="round" />
        <h1><span className={`title-${name}`}>{title}</span></h1>
      </header>
      {children}
    </main>
  );
}
