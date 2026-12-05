// Small helpers shared by the themes for writing SVG by hand.

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Round to one decimal so the SVG stays short.
export const n = (x: number) => +x.toFixed(1);

// Rough text fitting. `ratio` is the average character width in ems: about 0.6 for monospace,
// 0.55 for most serif/sans bold capitals at display sizes.
export const charsFor = (px: number, size: number, ratio = 0.6) => Math.max(1, Math.floor(px / (size * ratio)));

export const fit = (s: string, px: number, size: number, ratio = 0.6) => {
  const max = charsFor(px, size, ratio);
  return s.length <= max ? s : s.slice(0, max - 1) + "…";
};

export function wrap(s: string, px: number, size: number, maxLines: number, ratio = 0.6): string[] {
  const max = charsFor(px, size, ratio);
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
    lines[maxLines - 1] = fit(lines[maxLines - 1] + "…", px, size, ratio);
  }
  return lines;
}

// A rectangle with a separate radius per corner, like CSS border-radius
// (top-left, top-right, bottom-right, bottom-left). Radii that don't fit are scaled down
// the way browsers do it.
export function roundRect(x: number, y: number, w: number, h: number, r: [number, number, number, number]): string {
  let [tl, tr, br, bl] = r;
  const f = Math.min(1, w / (tl + tr || 1), w / (bl + br || 1), h / (tl + bl || 1), h / (tr + br || 1));
  [tl, tr, br, bl] = [tl * f, tr * f, br * f, bl * f];
  return (
    `M${n(x + tl)},${n(y)} H${n(x + w - tr)} A${n(tr)},${n(tr)} 0 0 1 ${n(x + w)},${n(y + tr)} ` +
    `V${n(y + h - br)} A${n(br)},${n(br)} 0 0 1 ${n(x + w - br)},${n(y + h)} ` +
    `H${n(x + bl)} A${n(bl)},${n(bl)} 0 0 1 ${n(x)},${n(y + h - bl)} ` +
    `V${n(y + tl)} A${n(tl)},${n(tl)} 0 0 1 ${n(x + tl)},${n(y)} Z`
  );
}

// "LazyMagician" → ["Lazy", "Magician"]; "octo-cat_99" → ["octo", "cat", "99"].
export const splitLogin = (login: string) =>
  login
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_-]+/)
    .filter(Boolean);

export const svgDoc = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="0 0 ${n(w)} ${n(h)}">${body}</svg>`;
