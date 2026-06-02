import { useState } from "react";
import { useAuth } from "./auth/AuthContext";
import { LoginScreen } from "./components/LoginScreen";
import { Toolbar } from "./components/Toolbar";
import { WeekNav } from "./components/WeekNav";
import { WeekGrid } from "./components/WeekGrid";
import { BlockEditor, type EditorTarget } from "./components/BlockEditor";
import { useBlocks } from "./hooks/useBlocks";
import { useCalendarEvents } from "./hooks/useCalendarEvents";
import { addBlock, updateBlock, deleteBlock } from "./lib/blocks";
import { snapMinutes } from "./lib/time";
import { format } from "date-fns";
import type { Block, BlockInput } from "./types";

export default function App() {
  const {
    user,
    loading,
    calendarAccessToken,
    connectCalendar,
    clearCalendarToken,
  } = useAuth();

  const [weekRef, setWeekRef] = useState(() => new Date());
  const [editor, setEditor] = useState<EditorTarget | null>(null);

  const manualBlocks = useBlocks(user?.uid);
  const { gcalBlocks, loading: calLoading, needsReconnect } = useCalendarEvents(
    calendarAccessToken,
    weekRef,
    clearCalendarToken
  );

  if (loading) {
    return <div className="centered">読み込み中…</div>;
  }
  if (!user) {
    return <LoginScreen />;
  }

  // Click on empty grid space -> open editor to create a block there.
  function handleEmptyClick(dayOfWeek: number, dateStr: string, minutes: number) {
    const startMinutes = snapMinutes(minutes);
    setEditor({
      dayOfWeek,
      dateStr,
      startMinutes,
      endMinutes: Math.min(1440, startMinutes + 60),
    });
  }

  // Click on a block -> edit (manual only; gcal blocks are read-only).
  function handleBlockClick(block: Block) {
    if (block.source === "gcal") return;
    setEditor({
      block,
      dayOfWeek: block.dayOfWeek ?? new Date().getDay(),
      dateStr: block.date ?? format(new Date(), "yyyy-MM-dd"),
      startMinutes: block.startMinutes,
      endMinutes: block.endMinutes,
    });
  }

  // Toolbar "add" -> sensible default (today, 9–10).
  function handleAddBlock() {
    const now = new Date();
    setEditor({
      dayOfWeek: now.getDay(),
      dateStr: format(now, "yyyy-MM-dd"),
      startMinutes: 9 * 60,
      endMinutes: 10 * 60,
    });
  }

  async function handleSave(id: string | undefined, data: BlockInput) {
    if (!user) return;
    if (id) await updateBlock(user.uid, id, data);
    else await addBlock(user.uid, data);
    setEditor(null);
  }

  async function handleDelete(id: string) {
    if (!user) return;
    await deleteBlock(user.uid, id);
    setEditor(null);
  }

  return (
    <div className="app">
      <Toolbar
        calendarConnected={!!calendarAccessToken}
        calendarLoading={calLoading}
        onConnectCalendar={() => void connectCalendar()}
        onAddBlock={handleAddBlock}
      />
      <WeekNav weekRef={weekRef} onChange={setWeekRef} />
      {needsReconnect && (
        <div className="banner">
          Googleカレンダーの接続が切れました。「Googleカレンダー連携」で再接続してください。
        </div>
      )}
      <WeekGrid
        weekRef={weekRef}
        manualBlocks={manualBlocks}
        gcalBlocks={gcalBlocks}
        onBlockClick={handleBlockClick}
        onEmptyClick={handleEmptyClick}
      />
      {editor && (
        <BlockEditor
          target={editor}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
