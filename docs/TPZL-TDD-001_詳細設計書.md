# タイムパズルBI 詳細設計書

**文書ID:** TPZL-TDD-001 v0.1
**作成日:** 2026-07-27
**上位文書:** TPZL-SPEC-001（仕様書）
**対象読者:** 実装者（本人）／ポートフォリオ閲覧者

---

## 1. アーキテクチャ

### 1.1 全体構成

```
                    GitHub Actions (cron: 月曜 06:00 JST)
                                  │
        ┌─────────────────────────┼─────────────────────────┐
        ↓                         ↓                         ↓
 ┌─────────────┐          ┌─────────────┐          ┌─────────────┐
 │  Collector  │          │  Collector  │          │  Collector  │
 │   gcal      │          │   garmin    │          │ github/atc  │
 └──────┬──────┘          └──────┬──────┘          └──────┬──────┘
        │                        │                        │
        └────────────────────────┼────────────────────────┘
                                 ↓
                    ┌────────────────────────┐
                    │      Normalizer        │  タイトル→カテゴリ分類
                    │  (categories.yaml)     │  タイトル本文はここで破棄
                    └───────────┬────────────┘
                                ↓
                    ┌────────────────────────┐
                    │   Event Store (JSONL)  │  append-only / git commit
                    │   events/2026-W31.jsonl│
                    └───────────┬────────────┘
                                ↓
                    ┌────────────────────────┐
                    │      Projector         │  JSONL → SQLite (in-memory)
                    │   投影は毎回再構築      │
                    └───────────┬────────────┘
                                ↓
              ┌─────────────────┼─────────────────┐
              ↓                 ↓                 ↓
      ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
      │ SLI Evaluator│  │ Board Layout │  │ Diff (前週比) │
      └──────┬───────┘  └──────┬───────┘  └──────┬───────┘
             └─────────────────┼─────────────────┘
                               ↓
                    ┌────────────────────────┐
                    │       Renderer         │  SVG → HTML → PNG
                    └───────────┬────────────┘
                                ↓
              ┌─────────────────┴─────────────────┐
              ↓                                   ↓
      ┌──────────────┐                    ┌──────────────┐
      │ GitHub Pages │                    │Discord Webhook│
      └──────────────┘                    └──────────────┘
```

### 1.2 設計原則

| # | 原則 | 理由 |
|---|---|---|
| 1 | **イベントは追記のみ、投影は毎回捨てて作り直す** | 集計ロジックを直しても過去週を再生成できる。Questudy と同じ方針 |
| 2 | **生データは JSONL で git に置く** | SQLite バイナリを git に入れない。diff が読めることが監査性そのもの |
| 3 | **設定は YAML、コードに定数を書かない** | カテゴリ追加でコードを触らない（NFR-7） |
| 4 | **収集は障害分離する** | Garmin が落ちてもカレンダー分のレポートは出す |
| 5 | **秘匿情報は境界で捨てる** | Normalizer より下流に生タイトルを流さない |

### 1.3 技術選定

| レイヤ | 採用 | 理由 |
|---|---|---|
| 言語 | **Python 3.12** | 既存の Garmin→SQLite パイプラインが Python。Google API クライアントが最も枯れている |
| 依存 | `google-api-python-client`, `PyYAML`, `Jinja2`, `python-dateutil` | 最小構成。DataFrame ライブラリは使わない（96スロットの処理に不要） |
| 投影DB | `sqlite3`（標準ライブラリ、`:memory:`） | 永続化しない。JSONL が真実 |
| 描画 | **SVGを文字列生成 → Jinja2でHTML埋め込み** | 描画ライブラリを入れない。矩形とテキストだけで足りる |
| PNG化 | `resvg`（GitHub Actions で apt 導入） | Discord 添付用。headless Chrome より軽い |
| 実行 | GitHub Actions `ubuntu-latest` | 無料枠。将来 k3s に移すが M2 では選ばない |

Java を採用しなかった理由：本ツールは I/O とテキスト整形が処理の大半であり、Java の優位性が出ない。Java の練習は既存の Asana BI（イベントソーシング）側で継続する。

---

## 2. ディレクトリ構成

