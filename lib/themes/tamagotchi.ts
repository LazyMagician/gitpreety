import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, roundRect, splitLogin, svgDoc, wrap } from "./svg";
import { DEVICE } from "./tamagotchi-device";
import type { Theme } from "./types";

// A virtual pet that lives on your contributions: the more you ship, the happier it gets.
// It sits on the screen of a handheld console (an embedded image, see tamagotchi-device.ts);
// the console's buttons can't be clicked in a README, so the pet is picked in the builder.
//
// Every block paints its whole rectangle in the page colour, so the blocks tiled together read
// as one dark slab, as in the design. Cards keep a 30px margin from the slab's outer edges.

const FULL = 1144;
const EDGE = 30; // slab edge to card
const GAP = 22; // between cards side by side

const BLOCKS = {
  header: { w: FULL, h: 78, label: "Header" },
  device: { w: FULL, h: 566, label: "Pet device" },
  food: { w: FULL / 4, h: 139, label: "Food · top language" },
  fun: { w: FULL / 4, h: 139, label: "Fun · contributions" },
  repos: { w: FULL / 4, h: 139, label: "Repos" },
  stars: { w: FULL / 4, h: 139, label: "Stars" },
  diet: { w: FULL / 2, h: 343, label: "Diet · languages" },
  toys: { w: FULL / 2, h: 343, label: "Toy box · repositories" },
  footer: { w: FULL, h: 100, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

const PETS = ["BLOB", "CHICK", "GHOST", "CACTUS", "DINO", "ROBOT", "MUSHROOM", "STAR"];

// Web fonts can't load inside a README image; these are common monospace fonts, all about 0.6em wide.
const MONO = "'JetBrains Mono','SFMono-Regular','Menlo','Consolas','DejaVu Sans Mono','Liberation Mono',monospace";
const SANS = "'Segoe UI','Helvetica Neue',Arial,sans-serif";
// Estimated width of monospace text with letter-spacing `ls`.
const textW = (s: string, size: number, ls = 0) => s.length * (size * 0.6 + ls);

const INK = "#3a2a4f"; // outlines of the pet art
const SCREEN_INK = "#1f3527"; // text on the green screen

type Palette = {
  bg: string;
  bar: string; // header and footer bars
  barLine: string;
  card: [string, string]; // top and bottom of the card gradient
  cardLine: string;
  sep: string;
  track: string;
  text: string;
  sub: string;
  muted: string;
  icon: string;
};
const PAL: Record<Mode, Palette> = {
  dark: {
    bg: "#1c142c",
    bar: "#251c39",
    barLine: "#45355f",
    card: ["#2e2447", "#251c3b"],
    cardLine: "#5c4880",
    sep: "#3b2f55",
    track: "#473863",
    text: "#ece6f7",
    sub: "#d6cdea",
    muted: "#a99fc0",
    icon: "#ece6f7",
  },
  light: {
    bg: "#f3eefa",
    bar: "#ffffff",
    barLine: "#d4c6ea",
    card: ["#ffffff", "#f8f4fd"],
    cardLine: "#c9b7e6",
    sep: "#e6ddf2",
    track: "#e6ddf2",
    text: "#2b2140",
    sub: "#4b4163",
    muted: "#7a6f93",
    icon: "#4a3a6b",
  },
};

const css = (p: Palette) => `<style>
text{font-family:${MONO};fill:${p.text};font-weight:500}
.blink{animation:blinkText 1s steps(1) infinite}
@keyframes blinkText{0%,49%{opacity:1}50%,100%{opacity:0}}
.pet{animation:bounce 1.6s ease-in-out infinite}
@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
.shadow{transform-box:fill-box;transform-origin:center;animation:shadow 1.6s ease-in-out infinite}
@keyframes shadow{0%,100%{transform:scaleX(1);opacity:.55}50%{transform:scaleX(.8);opacity:.35}}
.eye{transform-box:fill-box;transform-origin:center;animation:blink 4s infinite}
@keyframes blink{0%,46%,54%,100%{transform:scaleY(1)}50%{transform:scaleY(.1)}}
.tw{transform-box:fill-box;transform-origin:center;animation:twinkle 1.8s ease-in-out infinite}
.tw2{animation-delay:.6s}.tw3{animation-delay:1.2s}
@keyframes twinkle{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.55);opacity:.5}}
.wig{animation:wig .8s ease-in-out infinite alternate}
@keyframes wig{from{opacity:1}to{opacity:.25}}
.beat{transform-box:fill-box;transform-origin:center;animation:beat 1.2s ease-in-out infinite}
@keyframes beat{0%,100%{transform:scale(1)}15%{transform:scale(1.18)}30%{transform:scale(1)}}
</style>`;

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
// 0 sleepy, 1 content, 2 ecstatic, from contributions over the last 26 weeks.
const mood = (d: Profile) => (total(d) >= 80 ? 2 : total(d) >= 40 ? 1 : 0);
const MOODS = ["SLEEPY", "CONTENT", "ECSTATIC"];
const MOOD_COLOR = ["#9d8cc4", "#38d6df", "#f76fb9"];
const LINES = [
  "Needs more commits. Ship something small and I will perk up.",
  "Doing fine. A few more contributions and I will glow.",
  "So happy! Every contribution makes me bounce higher.",
];

// A CSS-style box (border drawn inside the box, like box-sizing:border-box).
function box(x: number, y: number, w: number, h: number, r: number | [number, number, number, number], fill: string, sw: number) {
  const rr: [number, number, number, number] = typeof r === "number" ? [r, r, r, r] : r;
  const k = sw / 2;
  const inner = rr.map((v) => Math.max(0, v - k)) as [number, number, number, number];
  return `<path d="${roundRect(x + k, y + k, w - sw, h - sw, inner)}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`;
}
const disc = (cx: number, cy: number, r: number, fill: string, sw: number) =>
  `<circle cx="${cx}" cy="${cy}" r="${r - sw / 2}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"/>`;

// An outlined path, in the same ink as the boxes.
const shape = (d: string, fill: string, sw: number) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
// A tube with rounded ends (a cactus arm, a leg): an ink stroke under a narrower coloured one.
const tube = (d: string, fill: string, w: number, sw: number) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 2 * sw}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const cheeks = (y: number, x1: number, x2: number) =>
  `<ellipse cx="${x1}" cy="${y}" rx="11" ry="6" fill="#ff8fab" opacity=".7"/><ellipse cx="${x2}" cy="${y}" rx="11" ry="6" fill="#ff8fab" opacity=".7"/>`;

const DINO_G = "#8fd16a";
const DINO_SPIKE = "#ffb347";

// Shapes in a 200×200 box, from the mockup.
const PET_SHAPES: Record<string, string> = {
  BLOB: box(0, 10, 200, 170, [100, 100, 80, 80], "#ffb3d9", 6),
  CHICK:
    // Feet, comb and tail feathers sit behind the body.
    tube("M78,178 V196 M68,198 H88 M122,178 V196 M112,198 H132", "#ff9f1c", 4, 2) +
    disc(80, 26, 18, "#e63946", 5) +
    disc(102, 16, 20, "#e63946", 5) +
    disc(124, 26, 18, "#e63946", 5) +
    box(10, 26, 180, 160, [90, 90, 70, 70], "#fffaf0", 6) +
    // Wings.
    shape("M12,104 Q-6,132 18,158 Q34,140 30,108 Z", "#f1e6d2", 5) +
    shape("M188,104 Q206,132 182,158 Q166,140 170,108 Z", "#f1e6d2", 5) +
    cheeks(104, 58, 142) +
    // Beak and wattle.
    shape("M84,98 L116,98 L100,120 Z", "#ff9f1c", 4) +
    shape("M100,118 Q92,134 98,142 Q108,138 104,120 Z", "#e63946", 4),
  GHOST: box(10, 10, 180, 170, [90, 90, 20, 20], "#b8f2ea", 6),
  CACTUS:
    // Arms first, so the trunk hides where they join.
    tube("M70,104 H36 Q28,104 28,96 V60", "#5cb85c", 26, 6) +
    tube("M130,84 H164 Q172,84 172,76 V44", "#5cb85c", 26, 6) +
    box(54, 14, 92, 150, [46, 46, 6, 6], "#5cb85c", 6) +
    // Ribs and spines.
    `<path d="M78,40 V150 M122,40 V150" stroke="#3f9a45" stroke-width="3" stroke-linecap="round"/>` +
    `<path d="M48,42 l-8,-4 M48,70 l-8,-4 M18,70 l-8,-4 M152,52 l8,-4 M182,56 l8,-4 M152,124 l8,-4 M48,138 l-8,-4" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>` +
    // A flower on top.
    disc(86, 12, 12, "#ff6fae", 4) +
    disc(114, 12, 12, "#ff6fae", 4) +
    disc(100, 2, 12, "#ff6fae", 4) +
    disc(100, 14, 9, "#ffd23f", 3) +
    // The pot.
    box(48, 168, 104, 32, [0, 0, 18, 18], "#d9704a", 6) +
    box(38, 154, 124, 22, 8, "#ee8a5c", 6),
  DINO:
    // Tail, legs and back spikes sit behind the body.
    shape("M44,176 Q-6,176 -14,116 Q8,146 40,132 Z", DINO_G, 6) +
    tube("M70,168 V186 M118,168 V186", DINO_G, 24, 6) +
    shape("M28,122 L14,100 L44,104 Z", DINO_SPIKE, 4) +
    shape("M42,98 L36,72 L64,86 Z", DINO_SPIKE, 4) +
    shape("M86,32 L80,4 L106,16 Z", DINO_SPIKE, 4) +
    shape("M112,16 L118,-10 L136,12 Z", DINO_SPIKE, 4) +
    box(24, 82, 124, 108, [60, 52, 44, 44], DINO_G, 6) +
    `<ellipse cx="96" cy="146" rx="34" ry="30" fill="#e6f7c9"/>` +
    box(78, 10, 122, 104, [52, 52, 34, 46], DINO_G, 6) +
    // Nostrils and a tiny arm.
    `<circle cx="184" cy="46" r="3" fill="${INK}"/><circle cx="192" cy="48" r="3" fill="${INK}"/>` +
    tube("M136,130 Q150,130 158,140", DINO_G, 12, 5) +
    cheeks(92, 108, 172),
  ROBOT:
    // Antenna, arms, legs and body sit behind the head.
    `<rect x="95" y="2" width="10" height="26" fill="${INK}"/>` +
    disc(100, 6, 13, "#ff4f9a", 4) +
    tube("M58,156 Q36,156 30,174 M142,156 Q164,156 170,174", "#c9d6e3", 14, 5) +
    tube("M80,178 V200 M120,178 V200", "#9fb3c8", 14, 5) +
    box(62, 198, 36, 18, [9, 9, 4, 4], "#9fb3c8", 5) +
    box(102, 198, 36, 18, [9, 9, 4, 4], "#9fb3c8", 5) +
    box(52, 138, 96, 46, 14, "#c9d6e3", 6) +
    box(70, 148, 60, 24, 8, "#eaf2f8", 4) +
    `<circle cx="84" cy="160" r="5" fill="#ff4f9a"/><circle cx="100" cy="160" r="5" fill="#ffd23f"/><circle cx="116" cy="160" r="5" fill="#05b5c4"/>` +
    // Ear bolts, then the head and its screen.
    box(8, 62, 30, 44, 8, "#9fb3c8", 5) +
    box(162, 62, 30, 44, 8, "#9fb3c8", 5) +
    box(24, 22, 152, 126, 26, "#c9d6e3", 6) +
    box(42, 40, 116, 92, 16, "#eaf2f8", 4) +
    `<circle cx="38" cy="36" r="3" fill="${INK}"/><circle cx="162" cy="36" r="3" fill="${INK}"/><circle cx="38" cy="134" r="3" fill="${INK}"/><circle cx="162" cy="134" r="3" fill="${INK}"/>` +
    cheeks(112, 58, 142),
  MUSHROOM:
    box(42, 96, 116, 100, [20, 20, 34, 34], "#fff3d6", 6) +
    box(0, 4, 200, 112, [100, 100, 30, 30], "#ff6b6b", 6) +
    `<circle cx="38" cy="40" r="13" fill="#fff"/><circle cx="160" cy="50" r="10" fill="#fff"/><circle cx="100" cy="24" r="9" fill="#fff"/><circle cx="104" cy="76" r="14" fill="#fff"/>` +
    cheeks(160, 66, 134),
  STAR: `<g transform="rotate(45 100 100)">${box(22, 22, 156, 156, 44, "#ffd23f", 6)}</g>`,
};

// Where each pet's face goes: (x, y) is the top centre of its eyes, s its scale. The chicken's
// beak stands in for a mouth.
type FacePlace = { x: number; y: number; s: number; mouth: boolean };
const FACE_AT: Record<string, Partial<FacePlace>> = {
  CHICK: { y: 60, mouth: false },
  ROBOT: { y: 58, s: 0.95 },
  DINO: { x: 140, y: 34, s: 0.7 },
  MUSHROOM: { y: 124, s: 0.72 },
};

function face(m: number, pet: string): string {
  const at: FacePlace = { x: 100, y: 62, s: 1, mouth: true, ...FACE_AT[pet] };
  const eyeH = m === 0 ? 8 : m === 1 ? 22 : 28;
  const eye = (x: number) => `<rect class="eye" x="${x}" y="62" width="18" height="${eyeH}" rx="${Math.min(9, eyeH / 2)}" fill="${INK}"/>`;
  const mouth = !at.mouth
    ? ""
    : m === 0
      ? `<rect x="78" y="116" width="44" height="4" rx="2" fill="${INK}"/>`
      : m === 1
        ? `<path d="M83,113 Q100,128 117,113" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
        : `<path d="${roundRect(74, 106, 52, 22, [0, 0, 26, 26])}" fill="${INK}"/>`;
  return `<g transform="translate(${at.x} ${at.y}) scale(${at.s}) translate(-100 -62)">${eye(66) + eye(116) + mouth}</g>`;
}

// ---------------------------------------------------------------------------------------------
// Icons, drawn in a 32×32 box and placed by their centre.
const icon = (body: string, cx: number, cy: number, size = 30) =>
  `<g transform="translate(${n(cx - size / 2)} ${n(cy - size / 2)}) scale(${n(size / 32)})">${body}</g>`;
const stroke = (color: string, w = 2.2) =>
  `fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;

// A four-pointed sparkle.
const sparklePath = (cx: number, cy: number, r: number) =>
  `M${cx},${cy - r} Q${cx},${cy} ${cx + r},${cy} Q${cx},${cy} ${cx},${cy + r} Q${cx},${cy} ${cx - r},${cy} Q${cx},${cy} ${cx},${cy - r} Z`;

function starPath(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${n(cx + rr * Math.cos(a))},${n(cy + rr * Math.sin(a))}`);
  }
  return `M${pts.join(" L")} Z`;
}

const ICONS = {
  sparkle: `<path d="${sparklePath(16, 16, 14)}" fill="#ffd23f" stroke="#e8a400" stroke-width="1.5" stroke-linejoin="round"/>`,
  calendar: (c: string) =>
    `<rect x="4" y="7" width="24" height="21" rx="3" fill="#f4efff" stroke="${c}" stroke-width="2"/>` +
    `<path d="M4 13 H28" stroke="${c}" stroke-width="2"/><path d="M10 4 V9 M22 4 V9" ${stroke(c, 2.4)}/>` +
    `<path d="M9 17 H13 M15 17 H19 M21 17 H24 M9 22 H13 M15 22 H19" ${stroke(c, 2)}/>`,
  bolt: (c: string) => `<path d="M18 3 L7 18 H15 L13 29 L25 13 H17 Z" ${stroke(c, 2.4)}/>`,
  trophy: (c: string) =>
    `<path d="M10 5 H22 V12 A6 6 0 0 1 10 12 Z" ${stroke(c, 2.4)}/><path d="M10 8 H6 Q5 14 11 15 M22 8 H26 Q27 14 21 15 M16 18 V23 M11 27 H21 M12.5 23 H19.5 V27 H12.5 Z" ${stroke(c, 2.4)}/>`,
  burger:
    `<path d="M5 15 A11 9 0 0 1 27 15 Z" fill="#f4a340" stroke="#5a3418" stroke-width="1.6"/>` +
    `<path d="M11 10 h1 M16 8.5 h1 M20 11 h1" ${stroke("#fff3c4", 1.6)}/>` +
    `<path d="M4 17.5 Q8 15.5 12 17.5 T20 17.5 T28 17.5" ${stroke("#6fd08c", 2.6)}/>` +
    `<rect x="5" y="19" width="22" height="4" rx="2" fill="#7a3f22"/>` +
    `<rect x="5" y="23" width="22" height="5" rx="2.5" fill="#f4a340" stroke="#5a3418" stroke-width="1.6"/>`,
  gamepad:
    `<path d="M8 10 H24 A6 6 0 0 1 30 16 L29 23 A3.5 3.5 0 0 1 23 24 L21 21 H11 L9 24 A3.5 3.5 0 0 1 3 23 L2 16 A6 6 0 0 1 8 10 Z" fill="#e9e1f7" stroke="#4a3a6b" stroke-width="1.6"/>` +
    `<path d="M10 13 V19 M7 16 H13" ${stroke("#4a3a6b", 2.2)}/>` +
    `<circle cx="21" cy="14.5" r="1.8" fill="#f76fb9"/><circle cx="24.5" cy="17.5" r="1.8" fill="#38d6df"/>`,
  cube: (fill: string, line: string) =>
    `<path d="M16 3 L28 9.5 V22.5 L16 29 L4 22.5 V9.5 Z" fill="${fill}" stroke="${line}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M4 9.5 L16 16 L28 9.5 M16 16 V29" ${stroke(line, 2)}/>`,
  star: `<path d="${starPath(16, 17, 14)}" fill="#ffd23f" stroke="#e8a400" stroke-width="1.5" stroke-linejoin="round"/>`,
  apple:
    `<path d="M16 10 C10 5 3 9 5 18 C6.5 25 11 29 16 27 C21 29 25.5 25 27 18 C29 9 22 5 16 10 Z" fill="#f76fb9" stroke="#8a2a5c" stroke-width="1.6"/>` +
    `<path d="M16 10 Q16 6 18 3" ${stroke("#6b4a2a", 2)}/><path d="M18 6 Q23 2 26 5 Q22 9 18 6 Z" fill="#6fd08c"/>` +
    `<path d="M9 14 Q8.5 17 9.5 19" ${stroke("#ffd1e8", 1.8)}/>`,
  link: (c: string) =>
    `<path d="M14 7 H9 A2 2 0 0 0 7 9 V23 A2 2 0 0 0 9 25 H23 A2 2 0 0 0 25 23 V18 M18 7 H25 V14 M25 7 L15 17" ${stroke(c, 2.2)}/>`,
  heart: `<path d="M16 28 C6 21 2 15 4 10 C6 5 13 5 16 10 C19 5 26 5 28 10 C30 15 26 21 16 28 Z" fill="#ff8fc8"/>`,
  github: (c: string) =>
    `<g transform="scale(2)"><path fill="${c}" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></g>`,
};

// A language's icon: a few get their own, well-known ones a coloured badge, the rest brackets.
const shield = (fill: string, label: string) =>
  `<path d="M5 3 H27 L25 26 L16 29 L7 26 Z" fill="${fill}"/><path d="M16 5 V27 L23.5 24.5 L25 5 Z" fill="#fff" opacity=".12"/>` +
  `<text x="16" y="22" text-anchor="middle" font-size="15" style="font-weight:800;font-family:${SANS};fill:#fff">${label}</text>`;
const badge = (bg: string, fg: string, label: string) =>
  `<rect x="3" y="3" width="26" height="26" rx="3" fill="${bg}"/>` +
  `<text x="16" y="${label.length > 2 ? 20 : 21.5}" text-anchor="middle" font-size="${label.length > 2 ? 11 : 15}" style="font-weight:800;font-family:${SANS};fill:${fg}">${esc(label)}</text>`;
const BADGES: Record<string, [string, string, string]> = {
  javascript: ["#f7df1e", "#222222", "JS"],
  typescript: ["#3178c6", "#ffffff", "TS"],
  python: ["#3776ab", "#ffd43b", "PY"],
  go: ["#00add8", "#ffffff", "GO"],
  rust: ["#dea584", "#2b2140", "RS"],
  ruby: ["#cc342d", "#ffffff", "RB"],
  "c++": ["#00599c", "#ffffff", "C++"],
  "c#": ["#68217a", "#ffffff", "C#"],
  c: ["#555f9e", "#ffffff", "C"],
  php: ["#777bb4", "#ffffff", "PHP"],
  swift: ["#f05138", "#ffffff", "SW"],
  kotlin: ["#7f52ff", "#ffffff", "KT"],
  shell: ["#89e051", "#1b2b12", "SH"],
  dart: ["#00b4ab", "#ffffff", "DT"],
  vue: ["#41b883", "#ffffff", "VUE"],
  lua: ["#000080", "#ffffff", "LUA"],
  scala: ["#dc322f", "#ffffff", "SC"],
  elixir: ["#6e4a7e", "#ffffff", "EX"],
  haskell: ["#5e5086", "#ffffff", "HS"],
  zig: ["#ec915c", "#2b2140", "ZIG"],
  "jupyter notebook": ["#f37626", "#ffffff", "IPY"],
};
function langIcon(name: string): string {
  const key = name.toLowerCase();
  if (key === "html") return shield("#e44d26", "5");
  if (key === "css" || key === "scss") return shield("#2965f1", "3");
  if (key === "java")
    return (
      `<path d="M13 3 Q11 6 13 8 M18 3 Q16 6 18 8" ${stroke("#f4a340", 1.8)}/>` +
      `<path d="M6 12 H24 V20 A7 7 0 0 1 17 27 H13 A7 7 0 0 1 6 20 Z" fill="#c9b3f0" stroke="#4a3a6b" stroke-width="1.6"/>` +
      `<path d="M24 14 H26 A3 3 0 0 1 26 20 H24" ${stroke("#4a3a6b", 1.8)}/>` +
      `<path d="M6.5 13 H23.5 V15 H6.5 Z" fill="#7a3f22"/>`
    );
  const b = BADGES[key];
  if (b) return badge(...b);
  return `<path d="M12 9 L5 16 L12 23 M20 9 L27 16 L20 23" ${stroke("#f76fb9", 2.6)}/>`;
}

// A pixel heart, 7×6 cells, with a 1-cell ink outline.
const HEART_ROWS = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
function pixelHeart(cx: number, cy: number, cell: number): string {
  const x0 = cx - 3.5 * cell;
  const y0 = cy - 3 * cell;
  const ink: string[] = [];
  const fill: string[] = [];
  HEART_ROWS.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== "X") return;
      const x = x0 + i * cell;
      const y = y0 + j * cell;
      ink.push(`M${n(x - cell * 0.6)},${n(y - cell * 0.6)}h${n(cell * 2.2)}v${n(cell * 2.2)}h${n(-cell * 2.2)}Z`);
      fill.push(`M${n(x)},${n(y)}h${cell}v${cell}h${-cell}Z`);
    })
  );
  return (
    `<g class="beat"><path d="${ink.join("")}" fill="${SCREEN_INK}"/><path d="${fill.join("")}" fill="#ff6fae"/>` +
    `<path d="M${n(x0 + cell)},${n(y0 + cell)}h${cell}v${cell}h${-cell}Z" fill="#ffd1e8"/></g>`
  );
}

// ---------------------------------------------------------------------------------------------
// Cards. Each block fills itself with the page colour; a card's x depends on where the block sits
// in its row, so that the outer cards keep EDGE from the slab's edge and GAP from each other.
function cardSpan(id: BlockId, w: number): [number, number] {
  const row = ROWS.find((r) => r.includes(id)) ?? [id];
  const i = row.indexOf(id);
  const k = row.length;
  const cw = (FULL - 2 * EDGE - (k - 1) * GAP) / k;
  return [EDGE + i * (cw + GAP) - i * w, cw];
}

const page = (p: Palette, w: number, h: number) => `<rect width="${w}" height="${h}" fill="${p.bg}"/>`;

function card(p: Palette, x: number, y: number, w: number, h: number, r = 16): string {
  return (
    `<linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.card[0]}"/><stop offset="1" stop-color="${p.card[1]}"/></linearGradient>` +
    `<rect x="${n(x + 1.25)}" y="${n(y + 1.25)}" width="${n(w - 2.5)}" height="${n(h - 2.5)}" rx="${r}" fill="url(#cg)" stroke="${p.cardLine}" stroke-width="2.5"/>`
  );
}

