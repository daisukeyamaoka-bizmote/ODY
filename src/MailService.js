const MailService_ = (function () {
  return {
    send: function (record) {
      const options = {};
      if (record.cc) options.cc = record.cc;
      if (record.bcc) options.bcc = record.bcc;

      const senderName = PropertiesService.getScriptProperties().getProperty('SENDER_NAME');
      if (senderName) options.name = senderName;

      const replyTo = PropertiesService.getScriptProperties().getProperty('REPLY_TO');
      if (replyTo) options.replyTo = replyTo;

      const isHtml = String(record.isHtml) === 'true';
      if (isHtml) {
        options.htmlBody = record.body;
        MailApp.sendEmail(record.to, record.subject, htmlToPlain_(record.body), options);
      } else {
        MailApp.sendEmail(record.to, record.subject, record.body, options);
      }
    }
  };

  function htmlToPlain_(html) {
    return String(html)
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }
})();
