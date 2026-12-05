import type { RadarData } from "./github";
import { renderMissionControl } from "./themes/mission-control";

export type ThemeRenderer = (data: RadarData) => string;

// Theme ids are internal. Visitors only see the slugs listed in THEME_ALIASES.
const THEMES: Record<string, ThemeRenderer> = {
  "mission-control": renderMissionControl,
};

// THEME_ALIASES is JSON in the environment, e.g. {"tagamochi":"mission-control"}.
// Keeping it out of the code means the secret slugs never appear in the repo.
export function resolveTheme(slug: string): ThemeRenderer | undefined {
  let aliases: Record<string, string> = {};
  try {
    aliases = JSON.parse(process.env.THEME_ALIASES || "{}");
  } catch {
    return undefined;
  }
  const id = Object.prototype.hasOwnProperty.call(aliases, slug) ? aliases[slug] : undefined;
  return id ? THEMES[id] : undefined;
}