// Clips content to a rectangle. Text widths are only estimated, so a viewer with a wider font
// would otherwise see long words spill out of their card.
const clip = (x: number, y: number, w: number, h: number, body: string) =>
  `<clipPath id="in"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/></clipPath><g clip-path="url(#in)">${body}</g>`;

function bar(p: Palette, x: number, y: number, w: number, h: number, pct: number, color: string): string {
  const fill = n(Math.max(h, (w * Math.max(0, Math.min(100, pct))) / 100));
  return (
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${h}" rx="${h / 2}" fill="${p.track}"/>` +
    `<rect x="${n(x)}" y="${n(y)}" width="${fill}" height="${h}" rx="${h / 2}" fill="${color}"><animate attributeName="width" from="${h}" to="${fill}" dur="1s"/></rect>`
  );
}

function statCard(p: Palette, id: BlockId, w: number, ico: string, label: string, caption: string, pct: number, color: string): string {
  const [x, cw] = cardSpan(id, w);
  const y = 14;
  const iw = cw - 48;
  return (
    page(p, w, BLOCKS[id].h) +
    card(p, x, y, cw, 113) +
    icon(ico, x + 41, y + 30, 34) +
    clip(x + 12, y + 6, cw - 24, 101,
      `<text x="${n(x + 72)}" y="${y + 37}" font-size="20" letter-spacing="1">${esc(fit(label, cw - 96, 20, 0.66))}</text>` +
      `<text x="${n(x + 24)}" y="${y + 95}" font-size="17" style="fill:${p.sub}">${esc(fit(caption, iw, 17))}</text>`) +
    bar(p, x + 24, y + 54, iw, 16, pct, color)
  );
}

