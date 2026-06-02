import { useMemo } from "react";
import type { Block } from "../types";
import { getWeekDays } from "../lib/time";
import { DayColumn } from "./DayColumn";
import { format } from "date-fns";

const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface Props {
  weekRef: Date;
  manualBlocks: Block[];
  gcalBlocks: Block[];
  onBlockClick: (block: Block) => void;
  onEmptyClick: (dayOfWeek: number, dateStr: string, minutes: number) => void;
}

export function WeekGrid({
  weekRef,
  manualBlocks,
  gcalBlocks,
  onBlockClick,
  onEmptyClick,
}: Props) {
  const days = useMemo(() => getWeekDays(weekRef), [weekRef]);
  const todayStr = format(new Date(), "yyyy-MM-dd");

  // Resolve which blocks belong to each day of the displayed week.
  const blocksByDay = useMemo(() => {
    return days.map((day) => {
      const manual = manualBlocks.filter(
        (b) =>
          (b.dayOfWeek !== null && b.dayOfWeek === day.dayOfWeek) ||
          (b.date !== null && b.date === day.dateStr)
      );
      const gcal = gcalBlocks.filter((b) => b.date === day.dateStr);
      return [...manual, ...gcal];
    });
  }, [days, manualBlocks, gcalBlocks]);

  return (
    <div className="week-grid">
      {/* Header row */}
      <div className="corner" />
      {days.map((day) => (
        <div
          key={day.dateStr}
          className={`day-header${day.dateStr === todayStr ? " is-today" : ""}`}
        >
          <div className="day-name">{DAY_NAMES[day.dayOfWeek]}</div>
          <div className="day-date">{format(day.date, "d")}</div>
        </div>
      ))}

      {/* Body row */}
      <div className="time-gutter">
        {HOURS.map((h) => (
          <div key={h} className="hour-label">
            {h}:00
          </div>
        ))}
      </div>
      {days.map((day, i) => (
        <DayColumn
          key={day.dateStr}
          blocks={blocksByDay[i]}
          isToday={day.dateStr === todayStr}
          onBlockClick={onBlockClick}
          onEmptyClick={(minutes) =>
            onEmptyClick(day.dayOfWeek, day.dateStr, minutes)
          }
        />
      ))}
    </div>
  );
}
