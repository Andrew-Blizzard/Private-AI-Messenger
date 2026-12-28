import { extractJsonObject, stripThinkingTags } from './llm.js';

function normalizeFactText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenSet(text) {
  return new Set(
    normalizeFactText(text)
      .split(' ')
      .filter((t) => t.length >= 2)
  );
}

export function isDuplicateFact(candidateText, existingFacts) {
  const normCandidate = normalizeFactText(candidateText);
  if (!normCandidate) return true;
  const candTokens = tokenSet(normCandidate);

  for (const fact of existingFacts) {
    const normExisting = normalizeFactText(fact.text);
    if (normCandidate === normExisting) return true;
    const existTokens = tokenSet(normExisting);
    if (candTokens.size >= 2 && existTokens.size >= 2) {
      let overlap = 0;
      for (const tok of candTokens) {
        if (existTokens.has(tok)) overlap += 1;
      }
      const union = candTokens.size + existTokens.size - overlap;
      if (union > 0 && overlap / union >= 0.8) {
        return true;
      }
    }
  }
  return false;
}

function formatShortDate(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}

export function parseMemoryExtractionJson(rawText) {
  const cleaned = stripThinkingTags(rawText);
  const parsed = extractJsonObject(cleaned);

  if (!parsed || typeof parsed !== 'object') {
    return {
      summary: cleaned.slice(0, 1200).trim(),
      factsToAdd: [],
      factsToUpdate: [],
      factsToRemove: [],
      usedFallback: true,
    };
  }

  const summary = String(parsed.summary ?? '').trim().slice(0, 2000);

  const rawAdd = Array.isArray(parsed.facts_to_add) ? parsed.facts_to_add : [];
  const factsToAdd = rawAdd
    .map((item) => {
      if (typeof item === 'string') return { text: item.trim(), category: 'general', importance: 2 };
      if (item && typeof item === 'object' && item.text) {
        return {
          text: String(item.text).trim(),
          category: String(item.category || 'general').trim(),
          importance: Number(item.importance) || 2,
        };
      }
      return null;
    })
    .filter((f) => f && f.text.length > 0);

  const rawUpdate = Array.isArray(parsed.facts_to_update) ? parsed.facts_to_update : [];
  const factsToUpdate = rawUpdate
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const id = Number(item.id);
      const text = String(item.text ?? '').trim();
      if (!Number.isInteger(id) || id <= 0 || !text) return null;
      return { id, text };
    })
    .filter(Boolean);

  const rawRemove = Array.isArray(parsed.facts_to_remove) ? parsed.facts_to_remove : [];
  const factsToRemove = rawRemove.filter((item) => {
    if (typeof item === 'number' && Number.isInteger(item) && item > 0) return true;
    if (typeof item === 'string' && item.trim().length > 0) return true;
    if (item && typeof item === 'object' && Number.isInteger(Number(item.id))) return true;
    return false;
  });

  return {
    summary,
    factsToAdd,
    factsToUpdate,
    factsToRemove,
    usedFallback: false,
  };
}

export function buildMemoryContextBlocks(db, characterId, queryText, memorySettings) {
  if (!memorySettings?.enabled) {
    return { factsBlock: '', summariesBlock: '', factsCount: 0, recentCount: 0, ftsCount: 0 };
  }

  const maxFacts = memorySettings.maxFacts || 40;
  const facts = db.listMemoryFacts(characterId).slice(0, maxFacts);
  const recentSummaries = db.getRecentMemorySummaries(
    characterId,
    memorySettings.recentSummariesCount || 4
  );
  const recentIds = recentSummaries.map((s) => s.id);
  const ftsSummaries =
    queryText && (memorySettings.ftsSummariesCount || 0) > 0
      ? db.searchMemorySummariesFts(
          characterId,
          queryText,
          recentIds,
          memorySettings.ftsSummariesCount
        )
      : [];

  // Combine unique summaries chronologically (oldest -> newest)
  const combinedMap = new Map();
  for (const s of [...ftsSummaries, ...recentSummaries]) {
    combinedMap.set(s.id, s);
  }
  const combinedSummaries = Array.from(combinedMap.values()).sort(
    (a, b) => (a.periodStart || a.createdAt) - (b.periodStart || b.createdAt) || a.id - b.id
  );

  const factsBlock =
    facts.length > 0
      ? `Что я знаю о пользователе:\n${facts.map((f) => `- ${f.text}`).join('\n')}`
      : '';

  const summariesBlock =
    combinedSummaries.length > 0
      ? `Что было раньше:\n${combinedSummaries
          .map((s) => {
            const dStart = formatShortDate(s.periodStart || s.createdAt);
            const dEnd = formatShortDate(s.periodEnd || s.createdAt);
            const dateLabel = dStart && dEnd && dStart !== dEnd ? `${dStart}–${dEnd}` : dStart;
            return `- [${dateLabel}] ${s.text}`;
          })
          .join('\n')}`
      : '';

  return {
    factsBlock,
    summariesBlock,
    factsCount: facts.length,
    recentCount: recentSummaries.length,
    ftsCount: ftsSummaries.length,
  };
}

