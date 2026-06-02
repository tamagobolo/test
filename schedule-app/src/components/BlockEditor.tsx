import { useState } from "react";
import type { Block, BlockInput } from "../types";
import { PALETTE } from "../lib/colors";
import { minutesToLabel, labelToMinutes } from "../lib/time";

const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

export interface EditorTarget {
  // For a new block: the day/date/time the user clicked.
  block?: Block; // present when editing an existing manual block
  dayOfWeek: number;
  dateStr: string;
  startMinutes: number;
  endMinutes: number;
}

interface Props {
  target: EditorTarget;
  onSave: (id: string | undefined, data: BlockInput) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function BlockEditor({ target, onSave, onDelete, onClose }: Props) {
  const existing = target.block;
  const [label, setLabel] = useState(existing?.label ?? "");
  const [color, setColor] = useState(existing?.color ?? PALETTE[0]);
  // "weekly" = recurring every chosen weekday; "date" = a single date.
  const [mode, setMode] = useState<"weekly" | "date">(
    existing?.date != null ? "date" : "weekly"
  );
  const [dayOfWeek, setDayOfWeek] = useState(
    existing?.dayOfWeek ?? target.dayOfWeek
  );
  const [dateStr, setDateStr] = useState(existing?.date ?? target.dateStr);
  const [start, setStart] = useState(
    minutesToLabel(existing?.startMinutes ?? target.startMinutes)
  );
  const [end, setEnd] = useState(
    minutesToLabel(existing?.endMinutes ?? target.endMinutes)
  );

  function handleSave() {
    const startMinutes = labelToMinutes(start);
    const endMinutes = labelToMinutes(end);
    if (!label.trim()) return alert("ラベルを入力してください");
    if (Number.isNaN(startMinutes) || Number.isNaN(endMinutes))
      return alert("時刻の形式が正しくありません (HH:MM)");
    if (endMinutes <= startMinutes)
      return alert("終了時刻は開始時刻より後にしてください");

    const data: BlockInput = {
      label: label.trim(),
      color,
      dayOfWeek: mode === "weekly" ? dayOfWeek : null,
      date: mode === "date" ? dateStr : null,
      startMinutes,
      endMinutes,
    };
    onSave(existing?.id, data);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{existing ? "ブロックを編集" : "ブロックを追加"}</h2>

        <label className="field">
          <span>ラベル</span>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="例: FJ, 睡眠, トレ"
            autoFocus
          />
        </label>

        <div className="field">
          <span>色</span>
          <div className="swatches">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`swatch${c === color ? " selected" : ""}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <span>繰り返し</span>
          <div className="toggle">
            <button
              type="button"
              className={mode === "weekly" ? "active" : ""}
              onClick={() => setMode("weekly")}
            >
              毎週
            </button>
            <button
              type="button"
              className={mode === "date" ? "active" : ""}
              onClick={() => setMode("date")}
            >
              特定日
            </button>
          </div>
        </div>

        {mode === "weekly" ? (
          <label className="field">
            <span>曜日</span>
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(Number(e.target.value))}
            >
              {DAY_NAMES.map((name, i) => (
                <option key={i} value={i}>
                  {name}曜日
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            <span>日付</span>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
            />
          </label>
        )}

        <div className="field-row">
          <label className="field">
            <span>開始</span>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span>終了</span>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>

        <div className="modal-actions">
          {existing && (
            <button
              type="button"
              className="danger"
              onClick={() => onDelete(existing.id)}
            >
              削除
            </button>
          )}
          <div className="spacer" />
          <button type="button" onClick={onClose}>
            キャンセル
          </button>
          <button type="button" className="primary" onClick={handleSave}>
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
