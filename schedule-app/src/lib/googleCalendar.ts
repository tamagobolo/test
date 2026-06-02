import type { Block, GCalEvent } from "../types";
import { gcalColor } from "./colors";
import { format } from "date-fns";

export class CalendarAuthError extends Error {
  constructor() {
    super("TOKEN_EXPIRED");
    this.name = "CalendarAuthError";
  }
}

// Fetch the primary calendar's events for [timeMin, timeMax).
export async function fetchWeekEvents(
  accessToken: string,
  timeMin: Date,
  timeMax: Date
): Promise<GCalEvent[]> {
  const url = new URL(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events"
  );
  url.searchParams.set("timeMin", timeMin.toISOString());
  url.searchParams.set("timeMax", timeMax.toISOString());
  url.searchParams.set("singleEvents", "true"); // expand recurring events
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "250");

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new CalendarAuthError();
  }
  if (!res.ok) {
    throw new Error(`Calendar API error: ${res.status}`);
  }

  const data = await res.json();
  return (data.items ?? []) as GCalEvent[];
}

// Map a Google event to a render-only Block. Returns null for all-day events
// (no dateTime) which v1 does not render in the time grid.
export function eventToBlock(event: GCalEvent): Block | null {
  const startDt = event.start?.dateTime;
  const endDt = event.end?.dateTime;
  if (!startDt || !endDt) return null; // all-day or malformed — skip in v1

  const start = new Date(startDt);
  const end = new Date(endDt);

  const startMinutes = start.getHours() * 60 + start.getMinutes();
  let endMinutes = end.getHours() * 60 + end.getMinutes();
  // If the event ends past midnight, clamp to end-of-day for this week's grid.
  if (endMinutes <= startMinutes) endMinutes = 1440;

  return {
    id: `gcal-${event.id}`,
    label: event.summary ?? "(無題)",
    color: gcalColor(event.colorId),
    dayOfWeek: null,
    date: format(start, "yyyy-MM-dd"),
    startMinutes,
    endMinutes,
    source: "gcal",
    gcalEventId: event.id,
  };
}

export function eventsToBlocks(events: GCalEvent[]): Block[] {
  return events
    .map(eventToBlock)
    .filter((b): b is Block => b !== null);
}
