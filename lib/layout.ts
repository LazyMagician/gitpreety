// Shared by the server (to draw blocks) and the builder page (to lay them out).
// Every block is drawn on an 820-wide grid and carries its own transparent margin,
// so blocks placed side by side with no whitespace line up as one dashboard.

export const FULL = 820;
export const MARGIN = 7;

export const BLOCKS = {
  header: { w: FULL, h: 110, label: "Header" },
  radar: { w: FULL / 3, h: 310, label: "Activity radar" },
  languages: { w: FULL / 3, h: 310, label: "Language telemetry" },
  crew: { w: FULL / 3, h: 310, label: "Crew manifest" },
  log: { w: FULL / 2, h: 190, label: "Mission log" },
  status: { w: FULL / 2, h: 190, label: "Launch status" },
  footer: { w: FULL, h: 40, label: "Footer" },
} as const;

export type BlockId = keyof typeof BLOCKS;

export const ROWS: BlockId[][] = [["header"], ["radar", "languages", "crew"], ["log", "status"], ["footer"]];

export const isBlock = (s: string): s is BlockId => Object.prototype.hasOwnProperty.call(BLOCKS, s);

// Share of the README width, rounded down so a full row never adds up past 100% and wraps.
export const widthPercent = (id: BlockId) => `${Math.floor((BLOCKS[id].w / FULL) * 10000) / 100}%`;

// Free-text options shown on the dashboard, read from the image URL's query string.
export type Options = { status: string; tagline: string };

export const DEFAULT_OPTIONS: Options = {
  status: "BUILDING IN PUBLIC",
  tagline: "EXPLORING · BUILDING · LEARNING",
};

export function cleanText(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const s = value.replace(/[^\p{L}\p{N} ·.,!&+/#@:'-]/gu, "").trim().slice(0, 40);
  return s ? s.toUpperCase() : fallback;
}
