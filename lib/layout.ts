// How a theme lays itself out. Shared by the server and the builder page (no server-only imports here).
//
// Each block is drawn on the theme's grid (`width` wide) and should carry its own transparent margin,
// so blocks placed side by side with no whitespace line up as one dashboard. A row's block widths
// should add up to `width`.

export type Mode = "dark" | "light";

export type BlockDef = { w: number; h: number; label: string };

// A setting the theme exposes, e.g. a status line or which pet to show. Its value travels in the
// image URL's query string as ?<id>=…, and only on the blocks listed in `blocks`.
// With `choices` it is a pick-one list; without, free text.
export type OptionDef = { id: string; label: string; default: string; blocks: string[]; choices?: string[] };

export type Layout = {
  width: number;
  blocks: Record<string, BlockDef>;
  rows: string[][];
  options: OptionDef[];
};

export type Options = Record<string, string>;

// Share of the README width, rounded down so a full row never adds up past 100% and wraps.
export const widthPercent = (layout: Layout, id: string) =>
  `${Math.floor((layout.blocks[id].w / layout.width) * 10000) / 100}%`;

export const hasBlock = (layout: Layout, id: string) => Object.prototype.hasOwnProperty.call(layout.blocks, id);

export function cleanText(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const s = value.replace(/[^\p{L}\p{N} ·.,!&+/#@:'-]/gu, "").trim().slice(0, 60);
  return s ? s.toUpperCase() : fallback;
}

// A query-string value for an option: one of its choices, or cleaned free text.
export function readOption(o: OptionDef, value: string | null): string {
  if (o.choices) {
    const v = (value ?? "").toUpperCase();
    return o.choices.includes(v) ? v : o.default;
  }
  return cleanText(value, o.default);
}
