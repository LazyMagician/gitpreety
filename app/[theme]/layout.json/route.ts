import { serveLayout } from "@/lib/serve";

// /SLUG/layout.json: the blocks, rows and text options of the slug's theme, for the builder page.
// A GitHub username can't contain a dot, so this never shadows /SLUG/USERNAME.
export async function GET(_request: Request, { params }: { params: Promise<{ theme: string }> }) {
  const { theme } = await params;
  return serveLayout(theme);
}
