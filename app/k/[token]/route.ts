import { serveGrant } from "@/lib/serve";

export const revalidate = 1800;

// The whole dashboard as one image, from a signed link.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return serveGrant(request, token);
}
