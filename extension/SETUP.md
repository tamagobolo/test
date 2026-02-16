# X Bookmarks to Google Sheets - セットアップガイド

## 前提条件

- Google Chrome ブラウザ
- Google アカウント
- X (Twitter) アカウント

## 1. Google Cloud Console でプロジェクトを作成

1. [Google Cloud Console](https://console.cloud.google.com/) にアクセス
2. 新しいプロジェクトを作成（または既存のプロジェクトを選択）
3. 「APIとサービス」→「ライブラリ」から **Google Sheets API** を有効化
4. 「APIとサービス」→「認証情報」→「認証情報を作成」→「OAuthクライアントID」を選択
5. アプリケーションの種類: **Chrome拡張機能**
6. 拡張機能のIDを入力（後述の手順で確認）

## 2. 拡張機能のIDを取得

1. Chromeで `chrome://extensions/` を開く
2. 右上の「デベロッパーモード」をONにする
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. `extension` フォルダを選択
5. 表示された拡張機能のIDをコピー

## 3. manifest.json を更新

`manifest.json` の以下の部分を更新:

```json
"oauth2": {
  "client_id": "取得したクライアントID.apps.googleusercontent.com",
  "scopes": [
    "https://www.googleapis.com/auth/spreadsheets"
  ]
}
```

## 4. 拡張機能をリロード

1. `chrome://extensions/` で拡張機能を再読み込み
2. 拡張機能のアイコンをクリックしてポップアップを開く

## 使い方

1. 拡張機能のポップアップで「Googleアカウント連携」をクリック
2. X の [ブックマークページ](https://x.com/i/bookmarks) を開く
3. ポップアップで「ブックマークを取得」をクリック
4. 取得完了後、「スプレッドシートに書き出し」をクリック
5. 新しいスプレッドシートが自動作成され、ブックマークデータが書き込まれます

## 書き出されるデータ

| カラム | 説明 |
|--------|------|
| 表示名 | ユーザーの表示名 |
| ユーザー名 | @ハンドル名 |
| プロフィールURL | プロフィールへのリンク |
| ツイート本文 | ブックマークしたツイートの本文 |
| ツイートURL | ツイートへの直リンク |
| 日時 | ツイートの投稿日時 |
| メディアURL | 添付画像のURL |
| 引用ツイート | 引用ツイートの有無 |

## トラブルシューティング

- **認証エラー**: Google Cloud Console で OAuth の設定を確認してください
- **ブックマークが取得できない**: ブックマークページを開いた状態で実行してください
- **スクロール数が足りない**: 最大スクロール回数を増やしてください
