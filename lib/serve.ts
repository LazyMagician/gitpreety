import { loadProfile, type Profile } from "./github";
import { readGrant } from "./grant";
import { hasBlock, readOption, type Mode, type Options } from "./layout";
import { SAMPLE_LOGIN, SAMPLE_PROFILE } from "./sample";
import { isThemeId, resolveTheme, type Theme } from "./themes";

const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/;

const SVG_HEADERS = {
  "Content-Type": "image/svg+xml; charset=utf-8",
  "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
};

// Ids (clip paths, filters, gradients) are document-wide, so once blocks share one image two
// blocks that both define id="in" would both use the first one. Prefix each block's ids with
// the block's name, and the references to them too.
function scopeIds(svg: string, block: string): string {
  return svg
    .replace(/\bid="([^"]+)"/g, `id="${block}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${block}-$1)`)
    .replace(/href="#([^"]+)"/g, `href="#${block}-$1"`);
}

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
      parts.push(scopeIds(theme.renderBlock(id, data, mode, opts), id).replace(/^<svg\b/, `<svg x="${+x.toFixed(2)}" y="${y}"`));
      x += w;
      rowH = Math.max(rowH, h);
    }
    y += rowH;
  }
  const w = theme.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${y}" viewBox="0 0 ${w} ${y}">${parts.join("")}</svg>`;
}

const NO_STORE = { "Cache-Control": "no-store" };
const forbidden = () =>
  new Response("This link isn't valid. Get your link from the Git Preety Skins builder.", { status: 403, headers: NO_STORE });

// /<theme>/<user>: open only for the sample profile (the builder's gallery and preview), and for
// older private slugs from THEME_ALIASES. A real user needs a signed link, served by serveGrant.
export async function serveSkin(request: Request, slug: string, user: string, block?: string): Promise<Response> {
  if (user !== SAMPLE_LOGIN && isThemeId(slug)) return forbidden();
  return render(request, slug, user, block);
}

// /k/<token>: the theme and user come from the signed token, so neither can be changed.
export async function serveGrant(request: Request, token: string, block?: string): Promise<Response> {
  const grant = readGrant(token);
  if (!grant || !isThemeId(grant.t)) return forbidden();
  return render(request, grant.t, grant.u, block);
}

// Serves one block (block given) or the whole dashboard as a single SVG (block omitted).
async function render(request: Request, slug: string, user: string, block?: string): Promise<Response> {
  const theme = resolveTheme(slug);
  if (!theme) return new Response("Not found", { status: 404 });
  if (block !== undefined && !hasBlock(theme, block)) return new Response("Unknown block", { status: 404 });
  const sample = user === SAMPLE_LOGIN;
  if (!sample && !LOGIN_PATTERN.test(user)) return new Response("Invalid GitHub username", { status: 400 });

  const q = new URL(request.url).searchParams;
  // ?mode=light gives the light palette; anything else, or nothing, gives dark.
  const mode: Mode = q.get("mode") === "light" ? "light" : "dark";
  const opts: Options = Object.fromEntries(theme.options.map((o) => [o.id, readOption(o, q.get(o.id))]));

  try {
    const data = sample ? SAMPLE_PROFILE : await loadProfile(user);
    if (!data) return new Response("GitHub user not found", { status: 404 });

    const svg = block === undefined ? renderAll(theme, data, mode, opts) : theme.renderBlock(block, data, mode, opts);
    return new Response(svg, { headers: SVG_HEADERS });
  } catch {
    return new Response("Could not load GitHub data right now", { status: 502 });
  }
}
