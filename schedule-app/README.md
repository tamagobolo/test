# 週間スケジュール可視化アプリ

24時間 × 7日のグリッドに、予定を色付きブロックとして表示する無料Webアプリです。
Googleログインで認証し、ブロックは **Firestore** にクラウド保存（複数端末で同期）。
実際の **Googleカレンダー** の予定も読み込んで重ねて表示できます。

技術: Vite + React + TypeScript / Firebase (Auth + Firestore + Hosting) / Google Calendar API。

---

## セットアップ（初回のみ）

### 1. Firebase プロジェクトを作成
1. https://console.firebase.google.com で「プロジェクトを追加」（無料 Spark プランでOK）。
2. **Webアプリを追加**（`</>` アイコン）して表示される `firebaseConfig` を控える。
3. **Authentication** → ログイン方法 → **Google** を有効化（サポートメール設定）。
4. **Firestore Database** を作成（本番モード、リージョン例: `asia-northeast1`）。

### 2. Google Calendar API を有効化
1. Google Cloud Console（同じプロジェクト）→ APIとサービス → ライブラリ → **Google Calendar API** を有効化。
2. **OAuth同意画面** → External → アプリ名/サポートメールを入力。
3. スコープに `https://www.googleapis.com/auth/calendar.readonly` を追加。
4. **テストユーザー**に自分のGoogleアカウントを追加（Testing状態のままで個人利用は可能。
   「確認されていないアプリ」警告は「詳細 → 続行」でOK）。

### 3. ローカル設定
```bash
cd schedule-app
npm install
cp .env.local.example .env.local   # 中身を firebaseConfig の値で埋める
```

### 4. Firebase CLI / デプロイ準備
```bash
npm install -g firebase-tools
firebase login
# .firebaserc の "your-project-id" を実際のプロジェクトIDに変更
firebase deploy --only firestore:rules   # セキュリティルールを反映
```

---

## 開発

```bash
npm run dev        # http://localhost:5173
```

### エミュレータ（任意）
`.env.local` に `VITE_USE_EMULATORS=true` を足すと、ローカルの Auth/Firestore エミュレータに接続します。
```bash
firebase emulators:start
npm run dev
```
※ Auth エミュレータは本物の Google OAuth アクセストークンを発行しないため、
**Googleカレンダー連携の動作確認は実プロジェクト＋実テストユーザー**で行ってください。

---

## ビルド & 公開

```bash
npm run build              # dist/ を生成
firebase deploy --only hosting
```
公開URL: `https://<project-id>.web.app`（無料・HTTPS）。

---

## 使い方
- **Googleでログイン** → グリッドが表示されます。
- グリッドの空き領域をクリック → ブロック作成（ラベル / 色 / 毎週 or 特定日 / 開始・終了時刻）。
- 既存ブロックをクリック → 編集・削除。
- ツールバーの **Googleカレンダー連携** → 今週の実予定が色付きで重なって表示されます
  （カレンダー由来のブロックは点線枠・読み取り専用）。

## 仕様メモ
- ブロックは `startMinutes`/`endMinutes`（0時からの分）で保持し、列の高さに対する割合で配置。
- 毎週繰り返し（曜日指定）と特定日（日付指定）の両対応。
- Googleカレンダーの予定は Firestore に保存せず、表示の都度フェッチ（常に最新・無料）。
- アクセストークンはメモリのみ保持。リロード後や失効（約1時間）時は再連携が必要。
