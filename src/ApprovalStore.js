const ApprovalStore_ = (function () {
  const SHEET_NAME = 'approvals';
  const HEADERS = [
    'id', 'createdAt', 'status',
    'to', 'cc', 'bcc', 'subject', 'body', 'isHtml',
    'requester', 'slackChannel', 'slackTs',
    'approverId', 'decidedAt', 'error'
  ];

  function spreadsheet_() {
    const props = PropertiesService.getScriptProperties();
    const id = props.getProperty('APPROVAL_SHEET_ID');
    if (id) return SpreadsheetApp.openById(id);
    const ss = SpreadsheetApp.create('Slack Approval Log');
    props.setProperty('APPROVAL_SHEET_ID', ss.getId());
    return ss;
  }

  function sheet_() {
    const ss = spreadsheet_();
    let sh = ss.getSheetByName(SHEET_NAME);
    if (!sh) {
      sh = ss.insertSheet(SHEET_NAME);
      sh.appendRow(HEADERS);
      sh.setFrozenRows(1);
    }
    return sh;
  }

  function recordToRow_(r) {
    return HEADERS.map(function (h) {
      return r[h] === undefined || r[h] === null ? '' : r[h];
    });
  }

  function rowToRecord_(row) {
    const r = {};
    HEADERS.forEach(function (h, i) { r[h] = row[i]; });
    return r;
  }

  return {
    create: function (record) {
      sheet_().appendRow(recordToRow_(record));
    },

    findById: function (id) {
      const sh = sheet_();
      const values = sh.getDataRange().getValues();
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(id)) {
          const r = rowToRecord_(values[i]);
          r._row = i + 1;
          return r;
        }
      }
      return null;
    },

    update: function (id, patch) {
      const sh = sheet_();
      const values = sh.getDataRange().getValues();
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][0]) === String(id)) {
          const r = rowToRecord_(values[i]);
          Object.keys(patch).forEach(function (k) { r[k] = patch[k]; });
          sh.getRange(i + 1, 1, 1, HEADERS.length).setValues([recordToRow_(r)]);
          return r;
        }
      }
      throw new Error('Approval not found: ' + id);
    }
  };
})();
