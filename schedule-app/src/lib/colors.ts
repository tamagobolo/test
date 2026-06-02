// Google Calendar event color IDs (1..11) -> hex, matching Google's palette.
export const GCAL_EVENT_COLORS: Record<string, string> = {
  "1": "#7986CB", // Lavender
  "2": "#33B679", // Sage
  "3": "#8E24AA", // Grape
  "4": "#E67C73", // Flamingo
  "5": "#F6BF26", // Banana
  "6": "#F4511E", // Tangerine
  "7": "#039BE5", // Peacock
  "8": "#616161", // Graphite
  "9": "#3F51B5", // Blueberry
  "10": "#0B8043", // Basil
  "11": "#D50000", // Tomato
};

// Default color when a Google event has no colorId.
export const DEFAULT_GCAL_COLOR = "#039BE5";

// Palette offered in the block editor.
export const PALETTE: string[] = [
  "#039BE5", // blue
  "#D50000", // red
  "#616161", // gray
  "#8E24AA", // purple
  "#0B8043", // green
  "#F6BF26", // yellow
  "#F4511E", // orange
  "#7986CB", // lavender
];

export function gcalColor(colorId?: string): string {
  if (colorId && GCAL_EVENT_COLORS[colorId]) return GCAL_EVENT_COLORS[colorId];
  return DEFAULT_GCAL_COLOR;
}

// Pick a readable text color (black/white) for a given hex background.
export function textColorFor(hex: string): string {
  const c = hex.replace("#", "");
  if (c.length !== 6) return "#ffffff";
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  // Relative luminance (sRGB approximation).
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#1a1a1a" : "#ffffff";
}
