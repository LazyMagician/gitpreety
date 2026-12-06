import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, splitLogin, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// A race-car dashboard: a speedometer for weekly contributions, the gear you are in, a "tire mix"
// of languages, a lap log of repositories and telemetry tiles. Dark carbon panels with red edges.

const FULL = 820;
const M = 7; // transparent margin around each card

const BLOCKS = {
  header: { w: FULL, h: 70, label: "Header" },
  speed: { w: FULL / 2, h: 260, label: "Contribution speed" },
  garage: { w: FULL / 2, h: 260, label: "Gear & tire mix" },
  laps: { w: FULL, h: 158, label: "Lap log · repositories" },
  telemetry: { w: FULL, h: 96, label: "Telemetry tiles" },
  footer: { w: FULL, h: 50, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

type Palette = {
  cardTop: string; cardBot: string; edgeTop: string; edgeBot: string; glow: string;
  tile: string; tileEdge: string; track: string; rule: string;
  text: string; muted: string; red: string; redDark: string; orange: string; yellow: string; white: string;
  green: string; dialIn: string; dialOut: string; tick: string; minor: string; checker: string;
};

const PALETTES: Record<Mode, Palette> = {
  dark: {
    cardTop: "#141519", cardBot: "#0b0c0e", edgeTop: "#3a3b41", edgeBot: "#ff2a2a", glow: "#ff1e1e",
    tile: "#111215", tileEdge: "#3b3c43", track: "#2c2e35", rule: "#2a2b31",
    text: "#f4f4f5", muted: "#a3a5ad", red: "#ff2a2a", redDark: "#b30d0d", orange: "#ff8a1a", yellow: "#ffcc1a", white: "#eeeeee",
    green: "#2ee07a", dialIn: "#1b1c21", dialOut: "#060607", tick: "#f2f2f2", minor: "#6b6d75", checker: "#f2f2f2",
  },
  light: {
    cardTop: "#ffffff", cardBot: "#f3f4f6", edgeTop: "#d4d6db", edgeBot: "#e10600", glow: "#ff3b30",
    tile: "#f7f7f9", tileEdge: "#d3d5da", track: "#e3e5e9", rule: "#e2e4e8",
    text: "#16171b", muted: "#5c5f66", red: "#e10600", redDark: "#a10400", orange: "#f07000", yellow: "#e0a800", white: "#3a3d44",
    green: "#1a9f4b", dialIn: "#2a2b31", dialOut: "#0e0f12", tick: "#f2f2f2", minor: "#7d7f87", checker: "#16171b",
  },
};

// Web fonts can't load inside a README image; these are the closest common system faces.
const RACE = "'Titillium Web','Segoe UI','Helvetica Neue',Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

const css = (p: Palette) => `<style>
text{font-family:${RACE};fill:${p.text}}
.h{font-style:italic;font-weight:800}
.m{font-family:${MONO}}
.mut{fill:${p.muted}}
.blink{animation:blink 1.1s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0.2}}
.grow{transform-box:fill-box;transform-origin:left;animation:grow 1.2s ease-out both}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
</style>`;

const defs = (p: Palette) =>
  `<defs>` +
  `<linearGradient id="card" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.cardTop}"/><stop offset="1" stop-color="${p.cardBot}"/></linearGradient>` +
  `<linearGradient id="edge" x1="0" y1="0" x2="0.15" y2="1"><stop offset="0" stop-color="${p.edgeTop}"/><stop offset="0.55" stop-color="${p.edgeTop}"/><stop offset="1" stop-color="${p.edgeBot}"/></linearGradient>` +
  `<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff4a3d"/><stop offset="1" stop-color="${p.redDark}"/></linearGradient>` +
  `<linearGradient id="rule" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.rule}"/><stop offset="0.7" stop-color="${p.rule}"/><stop offset="1" stop-color="${p.rule}" stop-opacity="0"/></linearGradient>` +
  `<filter id="glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter>` +
  `</defs>`;

// ---- small drawing helpers -------------------------------------------------------------

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const peak = (d: Profile) => Math.max(0, ...d.weeks);
const unitShort = (d: Profile) => (d.weeksUnit === "contributions" ? "CONTRIBS" : "PUSHES");
const fmt = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1).replace(/\.0$/, "")}K` : String(v));

// How hard you are pushing: the last four weeks against your best week, 0..1.
function throttle(d: Profile): number {
  const p = peak(d);
  if (p === 0) return 0;
  const recent = d.weeks.slice(-4);
  return Math.min(1, recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length) / p);
}

function gearFor(d: Profile, o: Options): string {
  if (o.gear && o.gear !== "AUTO") return o.gear;
  const t = throttle(d);
  return t === 0 ? "N" : String(Math.min(6, Math.max(1, Math.ceil(t * 6))));
}

// An outer card: carbon fill, an edge that turns red towards the bottom, and a soft red glow.
const card = (x: number, y: number, w: number, h: number, r = 9) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="none" stroke="url(#edge)" stroke-width="2.5" opacity="0.75" filter="url(#glow)"/>` +
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="url(#card)" stroke="url(#edge)" stroke-width="1.3"/>`;

// A parallelogram leaning right, the shape of the badges and tiles.
const slant = (x: number, y: number, w: number, h: number, k: number) =>
  `M${n(x + k)},${n(y)} H${n(x + w)} L${n(x + w - k)},${n(y + h)} H${n(x)} Z`;

// The four red speed stripes in the top-right corner of a panel, fading in from the left.
function stripes(right: number, y: number, p: Palette, count = 4): string {
  let out = "";
  for (let i = 0; i < count; i++) {
    const x = right - (count - i) * 17;
    out += `<path d="${slant(x, y, 14, 11, 5)}" fill="${p.red}" opacity="${n(0.35 + (0.65 * (i + 1)) / count)}"/>`;
  }
  return out;
}

// A small checkered flag, skewed so it looks like it's moving.
function checker(x: number, y: number, size: number, cols: number, rows: number, color: string): string {
  let out = `<g transform="translate(${n(x)},${n(y)}) skewX(-18)">`;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if ((r + c) % 2 === 0) out += `<rect x="${n(c * size)}" y="${n(r * size)}" width="${n(size)}" height="${n(size)}" fill="${color}"/>`;
  return out + `</g>`;
}

// Line icons, about 18px, centred on (x, y).
type Icon = "gauge" | "layers" | "code" | "flag" | "trophy" | "calendar" | "star" | "fork" | "cube" | "people" | "target" | "bars" | "hub";
function icon(kind: Icon, x: number, y: number, color: string, scale = 1): string {
  const s = `fill="none" stroke="${color}" stroke-width="${n(1.7 / scale)}" stroke-linecap="round" stroke-linejoin="round"`;
  const g = (body: string) => `<g transform="translate(${n(x)},${n(y)}) scale(${scale})">${body}</g>`;
  switch (kind) {
    case "gauge":
      return g(`<path d="M-9,5 A9.5,9.5 0 1 1 9,5" ${s}/><path d="M0,3 L5,-4" ${s}/><circle cx="0" cy="3" r="1.6" fill="${color}"/><path d="M-6,-3 l1.3,1 M0,-6.5 v1.6 M6,-3 l-1.3,1" ${s}/>`);
    case "layers":
      return g(`<path d="M0,-9 L10,-4 L0,1 L-10,-4 Z" ${s}/><path d="M-10,0 L0,5 L10,0" ${s}/><path d="M-10,4 L0,9 L10,4" ${s}/>`);
    case "code":
      return g(`<path d="M-5,-6 L-11,0 L-5,6 M5,-6 L11,0 L5,6 M2,-8 L-2,8" ${s}/>`);
    case "flag":
      return checker(x - 10, y - 7, 5, 4, 3, color);
    case "trophy":
      return g(`<path d="M-5,-8 H5 V-2 A5,5 0 0 1 -5,-2 Z" ${s}/><path d="M-5,-6 H-8 A3,3 0 0 0 -5,0 M5,-6 H8 A3,3 0 0 1 5,0 M0,3 V6 M-4,8 H4" ${s}/>`);
    case "calendar":
      return g(`<rect x="-8" y="-6" width="16" height="14" rx="2" ${s}/><path d="M-8,-1 H8 M-4,-9 V-4 M4,-9 V-4" ${s}/><path d="M-4,3 h1 M0,3 h1 M4,3 h1" ${s}/>`);
    case "star":
      return g(`<path d="M0,-8 L2.4,-2.6 L8,-2.2 L3.7,1.5 L5,7.2 L0,4.2 L-5,7.2 L-3.7,1.5 L-8,-2.2 L-2.4,-2.6 Z" ${s}/>`);
    case "fork":
      return g(`<circle cx="-4.5" cy="-6" r="2.2" ${s}/><circle cx="4.5" cy="-6" r="2.2" ${s}/><circle cx="0" cy="6.5" r="2.2" ${s}/><path d="M-4.5,-3.8 V-1 Q-4.5,1 0,2 Q4.5,1 4.5,-1 V-3.8 M0,2 V4.3" ${s}/>`);
    case "cube":
      return g(`<path d="M0,-9 L8,-4.5 V4.5 L0,9 L-8,4.5 V-4.5 Z M-8,-4.5 L0,0 L8,-4.5 M0,0 V9" ${s}/>`);
    case "people":
      return g(`<circle cx="-3" cy="-4" r="3.6" ${s}/><path d="M-10,8 A7,6 0 0 1 4,8" ${s}/><path d="M3.5,-7.5 A3.5,3.5 0 0 1 3.5,-0.5 M6,2.5 A6,6 0 0 1 10,8" ${s}/>`);
    case "target":
      return g(`<circle r="8" ${s}/><circle r="3.4" fill="${color}"/>`);
    case "bars":
      return g(`<path d="M-7,8 V2 M-1,8 V-2 M5,8 V-7" fill="none" stroke="${color}" stroke-width="${n(3.4 / scale)}" stroke-linecap="round"/>`);
    case "hub":
      return g(`<circle r="9" ${s}/><circle cx="0" cy="-4" r="1.8" fill="${color}"/><circle cx="-4" cy="3" r="1.8" fill="${color}"/><circle cx="4" cy="3" r="1.8" fill="${color}"/><path d="M0,-4 L-4,3 M0,-4 L4,3" ${s}/>`);
  }
}

// A panel's heading: icon, italic title, speed stripes on the right and a fading rule under it.
function heading(x: number, y: number, w: number, kind: Icon, label: string, p: Palette, accent?: string): string {
  const title = accent
    ? `${esc(label)} <tspan class="mut" fill="${p.muted}">·</tspan> ${esc(accent)}`
    : esc(label);
  return (
    icon(kind, x + 24, y + 22, p.red) +
    `<text x="${n(x + 46)}" y="${n(y + 28)}" class="h" font-size="16" letter-spacing="0.6">${title}</text>` +
    stripes(x + w - 14, y + 15, p) +
    `<rect x="${n(x + 12)}" y="${n(y + 41)}" width="${n(w - 24)}" height="1" fill="url(#rule)"/>`
  );
}

// ---- blocks ----------------------------------------------------------------------------

type Ctx = { p: Palette; o: Options; w: number; h: number };

const RENDER: Record<BlockId, (d: Profile, c: Ctx) => string> = {
  header(d, { p, o, w, h }) {
    const x = M, y = M, cw = w - 2 * M, ch = h - 2 * M;
    const live = d.activeThisWeek;
    const accent = o.title || "TIME ATTACK";
    const nameMax = Math.max(6, 36 - accent.length - 3);
    const name = fit(splitLogin(d.login).join(" ").toUpperCase(), nameMax * 28 * 0.62, 28, 0.62);
    const fadeX = cw * 0.6;
    return (
      `<defs>` +
      `<pattern id="chk" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="skewX(-25)">` +
      `<rect width="12" height="12" fill="${p.checker}"/><rect x="12" y="12" width="12" height="12" fill="${p.checker}"/></pattern>` +
      `<linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `<mask id="chkMask"><rect x="${n(x + fadeX - 120)}" y="${y}" width="260" height="${ch}" fill="url(#fade)"/></mask>` +
      `<clipPath id="hc"><rect x="${x}" y="${y}" width="${n(cw)}" height="${ch}" rx="9"/></clipPath>` +
      `</defs>` +
      card(x, y, cw, ch) +
      `<g clip-path="url(#hc)"><rect x="${x}" y="${y}" width="${n(cw)}" height="${ch}" fill="url(#chk)" mask="url(#chkMask)"/></g>` +
      checker(x + 22, y + 15, 7, 4, 4, p.checker) +
      `<text x="${x + 66}" y="${y + 38}" class="h" font-size="28" letter-spacing="0.5">${esc(name)} <tspan fill="${p.text}">·</tspan> <tspan fill="${p.red}">${esc(accent)}</tspan></text>` +
      `<rect x="${n(w - M - 98)}" y="${y + 14}" width="80" height="28" rx="14" fill="${p.red}" fill-opacity="0.12" stroke="${p.red}" stroke-width="1.6"/>` +
      `<circle cx="${n(w - M - 78)}" cy="${y + 28}" r="5.5" fill="${live ? p.red : p.muted}"${live ? ` class="blink"` : ""}/>` +
      `<text x="${n(w - M - 66)}" y="${y + 33}" class="h" font-size="14">${live ? "LIVE" : "PIT"}</text>`
    );
  },

  speed(d, { p, w, h }) {
    const x = M, y = M, cw = w - 2 * M, ch = h - 2 * M;
    const cx = w / 2, cy = 168;
    const R = 112, T = 20; // outer radius and band thickness
    const A0 = 170, SWEEP = 200; // degrees, clockwise from 3 o'clock in SVG coordinates
    const rad = (a: number) => (a * Math.PI) / 180;
    const pt = (a: number, r: number) => `${n(cx + r * Math.cos(rad(a)))},${n(cy + r * Math.sin(rad(a)))}`;

    // Band colour along the sweep: yellow → orange → red.
    const stops: [number, number[]][] = [[0, [255, 204, 26]], [0.45, [255, 138, 26]], [0.72, [255, 52, 30]], [1, [232, 18, 26]]];
    const colorAt = (t: number) => {
      let i = 0;
      while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
      const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
      const f = (t - t0) / (t1 - t0);
      return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * f)).join(",")})`;
    };
    const slices = 48;
    let band = "";
    for (let i = 0; i < slices; i++) {
      const a = A0 + (SWEEP * i) / slices, b = A0 + (SWEEP * (i + 1)) / slices + 0.4;
      band += `<path d="M${pt(a, R)} A${R},${R} 0 0 1 ${pt(b, R)} L${pt(b, R - T)} A${R - T},${R - T} 0 0 0 ${pt(a, R - T)} Z" fill="${colorAt(i / slices)}"/>`;
    }
    let seps = "";
    for (let i = 1; i < 8; i++) {
      const a = A0 + (SWEEP * i) / 8;
      seps += `<path d="M${pt(a, R + 1)} L${pt(a, R - T - 1)}" stroke="${p.cardBot}" stroke-width="2.5"/>`;
    }
    let ticks = "";
    const dial = R - T - 4;
    for (let i = 0; i <= 40; i++) {
      const a = A0 + (SWEEP * i) / 40;
      const major = i % 5 === 0;
      ticks += `<path d="M${pt(a, dial - 3)} L${pt(a, dial - (major ? 15 : 8))}" stroke="${major ? p.tick : p.minor}" stroke-width="${major ? 2.2 : 1}"/>`;
    }

    const angle = A0 + SWEEP * throttle(d);
    const sum = total(d);
    const pk = peak(d);
    const stripTop = 220;
    return (
      `<defs>` +
      `<radialGradient id="dial" cx="0.5" cy="0.45" r="0.6"><stop offset="0" stop-color="${p.dialIn}"/><stop offset="1" stop-color="${p.dialOut}"/></radialGradient>` +
      `<clipPath id="dc"><rect x="${x}" y="${y}" width="${n(cw)}" height="${stripTop - y - 2}"/></clipPath>` +
      `</defs>` +
      card(x, y, cw, ch) +
      heading(x, y, cw, "gauge", "CONTRIBUTION SPEED", p) +
      `<g clip-path="url(#dc)"><circle cx="${n(cx)}" cy="${cy}" r="${dial}" fill="url(#dial)" stroke="${p.rule}" stroke-width="1.5"/></g>` +
      `<g filter="url(#glow)" opacity="0.6">${band}</g>${band}${seps}${ticks}` +
      checker(cx - 13, cy - 52, 5.5, 5, 3, p.tick) +
      // Needle: drawn pointing at 3 o'clock, rotated into place (and swept up from zero where animation runs).
      `<g transform="rotate(${n(angle)} ${n(cx)} ${cy})">` +
      `<animateTransform attributeName="transform" type="rotate" values="${A0} ${n(cx)} ${cy};${n(angle)} ${n(cx)} ${cy}" dur="1.6s" calcMode="spline" keySplines="0.2 0.8 0.3 1"/>` +
      `<path d="M${n(cx - 12)},${cy - 3} L${n(cx + dial - 10)},${cy - 0.8} L${n(cx + dial - 10)},${cy + 0.8} L${n(cx - 12)},${cy + 3} Z" fill="${p.red}" filter="url(#glow)"/>` +
      `<path d="M${n(cx - 12)},${cy - 2.6} L${n(cx + dial - 10)},${cy - 0.7} L${n(cx + dial - 10)},${cy + 0.7} L${n(cx - 12)},${cy + 2.6} Z" fill="${p.red}"/>` +
      `</g>` +
      `<circle cx="${n(cx)}" cy="${cy}" r="10" fill="#1d1e23" stroke="#55575f" stroke-width="2"/><circle cx="${n(cx)}" cy="${cy}" r="4" fill="${p.red}"/>` +
      `<text x="${n(cx + 4)}" y="${stripTop - 8}" text-anchor="middle" class="h" font-size="40" fill="#f4f4f5" style="fill:#f4f4f5">${fmt(sum)}<tspan font-size="15" dx="6" fill="${p.red}" style="fill:${p.red}">${unitShort(d)}</tspan></text>` +
      // The strip along the bottom: best week and how many weeks the dial covers.
      `<path d="M${x + 28},${h - M - 2} L${x + 44},${stripTop + 4} Q${x + 46},${stripTop} ${x + 52},${stripTop} H${n(x + cw - 52)} Q${n(x + cw - 46)},${stripTop} ${n(x + cw - 44)},${stripTop + 4} L${n(x + cw - 28)},${h - M - 2}" fill="${p.tile}" stroke="${p.tileEdge}" stroke-width="1"/>` +
      icon("trophy", cx - 128, stripTop + 15, p.yellow, 0.85) +
      `<text x="${n(cx - 114)}" y="${stripTop + 19}" font-size="12.5">Peak week: ${pk}</text>` +
      `<rect x="${n(cx - 1)}" y="${stripTop + 6}" width="1.6" height="16" fill="${p.red}"/>` +
      icon("calendar", cx + 26, stripTop + 15, p.yellow, 0.85) +
      `<text x="${n(cx + 40)}" y="${stripTop + 19}" font-size="12.5">${d.weeks.length} weeks shown</text>`
    );
  },

  garage(d, { p, o, w }) {
    const x = M, cw = w - 2 * M;
    // Top card: gear, repos, followers.
    const gy = M, gh = 100;
    const tw = (cw - 24 - 12) / 3, ty = gy + 50, th = 44;
    const gear = gearFor(d, o);
    const tile = (i: number) => x + 12 + i * (tw + 6);
    const stat = (i: number, kind: Icon, value: number, label: string) => {
      const tx = tile(i);
      return (
        `<path d="${slant(tx, ty, tw, th, 7)}" fill="${p.tile}" stroke="${p.tileEdge}" stroke-width="1.1" stroke-linejoin="round"/>` +
        icon(kind, tx + 26, ty + th / 2, p.text, 0.95) +
        `<text x="${n(tx + 48)}" y="${ty + 23}" class="h" font-size="22">${fmt(value)}</text>` +
        `<text x="${n(tx + 47)}" y="${ty + 37}" font-size="9.5" letter-spacing="0.3">${label}</text>`
      );
    };
    let out =
      card(x, gy, cw, gh) +
      heading(x, gy, cw, "layers", "GEAR", p) +
      `<path d="${slant(tile(0), ty, tw, th, 9)}" fill="${p.red}" filter="url(#glow)" opacity="0.8"/>` +
      `<path d="${slant(tile(0), ty, tw, th, 9)}" fill="url(#red)" stroke="#ff6a5a" stroke-width="1"/>` +
      `<text x="${n(tile(0) + tw / 2)}" y="${ty + 36}" text-anchor="middle" class="h" font-size="36" style="fill:#fff">${esc(gear)}</text>` +
      stat(1, "cube", d.publicRepos, "REPOS") +
      stat(2, "people", d.followers, "FOLLOWERS");

    // Bottom card: languages as a tire compound mix.
    const ly = gy + gh + 12, lh = 260 - M - ly;
    out += card(x, ly, cw, lh) + heading(x, ly, cw, "code", "TIRE MIX", p, "LANGUAGES");
    const langs = d.languages.slice(0, 4);
    const bars = [p.red, p.orange, p.yellow, p.white];
    const bx = x + 136, bw = cw - 136 - 54;
    if (langs.length === 0) out += `<text x="${x + 22}" y="${ly + 70}" class="mut" font-size="12">No language data yet</text>`;
    langs.forEach((lang, i) => {
      const yy = ly + 62 + i * 21;
      const [abbr, color] = badgeFor(lang.name, bars[i]);
      const share = Math.round(lang.share * 100);
      const fill = Math.max(8, bw * lang.share);
      out +=
        `<rect x="${x + 16}" y="${yy - 12}" width="16" height="16" rx="3" fill="${color}"/>` +
        `<text x="${x + 24}" y="${yy - 0.5}" text-anchor="middle" class="h" font-size="${abbr.length > 2 ? 7 : 9}" style="fill:${textOn(color)}">${esc(abbr)}</text>` +
        `<text x="${x + 42}" y="${yy}" font-size="12.5" letter-spacing="0.4">${esc(fit(lang.name.toUpperCase(), 90, 12.5, 0.6))}</text>` +
        `<rect x="${n(bx)}" y="${yy - 7}" width="${n(bw)}" height="7" rx="3.5" fill="${p.track}"/>` +
        `<g class="grow"><rect x="${n(bx)}" y="${yy - 7}" width="${n(fill)}" height="7" rx="3.5" fill="${bars[i]}" filter="url(#glow)" opacity="0.7"/>` +
        `<rect x="${n(bx)}" y="${yy - 7}" width="${n(fill)}" height="7" rx="3.5" fill="${bars[i]}"/></g>` +
        `<text x="${n(x + cw - 14)}" y="${yy}" text-anchor="end" font-size="12.5">${share}%</text>`;
    });
    return out;
  },

  laps(d, { p, w, h }) {
    const x = M, y = M, cw = w - 2 * M, ch = h - 2 * M;
    let out = card(x, y, cw, ch) + heading(x, y, cw, "flag", "LAP LOG", p, "REPOSITORIES");
    const repos = d.repos.slice(0, 4);
    if (repos.length === 0) return out + `<text x="${x + 22}" y="${y + 80}" class="mut" font-size="13">No public repositories yet</text>`;
    const gap = 8, pad = 10;
    const tw = (cw - 2 * pad - 3 * gap) / 4, ty = y + 50, th = ch - 50 - pad;
    let clips = "";
    repos.forEach((r, i) => {
      const tx = x + pad + i * (tw + gap);
      const pillW = 44;
      clips += `<clipPath id="lap${i}"><rect x="${n(tx)}" y="${ty}" width="${n(tw)}" height="${th}" rx="7"/></clipPath>`;
      const desc = wrap(r.description || "No description", tw - 22, 10, 2);
      out +=
        `<rect x="${n(tx)}" y="${ty}" width="${n(tw)}" height="${th}" rx="7" fill="${p.tile}" stroke="${p.tileEdge}" stroke-width="1.1"/>` +
        `<g clip-path="url(#lap${i})"><path d="M${n(tx + tw - 44)},${ty + th} L${n(tx + tw)},${ty + th - 17} V${ty + th} Z" fill="url(#red)"/></g>` +
        `<path d="${slant(tx + 9, ty + 9, 28, 17, 5)}" fill="url(#red)"/>` +
        `<text x="${n(tx + 23)}" y="${ty + 22}" text-anchor="middle" class="h" font-size="12" style="fill:#fff">L${i + 1}</text>` +
        `<text x="${n(tx + 44)}" y="${ty + 22}" font-size="14" font-weight="700">${esc(fit(r.name, tw - 44 - pillW - 14, 14, 0.56))}</text>` +
        `<rect x="${n(tx + tw - 9 - pillW)}" y="${ty + 10}" width="${pillW}" height="15" rx="7.5" fill="${p.green}" fill-opacity="0.08" stroke="${p.green}" stroke-width="1"/>` +
        `<text x="${n(tx + tw - 9 - pillW / 2)}" y="${ty + 21}" text-anchor="middle" class="m" font-size="8.5" style="fill:${p.green}">PUBLIC</text>` +
        desc.map((line, k) => `<text x="${n(tx + 11)}" y="${ty + 40 + k * 12}" class="m mut" font-size="10">${esc(line)}</text>`).join("") +
        icon("star", tx + 18, ty + th - 13, p.text, 0.8) +
        `<text x="${n(tx + 30)}" y="${ty + th - 8.5}" font-size="13">${fmt(r.stars)}</text>` +
        icon("fork", tx + 74, ty + th - 13, p.text, 0.8) +
        `<text x="${n(tx + 86)}" y="${ty + th - 8.5}" font-size="13">${fmt(r.forks)}</text>`;
    });
    return `<defs>${clips}</defs>` + out;
  },

  telemetry(d, { p, w }) {
    const gap = 10, tw = (w - 2 * M - 3 * gap) / 4, y = M, th = 82;
    const weeks = d.weeks.length ? d.weeks : [0];
    const smooth = (k: number) => weeks.map((_, i) => {
      const s = weeks.slice(Math.max(0, i - k + 1), i + 1);
      return s.reduce((a, b) => a + b, 0) / s.length;
    });
    let run = 0;
    const cumulative = weeks.map((v) => (run += v));
    const active = weeks.filter((v) => v > 0).length;
    const tiles: [Icon, string, number, string, number[]][] = [
      ["star", "TOTAL STARS", d.stars, p.red, cumulative],
      ["fork", "TOTAL FORKS", d.forks, p.orange, smooth(4)],
      d.commits === null
        ? ["target", "ACTIVE WEEKS", active, p.yellow, smooth(3)]
        : ["target", "COMMITS", d.commits, p.yellow, smooth(3)],
      ["bars", unitShort(d), total(d), p.white, smooth(4)],
    ];
    let out = "";
    tiles.forEach(([kind, label, value, color, series], i) => {
      const tx = M + i * (tw + gap);
      const sx = tx + 92, sw = tw - 92 - 10, sy = y + 30, sh = 40;
      const max = Math.max(1e-6, ...series), min = Math.min(...series);
      const pts = series.map((v, k) => [sx + (sw * k) / Math.max(1, series.length - 1), sy + sh - ((v - min) / Math.max(1e-6, max - min)) * sh * 0.9]);
      const line = pts.map(([a, b], k) => `${k ? "L" : "M"}${n(a)},${n(b)}`).join(" ");
      out +=
        `<defs><linearGradient id="sp${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0.45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>` +
        card(tx, y, tw, th) +
        icon(kind, tx + 22, y + 22, i === 3 ? p.red : color, 0.95) +
        `<text x="${n(tx + 40)}" y="${y + 28}" class="h" font-size="13.5" letter-spacing="0.3">${esc(label)}</text>` +
        `<text x="${n(tx + 16)}" y="${y + 68}" class="h" font-size="32">${fmt(value)}</text>` +
        `<path d="${line} L${n(sx + sw)},${sy + sh} L${n(sx)},${sy + sh} Z" fill="url(#sp${i})"/>` +
        `<path d="${line}" fill="none" stroke="${color}" stroke-width="3" opacity="0.6" filter="url(#glow)"/>` +
        `<path d="${line}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"/>`;
    });
    return out;
  },

  footer(d, { p, o, w, h }) {
    const x = M, y = M, cw = w - 2 * M, ch = h - 2 * M;
    const mid = y + ch / 2;
    return (
      card(x, y, cw, ch) +
      icon("hub", x + 24, mid, p.text, 1.05) +
      `<text x="${x + 46}" y="${mid + 5}" class="h" font-size="14" font-weight="600" letter-spacing="0.6">GITHUB · @${esc(fit(d.login.toUpperCase(), 200, 14, 0.62))}</text>` +
      stripes(x + cw * 0.5 - 20, mid - 6, p) +
      `<rect x="${n(x + cw * 0.5)}" y="${mid}" width="${n(cw * 0.14)}" height="1.2" fill="${p.muted}"/>` +
      `<text x="${n(x + cw - 18)}" y="${mid + 5}" text-anchor="end" class="h" font-size="14" font-weight="600" letter-spacing="0.6">${esc(fit(o.tagline, cw * 0.42, 14, 0.6))}</text>`
    );
  },
};