// A large card with an icon and a title over a divider.
function panel(p: Palette, id: BlockId, w: number, ico: string, title: string): { x: number; cw: number; head: string } {
  const [x, cw] = cardSpan(id, w);
  const head =
    page(p, w, BLOCKS[id].h) +
    card(p, x, 12, cw, 318) +
    icon(ico, x + 42, 12 + 27, 30) +
    `<text x="${n(x + 77)}" y="${12 + 33}" font-size="17" letter-spacing="1.5">${esc(title)}</text>` +
    `<path d="M${n(x + 2.5)},${12 + 51} H${n(x + cw - 2.5)}" stroke="${p.sep}" stroke-width="2"/>`;
  return { x, cw, head };
}

// A full-width bar, like the header and footer.
const strip = (p: Palette, w: number, y: number, h: number) =>
  `<rect x="${EDGE + 1.5}" y="${y + 1.5}" width="${w - 2 * EDGE - 3}" height="${h - 3}" rx="${(h - 3) / 2}" fill="${p.bar}" stroke="${p.barLine}" stroke-width="3"/>`;

// ---------------------------------------------------------------------------------------------
const DAY = 24 * 60 * 60 * 1000;
// How old the GitHub account is, in the largest whole unit.
function age(createdAt: number): string {
  const days = Math.max(0, Math.floor((Date.now() - createdAt) / DAY));
  const [k, unit] = days >= 365 ? [Math.floor(days / 365.25), "YR"] : days >= 30 ? [Math.floor(days / 30.4), "MO"] : [days, "DAY"];
  return `${k} ${unit}${k === 1 ? "" : "S"}`;
}
// Weeks in a row with any activity, counting back from the latest one.
function streak(weeks: number[]): number {
  let k = 0;
  for (let i = weeks.length - 1; i >= 0 && weeks[i] > 0; i--) k++;
  return k;
}

