import { canSign, isAccessKey, signGrant } from "@/lib/grant";
import { isThemeId } from "@/lib/themes";

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const PREVIEW_SECONDS = 30 * 60;

// Issues a signed link for a theme and user. With the right access key the link is permanent
// (for a README); without one it expires after 30 minutes, enough for the builder's preview.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { theme, user, key } = (body ?? {}) as { theme?: unknown; user?: unknown; key?: unknown };
  if (typeof theme !== "string" || !isThemeId(theme)) return Response.json({ error: "Unknown theme" }, { status: 400 });
  if (typeof user !== "string" || !LOGIN.test(user)) return Response.json({ error: "Invalid GitHub username" }, { status: 400 });
  if (!canSign()) return Response.json({ error: "The server has no LINK_SECRET set" }, { status: 500 });

  const hasKey = typeof key === "string" && key.length > 0;
  if (hasKey && !isAccessKey(key)) return Response.json({ error: "That access key isn't valid" }, { status: 401 });
  const token = hasKey
    ? signGrant({ t: theme, u: user })
    : signGrant({ t: theme, u: user, x: Math.floor(Date.now() / 1000) + PREVIEW_SECONDS });
  return Response.json({ token, permanent: hasKey }, { headers: { "Cache-Control": "no-store" } });
}