```
timepuzzle-bi/
├── .github/workflows/weekly.yml
├── config/
│   ├── categories.yaml          # カテゴリ定義（唯一の設定ファイル）
│   └── slo.yaml                 # SLI/SLO 定義
├── src/tpzl/
│   ├── __main__.py              # CLI エントリ
│   ├── collectors/
│   │   ├── base.py              # Collector 抽象基底
│   │   ├── gcal.py
│   │   ├── garmin.py
│   │   ├── strava.py
│   │   └── code.py              # GitHub + AtCoder
│   ├── normalize.py             # 分類・丸め・重複解決
│   ├── store.py                 # JSONL 読み書き
│   ├── project.py               # JSONL → SQLite 投影
│   ├── sli.py                   # SLI 評価
│   ├── layout.py                # 盤面レイアウト
│   ├── render/
│   │   ├── board.py             # SVG 生成
│   │   ├── report.py            # HTML 生成
│   │   └── templates/report.html.j2
│   └── notify.py                # Discord
├── events/                      # ★ append-only。git 管理
│   ├── 2026-W30.jsonl
│   └── 2026-W31.jsonl
├── docs/                        # GitHub Pages 出力先
├── runbook.md
└── tests/
```

---

## 3. データモデル

### 3.1 イベント（JSONL 1行 = 1イベント）

```json
{
  "event_id": "01J9X8K2M3N4P5Q6R7S8T9V0W1",
  "ingested_at": "2026-08-11T06:00:03+09:00",
  "source": "gcal",
  "source_id": "a1b2c3d4@google.com#0",
  "kind": "plan",
  "date": "2026-08-04",
  "start": "2026-08-04T07:45:00+09:00",
  "end": "2026-08-04T17:30:00+09:00",
  "category_id": "work",
  "title_hash": "sha256:9f2a...",
  "confidence": "exact",
  "meta": {"calendar": "primary"}
}
```

| フィールド | 説明 |
|---|---|
| `event_id` | ULID。生成時刻でソート可能 |
| `source_id` | **冪等キー。** GCal は `iCalUID + "#" + sequence`。Garmin は `sleep:{date}` |
| `kind` | `plan` / `actual` |
| `category_id` | `categories.yaml` の ID。**生タイトルは保存しない** |
| `title_hash` | 分類デバッグ用。同じ予定名を同じカテゴリに分類できているかの検証に使う |
| `confidence` | `exact`（規則一致）／ `fallback`（未分類） |

### 3.2 冪等性の実装

Anthropic の参考実装で確認した GID ベースの冪等化と同じ方式を採る。

```python
def upsert_key(ev: dict) -> str:
    return f"{ev['source']}::{ev['source_id']}"
```

書き込み時、当該週の JSONL を読み、`upsert_key` が既存かつ内容ハッシュが同一なら **書かない**。内容が変わっていれば **新しい行を追記する**（更新も追記で表現する）。投影時は `upsert_key` ごとに `ingested_at` 最大の行を採用する。

これにより「同じ週を10回実行しても結果は同じ、ただしカレンダーを修正して再実行すれば反映される」が両立する。

### 3.3 投影スキーマ（SQLite in-memory）

```sql
CREATE TABLE slots (
  date        TEXT    NOT NULL,   -- YYYY-MM-DD（日境界基準）
  slot_index  INTEGER NOT NULL,   -- 0..95
  kind        TEXT    NOT NULL,   -- plan | actual
  category_id TEXT,               -- NULL = 未計上
  PRIMARY KEY (date, slot_index, kind)
);

CREATE TABLE daily_totals (
  date TEXT, kind TEXT, category_id TEXT, slots INTEGER, hours REAL,
  PRIMARY KEY (date, kind, category_id)
);

CREATE TABLE sli_results (
  week TEXT, sli_id TEXT, value REAL, target REAL,
  passed INTEGER, budget_remaining REAL,
  PRIMARY KEY (week, sli_id)
);
```

`slots` を `PRIMARY KEY (date, slot_index, kind)` にしていることが、**時間の二重計上を構造的に不可能にしている**。1スロットは1カテゴリしか持てない。

---

## 4. 設定ファイル

### 4.1 `config/categories.yaml`

