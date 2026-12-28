// Draws the sakura artwork as SVG files in public/. Run: npm run sakura
// The random numbers are seeded, so the same settings always give the same tree.
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { writeFileSync } from "node:fs";

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n) => +n.toFixed(1);
const rad = (deg) => (deg * Math.PI) / 180;

// --- Flowers --------------------------------------------------------------

const PETAL = "M0-2C-8-6-13-17-7-24Q-4-27-1.5-24.5L0-21.5L1.5-24.5Q4-27 7-24C13-17 8-6 0-2Z";

const defs = (() => {
  const rand = seeded(7);
  const gradient = (id, stops) =>
    `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="26">${stops
      .map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join("")}</radialGradient>`;

  const gradients = [
    gradient("pale", [[0.05, "#df6ba5"], [0.3, "#f6b3d3"], [0.65, "#fddcea"], [1, "#fff6fa"]]),
    gradient("mid", [[0.05, "#cf4a8d"], [0.35, "#ef92bf"], [0.75, "#f9c4dc"], [1, "#fee6f0"]]),
    gradient("deep", [[0.05, "#b93579"], [0.4, "#e764ae"], [0.8, "#f19cc8"], [1, "#f9c9e0"]]),
    `<linearGradient id="bark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4522"/><stop offset="1" stop-color="#54290c"/></linearGradient>`,
  ].join("");

  const open = (id, fill) => {
    const petals = Array.from({ length: 5 }, (_, i) => {
      const turn = f(i * 72 + (rand() - 0.5) * 12);
      const size = (0.92 + rand() * 0.18).toFixed(2);
      return `<g transform="rotate(${turn}) scale(${size})"><path d="${PETAL}" fill="url(#${fill})" stroke="#d2588f" stroke-opacity=".35" stroke-width=".7"/><path d="M0-7V-17M-2.5-8Q-5-13-5-18M2.5-8Q5-13 5-18" fill="none" stroke="#cf4a8d" stroke-opacity=".22" stroke-width=".6"/></g>`;
    }).join("");
    const stamens = Array.from({ length: 13 }, (_, i) => {
      const a = rad(i * 27.7 + rand() * 14);
      const r = 6.5 + rand() * 4.5;
      const [x, y] = [f(Math.cos(a) * r), f(Math.sin(a) * r)];
      return `<path d="M0 0L${x} ${y}" stroke="#fff3f8" stroke-width=".7"/><circle cx="${x}" cy="${y}" r="1.25" fill="#f2c14b"/>`;
    }).join("");
    return `<g id="${id}">${petals}${stamens}<circle r="2.6" fill="#a92c6b"/><circle r="1.2" fill="#e5e764"/></g>`;
  };

  const side = `<g id="side"><g stroke="#d2588f" stroke-opacity=".35" stroke-width=".7"><path d="${PETAL}" fill="url(#mid)" transform="rotate(-52) scale(.9)"/><path d="${PETAL}" fill="url(#mid)" transform="rotate(52) scale(.9)"/><path d="${PETAL}" fill="url(#pale)" transform="rotate(-20)"/><path d="${PETAL}" fill="url(#pale)" transform="rotate(20)"/></g><path d="M-4-2Q0 9 4-2Q0-6-4-2Z" fill="#8d3a4c"/></g>`;
  const bud = `<g id="bud"><path d="M0-19C-9-14-9-2 0 0C9-2 9-14 0-19Z" fill="url(#deep)"/><path d="M0-19C-3-12-3-6 0 0C4-6 4-13 0-19Z" fill="#fbd0e4" fill-opacity=".55"/><path d="M-5-4Q0 6 5-4Q0-1-5-4Z" fill="#8d3a4c"/></g>`;
  const leaf = `<g id="leaf"><path d="M0 0C-9-9-8-24 0-34C8-24 9-9 0 0Z" fill="#a8743f"/><path d="M0 0C8-9 8-24 0-34Z" fill="#8a9a48" fill-opacity=".75"/><path d="M0 0V-30" stroke="#6d4a22" stroke-width=".8"/></g>`;
  const shade = `<g id="shade" fill="#33210f">${[0, 72, 144, 216, 288].map((a) => `<path d="${PETAL}" transform="rotate(${a})"/>`).join("")}</g>`;

  return `<defs>${gradients}${open("f0", "pale")}${open("f1", "pale")}${open("f2", "mid")}${open("f3", "mid")}${open("f4", "deep")}${side}${bud}${leaf}${shade}</defs>`;
})();

// --- Branches ---------------------------------------------------------------

/** Points along a curve through `anchors`, with a little natural wobble. */
function centerline(anchors, rand, wobble) {
  const at = (i) => anchors[Math.max(0, Math.min(anchors.length - 1, i))];
  const points = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 14));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const spline = (k) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
          (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
      points.push([spline(0) + (rand() - 0.5) * wobble, spline(1) + (rand() - 0.5) * wobble]);
    }
  }
  points.push(anchors.at(-1));
  return points;
}

