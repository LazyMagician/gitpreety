import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// The offline-browser runner game as a dev dashboard: a pixel dino runs along your last 26 weeks.
// Low-activity stretches are cacti it has to jump; busy stretches are stars it grabs on the way.
// Everything is drawn in ink on white cards (inverted in dark mode), like the game itself.

const FULL = 820;
const M = 6; // transparent margin around each card

const BLOCKS = {
  header: { w: FULL, h: 124, label: "Header" },
  journey: { w: FULL, h: 252, label: "Contribution journey" },
  stack: { w: 430, h: 222, label: "Tech stack · languages" },
  stats: { w: 390, h: 222, label: "Game stats" },
  repos: { w: FULL, h: 192, label: "Repositories" },
  footer: { w: FULL, h: 58, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

// Web fonts can't load inside a README image; these are the closest common system faces.
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'Courier New',monospace";
const SANS = "'Segoe UI','Helvetica Neue',Arial,sans-serif";

type Palette = { card: string; ink: string; muted: string; soft: string; track: string; green: string; heat: string[] };
const PAL: Record<Mode, Palette> = {
  light: {
    card: "#ffffff",
    ink: "#1f1f1f",
    muted: "#535353",
    soft: "#f4f4f4",
    track: "#d4d6da",
    green: "#0d5c1d",
    heat: ["#e4e6e9", "#c6c9ce", "#9ca1a8", "#62676e", "#2d3034"],
  },
  dark: {
    card: "#0d1117",
    ink: "#e8e8e8",
    muted: "#a3a3a3",
    soft: "#161b22",
    track: "#30363d",
    green: "#3fb950",
    heat: ["#1c2128", "#363c44", "#59606a", "#8d949d", "#d0d4d9"],
  },
};

// The runner scene: the dino stands still and the world scrolls past it, one loop every RUN_T s.
const RUN_T = 6;
const MARKERS = 9; // the 26 weeks in this many stretches, one cactus or star each
const JUMP = 0.3; // half the time in the air, in seconds (stretches are 0.67s apart)
const JUMP_H = 44;

const css = (p: Palette) => `<style>
text{font-family:${SANS};fill:${p.ink}}
.mono{font-family:${MONO}}
.b{font-weight:700}
.mut{fill:${p.muted}}
.cursor{animation:blink 1s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0}}
.legA{animation:legA .24s steps(1) infinite}
.legB{animation:legB .24s steps(1) infinite}
@keyframes legA{0%,49%{opacity:1}50%,100%{opacity:0}}
@keyframes legB{0%,49%{opacity:0}50%,100%{opacity:1}}
.speed{animation:speed .5s linear infinite}
.s2{animation-delay:-.17s}.s3{animation-delay:-.33s}
@keyframes speed{0%{transform:translateX(6px);opacity:0}30%{opacity:1}100%{transform:translateX(-10px);opacity:0}}
.cloud{animation:cloud 22s linear infinite}
@keyframes cloud{from{transform:translateX(0)}to{transform:translateX(-860px)}}
.grow{transform-box:fill-box;transform-origin:left;animation:grow 1.2s ease-out both}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.egg{transform-box:fill-box;transform-origin:50% 90%;animation:wobble 3s ease-in-out infinite}
@keyframes wobble{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-12deg)}84%{transform:rotate(10deg)}92%{transform:rotate(-5deg)}}
.pop{transform-box:fill-box;transform-origin:center;animation:pop .6s ease-out both}
@keyframes pop{0%{transform:scale(.85)}70%{transform:scale(1.04)}100%{transform:scale(1)}}
.sig{animation:sig 2.4s steps(1) infinite}
@keyframes sig{0%,24%{opacity:.15}25%,100%{opacity:1}}
.sig2{animation-delay:.3s}.sig3{animation-delay:.6s}
</style>`;

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const activeWeeks = (d: Profile) => d.weeks.filter((w) => w > 0).length;
const short = (k: number) =>
  k >= 1e6 ? `${+(k / 1e6).toFixed(1)}M` : k >= 1e3 ? `${+(k / 1e3).toFixed(1)}K` : String(k);

// ---------------------------------------------------------------------------------------------
// Pixel art. Each picture is rows of '#' (ink) and anything else (empty); runs of '#' on a row
// become one rect, so the SVG stays small.

function pixels(rows: string[], px: number, fill: string, x = 0, y = 0): string {
  const out: string[] = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== "#") continue;
      let e = c;
      while (row[e + 1] === "#") e++;
      out.push(`<rect x="${n(x + c * px)}" y="${n(y + r * px)}" width="${n((e - c + 1) * px)}" height="${n(px)}"/>`);
      c = e;
    }
  });
  return `<g fill="${fill}">${out.join("")}</g>`;
}