// The three vitals under the screen: a coloured capsule in a lavender rim with an ink outline.
const PILL_H = 70;
const PILL_TEXT = { size: 20, ls: 1 };
const pillWidth = (label: string) => 91 + textW(label, PILL_TEXT.size, PILL_TEXT.ls) + 37;
function pill(x: number, y: number, label: string, ico: string, fill: string, text: string): string {
  const w = pillWidth(label);
  const h = PILL_H;
  return (
    `<rect x="${n(x + 1.5)}" y="${y + 1.5}" width="${n(w - 3)}" height="${h - 3}" rx="${(h - 3) / 2}" fill="#c4a6ec" stroke="#2d1954" stroke-width="3"/>` +
    `<rect x="${n(x + 8)}" y="${y + 8}" width="${n(w - 16)}" height="${h - 16}" rx="${(h - 16) / 2}" fill="${fill}" stroke="#2d1954" stroke-width="2"/>` +
    icon(ico, x + 54, y + h / 2, 32) +
    `<text x="${n(x + 91)}" y="${y + h / 2 + 7}" font-size="${PILL_TEXT.size}" letter-spacing="${PILL_TEXT.ls}" style="fill:${text}">${esc(label)}</text>`
  );
}

// Where the console image goes in the device block, and its screen in block coordinates.
const DEV_W = 952;
const DEV_K = DEV_W / DEVICE.w;
const DEV_X = (FULL - DEV_W) / 2;
const DEV_Y = 4;
const SCR = {
  x: DEV_X + DEVICE.screen.x * DEV_K,
  y: DEV_Y + DEVICE.screen.y * DEV_K,
  w: DEVICE.screen.w * DEV_K,
  h: DEVICE.screen.h * DEV_K,
  r: DEVICE.screen.r * DEV_K,
};
const GROUND = DEV_Y + DEVICE.ground * DEV_K;
// How far each pet's drawing reaches up and down in its 200×200 box (antennas, feet, spikes).
// The pet is scaled to fit between the news ribbon and the grass, and stands on the grass.
const PET_SPAN: Record<string, [number, number]> = {
  BLOB: [10, 180],
  GHOST: [10, 180],
  CHICK: [-4, 198],
  CACTUS: [-10, 200],
  DINO: [-10, 190],
  ROBOT: [-7, 216],
  MUSHROOM: [4, 196],
  STAR: [-10, 210],
};

