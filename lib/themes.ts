import { missionControl } from "./themes/mission-control";
import type { Theme } from "./themes/types";

export type { Theme };

// Theme ids are internal. Visitors only see the slugs listed in THEME_ALIASES.
const THEMES: Record<string, Theme> = {
  "mission-control": missionControl,
};

// THEME_ALIASES is JSON in the environment, e.g. {"tagamochi":"mission-control"}.
// Keeping it out of the code means the secret slugs never appear in the repo.
export function resolveTheme(slug: string): Theme | undefined {
  let aliases: Record<string, string> = {};
  try {
    aliases = JSON.parse(process.env.THEME_ALIASES || "{}");
  } catch {
    return undefined;
  }
  const id = Object.prototype.hasOwnProperty.call(aliases, slug) ? aliases[slug] : undefined;
  return id && Object.prototype.hasOwnProperty.call(THEMES, id) ? THEMES[id] : undefined;
}
