import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { charsFor, esc, fit, n, splitLogin, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// A toy-brick workshop: weekly contributions stacked as brick towers, a brick production line,
// "tech blocks" for languages, repository builds and chunky stat tiles. Clean white cards in
// light mode, graphite cards in dark mode, with primary-coloured bricks in both.

const FULL = 820;
const M = 7; // transparent margin around each card
const PAD = 16;
const L = M + PAD; // left edge of a full-width card's content

const BLOCKS = {
  header: { w: FULL, h: 104, label: "Header" },
  activity: { w: FULL / 2, h: 300, label: "Contribution towers" },
  overview: { w: FULL / 2, h: 300, label: "Overview & tech blocks" },
  repos: { w: FULL, h: 196, label: "Repository builds" },
  stats: { w: FULL, h: 112, label: "Stat tiles" },
  factory: { w: FULL, h: 326, label: "Brick production line" },
  footer: { w: FULL, h: 56, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

// Brick colours, the same in both modes.
const BR = { y: "#ffc61a", r: "#e5241b", b: "#1f6fd6", g: "#21a35b", p: "#8b5cf6", o: "#ff8a1a", grey: "#9aa1ad" };
const LANG_COLORS = [BR.y, BR.b, BR.r, BR.p, BR.g];
const LEVEL_COLORS = ["", BR.y, BR.b, BR.r];

type Palette = {
  card: string; shadow: string; edge: string; inset: string; insetEdge: string;
  text: string; muted: string; empty: string; track: string; rule: string; outline: string;
  belt: string; beltEdge: string; roller: string; metal: string; metalDark: string;
  green: string; greenBg: string;
};

const PALETTES: Record<Mode, Palette> = {
  light: {
    card: "#ffffff", shadow: "#e3e6ec", edge: "#dfe2e8", inset: "#fbfbfc", insetEdge: "#e3e6ec",
    text: "#15171c", muted: "#555b68", empty: "#e8eaef", track: "#e6e8ed", rule: "#e1e4ea", outline: "#15171c",
    belt: "#3a3f4b", beltEdge: "#262a33", roller: "#e8eaef", metal: "#c6cbd4", metalDark: "#8f96a3",
    green: "#1a9f4b", greenBg: "#eefaf2",
  },
  dark: {
    card: "#1b1d23", shadow: "#0c0d10", edge: "#30333b", inset: "#22252c", insetEdge: "#363a44",
    text: "#f3f4f6", muted: "#a6abb7", empty: "#2c2f37", track: "#2e313a", rule: "#30333b", outline: "#0c0d10",
    belt: "#3b404c", beltEdge: "#14161a", roller: "#c9ced8", metal: "#7d8493", metalDark: "#4f5562",
    green: "#3ee27c", greenBg: "#13281c",
  },
};

// Web fonts can't load inside a README image; these are the closest common rounded/bold faces.
const SANS = "'Nunito','Segoe UI Variable Display','Segoe UI',-apple-system,'Helvetica Neue',Arial,sans-serif";

const css = (p: Palette) => `<style>
text{font-family:${SANS};fill:${p.text}}
.h{font-weight:800}
.b{font-weight:700}
.mut{fill:${p.muted}}
.blink{animation:blink 1.2s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0.25}}
.rise{transform-box:fill-box;transform-origin:bottom;animation:rise .7s cubic-bezier(.2,.9,.3,1.2) both}
@keyframes rise{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.drop{animation:drop 2.4s ease-in-out infinite}
@keyframes drop{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
.place{animation:place .4s cubic-bezier(.3,1.5,.5,1) both}
@keyframes place{0%{opacity:0;transform:translateY(-36px)}50%{opacity:1}100%{opacity:1;transform:translateY(0)}}
.belt{animation:belt .5s linear}
@keyframes belt{from{stroke-dashoffset:0}to{stroke-dashoffset:-16}}
.done{transform-box:fill-box;transform-origin:center;animation:done .45s cubic-bezier(.3,1.6,.5,1) both}
@keyframes done{from{opacity:0;transform:scale(.2)}to{opacity:1;transform:scale(1)}}
.grow{transform-box:fill-box;transform-origin:left;animation:grow 1.2s ease-out both}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
</style>`;

// ---- numbers ---------------------------------------------------------------------------

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const peak = (d: Profile) => Math.max(0, ...d.weeks);
const unit = (d: Profile) => (d.weeksUnit === "contributions" ? "Contributions" : "Pushes");
const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "")}K` : String(v));

function streaks(weeks: number[]): { current: number; longest: number } {
  let longest = 0, run = 0;
  for (const v of weeks) {
    run = v > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = weeks.length - 1; i >= 0 && weeks[i] > 0; i--) current++;
  return { current, longest };
}

// Weeks fall into three brick colours by how busy they were, relative to the best week.
function levels(pk: number) {
  const t1 = Math.max(1, Math.round(pk / 3));
  const t2 = Math.max(t1, Math.round((2 * pk) / 3));
  const level = (v: number) => (v <= 0 ? 0 : v <= t1 ? 1 : v <= t2 ? 2 : 3);
  const ranges: [number, number, number][] = [[1, 1, t1]];
  if (t2 > t1) ranges.push([2, t1 + 1, t2]);
  if (pk > t2) ranges.push([3, t2 + 1, pk]);
  return { level, ranges };
}

// ---- drawing helpers -------------------------------------------------------------------

// Mix a #rrggbb colour toward white (f > 0) or black (f < 0).
function shade(hex: string, f: number): string {
  const v = parseInt(hex.slice(1), 16);
  return (
    "#" +
    [v >> 16, (v >> 8) & 255, v & 255]
      .map((c) => Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f)))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

// A brick seen from the front: the body at x,y (w by h) with `studs` studs standing on top.
function brick(x: number, y: number, w: number, h: number, color: string, studs: number, outline = ""): string {
  const st = outline ? ` stroke="${outline}" stroke-width="2.2" stroke-linejoin="round"` : "";
  const studH = Math.max(2, h * 0.28);
  const sw = Math.min((w / studs) * 0.56, h * 0.9);
  const r = Math.min(3, h / 5);
  const out: string[] = [];
  for (let i = 0; i < studs; i++) {
    const cx = x + ((i + 0.5) * w) / studs;
    out.push(`<rect x="${n(cx - sw / 2)}" y="${n(y - studH)}" width="${n(sw)}" height="${n(studH + r)}" rx="${n(Math.min(2, sw / 5))}" fill="${shade(color, -0.1)}"${st}/>`);
    if (!outline) out.push(`<ellipse cx="${n(cx)}" cy="${n(y - studH + 0.5)}" rx="${n(sw / 2)}" ry="${n(Math.max(0.8, studH * 0.35))}" fill="${shade(color, 0.32)}"/>`);
  }
  out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${shade(color, -0.22)}"${st}/>`);
  out.push(`<rect x="${n(x + (outline ? 1.1 : 0))}" y="${n(y + (outline ? 1.1 : 0))}" width="${n(w - (outline ? 2.2 : 0))}" height="${n(h * 0.76)}" rx="${n(r)}" fill="${color}"/>`);
  out.push(`<rect x="${n(x + r + 1)}" y="${n(y + 2)}" width="${n(Math.max(0, w - 2 * r - 2))}" height="${n(Math.max(1, h * 0.1))}" rx="1" fill="#ffffff" opacity="0.35"/>`);
  return out.join("");
}