export function createMemoryManager({ db, llm, broadcast }) {
  const inFlight = new Set();

  function buildContext(characterId, queryText = '') {
    const memorySettings = db.getCharacterSettings(characterId).memory;
    return buildMemoryContextBlocks(db, characterId, queryText, memorySettings);
  }

  function cleanMemText(text, character = null) {
    if (!text) return '';
    if (typeof llm.applyDeterministicRussianClean === 'function') {
      return llm.applyDeterministicRussianClean(text, character || {});
    }
    return String(text).trim();
  }

  function applyFactChanges(characterId, extraction, maxFacts, character = null) {
    let added = 0;
    let updated = 0;
    let removed = 0;

    let currentFacts = db.listMemoryFacts(characterId);

    // 1. Removals
    for (const target of extraction.factsToRemove) {
      if (typeof target === 'number' || (target && typeof target === 'object' && target.id)) {
        const id = Number(typeof target === 'object' ? target.id : target);
        if (db.deleteMemoryFact(characterId, id)) {
          removed += 1;
        }
      } else if (typeof target === 'string') {
        const normTarget = normalizeFactText(target);
        const match = currentFacts.find((f) => normalizeFactText(f.text) === normTarget);
        if (match && db.deleteMemoryFact(characterId, match.id)) {
          removed += 1;
        }
      }
    }

    currentFacts = db.listMemoryFacts(characterId);

    // 2. Updates
    for (const u of extraction.factsToUpdate) {
      const cleanText = cleanMemText(u.text, character);
      if (!cleanText) continue;
      const res = db.updateMemoryFact(characterId, u.id, { text: cleanText });
      if (res) updated += 1;
    }

    currentFacts = db.listMemoryFacts(characterId);

    // 3. Additions (deduplicated)
    for (const f of extraction.factsToAdd) {
      const cleanText = cleanMemText(f.text, character);
      if (!cleanText || isDuplicateFact(cleanText, currentFacts)) continue;
      const inserted = db.addMemoryFact(characterId, { ...f, text: cleanText });
      currentFacts.unshift(inserted);
      added += 1;
    }

    // 4. Enforce compact Core Memory cap (drop lowest-importance / oldest first)
    if (currentFacts.length > maxFacts) {
      const sortedForPrune = [...currentFacts].sort(
        (a, b) => a.importance - b.importance || a.updatedAt - b.updatedAt || a.id - b.id
      );
      const excess = sortedForPrune.length - maxFacts;
      for (let i = 0; i < excess; i++) {
        db.deleteMemoryFact(characterId, sortedForPrune[i].id);
        removed += 1;
      }
    }

    return { added, updated, removed };
  }

  async function summarizeMessageBatch(characterId, batch, { updateWatermark = false } = {}) {
    const character = db.getCharacterById(characterId);
    if (!character) {
      return { ok: false, error: 'Персонаж не найден' };
    }
    if (!Array.isArray(batch) || batch.length === 0) {
      return { ok: true, skipped: true, reason: 'Пустой блок сообщений' };
    }

    const { llm: llmSettings, memory: memSettings } = db.getCharacterSettings(characterId);
    const existingFacts = db.listMemoryFacts(characterId);
    const rawResponse = await llm.extractMemorySummaryAndFacts(
      character,
      existingFacts,
      batch,
      llmSettings
    );
    const parsed = parseMemoryExtractionJson(rawResponse);

    let summaryRecord = null;
    if (parsed.summary) {
      const cleanSummary = cleanMemText(parsed.summary, character);
      if (cleanSummary) {
        const now = Date.now();
        summaryRecord = db.addMemorySummary(characterId, {
          text: cleanSummary,
          startMessageId: Number(batch[0].id) || 0,
          endMessageId: Number(batch[batch.length - 1].id) || 0,
          messageCount: batch.length,
          periodStart: Number(batch[0].createdAt) || now,
          periodEnd: Number(batch[batch.length - 1].createdAt) || now,
        });
      }
    }

    const factStats = applyFactChanges(characterId, parsed, memSettings.maxFacts || 40, character);
    if (updateWatermark && Number(batch[batch.length - 1].id) > 0) {
      db.setLastSummarizedMessageId(characterId, batch[batch.length - 1].id);
    }

    broadcast({ type: 'memory_updated', characterId });
    console.log(
      `[Память] ${character.name}: обработано ${batch.length} сообщ., ` +
        `выжимка=${summaryRecord ? 'да' : 'нет'}, факты +${factStats.added}/~${factStats.updated}/-${factStats.removed}` +
        (parsed.usedFallback ? ' (fallback)' : '')
    );

    return {
      ok: true,
      processedMessages: batch.length,
      summary: summaryRecord,
      facts: factStats,
      usedFallback: parsed.usedFallback,
    };
  }

  async function summarizeNow(characterId, { force = false } = {}) {
    if (inFlight.has(characterId)) {
      return { ok: false, skipped: true, reason: 'Выжимка уже выполняется' };
    }

    const character = db.getCharacterById(characterId);
    if (!character) {
      return { ok: false, skipped: true, reason: 'Персонаж не найден' };
    }

    const { memory: memSettings } = db.getCharacterSettings(characterId);
    if (!force && !memSettings.enabled) {
      return { ok: true, skipped: true, reason: 'Долгосрочная память выключена' };
    }

    const unsummarizedCount = db.countUnsummarizedMessages(characterId);
    const threshold = force ? 1 : memSettings.summarizeEvery;
    if (unsummarizedCount < threshold) {
      return {
        ok: true,
        skipped: true,
        reason: `Недостаточно новых сообщений (${unsummarizedCount} из ${threshold})`,
        unsummarizedCount,
      };
    }

    const batchSize = Math.max(memSettings.summarizeEvery, 40);
    const batch = db.getUnsummarizedMessages(characterId, batchSize);
    if (batch.length === 0) {
      return { ok: true, skipped: true, reason: 'Нет новых сообщений для выжимки' };
    }

    inFlight.add(characterId);
    broadcast({ type: 'memory_summarizing', characterId, inFlight: true });
    try {
      return await summarizeMessageBatch(characterId, batch, { updateWatermark: true });
    } catch (err) {
      console.warn(`[Память] Ошибка выжимки для ${character.name}: ${err.message}`);
      return { ok: false, error: err.message };
    } finally {
      inFlight.delete(characterId);
      broadcast({ type: 'memory_summarizing', characterId, inFlight: false });
    }
  }

  async function bootstrapMemory(characterId, notesText = '') {
    const character = db.getCharacterById(characterId);
    if (!character) {
      return { ok: false, error: 'Персонаж не найден' };
    }
    const cleanNotes = String(notesText || '').trim();
    const { llm: llmSettings, memory: memSettings } = db.getCharacterSettings(characterId);
    const existingFacts = db.listMemoryFacts(characterId);

    inFlight.add(characterId);
    broadcast({ type: 'memory_summarizing', characterId, inFlight: true });
    try {
      const raw = await llm.extractBootstrapMemory(character, cleanNotes, existingFacts, llmSettings);
      const parsed = parseMemoryExtractionJson(raw);
      let summaryRecord = null;
      if (parsed.summary) {
        const cleanSummary = cleanMemText(parsed.summary, character);
        if (cleanSummary) {
          const now = Date.now();
          summaryRecord = db.addMemorySummary(characterId, {
            text: cleanSummary,
            periodStart: now,
            periodEnd: now,
          });
        }
      }
      const factStats = applyFactChanges(characterId, parsed, memSettings.maxFacts || 40, character);
      broadcast({ type: 'memory_updated', characterId });
      return {
        ok: true,
        summary: summaryRecord,
        facts: factStats,
        usedFallback: parsed.usedFallback,
        offlineFallback: false,
      };
    } catch (err) {
      if (!cleanNotes) {
        return { ok: false, error: err.message };
      }
      // Graceful fallback when local LLM is offline: save user's notes directly
      const now = Date.now();
      const summaryRecord = db.addMemorySummary(characterId, {
        text: cleanNotes.slice(0, 2000),
        periodStart: now,
        periodEnd: now,
      });
      const bulletLines = cleanNotes
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
        .filter((l) => l.length >= 4 && l.length <= 200);
      const factCandidates = bulletLines.length >= 2 ? bulletLines.slice(0, 20) : [];
      const factStats = applyFactChanges(
        characterId,
        {
          factsToAdd: factCandidates.map((text) => ({ text, category: 'general', importance: 2 })),
          factsToUpdate: [],
          factsToRemove: [],
        },
        memSettings.maxFacts || 40
      );
      broadcast({ type: 'memory_updated', characterId });
      return {
        ok: true,
        summary: summaryRecord,
        facts: factStats,
        usedFallback: true,
        offlineFallback: true,
        warning: `LLM недоступна (${err.message}). Заметки сохранены напрямую в память.`,
      };
    } finally {
      inFlight.delete(characterId);
      broadcast({ type: 'memory_summarizing', characterId, inFlight: false });
    }
  }

  function maybeScheduleSummarization(characterId) {
    if (inFlight.has(characterId)) return false;
    const memSettings = db.getCharacterSettings(characterId).memory;
    if (!memSettings.enabled) return false;
    const count = db.countUnsummarizedMessages(characterId);
    if (count < memSettings.summarizeEvery) return false;

    setImmediate(() => {
      summarizeNow(characterId, { force: false }).catch((err) => {
        console.warn('[Память] Сбой фоновой задачи:', err.message);
      });
    });
    return true;
  }

  function getMemoryOverview(characterId) {
    const character = db.getCharacterById(characterId);
    if (!character) return null;
    const memSettings = db.getCharacterSettings(characterId).memory;
    const facts = db.listMemoryFacts(characterId);
    const summaries = db.listMemorySummaries(characterId, 100);
    const unsummarizedCount = db.countUnsummarizedMessages(characterId);
    return {
      characterId,
      characterName: character.name,
      inFlight: inFlight.has(characterId),
      settings: memSettings,
      stats: {
        factsCount: facts.length,
        maxFacts: memSettings.maxFacts,
        summariesCount: summaries.length,
        unsummarizedCount,
        summarizeEvery: memSettings.summarizeEvery,
        lastSummarizedMessageId: character.lastSummarizedMessageId,
      },
      facts,
      summaries,
    };
  }

  const DUP_STOP_WORDS = new Set([
    'она', 'он', 'они', 'это', 'для', 'или', 'так', 'как', 'что', 'при', 'под', 'над',
    'без', 'после', 'перед', 'если', 'чтобы', 'когда', 'где', 'очень', 'просто', 'даже',
    'только', 'все', 'всё', 'там', 'тут', 'здесь', 'быть', 'был', 'была', 'были', 'есть',
    'нет', 'уже', 'еще', 'ещё', 'того', 'этого', 'своей', 'свой', 'свою', 'своим', 'ему',
    'ней', 'него', 'них', 'тоже', 'себя', 'себе', 'что', 'который', 'которая', 'которые',
  ]);

  function stemSet(text) {
    return new Set(
      normalizeFactText(text)
        .split(' ')
        .filter((t) => t.length >= 3 && !DUP_STOP_WORDS.has(t))
        .map((t) => (t.length > 5 ? t.slice(0, 5) : t))
    );
  }

  function clusterDuplicates(items, threshold, extraGroups = []) {
    const byId = new Map(items.map((it) => [Number(it.id), it]));
    const parent = new Map(items.map((it) => [Number(it.id), Number(it.id)]));
    const reasonMap = new Map();

    const find = (x) => {
      while (parent.get(x) !== x) {
        parent.set(x, parent.get(parent.get(x)));
        x = parent.get(x);
      }
      return x;
    };
    const union = (a, b, reason) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(rb, ra);
      if (reason && !reasonMap.has(ra)) reasonMap.set(ra, reason);
    };

    const norms = items.map((it) => ({
      id: Number(it.id),
      norm: normalizeFactText(it.text),
      stems: stemSet(it.text),
    }));

    for (let i = 0; i < norms.length; i++) {
      for (let j = i + 1; j < norms.length; j++) {
        const a = norms[i];
        const b = norms[j];
        if (!a.norm || !b.norm) continue;
        if (a.norm === b.norm) {
          union(a.id, b.id, 'Точное совпадение текста');
          continue;
        }
        if (a.stems.size >= 2 && b.stems.size >= 2) {
          let overlap = 0;
          for (const st of a.stems) {
            if (b.stems.has(st)) overlap += 1;
          }
          const minSize = Math.min(a.stems.size, b.stems.size);
          const unionSize = a.stems.size + b.stems.size - overlap;
          const jaccard = unionSize > 0 ? overlap / unionSize : 0;
          const containment = minSize > 0 ? overlap / minSize : 0;
          if (jaccard >= threshold || (minSize >= 3 && containment >= 0.78)) {
            union(a.id, b.id, 'Похожие формулировки');
          }
        }
      }
    }

    for (const g of extraGroups) {
      const validIds = (g.ids || []).map(Number).filter((id) => byId.has(id));
      for (let i = 1; i < validIds.length; i++) {
        union(validIds[0], validIds[i], g.reason || 'Смысловой дубликат (ИИ)');
      }
    }

    const grouped = new Map();
    for (const it of items) {
      const id = Number(it.id);
      const r = find(id);
      if (!grouped.has(r)) grouped.set(r, []);
      grouped.get(r).push(it);
    }

    const out = [];
    for (const [root, list] of grouped.entries()) {
      if (list.length < 2) continue;
      const sorted = [...list].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0) || a.id - b.id);
      // Recommend keeping the most informative (longest) entry; tie-break: newest
      let keepIdx = 0;
      for (let i = 1; i < sorted.length; i++) {
        const curLen = String(sorted[i].text || '').trim().length;
        const bestLen = String(sorted[keepIdx].text || '').trim().length;
        if (curLen > bestLen || (curLen === bestLen && i > keepIdx)) {
          keepIdx = i;
        }
      }
      out.push({
        reason: reasonMap.get(root) || 'Повторяющаяся запись',
        items: sorted.map((it, idx) => ({
          id: it.id,
          text: it.text,
          createdAt: it.createdAt,
          updatedAt: it.updatedAt,
          suggestedDelete: idx !== keepIdx,
        })),
      });
    }
    return out;
  }

  async function analyzeDuplicates(characterId) {
    const character = db.getCharacterById(characterId);
    if (!character) return null;

    const facts = db.listMemoryFacts(characterId);
    const summaries = db.listMemorySummaries(characterId, 500);

    let llmGroups = { factGroups: [], summaryGroups: [] };
    let usedLlm = false;
    if ((facts.length >= 2 || summaries.length >= 2) && typeof llm.findSemanticDuplicateMemories === 'function') {
      try {
        const { llm: llmSettings } = db.getCharacterSettings(characterId);
        llmGroups = await llm.findSemanticDuplicateMemories(character, facts, summaries, llmSettings);
        usedLlm = true;
      } catch (err) {
        console.warn(`[Память] Анализ дубликатов через LLM недоступен (${err.message}), использую эвристику.`);
      }
    }

    const factClusters = clusterDuplicates(facts, 0.48, llmGroups.factGroups);
    const summaryClusters = clusterDuplicates(summaries, 0.50, llmGroups.summaryGroups);

    const groups = [];
    let counter = 1;
    for (const c of factClusters) {
      groups.push({ groupId: `fact_${counter++}`, kind: 'fact', ...c });
    }
    for (const c of summaryClusters) {
      groups.push({ groupId: `summary_${counter++}`, kind: 'summary', ...c });
    }

    return { ok: true, usedLlm, groups };
  }

  return {
    buildContext,
    summarizeMessageBatch,
    summarizeNow,
    bootstrapMemory,
    analyzeDuplicates,
    maybeScheduleSummarization,
    getMemoryOverview,
    isInFlight: (id) => inFlight.has(id),
  };
}
