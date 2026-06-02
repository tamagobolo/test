import { useEffect, useState } from "react";
import { fetchWeekEvents, eventsToBlocks, CalendarAuthError } from "../lib/googleCalendar";
import { getWeekRange } from "../lib/time";
import type { Block } from "../types";

interface Result {
  gcalBlocks: Block[];
  loading: boolean;
  needsReconnect: boolean;
  error: string | null;
}

// Fetches Google Calendar events for the week containing `weekRef`.
// `onAuthError` lets the caller clear the stored token on 401/403.
export function useCalendarEvents(
  accessToken: string | null,
  weekRef: Date,
  onAuthError: () => void
): Result {
  const [gcalBlocks, setGcalBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(false);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-fetch when the token or the displayed week changes.
  const { timeMin, timeMax } = getWeekRange(weekRef);
  const minMs = timeMin.getTime();
  const maxMs = timeMax.getTime();

  useEffect(() => {
    if (!accessToken) {
      setGcalBlocks([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNeedsReconnect(false);

    fetchWeekEvents(accessToken, new Date(minMs), new Date(maxMs))
      .then((events) => {
        if (!cancelled) setGcalBlocks(eventsToBlocks(events));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof CalendarAuthError) {
          setNeedsReconnect(true);
          onAuthError();
        } else {
          setError(err.message ?? "カレンダーの取得に失敗しました");
        }
        setGcalBlocks([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, minMs, maxMs]);

  return { gcalBlocks, loading, needsReconnect, error };
}