// A brick drawn in three-quarter view: front face, top and side, with studs on the top in rows.
function brick3d(x: number, y: number, w: number, h: number, depth: number, color: string, cols: number, rows = 2): string {
  const dy = depth * 0.62;
  const out = [
    `<polygon points="${n(x)},${n(y)} ${n(x + w)},${n(y)} ${n(x + w + depth)},${n(y - dy)} ${n(x + depth)},${n(y - dy)}" fill="${shade(color, 0.22)}"/>`,
    `<polygon points="${n(x + w)},${n(y)} ${n(x + w + depth)},${n(y - dy)} ${n(x + w + depth)},${n(y + h - dy)} ${n(x + w)},${n(y + h)}" fill="${shade(color, -0.28)}"/>`,
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${color}"/>`,
    `<rect x="${n(x)}" y="${n(y + h - 3)}" width="${n(w)}" height="3" fill="${shade(color, -0.15)}"/>`,
  ];
  const rs = Math.min(w / cols, depth) * 0.3;
  const sh = rs * 0.75;
  for (let j = rows - 1; j >= 0; j--) {
    for (let i = 0; i < cols; i++) {
      const px = x + ((i + 0.5) * w) / cols + ((j + 0.5) * depth) / rows;
      const py = y - ((j + 0.5) * dy) / rows;
      out.push(
        `<rect x="${n(px - rs)}" y="${n(py - sh)}" width="${n(2 * rs)}" height="${n(sh)}" fill="${shade(color, -0.12)}"/>` +
          `<ellipse cx="${n(px)}" cy="${n(py)}" rx="${n(rs)}" ry="${n(rs * 0.5)}" fill="${shade(color, -0.12)}"/>` +
          `<ellipse cx="${n(px)}" cy="${n(py - sh)}" rx="${n(rs)}" ry="${n(rs * 0.5)}" fill="${shade(color, 0.35)}"/>`
      );
    }
  }
  return out.join("");
}

