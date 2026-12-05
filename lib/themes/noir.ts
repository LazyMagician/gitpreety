import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { esc, fit, n, splitLogin, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// A detective's case file on the subject. Paper cards on a dark desk; the cards keep their
// colours in both GitHub themes, only the shadow changes.

const FULL = 820;
const M = 6; // transparent margin around each card
const PAD = 22;
const X0 = M + PAD;

const BLOCKS = {
  header: { w: FULL, h: 170, label: "Case header" },
  suspect: { w: 220, h: 340, label: "Suspect profile" },
  evidence: { w: 300, h: 340, label: "Evidence · repositories" },
  activity: { w: 300, h: 340, label: "Activity chart" },
  notes: { w: 460, h: 220, label: "Detective's notes" },
  reward: { w: 360, h: 220, label: "Reward" },
  footer: { w: FULL, h: 44, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

// Web fonts can't load inside a README image, so each family falls back to a close system font.
const TYPE = "'Special Elite','Courier New',Courier,monospace";
const SERIF = "'Playfair Display',Georgia,'Times New Roman',serif";
const HAND = "'Caveat','Segoe Print','Bradley Hand','Comic Sans MS',cursive";

const C = {
  paper: "#d9c9a3",
  card: "#efe4c6",
  tag: "#f3ead2",
  ink: "#1d1a14",
  red: "#9b1c1c",
  faded: "#8a7d5f",
  photo: "#c7b993",
  figure: "#3a352c",
};
const SHADOW: Record<Mode, string> = { dark: "rgba(0,0,0,0.65)", light: "rgba(60,45,20,0.28)" };

const css = `<style>
text{font-family:${TYPE};fill:${C.ink}}
.serif{font-family:${SERIF};font-weight:700}
.hand{font-family:${HAND};font-weight:700;font-style:italic}
.red{fill:${C.red}}
.reward{animation:redBlink 1.6s steps(1) infinite}
@keyframes redBlink{0%,49%{opacity:1}50%,100%{opacity:0.25}}
.stamp{transform-box:fill-box;transform-origin:center;animation:stamp .8s ease-out both}
@keyframes stamp{0%{transform:scale(2.4) rotate(-12deg);opacity:0}60%{transform:scale(.95) rotate(-12deg);opacity:1}100%{transform:scale(1) rotate(-12deg);opacity:1}}
.tag{animation:tagDrop .7s ease-out both}
@keyframes tagDrop{from{opacity:0}to{opacity:1}}
.bar{transform-box:fill-box;transform-origin:bottom;animation:bar .9s ease-out both}
@keyframes bar{from{transform:scaleY(0)}to{transform:scaleY(1)}}
</style>`;

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const peak = (d: Profile) => Math.max(0, ...d.weeks);
const unit = (d: Profile) => (d.weeksUnit === "contributions" ? "contributions" : "pushes");

function paper(w: number, h: number, mode: Mode, fill = C.paper): string {
  return (
    `<defs><filter id="sh" x="-5%" y="-5%" width="110%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="${SHADOW[mode]}"/></filter></defs>` +
    `<rect x="${M}" y="${M}" width="${n(w - 2 * M)}" height="${n(h - 2 * M)}" fill="${fill}" filter="url(#sh)"/>`
  );
}

const t = (x: number, y: number, size: number, text: string, extra = "") =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${extra}>${esc(text)}</text>`;

const RENDER: Record<BlockId, (d: Profile, o: Options, w: number, h: number) => string> = {
  header(d, _o, w) {
    const words = splitLogin(d.login).map((s) => s[0].toUpperCase() + s.slice(1));
    const title = `The ${words.join(" ")}`;
    const sum = total(d);
    const verdict = sum >= 100 ? "busy" : sum >= 30 ? "active" : sum > 0 ? "quiet" : "missing";
    const bio = d.bio ? ` · ${d.bio.toUpperCase()}` : "";
    const year = new Date(d.createdAt).getFullYear();
    const open = d.activeThisWeek;
    const sw = 150; // stamp width
    const sx = w - M - PAD - sw;
    return [
      `<text x="${X0}" y="40" font-size="14" letter-spacing="3">CASE FILE Nº ${year} · <tspan class="red reward">CLASSIFIED</tspan></text>`,
      t(X0, 90, 44, fit(title, sx - X0 - 10, 44, 0.52), `class="serif"`),
      t(X0, 124, 24, fit(`Who is this suspect? ${sum} ${unit(d)} in 26 weeks says: ${verdict}.`, w - 2 * X0, 24, 0.5), `class="hand red"`),
      t(X0, 152, 14, fit(`SUBJECT: ${d.name.toUpperCase()}${bio}`, w - 2 * X0, 14)),
      `<g class="stamp"><rect x="${sx}" y="34" width="${sw}" height="56" fill="none" stroke="${C.red}" stroke-width="5"/>` +
        `<text x="${sx + sw / 2}" y="73" text-anchor="middle" font-size="30" letter-spacing="2" class="serif red">${open ? "OPEN" : "COLD"}</text></g>`,
    ].join("");
  },

  suspect(d, _o, w) {
    const cx = w / 2;
    const out = [
      `<rect x="${M + 8}" y="${M + 8}" width="${w - 2 * M - 16}" height="${340 - 2 * M - 16}" fill="${C.card}" stroke="${C.ink}" stroke-width="2"/>`,
      t(cx, 42, 12, "SUSPECT PHOTO", `text-anchor="middle" letter-spacing="3"`),
      `<svg x="${cx - 55}" y="52" width="110" height="110" viewBox="0 0 100 100"><rect width="100" height="100" fill="${C.photo}" stroke="${C.ink}"/>` +
        `<circle cx="50" cy="38" r="18" fill="${C.figure}"/><path d="M18 100 Q18 62 50 60 Q82 62 82 100 Z" fill="${C.figure}"/></svg>`,
      t(cx, 180, 10, "NO PHOTO ON FILE", `text-anchor="middle" letter-spacing="2"`),
      t(cx, 206, 16, fit(d.name.toUpperCase(), w - 50, 16), `text-anchor="middle" font-weight="700"`),
      t(cx, 226, 12, fit(`A.K.A. "${d.login}"`, w - 50, 12), `text-anchor="middle"`),
    ];
    let y = 250;
    for (const line of wrap(`OCCUPATION: ${d.bio || "unknown"}`, w - 54, 12, 3)) {
      out.push(t(cx, y, 12, line, `text-anchor="middle"`));
      y += 16;
    }
    out.push(t(cx, Math.max(y + 6, 306), 12, "LAST SEEN: GitHub,", `text-anchor="middle"`));
    out.push(t(cx, Math.max(y + 22, 322), 12, "public record", `text-anchor="middle"`));
    return out.join("");
  },

  evidence(d, _o, w) {
    const iw = w - 2 * X0;
    const out = [t(X0, 38, 14, "EVIDENCE · REPOSITORIES", `letter-spacing="2"`)];
    const repos = d.repos.slice(0, 4);
    if (repos.length === 0) out.push(t(X0, 74, 13, "No exhibits filed yet."));
    repos.forEach((r, i) => {
      const y = 52 + i * 62;
      out.push(
        `<g class="tag" style="animation-delay:${(i * 0.2).toFixed(1)}s">` +
          `<rect x="${X0}" y="${y}" width="${iw}" height="54" fill="${C.tag}" stroke="${C.ink}" stroke-width="2"/>` +
          `<circle cx="${X0 + 12}" cy="${y + 27}" r="4" fill="${C.ink}"/>` +
          `<text x="${X0 + 24}" y="${y + 23}" font-size="14"><tspan font-weight="700">EXHIBIT ${"ABCD"[i]}</tspan> · ${esc(fit(r.name, iw - 130, 14))}</text>` +
          t(X0 + 24, y + 42, 12, fit(r.description || "No statement given.", iw - 34, 12), `font-style="italic"`) +
          `</g>`
      );
    });
    out.push(t(X0, 318, 12, fit(`Repos ${d.publicRepos} · Stars ${d.stars} · Tailing ${d.followers}`, iw, 12)));
    return out.join("");
  },

  activity(d, _o, w) {
    const iw = w - 2 * X0;
    const out = [t(X0, 38, 14, `ACTIVITY · LAST ${d.weeks.length} WEEKS`, `letter-spacing="2"`)];
    const top = 56;
    const ch = 150;
    const pk = Math.max(1, peak(d));
    const gap = 3;
    const bw = (iw - gap * (d.weeks.length - 1)) / Math.max(1, d.weeks.length);
    d.weeks.forEach((v, i) => {
      const hh = v === 0 ? ch * 0.03 : Math.max(ch * 0.06, (ch * v) / pk);
      const color = v === 0 ? C.faded : v >= pk * 0.6 ? C.red : C.ink;
      out.push(`<rect class="bar" x="${n(X0 + i * (bw + gap))}" y="${n(top + ch - hh)}" width="${n(bw)}" height="${n(hh)}" fill="${color}" style="animation-delay:${(i * 0.02).toFixed(2)}s"/>`);
    });
    out.push(`<line x1="${X0}" y1="${top + ch + 1}" x2="${X0 + iw}" y2="${top + ch + 1}" stroke="${C.ink}" stroke-width="2"/>`);
    out.push(t(X0, 236, 13, `${total(d)} ${unit(d)} in total.`));
    out.push(t(X0, 254, 13, `Busiest week: ${peak(d)}.`));
    const langs = d.languages.map((l) => `${l.name} ${Math.round(l.share * 100)}%`).join(" · ");
    let y = 282;
    for (const line of wrap(`Statement · ${langs || "no languages on file"}`, iw, 12, 3)) {
      out.push(t(X0, y, 12, line));
      y += 16;
    }
    return out.join("");
  },

  notes(d, o, w) {
    const iw = w - 2 * X0;
    const sum = total(d);
    const pk = peak(d);
    const lines = [
      `1. ${sum} ${unit(d)}. ${sum >= 50 ? "Consistent. Not lazy." : sum > 0 ? "Quiet, but present." : "Not a trace. Suspicious."}`,
      pk > 0 ? `2. Peak week: ${pk}. Something happened that week.` : "2. No peak week. Lying low.",
      d.stars === 0 ? "3. 0 stars. Humble, or nobody has looked yet." : `3. ${d.stars} stars. Witnesses are talking.`,
    ];
    const out = [t(X0, 38, 14, "DETECTIVE'S NOTES", `letter-spacing="2"`)];
    lines.forEach((line, i) => out.push(t(X0, 74 + i * 30, 18, fit(line, iw, 18, 0.45), `class="hand"`)));
    // Typewriter: the clip grows from nothing to the full line. The clip's own width is the
    // final one, so viewers that skip animation still show the text.
    out.push(
      `<clipPath id="typed"><rect x="${X0}" y="${170}" width="${iw}" height="26"><animate attributeName="width" dur="2.4s" calcMode="discrete" values="${Array.from({ length: 25 }, (_, k) => n((iw * k) / 24)).join(";")}"/></rect></clipPath>` +
        t(X0, 190, 16, fit(o.verdict, iw, 16), `clip-path="url(#typed)"`)
    );
    return out.join("");
  },

  reward(d, _o, w, h) {
    const x = M + 14;
    const y = M + 14;
    const bw = w - 2 * x;
    const bh = h - 2 * y;
    const iw = bw - 28;
    const out = [
      `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="none" stroke="${C.red}" stroke-width="1.5"/>`,
      `<rect x="${x + 4}" y="${y + 4}" width="${bw - 8}" height="${bh - 8}" fill="none" stroke="${C.red}" stroke-width="1.5"/>`,
      t(x + 14, y + 34, 18, "REWARD OFFERED", `letter-spacing="2" class="red reward"`),
    ];
    let ty = y + 60;
    const offer = `For the ${d.stars === 0 ? "first" : "next"} star on this file, the department buys a coffee.`;
    for (const line of wrap(offer, iw, 14, 3)) {
      out.push(t(x + 14, ty, 14, line));
      ty += 19;
    }
    ty = Math.max(ty + 8, y + 124);
    wrap("TIP LINE OPEN: star any repo that made you curious. Every star is a lead.", iw, 14, 3).forEach((line, i) => {
      out.push(
        i === 0 && line.startsWith("TIP LINE OPEN:")
          ? `<text x="${x + 14}" y="${ty}" font-size="14"><tspan font-weight="700">TIP LINE OPEN:</tspan>${esc(line.slice(14))}</text>`
          : t(x + 14, ty, 14, line)
      );
      ty += 19;
    });
    return out.join("");
  },

  footer(_d, o, w) {
    return t(X0, 28, 13, "GITHUB · PUBLIC RECORD") + t(w - X0, 28, 13, o.tagline, `text-anchor="end"`);
  },
};

export const noir: Theme = {
  name: "Noir Case File",
  description: "Your profile as a detective's case file: suspect card, evidence tags, an activity chart and a stamp.",
  tags: ["Animated", "Retro", "Story"],
  width: FULL,
  blocks: BLOCKS,
  rows: [["header"], ["suspect", "evidence", "activity"], ["notes", "reward"], ["footer"]],
  options: [
    { id: "verdict", label: "Typed verdict", default: "SUBJECT IS WORKING. INVESTIGATION ONGOING.", blocks: ["notes"] },
    { id: "tagline", label: "Footer tagline", default: "EXPLORING · BUILDING · LEARNING", blocks: ["footer"] },
  ],
  renderBlock(id, d, mode, o) {
    const { w, h } = BLOCKS[id as BlockId];
    const fill = id === "footer" ? C.card : C.paper;
    return svgDoc(w, h, css + paper(w, h, mode, fill) + RENDER[id as BlockId](d, o, w, h));
  },
};
