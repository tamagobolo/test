import { startOfWeek, addDays, format } from "date-fns";

export const MINUTES_IN_DAY = 1440;

// Convert minutes-from-midnight to a "HH:mm" string.
export function minutesToLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// Convert a "HH:mm" string to minutes-from-midnight. Returns NaN if invalid.
export function labelToMinutes(label: string): number {
  const [h, m] = label.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
  return h * 60 + m;
}

// Top offset of a block as a percentage of the full-day column height.
export function topPercent(startMinutes: number): number {
  return (startMinutes / MINUTES_IN_DAY) * 100;
}

// Height of a block as a percentage of the full-day column height.
export function heightPercent(startMinutes: number, endMinutes: number): number {
  return ((endMinutes - startMinutes) / MINUTES_IN_DAY) * 100;
}

// Snap a minute value to the nearest step (default 15 min).
export function snapMinutes(minutes: number, step = 15): number {
  return Math.round(minutes / step) * step;
}

export interface WeekDay {
  date: Date;
  dateStr: string; // "YYYY-MM-DD"
  dayOfWeek: number; // 0=Sun..6=Sat
}

// The 7 days of the week containing `ref`, starting on Sunday.
export function getWeekDays(ref: Date): WeekDay[] {
  const start = startOfWeek(ref, { weekStartsOn: 0 });
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      dateStr: format(date, "yyyy-MM-dd"),
      dayOfWeek: date.getDay(),
    };
  });
}

// ISO range [timeMin, timeMax) spanning the full week containing `ref`.
export function getWeekRange(ref: Date): { timeMin: Date; timeMax: Date } {
  const timeMin = startOfWeek(ref, { weekStartsOn: 0 });
  const timeMax = addDays(timeMin, 7);
  return { timeMin, timeMax };
}
