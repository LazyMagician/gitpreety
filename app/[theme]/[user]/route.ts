import { loadRadarData } from "@/lib/github";
import { resolveTheme } from "@/lib/themes";

export const revalidate = 1800;

const LOGIN_PATTERN = /^[A-Za-z0-9-]{1,39}$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ theme: string; user: string }> }
) {
  const { theme, user } = await params;

  const render = resolveTheme(theme);
  if (!render) return new Response("Not found", { status: 404 });
  if (!LOGIN_PATTERN.test(user)) return new Response("Invalid GitHub username", { status: 400 });

  try {
    const data = await loadRadarData(user);
    if (!data) return new Response("GitHub user not found", { status: 404 });

    return new Response(render(data), {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
      },
    });
  } catch {
    return new Response("Could not load GitHub data right now", { status: 502 });
  }
}