function smooth(points) {
  let d = "";
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    d += `Q${f(a[0])} ${f(a[1])} ${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
  }
  return d;
}

/** A tapered limb: outline, shaded side, highlights and cherry bark marks. */
function limb(points, from, to, rand) {
  const n = points.length - 1;
  const width = points.map((_, i) => (from + (to - from) * (i / n)) * (0.93 + rand() * 0.14));
  const normal = points.map((_, i) => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n, i + 1)]];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  // offset -1 is one edge of the limb, 0 the middle, 1 the other edge
  const edge = (offset) =>
    points.map((p, i) => [p[0] + normal[i][0] * width[i] * 0.5 * offset, p[1] + normal[i][1] * width[i] * 0.5 * offset]);
  const band = (a, b) => {
    const one = edge(a), two = edge(b).reverse();
    return `M${f(one[0][0])} ${f(one[0][1])}${smooth(one)}L${f(two[0][0])} ${f(two[0][1])}${smooth(two)}Z`;
  };

  // Shade whichever side faces down, light the side that faces up.
  const down = normal[Math.floor(n / 2)][1] >= 0 ? 1 : -1;
  let svg = `<path d="${band(-1, 1)}" fill="url(#bark)" stroke="#3d1c06" stroke-width="1.2" stroke-linejoin="round"/>`;
  if (from < 9) return { svg, points, width };

  svg += `<path d="${band(down * 0.25, down)}" fill="#331604" fill-opacity=".45"/>`;
  svg += `<path d="${band(-down * 0.88, -down * 0.6)}" fill="#c08a5c" fill-opacity=".5"/>`;
  for (let i = 1; i < n; i++) {
    if (rand() < 0.75) {
      const middle = (rand() - 0.5) * 1.1, half = 0.12 + rand() * 0.2;
      const spot = (o) => `${f(points[i][0] + normal[i][0] * width[i] * 0.5 * o)} ${f(points[i][1] + normal[i][1] * width[i] * 0.5 * o)}`;
      svg += `<path d="M${spot(middle - half)}L${spot(middle + half)}" stroke="${rand() < 0.6 ? "#d0a277" : "#2b1203"}" stroke-opacity=".6" stroke-width="${f(1.2 + rand() * 1.8)}" stroke-linecap="round"/>`;
    }
  }
  return { svg, points, width };
}

// --- Putting a tree together ---------------------------------------------------

