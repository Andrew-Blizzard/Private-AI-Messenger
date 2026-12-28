import crypto from 'node:crypto';
import { DEFAULT_SPEECH_RULES } from './db.js';
import { isDuplicateFact } from './memory.js';

function sanitizeAvatarUri(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(raw)) return raw;
  if (/^https?:\/\//i.test(raw)) return raw;
  return '';
}

function normalizeRole(role) {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'bot' || r === 'assistant' || r === 'character' || r === 'ai' || r === 'model') {
    return 'assistant';
  }
  if (r === 'user' || r === 'human') {
    return 'user';
  }
  return null;
}

export function normalizeCaiPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Некорректный JSON-файл Character.AI');
  }

  const rawMessages = Array.isArray(payload.messages) ? payload.messages : null;
  if (!rawMessages) {
    throw new Error('В JSON отсутствует массив messages');
  }

  const charName = String(payload.character?.name || 'Персонаж').trim().slice(0, 60) || 'Персонаж';
  const charDescription = String(payload.character?.description || '').trim();
  const charAvatar = sanitizeAvatarUri(payload.character?.avatar);
  const userName = String(payload.persona?.name || '').trim().slice(0, 60);

  const validMessages = [];
  let filteredMessages = 0;

  for (const item of rawMessages) {
    if (!item || typeof item !== 'object') {
      filteredMessages += 1;
      continue;
    }
    const role = normalizeRole(item.role);
    const textRaw = typeof item.text === 'string' ? item.text : typeof item.content === 'string' ? item.content : '';
    const text = textRaw.trim();
    if (!role || !text) {
      filteredMessages += 1;
      continue;
    }
    validMessages.push({
      role,
      content: text,
      senderName: String(item.name || '').trim(),
      isProactive: false,
    });
  }

  if (validMessages.length === 0) {
    throw new Error('После фильтрации не осталось ни одного валидного сообщения');
  }

  return {
    charName,
    charDescription,
    charAvatar,
    userName,
    totalRawMessages: rawMessages.length,
    filteredMessages,
    validMessages,
  };
}

function splitIntoChunks(items, chunkSize) {
  const out = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    out.push(items.slice(i, i + chunkSize));
  }
  return out;
}

function cloneJob(job) {
  return {
    ...job,
    errors: [...job.errors],
  };
}

