import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  DEFAULT_SPEECH_RULES,
  DEFAULT_SPEECH_RULES_EN,
  sanitizeAppearanceSettings,
  sanitizeHeartbeatSettings,
  sanitizeLlmSettings,
  sanitizeMemorySettings,
  sanitizeNotificationSettings,
} from './db.js';
import { APP_VERSION } from './cliConfig.js';
import { SESSION_COOKIE_NAME } from './security.js';

const MAX_ROOM_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_UPLOAD_EXTS = {
  'image/png': 'png',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
};

function safePathSegment(raw) {
  return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

export function createApiRouter({ db, security, llm, memory, caiImport, notifications, heartbeat, broadcast, uploadsDir = '' }) {
  const router = express.Router();
  const ROOM_CHANGES_TTL_MS = 10 * 60_000;
  const pendingRoomChanges = new Map();
  const activeGenerations = new Map();

  function registerGeneration(characterId) {
    const controller = new AbortController();
    let set = activeGenerations.get(characterId);
    if (!set) {
      set = new Set();
      activeGenerations.set(characterId, set);
    }
    set.add(controller);
    const cleanup = () => {
      const current = activeGenerations.get(characterId);
      if (!current) return;
      current.delete(controller);
      if (current.size === 0) activeGenerations.delete(characterId);
    };
    return { controller, cleanup };
  }

  function getActivePendingRoomChanges(characterId) {
    const entry = pendingRoomChanges.get(characterId);
    if (!entry) return [];
    if (Date.now() - entry.updatedAt > ROOM_CHANGES_TTL_MS) {
      pendingRoomChanges.delete(characterId);
      return [];
    }
    return entry.changes;
  }

  function recordPendingRoomChanges(characterId, newChanges) {
    if (!Array.isArray(newChanges) || newChanges.length === 0) return;
    const prev = getActivePendingRoomChanges(characterId);
    const merged = [...prev];
    for (const c of newChanges) {
      const clean = String(c || '').trim();
      if (!clean) continue;
      if (!merged.includes(clean)) {
        merged.push(clean);
      }
    }
    pendingRoomChanges.set(characterId, {
      changes: merged.slice(-12),
      updatedAt: Date.now(),
    });
  }

  router.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // --- Auth ---
  router.get('/auth/status', (req, res) => {
    res.json({
      pinRequired: security.pinEnabled,
      authenticated: security.isRequestAuthenticated(req),
    });
  });

  router.post('/auth/login', (req, res) => {
    if (!security.pinEnabled) {
      return res.json({ ok: true, authenticated: true });
    }
    const clientIp = req.socket?.remoteAddress || req.ip || '';
    const limit = security.checkRateLimit(clientIp);
    if (!limit.allowed) {
      return res.status(429).json({
        error: `Слишком много попыток. Повторите через ${limit.retryAfterSec} сек.`,
      });
    }

    const pin = req.body?.pin ?? '';
    if (!security.verifyPin(pin)) {
      security.recordFailedAttempt(clientIp);
      return res.status(401).json({ error: 'Неверный PIN-код' });
    }

    security.clearAttempts(clientIp);
    const token = security.createSessionToken();
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https'),
      maxAge: security.sessionTtlMs,
      path: '/',
    });
    return res.json({ ok: true, authenticated: true });
  });

  router.post('/auth/logout', (req, res) => {
    security.revokeRequestSession(req);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  // --- Onboarding (First-Run Language Selection) ---
  router.get('/onboarding/status', (_req, res) => {
    res.json({
      needsOnboarding: db.listCharacters().length === 0,
      language: db.getSetting('uiLanguage', null),
    });
  });

  router.post('/onboarding/complete', (req, res) => {
    const safeLang = req.body?.language === 'ru' ? 'ru' : 'en';
    const mode = req.body?.mode === 'custom' ? 'custom' : 'starter';

    if (mode === 'custom') {
      db.setSetting('uiLanguage', safeLang);
      db.setSetting('onboardingCompleted', true);
      return res.json({ ok: true, language: safeLang, character: null });
    }

    const result = db.initializeFirstRun(safeLang);
    broadcast({ type: 'characters_updated' });
    return res.status(201).json({ ok: true, ...result });
  });

  // --- Characters ---
  router.get('/characters', (_req, res) => {
    res.json({ characters: db.listCharacters() });
  });

  router.post('/characters', (req, res) => {
    const {
      name,
      userName,
      userGender,
      avatarColor,
      avatarUrl,
      statusText,
      persona,
      systemPrompt,
      pureMessengerMode,
      firstMessage,
      heartbeatEnabled,
      language,
    } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Укажите имя персонажа' });
    }
    const created = db.createCharacter({
      name,
      userName,
      userGender,
      avatarColor,
      avatarUrl,
      statusText,
      persona,
      systemPrompt,
      pureMessengerMode,
      firstMessage,
      heartbeatEnabled,
      language: language || db.getSetting('uiLanguage', 'en'),
    });
    broadcast({ type: 'characters_updated' });
    return res.status(201).json({ character: created });
  });

  router.put('/characters/:id', (req, res) => {
    const updated = db.updateCharacter(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    broadcast({ type: 'characters_updated' });
    return res.json({ character: updated });
  });

  router.get('/characters/:id/room', (req, res) => {
    const character = db.getCharacterById(req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    return res.json({ roomState: character.roomState });
  });

  router.put('/characters/:id/room', (req, res) => {
    const character = db.getCharacterById(req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const patch = req.body?.roomState && typeof req.body.roomState === 'object'
      ? req.body.roomState
      : (req.body || {});
    const roomState = db.updateCharacterRoom(character.id, patch);
    const charLang = typeof llm.detectCharacterLanguage === 'function'
      ? llm.detectCharacterLanguage(character)
      : (db.getSetting('uiLanguage', 'en') === 'ru' ? 'ru' : 'en');
    const changes = typeof llm.describeRoomDiff === 'function'
      ? llm.describeRoomDiff(character.roomState, roomState, charLang)
      : [];
    if (changes.length > 0) {
      recordPendingRoomChanges(character.id, changes);
    }
    broadcast({
      type: 'room_updated',
      characterId: character.id,
      roomState,
    });
    return res.json({ ok: true, roomState, changes });
  });

  router.post('/characters/:id/room/react', async (req, res) => {
    const character = db.getCharacterById(req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }

    const force = Boolean(req.body?.force);
    const bodyChanges = Array.isArray(req.body?.changes)
      ? req.body.changes.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 12)
      : [];
    const changes = bodyChanges.length > 0 ? bodyChanges : getActivePendingRoomChanges(character.id);
    pendingRoomChanges.delete(character.id);

    if (changes.length === 0) {
      return res.json({ ok: true, skipped: true });
    }

    // Never stack un-replied automatic room reactions into an assistant monologue
    if (!force) {
      const recentTail = db.getRecentMessages(character.id, 1);
      if (recentTail.length > 0 && recentTail[recentTail.length - 1].role === 'assistant') {
        recordPendingRoomChanges(character.id, changes);
        return res.json({ ok: true, skipped: true, reason: 'awaiting_user_reply' });
      }
    }

    const { llm: llmSettings, heartbeat: hb, memory: memSettings } = db.getCharacterSettings(character.id);
    const nextHeartbeatAt = character.heartbeatEnabled
      ? Date.now() + hb.defaultIntervalMinutes * 60_000
      : null;

    db.updateCharacterHeartbeatState(character.id, {
      consecutiveProactive: 0,
      nextHeartbeatAt,
    });

    broadcast({
      type: 'typing',
      characterId: character.id,
      isTyping: true,
    });

    const { controller, cleanup } = registerGeneration(character.id);
    try {
      const history = db.getRecentMessages(character.id, memSettings.shortTermCount || 36);
      const memoryContext = memory.buildContext(character.id, changes.join(' '));
      const replyText = await llm.generateRoomReaction(
        character,
        history,
        changes,
        llmSettings,
        memoryContext,
        controller.signal
      );
      const assistantMessage = db.addMessage({
        characterId: character.id,
        role: 'assistant',
        content: replyText,
        isProactive: false,
        createdAt: Date.now(),
        readAt: Date.now(),
      });

      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      broadcast({
        type: 'new_message',
        characterId: character.id,
        message: assistantMessage,
      });

      memory.maybeScheduleSummarization(character.id);
      return res.status(201).json({ ok: true, assistantMessage });
    } catch (err) {
      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      if (err?.aborted) {
        return res.json({ ok: true, aborted: true });
      }
      return res.status(502).json({ error: err.message });
    } finally {
      cleanup();
    }
  });

  router.post('/characters/:id/room/upload', (req, res) => {
    const character = db.getCharacterById(req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    if (!uploadsDir) {
      return res.status(500).json({ error: 'Upload storage is not configured' });
    }
    const kind = ['outfit', 'accessory', 'item', 'background'].includes(req.body?.kind)
      ? req.body.kind
      : 'item';
    const dataUrl = String(req.body?.dataUrl || '').trim();
    const match = dataUrl.match(/^data:(image\/(?:png|webp|jpeg|jpg|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      return res.status(400).json({ error: 'Supported formats: PNG, WebP, JPG, GIF' });
    }
    const mime = match[1].toLowerCase();
    const ext = ALLOWED_UPLOAD_EXTS[mime] || 'png';
    const base64Clean = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_ROOM_UPLOAD_BYTES) {
      return res.status(400).json({ error: 'Image size must be between 1 B and 5 MB' });
    }

    const safeChar = safePathSegment(character.id);
    const dir = path.join(uploadsDir, 'room', safeChar);
    fs.mkdirSync(dir, { recursive: true });
    const filename = `${kind}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(dir, filename), buffer);

    return res.status(201).json({
      ok: true,
      url: `/uploads/room/${safeChar}/${filename}`,
      size: buffer.length,
    });
  });

  router.delete('/characters/:id/room/upload', (req, res) => {
    const character = db.getCharacterById(req.params.id);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    if (!uploadsDir) {
      return res.json({ ok: true });
    }
    const url = String(req.body?.url || req.query?.url || '').trim();
    const safeChar = safePathSegment(character.id);
    const expectedPrefix = `/uploads/room/${safeChar}/`;
    if (!url.startsWith(expectedPrefix)) {
      return res.status(400).json({ error: 'Invalid upload URL' });
    }
    const filename = url.slice(expectedPrefix.length);
    if (!/^[a-zA-Z0-9_.-]+\.(png|jpe?g|webp|gif)$/i.test(filename)) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const charDir = path.resolve(uploadsDir, 'room', safeChar);
    const targetPath = path.resolve(charDir, filename);
    if (!targetPath.startsWith(charDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid path' });
    }
    if (fs.existsSync(targetPath)) {
      try { fs.unlinkSync(targetPath); } catch {}
    }
    return res.json({ ok: true });
  });

  router.delete('/characters/:id', (req, res) => {
    const characterId = req.params.id;
    const activeSet = activeGenerations.get(characterId);
    if (activeSet) {
      for (const ctrl of activeSet) {
        ctrl.abort();
      }
      activeGenerations.delete(characterId);
    }
    pendingRoomChanges.delete(characterId);

    const ok = db.deleteCharacter(characterId);
    if (!ok) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    if (uploadsDir) {
      const safeChar = safePathSegment(characterId);
      if (safeChar) {
        const charDir = path.resolve(uploadsDir, 'room', safeChar);
        const rootRoomDir = path.resolve(uploadsDir, 'room');
        if (charDir.startsWith(rootRoomDir + path.sep) && fs.existsSync(charDir)) {
          try { fs.rmSync(charDir, { recursive: true, force: true }); } catch {}
        }
      }
    }
    broadcast({ type: 'characters_updated' });
    return res.json({ ok: true });
  });

  // --- Branch / Clone Chat ---
  router.post('/chats/:characterId/branch', (req, res) => {
    const messageId = Number(req.body?.messageId);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return res.status(400).json({ error: 'Некорректный ID сообщения' });
    }
    const result = db.branchChatFromMessage(req.params.characterId, messageId);
    if (!result) {
      return res.status(404).json({ error: 'Чат или сообщение не найдены' });
    }
    broadcast({ type: 'characters_updated' });
    return res.status(201).json({ ok: true, ...result });
  });

  // --- Messages ---
  router.get('/chats/:characterId/messages', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Чат не найден' });
    }
    const limit = Number(req.query.limit) || 500;
    const messages = db.getMessages(character.id, limit);
    if (req.query.markRead !== 'false') {
      db.markMessagesRead(character.id);
    }
    return res.json({ messages, memorySummarizing: memory.isInFlight(character.id) });
  });

  router.post('/chats/:characterId/messages', async (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Чат не найден' });
    }
    const content = String(req.body?.content ?? '').trim();
    const rawImage = String(req.body?.imageUrl ?? '').trim();
    const imageUrl =
      rawImage && /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(rawImage)
        ? rawImage
        : '';

    if (rawImage && !imageUrl) {
      return res.status(400).json({ error: 'Неподдерживаемый формат изображения' });
    }
    if (imageUrl && imageUrl.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Изображение слишком большое' });
    }
    if (!content && !imageUrl) {
      return res.status(400).json({ error: 'Сообщение не может быть пустым' });
    }

    const userMessage = db.addMessage({
      characterId: character.id,
      role: 'user',
      content,
      imageUrl,
      isProactive: false,
      createdAt: Date.now(),
      readAt: Date.now(),
    });

    const { llm: llmSettings, heartbeat: hb, memory: memSettings } = db.getCharacterSettings(character.id);
    const nextHeartbeatAt = character.heartbeatEnabled
      ? Date.now() + hb.defaultIntervalMinutes * 60_000
      : null;

    db.updateCharacterHeartbeatState(character.id, {
      consecutiveProactive: 0,
      nextHeartbeatAt,
    });

    broadcast({
      type: 'new_message',
      characterId: character.id,
      message: userMessage,
    });
    broadcast({
      type: 'typing',
      characterId: character.id,
      isTyping: true,
    });

    const { controller, cleanup } = registerGeneration(character.id);
    try {
      const history = db.getRecentMessages(character.id, memSettings.shortTermCount || 24);
      const memoryContext = memory.buildContext(character.id, content);
      const recentRoomChanges = getActivePendingRoomChanges(character.id);
      const extraLines = [];
      if (recentRoomChanges.length > 0) {
        extraLines.push(
          `Только что ${character.userName || 'собеседник'} изменил кое-что в твоей комнате: ${recentRoomChanges.join('; ')}. Можешь естественно отреагировать на это, если уместно.`
        );
        pendingRoomChanges.delete(character.id);
      }
      const replyText = await llm.generateChatReply(
        character,
        history,
        llmSettings,
        memoryContext,
        extraLines,
        controller.signal
      );
      const assistantMessage = db.addMessage({
        characterId: character.id,
        role: 'assistant',
        content: replyText,
        isProactive: false,
        createdAt: Date.now(),
        readAt: Date.now(),
      });

      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      broadcast({
        type: 'new_message',
        characterId: character.id,
        message: assistantMessage,
      });

      // Async background summarization (never blocks response)
      memory.maybeScheduleSummarization(character.id);

      return res.status(201).json({
        userMessage,
        assistantMessage,
      });
    } catch (err) {
      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      if (err?.aborted) {
        return res.json({ ok: true, aborted: true, userMessage });
      }
      return res.status(502).json({
        error: err.message,
        userMessage,
      });
    } finally {
      cleanup();
    }
  });

  router.post('/chats/:characterId/continue', async (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Чат не найден' });
    }

    const { llm: llmSettings, heartbeat: hb, memory: memSettings } = db.getCharacterSettings(character.id);
    const nextHeartbeatAt = character.heartbeatEnabled
      ? Date.now() + hb.defaultIntervalMinutes * 60_000
      : null;

    db.updateCharacterHeartbeatState(character.id, {
      consecutiveProactive: 0,
      nextHeartbeatAt,
    });

    broadcast({
      type: 'typing',
      characterId: character.id,
      isTyping: true,
    });

    const { controller, cleanup } = registerGeneration(character.id);
    try {
      const history = db.getRecentMessages(character.id, memSettings.shortTermCount || 36);
      const lastMsg = history.length > 0 ? history[history.length - 1] : null;
      const memoryContext = memory.buildContext(character.id, lastMsg?.content || '');
      const replyText = await llm.generateContinuation(
        character,
        history,
        llmSettings,
        memoryContext,
        controller.signal
      );
      const assistantMessage = db.addMessage({
        characterId: character.id,
        role: 'assistant',
        content: replyText,
        isProactive: false,
        createdAt: Date.now(),
        readAt: Date.now(),
      });

      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      broadcast({
        type: 'new_message',
        characterId: character.id,
        message: assistantMessage,
      });

      memory.maybeScheduleSummarization(character.id);
      return res.status(201).json({ assistantMessage });
    } catch (err) {
      broadcast({
        type: 'typing',
        characterId: character.id,
        isTyping: false,
      });
      if (err?.aborted) {
        return res.json({ ok: true, aborted: true });
      }
      return res.status(502).json({ error: err.message });
    } finally {
      cleanup();
    }
  });

  router.post('/chats/:characterId/stop', (req, res) => {
    const characterId = req.params.characterId;
    const set = activeGenerations.get(characterId);
    let stopped = 0;
    if (set) {
      for (const ctrl of set) {
        ctrl.abort();
        stopped += 1;
      }
      activeGenerations.delete(characterId);
    }
    broadcast({
      type: 'typing',
      characterId,
      isTyping: false,
    });
    if (typeof llm.abortKoboldGeneration === 'function') {
      llm.abortKoboldGeneration(db.getAllPublicSettings().llm).catch(() => {});
    }
    return res.json({ ok: true, stopped });
  });

  router.delete('/chats/:characterId/messages', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Чат не найден' });
    }
    const deleted = db.clearMessages(character.id);
    broadcast({ type: 'chat_cleared', characterId: character.id });
    return res.json({ ok: true, deleted });
  });

  router.delete('/chats/:characterId/messages/:messageId', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Чат не найден' });
    }
    const fromHere = String(req.query.fromHere || '').toLowerCase() === 'true';
    const { deletedIds, lastMessage } = db.deleteMessage(
      character.id,
      req.params.messageId,
      { fromHere }
    );
    if (deletedIds.length === 0) {
      return res.status(404).json({ error: 'Сообщение не найдено' });
    }
    broadcast({
      type: 'messages_deleted',
      characterId: character.id,
      deletedIds,
      lastMessage,
    });
    return res.json({ ok: true, deletedIds, lastMessage });
  });

  // --- Long-Term Memory ---
  router.get('/memory/:characterId', (req, res) => {
    const overview = memory.getMemoryOverview(req.params.characterId);
    if (!overview) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    return res.json(overview);
  });

  router.post('/memory/:characterId/summarize', async (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const force = req.body?.force !== false;
    const result = await memory.summarizeNow(character.id, { force });
    return res.status(result.ok || result.skipped ? 200 : 502).json(result);
  });

  router.post('/memory/:characterId/bootstrap', async (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const result = await memory.bootstrapMemory(character.id, req.body?.notes || '');
    return res.status(result.ok ? 200 : 502).json(result);
  });

  router.get('/memory/:characterId/search', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const q = String(req.query.q || '').trim();
    const limit = Number(req.query.limit) || 10;
    const summaries = q ? db.searchMemorySummariesFts(character.id, q, [], limit) : [];
    return res.json({ query: q, summaries });
  });

  router.post('/memory/:characterId/facts', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    try {
      const fact = db.addMemoryFact(character.id, req.body || {});
      broadcast({ type: 'memory_updated', characterId: character.id });
      return res.status(201).json({ fact });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.put('/memory/:characterId/facts/:factId', (req, res) => {
    const updated = db.updateMemoryFact(req.params.characterId, req.params.factId, req.body || {});
    if (!updated) {
      return res.status(404).json({ error: 'Факт не найден' });
    }
    broadcast({ type: 'memory_updated', characterId: req.params.characterId });
    return res.json({ fact: updated });
  });

  router.delete('/memory/:characterId/facts/:factId', (req, res) => {
    const ok = db.deleteMemoryFact(req.params.characterId, req.params.factId);
    if (!ok) {
      return res.status(404).json({ error: 'Факт не найден' });
    }
    broadcast({ type: 'memory_updated', characterId: req.params.characterId });
    return res.json({ ok: true });
  });

  router.post('/memory/:characterId/summaries', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    try {
      const now = Date.now();
      const summary = db.addMemorySummary(character.id, {
        text: req.body?.text,
        periodStart: req.body?.periodStart || now,
        periodEnd: req.body?.periodEnd || now,
      });
      broadcast({ type: 'memory_updated', characterId: character.id });
      return res.status(201).json({ summary });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.put('/memory/:characterId/summaries/:summaryId', (req, res) => {
    try {
      const updated = db.updateMemorySummary(
        req.params.characterId,
        req.params.summaryId,
        req.body || {}
      );
      if (!updated) {
        return res.status(404).json({ error: 'Выжимка не найдена' });
      }
      broadcast({ type: 'memory_updated', characterId: req.params.characterId });
      return res.json({ summary: updated });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.delete('/memory/:characterId/summaries/:summaryId', (req, res) => {
    const ok = db.deleteMemorySummary(req.params.characterId, req.params.summaryId);
    if (!ok) {
      return res.status(404).json({ error: 'Выжимка не найдена' });
    }
    broadcast({ type: 'memory_updated', characterId: req.params.characterId });
    return res.json({ ok: true });
  });

  router.post('/memory/:characterId/analyze-duplicates', async (req, res) => {
    const result = await memory.analyzeDuplicates(req.params.characterId);
    if (!result) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    return res.json(result);
  });

  router.post('/memory/:characterId/delete-batch', (req, res) => {
    const character = db.getCharacterById(req.params.characterId);
    if (!character) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const factIds = Array.isArray(req.body?.factIds) ? req.body.factIds : [];
    const summaryIds = Array.isArray(req.body?.summaryIds) ? req.body.summaryIds : [];
    const { deletedFacts, deletedSummaries } = db.deleteMemoryItemsBatch(
      character.id,
      factIds,
      summaryIds
    );
    broadcast({ type: 'memory_updated', characterId: character.id });
    return res.json({ ok: true, deletedFacts, deletedSummaries });
  });

  // --- Settings ---
  router.get('/defaults/speech-rules', (_req, res) => {
    res.json({
      speechRules: DEFAULT_SPEECH_RULES,
      speechRulesEn: DEFAULT_SPEECH_RULES_EN,
      appVersion: APP_VERSION,
    });
  });

  router.get('/settings', (req, res) => {
    const characterId = String(req.query.characterId || '').trim();
    const effective =
      characterId && db.getCharacterById(characterId)
        ? db.getCharacterSettings(characterId)
        : db.getAllPublicSettings();
    res.json({
      ...effective,
      ...(characterId ? { characterId } : {}),
      defaultSpeechRules: DEFAULT_SPEECH_RULES,
      defaultSpeechRulesEn: DEFAULT_SPEECH_RULES_EN,
      appVersion: APP_VERSION,
      pushSubscriptionsCount: db.countPushSubscriptions(),
    });
  });

  router.put('/settings', (req, res) => {
    const currentGlobal = db.getAllPublicSettings();
    const body = req.body || {};
    const characterId = String(body.characterId || '').trim();
    const hasChar = Boolean(characterId && db.getCharacterById(characterId));

    if (body.uiLanguage === 'en' || body.uiLanguage === 'ru') {
      db.setSetting('uiLanguage', body.uiLanguage);
    }

    if (body.notifications && typeof body.notifications === 'object') {
      db.setSetting(
        'notifications',
        sanitizeNotificationSettings(body.notifications, currentGlobal.notifications)
      );
    }

    if (hasChar) {
      const updated = db.updateCharacterSettings(characterId, body);
      if (body.heartbeat && typeof body.heartbeat === 'object') {
        heartbeat.rescheduleAll();
      }
      if (body.appearance && typeof body.appearance === 'object' && updated?.appearance) {
        broadcast({ type: 'settings_updated', characterId, appearance: updated.appearance });
      }
      return res.json({
        ...updated,
        characterId,
        pushSubscriptionsCount: db.countPushSubscriptions(),
      });
    }

    if (body.llm && typeof body.llm === 'object') {
      db.setSetting('llm', sanitizeLlmSettings(body.llm, currentGlobal.llm));
    }
    if (body.memory && typeof body.memory === 'object') {
      db.setSetting('memory', sanitizeMemorySettings(body.memory, currentGlobal.memory));
    }
    if (body.heartbeat && typeof body.heartbeat === 'object') {
      db.setSetting('heartbeat', sanitizeHeartbeatSettings(body.heartbeat, currentGlobal.heartbeat));
      heartbeat.rescheduleAll();
    }
    if (body.appearance && typeof body.appearance === 'object') {
      const savedAppearance = sanitizeAppearanceSettings(body.appearance, currentGlobal.appearance);
      db.setSetting('appearance', savedAppearance);
      broadcast({ type: 'settings_updated', appearance: savedAppearance });
    }

    return res.json({
      ...db.getAllPublicSettings(),
      pushSubscriptionsCount: db.countPushSubscriptions(),
    });
  });

  // --- LLM ---
  router.post('/llm/models', async (req, res) => {
    try {
      const current = db.getAllPublicSettings().llm;
      const cfg = sanitizeLlmSettings(req.body || {}, current);
      const models = await llm.fetchModels(cfg);
      return res.json({ models });
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }
  });

  router.post('/llm/test', async (req, res) => {
    try {
      const current = db.getAllPublicSettings().llm;
      const cfg = sanitizeLlmSettings(req.body || {}, current);
      const result = await llm.testLlmConnection(cfg);
      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        ok: false,
        serverOnline: Boolean(err.serverOnline),
        models: err.models || [],
        error: err.message,
      });
    }
  });

  // --- Heartbeat ---
  router.get('/heartbeat/status', (req, res) => {
    const characterId = String(req.query.characterId || '').trim() || null;
    res.json(heartbeat.getStatus(characterId));
  });

  router.post('/heartbeat/trigger', async (req, res) => {
    const characterId = req.body?.characterId || null;
    const force = req.body?.force !== false;
    const forceSend = Boolean(req.body?.forceSend);
    const result = await heartbeat.triggerNow(characterId, force, forceSend);
    res.json(result);
  });

  // --- Push & Notifications ---
  router.get('/push/vapid-public-key', (_req, res) => {
    res.json({
      publicKey: notifications.getVapidPublicKey(),
      subscriptionsCount: db.countPushSubscriptions(),
    });
  });

  router.post('/push/subscribe', (req, res) => {
    const sub = req.body?.subscription || req.body;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
      return res.status(400).json({ error: 'Некорректная подписка Web Push' });
    }
    db.savePushSubscription({
      endpoint: sub.endpoint,
      keys: sub.keys,
      userAgent: req.headers['user-agent'] || '',
    });
    return res.json({ ok: true, subscriptionsCount: db.countPushSubscriptions() });
  });

  router.post('/push/unsubscribe', (req, res) => {
    const endpoint = req.body?.endpoint;
    if (endpoint) {
      db.removePushSubscription(endpoint);
    }
    return res.json({ ok: true, subscriptionsCount: db.countPushSubscriptions() });
  });

  router.post('/push/test', async (req, res) => {
    const channel = req.body?.channel || 'all';
    const override = req.body?.notifications
      ? sanitizeNotificationSettings(req.body.notifications, db.getAllPublicSettings().notifications)
      : null;
    const results = await notifications.sendTest(channel, override);
    return res.json({ results });
  });

  // --- Export / Import ---
  router.get('/export', (req, res) => {
    const characterId = req.query.characterId ? String(req.query.characterId) : null;
    const data = db.exportData(characterId);
    if (!data) {
      return res.status(404).json({ error: 'Персонаж не найден' });
    }
    const filename = characterId ? `chat-${characterId}.json` : 'chat-backup.json';
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send(JSON.stringify(data, null, 2));
  });

  router.post('/import', (req, res) => {
    try {
      const result = db.importData(req.body);
      heartbeat.rescheduleAll();
      broadcast({ type: 'characters_updated' });
      return res.json({ ok: true, imported: result });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  // --- Character.AI Import ---
  router.post('/import/character-ai', (req, res) => {
    try {
      const body = req.body || {};
      const payload = body.data || body;
      const result = caiImport.startImport({
        payload,
        targetCharacterId: body.targetCharacterId || null,
        overrideName: body.overrideName || '',
        overrideUserName: body.overrideUserName || '',
        overrideAvatarUrl: body.overrideAvatarUrl || '',
        chunkSize: 20,
        liveCount: 20,
      });
      return res.status(202).json({ ok: true, ...result });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  });

  router.get('/import/character-ai/status', (req, res) => {
    const jobId = req.query.jobId ? String(req.query.jobId) : '';
    if (jobId) {
      const job = caiImport.getJob(jobId);
      if (!job) return res.status(404).json({ error: 'Задача импорта не найдена' });
      return res.json({ job });
    }
    return res.json({ jobs: caiImport.listJobs() });
  });

  return router;
}
