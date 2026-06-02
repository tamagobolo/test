import { useAuth } from "../auth/AuthContext";

interface Props {
  calendarConnected: boolean;
  calendarLoading: boolean;
  onConnectCalendar: () => void;
  onAddBlock: () => void;
}

export function Toolbar({
  calendarConnected,
  calendarLoading,
  onConnectCalendar,
  onAddBlock,
}: Props) {
  const { user, signOutApp } = useAuth();

  return (
    <header className="toolbar">
      <h1 className="app-title">週間スケジュール</h1>
      <div className="toolbar-actions">
        <button type="button" className="primary" onClick={onAddBlock}>
          ＋ ブロック追加
        </button>
        <button type="button" onClick={onConnectCalendar} disabled={calendarLoading}>
          {calendarLoading
            ? "取得中…"
            : calendarConnected
            ? "🔄 カレンダー再取得"
            : "📅 Googleカレンダー連携"}
        </button>
        <span className="user-email">{user?.email}</span>
        <button type="button" onClick={() => void signOutApp()}>
          ログアウト
        </button>
      </div>
    </header>
  );
}
