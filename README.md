# Slack 承認 → メール送信 自動化 (Google Apps Script)

Slack に承認ボタン付きメッセージを投稿し、押されたら Gmail からメールを送信する最小構成。承認履歴は Google スプレッドシートに残す。

## 構成

- **言語/基盤**: Google Apps Script (V8 ランタイム) + [clasp](https://github.com/google/clasp)
- **メール送信**: `MailApp.sendEmail` (Google アカウントから)
- **Slack 連携**: Bot トークン + Interactivity (ボタン)
- **永続化**: Google スプレッドシート (1 ファイル / `approvals` シート)

### ファイル

| ファイル | 役割 |
|---|---|
| `src/Main.js` | エントリポイント (`createApprovalRequest`, `doPost`, `doGet`) |
| `src/SlackService.js` | Slack Web API 呼び出しとブロック組み立て |
| `src/MailService.js` | `MailApp` での送信 |
| `src/ApprovalStore.js` | スプレッドシートでの承認レコード CRUD |
| `src/Verify.js` | GAS の制約に対応した簡易リクエスト検証 |
| `src/Setup.js` | `setup()` / `sendTestApproval()` |
| `src/appsscript.json` | GAS マニフェスト |

## セットアップ手順

### 1. Slack App を作る

1. https://api.slack.com/apps から新規アプリを作成。
2. **OAuth & Permissions** → Bot Token Scopes に追加:
   - `chat:write`
   - `chat:write.public` (承認ボットを招待していないチャンネルに投稿する場合)
3. **Install to Workspace** → `xoxb-...` で始まる Bot User OAuth Token を控える。
4. **Interactivity & Shortcuts** → Interactivity を ON。Request URL は後の手順で設定。

### 2. clasp で GAS プロジェクトを作る

```bash
npm install
npx clasp login
npx clasp create --type standalone --title "Slack Approval Email" --rootDir src
npx clasp push
```

> 既存の GAS プロジェクトを使う場合は `.clasp.json.example` をコピーして `.clasp.json` にし `scriptId` を埋める。

### 3. スクリプトプロパティを設定

`npx clasp open` で開いたエディタの **プロジェクトの設定 → スクリプト プロパティ** に追加:

| キー | 値 |
|---|---|
| `SLACK_BOT_TOKEN` | `xoxb-...` |
| `SLACK_SIGNING_SECRET` | (任意 / 現状未使用。将来プロキシ経由で署名検証する場合に備えて) |
| `SLACK_CHANNEL` | 投稿先チャンネル ID (例: `C0123ABCDEF`) |
| `SLACK_TEAM_ID` | (任意) Workspace ID。設定すると payload を当該 Workspace に限定 |
| `REQUEST_SECRET` | Web App URL に付けるシークレット (32 文字以上のランダム文字列推奨) |
| `SENDER_NAME` | (任意) メール送信時の差出人表示名 |
| `REPLY_TO` | (任意) Reply-To アドレス |

`REQUEST_SECRET` の生成例 (ローカル):
```bash
openssl rand -hex 32
```

### 4. 初回セットアップ実行

エディタで `setup` 関数を選択 → 実行 (初回は権限承認が必要)。スプレッドシートが自動作成され `APPROVAL_SHEET_ID` が記録される。

### 5. Web App としてデプロイ

エディタの **デプロイ → 新しいデプロイ → ウェブアプリ** で:
- 実行するユーザー: **自分**
- アクセスできるユーザー: **全員**

発行された URL (`https://script.google.com/macros/s/.../exec`) に `?secret=<REQUEST_SECRET>` を付けたものを Slack App の **Interactivity & Shortcuts → Request URL** に登録する。

```
https://script.google.com/macros/s/XXXX/exec?secret=YOUR_REQUEST_SECRET
```

> コード変更後は **デプロイの管理** から既存デプロイを「バージョンを更新」しないと Slack からのリクエストに反映されない点に注意。

### 6. 動作確認

エディタで `sendTestApproval` を実行 → 指定チャンネルに承認ボタン付きメッセージが届く → ボタンを押すと自分宛にテストメールが届く。

## 使い方 (運用での呼び出し)

任意のトリガーから `createApprovalRequest` を呼ぶだけ:

```javascript
createApprovalRequest({
  to: 'customer@example.com',
  cc: 'team@example.com',
  subject: '【ご請求書】2026年5月分',
  body: 'お世話になっております。\n\n表題の件、ご請求書をお送りいたします。\n\nよろしくお願いいたします。',
  requester: '営業 山田',
  // channel: 'C0XXXXXXXXX', // 省略時は SLACK_CHANNEL
  // isHtml: true,
});
```

スプレッドシート連携 (例: 「送信待ち」列が true の行を毎日 9 時に Slack へ流す) など、用途に応じて `createApprovalRequest` をラップする関数を `Setup.js` 横に追加していくのが想定の使い方。

## セキュリティに関する注意

GAS の `doPost(e)` は HTTP ヘッダーを参照できないため、Slack 公式の HMAC-SHA256 署名検証 (`X-Slack-Signature` + `X-Slack-Request-Timestamp`) を実装できません。本プロジェクトでは以下で代替しています:

1. **Web App URL のクエリパラメータ `?secret=...`** を `REQUEST_SECRET` と定数時間比較
2. (任意) **payload の `team_id`** を `SLACK_TEAM_ID` と照合

`REQUEST_SECRET` を漏らさない (Slack App 設定画面と GAS スクリプトプロパティ以外に置かない) ことが前提です。
本格運用で正規の署名検証が必要になったら、Cloud Run / Cloud Functions を Slack ↔ GAS の間に挟むのが定石です。

## 既知の制約

- `MailApp.sendEmail` には 1 日あたりの送信上限あり (Google Workspace: 1500 通 / 無料 Gmail: 100 通)。
- Slack の Interactivity は Request URL に対して 3 秒以内の応答を期待します。本実装は送信処理を同期実行するため、宛先数や添付次第ではタイムアウトになる可能性があります。その場合は承認時にひとまず ACK だけ返し、`ScriptApp.newTrigger` 等で別途送信ジョブを起動する形に分割してください。
