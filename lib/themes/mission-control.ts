import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import * as art from "./mission-control-art";
import { esc, fit, n, wrap } from "./svg";
import type { Theme } from "./types";

const FULL = 820;
const MARGIN = 7;

const BLOCKS = {
  header: { w: FULL, h: 110, label: "Header" },
  radar: { w: FULL / 3, h: 310, label: "Activity radar" },
  languages: { w: FULL / 3, h: 310, label: "Language telemetry" },
  crew: { w: FULL / 3, h: 310, label: "Crew manifest" },
  log: { w: FULL / 2, h: 190, label: "Mission log" },
  status: { w: FULL / 2, h: 190, label: "Launch status" },
  footer: { w: FULL, h: 44, label: "Footer" },
};

type BlockId = keyof typeof BLOCKS;

type Palette = {
  card: string; card2: string; inset: string; border: string; rule: string; grid: string;
  sweep: string; area: string; track: string; frame: string;
  head: string; login: string; accent: string; small: string; line: string;
  go: string; hold: string; bars: string[];
};

const PALETTES: Record<Mode, Palette> = {
  dark: {
    card: "#08161a", card2: "#050d10", inset: "#0b1c20", border: "#1f5c4b", rule: "#163a31", grid: "#1d5a43",
    sweep: "rgba(46,224,107,0.45)", area: "rgba(46,224,107,0.22)", track: "#1a2f36", frame: "#5a4628",
    head: "#e8f1f4", login: "#f6e7cf", accent: "#ff8a1a", small: "#c3d0d6", line: "#e8f1f4",
    go: "#3ee27c", hold: "#ffd23f", bars: ["#ff8a1a", "#3ee27c", "#4fd8f0", "#ffd23f", "#b48cff"],
  },
  light: {
    card: "#ffffff", card2: "#f3f7f6", inset: "#f3f7f6", border: "#9fcbbb", rule: "#d3e6df", grid: "#a9d4c0",
    sweep: "rgba(26,159,75,0.30)", area: "rgba(26,159,75,0.16)", track: "#e3ecea", frame: "#e3c9a3",
    head: "#1c2a30", login: "#a24400", accent: "#d96a00", small: "#4c5d64", line: "#1c2a30",
    go: "#1a9f4b", hold: "#a87a00", bars: ["#d96a00", "#1a9f4b", "#0b8aa8", "#a87a00", "#8250df"],
  },
};

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const SANS = "'Segoe UI',-apple-system,Helvetica,Arial,sans-serif";

const css = (p: Palette) => `<style>
.t{font-family:${MONO};font-size:12.5px;letter-spacing:2.5px;fill:${p.head}}
.s{font-family:${MONO};font-size:11px;fill:${p.small}}
.l{font-family:${MONO};font-size:12.5px;fill:${p.line}}
.n{font-family:${MONO};font-size:22px;fill:${p.accent}}
.b{font-family:${SANS};font-weight:800}
.blink{animation:blink 1.2s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0.25}}
</style>`;

type Ctx = { p: Palette; o: Options; w: number; h: number };

// Inner area of the card, inside the transparent margin and the padding.
const PAD = 16;
const left = MARGIN + PAD;
const innerW = (w: number) => w - 2 * left;

const img = (href: string, x: number, y: number, w: number, h: number, extra = "") =>
  `<image href="${href}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="xMidYMid meet"${extra}/>`;

// The orange hazard stripes, at their own 109:40 aspect ratio.
const stripes = (x: number, y: number, h: number, opacity = 1) =>
  img(art.stripes, x, y, (h * 109) / 40, h, opacity < 1 ? ` opacity="${opacity}"` : "");

// Line icons on a 24-unit grid, drawn in the accent colour.
const ICONS: Record<string, string> = {
  radar: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`,
  code: `<path d="M8 6 2 12l6 6M16 6l6 6-6 6M14 4l-4 16"/>`,
  user: `<circle cx="12" cy="7.5" r="4.5"/><path d="M3.5 22v-2a6 6 0 0 1 6-6h5a6 6 0 0 1 6 6v2"/>`,
  folder: `<path d="M2 6.5A1.5 1.5 0 0 1 3.5 5H9l2 2.5h9.5A1.5 1.5 0 0 1 22 9v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 19z"/>`,
  rocket: `<path d="M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22.4 22.4 0 0 1-4 2z"/><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5"/>`,
  layers: `<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 12 10 5 10-5M2 17l10 5 10-5"/>`,
  users: `<circle cx="9" cy="7.5" r="4"/><path d="M2 21v-1.5A5.5 5.5 0 0 1 7.5 14h3a5.5 5.5 0 0 1 5.5 5.5V21M16 3.6a4 4 0 0 1 0 7.8M22 21v-1.5a5.5 5.5 0 0 0-4-5.3"/>`,
  star: `<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>`,
  trend: `<path d="m2 18 7-7 4 4 9-9M15 6h7v7"/>`,
  link: `<path d="M14 3h7v7M21 3l-9 9M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>`,
};

