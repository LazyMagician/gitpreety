import { serveSkin } from "@/lib/serve";

export const revalidate = 1800;

// The whole dashboard as one image.
export async function GET(request: Request, { params }: { params: Promise<{ theme: string; user: string }> }) {
  const { theme, user } = await params;
  return serveSkin(request, theme, user);
}
