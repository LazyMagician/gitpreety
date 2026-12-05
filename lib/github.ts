const API = "https://api.github.com";
const REVALIDATE_SECONDS = 1800;

export type RadarData = {
  login: string;
  publicRepos: number;
  followers: number;
  pushes: { repo: string; commits: number }[];
  newRepos: string[];
};

type GhUser = { public_repos: number; followers: number };
type GhEvent = { type: string; created_at: string; repo: { name: string }; payload: { size?: number } };
type GhRepo = { name: string; created_at: string };

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "readme-skins",
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

async function gh<T>(path: string): Promise<T | null> {
  // `next` is a Next.js fetch option that the standard RequestInit type doesn't include.
  const init = {
    headers: headers(),
    next: { revalidate: REVALIDATE_SECONDS },
  } as RequestInit;
  const res = await fetch(API + path, init);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status} for ${path}`);
  return (await res.json()) as T;
}

export async function loadRadarData(login: string): Promise<RadarData | null> {
  const user = await gh<GhUser>(`/users/${login}`);
  if (!user) return null;

  const events = (await gh<GhEvent[]>(`/users/${login}/events/public?per_page=100`)) ?? [];
  const repos = (await gh<GhRepo[]>(`/users/${login}/repos?per_page=100&sort=created&direction=desc`)) ?? [];

  const since = Date.now() - 24 * 60 * 60 * 1000;
  const pushMap = new Map<string, number>();
  for (const e of events) {
    if (e.type !== "PushEvent" || Date.parse(e.created_at) < since) continue;
    const repo = e.repo.name.split("/").pop() ?? e.repo.name;
    const commits = e.payload.size ?? 0;
    if (commits > 0) pushMap.set(repo, (pushMap.get(repo) ?? 0) + commits);
  }

  const newRepos = repos.filter((r) => Date.parse(r.created_at) >= since).map((r) => r.name);

  return {
    login,
    publicRepos: user.public_repos,
    followers: user.followers,
    pushes: [...pushMap.entries()].map(([repo, commits]) => ({ repo, commits })),
    newRepos,
  };
}
