import { listThemes } from "@/lib/themes";
import Builder from "./builder";

// The address README code should point at. Each Vercel deployment also has its own snapshot
// address, which is login-protected and never updated, so code copied there must not use it.
// NEXT_PUBLIC_SITE_URL overrides; on Vercel the project's main domain is the default.
function siteUrl(): string | undefined {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return undefined;
}

export default function Home() {
  return <Builder themes={listThemes()} siteUrl={siteUrl()} />;
}