function tree({ size: [w, h], seed, limbs, twigEvery, flowerSize, wrap = false, bloom = 1 }) {
  const rand = seeded(seed);
  const wood = [], stems = [], back = [], front = [];

  function place(list, id, x, y, turn, scale, squash = 1) {
    // On a repeating tile, anything over one edge is drawn again at the other.
    const reach = scale * 30;
    const xs = wrap ? [x, ...(x < reach ? [x + w] : []), ...(x > w - reach ? [x - w] : [])] : [x];
    for (const at of xs) {
      list.push(`<use href="#${id}" transform="translate(${f(at)} ${f(y)})rotate(${Math.round(turn)})scale(${scale.toFixed(2)} ${(scale * squash).toFixed(2)})"/>`);
    }
  }

  function flower(x, y, fromX, fromY) {
    const margin = flowerSize * 26;
    if (y < -margin || y > h - margin || (!wrap && x < margin)) return;
    const scale = flowerSize * (0.75 + rand() * 0.5);
    const behind = rand() < 0.35;
    const facing = (Math.atan2(y - fromY, x - fromX) * 180) / Math.PI + 90;
    if (!wrap || (x > 0 && x < w)) {
      stems.push(`<path d="M${f(fromX)} ${f(fromY)}Q${f((x + fromX) / 2 + (rand() - 0.5) * 12)} ${f((y + fromY) / 2)} ${f(x)} ${f(y)}"/>`);
    }
    const kind = rand();
    if (kind < 0.13) return place(front, "bud", x, y, facing, scale * 0.95);
    if (kind < 0.26) return place(behind ? back : front, "side", x, y, facing, scale);
    const id = behind ? (rand() < 0.5 ? "f4" : "f3") : `f${Math.floor(rand() ** 1.3 * 5)}`;
    const turn = rand() * 72, squash = 0.78 + rand() * 0.22;
    if (!behind) front.push(`<use href="#shade" opacity=".16" transform="translate(${f(x + 3)} ${f(y + 5)})rotate(${Math.round(turn)})scale(${scale.toFixed(2)})"/>`);
    place(behind ? back : front, id, x, y, turn, scale, squash);
  }

  function cluster(x, y, count, spread) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2, r = spread * (0.35 + rand() * 0.75);
      flower(x + Math.cos(a) * r, y + Math.sin(a) * r, x, y);
    }
    if (rand() < 0.3) place(back, "leaf", x, y, rand() * 360, flowerSize * 0.9);
  }

  function twig(x, y, angle, length, thickness, depth) {
    const anchors = [[x, y]];
    let heading = angle;
    for (let i = 0; i < 3; i++) {
      heading += (rand() - 0.5) * 34;
      const last = anchors.at(-1);
      anchors.push([last[0] + Math.cos(rad(heading)) * (length / 3), last[1] + Math.sin(rad(heading)) * (length / 3)]);
    }
    const drawn = limb(centerline(anchors, rand, 2.5), thickness, 2, rand);
    wood.unshift(drawn.svg);
    if (depth > 0) {
      const [mx, my] = anchors[1 + Math.floor(rand() * 2)];
      twig(mx, my, heading + (rand() < 0.5 ? -1 : 1) * (30 + rand() * 30), length * 0.6, thickness * 0.6, depth - 1);
    }
    cluster(...anchors.at(-1), Math.round((3 + rand() * 3) * bloom), flowerSize * 34);
    if (rand() < 0.7 * bloom) cluster(...anchors[2], 2, flowerSize * 26);
  }

  const trunks = [];
  for (const { through, from, to, bare = 0.12 } of limbs) {
    const { svg, points, width } = limb(centerline(through, rand, 3.5), from, to, rand);
    trunks.push(svg);
    let side = rand() < 0.5 ? -1 : 1;
    const gap = Math.max(2, Math.round(twigEvery / 14));
    for (let i = Math.ceil(points.length * bare); i < points.length - 2; i += gap + Math.floor(rand() * 3)) {
      const [a, b] = [points[i], points[i + 1]];
      const heading = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
      twig(a[0], a[1], heading + side * (38 + rand() * 34), 55 + rand() * 85, Math.min(width[i] * 0.45, 11), rand() < 0.6 ? 1 : 0);
      if (rand() < 0.5 * bloom) cluster(a[0], a[1], 2, flowerSize * 28);
      side = -side;
    }
    if (!wrap) cluster(...points.at(-1), 6, flowerSize * 36);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs}<g fill="none" stroke="#8a5a3a" stroke-width="2.4" stroke-linecap="round">${stems.join("")}</g><g>${back.join("")}</g>${wood.join("")}${trunks.reverse().join("")}<g>${front.join("")}</g></svg>\n`;
}

const corner = tree({
  size: [700, 1080],
  seed: 21,
  flowerSize: 1.12,
  twigEvery: 88,
  limbs: [
    { through: [[720, -60], [610, 90], [540, 250], [430, 400], [330, 560]], from: 74, to: 15 },
    { through: [[640, 50], [500, 110], [370, 150], [210, 250]], from: 30, to: 7, bare: 0.25 },
    { through: [[560, 205], [585, 420], [560, 640], [575, 870]], from: 36, to: 7, bare: 0.2 },
  ],
});

const width = 1400, middle = 380;
const wave = (x) => middle + 26 * Math.sin((x / width) * 2 * Math.PI) + 13 * Math.sin((x / width) * 6 * Math.PI);
const across = tree({
  size: [width, 760],
  seed: 40,
  flowerSize: 1,
  twigEvery: 120,
  wrap: true,
  limbs: [{
    // Runs past both edges so the ends meet when the tile repeats.
    through: Array.from({ length: 17 }, (_, i) => [(i - 1) * 100, wave((i - 1) * 100)]),
    from: 34, to: 34, bare: 0.12,
  }],
});

const single = (id, box) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${defs}<use href="#${id}"/></svg>\n`;
const petal = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -27 28 27"><defs><linearGradient id="p" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e764ae"/><stop offset=".55" stop-color="#f9bfd9"/><stop offset="1" stop-color="#fff0f6"/></linearGradient></defs><path d="${PETAL}" fill="url(#p)"/></svg>\n`;

// The timeline's branch becomes a picture. As a vector, its 700 shapes were redrawn on every frame of a scroll.
// Its width has to be a whole number of pixels, or a seam shows where it repeats.
const { size: bytes } = await sharp(Buffer.from(across), { density: 220 }).resize(2100, 1140, { fit: "fill" }).webp({ quality: 76, alphaQuality: 80 })
  .toFile(fileURLToPath(new URL("../public/sakura-branch.webp", import.meta.url)));
console.log(`sakura-branch.webp  ${Math.round(bytes / 1024)} KB`);

for (const [name, svg] of Object.entries({
  "sakura-corner": corner,
  blossom: single("f2", "-28 -28 56 56"),
  petal,
})) {
  writeFileSync(new URL(`../public/${name}.svg`, import.meta.url), svg);
  console.log(`${name}.svg  ${Math.round(svg.length / 1024)} KB`);
}
