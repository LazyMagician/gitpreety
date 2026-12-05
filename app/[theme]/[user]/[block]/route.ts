import { serveSkin } from "@/lib/serve";

export const revalidate = 1800;

// One block of the dashboard, e.g. /SLUG/octocat/radar.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ theme: string; user: string; block: string }> }
) {
  const { theme, user, block } = await params;
  return serveSkin(request, theme, user, block);
}
