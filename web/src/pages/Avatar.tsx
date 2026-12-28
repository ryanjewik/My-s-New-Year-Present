import type { Profile } from "../lib/data";

/** Who did something: their initial in their color. */
export function Avatar({ person, label }: { person?: Profile; label?: string }) {
  if (!person) return null;
  const text = label ?? person.display_name;
  return <span className="avatar" role="img" aria-label={text} title={text} style={{ background: person.color }}>{person.display_name[0]}</span>;
}
