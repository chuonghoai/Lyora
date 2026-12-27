function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function doPost(e) {
  try {
    var expectedSecret = PropertiesService
      .getScriptProperties()
      .getProperty('MAIL_SECRET');

    if (!expectedSecret) {
      return jsonResponse({
        ok: false,
        error: 'SCRIPT_SECRET_NOT_CONFIGURED',
      });
    }

    var rawBody = e && e.postData && e.postData.contents
      ? e.postData.contents
      : '';
    if (!rawBody) {
      return jsonResponse({ ok: false, error: 'EMPTY_BODY' });
    }

    var body = JSON.parse(rawBody);
    if (!safeEqual(String(body.secret || ''), expectedSecret)) {
      return jsonResponse({ ok: false, error: 'UNAUTHORIZED' });
    }

    // Health check từ backend (không gửi email thật)
    if (body.action === 'ping') {
      return jsonResponse({
        ok: true,
        mode: 'ping',
        remainingQuota: MailApp.getRemainingDailyQuota(),
      });
    }

    var to = String(body.to || '').trim();
    var subject = String(body.subject || '').trim();
    var html = String(body.html || '');
    var text = String(body.text || 'Vui lòng mở email bằng trình duyệt hỗ trợ HTML để xem mã OTP.');
    var senderName = String(body.senderName || 'Lyora').trim().slice(0, 80);

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return jsonResponse({ ok: false, error: 'INVALID_RECIPIENT' });
    }
    if (!subject || (!html && !text)) {
      return jsonResponse({ ok: false, error: 'INVALID_PAYLOAD' });
    }

    var remaining = MailApp.getRemainingDailyQuota();
    if (remaining <= 0) {
      return jsonResponse({
        ok: false,
        error: 'QUOTA_EXCEEDED',
        remainingQuota: 0,
      });
    }

    MailApp.sendEmail({
      to: to,
      subject: subject,
      body: text,
      htmlBody: html || undefined,
      name: senderName || 'Lyora',
    });

    return jsonResponse({
      ok: true,
      mode: 'send',
      remainingQuota: MailApp.getRemainingDailyQuota(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: 'SEND_FAILED',
      message: err && err.message ? String(err.message).slice(0, 200) : 'Unknown error',
    });
  }
}
