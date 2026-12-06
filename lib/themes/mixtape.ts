import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, roundRect, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// Your GitHub profile as a mixtape: a cassette with spinning reels playing your latest repo,
// a tracklist, an equalizer of weekly contributions, liner notes, and a player bar.
// Moving parts: reels, equalizer bars, the header waveform, the progress bar, the
// now-playing icon and the play buttons. All of it stops under prefers-reduced-motion.

const FULL = 820;
const M = 7; // transparent margin around each card
const L = M + 24; // left edge of the content

const BLOCKS = {
  header: { w: FULL, h: 130, label: "Header" },
  player: { w: FULL / 2, h: 300, label: "Cassette player" },
  tracklist: { w: FULL / 2, h: 300, label: "Tracklist" },
  equalizer: { w: FULL, h: 120, label: "Equalizer · contributions" },
  liner: { w: FULL, h: 172, label: "Liner notes" },
  genres: { w: FULL / 2, h: 200, label: "Genres · languages" },
  stats: { w: FULL / 2, h: 200, label: "Mixtape stats" },
  tracks: { w: FULL, h: 262, label: "The tracks · repositories" },
  footer: { w: FULL, h: 76, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

type Palette = {
  card: string; card2: string; border: string; rule: string; tab: string; track: string;
  text: string; muted: string; lime: string; limeText: string; tint: string; onLime: string;
};

const PALETTES: Record<Mode, Palette> = {
  dark: {
    card: "#0f1411", card2: "#090c0a", border: "#2b3a2e", rule: "#1f2b22", tab: "#1b241d", track: "#253028",
    text: "#eef3ec", muted: "#9aa79c", lime: "#a6f23b", limeText: "#a6f23b", tint: "rgba(166,242,59,0.09)", onLime: "#0b1009",
  },
  light: {
    card: "#ffffff", card2: "#f3f8f0", border: "#c3d5bb", rule: "#e0eadb", tab: "#edf4e8", track: "#e1eadc",
    text: "#17201a", muted: "#58665c", lime: "#8fd61f", limeText: "#3d7a00", tint: "rgba(143,214,31,0.13)", onLime: "#0b1009",
  },
};

// The cassette keeps its colours in both modes.
const TAPE = { body: "#1c201e", edge: "#3b443e", label: "#f1ecdd", ink: "#16191a", reel: "#f4f4f2", hub: "#202422", tape: "#6b4a33" };

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";
const SANS = "'Segoe UI',-apple-system,Helvetica,Arial,sans-serif";

const css = (p: Palette) => `<style>
text{font-family:${MONO};fill:${p.text}}
.m{fill:${p.muted}}
.g{fill:${p.limeText}}
.k{fill:${TAPE.ink}}
.h{font-family:${SANS};font-weight:900;font-style:italic}
.eq{transform-box:fill-box;transform-origin:bottom;animation:eq 1s ease-in-out infinite alternate}
@keyframes eq{from{transform:scaleY(.45)}to{transform:scaleY(1)}}
.pl{animation:pl .8s ease-in-out infinite alternate}
@keyframes pl{to{opacity:.35}}
.ring{transform-box:fill-box;transform-origin:center;animation:ring 1.8s ease-out infinite}
@keyframes ring{from{transform:scale(1);opacity:.7}to{transform:scale(1.7);opacity:0}}
.seg{animation:seg .35s ease-out both}
@keyframes seg{from{opacity:0}}
.rv{animation:rv .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes rv{from{opacity:0;transform:translateY(8px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>`;

type Ctx = { p: Palette; o: Options; w: number; h: number };

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const pad2 = (x: number) => String(x).padStart(2, "0");
const compact = (x: number) => (x >= 10000 ? `${Math.round(x / 1000)}K` : x >= 1000 ? `${(x / 1000).toFixed(1).replace(/\.0$/, "")}K` : String(x));
// Deterministic "random" in [0, 1), so the same profile always draws the same picture.
const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const textW = (s: string, size: number, ls = 0) => s.length * (size * 0.6 + ls);

const t = (x: number, y: number, size: number, text: string, extra = "") =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${extra}>${esc(text)}</text>`;

// Line icons on a 24-unit grid.
const ICONS: Record<string, string> = {
  list: `<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>`,
  code: `<path d="M8 6 2 12l6 6M16 6l6 6-6 6M14 4l-4 16"/>`,
  box: `<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>`,
  pen: `<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>`,
  bars: `<path d="M6 20v-6M12 20V8M18 20V4"/>`,
  folder: `<path d="M2 6.5A1.5 1.5 0 0 1 3.5 5H9l2 2.5h9.5A1.5 1.5 0 0 1 22 9v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19z"/>`,
  pin: `<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>`,
  link: `<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>`,
  star: `<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>`,
  fork: `<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="12" cy="19" r="2.5"/><path d="M6 7.5v1A3.5 3.5 0 0 0 9.5 12h5A3.5 3.5 0 0 0 18 8.5v-1M12 12v4.5"/>`,
  disc: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>`,
  shuffle: `<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>`,
  repeat: `<path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/>`,
  prev: `<path d="M19 20 9 12l10-8z" fill="currentColor"/><path d="M5 19V5"/>`,
  next: `<path d="m5 4 10 8-10 8z" fill="currentColor"/><path d="M19 5v14"/>`,
};

const icon = (name: string, x: number, y: number, size: number, color: string, width = 2) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n((size / 24) * 100) / 100})" fill="none" stroke="${color}" color="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;

