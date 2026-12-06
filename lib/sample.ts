import type { Profile } from "./github";

// Made-up profile for the gallery thumbnails at /<theme>/_sample: no GitHub calls, always the
// same picture. "_sample" can't clash with a real account, since GitHub logins have no underscore.
export const SAMPLE_LOGIN = "_sample";

export const SAMPLE_PROFILE: Profile = {
  login: "PixelPilot",
  name: "Sam Rivera",
  bio: "Full-stack developer, building in public",
  location: "Lisbon, Portugal",
  createdAt: Date.UTC(2021, 2, 14),
  publicRepos: 24,
  followers: 128,
  stars: 342,
  forks: 57,
  commits: 1284,
  languages: [
    { name: "TypeScript", share: 0.42 },
    { name: "Python", share: 0.24 },
    { name: "Go", share: 0.16 },
    { name: "Rust", share: 0.1 },
    { name: "CSS", share: 0.08 },
  ],
  repos: [
    { name: "orbit-ui", description: "A tiny design system for dashboards", stars: 342, forks: 31 },
    { name: "tidepool", description: "Streaming ETL in Go", stars: 128, forks: 17 },
    { name: "dotfiles", description: "My terminal, editor and shell setup", stars: 56, forks: 9 },
    { name: "snake-rs", description: "Snake in the terminal, written in Rust", stars: 24, forks: 5 },
    { name: "blog", description: "Notes on building things", stars: 9, forks: 2 },
  ],
  weeks: [3, 5, 2, 0, 8, 12, 6, 4, 9, 14, 7, 3, 0, 5, 11, 16, 9, 6, 4, 10, 13, 8, 5, 7, 12, 9],
  weeksUnit: "contributions",
  activeThisWeek: true,
};
