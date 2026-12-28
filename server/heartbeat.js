import { formatElapsedRussian, formatRussianTimestamp } from './llm.js';

function parseTimeToMinutes(str, fallback = 0) {
  const match = String(str || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function isInQuietHours(timestamp, quietStart, quietEnd) {
  const d = new Date(timestamp);
  const current = d.getHours() * 60 + d.getMinutes();
  const start = parseTimeToMinutes(quietStart, 0);
  const end = parseTimeToMinutes(quietEnd, 480);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight window, e.g. 23:00 - 08:00
  return current >= start || current < end;
}

export function nextQuietHoursEnd(timestamp, quietStart, quietEnd) {
  const d = new Date(timestamp);
  const endMin = parseTimeToMinutes(quietEnd, 480);
  const endH = Math.floor(endMin / 60);
  const endM = endMin % 60;

  const target = new Date(d);
  target.setHours(endH, endM, 0, 0);
  if (target.getTime() <= timestamp) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime() + 60_000 + Math.floor(Math.random() * 60_000);
}

export function createHeartbeatManager({ db, llm, memory, notifications, broadcast }) {
  let timer = null;
  let running = false;
  const inFlight = new Set();

  function initScheduleOnStartup() {
    const now = Date.now();
    const characters = db.listCharacters();
    for (const c of characters) {
      if (!c.heartbeatEnabled) continue;
      const hb = db.getCharacterSettings(c.id).heartbeat;
      if (!c.nextHeartbeatAt) {
        db.updateCharacterHeartbeatState(c.id, {
          nextHeartbeatAt: now + hb.defaultIntervalMinutes * 60_000,
        });
      } else if (c.nextHeartbeatAt < now) {
        db.updateCharacterHeartbeatState(c.id, {
          nextHeartbeatAt: now + 60_000,
        });
      }
    }
  }

  function rescheduleAll() {
    const now = Date.now();
    const characters = db.listCharacters();
    for (const c of characters) {
      if (!c.heartbeatEnabled) {
        db.updateCharacterHeartbeatState(c.id, { nextHeartbeatAt: null });
        continue;
      }
      const hb = db.getCharacterSettings(c.id).heartbeat;
      const maxAllowed = now + hb.maxIntervalMinutes * 60_000;
      if (!c.nextHeartbeatAt || c.nextHeartbeatAt > maxAllowed) {
        db.updateCharacterHeartbeatState(c.id, {
          nextHeartbeatAt: now + hb.defaultIntervalMinutes * 60_000,
        });
      }
    }
  }

  async function checkCharacter(characterId, { force = false, forceSend = false } = {}) {
    if (inFlight.has(characterId)) {
      return { ok: false, skipped: true, reason: 'Проверка уже выполняется' };
    }

    const character = db.getCharacterById(characterId);
    if (!character) {
      return { ok: false, skipped: true, reason: 'Персонаж не найден' };
    }

    const { llm: llmSettings, heartbeat: hb, memory: memSettings } = db.getCharacterSettings(character.id);
    const now = Date.now();

    if (!force && !hb.enabled) {
      return { ok: true, skipped: true, reason: 'Пульс выключен глобально' };
    }
    if (!force && !character.heartbeatEnabled) {
      return { ok: true, skipped: true, reason: 'Пульс выключен для персонажа' };
    }

    if (!force && hb.quietHoursEnabled && isInQuietHours(now, hb.quietStart, hb.quietEnd)) {
      const deferTo = nextQuietHoursEnd(now, hb.quietStart, hb.quietEnd);
      db.updateCharacterHeartbeatState(character.id, {
        nextHeartbeatAt: deferTo,
        lastHeartbeatStatus: 'QUIET_HOURS',
        lastHeartbeatAt: now,
      });
      return { ok: true, skipped: true, reason: 'Тихие часы', nextHeartbeatAt: deferTo };
    }

    if (!force && character.consecutiveProactive >= hb.maxConsecutiveUnanswered) {
      const deferTo = now + hb.defaultIntervalMinutes * 60_000;
      db.updateCharacterHeartbeatState(character.id, {
        nextHeartbeatAt: deferTo,
        lastHeartbeatStatus: 'SPAM_LIMIT',
        lastHeartbeatAt: now,
      });
      return { ok: true, skipped: true, reason: 'Достигнут лимит сообщений без ответа', nextHeartbeatAt: deferTo };
    }

    inFlight.add(characterId);
    try {
      const windowSize = Math.min(hb.contextMessagesCount, memSettings.shortTermCount || 24);
      const recent = db.getRecentMessages(character.id, windowSize);
      const lastMsg = recent.length > 0 ? recent[recent.length - 1] : null;
      const lastUserMsg = [...recent].reverse().find((m) => m.role === 'user') || lastMsg;
      const elapsedMs = lastMsg ? now - lastMsg.createdAt : 0;
      const nowInfo = formatRussianTimestamp(now);

      const memoryContext = memory
        ? memory.buildContext(character.id, lastUserMsg?.content || '')
        : {};

      const timeContext = {
        nowFormatted: nowInfo.full,
        elapsedText: lastMsg ? formatElapsedRussian(elapsedMs) : 'сообщений ещё не было',
        lastSender: lastMsg
          ? lastMsg.role === 'assistant'
            ? character.name
            : 'Собеседник'
          : 'никто',
        consecutiveProactive: character.consecutiveProactive,
        maxConsecutive: hb.maxConsecutiveUnanswered,
      };

      const decision = await llm.runHeartbeatDecision(
        character,
        recent,
        timeContext,
        llmSettings,
        hb,
        memoryContext,
        { forceSend }
      );

      const nextHeartbeatAt = Date.now() + decision.nextCheckMinutes * 60_000;

      if (decision.action === 'SEND' && decision.message) {
        const message = db.addMessage({
          characterId: character.id,
          role: 'assistant',
          content: decision.message,
          isProactive: true,
          createdAt: Date.now(),
          readAt: null,
        });

        db.updateCharacterHeartbeatState(character.id, {
          nextHeartbeatAt,
          consecutiveProactive: character.consecutiveProactive + 1,
          lastHeartbeatStatus: 'SEND',
          lastHeartbeatAt: Date.now(),
        });

        broadcast({
          type: 'new_message',
          characterId: character.id,
          message,
        });

        if (memory) {
          memory.maybeScheduleSummarization(character.id);
        }

        const pushResults = await notifications.notifyNewMessage(character, message.content);
        console.log(
          `[Пульс] ${character.name}: SEND (след. проверка через ${decision.nextCheckMinutes} мин.)`
        );

        return {
          ok: true,
          action: 'SEND',
          nextCheckMinutes: decision.nextCheckMinutes,
          nextHeartbeatAt,
          message,
          pushResults,
        };
      }

      db.updateCharacterHeartbeatState(character.id, {
        nextHeartbeatAt,
        lastHeartbeatStatus: decision.rawValid ? 'WAIT' : 'WAIT_INVALID_JSON',
        lastHeartbeatAt: Date.now(),
      });

      console.log(
        `[Пульс] ${character.name}: WAIT (след. проверка через ${decision.nextCheckMinutes} мин.)`
      );

      return {
        ok: true,
        action: 'WAIT',
        nextCheckMinutes: decision.nextCheckMinutes,
        nextHeartbeatAt,
      };
    } catch (err) {
      const retryMin = Math.max(5, hb.defaultIntervalMinutes);
      const nextHeartbeatAt = Date.now() + retryMin * 60_000;
      db.updateCharacterHeartbeatState(character.id, {
        nextHeartbeatAt,
        lastHeartbeatStatus: `ERROR: ${err.message}`.slice(0, 180),
        lastHeartbeatAt: Date.now(),
      });
      console.warn(`[Пульс] Ошибка для ${character.name}: ${err.message}`);
      return {
        ok: false,
        error: err.message,
        nextHeartbeatAt,
      };
    } finally {
      inFlight.delete(characterId);
    }
  }

  async function tick() {
    if (!running) return;

    const now = Date.now();
    const characters = db.listCharacters();
    for (const c of characters) {
      if (!c.heartbeatEnabled) continue;
      if (inFlight.has(c.id)) continue;
      const hb = db.getCharacterSettings(c.id).heartbeat;
      if (!hb.enabled) continue;
      if (c.nextHeartbeatAt && c.nextHeartbeatAt <= now) {
        await checkCharacter(c.id, { force: false });
      }
    }
  }

  function start() {
    if (running) return;
    running = true;
    initScheduleOnStartup();
    timer = setInterval(() => {
      tick().catch((err) => console.error('[Пульс] Сбой цикла:', err));
    }, 15_000);
    if (typeof timer.unref === 'function') timer.unref();
    console.log('[Пульс] Фоновый планировщик запущен (интервал опроса 15 сек.).');
  }

  function stop() {
    running = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function getStatus(characterId = null) {
    const hb = characterId
      ? db.getCharacterSettings(characterId).heartbeat
      : db.getAllPublicSettings().heartbeat;
    const characters = db.listCharacters().map((c) => ({
      id: c.id,
      name: c.name,
      heartbeatEnabled: c.heartbeatEnabled,
      nextHeartbeatAt: c.nextHeartbeatAt,
      consecutiveProactive: c.consecutiveProactive,
      lastHeartbeatStatus: c.lastHeartbeatStatus,
      lastHeartbeatAt: c.lastHeartbeatAt,
      inFlight: inFlight.has(c.id),
    }));
    return {
      running,
      globalEnabled: hb.enabled,
      inQuietHours: hb.quietHoursEnabled ? isInQuietHours(Date.now(), hb.quietStart, hb.quietEnd) : false,
      quietStart: hb.quietStart,
      quietEnd: hb.quietEnd,
      maxConsecutiveUnanswered: hb.maxConsecutiveUnanswered,
      characters,
    };
  }

  async function triggerNow(characterId = null, force = true, forceSend = false) {
    if (characterId) {
      return checkCharacter(characterId, { force, forceSend });
    }
    const characters = db.listCharacters();
    const results = [];
    for (const c of characters) {
      results.push({
        characterId: c.id,
        name: c.name,
        ...(await checkCharacter(c.id, { force, forceSend })),
      });
    }
    return { results };
  }

  return {
    start,
    stop,
    tick,
    checkCharacter,
    triggerNow,
    rescheduleAll,
    getStatus,
    isInFlight: (id) => inFlight.has(id),
  };
}
