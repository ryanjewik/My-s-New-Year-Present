import type { ReactNode } from "react";
import { Link } from "react-router";

/** The frame around every section: a way home, a title and the page itself. */
export function Page({ title, name, soon = false, children }: {
  title: string;
  name: string;
  /** Still a placeholder */
  soon?: boolean;
  children: ReactNode;
}) {
  return (
    <main className={`page section ${name}`}>
      <header>
        <Link to="/" className="home-button">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 15L16 5L27 15M8 13V26H24V13" /></svg>
          Home
        </Link>
        <h1>{title}</h1>
        {soon && <ComingSoon />}
      </header>
      {children}
    </main>
  );
}

/** Marks a section that is only a placeholder. Remove it as each one is built. */
export function ComingSoon() {
  return <span className="stamp">coming soon</span>;
}