const GITHUB_MARK =
  "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3";

// GitHub's language colours, with a short tag for the badge.
const LANG: Record<string, [string, string]> = {
  TypeScript: ["#3178c6", "TS"], JavaScript: ["#f1e05a", "JS"], Python: ["#3572a5", "PY"], Java: ["#b07219", "JV"],
  Go: ["#00add8", "GO"], Rust: ["#dea584", "RS"], HTML: ["#e34c26", "5"], CSS: ["#663399", "3"], SCSS: ["#c6538c", "SC"],
  "C++": ["#f34b7d", "C+"], C: ["#555555", "C"], "C#": ["#178600", "C#"], Ruby: ["#701516", "RB"], PHP: ["#4f5d95", "PH"],
  Kotlin: ["#a97bff", "KT"], Swift: ["#f05138", "SW"], Shell: ["#89e051", "SH"], Dart: ["#00b4ab", "DT"], Vue: ["#41b883", "VU"],
  "Jupyter Notebook": ["#da5b0b", "JN"], Lua: ["#000080", "LU"], Svelte: ["#ff3e00", "SV"], Elixir: ["#6e4a7e", "EX"],
};
function langBadge(name: string): [string, string, string] {
  const [bg, tag] = LANG[name] ?? ["#6e7781", name.replace(/[^A-Za-z0-9#+]/g, "").slice(0, 2).toUpperCase() || "?"];
  const v = parseInt(bg.slice(1), 16);
  const lum = 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255);
  return [bg, tag, lum > 150 ? "#111" : "#fff"];
}

// A folder-style tab with a title, and the rule it sits on.
function tabTitle(text: string, iconName: string, { p, w }: Ctx): string {
  const tw = textW(text, 13, 1.5) + 58;
  const y = M + 10;
  return (
    `<path d="${roundRect(M + 16, y, tw, 30, [10, 10, 0, 0])}" fill="${p.tab}" stroke="${p.border}" stroke-width="1.2"/>` +
    icon(iconName, M + 30, y + 7, 16, p.text) +
    `<text x="${M + 56}" y="${y + 20}" font-size="13" font-weight="700" letter-spacing="1.5">${esc(text)}</text>` +
    `<line x1="${n(M + 16 + tw)}" y1="${y + 30}" x2="${n(w - M - 16)}" y2="${y + 30}" stroke="${p.rule}" stroke-width="1.2"/>`
  );
}

// Bars that bounce out of step: durations cycle, delays are negative so they start mid-motion.
const eqStyle = (i: number) => `animation-duration:${(0.9 + (i % 5) * 0.15).toFixed(2)}s;animation-delay:-${(rnd(i) * 1.5).toFixed(2)}s`;

// A cassette reel at (cx, cy) that turns once every `dur` seconds.
function reel(cx: number, cy: number, r: number, dur: number): string {
  const teeth = Array.from({ length: 6 }, (_, k) => `<rect x="${n(cx - 2)}" y="${n(cy - r * 0.62)}" width="4" height="${n(r * 0.3)}" rx="1" fill="${TAPE.reel}" transform="rotate(${k * 60} ${n(cx)} ${n(cy)})"/>`).join("");
  return (
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r + 3)}" fill="${TAPE.ink}"/>` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${TAPE.reel}"/>` +
    `<g><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 0.72)}" fill="${TAPE.hub}"/>${teeth}` +
    `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * 0.22)}" fill="${TAPE.reel}"/>` +
    `<animateTransform attributeName="transform" type="rotate" from="0 ${n(cx)} ${n(cy)}" to="360 ${n(cx)} ${n(cy)}" dur="${dur}s" repeatCount="indefinite"/></g>`
  );
}

