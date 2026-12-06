import type { Profile } from "../github";
import type { Mode, Options } from "../layout";
import { OPEN, POLAROID, TROPHY } from "./noir-assets";
import { esc, fit, n, roundRect, splitLogin, svgDoc, wrap } from "./svg";
import type { Theme } from "./types";

// A detective's case file on the subject. Aged paper cards on a dark desk; the cards keep their
// colours in both GitHub themes, only the shadow changes. The polaroid, the OPEN stamp and the
// trophy ribbon are pictures cut from assets/noir/sheet.png (see scripts/noir-assets.py).

const FULL = 820;
const M = 6; // transparent margin around each card
const PAD = 16;
const X0 = M + PAD;

const BLOCKS = {
  header: { w: FULL, h: 160, label: "Case header" },
  suspect: { w: 210, h: 300, label: "Suspect profile" },
  evidence: { w: 300, h: 300, label: "Evidence · repositories" },
  activity: { w: 310, h: 300, label: "Activity chart" },
  notes: { w: 456, h: 190, label: "Detective's notes" },
  reward: { w: 364, h: 190, label: "Reward" },
  footer: { w: FULL, h: 46, label: "Footer" },
};
type BlockId = keyof typeof BLOCKS;

// Web fonts can't load inside a README image, so each family falls back to a close system font.
const TYPE = "'Courier Prime','Special Elite','Courier New',Courier,monospace";
const SERIF = "'Playfair Display','Bookman Old Style',Georgia,'Times New Roman',serif";

const C = {
  paper: "#eadcb8",
  card: "#efe3c4",
  tag: "#f6eedb",
  pill: "#f5df9f",
  tip: "#f7e3a4",
  ink: "#1f1b16",
  red: "#b3201f",
  gold: "#a8843a",
  faded: "#8a7d5f",
  photo: "#b9a37c",
  figure: "#2f2a23",
};
// Exhibit tabs and language dots, in order.
const ACCENTS = ["#c0302a", "#e0a81c", "#6f9a3c", "#2f6fbf", "#8e44ad", "#16a085"];
const SHADOW: Record<Mode, string> = { dark: "rgba(0,0,0,0.7)", light: "rgba(60,45,20,0.3)" };

const css = `<style>
text{font-family:${TYPE};fill:${C.ink}}
.serif{font-family:${SERIF};font-weight:700}
.it{font-style:italic}
.b{font-weight:700}
.red{fill:${C.red}}
.gold{fill:${C.gold}}
.blink{animation:blink 1.6s steps(1) infinite}
@keyframes blink{0%,49%{opacity:1}50%,100%{opacity:0.25}}
.stamp{transform-box:fill-box;transform-origin:center;animation:stamp .8s ease-out both}
@keyframes stamp{0%{transform:scale(2.4);opacity:0}60%{transform:scale(.95);opacity:1}100%{transform:scale(1);opacity:1}}
.tag{animation:tagDrop .7s ease-out both}
@keyframes tagDrop{from{opacity:0}to{opacity:1}}
.bar{transform-box:fill-box;transform-origin:bottom;animation:bar .9s ease-out both}
@keyframes bar{from{transform:scaleY(0)}to{transform:scaleY(1)}}
</style>`;