const icon = (name: string, x: number, y: number, size: number, color: string, width = 2) =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / 24 * 100) / 100})" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;

const GITHUB_MARK =
  "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3";

// Card title row: icon, spaced capitals, optional stripes on the right, and a rule underneath.
function titleRow(text: string, iconName: string, { p, w }: Ctx, stripeOpacity = 0): string {
  const y = MARGIN + 30;
  let s = icon(iconName, left, y - 15, 20, p.accent) + `<text x="${left + 30}" y="${y}" class="t">${esc(text)}</text>`;
  if (stripeOpacity > 0) s += stripes(w - left - 42, y - 12, 15, stripeOpacity);
  s += `<line x1="${left}" y1="${MARGIN + 44}" x2="${n(w - left)}" y2="${MARGIN + 44}" stroke="${p.rule}" stroke-width="1.5"/>`;
  return s;
}

// A four-pointed sparkle for the header sky.
const sparkle = (x: number, y: number, r: number, color: string) =>
  `<path d="M${x},${y - r} Q${x},${y} ${x + r},${y} Q${x},${y} ${x},${y + r} Q${x},${y} ${x - r},${y} Q${x},${y} ${x},${y - r}Z" fill="${color}"/>`;

const RENDER: Record<BlockId, (d: Profile, c: Ctx) => string> = {
  header(d, { p, w, h }) {
    const weeks = Math.max(0, Math.floor((Date.now() - d.createdAt) / (7 * 24 * 60 * 60 * 1000)));
    const right = w - left;
    const tail = `T+${weeks}W`;
    const status = `SYSTEMS NOMINAL · `;
    const cw = 12.5 * 0.6 + 1;
    const statusW = (status.length + tail.length) * cw;
    const login = fit(d.login.toUpperCase(), 350, 30, 0.78);
    const x0 = MARGIN, y0 = MARGIN, x1 = w - MARGIN, y1 = h - MARGIN;
    const c = 22; // corner length
    return [
      // Art first, so the words sit on top of it.
      img(art.planet, x1 - 290, y1 - 41, 288, 41),
      img(art.antenna, 392, y0 + 4, 160, 88),
      sparkle(372, 38, 5, p.head),
      sparkle(424, 74, 3.5, p.head),
      sparkle(572, 70, 3.5, p.head),
      `<circle cx="546" cy="58" r="1" fill="${p.head}"/><circle cx="380" cy="80" r="1" fill="${p.head}"/>`,
      // Orange corner brackets, like the frame of a viewport.
      `<path d="M${x0 + 1},${y0 + c} V${y0 + 10} Q${x0 + 1},${y0 + 1} ${x0 + 10},${y0 + 1} H${x0 + c + 18}" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linecap="round"/>`,
      `<path d="M${x1 - c - 18},${y0 + 1} H${x1 - 10} Q${x1 - 1},${y0 + 1} ${x1 - 1},${y0 + 10} V${y0 + c}" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linecap="round"/>`,
      `<path d="M${x1 - 1},${y1 - c} V${y1 - 10} Q${x1 - 1},${y1 - 1} ${x1 - 10},${y1 - 1} H${x1 - c - 18}" fill="none" stroke="${p.accent}" stroke-width="3" stroke-linecap="round"/>`,
      stripes(330, y1 - 4, 8),
      `<text x="${left + 2}" y="50" class="b" font-size="28" letter-spacing="2.5" fill="${p.accent}">MISSION CONTROL ·</text>`,
      `<text x="${left + 2}" y="86" class="b" font-size="30" letter-spacing="2.5" fill="${p.login}">${esc(login)}</text>`,
      `<circle cx="${n(right - statusW - 12)}" cy="38" r="5" fill="${p.go}" class="blink"/>`,
      `<text x="${right}" y="42" text-anchor="end" class="l" letter-spacing="1">${status}<tspan fill="${p.accent}" font-weight="700">${tail}</tspan></text>`,
      stripes(right - 58, 52, 16, 0.35),
    ].join("");
  },

  radar(d, c) {
    const { p, w, h } = c;
    const cx = w / 2;
    const cy = MARGIN + 140;
    const R = 82;
    const out = [titleRow("ACTIVITY RADAR", "radar", c, 0.25)];

    // Corner brackets around the scope.
    const bx0 = left, bx1 = w - left, by0 = MARGIN + 56, by1 = MARGIN + 228, k = 12;
    out.push(
      `<path d="M${bx0},${by0 + k} V${by0 + 3} Q${bx0},${by0} ${bx0 + 3},${by0} H${bx0 + k} M${bx1 - k},${by0} H${bx1 - 3} Q${bx1},${by0} ${bx1},${by0 + 3} V${by0 + k} ` +
        `M${bx1},${by1 - k} V${by1 - 3} Q${bx1},${by1} ${bx1 - 3},${by1} H${bx1 - k} M${bx0 + k},${by1} H${bx0 + 3} Q${bx0},${by1} ${bx0},${by1 - 3} V${by1 - k}" fill="none" stroke="${p.go}" stroke-width="1.6"/>`
    );

    for (const f of [1, 0.75, 0.5, 0.25]) out.push(`<circle cx="${n(cx)}" cy="${cy}" r="${n(R * f)}" fill="none" stroke="${p.grid}"/>`);
    out.push(`<line x1="${n(cx - R - 6)}" y1="${cy}" x2="${n(cx + R + 6)}" y2="${cy}" stroke="${p.grid}"/>`);
    out.push(`<line x1="${n(cx)}" y1="${cy - R - 6}" x2="${n(cx)}" y2="${cy + R + 6}" stroke="${p.grid}"/>`);

    // One spoke per week, clockwise from 12 o'clock; distance from the centre is that week's activity.
    const peak = Math.max(1, ...d.weeks);
    const pts = d.weeks.map((v, i) => {
      const a = ((-90 + (i * 360) / d.weeks.length) * Math.PI) / 180;
      const r = 6 + (R - 6) * (v / peak);
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), v };
    });
    if (pts.length > 2) {
      out.push(`<polygon points="${pts.map((q) => `${n(q.x)},${n(q.y)}`).join(" ")}" fill="${p.area}" stroke="${p.go}" stroke-width="1.6" stroke-linejoin="round"/>`);
      for (const q of pts) if (q.v > 0) out.push(`<circle cx="${n(q.x)}" cy="${n(q.y)}" r="2.6" fill="${p.go}"/>`);
    }

    const ex = cx + R * Math.cos((-60 * Math.PI) / 180);
    const ey = cy + R * Math.sin((-60 * Math.PI) / 180);
    out.push(
      `<path d="M${n(cx)},${cy} L${n(cx)},${cy - R} A${R},${R} 0 0 1 ${n(ex)},${n(ey)} Z" fill="${p.sweep}">` +
        `<animateTransform attributeName="transform" type="rotate" from="0 ${n(cx)} ${cy}" to="360 ${n(cx)} ${cy}" dur="4s" repeatCount="indefinite"/></path>`
    );
    out.push(`<circle cx="${n(cx)}" cy="${cy}" r="4.5" fill="${p.accent}"/>`);

    // Caption in an inset box with a trend icon.
    const total = d.weeks.reduce((a, b) => a + b, 0);
    const unit = d.weeksUnit === "contributions" ? "CONTRIBUTIONS" : "PUSHES";
    const peakShown = total === 0 ? 0 : peak;
    const boxY = h - MARGIN - 62;
    out.push(`<rect x="${left}" y="${boxY}" width="${n(innerW(w))}" height="46" rx="6" fill="${p.inset}" stroke="${p.border}" stroke-width="1.2"/>`);
    out.push(icon("trend", left + 9, boxY + 12, 22, p.accent));
    const tx = left + 40;
    const line1 = fit(`${d.weeks.length} WEEKS · ${total} ${unit}`, innerW(w) - 46, 10.5);
    out.push(`<text x="${tx}" y="${boxY + 19}" class="s" font-size="10.5" style="fill:${p.line}">${esc(line1)}</text>`);
    out.push(`<text x="${tx}" y="${boxY + 35}" class="s" font-size="10.5" style="fill:${p.line}">PEAK <tspan fill="${p.accent}" font-weight="700">${peakShown}</tspan> IN ONE WEEK</text>`);
    return out.join("");
  },

  languages(d, c) {
    const { p, w } = c;
    const out = [titleRow("LANGUAGE TELEMETRY", "code", c)];
    const bw = innerW(w);
    if (d.languages.length === 0) out.push(`<text x="${left}" y="${MARGIN + 74}" class="s">NO LANGUAGE DATA</text>`);
    d.languages.forEach((lang, i) => {
      const y = MARGIN + 72 + i * 45;
      const fill = Math.max(10, bw * lang.share);
      const color = p.bars[i % p.bars.length];
      out.push(`<text x="${left}" y="${y}" class="l" font-weight="600">${esc(fit(lang.name.toUpperCase(), bw - 44, 12.5))}</text>`);
      out.push(`<text x="${left + bw}" y="${y}" text-anchor="end" class="s" font-size="12">${Math.round(lang.share * 100)}%</text>`);
      out.push(`<rect x="${left}" y="${y + 9}" width="${n(bw)}" height="10" rx="5" fill="${p.track}" stroke="${p.border}" stroke-opacity="0.6"/>`);
      out.push(
        // The final width is the real attribute, so viewers that skip animation still see the bar.
        `<rect x="${left}" y="${y + 9}" width="${n(fill)}" height="10" rx="5" fill="${color}">` +
          `<animate attributeName="width" from="0" to="${n(fill)}" dur="1.2s"/></rect>`
      );
    });
    return out.join("");
  },

  crew(d, c) {
    const { p, w } = c;
    const iw = innerW(w);
    const out = [titleRow("CREW MANIFEST", "user", c, 1)];
    out.push(`<text x="${left}" y="${MARGIN + 76}" class="b" font-size="20" letter-spacing="1" fill="${p.line}">${esc(fit(d.name.toUpperCase(), iw, 20, 0.72))}</text>`);
    const bio = d.bio ? `ROLE · ${d.bio.toUpperCase()}` : `CALLSIGN · @${d.login.toUpperCase()}`;
    wrap(bio, iw, 10.5, 3).forEach((line, i) =>
      out.push(`<text x="${left}" y="${MARGIN + 98 + i * 15}" class="s" font-size="10.5" letter-spacing="0.5">${esc(line)}</text>`)
    );
    const stats: [string, string, number][] = [
      ["layers", "REPOS", d.publicRepos],
      ["users", "FOLLOWERS", d.followers],
      ["star", "STARS", d.stars],
      ["code", d.weeksUnit === "contributions" ? "CONTRIBS" : "PUSHES", d.weeks.reduce((a, b) => a + b, 0)],
    ];
    const gap = 8;
    const bw = (iw - gap) / 2;
    const bh = 66;
    stats.forEach(([ic, label, value], i) => {
      const x = left + (i % 2) * (bw + gap);
      const y = MARGIN + 146 + Math.floor(i / 2) * (bh + gap);
      const mid = x + 26 + (bw - 26) / 2;
      out.push(`<rect x="${n(x)}" y="${y}" width="${n(bw)}" height="${bh}" rx="6" fill="${p.inset}" stroke="${p.border}" stroke-width="1.3"/>`);
      out.push(icon(ic, x + 9, y + bh / 2 - 10, 20, p.accent));
      out.push(`<text x="${n(mid)}" y="${y + 33}" text-anchor="middle" class="n" font-weight="700">${value}</text>`);
      out.push(`<text x="${n(mid)}" y="${y + 52}" text-anchor="middle" class="s" font-size="9.5" style="fill:${p.line}">${label}</text>`);
    });
    return out.join("");
  },

  log(d, c) {
    const { p, w } = c;
    const right = w - left;
    const out = [titleRow("MISSION LOG · REPOSITORIES", "folder", c, 0.25)];
    if (d.repos.length === 0) out.push(`<text x="${left}" y="${MARGIN + 72}" class="s">NO PUBLIC REPOSITORIES YET</text>`);
    d.repos.forEach((r, i) => {
      const y = MARGIN + 66 + i * 23;
      const text = r.description ? `${r.name} — ${r.description}` : r.name;
      if (i > 0) out.push(`<line x1="${left}" y1="${y - 15}" x2="${right}" y2="${y - 15}" stroke="${p.rule}" stroke-opacity="0.7"/>`);
      out.push(`<text x="${left}" y="${y}" class="l" font-size="12"><tspan fill="${p.accent}">[${String(i + 1).padStart(2, "0")}]</tspan> ${esc(fit(text, right - left - 132, 12, 0.64))}</text>`);
      // These are public repositories (the list comes from the public API).
      const pw = 54;
      const px = right - 26 - pw;
      out.push(`<rect x="${px}" y="${y - 12}" width="${pw}" height="16" rx="8" fill="none" stroke="${p.go}" stroke-width="1.2"/>`);
      out.push(`<text x="${px + pw / 2}" y="${y}" text-anchor="middle" class="s" font-size="9.5" letter-spacing="1" style="fill:${p.go}">PUBLIC</text>`);
      out.push(icon("link", right - 15, y - 11, 14, p.line, 2));
    });
    return out.join("");
  },

  status(d, c) {
    const { p, o, w, h } = c;
    const out = [
      `<defs><clipPath id="card"><rect x="${MARGIN}" y="${MARGIN}" width="${n(w - 2 * MARGIN)}" height="${h - 2 * MARGIN}" rx="10"/></clipPath>` +
        `<filter id="glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`,
      // The shuttle sits in the bottom-right corner, behind the words.
      `<g clip-path="url(#card)">${img(art.shuttle, w - MARGIN - 236, h - MARGIN - 156, 236, 156)}</g>`,
      titleRow("LAUNCH STATUS", "rocket", c, 1),
    ];
    const [color, lines] = d.activeThisWeek ? [p.go, ["GO FOR", "LAUNCH"]] : [p.hold, ["STANDBY"]];
    lines.forEach((line, i) =>
      out.push(
        `<text x="${left}" y="${MARGIN + (lines.length === 1 ? 104 : 88 + i * 42)}" class="b" font-size="42" font-style="italic" letter-spacing="1" fill="${color}" filter="url(#glow)">${line}</text>`
      )
    );
    const label = fit(`ON-CALL: ${o.status}`, 230, 11);
    const pillW = label.length * 6.6 + 34;
    const py = h - MARGIN - 34;
    out.push(`<rect x="${left}" y="${py}" width="${n(pillW)}" height="22" rx="11" fill="${p.card}" fill-opacity="0.85" stroke="${p.border}" stroke-width="1.3"/>`);
    out.push(`<circle cx="${left + 14}" cy="${py + 11}" r="5" fill="${p.accent}" class="blink"/>`);
    out.push(`<text x="${left + 26}" y="${py + 15}" class="s" style="fill:${p.line}">${esc(label)}</text>`);
    return out.join("");
  },

  footer(d, { p, o, w, h }) {
    const y = h / 2 + 4;
    const tag = fit(o.tagline, 300, 12);
    const tagW = tag.length * (12 * 0.6 + 1);
    const lineX0 = 430;
    const lineX1 = w - left - tagW - 20;
    return (
      `<path transform="translate(${left} ${h / 2 - 9}) scale(0.75)" d="${GITHUB_MARK}" fill="${p.line}"/>` +
      `<text x="${left + 28}" y="${y}" class="l" font-size="12" letter-spacing="1">GITHUB · @${esc(d.login.toUpperCase())}</text>` +
      stripes(lineX0 - 90, h / 2 - 7, 14) +
      (lineX1 > lineX0 + 10 ? `<line x1="${lineX0}" y1="${h / 2}" x2="${n(lineX1)}" y2="${h / 2}" stroke="${p.border}" stroke-width="1.3"/>` : "") +
      `<text x="${w - left}" y="${y}" text-anchor="end" class="l" font-size="12" letter-spacing="1">${esc(tag)}</text>`
    );
  },
};

