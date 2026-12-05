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

// Shapes in a 200×200 box, from the mockup.
const PET_SHAPES: Record<string, string> = {
  BLOB: box(0, 10, 200, 170, [100, 100, 80, 80], "#ffb3d9", 6),
  CHICK: disc(100, 100, 90, "#ffe066", 6) + box(86, 104, 28, 16, [0, 0, 16, 16], "#ff8a00", 4),
  GHOST: box(10, 10, 180, 170, [90, 90, 20, 20], "#b8f2ea", 6),
  CACTUS:
    box(40, 0, 120, 190, [60, 60, 16, 16], "#7bd389", 6) +
    box(18, 80, 40, 22, 12, "#7bd389", 5) +
    box(142, 60, 40, 22, 12, "#7bd389", 5),
  DINO:
    box(40, 12, 24, 34, [12, 12, 0, 0], "#9be564", 5) +
    box(88, 4, 24, 40, [12, 12, 0, 0], "#9be564", 5) +
    box(136, 14, 24, 34, [12, 12, 0, 0], "#9be564", 5) +
    box(14, 40, 172, 156, [70, 70, 30, 30], "#9be564", 6),
  ROBOT:
    `<rect x="94" y="0" width="12" height="22" fill="${INK}"/>` +
    disc(100, 4, 12, "#ff4f9a", 4) +
    box(20, 20, 160, 166, 18, "#c9d6e3", 6),
  MUSHROOM:
    box(50, 100, 100, 96, [20, 20, 30, 30], "#fff3d6", 6) +
    box(0, 4, 200, 112, [100, 100, 30, 30], "#ff6b6b", 6) +
    `<circle cx="38" cy="34" r="12" fill="#fff"/><circle cx="159" cy="45" r="9" fill="#fff"/>`,
  STAR: `<g transform="rotate(45 100 100)">${box(22, 22, 156, 156, 44, "#ffd23f", 6)}</g>`,
};

function face(m: number): string {
  const eyeH = m === 0 ? 8 : m === 1 ? 22 : 28;
  const eye = (x: number) => `<rect class="eye" x="${x}" y="62" width="18" height="${eyeH}" rx="${Math.min(9, eyeH / 2)}" fill="${INK}"/>`;
  const mouth =
    m === 0
      ? `<rect x="78" y="116" width="44" height="4" rx="2" fill="${INK}"/>`
      : m === 1
        ? `<path d="M83,113 Q100,128 117,113" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
        : `<path d="${roundRect(74, 106, 52, 22, [0, 0, 26, 26])}" fill="${INK}"/>`;
  return eye(66) + eye(116) + mouth;
}

function pill(cx: number, y: number, label: string, fill: string, text: string): string {
  const w = label.length * 12.5 + 34;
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

    out.push(`<g transform="translate(160 86)"><g class="pet">${PET_SHAPES[o.pet] ?? PET_SHAPES.BLOB}${face(m)}</g></g>`);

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

    // The buttons under the screen (for show: a README image can't be clicked).
    const by = sy + 400 + 22;
    out.push(pill(w / 2 - 190, by, "A · NEW REPO", "#6a3fa0", "#ffffff"));
    out.push(pill(w / 2, by, "B · COMMIT", "#ffe066", "#2b2140"));
    out.push(pill(w / 2 + 196, by, "C · CONTRIBUTE", "#05d9e8", "#2b2140"));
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
