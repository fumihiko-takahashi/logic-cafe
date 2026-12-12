# Logic Cafe 設計書

> 一杯のコーヒーと、ひとつの謎を。
> 大人がひと息つきながら頭をほぐす、静かなパズル集。

---

## 1. コンセプト

| 項目 | 内容 |
| --- | --- |
| アプリ名 | Logic Cafe |
| ターゲット | 30〜60代の大人。通勤中・休憩中・寝る前に 5〜15 分遊びたい人 |
| 体験の軸 | **急かさない・煽らない・散らからない**。ランキングや派手な演出はなし |
| 世界観 | 落ち着いた喫茶店。パズルを「メニュー」、難易度を「焙煎度」として見せる |
| 公開先 | GitHub Pages（静的サイトのみ、サーバー・ログイン不要） |

### カフェの比喩（UI 用語）

| アプリ上の概念 | カフェでの呼び方 |
| --- | --- |
| トップページ | 店内（カウンター） |
| パズルのジャンル一覧 | メニュー |
| 今日の 1 問 | 本日のブレンド |
| 難易度 易 / 中 / 難 | ライト / ミディアム / ダーク ロースト |
| ヒント | マスターのひとこと |
| 進捗・実績 | スタンプカード |
| 設定 | お好みで（砂糖・ミルク） |

比喩は**見出しとラベルだけ**に留め、操作説明などは普通の言葉で書く（凝りすぎると分かりにくくなるため）。

---

## 2. 収録パズル

### MVP（最初のリリース）で 4 ジャンル

| ジャンル | 内容 | 問題の作り方 | 回答方式 |
| --- | --- | --- | --- |
| **ナンプレ**（6×6 / 9×9） | 数字を入れる定番の論理パズル | 自動生成＋一意解チェック | 盤面入力 |
| **推理パズル**（正直者と嘘つき・誰が犯人） | 証言から真実を絞り込む | 手作り（JSON） | 選択式 |
| **覆面算・虫食い算** | 文字や空欄に数字を当てはめる | 手作り＋一部自動生成 | 数字入力 |
| **ひらめき問題** | 図形・マッチ棒・言葉の発想問題 | 手作り（JSON＋SVG） | 選択式 / 自由入力 |

### 追加候補（フェーズ 2 以降）

- ライツアウト系（盤面の切り替え）
- 天秤・重さ当て
- ブロック敷き詰め（ポリオミノ）
- 数列・規則性当て
- 川渡り・水差し問題（状態遷移系）

> **名称の注意**：「数独」「スリザーリンク」「カックロ」などはニコリの登録商標。アプリ内では「ナンプレ」など一般名称を使い、問題も自作または自動生成のものに限る。

---

## 3. 画面設計

```
┌─────────────────────────────┐
│  Logic Cafe          ☾  ⚙   │  ← ヘッダー（夜モード・設定）
├─────────────────────────────┤
│  本日のブレンド              │
│  ┌───────────────────────┐  │
│  │ 推理パズル            │  │
│  │ 「三人の証言」  ●●○  │  │  ← 焙煎度アイコン
│  │        [ いただく ]   │  │
│  └───────────────────────┘  │
│                             │
│  メニュー                    │
│  ┌────────┐ ┌────────┐      │
│  │ナンプレ│ │推理    │      │
│  └────────┘ └────────┘      │
│  ┌────────┐ ┌────────┐      │
│  │覆面算  │ │ひらめき│      │
│  └────────┘ └────────┘      │
│                             │
│  スタンプカード  ☕☕☕○○○○  │
└─────────────────────────────┘
```

### 画面一覧とルート

GitHub Pages は SPA の深いリンクで 404 になるため、**ハッシュルーティング**を採用する。

