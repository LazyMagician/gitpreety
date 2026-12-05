import { serveGrant } from "@/lib/serve";

export const revalidate = 1800;

// One block of the dashboard from a signed link, e.g. /k/<token>/header.
export async function GET(request: Request, { params }: { params: Promise<{ token: string; block: string }> }) {
  const { token, block } = await params;
  return serveGrant(request, token, block);
}
