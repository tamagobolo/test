import type { Block } from "../types";
import { BlockView } from "./BlockView";

interface Props {
  blocks: Block[]; // blocks resolved for this specific day
  isToday: boolean;
  onBlockClick: (block: Block) => void;
  onEmptyClick: (minutes: number) => void;
}

interface Positioned {
  block: Block;
  laneIndex: number;
  laneCount: number;
}

// Assign overlapping blocks to side-by-side lanes (like Google Calendar).
function assignLanes(blocks: Block[]): Positioned[] {
  const sorted = [...blocks].sort(
    (a, b) => a.startMinutes - b.startMinutes || a.endMinutes - b.endMinutes
  );
  const result: Positioned[] = [];
  let cluster: Block[] = [];
  let clusterEnd = -1;

  const flush = () => {
    if (cluster.length === 0) return;
    // Greedily pack cluster members into lanes.
    const laneEnds: number[] = [];
    const laneOf = new Map<string, number>();
    for (const b of cluster) {
      let lane = laneEnds.findIndex((end) => end <= b.startMinutes);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(b.endMinutes);
      } else {
        laneEnds[lane] = b.endMinutes;
      }
      laneOf.set(b.id, lane);
    }
    const laneCount = laneEnds.length;
    for (const b of cluster) {
      result.push({ block: b, laneIndex: laneOf.get(b.id)!, laneCount });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const b of sorted) {
    if (cluster.length > 0 && b.startMinutes >= clusterEnd) flush();
    cluster.push(b);
    clusterEnd = Math.max(clusterEnd, b.endMinutes);
  }
  flush();
  return result;
}

export function DayColumn({ blocks, isToday, onBlockClick, onEmptyClick }: Props) {
  const positioned = assignLanes(blocks);

  function handleBackgroundClick(e: React.MouseEvent<HTMLDivElement>) {
    // Only react to clicks on the column background, not on a block.
    if (e.target !== e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / rect.height;
    const minutes = Math.max(0, Math.min(1439, Math.round(ratio * 1440)));
    onEmptyClick(minutes);
  }

  return (
    <div
      className={`day-column${isToday ? " is-today" : ""}`}
      onClick={handleBackgroundClick}
    >
      {positioned.map(({ block, laneIndex, laneCount }) => (
        <BlockView
          key={block.id}
          block={block}
          laneIndex={laneIndex}
          laneCount={laneCount}
          onClick={onBlockClick}
        />
      ))}
    </div>
  );
}
