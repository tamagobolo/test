import { addWeeks, startOfWeek, addDays, format } from "date-fns";

interface Props {
  weekRef: Date;
  onChange: (next: Date) => void;
}

export function WeekNav({ weekRef, onChange }: Props) {
  const start = startOfWeek(weekRef, { weekStartsOn: 0 });
  const end = addDays(start, 6);
  const label = `${format(start, "yyyy/M/d")} – ${format(end, "M/d")}`;

  return (
    <div className="week-nav">
      <button type="button" onClick={() => onChange(addWeeks(weekRef, -1))}>
        ‹ 前週
      </button>
      <button type="button" onClick={() => onChange(new Date())}>
        今週
      </button>
      <button type="button" onClick={() => onChange(addWeeks(weekRef, 1))}>
        次週 ›
      </button>
      <span className="week-label">{label}</span>
    </div>
  );
}