```yaml
version: 1

board:
  slot_minutes: 15
  rows: 10
  cols: 10
  active_slots: 96          # 100 - 4 (void)
  day_start: "22:00"        # 日境界＝就寝時刻。睡眠を分割しない

palette:
  background: "#FAF7F2"
  surface:    "#FFFFFF"
  void:       "#F0EDE7"
  text:       "#4A4A4A"
  ok:         "#5CB85C"
  warn:       "#E8A33D"
  fail:       "#D9534F"

categories:
  - id: sleep
    label: 睡眠
    color: "#B0A3D4"
    match: ["睡眠", "仮眠"]
    actual_source: garmin
    order: 10

  - id: morning
    label: 朝支度
    color: "#B8DDF2"
    match: ["モルチ", "モーニングルーチン", "朝支度"]
    order: 20

  - id: commute
    label: 通勤
    color: "#A5D6BC"
    match: ["move", "通勤", "移動"]
    order: 30

  - id: work
    label: 仕事
    color: "#A3C6E8"
    match: ["仕事"]
    order: 40

  - id: lunch
    label: 昼休み
    color: "#F2CE85"
    match: ["昼休み", "昼食"]
    order: 50

  - id: dinner
    label: 夕食
    color: "#F2B57A"
    match: ["夕食", "夕ご飯"]
    order: 60

  - id: futsal
    label: フットサル
    color: "#C2DC9C"
    match: ["フットサル", "個サル", "練習"]
    actual_source: strava
    order: 70

  - id: strength
    label: 筋トレ
    color: "#E8A3B8"
    match: ["筋トレ", "ジム", "HIIT", "Z2"]
    actual_source: strava
    order: 75

  - id: study
    label: 勉強
    color: "#BFAEDE"
    match: ["勉強", "AtCoder", "Terraform", "AWS", "CKA", "読書", "英語"]
    evidence_source: code
    order: 80

  - id: night
    label: ナイトルーチン
    color: "#B8DDF2"
    match: ["ナルチ", "ナイトルーチン"]
    order: 90

fallback:
  id: unclassified
  label: 未分類
  color: "#C9C4BC"
  policy: warn        # warn | fail

unaccounted:
  id: unaccounted
  label: 未計上
  color: "#EDE9E2"

overlap_resolution:
  # 同一スロットに複数イベントが来た場合、order の小さい方を採用
  strategy: by_order
```

マッチングは **前方部分一致・大文字小文字無視・全角半角正規化** で行う。正規表現は使わない（設定の可読性を優先）。

### 4.2 `config/slo.yaml`

```yaml
version: 1
error_budget_monthly: 0.10

slis:
  - id: sleep_actual
    label: 睡眠実測
    metric: daily_hours
    category: sleep
    kind: actual
    threshold: 7.0
    comparison: gte
    aggregation: days_meeting_threshold
    target: 5            # 週7日中5日以上
    severity: P0

  - id: study_weekly
    label: 学習時間
    metric: weekly_hours
    category: study
    kind: plan
    target: 25.0
    comparison: gte
    severity: P2

  - id: unaccounted_rate
    label: 未計上率
    metric: unaccounted_ratio
    target: 0.10
    comparison: lte
    severity: P1

  - id: plan_adherence
    label: 計画遵守率
    metric: adherence
    target: 0.80
    comparison: gte
    severity: P1

  - id: study_evidence
    label: 学習証跡率
    metric: evidence_ratio
    target: null         # 測定のみ
    severity: info
```

---

## 5. 主要アルゴリズム

### 5.1 スロット割り当て

```python
SLOT_MIN = 15
ACTIVE = 96

def to_slot_index(ts: datetime, day_start: time) -> int:
    """日境界からの経過分を15分スロットに変換"""
    base = datetime.combine(ts.date(), day_start, tzinfo=ts.tzinfo)
    if ts.time() < day_start:
        base -= timedelta(days=1)
    return int((ts - base).total_seconds() // 60 // SLOT_MIN)

def assign(events, day_start):
    """order 昇順で埋める。既に埋まっているスロットは上書きしない"""
    slots = [None] * ACTIVE
    for ev in sorted(events, key=lambda e: (e.order, e.start)):
        s = to_slot_index(ev.start, day_start)            # 切り捨て
        e = -(-to_slot_index(ev.end, day_start) // 1)     # 切り上げ
        for i in range(max(0, s), min(ACTIVE, e)):
            if slots[i] is None:
                slots[i] = ev.category_id
    return slots
```

`if slots[i] is None` の1行が FR-02-4（重複解決）と二重計上防止を同時に担う。