// Language badges: a short label on the language's usual colour, or the bar colour otherwise.
const LANG: Record<string, [string, string]> = {
  java: ["J", "#b07219"], javascript: ["JS", "#f1e05a"], typescript: ["TS", "#3178c6"], python: ["PY", "#3572a5"],
  html: ["5", "#e34c26"], css: ["3", "#2965f1"], go: ["GO", "#00add8"], rust: ["RS", "#dea584"], ruby: ["RB", "#cc342d"],
  "c++": ["C++", "#f34b7d"], c: ["C", "#555555"], "c#": ["C#", "#178600"], php: ["PHP", "#4f5d95"], kotlin: ["KT", "#a97bff"],
  swift: ["SW", "#f05138"], dart: ["DT", "#00b4ab"], shell: ["SH", "#89e051"], vue: ["V", "#41b883"], scss: ["S", "#c6538c"],
  "jupyter notebook": ["NB", "#da5b0b"],
};
function badgeFor(name: string, fallback: string): [string, string] {
  const known = LANG[name.toLowerCase()];
  if (known) return known;
  return [name.replace(/[^A-Za-z0-9+#]/g, "").slice(0, 2).toUpperCase() || "?", fallback];
}
function textOn(hex: string): string {
  const v = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return lum > 150 ? "#111" : "#fff";
}

export const racing: Theme = {
  name: "Racing",
  description: "A race-car dash: a speedometer for your contributions, your gear, a tire mix of languages and a lap log of repos.",
  tags: ["Animated", "Dashboard", "Dark & light"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["speed", "garage"], ["laps"], ["telemetry"], ["footer"]],
  options: [
    { id: "title", label: "Header title", default: "TIME ATTACK", blocks: ["header"] },
    { id: "gear", label: "Gear", default: "AUTO", blocks: ["garage"], choices: ["AUTO", "R", "N", "1", "2", "3", "4", "5", "6"] },
    { id: "tagline", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PALETTES[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return svgDoc(w, h, css(p) + defs(p) + RENDER[id as BlockId](d, { p, o, w, h }));
  },
};
