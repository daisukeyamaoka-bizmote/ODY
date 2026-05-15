/**
 * 承認依頼を作成し、Slack に承認ボタン付きメッセージを投稿する。
 * GAS エディタやトリガーから直接呼び出すエントリポイント。
 *
 * @param {Object} request
 * @param {string} request.to            宛先 (カンマ区切りで複数可)
 * @param {string} request.subject       件名
 * @param {string} request.body          本文
 * @param {string=} request.cc           Cc
 * @param {string=} request.bcc          Bcc
 * @param {boolean=} request.isHtml      true なら body を HTML として送信
 * @param {string=} request.requester    依頼者の表示名 (省略時は実行ユーザー)
 * @param {string=} request.channel      投稿先 Slack チャンネル (省略時は SLACK_CHANNEL)
 * @return {string} 承認 ID
 */
function createApprovalRequest(request) {
  if (!request || !request.to || !request.subject || !request.body) {
    throw new Error('createApprovalRequest: to / subject / body は必須です');
  }
  const id = Utilities.getUuid();
  const record = {
    id: id,
    createdAt: new Date().toISOString(),
    status: 'pending',
    to: String(request.to),
    cc: request.cc || '',
    bcc: request.bcc || '',
    subject: String(request.subject),
    body: String(request.body),
    isHtml: request.isHtml ? 'true' : 'false',
    requester: request.requester || safeUserEmail_(),
    slackChannel: '',
    slackTs: '',
    approverId: '',
    decidedAt: '',
    error: ''
  };
  ApprovalStore_.create(record);
  const posted = SlackService_.postApprovalMessage(record, request.channel);
  ApprovalStore_.update(id, { slackChannel: posted.channel, slackTs: posted.ts });
  return id;
}

function doGet() {
  return ContentService.createTextOutput('OK');
}

/**
 * Slack Interactivity からの callback を受ける。
 * Web App の Request URL は `?secret=<REQUEST_SECRET>` を必ず付けること。
 */
function doPost(e) {
  try {
    if (!Verify_.isAuthorized(e)) {
      return text_('unauthorized');
    }
    if (!e || !e.parameter || !e.parameter.payload) {
      return text_('no payload');
    }
    const payload = JSON.parse(e.parameter.payload);
    if (!Verify_.isExpectedTeam(payload)) {
      return text_('team mismatch');
    }
    if (payload.type !== 'block_actions') {
      return text_('');
    }
    const action = payload.actions && payload.actions[0];
    if (!action) return text_('');

    const id = action.value;
    const record = ApprovalStore_.findById(id);
    if (!record) {
      SlackService_.postEphemeral(payload, '対象の承認依頼が見つかりませんでした: `' + id + '`');
      return text_('');
    }
    if (record.status !== 'pending') {
      SlackService_.postEphemeral(payload, 'この依頼は既に「' + record.status + '」で確定済みです。');
      return text_('');
    }

    const channel = payload.channel.id;
    const ts = payload.message.ts;
    const approver = payload.user.id;

    if (action.action_id === 'approve') {
      try {
        MailService_.send(record);
        ApprovalStore_.update(id, {
          status: 'approved',
          approverId: approver,
          decidedAt: new Date().toISOString()
        });
        SlackService_.updateApproved(channel, ts, record, approver);
      } catch (err) {
        ApprovalStore_.update(id, {
          status: 'error',
          approverId: approver,
          decidedAt: new Date().toISOString(),
          error: String(err && err.stack || err)
        });
        SlackService_.updateError(channel, ts, record, approver, err);
      }
    } else if (action.action_id === 'reject') {
      ApprovalStore_.update(id, {
        status: 'rejected',
        approverId: approver,
        decidedAt: new Date().toISOString()
      });
      SlackService_.updateRejected(channel, ts, record, approver);
    }
    return text_('');
  } catch (err) {
    console.error(err);
    return text_('error');
  }
}

function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}

function safeUserEmail_() {
  try {
    return Session.getActiveUser().getEmail() || '';
  } catch (_) {
    return '';
  }
}