// Octicons (16×16).
const ICON = {
  github:
    "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z",
  star: "M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.751.751 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z",
  branch:
    "M9.5 3.25a2.25 2.25 0 113 2.122V6A2.5 2.5 0 0110 8.5H6a1 1 0 00-1 1v1.128a2.251 2.251 0 11-1.5 0V5.372a2.25 2.25 0 111.5 0v1.836A2.493 2.493 0 016 7h4a1 1 0 001-1v-.628A2.25 2.25 0 019.5 3.25zm-6 0a.75.75 0 101.5 0 .75.75 0 00-1.5 0zm8.25-.75a.75.75 0 100 1.5.75.75 0 000-1.5zM4.25 12a.75.75 0 100 1.5.75.75 0 000-1.5z",
  flame:
    "M9.533.753V.752c.217 2.385 1.463 3.626 2.653 4.81C13.37 6.74 14.498 7.863 14.498 10c0 3.459-3.141 6-6.5 6S1.5 13.512 1.5 10c0-1.33.425-2.55 1.072-3.392.313-.406.943-.408 1.279-.022.144.163.255.343.37.528l.015.024c.113.18.229.367.38.535.33.369.734.505 1.06.286.48-.32.553-.91.43-1.433-.23-.977-.31-1.89-.1-2.82.346-1.522 1.358-2.792 2.783-3.65A.75.75 0 019.533.753z",
  calendar:
    "M4.75 0a.75.75 0 01.75.75V2h5V.75a.75.75 0 011.5 0V2h1.25c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0113.25 16H2.75A1.75 1.75 0 011 14.25V3.75C1 2.784 1.784 2 2.75 2H4V.75A.75.75 0 014.75 0zM2.5 7.5v6.75c0 .138.112.25.25.25h10.5a.25.25 0 00.25-.25V7.5zm10.75-4H2.75a.25.25 0 00-.25.25V6h11V3.75a.25.25 0 00-.25-.25z",
  code: "M11.28 3.22l4.25 4.25a.75.75 0 010 1.06l-4.25 4.25a.749.749 0 01-1.275-.326.749.749 0 01.215-.734L13.94 8l-3.72-3.72a.749.749 0 01.326-1.275.749.749 0 01.734.215zm-6.56 0a.751.751 0 011.042.018.751.751 0 01.018 1.042L2.06 8l3.72 3.72a.749.749 0 01-.326 1.275.749.749 0 01-.734-.215L.47 8.53a.75.75 0 010-1.06z",
  folder:
    "M1.75 1A1.75 1.75 0 000 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0016 13.25v-8.5A1.75 1.75 0 0014.25 3H7.5a.25.25 0 01-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75z",
  bulb: "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 01-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 00-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 01-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75zM5.75 12h4.5a.75.75 0 010 1.5h-4.5a.75.75 0 010-1.5zM6 15.25a.75.75 0 01.75-.75h2.5a.75.75 0 010 1.5h-2.5a.75.75 0 01-.75-.75z",
};

const icon = (d: string, x: number, y: number, size: number, fill: string = C.ink, extra = "") =>
  `<path transform="translate(${n(x)},${n(y)}) scale(${n(size / 16 * 100) / 100})" d="${d}" fill="${fill}" ${extra}/>`;

const total = (d: Profile) => d.weeks.reduce((a, b) => a + b, 0);
const peak = (d: Profile) => Math.max(0, ...d.weeks);
const unit = (d: Profile) => (d.weeksUnit === "contributions" ? "contributions" : "pushes");
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

// The card: aged paper with a fine grain, a few darker blotches and darker edges.
function paper(w: number, h: number, mode: Mode, fill = C.paper): string {
  const cw = n(w - 2 * M);
  const ch = n(h - 2 * M);
  return (
    `<defs>` +
    `<filter id="sh" x="-5%" y="-5%" width="110%" height="125%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="${SHADOW[mode]}"/></filter>` +
    `<filter id="soft" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.2" flood-color="rgba(70,50,15,0.35)"/></filter>` +
    `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7"/>` +
    `<feColorMatrix values="0 0 0 0 0.35 0 0 0 0 0.26 0 0 0 0 0.12 0.7 0 0 0 -0.25"/></filter>` +
    `<filter id="blot" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="${w + h}"/>` +
    `<feColorMatrix values="0 0 0 0 0.55 0 0 0 0 0.4 0 0 0 0 0.18 0.9 0 0 0 -0.38"/></filter>` +
    `<radialGradient id="edge" cx="50%" cy="50%" r="75%"><stop offset="60%" stop-color="#7a5a24" stop-opacity="0"/><stop offset="100%" stop-color="#7a5a24" stop-opacity="0.28"/></radialGradient>` +
    `</defs>` +
    `<rect x="${M}" y="${M}" width="${cw}" height="${ch}" fill="${fill}" filter="url(#sh)"/>` +
    `<rect x="${M}" y="${M}" width="${cw}" height="${ch}" filter="url(#blot)"/>` +
    `<rect x="${M}" y="${M}" width="${cw}" height="${ch}" filter="url(#grain)"/>` +
    `<rect x="${M}" y="${M}" width="${cw}" height="${ch}" fill="url(#edge)"/>`
  );
}

const t = (x: number, y: number, size: number, text: string, extra = "") =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${size}" ${extra}>${esc(text)}</text>`;

