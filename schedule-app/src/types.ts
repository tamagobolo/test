// Source of a block: a user-created manual block, or a mirror of a Google Calendar event.
export type BlockSource = "manual" | "gcal";

// A colored time range rendered on the weekly grid.
export interface Block {
  id: string; // Firestore doc id (for gcal blocks, the gcal event id)
  label: string; // short text shown in the block, e.g. "FJ", "睡眠"
  color: string; // hex color, e.g. "#7986CB"
  dayOfWeek: number | null; // 0=Sun..6=Sat for weekly-recurring blocks; null if date-specific
  date: string | null; // "YYYY-MM-DD" for a one-off block; null if weekly-recurring
  startMinutes: number; // minutes from midnight, 0..1439
  endMinutes: number; // minutes from midnight, 1..1440
  source: BlockSource;
  gcalEventId?: string;
}

// Data needed to create/update a manual block (no id / timestamps / source).
export type BlockInput = Omit<Block, "id" | "source" | "gcalEventId">;

// Minimal shape of a Google Calendar event resource (events.list response item).
export interface GCalEvent {
  id: string;
  summary?: string;
  colorId?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
}