### 5.2 盤面レイアウト（蛇行充填 / M1）

連結性を保証する最小コストの方法は、盤面を1本の連続した経路として扱うことである。

```python
def serpentine_path(rows=10, cols=10, active=96):
    """左上から蛇行して盤面を1本の経路にする。末尾4マスは void"""
    path = []
    for r in range(rows):
        cs = range(cols) if r % 2 == 0 else reversed(range(cols))
        for c in cs:
            path.append((r, c))
    return path[:active], path[active:]   # (有効経路, void)
```

経路上に時系列順のスロットを流し込むだけで、**同一カテゴリの連続区間は必ず4近傍で連結する**（蛇行の折り返しでも上下が隣接するため）。証明は自明であり、テストは連結性のプロパティテストで担保する。

```python
def test_regions_are_connected():
    for cat, cells in regions(board).items():
        assert is_4_connected(cells), f"{cat} が分断されている"
```

**M1の見た目は帯状になる。モックアップとは異なる。** これは仕様書 §6 で合意済みの割り切りである。

M2 で改善する場合の方針のみ記す：同一カテゴリの連続区間について、区間長を約数分解して矩形に寄せ、残りを蛇行で処理する（例：32マス → 8×4の矩形）。ただし矩形を置くと後続の充填順序が崩れるため、置ける場合のみ置く貪欲法とする。

### 5.3 SVG 生成

```python
CELL, GAP, R = 44, 3, 6

def render_board(slots, palette, cats) -> str:
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" '
             f'viewBox="0 0 {10*(CELL+GAP)} {10*(CELL+GAP)}">']
    path, void = serpentine_path()
    for idx, (r, c) in enumerate(path):
        cid = slots[idx]
        fill = cats[cid].color if cid else palette["unaccounted"]
        parts.append(
            f'<rect x="{c*(CELL+GAP)}" y="{r*(CELL+GAP)}" '
            f'width="{CELL}" height="{CELL}" rx="{R}" fill="{fill}"/>')
    for (r, c) in void:
        parts.append(f'<rect ... fill="{palette["void"]}"/>')
    # 領域中央にラベルを1回だけ描く（重心セルを算出）
    parts.append("</svg>")
    return "".join(parts)
```

ラベル配置は各領域の**重心に最も近いセル**に1回だけ描画する。領域が3マス未満の場合はラベルを省略し、凡例のみで示す。

### 5.4 SLI 評価

```python
def evaluate(sli, proj) -> SLIResult:
    value = METRICS[sli.metric](proj, sli)
    passed = (value >= sli.target) if sli.comparison == "gte" \
             else (value <= sli.target)
    return SLIResult(sli.id, value, sli.target, passed,
                     budget_remaining=budget(sli, proj))
```

エラーバジェット残量は、当月の週次結果のうち未達週数から算出する。

```
budget_remaining = 1 - (未達週数 / 当月経過週数) / error_budget_monthly
```

負値は「バジェット超過」として赤で表示する。**P0（睡眠）が超過している週は、他のSLIが全達成でもレポート全体を赤とする。** 優先度が形式的なものにならないための措置である。

### 5.5 前週比

```python
delta = {c: this_week[c] - last_week.get(c, 0.0) for c in categories}
```

前週の JSONL が存在しない場合は Δ を表示しない（`—`）。ゼロと欠損を区別する。

---

## 6. レポート構成

HTML レポートの並び順は、**読む順に価値が下がる**ように設計する。上から3画面で意思決定が終わること。

```
1. 前週提示した行動は実行されたか        ← AL-3。最上部に置く
2. SLI サマリ（5行、色つき）              ← 判定と数値
3. 週平均日ボード（plan / actual 並置）    ← 全体像
4. 未計上の内訳（何が計上されていないか）  ← 最も行動につながる情報
5. カテゴリ別 週合計と前週比 Δ
6. 日次ボード7枚
7. 今週の提示行動（1件）                   ← AL-1
8. 生データへのリンク（該当週の JSONL）
```

### 6.1 提示行動の生成規則

自動生成は決め打ちのルールベースとする。LLM は使わない（毎週表現が揺れると比較できないため）。

