import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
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
  footer: { w: FULL, h: 40, label: "Footer" },
};

type BlockId = keyof typeof BLOCKS;

type Palette = {
  card: string; inset: string; grid: string; sweep: string; area: string;
  head: string; accent: string; small: string; line: string;
  go: string; hold: string; bars: string[];
};

const PALETTES: Record<Mode, Palette> = {
  dark: {
    card: "#070b10", inset: "#0c141d", grid: "#1f3446", sweep: "rgba(46,224,107,0.30)", area: "rgba(46,224,107,0.16)",
    head: "#6fd3ff", accent: "#ff7a00", small: "#8aa3b8", line: "#d8e6f2",
    go: "#2ee06b", hold: "#ffd23f", bars: ["#ff7a00", "#2ee06b", "#6fd3ff", "#ffd23f", "#c58cff"],
  },
  light: {
    card: "#ffffff", inset: "#f6f8fa", grid: "#c9d6e2", sweep: "rgba(26,159,75,0.22)", area: "rgba(26,159,75,0.12)",
    head: "#0b6aa8", accent: "#c95500", small: "#57606a", line: "#24292f",
    go: "#1a9f4b", hold: "#a87a00", bars: ["#c95500", "#1a9f4b", "#0b6aa8", "#a87a00", "#8250df"],
  },
};

const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

const css = (p: Palette) => `<style>
.t{font-family:${MONO};font-size:12px;letter-spacing:2px;fill:${p.head}}
.s{font-family:${MONO};font-size:11px;fill:${p.small}}
.l{font-family:${MONO};font-size:13px;fill:${p.line}}
.n{font-family:${MONO};font-size:24px;fill:${p.accent}}
.b{font-family:${SANS};font-weight:700}
.blink{animation:blink 1.2s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0.25}}
</style>`;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Rough monospace fitting: about 0.6em per character.
const fit = (s: string, px: number, size: number) => {
  const max = Math.max(1, Math.floor(px / (size * 0.6)));
  return s.length <= max ? s : s.slice(0, max - 1) + "…";
};

function wrap(s: string, px: number, size: number, maxLines: number): string[] {
  const max = Math.max(1, Math.floor(px / (size * 0.6)));
  const lines: string[] = [];
  let cur = "";
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length <= max) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = word.length > max ? word.slice(0, max - 1) + "…" : word;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = fit(lines[maxLines - 1] + "…", px, size);
  }
  return lines;
}

const n = (x: number) => +x.toFixed(1);

type Ctx = { p: Palette; o: Options; w: number; h: number };

// Inner area of the card, inside the transparent margin and the padding.
const PAD = 18;
const left = MARGIN + PAD - 2;
const innerW = (w: number) => w - 2 * left;

const title = (text: string) => `<text x="${left}" y="${MARGIN + 30}" class="t">${esc(text)}</text>`;

