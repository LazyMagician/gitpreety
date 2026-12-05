import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, roundRect, splitLogin, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// A virtual pet that lives on your contributions: the more you ship, the happier it gets.
// The mockup's buttons can't be clicked in a README, so the pet is picked in the builder.

const FULL = 820;
const M = 6;

const BLOCKS = {
  header: { w: FULL, h: 64, label: "Header" },
  device: { w: FULL, h: 560, label: "Pet device" },
  food: { w: FULL / 4, h: 104, label: "Food · top language" },
  fun: { w: FULL / 4, h: 104, label: "Fun · contributions" },
  repos: { w: FULL / 4, h: 104, label: "Repos" },
  stars: { w: FULL / 4, h: 104, label: "Stars" },
  diet: { w: FULL / 2, h: 290, label: "Diet · languages" },
  toys: { w: FULL / 2, h: 290, label: "Toy box · repositories" },
  footer: { w: FULL, h: 44, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

const PETS = ["BLOB", "CHICK", "GHOST", "CACTUS", "DINO", "ROBOT", "MUSHROOM", "STAR"];

// Web fonts can't load inside a README image; these are the closest common fallbacks.
const PIXEL = "'VT323','Courier New',monospace";
const PRESS = "'Press Start 2P','Courier New',monospace";

const INK = "#3a2a4f";

type Palette = { bg: string; text: string; title: string; card: string; track: string };
const PAL: Record<Mode, Palette> = {
  light: { bg: "#e9e4f0", text: "#2b2140", title: "#6a3fa0", card: "#ffffff", track: "#e9e4f0" },
  dark: { bg: "#231b33", text: "#e9e4f0", title: "#c9a8ff", card: "#2f2546", track: "#3e3358" },
};

const css = (p: Palette) => `<style>
text{font-family:${PIXEL};fill:${p.text}}
.press{font-family:${PRESS};font-weight:700}
.blink{animation:blinkText 1s steps(1) infinite}
@keyframes blinkText{0%,49%{opacity:1}50%,100%{opacity:0}}
.pet{animation:bounce 1.6s ease-in-out infinite}
@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
.eye{transform-box:fill-box;transform-origin:center;animation:blink 4s infinite}
@keyframes blink{0%,46%,54%,100%{transform:scaleY(1)}50%{transform:scaleY(.1)}}
.heart{animation:float 2.4s ease-out infinite}
.h2{animation-delay:.8s}.h3{animation-delay:1.6s}
@keyframes float{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(-60px);opacity:0}}
.lbl{animation:lbl 4s ease-out infinite}
@keyframes lbl{0%{opacity:0;transform:translateY(12px)}10%{opacity:1;transform:translateY(0)}60%{opacity:1}75%,100%{opacity:0;transform:translateY(-10px)}}
</style>`;

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
// 0 sleepy, 1 content, 2 ecstatic, from contributions over the last 26 weeks.
const mood = (d: Profile) => (total(d) >= 80 ? 2 : total(d) >= 40 ? 1 : 0);
const MOODS = ["SLEEPY", "CONTENT", "ECSTATIC"];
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

const pillWidth = (label: string) => label.length * 12.5 + 34;

function pill(cx: number, y: number, label: string, fill: string, text: string): string {
  const w = pillWidth(label);
  return (
    `<rect x="${n(cx - w / 2)}" y="${y}" width="${n(w)}" height="48" rx="24" fill="${fill}" stroke="${INK}" stroke-width="4"/>` +
    `<text x="${n(cx)}" y="${y + 31}" text-anchor="middle" font-size="20" style="fill:${text}">${esc(label)}</text>`
  );
}

// The pet's colours, reused for language bars and repo markers.
const SWATCH = ["#ff4f9a", "#6a3fa0", "#05b5c4", "#ffb300", "#7bd389"];

// Clips content to the inside of a card (12px in from its edge). Text widths are only estimated,
// so a viewer with a wider font would otherwise see long words spill out of the card.
function inside(w: number, h: number, body: string): string {
  return (
    `<clipPath id="in"><rect x="${M + 12}" y="${M + 6}" width="${n(w - 2 * M - 24)}" height="${n(h - 2 * M - 12)}"/></clipPath>` +
    `<g clip-path="url(#in)">${body}</g>`
  );
}

// A white card with a pixel-font title, for the larger panels.
function panel(p: Palette, w: number, h: number, title: string): string {
  return (
    `<rect x="${M + 4}" y="${M + 4}" width="${n(w - 2 * M - 8)}" height="${h - 2 * M - 8}" rx="12" fill="${p.card}" stroke="${INK}" stroke-width="3"/>` +
    `<text x="${M + 22}" y="${M + 38}" font-size="13" class="press" style="fill:${p.title}">${esc(title)}</text>`
  );
}

function statCard(p: Palette, w: number, label: string, caption: string, pct: number, color: string): string {
  const x = M + 4;
  const iw = w - 2 * x;
  const tw = iw - 24;
  const fill = n((tw * Math.max(2, Math.min(100, pct))) / 100);
  return (
    `<rect x="${x}" y="${M + 4}" width="${n(iw)}" height="${104 - 2 * M - 8}" rx="10" fill="${p.card}" stroke="${INK}" stroke-width="3"/>` +
    inside(w, 104, `<text x="${x + 12}" y="${M + 34}" font-size="21">${esc(fit(label, tw, 21))}</text>`) +
    `<rect x="${x + 12}" y="${M + 48}" width="${n(tw)}" height="14" fill="${p.track}" stroke="${INK}" stroke-width="2"/>` +
    `<rect x="${x + 13}" y="${M + 49}" width="${fill}" height="12" fill="${color}"><animate attributeName="width" from="0" to="${fill}" dur="1s"/></rect>` +
    inside(w, 104, `<text x="${x + 12}" y="${M + 80}" font-size="16" opacity="0.75">${esc(fit(caption, tw, 16))}</text>`)
  );
}

const RENDER: Record<BlockId, (d: Profile, o: Options, p: Palette, w: number, h: number) => string> = {
  header(d, o, p, w, h) {
    const prefix = (splitLogin(d.login)[0] ?? d.login).toUpperCase().slice(0, 10);
    return (
      `<rect x="${M}" y="${M}" width="${w - 2 * M}" height="${h - 2 * M}" rx="12" fill="${p.bg}"/>` +
      `<text x="${M + 18}" y="${h / 2 + 7}" font-size="17" class="press" style="fill:${p.title}">${esc(fit(`${prefix}-AGOTCHI · ${o.pet}`, w - 260, 17, 0.95))}</text>` +
      `<text x="${w - M - 18}" y="${h / 2 + 8}" text-anchor="end" font-size="26" class="blink" style="fill:#c2185b">● ${MOODS[mood(d)]}</text>`
    );
  },

  device(d, o, _p, w) {
    const m = mood(d);
    const out: string[] = [];
    // The egg-shaped shell, with a darker band along the bottom edge.
    const ex = (w - 680) / 2;
    out.push(`<path d="${roundRect(ex, 10, 680, 540, [90, 90, 40, 40])}" fill="#8e76b8"/>`);
    out.push(`<path d="${roundRect(ex, 10, 680, 532, [90, 90, 40, 40])}" fill="#b7a5d6"/>`);

    // The screen.
    const sx = (w - 520) / 2;
    const sy = 38;
    out.push(`<rect x="${sx + 4}" y="${sy + 4}" width="512" height="392" rx="14" fill="#c8f2c2" stroke="${INK}" stroke-width="8"/>`);
    out.push(`<svg x="${sx + 8}" y="${sy + 8}" width="504" height="384" overflow="hidden"><g transform="translate(-8 -8)">`);
    out.push(`<text x="18" y="34" font-size="20" style="fill:#2b4a2b">${d.weeks.length} WEEKS · ${total(d)} ${d.weeksUnit === "contributions" ? "CONTRIBS" : "PUSHES"}</text>`);
    out.push(`<text x="502" y="34" text-anchor="end" font-size="20" style="fill:#2b4a2b">★ ${d.followers} FANS</text>`);

    const lastWeek = d.weeks.at(-1) ?? 0;
    if (lastWeek > 0)
      out.push(`<text class="lbl" x="260" y="64" text-anchor="middle" font-size="24" style="fill:#c2185b">+${lastWeek} THIS WEEK · HAPPIER!</text>`);

    out.push(`<g transform="translate(160 86)"><g class="pet">${PET_SHAPES[o.pet] ?? PET_SHAPES.BLOB}${face(m, o.pet)}</g></g>`);

    if (m > 0)
      out.push(
        `<text class="heart" x="150" y="112" font-size="34" style="fill:#e91e63">♥</text>` +
          `<text class="heart h2" x="330" y="122" font-size="34" style="fill:#e91e63">♥</text>` +
          `<text class="heart h3" x="250" y="102" font-size="34" style="fill:#e91e63">♥</text>`
      );

    wrap(LINES[m], 480, 22, 2, 0.5).forEach((line, i, all) =>
      out.push(`<text x="18" y="${388 - (all.length - 1 - i) * 22}" font-size="22" style="fill:#2b4a2b">${esc(line)}</text>`)
    );
    out.push(`</g></svg>`);

    // The three buttons under the screen read out the pet's vitals: numbers shown nowhere else.
    const by = sy + 400 + 22;
    const pills: [string, string, string][] = [
      [`AGE · ${age(d.createdAt)}`, "#6a3fa0", "#ffffff"],
      [`STREAK · ${streak(d.weeks)} WK`, "#ffe066", "#2b2140"],
      [`BEST · ${Math.max(0, ...d.weeks)}/WK`, "#05d9e8", "#2b2140"],
    ];
    const gap = 20;
    let px = (w - pills.reduce((a, [l]) => a + pillWidth(l), 0) - gap * (pills.length - 1)) / 2;
    for (const [label, fill, text] of pills) {
      out.push(pill(px + pillWidth(label) / 2, by, label, fill, text));
      px += pillWidth(label) + gap;
    }
    return out.join("");
  },

  food(d, _o, p, w) {
    const top = d.languages[0];
    return top
      ? statCard(p, w, `FOOD · ${Math.round(top.share * 100)}%`, top.name.toLowerCase(), top.share * 100, "#ff4f9a")
      : statCard(p, w, "FOOD · 0%", "no languages yet", 0, "#ff4f9a");
  },
  fun(d, _o, p, w) {
    return statCard(p, w, `FUN · ${total(d)}`, d.weeksUnit, total(d) / 1.5, "#6a3fa0");
  },
  repos(d, _o, p, w) {
    return statCard(p, w, `REPOS · ${d.publicRepos}`, "public", d.publicRepos * 5, "#05b5c4");
  },
  stars(d, _o, p, w) {
    return statCard(p, w, `STARS · ${d.stars}`, "earned", Math.max(4, d.stars * 10), "#ffb300");
  },

  diet(d, _o, p, w, h) {
    const x = M + 22;
    const iw = w - 2 * x;
    const head = panel(p, w, h, "DIET · LANGUAGES");
    const out: string[] = [];
    if (d.languages.length === 0) out.push(`<text x="${x}" y="${M + 80}" font-size="22">Nothing eaten yet. Push some code!</text>`);
    d.languages.slice(0, 5).forEach((l, i) => {
      const y = M + 72 + i * 42;
      const fill = n(Math.max(4, (iw * l.share)));
      out.push(`<text x="${x}" y="${y}" font-size="21">${esc(fit(l.name.toUpperCase(), iw - 60, 21))}</text>`);
      out.push(`<text x="${x + iw}" y="${y}" text-anchor="end" font-size="21">${Math.round(l.share * 100)}%</text>`);
      out.push(`<rect x="${x}" y="${y + 6}" width="${n(iw)}" height="12" fill="${p.track}" stroke="${INK}" stroke-width="2"/>`);
      out.push(
        `<rect x="${x + 1}" y="${y + 7}" width="${fill}" height="10" fill="${SWATCH[i % SWATCH.length]}">` +
          `<animate attributeName="width" from="0" to="${fill}" dur="1s"/></rect>`
      );
    });
    return head + inside(w, h, out.join(""));
  },

  toys(d, _o, p, w, h) {
    const x = M + 22;
    const iw = w - 2 * x;
    const head = panel(p, w, h, "TOY BOX · REPOS");
    const out: string[] = [];
    if (d.repos.length === 0) out.push(`<text x="${x}" y="${M + 80}" font-size="22">The toy box is empty.</text>`);
    d.repos.slice(0, 5).forEach((r, i) => {
      const y = M + 72 + i * 42;
      out.push(`<rect x="${x}" y="${y - 13}" width="12" height="12" fill="${SWATCH[i % SWATCH.length]}" stroke="${INK}" stroke-width="2"/>`);
      out.push(`<text x="${x + 20}" y="${y}" font-size="21">${esc(fit(r.name, iw - 20, 21))}</text>`);
      out.push(`<text x="${x + 20}" y="${y + 17}" font-size="16" opacity="0.7">${esc(fit(r.description || "no description yet", iw - 20, 16))}</text>`);
    });
    return head + inside(w, h, out.join(""));
  },

  footer(_d, o, p, w, h) {
    return (
      `<rect x="${M}" y="${M}" width="${w - 2 * M}" height="${h - 2 * M}" rx="10" fill="${p.bg}"/>` +
      `<text x="${M + 16}" y="${h / 2 + 7}" font-size="22">GitHub</text>` +
      `<text x="${w - M - 16}" y="${h / 2 + 7}" text-anchor="end" font-size="22">${esc(o.tagline)}</text>`
    );
  },
};

export const tamagotchi: Theme = {
  name: "Tamagotchi",
  description: "A pixel pet whose mood follows your contributions. Pick one of eight pets; it bounces, blinks and floats hearts.",
  tags: ["Animated", "Playful", "8 pets"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["device"], ["food", "fun", "repos", "stars"], ["diet", "toys"], ["footer"]],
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
