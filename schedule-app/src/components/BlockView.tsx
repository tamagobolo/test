import type { Block } from "../types";
import { topPercent, heightPercent, minutesToLabel } from "../lib/time";
import { textColorFor } from "../lib/colors";

interface Props {
  block: Block;
  laneIndex: number;
  laneCount: number;
  onClick?: (block: Block) => void;
}

// One colored block absolutely positioned within a day column.
export function BlockView({ block, laneIndex, laneCount, onClick }: Props) {
  const top = topPercent(block.startMinutes);
  const height = heightPercent(block.startMinutes, block.endMinutes);
  const widthPct = 100 / laneCount;
  const isGcal = block.source === "gcal";

  return (
    <button
      type="button"
      className="block"
      onClick={() => onClick?.(block)}
      title={`${block.label} ${minutesToLabel(block.startMinutes)}–${minutesToLabel(
        block.endMinutes
      )}`}
      style={{
        top: `${top}%`,
        height: `${height}%`,
        left: `calc(${laneIndex * widthPct}% + 1px)`,
        width: `calc(${widthPct}% - 2px)`,
        background: block.color,
        color: textColorFor(block.color),
        borderStyle: isGcal ? "dashed" : "solid",
      }}
    >
      <span className="block-label">{block.label}</span>
    </button>
  );
}
