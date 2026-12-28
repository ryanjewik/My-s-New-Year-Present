import type { ReactNode } from "react";

interface Art {
  label: string;
  /** Height for a width of 1 */
  shape: number;
  picture: ReactNode;
}

const Cut = ({ children, box = "0 0 100 100" }: { children: ReactNode; box?: string }) => (
  <svg viewBox={box} className="cut" aria-hidden="true">{children}</svg>
);
const tape = (label: string, color: string): Art => ({
  label,
  shape: 0.28,
  picture: <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="28" fill={color} opacity="0.8" /></svg>,
});

const heart = "M50 86C18 62 8 47 8 32A21 21 0 0 1 50 26A21 21 0 0 1 92 32C92 47 82 62 50 86Z";
const star = "M50 8L62 37L93 39L69 59L77 90L50 73L23 90L31 59L7 39L38 37Z";

/** Stickers that come with the app. The names are saved in the database, so don't rename them. */
export const art: Record<string, Art> = {
  blossom: { label: "Blossom", shape: 1, picture: <img src="/blossom.svg" alt="" draggable={false} /> },
  heart: { label: "Heart", shape: 0.94, picture: <Cut box="0 3 100 94"><path d={heart} fill="#e05a9f" /></Cut> },
  star: { label: "Star", shape: 1, picture: <Cut><path d={star} fill="#f2cf5b" /></Cut> },
  sparkle: { label: "Sparkle", shape: 1, picture: <Cut><path d="M50 6C54 36 64 46 94 50C64 54 54 64 50 94C46 64 36 54 6 50C36 46 46 36 50 6Z" fill="#f5bcd9" /></Cut> },
  sun: {
    label: "Sun", shape: 1,
    picture: <Cut><path d="M50 6L58 22L75 14L76 32L94 35L84 50L94 65L76 68L75 86L58 78L50 94L42 78L25 86L24 68L6 65L16 50L6 35L24 32L25 14L42 22Z" fill="#f2cf5b" /><circle cx="50" cy="50" r="20" fill="#f7e19a" stroke="none" /></Cut>,
  },
  moon: { label: "Moon", shape: 1, picture: <Cut><path d="M62 8A43 43 0 1 0 93 66A36 36 0 0 1 62 8Z" fill="#9fb4dd" /></Cut> },
  cloud: { label: "Cloud", shape: 0.66, picture: <Cut box="0 17 100 66"><path d="M24 78A17 17 0 0 1 22 44A22 22 0 0 1 64 36A17 17 0 0 1 78 78Z" fill="#acd8f0" /></Cut> },
  car: {
    label: "Car", shape: 0.62,
    picture: <Cut box="0 19 100 62"><path d="M8 66V52Q8 47 14 46L26 44L36 30Q38 27 42 27H64Q68 27 71 30L82 44L90 47Q94 48 94 53V66Q94 69 91 69H11Q8 69 8 66Z" fill="#7dbfe6" /><path d="M35 44L42 33H52V44ZM57 44V33H64L73 44Z" fill="#eaf5fc" stroke="none" /><circle cx="28" cy="69" r="9" fill="#4a3a2a" /><circle cx="74" cy="69" r="9" fill="#4a3a2a" /></Cut>,
  },
  cookie: {
    label: "Cookie", shape: 1,
    picture: <Cut><circle cx="50" cy="50" r="42" fill="#d3995c" /><g fill="#5a2c04" stroke="none"><circle cx="34" cy="36" r="6" /><circle cx="60" cy="28" r="5" /><circle cx="68" cy="52" r="7" /><circle cx="42" cy="60" r="6" /><circle cx="58" cy="74" r="5" /><circle cx="24" cy="56" r="4" /></g></Cut>,
  },
  letter: {
    label: "Love letter", shape: 0.74,
    picture: <Cut box="0 13 100 74"><rect x="8" y="20" width="84" height="60" rx="3" fill="#f7e9d2" /><path d="M10 23L50 53L90 23" fill="none" stroke="#d8bf97" strokeWidth="3" /><path transform="translate(38 38) scale(.24)" d={heart} fill="#c22f80" stroke="none" /></Cut>,
  },
  ticket: {
    label: "Ticket", shape: 0.56,
    picture: <Cut box="0 22 100 56"><path d="M7 29H93V43A7 7 0 0 0 93 57V71H7V57A7 7 0 0 0 7 43Z" fill="#f5bcd9" /><path d="M70 33V67" fill="none" stroke="#c22f80" strokeWidth="2" strokeDasharray="4 4" /><path transform="translate(24 36) scale(.28)" d={star} fill="#c22f80" stroke="none" /></Cut>,
  },
  "tape-pink": tape("Pink tape", "#f0b3d2"),
  "tape-blue": tape("Blue tape", "#a9d5f0"),
  "tape-yellow": tape("Yellow tape", "#f0e28c"),
};