// Player buttons centred on y; the middle one is the big round play/pause.
function controls(cx: number, y: number, step: number, r: number, p: Palette, playing: boolean): string {
  const s = 18;
  const glyph = playing
    ? `<rect x="${n(cx - 5)}" y="${n(y - 6.5)}" width="3.6" height="13" rx="1" fill="${p.onLime}"/><rect x="${n(cx + 1.4)}" y="${n(y - 6.5)}" width="3.6" height="13" rx="1" fill="${p.onLime}"/>`
    : `<path d="M${n(cx - 4)},${n(y - 7)} L${n(cx + 7)},${n(y)} L${n(cx - 4)},${n(y + 7)} Z" fill="${p.onLime}"/>`;
  return (
    icon("shuffle", cx - 2 * step - s / 2, y - s / 2, s, p.text) +
    icon("prev", cx - step - s / 2, y - s / 2, s, p.text) +
    `<circle cx="${n(cx)}" cy="${n(y)}" r="${r}" fill="none" stroke="${p.lime}" stroke-width="2" class="ring"/>` +
    `<circle cx="${n(cx)}" cy="${n(y)}" r="${r}" fill="${p.lime}"/>` +
    glyph +
    icon("next", cx + step - s / 2, y - s / 2, s, p.text) +
    icon("repeat", cx + 2 * step - s / 2, y - s / 2, s, p.text)
  );
}