const DINO = [
  "           ########",
  "          ## #######",
  "          ##########",
  "          ##########",
  "          #####",
  "          ########",
  "#        #####",
  "#       ########",
  "##     ######  #",
  "###   #######",
  "#############",
  " ###########",
  "  #########",
  "   #######",
];
// Two leg frames, swapped every few frames so it runs.
const LEGS_A = ["    ##  ##", "    #", "    ##"];
const LEGS_B = ["    ##  ##", "         #", "         ##"];
const DINO_COLS = 20;
const DINO_ROWS = DINO.length + LEGS_A.length;

const CACTUS = [
  "   ###",
  "   ###",
  "   ### #",
  "#  ### #",
  "#  ### #",
  "#  #####",
  "#  ###",
  "######",
  "   ###",
  "   ###",
  "   ###",
  "   ###",
];
const CACTUS_COLS = 8;

const CLOUD = ["     ####", "   ##    ##", " ##        ###", "#             #", "################"];

function dino(px: number, ink: string, x: number, y: number): string {
  const legY = y + DINO.length * px;
  return (
    pixels(DINO, px, ink, x, y) +
    `<g class="legA">${pixels(LEGS_A, px, ink, x, legY)}</g>` +
    `<g class="legB">${pixels(LEGS_B, px, ink, x, legY)}</g>`
  );
}

