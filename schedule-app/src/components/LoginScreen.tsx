import { useState } from "react";
import { useAuth } from "../auth/AuthContext";

export function LoginScreen() {
  const { signIn } = useAuth();
  const [error, setError] = useState<string | null>(null);

  async function handleSignIn() {
    setError(null);
    try {
      await signIn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ログインに失敗しました");
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <h1>週間スケジュール</h1>
        <p>24時間 × 7日のグリッドで予定を色分け表示します。</p>
        <button type="button" className="primary" onClick={() => void handleSignIn()}>
          Googleでログイン
        </button>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