const sparkle = (cx: number, cy: number, r: number, cls: string) =>
  `<path class="tw ${cls}" d="${sparklePath(cx, cy, r)}" fill="#ffe066" stroke="${SCREEN_INK}" stroke-width="2" stroke-linejoin="round"/>`;

function screen(d: Profile, o: Options): string {
  const m = mood(d);
  const cx = SCR.x + SCR.w / 2;
  const out: string[] = [];

  const unit = d.weeksUnit === "contributions" ? "CONTRIBS" : "PUSHES";
  const top = `${d.weeks.length} WEEKS · ${total(d)} ${unit} · ★ ${d.followers} FANS`;
  out.push(`<text x="${n(cx)}" y="${n(SCR.y + 38)}" text-anchor="middle" font-size="21" letter-spacing="1" style="fill:${SCREEN_INK}">${esc(fit(top, SCR.w - 40, 21, 0.66))}</text>`);

  // This week's news on a yellow ribbon between two pixel hearts.
  const lastWeek = d.weeks.at(-1) ?? 0;
  const news = lastWeek > 0 ? `+${lastWeek} THIS WEEK · HAPPIER!` : "QUIET WEEK · FEED ME CODE";
  const nw = textW(news, 20, 1) + 44;
  const by = SCR.y + 56;
  out.push(`<rect x="${n(cx - nw / 2 - 46)}" y="${n(by - 3)}" width="${n(nw + 92)}" height="42" rx="21" fill="#effbd8" opacity=".75"/>`);
  out.push(`<rect x="${n(cx - nw / 2)}" y="${n(by)}" width="${n(nw)}" height="36" rx="18" fill="#fbe9a4"/>`);
  out.push(`<text x="${n(cx)}" y="${n(by + 25)}" text-anchor="middle" font-size="20" letter-spacing="1" style="fill:${SCREEN_INK}">${esc(news)}</text>`);
  out.push(pixelHeart(cx - nw / 2 - 24, by + 18, 3) + pixelHeart(cx + nw / 2 + 24, by + 18, 3));

  // The pet stands on the grass line, with a shadow that shrinks as it bounces.
  const [spanTop, spanBottom] = PET_SPAN[o.pet] ?? PET_SPAN.BLOB;
  const room = GROUND + 4 - (by + 50) - 12; // below the ribbon, leaving space for the bounce
  const scale = Math.min(0.92, room / (spanBottom - spanTop));
  const petW = 200 * scale;
  const petY = GROUND + 4 - spanBottom * scale;
  out.push(`<ellipse class="shadow" cx="${n(cx)}" cy="${n(GROUND + 7)}" rx="${n(petW * 0.42)}" ry="7" fill="#566079"/>`);
  out.push(
    `<g transform="translate(${n(cx - petW / 2)} ${n(petY)}) scale(${n(scale)})"><g class="pet">${PET_SHAPES[o.pet] ?? PET_SHAPES.BLOB}${face(m, o.pet)}</g></g>`
  );
  if (m > 0) {
    const sx = petW / 2 + 40;
    out.push(
      sparkle(cx - sx, petY + 18, 11, "") +
        sparkle(cx + sx, petY + 24, 11, "tw2") +
        sparkle(cx - sx - 4, petY + 90, 5, "tw3") +
        sparkle(cx + sx + 14, petY + 74, 4, "tw2")
    );
    // Little motion marks either side, like the pet is wiggling.
    const mx = petW / 2 + 32;
    const my = GROUND - 30;
    out.push(
      `<g class="wig"><path d="M${n(cx - mx)},${n(my - 10)} q-7,10 0,20 M${n(cx - mx + 8)},${n(my - 10)} q-7,10 0,20" ${stroke(SCREEN_INK, 3)}/>` +
        `<path d="M${n(cx + mx)},${n(my - 14)} q7,10 0,20 M${n(cx + mx - 8)},${n(my - 14)} q7,10 0,20" ${stroke(SCREEN_INK, 3)}/></g>`
    );
  } else {
    out.push(`<text class="tw" x="${n(cx + petW / 2 + 8)}" y="${n(petY + 30)}" font-size="26" style="font-weight:700;fill:${SCREEN_INK}">z<tspan font-size="18" dy="-12">z</tspan></text>`);
  }

  // What the pet says, typed out at the bottom with a blinking cursor.
  const tx = SCR.x + 52;
  const lines = wrap(LINES[m], SCR.w - 104, 20, 2, 0.62);
  lines.forEach((line, i) =>
    out.push(`<text x="${n(tx)}" y="${n(SCR.y + SCR.h - 52 + 27 * (i + 2 - lines.length))}" font-size="20" style="fill:${SCREEN_INK}">${esc(line)}</text>`)
  );
  const last = lines.at(-1) ?? "";
  out.push(`<rect class="blink" x="${n(tx + textW(last, 20) + 3)}" y="${n(SCR.y + SCR.h - 52 + 27 - 18)}" width="11" height="21" fill="${SCREEN_INK}"/>`);

  return (
    `<clipPath id="scr"><rect x="${n(SCR.x)}" y="${n(SCR.y)}" width="${n(SCR.w)}" height="${n(SCR.h)}" rx="${n(SCR.r)}"/></clipPath>` +
    `<g clip-path="url(#scr)">${out.join("")}</g>`
  );
}

