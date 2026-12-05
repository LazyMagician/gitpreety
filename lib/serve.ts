import { loadProfile } from "./github";
import { cleanText, DEFAULT_OPTIONS, isBlock, type Options } from "./layout";
import { resolveTheme, type Mode } from "./themes";

const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/;

// Serves one block (block given) or the whole dashboard as a single SVG (block omitted).
export async function serveSkin(request: Request, slug: string, user: string, block?: string): Promise<Response> {
  const theme = resolveTheme(slug);
  if (!theme) return new Response("Not found", { status: 404 });
  const id = block === undefined ? undefined : isBlock(block) ? block : null;
  if (id === null) return new Response("Unknown block", { status: 404 });
  if (!LOGIN_PATTERN.test(user)) return new Response("Invalid GitHub username", { status: 400 });

  const q = new URL(request.url).searchParams;
  // ?mode=light gives the light palette; anything else, or nothing, gives dark.
  const mode: Mode = q.get("mode") === "light" ? "light" : "dark";
  const opts: Options = {
    status: cleanText(q.get("status"), DEFAULT_OPTIONS.status),
    tagline: cleanText(q.get("tagline"), DEFAULT_OPTIONS.tagline),
  };

  try {
    const data = await loadProfile(user);
    if (!data) return new Response("GitHub user not found", { status: 404 });

    const svg = id === undefined ? theme.all(data, mode, opts) : theme.block(id, data, mode, opts);
    return new Response(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
      },
    });
  } catch {
    return new Response("Could not load GitHub data right now", { status: 502 });
  }
}