| ルート | 画面 | 主な要素 |
| --- | --- | --- |
| `#/` | 店内（トップ） | 本日のブレンド、メニュー、スタンプカード |
| `#/menu/:genre` | ジャンル別メニュー | 焙煎度タブ、問題リスト（解いた問題に ☕ 印） |
| `#/play/:genre/:id` | プレイ画面 | 問題、入力 UI、ヒント、メモ、答え合わせ |
| `#/daily` | 本日のブレンド | 日付から決まる 1 問 |
| `#/stamps` | スタンプカード | 解いた数、連続日数、ジャンル別の進み具合 |
| `#/settings` | お好みで | テーマ、文字サイズ、タイマー表示、効果音、データ書き出し |
| `#/about` | お店について | 遊び方、クレジット |

### プレイ画面の方針

- **タイマーはデフォルト非表示**（設定で表示可）。急かさないため
- ヒントは 3 段階：「方向性 → 着眼点 → ほぼ答え」。使っても減点はしない
- 間違えても「もう一度考えてみましょう」と穏やかに返すだけ
- 正解時は、湯気が立つ小さなアニメーションと一言の解説
- 途中経過は自動保存し、いつでも中断・再開できる
- ナンプレには候補メモ・元に戻す / やり直し・ミス表示 ON/OFF

---

## 4. ビジュアルデザイン

### カラーパレット

| 役割 | 昼（デフォルト） | 夜カフェ（ダーク） |
| --- | --- | --- |
| 背景 | `#F5EFE6` 生成り | `#1F1A17` 深煎り |
| 面（カード） | `#FBF8F3` | `#2A2420` |
| 文字 | `#3B2F2A` エスプレッソ | `#E8DFD3` |
| 補助文字 | `#7A6A5E` | `#A89888` |
| アクセント | `#6B4F3A` コーヒー | `#C9A27E` ラテ |
| 差し色 | `#5E6B4F` オリーブ（正解・完了） | `#8FA07A` |
| 注意 | `#A0574A` テラコッタ（誤り） | `#D08A7C` |

- 彩度を抑え、純白・純黒は使わない
- 文字と背景のコントラストは WCAG AA（4.5:1）以上を確保する

### タイポグラフィ

- 見出し：**Zen Old Mincho**（明朝で喫茶店らしい品のある雰囲気）
- 本文・UI：**Zen Kaku Gothic New**（読みやすさ優先）
- 盤面の数字：等幅の欧文書体（例：IBM Plex Mono）
- フォントは自前でホストし、使う文字だけに絞って軽くする
- 本文 16px 以上、行間 1.8。設定で「大きめ」に切り替え可能

### 質感・動き

- 角丸は小さめ（6px）、影はごく薄く。紙のメニューのような平らな印象
- アイコンは線画の単色（カップ、豆、ペン）
- アニメーションは 200〜400ms の ease-out のみ。`prefers-reduced-motion` で無効化
- 効果音（カップを置く音・ページをめくる音）はデフォルト OFF

---

## 5. 技術構成

| 項目 | 採用 | 理由 |
| --- | --- | --- |
| ビルド | **Vite** | 速くて設定が少ない。GitHub Pages 向けの `base` 設定が簡単 |
| 言語 | **TypeScript** | パズルの判定ロジックの型安全 |
| UI | **Preact**（＋ Preact Signals） | React と同じ書き方で約 4KB と軽量 |
| スタイル | CSS Modules ＋ CSS 変数 | テーマ切り替えを変数だけで実現 |
| ルーティング | 自作の小さなハッシュルーター | 依存を増やさない |
| 保存 | `localStorage`（バージョン付き JSON） | サーバー不要 |
| オフライン | PWA（`vite-plugin-pwa`） | ホーム画面に追加、電車内でも遊べる |
| テスト | Vitest（ロジック）、Playwright（主要導線） | |
| 公開 | GitHub Actions → GitHub Pages | `main` へ push で自動デプロイ |

外部 API・解析タグ・広告は入れない（静かさとプライバシーのため）。

### ディレクトリ構成

