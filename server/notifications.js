import webpush from 'web-push';

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function truncatePreview(text, maxLen = 140) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function createNotificationService({ db }) {
  const vapid = db.getSetting('vapid');
  webpush.setVapidDetails('mailto:chat@example.com', vapid.publicKey, vapid.privateKey);

  function getVapidPublicKey() {
    return vapid.publicKey;
  }

  async function sendWebPush(payload) {
    const subs = db.listPushSubscriptions();
    if (subs.length === 0) {
      return { ok: true, sent: 0, removed: 0, failed: 0, total: 0 };
    }

    const body = JSON.stringify(payload);
    let sent = 0;
    let removed = 0;
    let failed = 0;
    const errors = [];

    await Promise.allSettled(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            body,
            { TTL: 86400, urgency: 'high' }
          );
          sent += 1;
        } catch (err) {
          const status = err?.statusCode;
          if (status === 404 || status === 410) {
            db.removePushSubscription(sub.endpoint);
            removed += 1;
          } else {
            failed += 1;
            errors.push(err?.message || `HTTP ${status || 'error'}`);
          }
        }
      })
    );

    return {
      ok: sent > 0 || failed === 0,
      sent,
      removed,
      failed,
      total: subs.length,
      errors: errors.slice(0, 3),
    };
  }

  async function sendNtfy(cfg, title, body) {
    const baseUrl = String(cfg.ntfyUrl || 'https://ntfy.sh').trim().replace(/\/+$/, '');
    const topic = String(cfg.ntfyTopic || '').trim();
    if (!topic) {
      return { ok: false, error: 'Не указан topic для ntfy' };
    }

    const headers = { 'Content-Type': 'application/json; charset=utf-8' };
    if (cfg.ntfyToken && String(cfg.ntfyToken).trim()) {
      headers.Authorization = `Bearer ${String(cfg.ntfyToken).trim()}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(baseUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topic,
          title: String(title || 'Новое сообщение'),
          message: String(body || ''),
          priority: 4,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, error: `ntfy HTTP ${res.status}: ${text.slice(0, 150)}` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: `ntfy: ${err.message}` };
    } finally {
      clearTimeout(timer);
    }
  }

  async function sendTelegram(cfg, title, body) {
    const token = String(cfg.telegramBotToken || '').trim();
    const chatId = String(cfg.telegramChatId || '').trim();
    if (!token || !chatId) {
      return { ok: false, error: 'Не указаны Bot Token или Chat ID для Telegram' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text();
        return { ok: false, error: `Telegram HTTP ${res.status}: ${text.slice(0, 150)}` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: `Telegram: ${err.message}` };
    } finally {
      clearTimeout(timer);
    }
  }

  async function notifyNewMessage(character, messageText) {
    const cfg = db.getAllPublicSettings().notifications;
    const hidePreview = Boolean(cfg.hidePreview);
    const title = hidePreview ? 'Приватный чат' : (character?.name || 'Новое сообщение');
    const body = hidePreview ? 'Новое сообщение' : truncatePreview(messageText);
    const payload = {
      title,
      body,
      tag: `chat-${character?.id || 'default'}`,
      url: `/?chat=${encodeURIComponent(character?.id || '')}`,
      timestamp: Date.now(),
    };

    const tasks = {};
    if (cfg.webPushEnabled) {
      tasks.webPush = sendWebPush(payload);
    }
    if (cfg.ntfyEnabled && cfg.ntfyTopic) {
      tasks.ntfy = sendNtfy(cfg, title, body);
    }
    if (cfg.telegramEnabled && cfg.telegramBotToken && cfg.telegramChatId) {
      tasks.telegram = sendTelegram(cfg, title, body);
    }

    const keys = Object.keys(tasks);
    const settled = await Promise.allSettled(keys.map((k) => tasks[k]));
    const results = {};
    keys.forEach((k, i) => {
      results[k] = settled[i].status === 'fulfilled'
        ? settled[i].value
        : { ok: false, error: settled[i].reason?.message || 'Ошибка отправки' };
    });
    return results;
  }

  async function sendTest(channel = 'all', overrideConfig = null) {
    const cfg = overrideConfig || db.getAllPublicSettings().notifications;
    const hidePreview = Boolean(cfg.hidePreview);
    const title = hidePreview ? 'Приватный чат' : 'Проверка уведомлений';
    const body = hidePreview ? 'Новое сообщение (текст скрыт)' : 'Привет! Связь работает отлично.';
    const results = {};

    if (channel === 'all' || channel === 'webPush') {
      results.webPush = await sendWebPush({
        title,
        body,
        tag: 'chat-test',
        url: '/',
        timestamp: Date.now(),
      });
    }
    if (channel === 'ntfy' || (channel === 'all' && cfg.ntfyEnabled && cfg.ntfyTopic)) {
      results.ntfy = await sendNtfy(cfg, title, body);
    }
    if (channel === 'telegram' || (channel === 'all' && cfg.telegramEnabled && cfg.telegramBotToken)) {
      results.telegram = await sendTelegram(cfg, title, body);
    }

    return results;
  }

  return {
    getVapidPublicKey,
    notifyNewMessage,
    sendWebPush,
    sendNtfy,
    sendTelegram,
    sendTest,
  };
}
