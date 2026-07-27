"""Google Calendar の refresh_token をローカルで一度だけ取得するスクリプト。

サービスアカウントでは個人カレンダーにアクセスできないため、OAuth
デスクトップクライアントの認可コードフローで refresh_token を得る
(TPZL-TDD-001 §7.2)。取得したトークンはファイルに保存せず、標準出力に
表示するのみ。表示された値は手動で .env / GitHub Secrets にコピーする。

使い方:
    export GCAL_CLIENT_ID=...
    export GCAL_CLIENT_SECRET=...
    python scripts/auth_setup.py
"""

from __future__ import annotations

import os
import sys

from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ["https://www.googleapis.com/auth/calendar.readonly"]


def main() -> int:
    client_id = os.environ.get("GCAL_CLIENT_ID")
    client_secret = os.environ.get("GCAL_CLIENT_SECRET")
    if not client_id or not client_secret:
        print(
            "GCAL_CLIENT_ID / GCAL_CLIENT_SECRET を環境変数で設定してください。",
            file=sys.stderr,
        )
        return 1

    client_config = {
        "installed": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": ["http://localhost"],
        }
    }

    flow = InstalledAppFlow.from_client_config(client_config, SCOPES)
    # ブラウザでの認可を強制し、確実に refresh_token を発行させる。
    credentials = flow.run_local_server(
        port=0, access_type="offline", prompt="consent"
    )

    if not credentials.refresh_token:
        print(
            "refresh_token が取得できませんでした。"
            "GCPコンソールでこのクライアントの既存の認可を取り消してから再実行してください。",
            file=sys.stderr,
        )
        return 1

    print("認可に成功しました。以下の refresh_token を .env / GitHub Secrets に保存してください。")
    print(credentials.refresh_token)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
