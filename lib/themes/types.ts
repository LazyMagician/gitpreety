import type { Profile } from "../github";
import type { Layout, Mode, Options } from "../layout";

// A theme is its description (name, blocks, rows, options) plus a function that draws one
// block as a complete <svg> document, `blocks[id].w` by `blocks[id].h`. Everything else
// (routes, the full-dashboard image, the builder page and its gallery) works from this, so a
// new theme needs no changes outside lib/themes.
//
// To add one:
//   1. Create lib/themes/<name>.ts exporting a `Theme`.
//   2. Register it in lib/themes.ts. Its id there is the URL segment: /<id>/<user>/<block>.
export type Theme = Layout & {
  name: string;
  description: string;
  tags: string[];
  renderBlock: (id: string, data: Profile, mode: Mode, opts: Options) => string;
};

// What the builder page gets about each theme (no drawing code).
export type ThemeInfo = Layout & { id: string; name: string; description: string; tags: string[] };