// The card itself; outside it the image is transparent, so the README background shows in the gaps.
function card(id: BlockId, d: Profile, p: Palette, o: Options): string {
  const { w, h } = BLOCKS[id];
  const stroke = id === "header" ? p.frame : p.border;
  return (
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.card}"/><stop offset="1" stop-color="${p.card2}"/></linearGradient></defs>` +
    `<rect x="${MARGIN}" y="${MARGIN}" width="${n(w - 2 * MARGIN)}" height="${h - 2 * MARGIN}" rx="10" fill="url(#bg)" stroke="${stroke}" stroke-width="1.5"/>` +
    RENDER[id](d, { p, o, w, h })
  );
}

export const missionControl: Theme = {
  name: "Mission Control",
  description: "A radar sweep of your weekly contributions, language telemetry and a launch-status board.",
  tags: ["Animated", "Dashboard", "Dark & light"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["radar", "languages", "crew"], ["log", "status"], ["footer"]],
  options: [
    { id: "status", label: "On-call status", default: "BUILDING IN PUBLIC", blocks: ["status"] },
    { id: "tagline", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const p = PALETTES[mode];
    const { w, h } = BLOCKS[id as BlockId];
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${h}" viewBox="0 0 ${n(w)} ${h}">${css(p)}${card(id as BlockId, d, p, o)}</svg>`;
  },
};
