const SlackService_ = (function () {
  const API = 'https://slack.com/api/';

  function token_() {
    const t = PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');
    if (!t) throw new Error('SLACK_BOT_TOKEN が未設定です');
    return t;
  }

  function defaultChannel_() {
    return PropertiesService.getScriptProperties().getProperty('SLACK_CHANNEL');
  }

  function call_(method, body) {
    const res = UrlFetchApp.fetch(API + method, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      headers: { Authorization: 'Bearer ' + token_() },
      payload: JSON.stringify(body),
      muteHttpExceptions: true
    });
    const data = JSON.parse(res.getContentText());
    if (!data.ok) throw new Error('Slack ' + method + ' error: ' + data.error);
    return data;
  }

  function esc_(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function previewBody_(body) {
    const max = 800;
    const s = String(body || '');
    return s.length > max ? s.slice(0, max) + '…' : s;
  }

  function approvalBlocks_(record) {
    return [
      { type: 'header', text: { type: 'plain_text', text: ':inbox_tray: メール送信の承認依頼' } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: '*依頼者:*\n' + esc_(record.requester || '-') },
          { type: 'mrkdwn', text: '*ID:*\n`' + record.id + '`' },
          { type: 'mrkdwn', text: '*To:*\n' + esc_(record.to) },
          { type: 'mrkdwn', text: '*Cc:*\n' + esc_(record.cc || '-') },
          { type: 'mrkdwn', text: '*Bcc:*\n' + esc_(record.bcc || '-') },
          { type: 'mrkdwn', text: '*件名:*\n' + esc_(record.subject) }
        ]
      },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: '*本文プレビュー:*\n```' + esc_(previewBody_(record.body)) + '```' }
      },
      {
        type: 'actions',
        block_id: 'approval_actions',
        elements: [
          {
            type: 'button',
            text: { type: 'plain_text', text: '承認して送信' },
            style: 'primary',
            action_id: 'approve',
            value: record.id,
            confirm: {
              title: { type: 'plain_text', text: '送信の確認' },
              text: { type: 'mrkdwn', text: '*' + esc_(record.to) + '* 宛にメールを送信します。よろしいですか?' },
              confirm: { type: 'plain_text', text: '送信する' },
              deny: { type: 'plain_text', text: 'キャンセル' }
            }
          },
          {
            type: 'button',
            text: { type: 'plain_text', text: '却下' },
            style: 'danger',
            action_id: 'reject',
            value: record.id
          }
        ]
      },
      { type: 'context', elements: [{ type: 'mrkdwn', text: '_' + record.createdAt + '_' }] }
    ];
  }

  function summaryBlocks_(record, headlineMrkdwn) {
    return [
      { type: 'section', text: { type: 'mrkdwn', text: headlineMrkdwn } },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: '*ID:*\n`' + record.id + '`' },
          { type: 'mrkdwn', text: '*To:*\n' + esc_(record.to) },
          { type: 'mrkdwn', text: '*件名:*\n' + esc_(record.subject) },
          { type: 'mrkdwn', text: '*依頼者:*\n' + esc_(record.requester || '-') }
        ]
      }
    ];
  }

  return {
    postApprovalMessage: function (record, channelOverride) {
      const channel = channelOverride || defaultChannel_();
      if (!channel) throw new Error('SLACK_CHANNEL が未設定です');
      const data = call_('chat.postMessage', {
        channel: channel,
        text: 'メール送信の承認依頼: ' + record.subject,
        blocks: approvalBlocks_(record)
      });
      return { channel: data.channel, ts: data.ts };
    },

    updateApproved: function (channel, ts, record, approver) {
      return call_('chat.update', {
        channel: channel,
        ts: ts,
        text: '承認・送信完了: ' + record.subject,
        blocks: summaryBlocks_(record, ':white_check_mark: *承認・送信完了* (<@' + approver + '> による)')
      });
    },

    updateRejected: function (channel, ts, record, approver) {
      return call_('chat.update', {
        channel: channel,
        ts: ts,
        text: '却下: ' + record.subject,
        blocks: summaryBlocks_(record, ':x: *却下* (<@' + approver + '> による)')
      });
    },

    updateError: function (channel, ts, record, approver, err) {
      const blocks = summaryBlocks_(
        record,
        ':warning: *送信エラー* (<@' + approver + '> が承認しましたが送信に失敗)'
      );
      blocks.push({
        type: 'section',
        text: { type: 'mrkdwn', text: '```' + esc_(String(err && err.message || err)) + '```' }
      });
      return call_('chat.update', {
        channel: channel,
        ts: ts,
        text: '送信エラー: ' + record.subject,
        blocks: blocks
      });
    },

    postEphemeral: function (payload, message) {
      return call_('chat.postEphemeral', {
        channel: payload.channel.id,
        user: payload.user.id,
        text: message
      });
    }
  };
})();
