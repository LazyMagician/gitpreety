import type { Profile } from "./github";
import type { BlockId, Options } from "./layout";
import { renderAll, renderBlock, type Mode } from "./themes/mission-control";

export type { Mode };

export type Theme = {
  block: (id: BlockId, data: Profile, mode: Mode, opts: Options) => string;
  all: (data: Profile, mode: Mode, opts: Options) => string;
};

// Theme ids are internal. Visitors only see the slugs listed in THEME_ALIASES.
const THEMES: Record<string, Theme> = {
  "mission-control": { block: renderBlock, all: renderAll },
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
  return id ? THEMES[id] : undefined;
}