// An outlined five-point star centred on (cx, cy).
function star(cx: number, cy: number, r: number, stroke: string, sw = 2, fill = "none"): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    pts.push(`${n(cx + rr * Math.cos(a))},${n(cy + rr * Math.sin(a))}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}

// Keyframes for a body that jumps (a parabola, nine points) each time something reaches it.
// `hits` are the moments, as fractions of the loop; `air` is half the airtime, also a fraction.
function jumpKeyframes(name: string, hits: number[], air: number, height: number): string {
  const frames: [number, number][] = [[0, 0]];
  for (const t of hits) {
    for (let k = 0; k <= 8; k++) {
      const s = k / 4 - 1; // -1 … 1
      frames.push([t + s * air, -height * (1 - s * s)]);
    }
  }
  frames.push([1, 0]);
  const kept = frames
    .filter(([t]) => t >= 0 && t <= 1)
    .sort((a, b) => a[0] - b[0])
    .map(([t, y]) => `${+(t * 100).toFixed(2)}%{transform:translateY(${n(y)}px)}`);
  return `@keyframes ${name}{${kept.join("")}}`;
}

// Icons, drawn on a 24×24 grid and placed with translate/scale.
const icon = (x: number, y: number, size: number, stroke: string, body: string) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24)})" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const ICON = {
  calendar: `<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M7 14h.01M12 14h.01M17 14h.01M7 18h.01M12 18h.01" stroke-width="2.6"/>`,
  code: `<path d="M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16"/>`,
  pad: `<path d="M6 7h12a4 4 0 0 1 4 4l.6 5.4a2.5 2.5 0 0 1-4.6 1.6L16 15H8l-2 3a2.5 2.5 0 0 1-4.6-1.6L2 11a4 4 0 0 1 4-4z"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r=".6"/><circle cx="18" cy="13" r=".6"/>`,
  fork: `<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="19" r="2.5"/><path d="M6 7.5v9M18 7.5v1a4 4 0 0 1-4 4H9a3 3 0 0 0-3 3"/>`,
  commit: `<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2" stroke-width="4"/>`,
  bars: `<path d="M5 20v-6M12 20V8M19 20V4" stroke-width="4"/>`,
  folder: `<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
  user: `<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>`,
};
const GITHUB_MARK =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z";

// A spotted dino egg, 22×28, wobbling now and then.
const egg = (x: number, y: number, ink: string, card: string, delay: number) =>
  `<g transform="translate(${n(x)} ${n(y)})"><g class="egg" style="animation-delay:${delay}s">` +
  `<path d="M11 1C5 1 1 10 1 17a10 10 0 0 0 20 0C21 10 17 1 11 1z" fill="${card}" stroke="${ink}" stroke-width="2"/>` +
  `<g fill="${ink}"><circle cx="7" cy="12" r="1.6"/><circle cx="14" cy="9" r="1.2"/><circle cx="15" cy="17" r="1.8"/><circle cx="8" cy="21" r="1.3"/><circle cx="12" cy="14" r=".9"/></g>` +
  `</g></g>`;

const card = (p: Palette, w: number, h: number, r = 16) =>
  `<rect x="${M + 1.5}" y="${M + 1.5}" width="${n(w - 2 * M - 3)}" height="${n(h - 2 * M - 3)}" rx="${r}" fill="${p.card}" stroke="${p.ink}" stroke-width="3"/>`;

// Clips content to the inside of a card. Text widths are only estimated.
const inside = (w: number, h: number, body: string) =>
  `<clipPath id="in"><rect x="${M + 6}" y="${M + 6}" width="${n(w - 2 * M - 12)}" height="${n(h - 2 * M - 12)}"/></clipPath>` +
  `<g clip-path="url(#in)">${body}</g>`;

// A title row: an icon, a bold heading and, after a dot, a lighter part.
function heading(p: Palette, x: number, y: number, ic: string, bold: string, light = "") {
  const bw = bold.length * 10.6;
  return (
    icon(x, y - 22, 30, p.ink, ic) +
    `<text x="${x + 44}" y="${y}" font-size="20" class="b">${esc(bold)}</text>` +
    (light ? `<text x="${n(x + 44 + bw + 10)}" y="${y}" font-size="15">· ${esc(light)}</text>` : "")
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEK = 7 * 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------------------------

const RENDER: Record<BlockId, (d: Profile, o: Options, p: Palette, w: number, h: number) => string> = {
  header(d, o, p, w, h) {
    const pillW = 164;
    const pillX = w - M - 14 - pillW;
    const sub = `> ${d.bio || "Building projects, one jump at a time."}`;
    const subText = fit(sub, w - 80, 14, 0.6);
    const curX = 34 + subText.length * 8.4 + 4;
    return (
      card(p, w, h, 18) +
      // Window controls and the title bar's rule, which stops at the status pill.
      [30, 50, 70].map((cx) => `<circle cx="${cx}" cy="24" r="6" fill="none" stroke="${p.ink}" stroke-width="2.2"/>`).join("") +
      `<path d="M${M + 1.5} 40 H${pillX - 8}" stroke="${p.ink}" stroke-width="3"/>` +
      `<rect x="${pillX}" y="${M + 8}" width="${pillW}" height="30" rx="15" fill="${p.card}" stroke="${p.ink}" stroke-width="2.2"/>` +
      // A wifi sign whose bars keep dropping out, with a slash through it.
      `<g transform="translate(${pillX + 14} ${M + 12}) scale(.9)" fill="none" stroke="${p.ink}" stroke-width="2" stroke-linecap="round">` +
      `<path class="sig sig3" d="M2 8.5a14 14 0 0 1 20 0"/><path class="sig sig2" d="M5.5 12a9 9 0 0 1 13 0"/><path class="sig" d="M9 15.5a4 4 0 0 1 6 0"/>` +
      `<circle cx="12" cy="19" r="1" fill="${p.ink}"/><path d="M3 3l18 18"/></g>` +
      `<text x="${pillX + 44}" y="${M + 28}" font-size="13" class="mono">Offline Mode</text>` +
      inside(
        w,
        h,
        `<text x="34" y="82" font-size="28" class="mono b" letter-spacing="1">${esc(fit(o.title, w - 70, 28, 0.62))}</text>` +
          `<text x="34" y="106" font-size="14" class="mono">${esc(subText)}</text>` +
          `<rect class="cursor" x="${n(curX)}" y="95" width="8" height="13" fill="${p.ink}"/>`
      )
    );
  },

  journey(d, _o, p, w, h) {
    const out: string[] = [card(p, w, h)];
    out.push(icon(30, 22, 34, p.ink, ICON.calendar));
    out.push(`<text x="78" y="42" font-size="20" class="b">Contribution Journey</text>`);
    const unit = d.weeksUnit === "contributions" ? "contributions" : "pushes";
    out.push(`<text x="78" y="62" font-size="13">My ${unit} over the last ${d.weeks.length} weeks</text>`);

    // Totals pill, top right.
    const sum = total(d);
    const a = String(sum);
    const b = String(activeWeeks(d));
    const label1 = d.weeksUnit === "contributions" ? "Contributions" : "Pushes";
    const pw = 64 + a.length * 11 + label1.length * 7 + 26 + 40 + b.length * 11 + 92;
    const px = w - M - 16 - pw;
    out.push(`<rect x="${n(px)}" y="22" width="${n(pw)}" height="36" rx="18" fill="${p.card}" stroke="${p.ink}" stroke-width="2.2"/>`);
    let cx = px + 14;
    out.push(star(cx + 10, 40, 10, p.ink, 2));
    cx += 28;
    out.push(`<text x="${n(cx)}" y="47" font-size="19" class="b">${a}</text>`);
    cx += a.length * 11 + 8;
    out.push(`<text x="${n(cx)}" y="46" font-size="13">${label1}</text>`);
    cx += label1.length * 7 + 14;
    out.push(`<path d="M${n(cx)} 30 V50" stroke="${p.ink}" stroke-width="2"/>`);
    cx += 12;
    out.push(icon(cx, 29, 22, p.ink, ICON.calendar));
    cx += 30;
    out.push(`<text x="${n(cx)}" y="47" font-size="19" class="b">${b}</text>`);
    cx += b.length * 11 + 8;
    out.push(`<text x="${n(cx)}" y="46" font-size="13">Active Weeks</text>`);

    // --- The runner scene -------------------------------------------------------------------
    const X0 = 26;
    const X1 = w - 26;
    const GROUND = 150;
    const DPX = 2.4;
    const dinoX = 64;
    const dinoW = DINO_COLS * DPX;
    const dinoMid = dinoX + dinoW * 0.5;

    // Stretches of weeks, oldest first. Busier than the average week is a star, else a cactus.
    const weeks = d.weeks.length ? d.weeks : [0];
    const avg = total(d) / weeks.length;
    const stretches = Array.from({ length: MARKERS }, (_, i) => {
      const from = Math.floor((i * weeks.length) / MARKERS);
      const to = Math.max(from + 1, Math.floor(((i + 1) * weeks.length) / MARKERS));
      const slice = weeks.slice(from, to);
      const s = slice.reduce((x, y) => x + y, 0);
      return { sum: s, star: avg > 0 && s / slice.length >= avg };
    });

    // Every marker runs the same loop from START (off the right edge) to END (off the left),
    // shifted by a negative delay so stretch i reaches the dino at (i + .5) / MARKERS of the loop.
    const START = X1 + 20;
    const END = X0 - 40;
    const L = START - END;
    const fHit = (START - dinoMid) / L; // how far into its own loop a marker meets the dino
    const hitAt = (i: number) => (i + 0.5) / MARKERS;
    const delay = (i: number) => -((((fHit - hitAt(i)) % 1) + 1) % 1) * RUN_T;
    const air = JUMP / RUN_T;
    const pps = L / RUN_T; // pixels per second the world moves
    const HW = X1 - X0; // the calendar strip spans the scene
    const span = HW / MARKERS;

    const styles = [
      `.m{animation:world ${RUN_T}s linear infinite}`,
      `@keyframes world{from{transform:translateX(0)}to{transform:translateX(${-n(L)}px)}}`,
      jumpKeyframes("jump", stretches.flatMap((s, i) => (s.star ? [] : [hitAt(i)])), air, JUMP_H),
      `.jump{animation:jump ${RUN_T}s linear infinite}`,
      // A star vanishes with a flash where it meets the dino, and its count floats up.
      `.grab{transform-box:fill-box;transform-origin:center;animation:grab ${RUN_T}s linear infinite}`,
      `@keyframes grab{0%,${n(fHit * 100 - 0.5)}%{transform:scale(1);opacity:1}${n(fHit * 100 + 3)}%{transform:scale(1.9);opacity:0}100%{transform:scale(1.9);opacity:0}}`,
      `.plus{animation:plus ${RUN_T}s linear infinite}`,
      `@keyframes plus{0%,${n(fHit * 100)}%{transform:translateY(0);opacity:0}${n(fHit * 100 + 2)}%{opacity:1}${n(fHit * 100 + 12)}%{transform:translateY(-26px);opacity:0}100%{opacity:0}}`,
      `.dots{animation:dots ${n(12 / pps)}s linear infinite}`,
      `@keyframes dots{from{stroke-dashoffset:0}to{stroke-dashoffset:12}}`,
      // The highlight under the calendar strip keeps pace with the dino.
      `.now{animation:now ${RUN_T}s linear infinite}`,
      `@keyframes now{from{transform:translateX(${-n(span / 2)}px)}to{transform:translateX(${n(HW - span / 2)}px)}}`,
    ];

    const scene: string[] = [];
    // Clouds drift far slower than the ground.
    scene.push(
      `<g class="cloud">` +
        pixels(CLOUD, 2, p.track, 360, 82) +
        pixels(CLOUD, 2, p.track, 640, 96) +
        pixels(CLOUD, 2, p.track, 360 + 860, 82) +
        pixels(CLOUD, 2, p.track, 640 + 860, 96) +
        `</g>`
    );
    // High score, as in the game.
    scene.push(
      `<text x="${X1 - 4}" y="88" text-anchor="end" font-size="12" class="mono mut">HI ${String(Math.max(0, ...weeks) * weeks.length).padStart(5, "0")}  ${String(sum).padStart(5, "0")}</text>`
    );

    const CPX = 2.6;
    stretches.forEach((s, i) => {
      const body = s.star
        ? `<g class="grab" style="animation-delay:${n(delay(i))}s">${star(0, GROUND - 32, 13, p.ink, 2.4)}</g>` +
          `<text class="plus mono b" style="animation-delay:${n(delay(i))}s;fill:${p.green}" x="0" y="${GROUND - 52}" text-anchor="middle" font-size="14">+${s.sum}</text>`
        : pixels(CACTUS, CPX, p.green, -(CACTUS_COLS * CPX) / 2, GROUND - CACTUS.length * CPX);
      scene.push(`<g transform="translate(${n(START)} 0)"><g class="m" style="animation-delay:${n(delay(i))}s">${body}</g></g>`);
    });

    const clip = `<clipPath id="run"><rect x="${X0}" y="70" width="${n(X1 - X0)}" height="${GROUND + 14 - 70}"/></clipPath>`;
    out.push(`<style>${styles.join("")}</style>`);
    out.push(clip + `<g clip-path="url(#run)">${scene.join("")}</g>`);

    // Ground: a solid line, and pebbles under it that scroll at the world's speed.
    out.push(`<path d="M${X0} ${GROUND + 1} H${X1}" stroke="${p.ink}" stroke-width="2.5"/>`);
    out.push(`<path class="dots" d="M${X0} ${GROUND + 8} H${X1}" stroke="${p.ink}" stroke-width="2" stroke-dasharray="2 10"/>`);

    // Speed lines and the dino on top of everything.
    out.push(
      [0, 1, 2]
        .map((k) => `<path class="speed s${k + 1}" d="M${dinoX - 30 + k * 6} ${GROUND - 26 + k * 8} h${16 - k * 4}" stroke="${p.ink}" stroke-width="2.5" stroke-linecap="round"/>`)
        .join("")
    );
    out.push(`<g class="jump">${dino(DPX, p.ink, dinoX, GROUND - DINO_ROWS * DPX + 1)}</g>`);

    // --- Calendar strip: one cell per week, shaded by activity ---------------------------
    const HY = 170;
    const gap = 3;
    const cw = (HW - gap * (weeks.length - 1)) / weeks.length;
    const max = Math.max(1, ...weeks);
    const cells = weeks
      .map((v, i) => {
        const lvl = v === 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999));
        return `<rect x="${n(X0 + i * (cw + gap))}" y="${HY}" width="${n(cw)}" height="14" rx="2.5" fill="${p.heat[lvl]}"/>`;
      })
      .join("");
    out.push(cells);
    out.push(
      `<clipPath id="strip"><rect x="${X0}" y="${HY - 3}" width="${n(HW)}" height="24"/></clipPath>` +
        `<g clip-path="url(#strip)"><g class="now"><rect x="${X0}" y="${HY - 3}" width="${n(span)}" height="20" rx="4" fill="${p.green}" opacity=".22"/>` +
        `<rect x="${X0}" y="${HY + 17}" width="${n(span)}" height="3" rx="1.5" fill="${p.green}"/></g></g>`
    );

    // Month names under the strip: one per run of at least two weeks in the same month.
    const now = Date.now();
    const monthOf = weeks.map((_, i) => new Date(now - (weeks.length - 1 - i) * WEEK).getUTCMonth());
    for (let i = 0; i < weeks.length; ) {
      let j = i;
      while (j + 1 < weeks.length && monthOf[j + 1] === monthOf[i]) j++;
      if (j - i >= 1) {
        const mid = X0 + ((i + j + 1) / 2) * (cw + gap) - gap / 2;
        out.push(`<text x="${n(mid)}" y="204" text-anchor="middle" font-size="13">${MONTHS[monthOf[i]]}</text>`);
      }
      i = j + 1;
    }

    // Legend.
    const ly = 232;
    out.push(pixels(CACTUS, 1.6, p.green, w / 2 - 290, ly - 16));
    out.push(`<text x="${w / 2 - 270}" y="${ly}" font-size="13">= Low activity (below your weekly average)</text>`);
    out.push(`<path d="M${w / 2 + 34} ${ly - 14} V${ly + 3}" stroke="${p.ink}" stroke-width="1.6"/>`);
    out.push(star(w / 2 + 64, ly - 5, 9, p.ink, 1.8));
    out.push(`<text x="${w / 2 + 82}" y="${ly}" font-size="13">= Milestone (a busier stretch)</text>`);

    return out.join("");
  },

  stack(d, _o, p, w, h) {
    const out: string[] = [heading(p, 26, 50, ICON.code, "Tech Stack", "Dino Languages")];
    const langs = d.languages.slice(0, 4);
    if (langs.length === 0) out.push(`<text x="30" y="110" font-size="15" class="mut">No languages yet. Hatch a repo!</text>`);
    const barX = 164;
    const barW = w - barX - 76;
    langs.forEach((l, i) => {
      const y = 92 + i * 34;
      const pct = Math.round(l.share * 100);
      out.push(egg(26, y - 18, p.ink, p.card, i * 0.7));
      out.push(`<text x="60" y="${y}" font-size="16">${esc(fit(l.name, barX - 64, 16, 0.55))}</text>`);
      out.push(`<rect x="${barX}" y="${y - 12}" width="${barW}" height="14" rx="7" fill="${p.track}"/>`);
      const fw = n(Math.max(14, barW * l.share));
      out.push(`<rect class="grow" style="animation-delay:${i * 0.15}s" x="${barX}" y="${y - 12}" width="${fw}" height="14" rx="7" fill="${p.green}"/>`);
      out.push(`<text x="${w - M - 18}" y="${y}" text-anchor="end" font-size="16">${pct}%</text>`);
    });
    return card(p, w, h) + inside(w, h, out.join(""));
  },

  stats(d, _o, p, w, h) {
    const out: string[] = [heading(p, 26, 50, ICON.pad, "Game Stats")];
    const tiles: [string, string, string][] = [
      [short(d.stars), "Total Stars", "star"],
      [short(d.forks), "Total Forks", ICON.fork],
      d.commits !== null ? [short(d.commits), "Commits", ICON.commit] : [short(d.followers), "Followers", ICON.user],
      [short(total(d)), d.weeksUnit === "contributions" ? "Contributions" : "Pushes", ICON.bars],
    ];
    const gx = 18;
    const gap = 12;
    const tw = (w - 2 * M - 2 * gx - gap) / 2;
    const th = 60;
    tiles.forEach(([value, label, ic], i) => {
      const x = M + gx + (i % 2) * (tw + gap);
      const y = 66 + Math.floor(i / 2) * (th + 10);
      out.push(
        `<g class="pop" style="animation-delay:${i * 0.12}s">` +
          `<rect x="${n(x)}" y="${y}" width="${n(tw)}" height="${th}" rx="10" fill="${p.card}" stroke="${p.ink}" stroke-width="2"/>` +
          (ic === "star" ? star(x + 28, y + th / 2, 14, p.ink, 2.4) : icon(x + 12, y + th / 2 - 16, 32, p.ink, ic)) +
          `<text x="${n(x + 56)}" y="${y + 28}" font-size="23" class="b">${esc(value)}</text>` +
          `<text x="${n(x + 56)}" y="${y + 47}" font-size="13">${esc(label)}</text>` +
          `</g>`
      );
    });
    return card(p, w, h) + inside(w, h, out.join(""));
  },

  repos(d, _o, p, w, h) {
    const out: string[] = [heading(p, 26, 48, ICON.folder, "Repositories", "Latest Builds")];
    const list = d.repos.slice(0, 4);
    if (list.length === 0) out.push(`<text x="30" y="110" font-size="15" class="mut">No builds yet. Time to push something.</text>`);
    const gx = 14;
    const gap = 12;
    const cw = (w - 2 * M - 2 * gx - gap * 3) / 4;
    list.forEach((r, i) => {
      const x = M + gx + i * (cw + gap);
      const y = 64;
      const ch = h - M - 12 - y;
      out.push(`<g class="pop" style="animation-delay:${i * 0.1}s">`);
      out.push(`<rect x="${n(x)}" y="${y}" width="${n(cw)}" height="${n(ch)}" rx="10" fill="${p.card}" stroke="${p.ink}" stroke-width="2"/>`);
      out.push(`<rect x="${n(x + cw - 60)}" y="${y + 10}" width="50" height="20" rx="10" fill="none" stroke="${p.ink}" stroke-width="1.5"/>`);
      out.push(`<text x="${n(x + cw - 35)}" y="${y + 24}" text-anchor="middle" font-size="11">Public</text>`);
      out.push(`<text x="${n(x + 12)}" y="${y + 26}" font-size="16" class="b">${esc(fit(r.name, cw - 84, 16, 0.58))}</text>`);
      wrap(r.description || "A project in progress", cw - 24, 12, 2, 0.52).forEach((line, k) =>
        out.push(`<text x="${n(x + 12)}" y="${y + 48 + k * 15}" font-size="12">${esc(line)}</text>`)
      );
      const by = y + ch - 16;
      out.push(star(x + 22, by - 5, 8, p.ink, 1.8));
      out.push(`<text x="${n(x + 36)}" y="${by}" font-size="15" class="b">${short(r.stars)}</text>`);
      out.push(`<path d="M${n(x + cw / 2)} ${by - 13} V${by + 2}" stroke="${p.ink}" stroke-width="1.5"/>`);
      out.push(icon(x + cw / 2 + 14, by - 15, 18, p.ink, ICON.fork));
      out.push(`<text x="${n(x + cw / 2 + 38)}" y="${by}" font-size="15" class="b">${short(r.forks)}</text>`);
      out.push(`</g>`);
    });
    return card(p, w, h) + inside(w, h, out.join(""));
  },

  footer(d, o, p, w, h) {
    const mid = h / 2;
    // A little track of its own: two cacti go by every loop and the small dino hops both.
    const T = 4;
    const tx0 = 300;
    const tx1 = 470;
    const dx = tx0 + 18;
    const DPX = 1.2;
    const dMid = dx + DINO_COLS * DPX * 0.55;
    const start = tx1 + 10;
    const L = start - (tx0 - 20);
    const f = (start - dMid) / L;
    const hits = [0.25, 0.75];
    const del = (t: number) => -((((f - t) % 1) + 1) % 1) * T;
    const ground = mid + 8;
    const cacti = hits
      .map(
        (t) =>
          `<g transform="translate(${start} 0)"><g class="fm" style="animation-delay:${n(del(t))}s">${pixels(CACTUS, 1.4, p.green, -5.6, ground - CACTUS.length * 1.4)}</g></g>`
      )
      .join("");
    const tag = fit(o.tagline, w - M - 18 - (tx1 + 34), 13, 0.62);
    return (
      card(p, w, h, 14) +
      `<style>.fm{animation:fworld ${T}s linear infinite}@keyframes fworld{from{transform:translateX(0)}to{transform:translateX(${-n(L)}px)}}` +
      jumpKeyframes("fjump", hits, 0.2 / T, 16) +
      `.fjump{animation:fjump ${T}s linear infinite}</style>` +
      `<svg x="26" y="${mid - 12}" width="24" height="24" viewBox="0 0 16 16"><path d="${GITHUB_MARK}" fill="${p.ink}"/></svg>` +
      `<text x="60" y="${mid + 5}" font-size="15" class="mono">${esc(fit(`GITHUB · @${d.login.toUpperCase()}`, tx0 - 80, 15, 0.6))}</text>` +
      `<clipPath id="ft"><rect x="${tx0}" y="${mid - 22}" width="${tx1 - tx0}" height="40"/></clipPath>` +
      `<g clip-path="url(#ft)">${cacti}</g>` +
      `<path d="M${tx0} ${ground + 1} H${tx1}" stroke="${p.ink}" stroke-width="1.8"/>` +
      `<path class="fdots" d="M${tx0 - 6} ${ground + 6} H${tx1 + 6}" stroke="${p.ink}" stroke-width="1.6" stroke-dasharray="2 8"/>` +
      `<style>.fdots{animation:fdots .4s linear infinite}@keyframes fdots{from{stroke-dashoffset:0}to{stroke-dashoffset:10}}</style>` +
      `<g class="fjump">${dino(DPX, p.ink, dx, ground - DINO_ROWS * DPX + 1)}</g>` +
      `<path d="M${tx1 + 18} ${mid - 10} V${mid + 10}" stroke="${p.ink}" stroke-width="1.6"/>` +
      `<text x="${w - M - 18}" y="${mid + 5}" text-anchor="end" font-size="13" class="mono">${esc(tag)}</text>`
    );
  },
};

export const dinoRunner: Theme = {
  name: "Dino Runner",
  description:
    "The offline-browser runner game. A pixel dino runs your last 26 weeks, jumping the quiet stretches (cacti) and grabbing the busy ones (stars).",
  tags: ["Animated", "Pixel", "Minimal"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["journey"], ["stack", "stats"], ["repos"], ["footer"]],
  options: [
    { id: "title", label: "Title", default: "DINO RUNNER · DEV WORKSHOP", blocks: ["header"] },
    { id: "tagline", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PAL[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return svgDoc(w, h, css(p) + RENDER[id as BlockId](d, o, p, w, h));
  },
};