const RENDER: Record<BlockId, (d: Profile, c: Ctx) => string> = {
  header(d, { p, o, w }) {
    const out = [
      `<circle cx="${M + 22}" cy="${M + 18}" r="5.5" fill="#ff5f57"/><circle cx="${M + 40}" cy="${M + 18}" r="5.5" fill="#febc2e"/><circle cx="${M + 58}" cy="${M + 18}" r="5.5" fill="#28c840"/>`,
      `<line x1="${M + 1}" y1="${M + 34}" x2="${w - M - 1}" y2="${M + 34}" stroke="${p.rule}" stroke-width="1.2"/>`,
      `<text x="${L + 8}" y="88" font-size="42" letter-spacing="1" class="h">DEV <tspan fill="${p.limeText}">MIXTAPE</tspan></text>`,
      `<path d="M${L + 9},${101} l9,5.5 -9,5.5z" fill="${p.limeText}"/>`,
      t(L + 26, 112, 14, fit(o.tagline, 440, 14, 0.66), `letter-spacing="1"`),
    ];
    // Waveform on the right, mirrored around a middle line, quiet at the edges.
    const x0 = 540, x1 = w - L, mid = 82, count = 52;
    const step = (x1 - x0) / count;
    const seed = hash(d.login);
    for (let i = 0; i < count; i++) {
      const env = Math.sin((Math.PI * (i + 0.5)) / count) ** 1.4;
      const hh = Math.max(3, (6 + rnd(seed + i) * 40) * env);
      out.push(`<rect class="eq" x="${n(x0 + i * step)}" y="${n(mid - hh / 2)}" width="${n(step * 0.55)}" height="${n(hh)}" rx="1" fill="${p.lime}" style="transform-origin:center;${eqStyle(i)}"/>`);
    }
    return out.join("");
  },

  player(d, c) {
    const { p, o, w } = c;
    const top = d.repos[0];
    const bx = 38, by = 24, bw = w - 76, bh = 172; // cassette body
    const lx = bx + 16, ly = by + 14, lw = bw - 32, lh = 112; // label
    const out = [
      `<defs><clipPath id="lbl"><rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="9"/></clipPath>` +
        `<linearGradient id="tp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a1f"/><stop offset=".5" stop-color="${TAPE.tape}"/><stop offset="1" stop-color="#3a2a1f"/></linearGradient></defs>`,
      `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="14" fill="${TAPE.body}" stroke="${TAPE.edge}" stroke-width="2"/>`,
      ...[[bx + 10, by + 10], [bx + bw - 10, by + 10], [bx + 10, by + bh - 10], [bx + bw - 10, by + bh - 10]].map(
        ([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="#555c57" stroke="#111" stroke-width="1"/>`
      ),
      `<rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="9" fill="${TAPE.label}"/>`,
      // Diagonal stripes in the label's top-right corner.
      `<g clip-path="url(#lbl)">` +
        `<rect x="${lx}" y="${ly}" width="${lw}" height="24" fill="${p.lime}"/>` +
        [0, 1, 2, 3].map((k) => `<path d="M${lx + lw - 62 + k * 18},${ly + lh} l46,-${lh - 24} h${k % 2 ? 9 : 12} l-46,${lh - 24}z" fill="${k % 2 ? TAPE.ink : p.lime}"/>`).join("") +
        `</g>`,
      `<rect x="${lx + 10}" y="${ly + 6}" width="20" height="12" rx="2" fill="none" stroke="${TAPE.ink}" stroke-width="1.6"/><circle cx="${lx + 16}" cy="${ly + 12}" r="2" fill="${TAPE.ink}"/><circle cx="${lx + 24}" cy="${ly + 12}" r="2" fill="${TAPE.ink}"/>`,
      t(lx + 38, ly + 17, 11, "SIDE A · GITHUB MIXTAPE", `font-weight="700" letter-spacing="1" class="k"`),
      t(lx + 12, ly + 46, 19, fit(d.name, lw - 90, 19), `font-weight="700" class="k"`),
      t(lx + 12, ly + 62, 9.5, fit(o.subtitle, lw - 100, 9.5), `class="k" letter-spacing="0.5"`),
    ];
    // Reel window: the tape between two turning reels.
    const ry = ly + 88, r1 = lx + 52, r2 = lx + lw - 110;
    out.push(`<rect x="${r1 - 26}" y="${ry - 20}" width="${r2 - r1 + 52}" height="40" rx="20" fill="${TAPE.ink}"/>`);
    out.push(`<rect x="${r1 + 10}" y="${ry - 9}" width="${r2 - r1 - 20}" height="18" fill="url(#tp)"/>`);
    out.push(reel(r1, ry, 15, 2.2), reel(r2, ry, 15, 2.2));
    // The bottom tab with its guide holes.
    const ty = by + bh;
    out.push(`<path d="M${bx + 70},${ty} L${bx + 84},${ty - 30} H${bx + bw - 84} L${bx + bw - 70},${ty}" fill="#151816" stroke="${TAPE.edge}" stroke-width="1.5"/>`);
    for (const k of [-1, 0, 1]) out.push(`<circle cx="${n(bx + bw / 2 + k * 60)}" cy="${ty - 14}" r="${k ? 4 : 3}" fill="#0a0b0a" stroke="#3d4540"/>`);

    // Now playing, the progress bar and the buttons.
    const len = total(d);
    const time = `${pad2(Math.floor(len / 60) % 60)}:${pad2(len % 60)}`;
    const px0 = bx, px1 = bx + bw, py = 252;
    out.push(`<path d="M${bx + 1},${210} l7,4.5 -7,4.5z" fill="${p.limeText}"/>`);
    out.push(t(bx + 14, 218, 10, "NOW PLAYING", `letter-spacing="1.5" font-weight="700" class="g"`));
    out.push(t(bx, 238, 15, fit(top ? top.name : "untitled-demo", bw - 70, 15), `font-weight="700"`));
    out.push(t(px1, 238, 12, time, `text-anchor="end" class="m"`));
    out.push(`<rect x="${px0}" y="${py - 2}" width="${bw}" height="4" rx="2" fill="${p.track}"/>`);
    // Static state is 65% played; the animation loops it from 0 to the end over 14 seconds.
    const played = n(bw * 0.65);
    out.push(`<rect x="${px0}" y="${py - 2}" width="${played}" height="4" rx="2" fill="${p.lime}"><animate attributeName="width" values="0;${bw}" dur="14s" repeatCount="indefinite"/></rect>`);
    out.push(`<circle cx="${n(px0 + played)}" cy="${py}" r="6" fill="${p.lime}"><animate attributeName="cx" values="${px0};${px1}" dur="14s" repeatCount="indefinite"/></circle>`);
    out.push(controls(w / 2, 276, 52, 14, p, true));
    return out.join("");
  },

  tracklist(d, c) {
    const { p, w } = c;
    const right = w - L;
    const out = [
      icon("list", L + 2, 30, 20, p.text),
      t(L + 36, 46, 14, "TRACKLIST", `font-weight="700" letter-spacing="3"`),
      `<line x1="${L}" y1="60" x2="${right}" y2="60" stroke="${p.rule}" stroke-width="1.2"/>`,
    ];
    if (d.repos.length === 0) out.push(t(L + 6, 96, 13, "Side A is still blank.", `class="m"`));
    d.repos.slice(0, 5).forEach((r, i) => {
      const y = 70 + i * 42;
      const cy = y + 17;
      const on = i === 0;
      if (on) out.push(`<rect x="${L - 6}" y="${y}" width="${right - L + 12}" height="34" rx="7" fill="${p.tint}" stroke="${p.limeText}" stroke-width="1.5"/>`);
      out.push(t(L + 6, cy + 5, 13, pad2(i + 1), on ? `class="g"` : `class="m"`));
      if (on) {
        [8, 14, 6, 11].forEach((hh, k) =>
          out.push(`<rect class="eq" x="${L + 42 + k * 5}" y="${cy + 7 - hh}" width="3.4" height="${hh}" fill="${p.limeText}" style="${eqStyle(k + 3)}"/>`)
        );
      } else out.push(icon(i % 2 ? "code" : "box", L + 40, cy - 9, 18, p.limeText));
      const stars = `★ ${compact(r.stars)}`;
      out.push(t(L + 74, cy + 5, 14, fit(r.name, right - L - 84 - textW(stars, 12), 14), `font-weight="${on ? 700 : 500}"`));
      out.push(t(right - 6, cy + 5, 12, stars, on ? `text-anchor="end" class="g"` : `text-anchor="end" class="m"`));
    });
    return out.join("");
  },

  equalizer(d, { p, w, h }) {
    const unit = d.weeksUnit === "contributions" ? "CONTRIBUTIONS" : "PUSHES";
    const out = [
      icon("bars", L - 2, 28, 18, p.limeText, 2.6),
      t(L + 26, 42, 12, `EQUALIZER · ${d.weeks.length} WEEKS OF ${unit}`, `letter-spacing="1.5" font-weight="700"`),
    ];
    const x0 = L + 4, x1 = 690, base = h - M - 18, ch = 50;
    const nW = Math.max(1, d.weeks.length);
    const gap = 3;
    const bw = (x1 - x0 - gap * (nW - 1)) / nW;
    const pk = Math.max(1, ...d.weeks);
    d.weeks.forEach((v, i) => {
      const hh = v === 0 ? 4 : Math.max(8, (ch * v) / pk);
      out.push(`<rect class="eq" x="${n(x0 + i * (bw + gap))}" y="${n(base - hh)}" width="${n(bw)}" height="${n(hh)}" fill="${p.lime}" fill-opacity="${v === 0 ? 0.45 : n(0.6 + (0.4 * v) / pk)}" style="${eqStyle(i)}"/>`);
    });
    out.push(`<line x1="712" y1="${M + 22}" x2="712" y2="${h - M - 18}" stroke="${p.border}" stroke-width="1.5"/>`);
    const sum = String(total(d));
    out.push(t(762, 74, sum.length > 5 ? 22 : 28, sum, `text-anchor="middle" font-weight="800" class="g"`));
    out.push(t(762, 96, 11, "TOTAL", `text-anchor="middle" letter-spacing="2"`));
    return out.join("");
  },

  liner(d, c) {
    const { p, w } = c;
    const ax = L + 6, ay = 58, as = 92;
    const out = [
      tabTitle("LINER NOTES", "pen", c),
      `<defs><clipPath id="av"><rect x="${ax}" y="${ay}" width="${as}" height="${as}" rx="12"/></clipPath></defs>`,
    ];
    if (d.avatar) out.push(`<image href="${d.avatar}" x="${ax}" y="${ay}" width="${as}" height="${as}" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`);
    else
      out.push(
        `<rect x="${ax}" y="${ay}" width="${as}" height="${as}" rx="12" fill="${p.tab}"/>` +
          `<g clip-path="url(#av)"><circle cx="${ax + as / 2}" cy="${ay + 36}" r="17" fill="${p.muted}"/><path d="M${ax + 14},${ay + as} Q${ax + 14},${ay + 58} ${ax + as / 2},${ay + 57} Q${ax + as - 14},${ay + 58} ${ax + as - 14},${ay + as}Z" fill="${p.muted}"/></g>`
      );
    out.push(`<rect x="${ax}" y="${ay}" width="${as}" height="${as}" rx="12" fill="none" stroke="${TAPE.label}" stroke-width="2.5"/>`);
    out.push(`<line x1="${ax + as + 20}" y1="${ay + 6}" x2="${ax + as + 20}" y2="${ay + as - 6}" stroke="${p.border}" stroke-width="1.5"/>`);

    const tx = ax + as + 40;
    const tw = 620 - tx;
    out.push(t(tx, ay + 20, 22, fit(d.name, tw, 22), `font-weight="700" letter-spacing="1"`));
    const bio = d.bio || `@${d.login} · building things on GitHub.`;
    wrap(bio, tw, 12.5, 2).forEach((line, i) => out.push(t(tx, ay + 44 + i * 18, 12.5, line)));

    // Meta line: location | followers | repositories.
    const metas: [string, string][] = [];
    if (d.location) metas.push(["pin", fit(d.location, 180, 11.5)]);
    metas.push(["github", `${d.followers} followers`], ["link", `${d.publicRepos} repositories`]);
    let mx = tx;
    const my = ay + as - 4;
    metas.forEach(([ic, label], i) => {
      if (i > 0) {
        out.push(`<line x1="${n(mx)}" y1="${my - 12}" x2="${n(mx)}" y2="${my + 3}" stroke="${p.border}" stroke-width="1.3"/>`);
        mx += 14;
      }
      out.push(ic === "github" ? `<path transform="translate(${n(mx)} ${my - 12}) scale(0.62)" d="${GITHUB_MARK}" fill="${p.text}"/>` : icon(ic, mx, my - 12, 15, p.text));
      out.push(t(mx + 22, my, 11.5, label));
      mx += 22 + textW(label, 11.5) + 14;
    });

    // Barcode sticker with a strip of tape.
    const sx = w - L - 150, sy = 78;
    const seed = hash(d.login);
    let bars = "";
    for (let bx = 0; bx < 116; ) {
      const bw = 1 + Math.floor(rnd(seed + bx) * 3);
      if (rnd(seed + bx * 7) > 0.35) bars += `<rect x="${sx + 14 + bx}" y="${sy + 10}" width="${bw}" height="${rnd(seed + bx * 3) > 0.85 ? 34 : 30}" fill="${TAPE.ink}"/>`;
      bx += bw + 1;
    }
    out.push(
      `<g transform="rotate(-7 ${sx + 72} ${sy + 28})"><rect x="${sx}" y="${sy}" width="144" height="56" rx="4" fill="${TAPE.label}"/>${bars}</g>` +
        `<rect x="${sx + 110}" y="${sy - 18}" width="46" height="20" fill="${p.lime}" fill-opacity="0.75" transform="rotate(32 ${sx + 133} ${sy - 8})"/>`
    );
    return out.join("");
  },

  genres(d, c) {
    const { p, w } = c;
    const right = w - L;
    const out = [tabTitle("GENRES · TECH STACK", "code", c)];
    if (d.languages.length === 0) out.push(t(L, 84, 12, "No genres on this tape yet.", `class="m"`));
    const SEG = 12, sx = L + 136, sw = 11, sg = 3;
    d.languages.slice(0, 5).forEach((lang, i) => {
      const y = 74 + i * 24;
      const [bg, tag, fg] = langBadge(lang.name);
      out.push(`<rect x="${L}" y="${y - 12}" width="17" height="17" rx="3" fill="${bg}"/>`);
      out.push(t(L + 8.5, y + 1, tag.length > 1 ? 8 : 10, tag, `text-anchor="middle" font-weight="800" fill="${fg}" style="fill:${fg}"`));
      out.push(t(L + 26, y + 1, 12, fit(lang.name, sx - L - 34, 12), `font-weight="600"`));
      const lit = lang.share > 0 ? Math.max(1, Math.round(lang.share * SEG)) : 0;
      for (let k = 0; k < SEG; k++) {
        const x = sx + k * (sw + sg);
        out.push(
          k < lit
            ? `<rect class="seg" x="${x}" y="${y - 10}" width="${sw}" height="12" rx="2" fill="${p.lime}" style="animation-delay:${(i * 0.12 + k * 0.05).toFixed(2)}s"/>`
            : `<rect x="${x}" y="${y - 10}" width="${sw}" height="12" rx="2" fill="${p.track}"/>`
        );
      }
      out.push(t(right, y + 1, 12, `${Math.round(lang.share * 100)}%`, `text-anchor="end"`));
    });
    return out.join("");
  },

  stats(d, c) {
    const { p, w } = c;
    const unit = d.weeksUnit === "contributions" ? "Contributions" : "Pushes";
    const tiles: [string, number, string][] = [
      ["star", d.stars, "Total Stars"],
      ["fork", d.forks, "Total Forks"],
      ["disc", d.publicRepos, "Repositories"],
      ["bars", total(d), unit],
    ];
    const out = [tabTitle("MIXTAPE STATS", "bars", c)];
    const gap = 12, tw = (w - 2 * L - gap) / 2, th = 54;
    tiles.forEach(([ic, value, label], i) => {
      const x = L + (i % 2) * (tw + gap);
      const y = 62 + Math.floor(i / 2) * (th + 12);
      out.push(`<rect x="${n(x)}" y="${y}" width="${n(tw)}" height="${th}" rx="8" fill="${p.tint}" stroke="${p.limeText}" stroke-opacity="0.6" stroke-width="1.4"/>`);
      out.push(icon(ic, x + 14, y + 14, 26, p.limeText, 2.2));
      out.push(t(x + 54, y + 26, 20, compact(value), `font-weight="800"`));
      out.push(t(x + 54, y + 43, 11, label, `class="m"`));
    });
    return out.join("");
  },

  tracks(d, c) {
    const { p, w } = c;
    const right = w - L;
    const out = [tabTitle("THE TRACKS · LATEST BUILDS", "folder", c)];
    if (d.repos.length === 0) out.push(t(L + 6, 90, 13, "No public tracks released yet.", `class="m"`));
    d.repos.slice(0, 5).forEach((r, i) => {
      const y = 62 + i * 38;
      const cy = y + 18;
      const row = [
        `<rect x="${L + 4}" y="${cy - 11}" width="40" height="22" rx="6" fill="${p.tint}" stroke="${p.limeText}" stroke-opacity="0.6"/>`,
        `<circle cx="${L + 24}" cy="${cy}" r="7" fill="none" stroke="${p.limeText}" stroke-width="2"/><circle cx="${L + 24}" cy="${cy}" r="2.6" fill="${p.limeText}"/>`,
        t(L + 60, cy + 5, 14, fit(r.name, 150, 14), `font-weight="700"`),
        t(L + 222, cy + 4, 11.5, fit(r.description || "A track in progress", 330, 11.5), `class="m"`),
        `<rect x="${right - 210}" y="${cy - 9}" width="58" height="18" rx="9" fill="none" stroke="${p.limeText}" stroke-width="1.3"/>`,
        t(right - 181, cy + 4, 10, "Public", `text-anchor="middle"`),
        icon("star", right - 128, cy - 8, 16, p.text, 1.8),
        t(right - 106, cy + 5, 12, compact(r.stars)),
        icon("fork", right - 58, cy - 8, 16, p.text, 1.8),
        t(right - 36, cy + 5, 12, compact(r.forks)),
      ];
      if (i > 0) out.push(`<line x1="${L + 56}" y1="${y}" x2="${right}" y2="${y}" stroke="${p.rule}" stroke-width="1.2"/>`);
      out.push(`<g class="rv" style="animation-delay:${(0.1 + i * 0.08).toFixed(2)}s">${row.join("")}</g>`);
    });
    return out.join("");
  },

  footer(d, { p, o, w, h }) {
    const cy = h / 2;
    return [
      `<path transform="translate(${L - 4} ${cy - 13}) scale(1.08)" d="${GITHUB_MARK}" fill="${p.text}"/>`,
      t(L + 34, cy + 5, 13, fit(`GITHUB · @${d.login.toUpperCase()}`, 240, 13, 0.66), `letter-spacing="0.6" font-weight="600"`),
      `<line x1="302" y1="${cy - 16}" x2="302" y2="${cy + 16}" stroke="${p.border}" stroke-width="1.5"/>`,
      controls(404, cy, 38, 17, p, false),
      `<line x1="506" y1="${cy - 16}" x2="506" y2="${cy + 16}" stroke="${p.border}" stroke-width="1.5"/>`,
      t(w - L, cy + 5, 12, fit(o.footer, w - L - 524, 12, 0.66), `text-anchor="end" letter-spacing="0.4" font-weight="600"`),
    ].join("");
  },
};

function card(id: BlockId, d: Profile, p: Palette, o: Options): string {
  const { w, h } = BLOCKS[id];
  return (
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.card}"/><stop offset="1" stop-color="${p.card2}"/></linearGradient></defs>` +
    `<rect x="${M}" y="${M}" width="${n(w - 2 * M)}" height="${h - 2 * M}" rx="14" fill="url(#bg)" stroke="${p.border}" stroke-width="1.5"/>` +
    RENDER[id](d, { p, o, w, h })
  );
}

export const mixtape: Theme = {
  name: "Dev Mixtape",
  description: "A cassette with spinning reels playing your latest repo, a tracklist, a contribution equalizer and liner notes.",
  tags: ["Animated", "Retro", "Dark & light"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["player", "tracklist"], ["equalizer"], ["liner"], ["genres", "stats"], ["tracks"], ["footer"]],
  options: [
    { id: "tagline", label: "Header tagline", default: "CODE · BUILD · EXPLORE · REPEAT", blocks: ["header"] },
    { id: "subtitle", label: "Cassette subtitle", default: "DEVELOPER · BUILDER · EXPLORER", blocks: ["player"] },
    { id: "footer", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PALETTES[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return svgDoc(w, h, css(p) + card(id as BlockId, d, p, o));
  },
};
