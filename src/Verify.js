/**
 * GAS の doPost(e) ではリクエストヘッダーを参照できないため、
 * Slack の HMAC 署名検証 (X-Slack-Signature) は実施できない。
 * 代替として以下の二段検証を行う:
 *   1. Web App URL に付与した `?secret=...` が REQUEST_SECRET と一致するか
 *   2. payload.team_id が SLACK_TEAM_ID (設定があれば) と一致するか
 *
 * REQUEST_SECRET は十分長いランダム文字列にし、Slack App の Request URL に
 * クエリとして付けて登録する (例: https://.../exec?secret=xxxxx)。
 */
const Verify_ = (function () {
  return {
    isAuthorized: function (e) {
      const expected = PropertiesService.getScriptProperties().getProperty('REQUEST_SECRET');
      if (!expected) throw new Error('REQUEST_SECRET が未設定です');
      const got = e && e.parameter && e.parameter.secret;
      return constantEquals_(String(got || ''), String(expected));
    },

    isExpectedTeam: function (payload) {
      const expected = PropertiesService.getScriptProperties().getProperty('SLACK_TEAM_ID');
      if (!expected) return true;
      return payload && payload.team && payload.team.id === expected;
    }
  };

  function constantEquals_(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }
})();
