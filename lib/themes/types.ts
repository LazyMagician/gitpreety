import type { Profile } from "../github";
import type { Layout, Mode, Options } from "../layout";

// A theme is its layout plus a function that draws one block as a complete <svg> document,
// `blocks[id].w` by `blocks[id].h`. Everything else (routes, the full-dashboard image, the
// builder page) works from this, so a new theme needs no changes outside lib/themes.
//
// To add one:
//   1. Create lib/themes/<name>.ts exporting a `Theme`.
//   2. Register it in lib/themes.ts.
//   3. Map a secret slug to it in THEME_ALIASES.
export type Theme = Layout & {
  renderBlock: (id: string, data: Profile, mode: Mode, opts: Options) => string;
};
