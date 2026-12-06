const API = "https://api.github.com";
const REVALIDATE_SECONDS = 1800;
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

export type Profile = {
  login: string;
  name: string;
  bio: string;
  location?: string;
  // Profile picture as a data: URI (README images can't load other URLs); missing if it couldn't be fetched.
  avatar?: string;
  createdAt: number;
  publicRepos: number;
  followers: number;
  stars: number;
  forks: number;
  // Commit contributions over the same 26 weeks; only known when GITHUB_TOKEN is set.
  commits: number | null;
  languages: { name: string; share: number }[];
  repos: { name: string; description: string; stars: number; forks: number }[];
  // Activity per week, oldest first. Contributions come from GraphQL when GITHUB_TOKEN is set,
  // otherwise from the public contribution calendar page; pushes from the events feed are the last resort.
  weeks: number[];
  weeksUnit: "contributions" | "pushes";
  activeThisWeek: boolean;
};

type GhUser = { name: string | null; bio: string | null; location: string | null; avatar_url: string; created_at: string; public_repos: number; followers: number };
type GhRepo = { name: string; description: string | null; fork: boolean; language: string | null; stargazers_count: number; forks_count: number };
type GhEvent = { type: string; created_at: string; payload: { size?: number } };

function headers(): Record<string, string> {
  const h: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "readme-skins",
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

// `next` is a Next.js fetch option that the standard RequestInit type doesn't include.
const cached = (init: RequestInit = {}) =>
  ({ ...init, headers: { ...headers(), ...(init.headers as object) }, next: { revalidate: REVALIDATE_SECONDS } }) as RequestInit;

async function gh<T>(path: string): Promise<T | null> {
  const res = await fetch(API + path, cached());
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub returned ${res.status} for ${path}`);
  return (await res.json()) as T;
}

async function contributionWeeks(login: string): Promise<{ weeks: number[]; commits: number } | null> {
  if (!process.env.GITHUB_TOKEN) return null;
  const query = `query($login:String!,$from:DateTime!){user(login:$login){contributionsCollection(from:$from){totalCommitContributions
    contributionCalendar{weeks{contributionDays{contributionCount}}}}}}`;
  const from = new Date(Date.now() - 26 * WEEK).toISOString();
  try {
    const res = await fetch(
      API + "/graphql",
      cached({ method: "POST", body: JSON.stringify({ query, variables: { login, from } }) })
    );
    if (!res.ok) return null;
    const json = await res.json();
    const collection = json?.data?.user?.contributionsCollection;
    const weeks = collection?.contributionCalendar?.weeks as
      | { contributionDays: { contributionCount: number }[] }[]
      | undefined;
    if (!weeks) return null;
    return {
      weeks: weeks.map((w) => w.contributionDays.reduce((s, d) => s + d.contributionCount, 0)),
      commits: Number(collection.totalCommitContributions) || 0,
    };
  } catch {
    return null;
  }
}

// The calendar on a profile page, served without auth. Each day cell has an id and a date,
// and a tooltip for that id reads "N contributions on …" or "No contributions on …".
async function calendarWeeks(login: string): Promise<number[] | null> {
  try {
    const res = await fetch(`https://github.com/users/${login}/contributions`, cached({ headers: { Accept: "text/html" } }));
    if (!res.ok) return null;
    const html = await res.text();
    const dateOf = new Map<string, string>();
    for (const m of html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})" id="(contribution-day-component-[\d-]+)"/g)) dateOf.set(m[2], m[1]);
    if (dateOf.size === 0) return null;

    const weeks = new Array(26).fill(0);
    const now = Date.now();
    for (const m of html.matchAll(/for="(contribution-day-component-[\d-]+)"[^>]*>([^<]*)/g)) {
      const date = dateOf.get(m[1]);
      const count = /^(\d+) contribution/.exec(m[2].trim());
      if (!date || !count) continue;
      const age = Math.floor((now - Date.parse(date)) / WEEK);
      if (age >= 0 && age < 26) weeks[25 - age] += Number(count[1]);
    }
    return weeks;
  } catch {
    return null;
  }
}

async function avatarData(url: string): Promise<string | undefined> {
  try {
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}s=160`, { next: { revalidate: REVALIDATE_SECONDS } } as RequestInit);
    if (!res.ok) return undefined;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(png|jpeg|gif|webp)$/.test(type)) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 150_000) return undefined;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return undefined;
  }
}

function pushWeeks(events: GhEvent[]): number[] {
  const weeks = new Array(13).fill(0);
  const now = Date.now();
  for (const e of events) {
    if (e.type !== "PushEvent") continue;
    const age = Math.floor((now - Date.parse(e.created_at)) / WEEK);
    // GitHub stopped sending commit counts in push events, so count a push as at least one.
    if (age >= 0 && age < 13) weeks[12 - age] += Math.max(1, e.payload.size ?? 1);
  }
  return weeks;
}

export async function loadProfile(login: string): Promise<Profile | null> {
  const user = await gh<GhUser>(`/users/${login}`);
  if (!user) return null;

  const [repos, events, graphql, avatar] = await Promise.all([
    gh<GhRepo[]>(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`).then((r) => r ?? []),
    gh<GhEvent[]>(`/users/${login}/events/public?per_page=100`).then((r) => r ?? []),
    contributionWeeks(login),
    user.avatar_url ? avatarData(user.avatar_url) : Promise.resolve(undefined),
  ]);

  const own = repos.filter((r) => !r.fork);

  const langCount = new Map<string, number>();
  for (const r of own) if (r.language) langCount.set(r.language, (langCount.get(r.language) ?? 0) + 1);
  const langTotal = [...langCount.values()].reduce((a, b) => a + b, 0);
  const languages = [...langCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, n]) => ({ name, share: n / langTotal }));

  const contrib = graphql?.weeks ?? (await calendarWeeks(login));
  const weeks = contrib ?? pushWeeks(events);

  return {
    login,
    name: user.name || login,
    bio: user.bio || "",
    location: user.location || undefined,
    avatar,
    createdAt: Date.parse(user.created_at),
    publicRepos: user.public_repos,
    followers: user.followers,
    stars: own.reduce((s, r) => s + r.stargazers_count, 0),
    forks: own.reduce((s, r) => s + r.forks_count, 0),
    commits: graphql?.commits ?? null,
    languages,
    // Most recently pushed first; skip the profile README repo itself.
    repos: own
      .filter((r) => r.name.toLowerCase() !== login.toLowerCase())
      .slice(0, 5)
      .map((r) => ({ name: r.name, description: r.description || "", stars: r.stargazers_count, forks: r.forks_count })),
    weeks,
    weeksUnit: contrib ? "contributions" : "pushes",
    activeThisWeek: events.some((e) => Date.now() - Date.parse(e.created_at) < WEEK) || (weeks.at(-1) ?? 0) > 0,
  };
}
