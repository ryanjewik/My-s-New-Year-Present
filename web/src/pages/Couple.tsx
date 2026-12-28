/** Two paper cut-outs holding a heart, from the mockup's Wrapped card. */
export function Couple() {
  return (
    <svg className="couple" viewBox="0 0 170 206" aria-hidden="true">
      <g fill="#fffdf7">
        <circle cx="46" cy="44" r="36" />
        <path d="M46 86 L74 194 Q46 203 18 194 Z" strokeLinejoin="round" stroke="#fffdf7" strokeWidth="5" />
        <circle cx="124" cy="44" r="36" />
        <rect x="100" y="86" width="48" height="112" rx="7" />
      </g>
      <path className="heart" d="M85 98 c-8-15-29-6-20 11 c5 9 13 14 20 20 c7-6 15-11 20-20 c9-17-12-26-20-11" fill="#e764ae" stroke="#fffdf7" strokeWidth="4" />
    </svg>
  );
}