// Line icons on a 24-unit grid.
const ICONS: Record<string, string> = {
  code: `<path d="M8 6 2 12l6 6M16 6l6 6-6 6M14 4l-4 16"/>`,
  users: `<circle cx="9" cy="7.5" r="4"/><path d="M2 21v-1.5A5.5 5.5 0 0 1 7.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21M16 3.6a4 4 0 0 1 0 7.8M22 21v-1.5a5.5 5.5 0 0 0-4-5.3"/>`,
  star: `<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>`,
  fork: `<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="12" cy="19.5" r="2.5"/><path d="M6 7.5V9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7.5M12 12v5"/>`,
  calendar: `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h1M11.5 14h1M15.5 14h1M7.5 17.5h1M11.5 17.5h1"/>`,
  folder: `<path d="M2 6.5A1.5 1.5 0 0 1 3.5 5H9l2 2.5h9.5A1.5 1.5 0 0 1 22 9v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19z"/>`,
  target: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>`,
  bolt: `<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>`,
  flame: `<path d="M12 22c4 0 7-2.7 7-6.6 0-3.5-2.3-5.6-4-7.4-.4 2-1.4 3.2-2.6 3.6.4-3.2-.9-6.6-3.9-9.6.2 3.7-1.6 5.8-3.1 7.7C4.3 11.1 5 13 5 15.4 5 19.3 8 22 12 22z"/>`,
  factory: `<path d="M2 21V10l6 4v-4l6 4V5h3l1-3h1.5l1 3H21v16z"/><path d="M6 17.5h2M11 17.5h2M16 17.5h2"/>`,
  layers: `<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/>`,
};

const icon = (name: string, x: number, y: number, size: number, color: string, width = 2.2) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n((size / 24) * 100) / 100})" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;

// Three rising bars, the "activity" mark.
const bars = (x: number, y: number, s: number) =>
  [0.45, 0.7, 1]
    .map((f, i) => `<rect x="${n(x + i * s * 0.36)}" y="${n(y + s * (1 - f))}" width="${n(s * 0.26)}" height="${n(s * f)}" rx="1.5" fill="${BR.y}"/>`)
    .join("");

const GITHUB_MARK =
  "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3";

const ghMark = (x: number, y: number, size: number, color: string) =>
  `<path transform="translate(${n(x)} ${n(y)}) scale(${n((size / 24) * 100) / 100})" d="${GITHUB_MARK}" fill="${color}"/>`;

// A white card with a soft offset shadow underneath.
const card = (x: number, y: number, w: number, h: number, p: Palette, r = 14) =>
  `<rect x="${n(x)}" y="${n(y + 2.5)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${p.shadow}"/>` +
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${p.card}" stroke="${p.edge}" stroke-width="1.2"/>`;

const inset = (x: number, y: number, w: number, h: number, p: Palette, r = 10) =>
  `<rect x="${n(x)}" y="${n(y + 2)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${p.shadow}" opacity="0.7"/>` +
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${p.inset}" stroke="${p.insetEdge}" stroke-width="1.2"/>`;

// Average glyph width in ems for the heavy rounded sans at display sizes.
const HEAVY = 0.64;
const BODY = 0.55;

type Ctx = { p: Palette; o: Options; w: number; h: number };

// ---- blocks ----------------------------------------------------------------------------

const RENDER: Record<BlockId, (d: Profile, c: Ctx) => string> = {
  header(d, { p, o, w, h }) {
    const cy = h / 2;
    const out = [card(M, M, w - 2 * M, h - 2 * M, p, 16)];

    // The big yellow brick and a divider.
    out.push(brick(L + 4, cy - 9, 58, 28, BR.y, 4, p.outline));
    out.push(`<line x1="${L + 82}" y1="${cy - 24}" x2="${L + 82}" y2="${cy + 24}" stroke="${p.text}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`);

    // LIVE pill on the right, while there has been activity this week.
    const live = d.activeThisWeek;
    const label = live ? "LIVE" : "ON BREAK";
    const pillW = live ? 78 : 112;
    const pillX = w - L - pillW;
    out.push(
      `<rect x="${pillX}" y="${cy - 17 + 2}" width="${pillW}" height="34" rx="17" fill="${p.shadow}"/>` +
        `<rect x="${pillX}" y="${cy - 17}" width="${pillW}" height="34" rx="17" fill="${p.card}" stroke="${p.edge}" stroke-width="1.4"/>` +
        `<circle cx="${pillX + 20}" cy="${cy}" r="5.5" fill="${live ? BR.r : BR.grey}"${live ? ` class="blink"` : ""}/>` +
        `<text x="${pillX + 32}" y="${cy + 5.5}" class="h" font-size="15" letter-spacing="0.5" fill="${live ? BR.r : p.muted}" style="fill:${live ? BR.r : p.muted}">${label}</text>`
    );

    // A little pile of bricks next to it.
    const px = pillX - 148;
    const base = cy + 26;
    out.push(brick(px, base - 18, 42, 18, BR.b, 2));
    out.push(brick(px + 36, base - 18, 58, 18, BR.r, 3));
    out.push(`<g class="drop">${brick(px + 54, base - 46, 70, 26, BR.y, 3)}</g>`);

    // NAME · WORKSHOP, sized to fit the space between the divider and the pile.
    const tx = L + 98;
    const avail = px - tx - 14;
    let name = splitLogin(d.login).join(" ").toUpperCase();
    let shop = o.workshop;
    const size = Math.max(16, Math.min(27, avail / ((name.length + 3 + shop.length) * HEAVY)));
    const room = charsFor(avail, size, HEAVY);
    name = fit(name, avail, size, HEAVY);
    const left = room - name.length - 3;
    shop = left >= 4 ? fit(shop, left * size * HEAVY, size, HEAVY) : "";
    out.push(
      `<text x="${tx}" y="${cy + 1}" class="h" font-size="${n(size)}" letter-spacing="0.3">${esc(name)}` +
        (shop ? `<tspan> · </tspan><tspan fill="${BR.r}" style="fill:${BR.r}">${esc(shop)}</tspan>` : "") +
        `</text>`
    );
    const sub = d.bio || "Building ideas, one block at a time.";
    out.push(`<text x="${tx}" y="${cy + 24}" class="mut" font-size="14.5">${esc(fit(sub, avail, 14.5, BODY))}</text>`);
    return out.join("");
  },

  activity(d, { p, w, h }) {
    const out = [card(M, M, w - 2 * M, h - 2 * M, p)];
    out.push(bars(L + 2, M + 18, 24));
    out.push(`<text x="${L + 38}" y="${M + 38}" class="h" font-size="20">Contribution Activity</text>`);
    out.push(`<text x="${L + 38}" y="${M + 58}" class="mut" font-size="13">Building activity, last ${d.weeks.length} weeks</text>`);

    // Brick towers: one column per week, stacked from the bottom.
    const ROWS = 10;
    const gx0 = L, gx1 = L + 250, gy0 = M + 80, gy1 = M + 212;
    const cols = Math.max(1, d.weeks.length);
    const colW = (gx1 - gx0) / cols;
    const rowH = (gy1 - gy0) / ROWS;
    const cw = colW - 2.2, ch = rowH - 2.6;
    const pk = peak(d);
    const { level } = levels(pk);
    d.weeks.forEach((v, i) => {
      const x = gx0 + i * colW;
      const filled = v > 0 && pk > 0 ? Math.max(1, Math.round((v / pk) * ROWS)) : 0;
      const color = LEVEL_COLORS[level(v)];
      for (let r = filled; r < ROWS; r++) {
        out.push(`<rect x="${n(x)}" y="${n(gy1 - (r + 1) * rowH)}" width="${n(cw)}" height="${n(ch)}" rx="2" fill="${p.empty}"/>`);
      }
      if (filled === 0) return;
      const cells: string[] = [];
      for (let r = 0; r < filled; r++) {
        const y = gy1 - (r + 1) * rowH;
        cells.push(
          `<rect x="${n(x)}" y="${n(y)}" width="${n(cw)}" height="${n(ch)}" rx="2" fill="${color}"/>` +
            `<rect x="${n(x)}" y="${n(y + ch - 2)}" width="${n(cw)}" height="2" rx="1" fill="${shade(color, -0.2)}"/>`
        );
      }
      const top = gy1 - filled * rowH;
      cells.push(`<rect x="${n(x + cw * 0.22)}" y="${n(top - 2.4)}" width="${n(cw * 0.56)}" height="3.2" rx="1" fill="${shade(color, 0.25)}"/>`);
      out.push(`<g class="rise" style="animation-delay:${i * 35}ms">${cells.join("")}</g>`);
    });

    // The total, on the right.
    const dx = gx1 + 16;
    out.push(`<line x1="${dx}" y1="${gy0 - 4}" x2="${dx}" y2="${gy1}" stroke="${p.rule}" stroke-width="1.5"/>`);
    const cx = (dx + w - L) / 2;
    const t = total(d);
    const big = t >= 10000 ? fmt(t) : String(t);
    out.push(`<text x="${n(cx)}" y="${gy0 + 52}" text-anchor="middle" class="h" font-size="${big.length > 4 ? 34 : 46}" letter-spacing="-1">${big}</text>`);
    out.push(`<text x="${n(cx)}" y="${gy0 + 76}" text-anchor="middle" class="b" font-size="15">${unit(d)}</text>`);
    const pill = `${d.weeks.length} weeks`;
    const pw = pill.length * 8.2 + 26;
    out.push(`<rect x="${n(cx - pw / 2)}" y="${gy0 + 92}" width="${n(pw)}" height="28" rx="14" fill="${BR.y}"/>`);
    out.push(`<text x="${n(cx)}" y="${gy0 + 111}" text-anchor="middle" class="h" font-size="14.5" fill="#15171c" style="fill:#15171c">${pill}</text>`);

    // Peak week and active weeks along the bottom.
    const ry = gy1 + 22;
    out.push(`<line x1="${L}" y1="${ry}" x2="${w - L}" y2="${ry}" stroke="${p.rule}" stroke-width="1.5"/>`);
    const by = ry + 36;
    const active = d.weeks.filter((v) => v > 0).length;
    const mid = w / 2;
    out.push(icon("calendar", L + 18, by - 17, 22, BR.r));
    out.push(`<text x="${L + 50}" y="${by}" class="b" font-size="15">Peak week: ${pk}</text>`);
    out.push(`<line x1="${mid + 4}" y1="${by - 18}" x2="${mid + 4}" y2="${by + 6}" stroke="${p.rule}" stroke-width="1.5"/>`);
    out.push(icon("calendar", mid + 24, by - 17, 22, BR.b));
    out.push(`<text x="${mid + 56}" y="${by}" class="b" font-size="15">${active} active weeks</text>`);
    return out.join("");
  },

  overview(d, { p, w, h }) {
    const iw = w - 2 * L;
    // Overview card.
    const h1 = 112;
    const out = [card(M, M, w - 2 * M, h1, p)];
    out.push(brick(L + 2, M + 24, 30, 14, BR.y, 3, p.outline));
    out.push(`<text x="${L + 44}" y="${M + 36}" class="h" font-size="20">Overview</text>`);
    const tw = (iw - 12) / 2;
    const ty = M + 50;
    const th = 50;
    const tiles: [string, number, string][] = [
      ["gh", d.publicRepos, "Repos"],
      ["users", d.followers, "Followers"],
    ];
    tiles.forEach(([ic, value, label], i) => {
      const x = L + i * (tw + 12);
      out.push(inset(x, ty, tw, th, p));
      out.push(ic === "gh" ? ghMark(x + 18, ty + 12, 26, p.text) : icon("users", x + 18, ty + 12, 26, p.text, 2));
      out.push(`<text x="${n(x + 58)}" y="${ty + 25}" class="h" font-size="22">${fmt(value)}</text>`);
      out.push(`<text x="${n(x + 58)}" y="${ty + 42}" class="mut" font-size="12.5">${label}</text>`);
    });

    // Tech blocks (languages) card.
    const y2 = M + h1 + 14;
    out.push(card(M, y2, w - 2 * M, h - M - y2, p));
    out.push(icon("code", L + 2, y2 + 13, 26, BR.r, 2.6));
    out.push(`<text x="${L + 40}" y="${y2 + 33}" class="h" font-size="20">Tech Blocks <tspan class="b" font-size="17">· Languages</tspan></text>`);
    const langs = d.languages.slice(0, 4);
    if (langs.length === 0) out.push(`<text x="${L}" y="${y2 + 70}" class="mut" font-size="13">No language data yet</text>`);
    const bx0 = L + 104, bx1 = w - L - 44;
    langs.forEach((lang, i) => {
      const y = y2 + 62 + i * 27;
      const color = LANG_COLORS[i % LANG_COLORS.length];
      const fill = Math.max(9, (bx1 - bx0) * lang.share);
      out.push(brick(L + 2, y - 9, 16, 10, color, 2));
      out.push(`<text x="${L + 28}" y="${y}" class="b" font-size="14">${esc(fit(lang.name, bx0 - L - 34, 14, BODY))}</text>`);
      out.push(`<rect x="${bx0}" y="${y - 9}" width="${n(bx1 - bx0)}" height="10" rx="5" fill="${p.track}"/>`);
      out.push(`<rect x="${bx0}" y="${y - 9}" width="${n(fill)}" height="10" rx="5" fill="${color}" class="grow" style="animation-delay:${i * 120}ms"/>`);
      out.push(`<text x="${w - L}" y="${y}" text-anchor="end" class="b" font-size="13.5">${Math.round(lang.share * 100)}%</text>`);
    });
    return out.join("");
  },

  repos(d, { p, w, h }) {
    const iw = w - 2 * L;
    const out = [card(M, M, w - 2 * M, h - 2 * M, p)];
    out.push(icon("folder", L + 2, M + 15, 28, p.outline, 2.4).replace(`fill="none"`, `fill="${BR.y}"`));
    out.push(`<text x="${L + 42}" y="${M + 36}" class="h" font-size="20">Repositories <tspan class="b" font-size="16" style="fill:${p.muted}">· Latest builds</tspan></text>`);
    const repos = d.repos.slice(0, 4);
    if (repos.length === 0) {
      out.push(`<text x="${L}" y="${M + 80}" class="mut" font-size="14">No public repositories yet. Time to start building!</text>`);
      return out.join("");
    }
    const gap = 12;
    const tw = (iw - 3 * gap) / 4;
    const ty = M + 52;
    const th = h - M - 14 - ty;
    const colors = [BR.y, BR.b, BR.r, BR.g];
    repos.forEach((r, i) => {
      const x = L + i * (tw + gap);
      out.push(inset(x, ty, tw, th, p, 12));
      out.push(brick(x + 12, ty + 20, 26, 14, colors[i], 2));
      // These come from the public API, so they are all public.
      const bw = 46;
      out.push(`<rect x="${n(x + tw - 12 - bw)}" y="${ty + 14}" width="${bw}" height="19" rx="9.5" fill="${p.greenBg}" stroke="${p.green}" stroke-width="1.1"/>`);
      out.push(`<text x="${n(x + tw - 12 - bw / 2)}" y="${ty + 27.5}" text-anchor="middle" class="b" font-size="11" style="fill:${p.green}">Public</text>`);
      out.push(`<text x="${n(x + 46)}" y="${ty + 31}" class="h" font-size="15">${esc(fit(r.name, tw - 46 - bw - 18, 15, 0.6))}</text>`);
      const desc = r.description || "A project in progress";
      wrap(desc, tw - 24, 12.5, 2, BODY).forEach((line, j) =>
        out.push(`<text x="${n(x + 12)}" y="${ty + 56 + j * 16}" class="mut" font-size="12.5">${esc(line)}</text>`)
      );
      const sy = ty + th - 16;
      out.push(icon("star", x + 12, sy - 14, 18, BR.y, 2.2));
      out.push(`<text x="${n(x + 36)}" y="${sy}" class="b" font-size="14.5">${fmt(r.stars)}</text>`);
      out.push(`<line x1="${n(x + tw / 2 - 8)}" y1="${sy - 14}" x2="${n(x + tw / 2 - 8)}" y2="${sy + 3}" stroke="${p.rule}" stroke-width="1.5"/>`);
      out.push(icon("fork", x + tw / 2 + 6, sy - 14, 18, p.text, 2));
      out.push(`<text x="${n(x + tw / 2 + 30)}" y="${sy}" class="b" font-size="14.5">${fmt(r.forks)}</text>`);
    });
    return out.join("");
  },

  stats(d, { p, w, h }) {
    const gap = 2 * M;
    const cw = (w - 2 * M - 3 * gap) / 4;
    const third: [string, string, number] =
      d.commits === null ? ["users", "Followers", d.followers] : ["target", "Commits", d.commits];
    const tiles: [string, string, number, string][] = [
      ["star", "Total Stars", d.stars, BR.y],
      ["fork", "Total Forks", d.forks, BR.b],
      [...third, BR.r],
      ["bars", d.weeksUnit === "contributions" ? "Contribs" : "Pushes", total(d), BR.b],
    ];
    const out: string[] = [];
    tiles.forEach(([ic, label, value, color], i) => {
      const x = M + i * (cw + gap);
      out.push(card(x, M, cw, h - 2 * M, p));
      out.push(ic === "bars" ? bars(x + 16, M + 16, 20) : icon(ic, x + 16, M + 15, 22, ic === "target" ? BR.o : BR.y, 2.4));
      out.push(`<text x="${n(x + 46)}" y="${M + 33}" class="h" font-size="16">${label}</text>`);
      out.push(`<text x="${n(x + 16)}" y="${M + 80}" class="h" font-size="36" letter-spacing="-1">${fmt(value)}</text>`);
      out.push(brick3d(x + cw - 72, M + 58, 44, 22, 14, color, 2, 2));
    });
    return out.join("");
  },

  factory(d, { p, w, h }) {
    const out = [card(M, M, w - 2 * M, h - 2 * M, p)];
    out.push(icon("factory", L + 2, M + 16, 28, BR.r, 2.2));
    out.push(`<text x="${L + 42}" y="${M + 36}" class="h" font-size="20">Brick Production Line</text>`);
    out.push(`<text x="${L + 42}" y="${M + 55}" class="mut" font-size="12.5">Contribution activity, last ${d.weeks.length} weeks</text>`);

    // Stat chips, top right.
    const { current, longest } = streaks(d.weeks);
    const pk = peak(d);
    const chips: [string, string, string, string][] = [
      ["layers", fmt(total(d)), d.weeksUnit === "contributions" ? "Contribs" : "Pushes", BR.y],
      ["bolt", `${current} wk`, "Week streak", BR.y],
      ["flame", `${longest} wk`, "Best streak", BR.r],
      ["calendar", String(pk), "Peak week", BR.r],
    ];
    const chipW = 112, chipGap = 8;
    let cx = w - L - chips.length * chipW - (chips.length - 1) * chipGap;
    for (const [ic, value, label, color] of chips) {
      out.push(inset(cx, M + 12, chipW, 44, p, 10));
      out.push(icon(ic, cx + 10, M + 22, 22, color, 2));
      out.push(`<text x="${cx + 40}" y="${M + 32}" class="h" font-size="15">${esc(value)}</text>`);
      out.push(`<text x="${cx + 40}" y="${M + 48}" class="mut" font-size="10.5">${esc(fit(label, chipW - 46, 10.5, BODY))}</text>`);
      cx += chipW + chipGap;
    }

    const ROWS = 7;
    const fills = d.weeks.map((v) => (v > 0 && pk > 0 ? Math.max(1, Math.round((v / pk) * ROWS)) : 0));
    const { level, ranges } = levels(pk);

    // Layout. The space between the rail and the grid is the robot's workspace: tall enough
    // for the claw to carry a full stack over the bricks already placed.
    const railY = M + 68;
    const rowH = 12, ch = 9.5;
    const gy0 = railY + 100, gy1 = gy0 + ROWS * rowH;
    const beltY = gy1 + 8;
    const bx0 = L, bx1 = w - L;
    const binX1 = w - L - 6, binX0 = binX1 - 76, binY = beltY - 46;
    const gx0 = L + 104, gx1 = binX0 - 22;
    const cols = Math.max(1, d.weeks.length);
    const colW = (gx1 - gx0) / cols;
    const cw = Math.min(colW - 4, 18);
    const colX = (i: number) => gx0 + i * colW + (colW - cw) / 2;
    const slotY = (r: number) => gy1 - (r + 1) * rowH;
    const towerX = L + 6;
    const pedX = L + 40, pedW = 46, pedY = beltY - 26;
    const pedBrickX = pedX + (pedW - cw) / 2;

    // The claw's reference point is the top-left of the top brick of the stack it holds.
    // Hovering, the stack's bottom clears the grid.
    const hover = (f: number) => gy0 - 6 - (f - 1) * rowH - ch;
    const order = fills.map((f, i) => ({ f, i })).filter((c) => c.f > 0);

    type Pt = { t: number; x: number; y: number };
    type Run = { path: Pt[]; loads: number[]; releases: number[]; T: number };
    // Plan the run at speed factor k (1 = full speed budget per column).
    function plan(k: number): Run {
      const path: Pt[] = [];
      const loads: number[] = [];
      const releases: number[] = [];
      let t = 0;
      const go = (dt: number, x: number, y: number) => {
        t += dt * k;
        path.push({ t, x, y });
      };
      if (order.length === 0) {
        path.push({ t: 0, x: pedBrickX, y: pedY - ch - 4 });
        return { path, loads, releases, T: 1 };
      }
      const f0 = order[0].f;
      // Grab the first stack from the pedestal and lift it.
      path.push({ t: 0, x: pedBrickX, y: pedY - (f0 - 1) * rowH - ch });
      loads.push(0);
      go(300, pedBrickX, pedY - (f0 - 1) * rowH - ch);
      go(380, pedBrickX, hover(f0));
      let prevX = pedBrickX, prevCol = -4;
      order.forEach(({ f, i }, j) => {
        const x = colX(i);
        if (j > 0) {
          // Empty claw rises; the next stack is loaded from the trolley.
          go(220, prevX, hover(f));
          loads.push(t);
          go(140, prevX, hover(f));
        }
        go(Math.min(480, 170 + 14 * Math.abs(i - prevCol)), x, hover(f));
        go(280, x, slotY(f - 1));
        releases.push(t + 40 * k);
        go(110, x, slotY(f - 1));
        prevX = x;
        prevCol = i;
      });
      // Park, empty, above the pedestal.
      go(240, prevX, hover(1));
      go(500, pedBrickX, hover(1));
      go(320, pedBrickX, pedY - ch - 4);
      return { path, loads, releases, T: t + 150 };
    }
    let run = plan(1);
    if (run.T > 16000) run = plan(16000 / run.T);
    const { path, loads, releases, T } = run;
    const dur = `${Math.round(T)}ms`;
    const pct = (ms: number) => `${Math.max(0, Math.min(100, (ms / T) * 100)).toFixed(3)}%`;

    const clawKf = path.map((q) => `${pct(q.t)}{transform:translate(${n(q.x)}px,${n(q.y)}px)}`).join("");
    // The trolley only follows the sideways moves.
    const cartKf = path
      .filter((q, i) => i === 0 || i === path.length - 1 || q.x !== path[i - 1].x || q.x !== path[i + 1].x)
      .map((q) => `${pct(q.t)}{transform:translateX(${n(q.x)}px)}`)
      .join("");
    // Each stack is visible in the claw from when it's loaded until it's let go.
    const stackKf = order.map((_, j) => {
      const on = j === 0 ? `0%{opacity:1}` : `0%{opacity:0}${pct(loads[j])}{opacity:0}${pct(loads[j] + 120)}{opacity:1}`;
      return `@keyframes stk${j}{${on}${pct(releases[j] - 1)}{opacity:1}${pct(releases[j])}{opacity:0}100%{opacity:0}}`;
    });
    out.push(
      `<style>@keyframes claw{${clawKf}}@keyframes cart{${cartKf}}${stackKf.join("")}` +
        `.snap{animation:snap .12s ease-out both}@keyframes snap{from{opacity:0}to{opacity:1}}</style>`
    );

    const brickCell = (x: number, y: number, color: string) =>
      `<rect x="${n(x)}" y="${n(y)}" width="${n(cw)}" height="${n(ch)}" rx="2.5" fill="${color}"/>` +
      `<rect x="${n(x)}" y="${n(y + ch - 2)}" width="${n(cw)}" height="2" rx="1" fill="${shade(color, -0.22)}"/>` +
      `<rect x="${n(x + 2)}" y="${n(y + 1.2)}" width="${n(cw - 4)}" height="1.6" rx="0.8" fill="#ffffff" opacity="0.35"/>`;

    // Conveyor belt along the bottom, its treads running for as long as the robot works.
    out.push(`<rect x="${bx0}" y="${beltY}" width="${bx1 - bx0}" height="18" rx="9" fill="${p.belt}" stroke="${p.beltEdge}" stroke-width="1.5"/>`);
    const rollers = 18;
    for (let i = 0; i < rollers; i++) {
      const rx = bx0 + 12 + (i * (bx1 - bx0 - 24)) / (rollers - 1);
      out.push(`<circle cx="${n(rx)}" cy="${beltY + 9}" r="4.2" fill="${p.roller}" stroke="${p.beltEdge}" stroke-width="1"/>`);
    }
    out.push(`<line x1="${bx0 + 10}" y1="${beltY + 2.2}" x2="${bx1 - 10}" y2="${beltY + 2.2}" stroke="${p.roller}" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="6 10" class="belt" style="animation-iteration-count:${Math.max(1, Math.round(T / 500))}"/>`);

    // Collection bin on the right, filled with bricks; sparkles once the work is done.
    out.push(brick(binX0 + 8, binY - 12, 30, 14, BR.r, 2));
    out.push(brick(binX0 + 34, binY - 16, 34, 16, BR.b, 2));
    out.push(`<path d="M${binX0},${binY} H${binX1} l-6,${beltY - binY - 2} H${binX0 + 6}z" fill="${BR.y}" stroke="${p.outline}" stroke-width="2" stroke-linejoin="round"/>`);
    out.push(`<rect x="${binX0 - 3}" y="${binY - 3}" width="${binX1 - binX0 + 6}" height="7" rx="2" fill="${shade(BR.y, -0.1)}" stroke="${p.outline}" stroke-width="2"/>`);
    out.push(ghMark((binX0 + binX1) / 2 - 11, binY + 12, 22, "#15171c"));
    for (const [dx, dy, ex, ey] of [[-8, -26, -10, -33], [6, -30, 6, -38], [20, -26, 24, -32]]) {
      const ox = (binX0 + binX1) / 2;
      out.push(`<line x1="${ox + dx}" y1="${binY + dy}" x2="${ox + ex}" y2="${binY + ey}" stroke="${BR.y}" stroke-width="2.4" stroke-linecap="round" class="done" style="animation-delay:${Math.round(T)}ms"/>`);
    }

    // Month labels where a new month starts.
    const now = Date.now();
    let lastLabelX = -100;
    let prevMonth = -1;
    d.weeks.forEach((_, i) => {
      const date = new Date(now - (d.weeks.length - 1 - i) * 7 * 24 * 3600 * 1000);
      const m = date.getUTCMonth();
      const x = gx0 + i * colW;
      if (m !== prevMonth && x - lastLabelX > 34) {
        out.push(`<text x="${n(x + cw / 2)}" y="${gy0 - 8}" text-anchor="middle" class="mut" font-size="11.5">${date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}</text>`);
        lastLabelX = x;
      }
      prevMonth = m;
    });

    // Empty slots, then each week's stack appearing the moment the claw lets go of it.
    d.weeks.forEach((_, i) => {
      for (let r = 0; r < ROWS; r++) out.push(`<rect x="${n(colX(i))}" y="${n(slotY(r))}" width="${n(cw)}" height="${n(ch)}" rx="2.5" fill="${p.empty}"/>`);
    });
    order.forEach(({ f, i }, j) => {
      const color = LEVEL_COLORS[level(d.weeks[i])];
      let cells = "";
      for (let r = 0; r < f; r++) cells += brickCell(colX(i), slotY(r), color);
      out.push(`<g class="snap" style="animation-delay:${Math.round(releases[j])}ms">${cells}</g>`);
    });

    // Tower, pedestal and rail.
    out.push(`<rect x="${towerX - 8}" y="${beltY - 8}" width="26" height="8" rx="2" fill="${p.metalDark}"/>`);
    out.push(`<rect x="${towerX}" y="${railY}" width="10" height="${beltY - 8 - railY}" fill="${BR.y}" stroke="${p.outline}" stroke-width="1.8"/>`);
    for (let y = railY + 14; y < beltY - 16; y += 16) {
      out.push(`<line x1="${towerX + 1}" y1="${y}" x2="${towerX + 9}" y2="${y + 8}" stroke="${p.outline}" stroke-width="1.2" opacity="0.5"/>`);
    }
    out.push(`<rect x="${pedX}" y="${pedY}" width="${pedW}" height="26" rx="3" fill="${p.metal}" stroke="${p.metalDark}" stroke-width="1.2"/>`);
    out.push(`<rect x="${towerX - 2}" y="${railY - 3}" width="${n(gx1 + 10 - towerX)}" height="7" rx="2" fill="${BR.y}" stroke="${p.outline}" stroke-width="1.8"/>`);

    // The moving parts. The rod runs up out of sight behind the rail; the claw holds the
    // stack by its top brick, and each stack hangs below in place.
    const final = path[path.length - 1];
    const stacks = order
      .map(({ f, i }, j) => {
        const color = LEVEL_COLORS[level(d.weeks[i])];
        let cells = "";
        for (let r = 0; r < f; r++) cells += brickCell(0, (f - 1 - r) * rowH, color);
        return `<g style="animation:stk${j} ${dur} linear both">${cells}</g>`;
      })
      .join("");
    out.push(
      `<defs><clipPath id="below-rail"><rect x="0" y="${railY + 4}" width="${w}" height="${h}"/></clipPath></defs>` +
        `<g clip-path="url(#below-rail)"><g style="animation:claw ${dur} ease-in-out both" transform="translate(${n(final.x)} ${n(final.y)})">` +
        stacks +
        `<rect x="${n(cw / 2 - 2)}" y="-300" width="4" height="293" fill="${p.metalDark}"/>` +
        `<rect x="-3.5" y="-8" width="${n(cw + 7)}" height="5" rx="1.5" fill="${p.metal}" stroke="${p.outline}" stroke-width="1.2"/>` +
        `<rect x="-5" y="-5" width="3" height="${n(ch + 1)}" rx="1" fill="${p.metalDark}"/>` +
        `<rect x="${n(cw + 2)}" y="-5" width="3" height="${n(ch + 1)}" rx="1" fill="${p.metalDark}"/>` +
        `</g></g>` +
        `<g style="animation:cart ${dur} ease-in-out both" transform="translate(${n(final.x)} 0)">` +
        `<rect x="${n(cw / 2 - 12)}" y="${railY - 6}" width="24" height="13" rx="3" fill="${p.metal}" stroke="${p.outline}" stroke-width="1.5"/>` +
        `<circle cx="${n(cw / 2 - 6)}" cy="${railY + 0.5}" r="2" fill="${p.outline}"/><circle cx="${n(cw / 2 + 6)}" cy="${railY + 0.5}" r="2" fill="${p.outline}"/></g>`
    );

    // Legend and totals under the belt.
    const ly = beltY + 40;
    let lx = L + 4;
    const legend: [string, string][] = [[p.empty, "0"], ...ranges.map(([lv, a, b]) => [LEVEL_COLORS[lv], a === b ? `${a}` : `${a} – ${b}`] as [string, string])];
    for (const [color, label] of legend) {
      out.push(`<rect x="${lx}" y="${ly - 12}" width="14" height="14" rx="3" fill="${color}"/>`);
      out.push(`<text x="${lx + 22}" y="${ly}" class="b" font-size="13">${label}</text>`);
      lx += 34 + label.length * 7.5 + 14;
    }
    const active = d.weeks.filter((v) => v > 0).length;
    const tail = `Total: `;
    const tv = fmt(total(d));
    const rx = w - L;
    const tailW = (tail.length + tv.length) * 13 * BODY + 6;
    out.push(`<text x="${rx}" y="${ly}" text-anchor="end" class="b" font-size="13">${tail}<tspan class="h">${tv}</tspan></text>`);
    out.push(bars(rx - tailW - 24, ly - 15, 16));
    const sepX = rx - tailW - 38;
    out.push(`<line x1="${n(sepX)}" y1="${ly - 13}" x2="${n(sepX)}" y2="${ly + 3}" stroke="${p.rule}" stroke-width="1.5"/>`);
    const aw = `${active} active weeks`;
    const awX = sepX - 14 - aw.length * 13 * BODY;
    out.push(`<text x="${n(sepX - 14)}" y="${ly}" text-anchor="end" class="b" font-size="13">${aw}</text>`);
    out.push(icon("layers", awX - 26, ly - 15, 18, p.text, 2));
    if (awX - 40 > lx + 10) out.push(`<line x1="${n(lx + 4)}" y1="${ly - 5}" x2="${n(awX - 40)}" y2="${ly - 5}" stroke="${p.rule}" stroke-width="1.5"/>`);
    return out.join("");
  },

  footer(d, { p, o, w, h }) {
    const cy = h / 2;
    const out = [card(M, M, w - 2 * M, h - 2 * M, p, 12)];
    out.push(ghMark(L, cy - 12, 24, p.text));
    out.push(`<text x="${L + 36}" y="${cy + 5.5}" class="h" font-size="15" letter-spacing="0.6">GITHUB · @${esc(fit(d.login.toUpperCase(), 200, 15, HEAVY))}</text>`);
    const bx = 330;
    out.push(brick(bx, cy - 6, 30, 14, BR.y, 2) + brick(bx + 30, cy - 6, 30, 14, BR.r, 2) + brick(bx + 60, cy - 6, 30, 14, BR.b, 2));
    const tag = fit(o.tagline, 320, 15, HEAVY);
    const tagW = tag.length * 15 * 0.6;
    const lx0 = bx + 116, lx1 = w - L - tagW - 22;
    if (lx1 > lx0 + 10) out.push(`<line x1="${lx0}" y1="${cy}" x2="${n(lx1)}" y2="${cy}" stroke="${p.text}" stroke-width="1.5" opacity="0.7"/>`);
    out.push(`<text x="${w - L}" y="${cy + 5.5}" text-anchor="end" class="h" font-size="15" letter-spacing="0.6">${esc(tag)}</text>`);
    return out.join("");
  },
};

export const legoLand: Theme = {
  name: "Lego Land",
  description: "Your profile built from toy bricks: contribution towers, a brick production line, tech blocks for languages and repository builds.",
  tags: ["Animated", "Playful", "Dark & light"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["activity", "overview"], ["repos"], ["stats"], ["factory"], ["footer"]],
  options: [
    { id: "workshop", label: "Workshop name", default: "CREATIVE WORKSHOP", blocks: ["header"] },
    { id: "tagline", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PALETTES[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return svgDoc(w, h, css(p) + RENDER[id as BlockId](d, { p, o, w, h }));
  },
};
