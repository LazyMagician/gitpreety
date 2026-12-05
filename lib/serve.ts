import { loadProfile, type Profile } from "./github";
import { cleanText, hasBlock, type Layout, type Mode, type Options } from "./layout";
import { resolveTheme, type Theme } from "./themes";

const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/;

const SVG_HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
};

// Every block of a theme in one image, rows stacked in order. Works for any theme: each block
// is already a complete <svg>, and an <svg> can sit inside another one at an x/y position.
function renderAll(theme: Theme, data: Profile, mode: Mode, opts: Options): string {
  const parts: string[] = [];
  let y = 0;
  for (const row of theme.rows) {
    let x = 0;
    let rowH = 0;
    for (const id of row) {
      const { w, h } = theme.blocks[id];
      parts.push(theme.renderBlock(id, data, mode, opts).replace(/^<svg\b/, `<svg x="${+x.toFixed(2)}" y="${y}"`));
      x += w;
      rowH = Math.max(rowH, h);
    }
    y += rowH;
  }
  const w = theme.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${y}" viewBox="0 0 ${w} ${y}">${parts.join("")}</svg>`;
}

// Serves one block (block given) or the whole dashboard as a single SVG (block omitted).
export async function serveSkin(request: Request, slug: string, user: string, block?: string): Promise<Response> {
  const theme = resolveTheme(slug);
  if (!theme) return new Response("Not found", { status: 404 });
  if (block !== undefined && !hasBlock(theme, block)) return new Response("Unknown block", { status: 404 });
  if (!LOGIN_PATTERN.test(user)) return new Response("Invalid GitHub username", { status: 400 });

  const q = new URL(request.url).searchParams;
  // ?mode=light gives the light palette; anything else, or nothing, gives dark.
  const mode: Mode = q.get("mode") === "light" ? "light" : "dark";
  const opts: Options = Object.fromEntries(theme.options.map((o) => [o.id, cleanText(q.get(o.id), o.default)]));

  try {
    const data = await loadProfile(user);
    if (!data) return new Response("GitHub user not found", { status: 404 });

    const svg = block === undefined ? renderAll(theme, data, mode, opts) : theme.renderBlock(block, data, mode, opts);
    return new Response(svg, { headers: SVG_HEADERS });
  } catch {
    return new Response("Could not load GitHub data right now", { status: 502 });
  }
}

// The theme's layout as JSON, for the builder page. Holds no drawing code and no user data.
export function serveLayout(slug: string): Response {
  const theme = resolveTheme(slug);
  if (!theme) return new Response("Not found", { status: 404 });
  const layout: Layout = { width: theme.width, blocks: theme.blocks, rows: theme.rows, options: theme.options };
  return Response.json(layout, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