```
if SLI-1(睡眠) 未達:
    → "睡眠を最優先で回復する。{最も睡眠が短かった曜日}の就寝を30分前倒しする"
elif SLI-3(未計上率) > 20%:
    → "未計上 {N}h のうち最大の活動をカレンダーに登録する"
elif SLI-4(計画遵守率) < 80%:
    → "{最も乖離の大きいカテゴリ} の予定時間を実測値に合わせて修正する"
elif SLI-2(学習) 未達:
    → "学習を {不足h}h 追加する。追加先は未計上枠であり、睡眠枠ではない"
else:
    → "現状維持。エラーバジェットに余裕があるため負荷を上げてよい"
```

**分岐順序が優先度そのものである。** 睡眠が未達なら学習不足は指摘しない。両方指摘すると必ず睡眠が犠牲になる。

---

## 7. 収集器の設計

### 7.1 共通インタフェース

```python
class Collector(Protocol):
    source: str
    def collect(self, start: date, end: date) -> list[RawEvent]: ...
```

実行側は各 Collector を独立して呼び、例外を握り潰して記録する。

```python
results, failures = [], []
for col in collectors:
    try:
        results += col.collect(start, end)
    except Exception as exc:
        failures.append((col.source, repr(exc)))
        log.error("collector failed: %s", col.source, exc_info=True)

if not any(r.source == "gcal" for r in results):
    raise FatalError("gcal は必須ソース。中断する")
```

gcal のみ必須。他は欠損してもレポートを出し、**レポート上部に「Garmin 欠損のため睡眠は計画値」と明示する**。データの欠損を静かに補完しないことが可観測性の要件である。

### 7.2 Google Calendar 認証（R-1 対策）

サービスアカウントでは個人カレンダーを読めない。OAuth インストールアプリのリフレッシュトークンを使う。

**M0 で最初にこれだけ検証する。** ここが通らないと M2 が成立しない。

```
1. GCP プロジェクト作成 → Calendar API 有効化
2. OAuth クライアント（デスクトップ）作成
3. ローカルで一度だけ認可 → refresh_token 取得
4. GitHub Secrets に格納:
     GCAL_CLIENT_ID / GCAL_CLIENT_SECRET / GCAL_REFRESH_TOKEN
5. Actions 側でアクセストークンを都度取得
```

リフレッシュトークンは、6か月間未使用または認可取り消しで失効する。週次実行のため通常は失効しないが、失効時は 401 を検出して Discord にアラートを出す。

### 7.3 Garmin

既存の Garmin→Strava→SQLite パイプラインを流用する。**本プロジェクトで Garmin API を新規実装しない。** 既存 SQLite を読むだけの Collector とする。

```python
class GarminCollector:
    source = "garmin"
    def collect(self, start, end):
        rows = sqlite3.connect(GARMIN_DB).execute(
            "SELECT date, sleep_start, sleep_end, sleep_minutes "
            "FROM sleep WHERE date BETWEEN ? AND ?", (start, end))
        return [RawEvent(...) for r in rows]
```

依存が増えるが、実装量が最小になる。既存パイプラインが止まれば本ツールの睡眠実測も止まるが、その障害は SLI-1 の欠損として表面化する。

---

## 8. GitHub Actions

```yaml
name: weekly-timepuzzle
on:
  schedule:
    - cron: "0 21 * * 0"        # 日 21:00 UTC = 月 06:00 JST
  workflow_dispatch:
    inputs:
      week:
        description: "対象週 (例 2026-W31)。空なら前週"
        required: false

jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: write            # events/ と docs/ をコミットするため
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12", cache: pip }
      - run: pip install -r requirements.txt
      - run: sudo apt-get install -y resvg
      - name: Run
        env:
          GCAL_CLIENT_ID:     ${{ secrets.GCAL_CLIENT_ID }}
          GCAL_CLIENT_SECRET: ${{ secrets.GCAL_CLIENT_SECRET }}
          GCAL_REFRESH_TOKEN: ${{ secrets.GCAL_REFRESH_TOKEN }}
          DISCORD_WEBHOOK:    ${{ secrets.DISCORD_WEBHOOK }}
        run: python -m tpzl run --week "${{ inputs.week }}"
      - name: Commit
        run: |
          git config user.name  "tpzl-bot"
          git config user.email "tpzl-bot@users.noreply.github.com"
          git add events/ docs/
          git diff --staged --quiet || git commit -m "chore: week $(date -u +%G-W%V)"
          git push
      - name: Alert on failure
        if: failure()
        run: |
          curl -X POST -H 'Content-Type: application/json' \
            -d '{"content":"⚠️ TPZL 週次実行が失敗しました。Runbook: <URL>"}' \
            "${{ secrets.DISCORD_WEBHOOK }}"
```

