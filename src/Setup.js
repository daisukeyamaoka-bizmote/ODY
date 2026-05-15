/**
 * 初回セットアップ用。GAS エディタから手動で実行する。
 * 必須プロパティの設定有無を確認し、ログシートを作成する。
 */
function setup() {
  const props = PropertiesService.getScriptProperties();
  const required = ['SLACK_BOT_TOKEN', 'SLACK_CHANNEL', 'REQUEST_SECRET'];
  const missing = required.filter(function (k) { return !props.getProperty(k); });
  if (missing.length) {
    throw new Error('スクリプトプロパティが未設定: ' + missing.join(', '));
  }
  // 初回呼び出しで Spreadsheet 作成 & ヘッダ書き込みを誘発
  ApprovalStore_.findById('__init__');
  const sheetId = props.getProperty('APPROVAL_SHEET_ID');
  console.log('Setup OK. Approval log sheet: https://docs.google.com/spreadsheets/d/' + sheetId);
}

/**
 * 動作確認用。実行ユーザー自身宛にテスト承認依頼を作る。
 */
function sendTestApproval() {
  const me = Session.getActiveUser().getEmail();
  if (!me) throw new Error('テスト送信先となる自分のメールアドレスを取得できませんでした');
  const id = createApprovalRequest({
    to: me,
    subject: '[TEST] Slack 承認 → メール送信 自動化',
    body: 'これは Slack 承認ボタンを押すと送信されるテストメールです。\n承認後に届いていれば配線は OK です。',
    requester: 'setup-test'
  });
  console.log('Created approval id=' + id);
}