```
logic-cafe/
├─ index.html
├─ vite.config.ts            # base: '/logic-cafe/'
├─ public/
│  ├─ fonts/                 # 文字を絞ったフォント
│  └─ icons/                 # PWA アイコン
├─ src/
│  ├─ main.tsx
│  ├─ app/
│  │  ├─ router.ts           # ハッシュルーター
│  │  └─ App.tsx
│  ├─ pages/                 # Home, Menu, Play, Daily, Stamps, Settings, About
│  ├─ components/            # Card, Button, RoastBadge, HintPanel, Modal ...
│  ├─ puzzles/
│  │  ├─ types.ts            # 共通インターフェース
│  │  ├─ registry.ts         # ジャンル登録
│  │  ├─ nanpure/            # generator.ts / solver.ts / Board.tsx
│  │  ├─ deduction/          # 推理パズル
│  │  ├─ masked-calc/        # 覆面算
│  │  └─ insight/            # ひらめき問題
│  ├─ data/                  # 手作り問題の JSON（ジャンル別）
│  ├─ store/
│  │  ├─ progress.ts         # 解答状況・スタンプ
│  │  ├─ settings.ts
│  │  └─ storage.ts          # localStorage ラッパー（移行処理つき）
│  ├─ lib/
│  │  ├─ random.ts           # シード付き乱数
│  │  └─ daily.ts            # 日付 → 今日の問題
│  └─ styles/
│     ├─ tokens.css          # 色・余白・フォントの変数
│     └─ global.css
├─ tests/
└─ .github/workflows/deploy.yml
```

---

## 6. パズルエンジン設計

ジャンルを足しやすくするため、全ジャンルが同じインターフェースを実装する。

```ts
// src/puzzles/types.ts
export type Roast = 'light' | 'medium' | 'dark';

export interface PuzzleMeta {
  id: string;            // 例: "deduction-012" / "nanpure-9x9-medium-20261212"
  genre: GenreId;
  title: string;
  roast: Roast;
  estMinutes: number;    // 目安時間（表示は控えめに）
}

export interface PuzzleDefinition<P, S, A> {
  meta: PuzzleMeta;
  data: P;               // 問題本体（盤面・証言・式など）
}

export interface Genre<P, S, A> {
  id: GenreId;
  name: string;                         // 表示名「推理パズル」
  description: string;
  list(roast?: Roast): PuzzleMeta[];    // 手作り問題の一覧
  load(id: string): PuzzleDefinition<P, S, A>;
  generate?(seed: number, roast: Roast): PuzzleDefinition<P, S, A>; // 自動生成ジャンルのみ
  initialState(def: PuzzleDefinition<P, S, A>): S;
  check(def: PuzzleDefinition<P, S, A>, answer: A): CheckResult;
  hints(def: PuzzleDefinition<P, S, A>): [string, string, string];
  View: ComponentType<PlayProps<P, S, A>>;  // 盤面 UI
}

export type CheckResult =
  | { ok: true; explanation?: string }
  | { ok: false; message?: string };
```

### 手作り問題のデータ例（推理パズル）

```json
{
  "meta": {
    "id": "deduction-001",
    "genre": "deduction",
    "title": "三人の証言",
    "roast": "light",
    "estMinutes": 3
  },
  "data": {
    "story": "A・B・C のうち一人だけが嘘をついています。",
    "statements": [
      { "who": "A", "text": "C は正直者です。" },
      { "who": "B", "text": "A は嘘つきです。" },
      { "who": "C", "text": "B は嘘つきです。" }
    ],
    "question": "嘘つきは誰？",
    "choices": ["A", "B", "C"]
  },
  "answer": "B",
  "hints": [
    "一人ずつ「この人が嘘つきだったら」と仮定してみましょう。",
    "A が嘘つきだと、A の発言から C も嘘つきになってしまいます。",
    "B を嘘つきと仮定すると、すべての発言が矛盾なく収まります。"
  ],
  "explanation": "A が嘘つきなら C も嘘つきになり一人を超える。C が嘘つきなら正直者の A が『C は正直者』と言うのは矛盾。B が嘘つきなら A・C の発言はどちらも正しく、B の発言だけが偽になる。"
}
```