`workflow_dispatch` の `week` 入力が FR-07-3（バックフィル）を満たす。

---

## 9. テスト方針

| 層 | 対象 | 方式 |
|---|---|---|
| 単体 | スロット変換、丸め、日境界跨ぎ | テーブル駆動。**22:00跨ぎと日跨ぎ睡眠を必ず含める** |
| 単体 | 重複解決 | 同時刻2件で order の小さい方が勝つこと |
| プロパティ | 盤面連結性 | ランダムなカテゴリ列で全領域が4近傍連結であること |
| プロパティ | スロット総数 | 常に 96。計上済 + 未計上 = 96 |
| 冪等 | 二重実行 | 同一週を2回実行し JSONL と HTML のハッシュが一致 |
| 統合 | 収集器障害 | Garmin を強制失敗させてもレポートが生成されること |
| 回帰 | ゴールデンファイル | 固定入力に対する SVG 出力を比較 |

**「スロット総数が常に96」は最重要の不変条件である。** これが崩れると全ての集計が信用できなくなるため、投影の最後で assert する。

```python
assert sum(counts.values()) == 96, f"スロット総数不整合: {sum(counts.values())}"
```

---

## 10. Runbook（抜粋）

| 事象 | 症状 | 対処 |
|---|---|---|
| 認証失効 | 401、Discord にアラート | ローカルで再認可 → `GCAL_REFRESH_TOKEN` を更新 |
| 未分類が急増 | レポートに「未分類 Nh」 | `categories.yaml` に `match` を追加。過去週を `workflow_dispatch` で再実行 |
| 未計上率 > 30% が3週連続 | SLI-3 継続失敗 | ツールではなくカレンダー運用側の問題。BI を止めてカレンダー運用を先に直す |
| Garmin 欠損 | 睡眠が plan 値のまま | 既存 Garmin パイプライン側を調査。TPZL 側は正常 |
| スロット総数 assert 失敗 | 実行中断 | 丸め処理のバグ。当該日のイベントを `--debug-titles` でローカル再現 |

障害発生時は `docs/postmortems/YYYY-MM-DD.md` にポストモーテムを残す。ポートフォリオとしての価値はここに宿る。

---

## 11. 実装順序（M0 の具体）

平日夜1回（約2時間）で以下まで到達する。

```
1. リポジトリ作成、venv、requirements
2. GCP OAuth 設定 → refresh_token 取得       ← ★ここが最大のリスク。最初にやる
3. gcal.py：前週のイベントを取得して print
4. categories.yaml：8カテゴリ定義
5. normalize.py：タイトル → category_id
6. store.py：events/2026-WNN.jsonl に書き出し
7. 目視確認：1週分のイベントが分類されて JSONL に落ちている
```

**手順2で詰まったらその夜は手順2で終わってよい。** ここを飛ばして先に進むと、M2 で全部やり直しになる。

---

## 12. 将来拡張（ゲート通過後のみ）

| # | 内容 | 前提 |
|---|---|---|
| E-1 | レイアウト改善（矩形寄せ） | 4週運用実績 |
| E-2 | Questudy のイベントストアと統合 | 両者が独立に安定してから |
| E-3 | k3s 上の CronJob へ移行 | Track B 着手時。Terraform 学習の実材料になる |
| E-4 | 複数週トレンド、月次サマリ | 8週分のデータ蓄積後 |
| E-5 | 転職活動用の公開版（数値をダミー化） | 応募開始時期（2027-07）に合わせる |

E-3 は本ツールを Terraform / k8s の学習教材として二重利用する構想である。ただし **Actions で動くものを k3s に移すのは機能追加ではない。** 移行自体が目的化しないよう、E-3 は「学習タスク」として計上し、本プロジェクトの完成度には数えない。

---

*設計上の注記：本設計の8割は既存資産（Garmin パイプライン、Actions→Discord 通知、Questudy の config-as-code とイベントソーシング）の組み替えである。新規に書くコードは 500 行程度に収まる。それより長くなっていたら、どこかで作りすぎている。*