export function createCaiImportService({ db, memory, broadcast }) {
  const jobs = new Map();
  const MAX_JOBS = 20;

  function pruneOldJobs() {
    while (jobs.size > MAX_JOBS) {
      const oldestKey = jobs.keys().next().value;
      jobs.delete(oldestKey);
    }
  }

  function emitProgress(job) {
    broadcast({ type: 'import_progress', job: cloneJob(job) });
  }

  async function processBlocksSequentially(job, characterId, blocks) {
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      try {
        const res = await memory.summarizeMessageBatch(characterId, block, {
          updateWatermark: false,
        });
        if (res.ok) {
          if (res.summary) job.summariesCreated += 1;
          job.factsAdded += res.facts?.added || 0;
          job.factsUpdated += res.facts?.updated || 0;
          job.factsRemoved += res.facts?.removed || 0;
        } else {
          job.errors.push(`Блок ${i + 1}: ${res.error || 'ошибка суммаризации'}`);
        }
      } catch (err) {
        job.errors.push(`Блок ${i + 1}: ${err.message}`);
      } finally {
        job.processedBlocks += 1;
        emitProgress(job);
      }
    }

    job.finishedAt = Date.now();
    if (job.errors.length === 0) {
      job.status = 'completed';
    } else if (job.summariesCreated > 0 || job.factsAdded > 0) {
      job.status = 'completed_with_errors';
    } else {
      job.status = 'failed';
    }
    emitProgress(job);
    console.log(
      `[Импорт CAI] ${job.characterName}: завершён (${job.status}), ` +
        `блоков ${job.processedBlocks}/${job.totalBlocks}, выжимок=${job.summariesCreated}, ` +
        `фактов +${job.factsAdded}/~${job.factsUpdated}/-${job.factsRemoved}`
    );
  }

  function startImport({
    payload,
    targetCharacterId = null,
    overrideName = '',
    overrideUserName = '',
    overrideAvatarUrl = '',
    chunkSize = 20,
    liveCount = 20,
  }) {
    const normalized = normalizeCaiPayload(payload);
    const finalName = String(overrideName || '').trim().slice(0, 60) || normalized.charName;
    const finalUserName = String(overrideUserName || '').trim().slice(0, 60) || normalized.userName;
    const customAvatar = sanitizeAvatarUri(overrideAvatarUrl);
    const finalAvatar = customAvatar || normalized.charAvatar;

    let character = null;
    if (targetCharacterId) {
      const existing = db.getCharacterById(targetCharacterId);
      if (!existing) {
        throw new Error('Выбранный персонаж для импорта не найден');
      }
      character = db.updateCharacter(existing.id, {
        name: finalName,
        userName: finalUserName || existing.userName,
        persona: normalized.charDescription || existing.persona,
        avatarUrl: finalAvatar || existing.avatarUrl,
      });
    } else {
      character = db.createCharacter({
        name: finalName,
        userName: finalUserName,
        persona: normalized.charDescription,
        systemPrompt: DEFAULT_SPEECH_RULES,
        pureMessengerMode: true,
        avatarUrl: finalAvatar,
        skipFirstMessage: true,
      });
    }

    const totalValid = normalized.validMessages.length;
    const splitIdx = Math.max(0, totalValid - liveCount);
    const earlierRaw = normalized.validMessages.slice(0, splitIdx);
    const liveRaw = normalized.validMessages.slice(splitIdx);

    // Assign monotonic historical timestamps ending at Date.now()
    const now = Date.now();
    const stepMs = 60_000;
    const stampedEarlier = earlierRaw.map((m, i) => ({
      ...m,
      id: 0,
      createdAt: now - (totalValid - i) * stepMs,
      readAt: now - (totalValid - i) * stepMs,
    }));
    const stampedLive = liveRaw.map((m, i) => {
      const ts = now - (liveRaw.length - i) * stepMs;
      return {
        ...m,
        createdAt: ts,
        readAt: ts,
      };
    });

    db.replaceMessages(character.id, stampedLive);

    // Save user's name as a Core Memory fact (without duplicates)
    let initialFactsAdded = 0;
    if (finalUserName) {
      const existingFacts = db.listMemoryFacts(character.id);
      const nameFact = `Пользователя зовут ${finalUserName}`;
      if (!isDuplicateFact(nameFact, existingFacts)) {
        db.addMemoryFact(character.id, { text: nameFact, category: 'identity', importance: 3 });
        initialFactsAdded = 1;
      }
    }

    const blocks = splitIntoChunks(stampedEarlier, chunkSize);
    const job = {
      id: `imp_${crypto.randomBytes(6).toString('hex')}`,
      characterId: character.id,
      characterName: character.name,
      userName: finalUserName,
      status: blocks.length > 0 ? 'running' : 'completed',
      totalRawMessages: normalized.totalRawMessages,
      validMessages: totalValid,
      filteredMessages: normalized.filteredMessages,
      liveMessagesImported: stampedLive.length,
      earlierMessagesCount: stampedEarlier.length,
      totalBlocks: blocks.length,
      processedBlocks: 0,
      summariesCreated: 0,
      factsAdded: initialFactsAdded,
      factsUpdated: 0,
      factsRemoved: 0,
      errors: [],
      startedAt: Date.now(),
      finishedAt: blocks.length > 0 ? null : Date.now(),
    };

    jobs.set(job.id, job);
    pruneOldJobs();

    broadcast({ type: 'characters_updated' });
    broadcast({ type: 'memory_updated', characterId: character.id });
    emitProgress(job);

    if (blocks.length > 0) {
      setImmediate(() => {
        processBlocksSequentially(job, character.id, blocks).catch((err) => {
          job.errors.push(err.message);
          job.status = 'failed';
          job.finishedAt = Date.now();
          emitProgress(job);
        });
      });
    }

    return { character, job: cloneJob(job) };
  }

  function getJob(jobId) {
    const job = jobs.get(jobId);
    return job ? cloneJob(job) : null;
  }

  function listJobs() {
    return Array.from(jobs.values()).reverse().map(cloneJob);
  }

  return { startImport, getJob, listJobs };
}