const heading = (x: number, y: number, text: string, rule?: number) =>
  t(x, y, 14, text, `letter-spacing="2.5"`) +
  (rule ? `<line x1="${x}" y1="${y + 10}" x2="${x + rule}" y2="${y + 10}" stroke="${C.ink}" stroke-opacity="0.45"/>` : "");

const pic = (a: { w: number; h: number; src: string }, x: number, y: number, w: number, extra = "") =>
  `<image href="${a.src}" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n((a.h * w) / a.w)}" ${extra}/>`;

const RENDER: Record<BlockId, (d: Profile, o: Options, w: number, h: number) => string> = {
  header(d, _o, w, h) {
    const title = `The ${splitLogin(d.login).map(cap).join(" ")}`;
    const sum = total(d);
    const verdict = sum >= 100 ? "busy" : sum >= 30 ? "active" : sum > 0 ? "quiet" : "missing";
    const bio = d.bio ? ` · ${d.bio.toUpperCase()}` : "";
    const year = new Date(d.createdAt).getFullYear();
    const sw = 172; // stamp width
    const sx = w - M - 26 - sw;
    const stamp = d.activeThisWeek
      ? pic(OPEN, sx, 30, sw, `class="stamp"`)
      : `<g class="stamp"><g transform="rotate(-10 ${sx + sw / 2} 72)">` +
        `<rect x="${sx + 8}" y="40" width="${sw - 16}" height="66" rx="8" fill="${C.tag}" stroke="${C.red}" stroke-width="5"/>` +
        `<rect x="${sx + 15}" y="47" width="${sw - 30}" height="52" rx="4" fill="none" stroke="${C.red}" stroke-width="1.5" stroke-dasharray="3 2"/>` +
        `<text x="${sx + sw / 2}" y="87" text-anchor="middle" font-size="38" letter-spacing="3" class="serif red">COLD</text></g></g>`;
    // A faint fingerprint pressed into the paper, under the stamp.
    const print = Array.from({ length: 11 }, (_, i) => {
      const r = 8 + i * 7;
      return `<ellipse cx="${w - 150}" cy="${h + 6}" rx="${r}" ry="${n(r * 0.78)}" stroke-dasharray="${18 + i * 3} 4"/>`;
    }).join("");
    return [
      `<clipPath id="card"><rect x="${M}" y="${M}" width="${w - 2 * M}" height="${h - 2 * M}"/></clipPath>`,
      `<g clip-path="url(#card)" fill="none" stroke="${C.ink}" stroke-opacity="0.07" stroke-width="2" transform="rotate(-18 ${w - 150} ${h})">${print}</g>`,
      `<text x="${X0 + 12}" y="44" font-size="16" letter-spacing="4.5">CASE FILE Nº ${year} · <tspan class="gold blink">CLASSIFIED</tspan></text>`,
      t(X0 + 12, 92, 44, fit(title, sx - X0 - 20, 44, 0.56), `class="serif"`),
      t(X0 + 12, 122, 21, fit(`Who is this suspect? ${sum} ${unit(d)} in 26 weeks says: ${verdict}.`, sx - X0 + 40, 21, 0.47), `class="serif it red"`),
      t(X0 + 12, 145, 14, fit(`SUBJECT: ${d.name.toUpperCase()}${bio}`, w - 2 * X0 - 24, 14, 0.62), `letter-spacing="1"`),
      stamp,
    ].join("");
  },

  suspect(d, _o, w) {
    const cx = w / 2;
    const pw = 124; // polaroid width
    const s = pw / POLAROID.w;
    const px = cx - pw / 2 + 4;
    const py = 46;
    const out = [
      t(cx, 38, 14, "SUSPECT PHOTO", `text-anchor="middle" letter-spacing="3"`),
      // The photo sits behind the polaroid's window (polaroid image coordinates, tilted with the
      // frame): the GitHub profile picture, or a sepia silhouette when there is none.
      `<defs><radialGradient id="vig" cx="50%" cy="45%" r="65%"><stop offset="0%" stop-color="#cdb98f"/><stop offset="70%" stop-color="${C.photo}"/><stop offset="100%" stop-color="#7d6a4a"/></radialGradient></defs>`,
      `<g transform="translate(${n(px)},${py}) scale(${n(s * 1000) / 1000})"><g transform="rotate(-5 166 158)">` +
        (d.avatar
          ? `<rect x="38" y="36" width="256" height="248" fill="${C.photo}"/>` +
            `<image href="${d.avatar}" x="38" y="36" width="256" height="248" preserveAspectRatio="xMidYMid slice"/>`
          : `<rect x="38" y="36" width="256" height="248" fill="url(#vig)"/>` +
            `<circle cx="166" cy="128" r="40" fill="${C.figure}"/>` +
            `<path d="M86 290 Q86 186 166 182 Q246 186 246 290 Z" fill="${C.figure}"/>`) +
        `</g></g>`,
      pic(POLAROID, px, py, pw),
      t(cx, 189, 9, d.avatar ? "PHOTO ON FILE" : "NO PHOTO ON FILE", `text-anchor="middle" letter-spacing="2"`),
      t(cx, 209, 19, fit(d.name.toUpperCase(), w - 40, 19, 0.62), `text-anchor="middle" class="b"`),
      t(cx, 223, 10, fit(`A.K.A. "${d.login}"`, w - 40, 10), `text-anchor="middle" letter-spacing="1.5"`),
    ];
    const tx = X0 + 22;
    const tw = w - tx - X0 + 4;
    const occ = wrap(`OCCUPATION: ${d.bio || "unknown"}`, tw, 9.5, 3);
    let y = 242;
    out.push(icon(ICON.code, X0, y - 13 + (occ.length * 10.5) / 2, 16));
    for (const line of occ) {
      out.push(t(tx, y, 9.5, line));
      y += 10.5;
    }
    y = Math.max(y + 6, 266);
    out.push(icon(ICON.github, X0, y - 4, 15));
    out.push(t(tx, y, 9.5, "LAST SEEN: GitHub,"));
    out.push(t(tx, y + 10.5, 9.5, "public record"));
    return out.join("");
  },

  evidence(d, _o, w) {
    const iw = w - 2 * X0;
    const out = [heading(X0, 38, "EVIDENCE · REPOSITORIES")];
    const repos = d.repos.slice(0, 4);
    if (repos.length === 0) out.push(t(X0, 80, 12, "No exhibits filed yet.", `class="it"`));
    repos.forEach((r, i) => {
      const y = 52 + i * 55;
      const th = 46;
      const star = `${r.stars}`;
      const pillW = 26 + star.length * 7.2;
      const pillX = X0 + iw - pillW - 8;
      const textW = pillX - (X0 + 38) - 6;
      out.push(
        `<g class="tag" style="animation-delay:${(i * 0.2).toFixed(1)}s">` +
          `<rect x="${X0}" y="${y}" width="${iw}" height="${th}" rx="5" fill="${C.tag}" filter="url(#soft)"/>` +
          `<path d="${roundRect(X0, y, 4, th, [4, 0, 0, 4])}" fill="${ACCENTS[i]}"/>` +
          icon(ICON.folder, X0 + 14, y + 13, 15) +
          `<text x="${X0 + 38}" y="${y + 19}" font-size="12"><tspan class="b">EXHIBIT ${"ABCD"[i]}</tspan> · ${esc(fit(r.name, textW - 92, 12))}</text>` +
          t(X0 + 38, y + 35, 10, fit(r.description || "No statement given.", textW, 10), `class="it"`) +
          `<rect x="${n(pillX)}" y="${y + 13}" width="${n(pillW)}" height="20" rx="10" fill="${C.pill}"/>` +
          icon(ICON.star, pillX + 7, y + 17, 12) +
          t(pillX + 22, y + 27.5, 12, star, `class="b"`) +
          `</g>`
      );
    });
    // Repos · Stars · Tailing, each with its icon.
    let x = X0;
    const y = 284;
    for (const [ic, label, outline] of [
      [ICON.github, `Repos ${d.publicRepos}`, false],
      [ICON.star, `Stars ${d.stars}`, true],
      [ICON.branch, `Tailing ${d.followers}`, false],
    ] as const) {
      if (x > X0) {
        out.push(t(x, y, 11, "·"));
        x += 14;
      }
      out.push(icon(ic, x, y - 10, 13, outline ? "none" : C.ink, outline ? `stroke="${C.ink}" stroke-width="1.6"` : ""));
      const room = X0 + iw - x - 18;
      const text = fit(label, room, 11);
      out.push(t(x + 18, y, 11, text));
      x += 18 + text.length * 6.6 + 8;
    }
    return out.join("");
  },

  activity(d, _o, w) {
    const iw = w - 2 * X0;
    const out = [heading(X0, 38, `ACTIVITY · LAST ${d.weeks.length} WEEKS`, iw)];
    const top = 62;
    const ch = 108;
    const base = top + ch;
    const pk = Math.max(1, peak(d));
    const gap = 3;
    const left = X0 + 6;
    const bw = (iw - 6 - gap * (d.weeks.length - 1)) / Math.max(1, d.weeks.length);
    d.weeks.forEach((v, i) => {
      const hh = v === 0 ? ch * 0.04 : Math.max(ch * 0.08, (ch * v) / pk);
      const color = v === 0 ? C.faded : v >= pk * 0.6 ? C.red : C.ink;
      out.push(`<rect class="bar" x="${n(left + i * (bw + gap))}" y="${n(base - hh)}" width="${n(bw)}" height="${n(hh)}" fill="${color}" style="animation-delay:${(i * 0.02).toFixed(2)}s"/>`);
    });
    out.push(`<path d="M${X0} ${top - 4} V${base + 1} H${X0 + iw}" fill="none" stroke="${C.ink}" stroke-width="2"/>`);

    // Totals.
    const sy = 182;
    const cell = iw / 3;
    out.push(`<rect x="${X0}" y="${sy}" width="${iw}" height="46" rx="6" fill="${C.tag}" filter="url(#soft)"/>`);
    const stats: [string, string, string, string][] = [
      [ICON.github, C.ink, `${total(d)}`, cap(unit(d))],
      [ICON.flame, C.red, `${peak(d)}`, "Busiest Week"],
      [ICON.calendar, C.ink, `${d.weeks.length}`, "Weeks"],
    ];
    stats.forEach(([ic, color, value, label], i) => {
      const cx = X0 + i * cell;
      if (i > 0) out.push(`<line x1="${n(cx)}" y1="${sy + 8}" x2="${n(cx)}" y2="${sy + 38}" stroke="${C.ink}" stroke-opacity="0.3"/>`);
      out.push(icon(ic, cx + 6, sy + 14, 17, color));
      out.push(t(cx + 27, sy + 22, 17, fit(value, cell - 30, 17), `class="b"`));
      out.push(t(cx + 27, sy + 37, 7.8, fit(label, cell - 28, 7.8, 0.58)));
    });

    // Languages, three to a row.
    const ly = 236;
    out.push(`<rect x="${X0}" y="${ly}" width="${iw}" height="52" rx="6" fill="${C.tag}" filter="url(#soft)"/>`);
    const langs = d.languages.slice(0, 6);
    if (langs.length === 0) out.push(t(X0 + 12, ly + 30, 11, "No languages on file.", `class="it"`));
    // Uneven columns: the most used language, first, tends to have the longest name.
    const cols = [0, 0.4, 0.75, 1];
    langs.forEach((l, i) => {
      const c = i % 3;
      const lx = X0 + 8 + cols[c] * (iw - 8);
      const colW = (cols[c + 1] - cols[c]) * (iw - 8);
      const y = ly + 20 + Math.floor(i / 3) * 21;
      out.push(`<circle cx="${n(lx + 5)}" cy="${y - 4}" r="5" fill="${ACCENTS[i]}"/>`);
      out.push(t(lx + 13, y, 9.5, fit(`${l.name} ${Math.round(l.share * 100)}%`, colW - 16, 9.5, 0.6)));
    });
    return out.join("");
  },

  notes(d, o, w) {
    const iw = w - 2 * X0;
    const sum = total(d);
    const pk = peak(d);
    const lines: [boolean, string][] = [
      [sum > 0, `${sum} ${unit(d)}. ${sum >= 50 ? "Consistent. Not lazy." : sum > 0 ? "Quiet, but present." : "Not a trace. Suspicious."}`],
      [pk > 0, pk > 0 ? `Peak week: ${pk}. Something happened that week.` : "No peak week. Lying low."],
      [false, d.stars === 0 ? "0 stars. Humble, or nobody has looked yet." : `${d.stars} stars. Witnesses are talking.`],
    ];
    const out = [heading(X0, 38, "DETECTIVE'S NOTES", iw)];
    lines.forEach(([checked, line], i) => {
      const y = 72 + i * 27;
      out.push(`<rect x="${X0 + 2}" y="${y - 12}" width="14" height="14" fill="none" stroke="${C.ink}" stroke-width="1.6"/>`);
      if (checked) out.push(`<path d="M${X0 + 4} ${y - 6} L${X0 + 9} ${y - 1} L${X0 + 19} ${y - 15}" fill="none" stroke="${C.red}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`);
      out.push(t(X0 + 28, y, 13, fit(line, iw - 30, 13), `class="it"`));
      out.push(`<line x1="${X0 + 24}" y1="${y + 9}" x2="${X0 + iw}" y2="${y + 9}" stroke="${C.ink}" stroke-opacity="0.35" stroke-dasharray="3 3"/>`);
    });
    // Typewriter: the clip grows from nothing to the full line. The clip's own width is the
    // final one, so viewers that skip animation still show the text.
    const vy = 160;
    out.push(
      `<rect x="${X0}" y="${vy - 16}" width="4" height="22" fill="${C.red}"/>` +
        `<clipPath id="typed"><rect x="${X0 + 12}" y="${vy - 18}" width="${iw - 12}" height="26"><animate attributeName="width" dur="2.4s" calcMode="discrete" values="${Array.from({ length: 25 }, (_, k) => n(((iw - 12) * k) / 24)).join(";")}"/></rect></clipPath>` +
        t(X0 + 14, vy, 14, fit(o.verdict, iw - 14, 14, 0.62), `class="b" letter-spacing="0.5" clip-path="url(#typed)"`)
    );
    return out.join("");
  },

  reward(d, _o, w, h) {
    const x = M + 10;
    const y = M + 10;
    const bw = w - 2 * x;
    const bh = h - 2 * y;
    const tx = x + 18;
    const rw = 44; // ribbon width
    const out = [
      `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" fill="none" stroke="${C.red}" stroke-width="1.5"/>`,
      `<rect x="${x + 4}" y="${y + 4}" width="${bw - 8}" height="${bh - 8}" fill="none" stroke="${C.red}" stroke-width="1.5"/>`,
      pic(TROPHY, x + bw - rw - 16, y - 2, rw),
      t(tx, y + 38, 17, "REWARD OFFERED", `letter-spacing="3" class="red b blink"`),
    ];
    let ty = y + 64;
    const offer = `For the ${d.stars === 0 ? "first" : "next"} star on this file, the department buys a coffee.`;
    for (const line of wrap(offer, bw - 2 * 18 - rw, 12.5, 2)) {
      out.push(t(tx, ty, 12.5, line));
      ty += 17;
    }
    const tipX = x + 12;
    const tipW = bw - 24;
    const tipY = y + bh - 64;
    out.push(`<rect x="${tipX}" y="${tipY}" width="${tipW}" height="50" rx="6" fill="${C.tip}" filter="url(#soft)"/>`);
    out.push(icon(ICON.bulb, tipX + 10, tipY + 15, 20));
    wrap("TIP LINE OPEN: star any repo that made you curious. Every star is a lead.", tipW - 50, 11, 2).forEach((line, i) => {
      const ly = tipY + 21 + i * 16;
      out.push(
        i === 0 && line.startsWith("TIP LINE OPEN:")
          ? `<text x="${tipX + 40}" y="${ly}" font-size="11"><tspan class="b">TIP LINE OPEN:</tspan>${esc(line.slice(14))}</text>`
          : t(tipX + 40, ly, 11, line)
      );
    });
    return out.join("");
  },

  footer(_d, o, w) {
    const tag = fit(o.tagline, w / 2, 13, 0.72);
    const tagW = tag.length * (13 * 0.6 + 1.5);
    const chev = w - X0 - 10 - tagW - 30;
    return (
      icon(ICON.github, X0 + 8, 15, 16) +
      t(X0 + 30, 29, 13, "GITHUB · PUBLIC RECORD", `letter-spacing="1.5"`) +
      `<path d="M${n(chev)} 18 l5 5 l-5 5 M${n(chev + 6)} 18 l5 5 l-5 5 M${n(chev + 12)} 18 l5 5 l-5 5" fill="none" stroke="${C.ink}" stroke-width="1.6"/>` +
      t(w - X0 - 10, 29, 13, tag, `text-anchor="end" letter-spacing="1.5"`)
    );
  },
};

export const noir: Theme = {
  name: "Noir Case File",
  description: "Your profile as a detective's case file: suspect polaroid, evidence tags, an activity chart and a stamp.",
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
