import { legoLand } from "./themes/lego-land";
import { dinoRunner } from "./themes/dino";
import { missionControl } from "./themes/mission-control";
import { mixtape } from "./themes/mixtape";
import { noir } from "./themes/noir";
import { racing } from "./themes/racing";
import { tamagotchi } from "./themes/tamagotchi";
import type { Theme, ThemeInfo } from "./themes/types";

export type { Theme, ThemeInfo };

// The id is the URL segment: /<id>/<user>/<block>. The order here is the gallery's order.
const THEMES: Record<string, Theme> = {
  "mission-control": missionControl,
  mixtape: mixtape,
  noir: noir,
  racing: racing,
  tamagotchi: tamagotchi,
  "dino-runner": dinoRunner,
  "lego-land": legoLand,
};

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export const isThemeId = (slug: string) => own(THEMES, slug);

// THEME_ALIASES (JSON in the environment, e.g. {"AzO7eIjqtxNs":"mission-control"}) keeps older
// README links that used a private slug working.
export function resolveTheme(slug: string): Theme | undefined {
  if (own(THEMES, slug)) return THEMES[slug];
  let aliases: Record<string, string> = {};
  try {
    aliases = JSON.parse(process.env.THEME_ALIASES || "{}");
  } catch {
    return undefined;
  }
  const id = own(aliases, slug) ? aliases[slug] : undefined;
  return id && own(THEMES, id) ? THEMES[id] : undefined;
}

// Everything the builder page needs about each theme, without the drawing code.
export function listThemes(): ThemeInfo[] {
  return Object.entries(THEMES).map(([id, t]) => ({
    id,
    name: t.name,
    description: t.description,
    tags: t.tags,
    width: t.width,
    blocks: t.blocks,
    rows: t.rows,
    options: t.options,
  }));
}