- 手作り問題は**ビルド時にスキーマ検証**（Zod など）し、推理系は総当たりで「解が一つだけ」かも自動テストする
- 答えは JS に含まれるため見ようと思えば見られるが、個人の趣味アプリなので許容する

### ナンプレの自動生成

1. シード付き乱数で完成盤面を作る（バックトラック）
2. 対称性を保ちながらマスを消し、毎回ソルバーで**一意解**を確認
3. 解くのに必要な手筋（単純消去のみ / 候補の絞り込み / 高度な手筋）で焙煎度を判定
4. 生成が重い場合は Web Worker で実行し、生成中は「豆を挽いています…」と表示

### 本日のブレンド

- `YYYY-MM-DD` をシードにして、ジャンルと問題を決める（全員が同じ日に同じ問題）
- 曜日で焙煎度を変える（例：月曜はライト、週末はダーク）
- サーバー不要で日替わりが実現できる

---

## 7. データ保存

```ts
// localStorage key: "logic-cafe:v1"
interface SaveData {
  version: 1;
  settings: {
    theme: 'auto' | 'day' | 'night';
    fontScale: 1 | 1.15 | 1.3;
    showTimer: boolean;
    sound: boolean;
    nanpureMistakeHighlight: boolean;
  };
  progress: {
    [puzzleId: string]: {
      status: 'started' | 'solved';
      solvedAt?: string;        // ISO 日付
      hintsUsed: number;
      elapsedSec: number;
      state?: unknown;          // 途中経過（解き終えたら削除）
    };
  };
  daily: {
    lastSolvedDate?: string;
    streak: number;
  };
}
```

- `version` を持たせ、形が変わったときは移行関数で変換する
- 設定画面から JSON の**書き出し・読み込み**ができるようにする（機種変更対策）

---

## 8. アクセシビリティ・使いやすさ

- スマホ縦持ち優先。タップ領域は 44px 以上
- ナンプレはキーボード操作（矢印・数字・Backspace）に対応
- 正誤を**色だけで伝えない**（アイコンと文言を併用）
- 盤面のマスに `aria-label`（「3 行 5 列、空欄」など）
- `prefers-color-scheme` で昼 / 夜を自動切り替え

---

## 9. デプロイ

- `vite.config.ts` で `base: '/logic-cafe/'`
- `.github/workflows/deploy.yml`：`main` への push で `npm ci → npm test → npm run build → actions/deploy-pages`
- リポジトリ設定の Pages のソースを「GitHub Actions」にする
- 公開 URL：`https://fumihiko-takahashi.github.io/logic-cafe/`

---

## 10. 開発ロードマップ

| フェーズ | 内容 |
| --- | --- |
| **0. 土台** | Vite＋Preact＋TS の雛形、デザイントークン、ルーター、Pages への自動デプロイ |
| **1. MVP** | トップ・メニュー・プレイ画面、推理パズル 10 問、ナンプレ自動生成、保存、昼 / 夜テーマ |
| **2. 品揃え** | 覆面算・ひらめき問題、本日のブレンド、ヒント 3 段階、スタンプカード |
| **3. 仕上げ** | PWA（オフライン）、効果音、データ書き出し・読み込み、アクセシビリティ確認 |
| **4. 拡張** | 追加ジャンル、季節のメニュー（期間限定の問題セット）、問題の共有 URL |

---

## 11. 決めておきたいこと（要相談）

1. **手作り問題を誰が作るか**：最初の 30 問ほどは作成が必要。推理・ひらめき系は品質が体験を左右する
2. **フレームワーク**：Preact を推奨。より軽くしたいなら素の TypeScript でも可能
3. **タイマー・記録の扱い**：「急かさない」を優先して非表示デフォルトとしたが、自己ベストを見たい人向けに残すか