const RENDER: Record<BlockId, (d: Profile, c: Ctx) => string> = {
  header(d, { p, w }) {
    const weeks = Math.max(0, Math.floor((Date.now() - d.createdAt) / (7 * 24 * 60 * 60 * 1000)));
    const right = w - left;
    const status = `SYSTEMS NOMINAL · T+${weeks}W`;
    const statusW = status.length * 13 * 0.6;
    const login = fit(d.login.toUpperCase(), w - 2 * left - 40, 30 * 1.1);
    return [
      `<text x="${left}" y="52" class="b" font-size="30" letter-spacing="2" fill="${p.accent}">MISSION CONTROL ·</text>`,
      `<text x="${left}" y="88" class="b" font-size="30" letter-spacing="2" fill="${p.accent}">${esc(login)}</text>`,
      `<circle cx="${n(right - statusW - 12)}" cy="42" r="4.5" fill="${p.go}" class="blink"/>`,
      `<text x="${right}" y="46" text-anchor="end" class="l" style="fill:${p.head}">${status}</text>`,
    ].join("");
  },

  radar(d, { p, w, h }) {
    const cx = w / 2;
    const cy = MARGIN + 140;
    const R = 96;
    const out = [title("ACTIVITY RADAR")];
    for (const f of [1, 2 / 3, 1 / 3]) out.push(`<circle cx="${n(cx)}" cy="${cy}" r="${n(R * f)}" fill="none" stroke="${p.grid}"/>`);
    out.push(`<line x1="${n(cx - R)}" y1="${cy}" x2="${n(cx + R)}" y2="${cy}" stroke="${p.grid}"/>`);
    out.push(`<line x1="${n(cx)}" y1="${cy - R}" x2="${n(cx)}" y2="${cy + R}" stroke="${p.grid}"/>`);

    // One spoke per week, clockwise from 12 o'clock; distance from the centre is that week's activity.
    const peak = Math.max(1, ...d.weeks);
    const pts = d.weeks.map((v, i) => {
      const a = ((-90 + (i * 360) / d.weeks.length) * Math.PI) / 180;
      const r = 6 + (R - 6) * (v / peak);
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), v };
    });
    if (pts.length > 2) {
      out.push(`<polygon points="${pts.map((q) => `${n(q.x)},${n(q.y)}`).join(" ")}" fill="${p.area}" stroke="${p.go}" stroke-width="1.2"/>`);
      for (const q of pts) if (q.v > 0) out.push(`<circle cx="${n(q.x)}" cy="${n(q.y)}" r="2.6" fill="${p.go}"/>`);
    }

    const ex = cx + R * Math.cos((-60 * Math.PI) / 180);
    const ey = cy + R * Math.sin((-60 * Math.PI) / 180);
    out.push(
      `<path d="M${n(cx)},${cy} L${n(cx)},${cy - R} A${R},${R} 0 0 1 ${n(ex)},${n(ey)} Z" fill="${p.sweep}">` +
        `<animateTransform attributeName="transform" type="rotate" from="0 ${n(cx)} ${cy}" to="360 ${n(cx)} ${cy}" dur="4s" repeatCount="indefinite"/></path>`
    );
    out.push(`<circle cx="${n(cx)}" cy="${cy}" r="4" fill="${p.accent}"/>`);

    const total = d.weeks.reduce((a, b) => a + b, 0);
    const unit = d.weeksUnit === "contributions" ? "CONTRIBUTIONS" : "PUSHES";
    const caption = `${d.weeks.length} WEEKS · ${total} ${unit} · PEAK ${peak === 1 && total === 0 ? 0 : peak} IN ONE WEEK`;
    wrap(caption, innerW(w), 11, 2).forEach((line, i) =>
      out.push(`<text x="${left}" y="${h - MARGIN - 32 + i * 15}" class="s">${esc(line)}</text>`)
    );
    return out.join("");
  },

  languages(d, { p, w }) {
    const out = [title("LANGUAGE TELEMETRY")];
    const bw = innerW(w);
    if (d.languages.length === 0) out.push(`<text x="${left}" y="80" class="s">NO LANGUAGE DATA</text>`);
    d.languages.forEach((lang, i) => {
      const y = MARGIN + 62 + i * 46;
      const fill = Math.max(4, bw * lang.share);
      out.push(`<text x="${left}" y="${y}" class="l">${esc(fit(lang.name.toUpperCase(), bw - 44, 13))}</text>`);
      out.push(`<text x="${left + bw}" y="${y}" text-anchor="end" class="s">${Math.round(lang.share * 100)}%</text>`);
      out.push(`<rect x="${left}" y="${y + 9}" width="${n(bw)}" height="9" fill="${p.grid}"/>`);
      out.push(
        // The final width is the real attribute, so viewers that skip animation still see the bar.
        `<rect x="${left}" y="${y + 9}" width="${n(fill)}" height="9" fill="${p.bars[i % p.bars.length]}">` +
          `<animate attributeName="width" from="0" to="${n(fill)}" dur="1.2s"/></rect>`
      );
    });
    return out.join("");
  },

  crew(d, { p, w }) {
    const iw = innerW(w);
    const out = [title("CREW MANIFEST")];
    out.push(`<text x="${left}" y="${MARGIN + 66}" class="b" font-size="20" fill="${p.line}">${esc(fit(d.name.toUpperCase(), iw, 20 * 1.15))}</text>`);
    const bio = d.bio ? `ROLE · ${d.bio.toUpperCase()}` : `CALLSIGN · @${d.login.toUpperCase()}`;
    wrap(bio, iw, 11, 3).forEach((line, i) =>
      out.push(`<text x="${left}" y="${MARGIN + 92 + i * 15}" class="s">${esc(line)}</text>`)
    );
    const stats: [string, number][] = [
      ["REPOS", d.publicRepos],
      ["FOLLOWERS", d.followers],
      ["STARS", d.stars],
      [d.weeksUnit === "contributions" ? "CONTRIBS" : "PUSHES", d.weeks.reduce((a, b) => a + b, 0)],
    ];
    const bw = (iw - 10) / 2;
    stats.forEach(([label, value], i) => {
      const x = left + (i % 2) * (bw + 10);
      const y = MARGIN + 150 + Math.floor(i / 2) * 68;
      out.push(`<rect x="${n(x)}" y="${y}" width="${n(bw)}" height="60" fill="none" stroke="${p.grid}" stroke-width="1.5"/>`);
      out.push(`<text x="${n(x + bw / 2)}" y="${y + 32}" text-anchor="middle" class="n">${value}</text>`);
      out.push(`<text x="${n(x + bw / 2)}" y="${y + 50}" text-anchor="middle" class="s" font-size="10">${label}</text>`);
    });
    return out.join("");
  },

  log(d, { p, w }) {
    const iw = innerW(w);
    const out = [title("MISSION LOG · REPOSITORIES")];
    if (d.repos.length === 0) out.push(`<text x="${left}" y="${MARGIN + 62}" class="s">NO PUBLIC REPOSITORIES YET</text>`);
    d.repos.forEach((r, i) => {
      const y = MARGIN + 60 + i * 23;
      const text = r.description ? `${r.name} — ${r.description}` : r.name;
      out.push(`<text x="${left}" y="${y}" class="l"><tspan style="fill:${p.accent}">[${String(i + 1).padStart(2, "0")}]</tspan> ${esc(fit(text, iw - 40, 13))}</text>`);
    });
    return out.join("");
  },

  status(d, { p, o }) {
    const out = [title("LAUNCH STATUS")];
    const [color, lines] = d.activeThisWeek ? [p.go, ["GO FOR", "LAUNCH"]] : [p.hold, ["STANDBY"]];
    lines.forEach((line, i) =>
      out.push(`<text x="${left - 2}" y="${MARGIN + (lines.length === 1 ? 108 : 82 + i * 48)}" class="b" font-size="46" fill="${color}">${line}</text>`)
    );
    out.push(`<circle cx="${left + 5}" cy="${MARGIN + 155}" r="5" fill="${p.accent}" class="blink"/>`);
    out.push(`<text x="${left + 18}" y="${MARGIN + 159}" class="s" font-size="12">ON-CALL: ${esc(o.status)}</text>`);
    return out.join("");
  },

  footer(d, { o, w }) {
    return (
      `<text x="${left}" y="25" class="s">GITHUB · @${esc(d.login.toUpperCase())}</text>` +
      `<text x="${w - left}" y="25" text-anchor="end" class="s">${esc(o.tagline)}</text>`
    );
  },
};

// The card itself; outside it the image is transparent, so the README background shows in the gaps.
function card(id: BlockId, d: Profile, p: Palette, o: Options): string {
  const { w, h } = BLOCKS[id];
  return (
    `<rect x="${MARGIN}" y="${MARGIN}" width="${n(w - 2 * MARGIN)}" height="${h - 2 * MARGIN}" rx="6" fill="${p.card}" stroke="${p.grid}" stroke-width="1.5"/>` +
    RENDER[id](d, { p, o, w, h })
  );
}

export const missionControl: Theme = {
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