const SWATCH = ["#f772b8", "#ae76e1", "#34bee2", "#fece46", "#76cd98"];
const SQUARES = ["#f673b9", "#ba82ef", "#3dc7e3", "#fcce47", "#e2e8bc"];

const RENDER: Record<BlockId, (d: Profile, o: Options, p: Palette, w: number, h: number) => string> = {
  header(d, o, p, w, h) {
    const prefix = (splitLogin(d.login)[0] ?? d.login).toUpperCase().slice(0, 10);
    const m = mood(d);
    const status = MOODS[m];
    const sx = w - EDGE - 40 - textW(status, 20, 1);
    return (
      `<path d="${roundRect(0, 0, w, h, [16, 16, 0, 0])}" fill="${p.bg}"/>` +
      strip(p, w, 12, 58) +
      icon(ICONS.sparkle, EDGE + 48, 41, 30) +
      `<text x="${EDGE + 78}" y="${41 + 7}" font-size="20" letter-spacing="1">${esc(fit(`${prefix}-AGOTCHI · ${o.pet}`, sx - EDGE - 120, 20, 0.66))}</text>` +
      `<circle class="blink" cx="${n(sx - 25)}" cy="41" r="8" fill="${MOOD_COLOR[m]}"/>` +
      `<text x="${n(sx)}" y="${41 + 7}" font-size="20" letter-spacing="1" style="fill:${MOOD_COLOR[m]}">${status}</text>`
    );
  },

  device(d, o, p, w, h) {
    const out: string[] = [page(p, w, h)];
    out.push(`<image x="${DEV_X}" y="${DEV_Y}" width="${DEV_W}" height="${n(DEVICE.h * DEV_K)}" href="${DEVICE.href}"/>`);
    out.push(screen(d, o));

    // The three buttons under the screen read out the pet's vitals: numbers shown nowhere else.
    const pills: [string, string, string, string][] = [
      [`AGE · ${age(d.createdAt)}`, ICONS.calendar("#2d1954"), "#4c3182", "#ffffff"],
      [`STREAK · ${streak(d.weeks)} WK`, ICONS.bolt("#2b2140"), "#fcd77f", "#2b2140"],
      [`BEST · ${Math.max(0, ...d.weeks)}/WK`, ICONS.trophy("#102a33"), "#38d6df", "#102a33"],
    ];
    const gap = 26;
    const py = DEV_Y + DEVICE.h * DEV_K - 10;
    let px = (w - pills.reduce((a, [l]) => a + pillWidth(l), 0) - gap * (pills.length - 1)) / 2;
    for (const [label, ico, fill, text] of pills) {
      out.push(pill(px, py, label, ico, fill, text));
      px += pillWidth(label) + gap;
    }
    return out.join("");
  },

  food(d, _o, p, w) {
    const top = d.languages[0];
    return top
      ? statCard(p, "food", w, ICONS.burger, `FOOD · ${Math.round(top.share * 100)}%`, top.name.toLowerCase(), top.share * 100, "#f778bb")
      : statCard(p, "food", w, ICONS.burger, "FOOD · 0%", "no languages yet", 0, "#f778bb");
  },
  fun(d, _o, p, w) {
    return statCard(p, "fun", w, ICONS.gamepad, `FUN · ${total(d)}`, d.weeksUnit, total(d) / 1.4, "#b580e8");
  },
  repos(d, _o, p, w) {
    return statCard(p, "repos", w, ICONS.cube("#9b7fd0", "#efe8ff"), `REPOS · ${d.publicRepos}`, "public", d.publicRepos * 4.5, "#62d5da");
  },
  stars(d, _o, p, w) {
    return statCard(p, "stars", w, ICONS.star, `STARS · ${d.stars}`, "earned", d.stars * 2, "#fbd269");
  },

  diet(d, _o, p, w) {
    const { x, cw, head } = panel(p, "diet", w, ICONS.apple, "DIET · LANGUAGES");
    const bx = x + 78;
    const bw = cw - 78 - 89;
    const out: string[] = [];
    if (d.languages.length === 0) out.push(`<text x="${x + 26}" y="110" font-size="19">Nothing eaten yet. Push some code!</text>`);
    d.languages.slice(0, 5).forEach((l, i) => {
      const y = 12 + 76 + i * 47.5; // middle of the name
      out.push(icon(langIcon(l.name), x + 42, y + 11, 32));
      out.push(`<text x="${n(bx)}" y="${n(y + 7)}" font-size="19" letter-spacing="1">${esc(fit(l.name.toUpperCase(), bw, 19, 0.66))}</text>`);
      out.push(`<text x="${n(x + cw - 24)}" y="${n(y + 20)}" text-anchor="end" font-size="19">${Math.round(l.share * 100)}%</text>`);
      out.push(bar(p, bx, y + 16, bw, 10, l.share * 100, SWATCH[i % SWATCH.length]));
    });
    return head + clip(x + 6, 66, cw - 12, 260, out.join(""));
  },

  toys(d, _o, p, w) {
    const { x, cw, head } = panel(p, "toys", w, ICONS.cube("none", p.icon), "TOY BOX · REPOS");
    const tx = x + 66;
    const tw = cw - 66 - 70;
    const out: string[] = [];
    if (d.repos.length === 0) out.push(`<text x="${x + 26}" y="110" font-size="19">The toy box is empty.</text>`);
    d.repos.slice(0, 5).forEach((r, i) => {
      const y = 12 + 69 + i * 48.5; // middle of the name
      out.push(`<rect x="${x + 27}" y="${n(y - 2)}" width="16" height="16" rx="2" fill="${SQUARES[i % SQUARES.length]}"/>`);
      out.push(`<text x="${n(tx)}" y="${n(y + 7)}" font-size="20">${esc(fit(r.name, tw, 20))}</text>`);
      out.push(`<text x="${n(tx)}" y="${n(y + 27)}" font-size="16" style="fill:${p.muted}">${esc(fit(r.description || "no description yet", tw, 16))}</text>`);
      out.push(icon(ICONS.link(p.sub), x + cw - 38, y + 6, 24));
    });
    return head + clip(x + 6, 66, cw - 12, 260, out.join(""));
  },

  footer(_d, o, p, w, h) {
    const y = 12;
    const mid = y + 31;
    const tag = o.tagline;
    const tagEnd = w - EDGE - 74;
    const tagStart = tagEnd - textW(tag, 20, 1);
    const dashEnd = Math.min(EDGE + 585, tagStart - 30);
    return (
      `<path d="${roundRect(0, 0, w, h, [0, 0, 16, 16])}" fill="${p.bg}"/>` +
      strip(p, w, y, 62) +
      icon(ICONS.github(p.icon), EDGE + 48, mid, 30) +
      `<text x="${EDGE + 83}" y="${mid + 7}" font-size="21">GitHub</text>` +
      (dashEnd > EDGE + 380
        ? `<path class="tw" d="${sparklePath(EDGE + 307, mid, 4)}" fill="#f76fb9"/>` +
          `<path class="tw tw2" d="${sparklePath(EDGE + 336, mid, 8)}" fill="#f76fb9"/>` +
          `<path d="M${EDGE + 363},${mid} H${n(dashEnd)}" stroke="#81699d" stroke-width="2" stroke-dasharray="7 6"/>`
        : "") +
      `<text x="${n(tagEnd)}" y="${mid + 7}" text-anchor="end" font-size="20" letter-spacing="1">${esc(fit(tag, tagEnd - EDGE - 200, 20, 0.66))}</text>` +
      icon(ICONS.heart, w - EDGE - 46, mid, 30)
    );
  },
};

const ROWS: BlockId[][] = [["header"], ["device"], ["food", "fun", "repos", "stars"], ["diet", "toys"], ["footer"]];

export const tamagotchi: Theme = {
  name: "Tamagotchi",
  description: "A pixel pet on a handheld console, whose mood follows your contributions. Pick one of eight pets; it bounces, blinks and sparkles.",
  tags: ["Animated", "Playful", "8 pets"],
  width: FULL,
  blocks: BLOCKS,
  rows: ROWS,
  options: [
    { id: "pet", label: "Pet", default: "BLOB", blocks: ["header", "device"], choices: PETS },
    { id: "tagline", label: "Footer tagline", default: "CARE FOR YOUR PROJECTS", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PAL[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return svgDoc(w, h, css(p) + RENDER[id as BlockId](d, o, p, w, h));
  },
};
