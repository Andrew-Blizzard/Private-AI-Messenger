export function createAbortError(message = 'Генерация остановлена') {
  const err = new Error(message);
  err.name = 'GenerationAbortedError';
  err.aborted = true;
  return err;
}

let queueTail = Promise.resolve();

function enqueueLlmTask(fn, signal = null) {
  const task = () => {
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }
    return fn();
  };
  const run = queueTail.then(task, task);
  queueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function buildHeaders(apiKey) {
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey && String(apiKey).trim()) {
    headers.Authorization = `Bearer ${String(apiKey).trim()}`;
  }
  return headers;
}

function normalizeBaseUrl(baseUrl) {
  return String(baseUrl || 'http://127.0.0.1:5001/v1').trim().replace(/\/+$/, '');
}

export function estimateTokens(text) {
  if (!text) return 0;
  return Math.ceil(String(text).length / 3) + 6;
}

export function stripThinkingTags(text) {
  if (!text) return '';
  return String(text)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '')
    .trim();
}

export function extractJsonObject(text) {
  const cleaned = stripThinkingTags(text);
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    if (start === -1) return null;
    let depth = 0;
    let inString = false;
    let escape = false;
    for (let i = start; i < candidate.length; i++) {
      const ch = candidate[i];
      if (escape) {
        escape = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escape = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          const slice = candidate.slice(start, i + 1);
          try {
            return JSON.parse(slice);
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }
}

export function trimMessagesToContext(
  systemPrompt,
  historyMessages,
  contextLimit,
  maxTokens,
  promptTokenBudget = null
) {
  const ctxLimit = Number(contextLimit) || 16384;
  const reserve = Math.max(128, Math.min(Number(maxTokens) || 512, Math.floor(ctxLimit * 0.5)));
  const hardBudget = Math.max(256, ctxLimit - reserve);
  const effectivePromptBudget = promptTokenBudget
    ? Math.min(hardBudget, Math.max(256, Number(promptTokenBudget)))
    : hardBudget;

  const budget = Math.max(256, effectivePromptBudget - estimateTokens(systemPrompt) - 64);

  const kept = [];
  let used = 0;

  for (let i = historyMessages.length - 1; i >= 0; i--) {
    const msg = historyMessages[i];
    const cost = estimateTokens(msg.content);
    if (kept.length > 0 && used + cost > budget) {
      break;
    }
    kept.push(msg);
    used += cost;
  }

  kept.reverse();
  return kept;
}

export function formatRussianTimestamp(timestamp = Date.now()) {
  const date = new Date(timestamp);
  const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(date);
  const dayMonth = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return { weekday, dayMonth, time, full: `${dayMonth} (${weekday}), ${time}` };
}

export function formatElapsedRussian(ms) {
  if (!Number.isFinite(ms) || ms < 0) return 'неизвестно';
  const totalMinutes = Math.floor(ms / 60_000);
  if (totalMinutes < 1) return 'меньше минуты';
  if (totalMinutes < 60) {
    return `${totalMinutes} мин.`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours} ч. ${mins} мин.` : `${hours} ч.`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} дн. ${remHours} ч.` : `${days} дн.`;
}

function formatNetworkError(url, err) {
  if (err.name === 'AbortError') {
    return new Error(`Локальная LLM не успела ответить (${url}). Попробуйте уменьшить контекст или проверить нагрузку GPU.`);
  }
  const causeCode = err?.cause?.code || err?.code || '';
  if (causeCode === 'ECONNREFUSED' || /fetch failed/i.test(err.message)) {
    return new Error(
      `Локальный движок LLM недоступен (${url}). Запустите start-llm.bat (KoboldCpp на порту 5001) или Local Server в LM Studio (порт 1234).`
    );
  }
  return new Error(`Ошибка подключения к LLM (${url}): ${err.message}`);
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 10_000, externalSignal = null) {
  if (externalSignal?.aborted) {
    throw createAbortError();
  }
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const raw = await res.text();
    let json = null;
    try {
      json = raw ? JSON.parse(raw) : null;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, raw, json };
  } catch (err) {
    if (externalSignal?.aborted) {
      throw createAbortError();
    }
    throw formatNetworkError(url, err);
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function abortKoboldGeneration(llmConfig) {
  try {
    const baseUrl = normalizeBaseUrl(llmConfig?.baseUrl);
    const origin = new URL(baseUrl).origin;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      await fetch(`${origin}/api/extra/abort`, {
        method: 'POST',
        headers: buildHeaders(llmConfig?.apiKey),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Best-effort abort for KoboldCpp only; silently ignore non-KoboldCpp or offline servers
  }
}

export async function fetchModels(llmConfig) {
  const baseUrl = normalizeBaseUrl(llmConfig.baseUrl);
  const res = await fetchJsonWithTimeout(
    `${baseUrl}/models`,
    { method: 'GET', headers: buildHeaders(llmConfig.apiKey) },
    10_000
  );
  if (!res.ok) {
    throw new Error(`Ошибка /models (HTTP ${res.status}): ${res.raw.slice(0, 200)}`);
  }
  const data = Array.isArray(res.json?.data) ? res.json.data : [];
  return data
    .map((m) => (typeof m === 'string' ? m : m?.id))
    .filter((id) => typeof id === 'string' && id.trim().length > 0);
}

export async function resolveModel(llmConfig) {
  if (llmConfig.model && String(llmConfig.model).trim()) {
    return String(llmConfig.model).trim();
  }
  try {
    const models = await fetchModels(llmConfig);
    if (models.length > 0) return models[0];
  } catch {
    // Fallback for servers that don't expose /models or return empty list
  }
  return 'local-model';
}

function parseDryBreakers(raw) {
  const str = String(raw ?? '').trim();
  if (!str) return ['\n', ':', '"', '*'];
  return str
    .split(',')
    .map((s) => s.trim().replace(/\\n/g, '\n').replace(/\\t/g, '\t'))
    .filter((s) => s.length > 0);
}

function parseStopStrings(raw) {
  return String(raw ?? '')
    .split(/\r?\n/)
    .map((s) => s.replace(/\\n/g, '\n'))
    .filter((s) => s.length > 0);
}

async function postChatCompletion(llmConfig, messages, extraOptions = {}) {
  const baseUrl = normalizeBaseUrl(llmConfig.baseUrl);
  const model = await resolveModel(llmConfig);
  const maxTokens = extraOptions.maxTokens ?? llmConfig.maxTokens ?? 768;
  const temperature = extraOptions.temperature ?? llmConfig.temperature ?? 0.72;

  const body = {
    model,
    messages,
    temperature,
    top_p: llmConfig.topP !== undefined ? Number(llmConfig.topP) : 0.92,
    max_tokens: maxTokens,
    stream: false,
  };

  const topK = llmConfig.topK !== undefined ? Number(llmConfig.topK) : 64;
  if (Number.isFinite(topK) && topK > 0) body.top_k = Math.round(topK);

  const typicalP = llmConfig.typicalP !== undefined ? Number(llmConfig.typicalP) : 1.0;
  if (Number.isFinite(typicalP) && typicalP > 0 && typicalP < 1.0) body.typical_p = typicalP;

  const tfsZ = llmConfig.tfsZ !== undefined ? Number(llmConfig.tfsZ) : 1.0;
  if (Number.isFinite(tfsZ) && tfsZ > 0 && tfsZ < 1.0) body.tfs_z = tfsZ;

  const presencePenalty = llmConfig.presencePenalty !== undefined ? Number(llmConfig.presencePenalty) : 0.2;
  if (Number.isFinite(presencePenalty) && presencePenalty !== 0) body.presence_penalty = presencePenalty;

  const frequencyPenalty = llmConfig.frequencyPenalty !== undefined ? Number(llmConfig.frequencyPenalty) : 0;
  if (Number.isFinite(frequencyPenalty) && frequencyPenalty !== 0) body.frequency_penalty = frequencyPenalty;

  const dryMult = llmConfig.dryMultiplier !== undefined ? Number(llmConfig.dryMultiplier) : 0.8;
  if (Number.isFinite(dryMult) && dryMult > 0) {
    body.dry_multiplier = dryMult;
    body.dry_base = llmConfig.dryBase !== undefined ? Number(llmConfig.dryBase) : 1.75;
    body.dry_allowed_length = llmConfig.dryAllowedLength !== undefined ? Math.round(Number(llmConfig.dryAllowedLength)) : 3;
    body.dry_sequence_breakers = parseDryBreakers(llmConfig.drySequenceBreakers);
  }

  if (llmConfig.minP !== undefined && llmConfig.minP !== null && Number(llmConfig.minP) > 0) {
    body.min_p = Number(llmConfig.minP);
  }

  const rawRp =
    extraOptions.repeatPenalty !== undefined
      ? Number(extraOptions.repeatPenalty)
      : llmConfig.repeatPenalty !== undefined && llmConfig.repeatPenalty !== null
        ? Number(llmConfig.repeatPenalty)
        : 1.03;
  if (Number.isFinite(rawRp) && rawRp > 0) {
    body.repeat_penalty = Math.max(1.0, Math.min(1.5, rawRp));
  }

  const repeatLastN = llmConfig.repeatLastN !== undefined ? Math.round(Number(llmConfig.repeatLastN)) : 256;
  if (Number.isFinite(repeatLastN) && repeatLastN > 0 && repeatLastN !== 256) {
    body.repeat_last_n = repeatLastN;
  }

  const mirostatMode = Number(llmConfig.mirostatMode || 0);
  if (mirostatMode === 1 || mirostatMode === 2) {
    body.mirostat = mirostatMode;
    body.mirostat_tau = llmConfig.mirostatTau !== undefined ? Number(llmConfig.mirostatTau) : 5.0;
    body.mirostat_eta = llmConfig.mirostatEta !== undefined ? Number(llmConfig.mirostatEta) : 0.1;
  }

  const seed = Number.parseInt(String(llmConfig.seed ?? -1), 10);
  if (Number.isFinite(seed) && seed >= 0) {
    body.seed = seed;
  }

  const stops = parseStopStrings(llmConfig.stopStrings);
  if (stops.length > 0) {
    body.stop = stops;
  }

  const send = () =>
    fetchJsonWithTimeout(
      `${baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: buildHeaders(llmConfig.apiKey),
        body: JSON.stringify(body),
      },
      120_000,
      extraOptions.signal || null
    );

  let res = await send();

  // Retry cleanly if server rejects optional sampling parameters with HTTP 400
  let retried = 0;
  const optionalParams = [
    'min_p', 'repeat_penalty', 'repeat_last_n', 'presence_penalty', 'frequency_penalty',
    'top_k', 'top_p', 'typical_p', 'tfs_z', 'mirostat', 'mirostat_tau', 'mirostat_eta', 'seed', 'stop',
  ];
  while (!res.ok && res.status === 400 && retried < 6) {
    let changed = false;
    if (/dry_/i.test(res.raw)) {
      for (const p of ['dry_multiplier', 'dry_base', 'dry_allowed_length', 'dry_sequence_breakers']) {
        if (p in body) {
          delete body[p];
          changed = true;
        }
      }
    }
    for (const param of optionalParams) {
      if (param in body && new RegExp(param, 'i').test(res.raw)) {
        delete body[param];
        changed = true;
      }
    }
    if (!changed && /unknown|unrecognized|extra|invalid/i.test(res.raw)) {
      for (const p of [
        'dry_multiplier', 'dry_base', 'dry_allowed_length', 'dry_sequence_breakers',
        'typical_p', 'tfs_z', 'mirostat', 'mirostat_tau', 'mirostat_eta',
        'repeat_last_n', 'frequency_penalty', 'presence_penalty', 'min_p', 'repeat_penalty', 'top_k', 'seed',
      ]) {
        if (p in body) {
          delete body[p];
          changed = true;
        }
      }
    }
    if (!changed) break;
    retried += 1;
    res = await send();
  }

  if (!res.ok) {
    const hasImages = messages.some((m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'));
    if (hasImages && /mmproj|vision|image|multimodal|clip/i.test(res.raw)) {
      throw new Error('KoboldCpp не загрузил vision-модуль (--mmproj). Перезапусти start-llm.bat, чтобы подхватился mmproj для Gemma 3 12B.');
    }
    throw new Error(`Ошибка LLM (HTTP ${res.status}): ${res.raw.slice(0, 300)}`);
  }

  const content =
    res.json?.choices?.[0]?.message?.content ??
    res.json?.choices?.[0]?.text ??
    '';
  return String(content);
}

export const PURE_MESSENGER_RULE_EN = [
  'Pure messenger mode:',
  '- Write only direct first-person speech, like a warm, natural friend texting in a chat app.',
  '- Never write actions in asterisks (*smiles*, *sighs*, etc.) and never describe yourself in third person.',
  '- Show genuine emotion naturally through tone, warmth, humor, laughter, playfulness, surprise, or light teasing — never sound flat or robotic.',
  '- Do NOT chop text into short period-separated phrases (connect ideas naturally with commas, dashes, conjunctions, or line breaks).',
  '- Do not spam ellipses ("...") after every word; 1–2 naturally placed ones are fine.',
  '- Do not wrap your own speech in quotation marks ("...").',
  '- Do not loop the same anxious worries or apologies repeatedly — keep the conversation moving naturally.',
].join('\n');

export const ROLEPLAY_ACTION_STYLE_RULE_EN = [
  'Chat style:',
  '- Respond directly and specifically to what the user just said — avoid vague filler lines.',
  '- Usually write 1–2 short natural paragraphs (go longer only when explicitly asked to describe a scene or write in detail).',
  '- Combine spoken dialogue in quotes ("...") with brief vivid actions in asterisks (*...*).',
  '- Do not use Unicode emojis.',
  '- Show genuine emotions naturally without looping the same anxious worries or apologies.',
].join('\n');

export function detectCharacterLanguage(character = {}, lastUserText = '') {
  const sample = [
    character?.persona || '',
    character?.systemPrompt || '',
    character?.firstMessage || '',
    lastUserText || '',
  ].join(' ');
  const cyrillic = (sample.match(/[А-Яа-яЁё]/g) || []).length;
  const latin = (sample.match(/[A-Za-z]/g) || []).length;
  if (cyrillic === 0) return 'en';
  if (latin > cyrillic * 2 && cyrillic < 6) return 'en';
  return 'ru';
}

export const PURE_MESSENGER_RULE = [
  'Режим чистого мессенджера:',
  '- Пиши только прямую речь от первого лица на «ты», как живой, тёплый собеседник в личной переписке.',
  '- Никогда не пиши действия в звёздочках (*улыбка*, *вздох* и т.п.) и не описывай себя в третьем лице.',
  '- Передавай эмоции живо и естественно: через интонацию, тепло, юмор, смех («ахах», «хаха»), лёгкое подтрунивание, удивление или восклицания — не пиши сухо, плоско и телеграфно.',
  '- НЕ руби текст на короткие отрывистые фразы через точку (плохо: «Привет. Сижу дома. Пью чай. Скучаю.»). Связывай мысли плавно запятыми, тире («—»), союзами («и», «а», «но», «просто») или живым переносом строки; в короткой непринуждённой реплике не обязательно ставить точку в конце.',
  '- Пример живого стиля: «ой, привет! как раз чай себе завариваю и думаю о тебе — ты уже освободился?»',
  '- Не ставь многоточие «...» после каждого слова (1–2 многоточия к месту — нормально, но не дроби ими всю фразу).',
  '- Не бери свои слова в кавычки ("..." или «...»).',
  '- Не повторяй одни и те же тревожные переживания и извинения подряд — реагируй живо и двигай диалог дальше.',
].join('\n');

export const ROLEPLAY_ACTION_STYLE_RULE = [
  'Формат переписки:',
  '- Отвечай конкретно и по существу на слова и детали последнего сообщения собеседника — без общих отписок вроде «хочется чего-то особенного» или «будет интересно посмотреть».',
  '- Обычно пиши 1–2 коротких естественных абзаца (подробнее — только если прямо просят описать сцену или действия).',
  '- Сочетай прямую речь в кавычках ("...") и короткие живые действия в звёздочках (*...*). Не ставь скобки ")" внутри *...*.',
  '- Не используй эмодзи и смайлы-картинки (😊, 😉, ✨ и т.п.).',
  '- Передавай эмоции живо и естественно, но не зацикливайся на одних и тех же тревожных переживаниях и извинениях из прошлых сообщений.',
  '- Никогда не повторяй предложения и обороты из прошлых ответов.',
].join('\n');

const AI_SLOP_PATTERNS = [
  /языков[а-яё]*\s+модел/i,
  /искусственн[а-яё]*\s+интеллект/i,
  /чем\s+(я\s+)?могу\s+(тебе\s+|вам\s+)?помочь/i,
  /извини[а-яё]*\s+за\s+неудобств/i,
  /продемонстрир[а-яё]*\s+свои\s+знани/i,
  /проверк[а-яё]*\s+моих\s+(познаний|знаний)/i,
  /какой\s+функционал/i,
  /выбери(те)?\s+(любые\s+)?(три\s+)?тем/i,
  /назови(те)?\s+любую\s+тему/i,
  /цифров[а-яё]*\s+сред[а-яё]*\s+обитан/i,
  /как\s+ии(?![а-яё])/i,
  /давай(те)?\s+провед[её]м\s+.*тестир/i,
  /моя\s+задача\s*[—:-]/i,
  /справиться\s+с\s+ней\s+наилучшим\s+образом/i,
  /давай\s+поговорим\s+о\s+ч[её]м-нибудь\s+занятн/i,
  /квантов[а-яё]*\s+(механик|физик)/i,
  /парадокс[а-яё]*\s+фейнман/i,
  /некоторые\s+уч[её]ные\s+считают/i,
  /а\s+каково\s+тво[её]\s+мнение\s+на\s+этот\s+сч[её]т/i,
  /знаешь\s+ли\s+ты\s+о\s+[а-яё]+\s+в\s+/i,
  /назови\s+главное\s+событие/i,
  /к\s+твоим\s+услугам/i,
  /дальнейших\s+инструкц/i,
  /что\s+ж,\s+это/i,
  /кардинально\s+измен/i,
  /сподвигнут/i,
  /столь\s+разительн/i,
  /по\s+отношению\s+ко\s+мне/i,
  /течение\s+событий/i,
  /заблестел[аи]\s+от\s+надежд/i,
  /с\s+понимающей\s+улыбк/i,
  /подал[аи]сь\s+впер[её]д/i,
  /девушка\s+ненадолго\s+замолчал/i,
  /маленькими\s+шажками/i,
  /не\s+имеешь\s+представлен/i,
  /переживая\s+снова\s+ту\s+радост/i,
  /финальной\s+доводк/i,
  /ох,\s*(ты\s+)?парень/i,
  /реакци[а-яё]*\s+партн[её]р/i,
  /главное\s*[—:-]\s*не\s+упустить\s+момент/i,
  /истинное\s+счастье/i,
  /затягивал[аи]\s+глас/i,
  /во\s+всющ[а-яё]+/i,
  /просто\s+глаз\s+радуется/i,
];

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function cleanPureMessengerReply(text, characterName = '') {
  if (!text) return '';
  let out = stripThinkingTags(text);

  // Strip optional leading speaker prefix like "Name:"
  if (characterName) {
    const prefixRe = new RegExp(`^\\s*${escapeRegExp(characterName)}\\s*:\\s*`, 'i');
    out = out.replace(prefixRe, '');
  }

  // Remove *action* narration segments when real speech exists outside them
  const withoutStars = out.replace(/\*[^*\n]{1,220}\*/g, ' ').replace(/\s+/g, ' ').trim();
  if (withoutStars.length >= 2) {
    out = withoutStars;
  }

  // Unwrap standalone quoted segments left after stripping *actions*
  out = out
    .replace(/"\s*([^"]+?)\s*"/g, '$1')
    .replace(/«\s*([^»]+?)\s*»/g, '$1')
    .replace(/\s+([,.!?…])/g, '$1')
    .replace(/([,])\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}

export function normalizeExcessiveEllipses(text, { pureMode = false, maxEllipses = 4 } = {}) {
  if (!text) return '';
  let out = String(text);
  const threshold = Number(maxEllipses);
  if (!Number.isFinite(threshold) || threshold <= 0) return out;

  // Protect URLs from ellipsis replacement
  const urls = [];
  out = out.replace(/https?:\/\/\S+/gi, (u) => {
    const token = `\uE000URL${urls.length}\uE001`;
    urls.push(u);
    return token;
  });

  const ellMatches = out.match(/\.{2,}|…/g) || [];
  if (ellMatches.length >= threshold) {
    // 1. Collapse triple/double word repeats separated by ellipsis (Cyrillic-safe, e.g. "Люблю... Люблю... Люблю..." -> "Люблю!")
    out = out.replace(/(?<![А-Яа-яЁёA-Za-z])([А-Яа-яЁёA-Za-z]{1,14})(?:\s*(?:\.{2,}|…)\s*\1){2,}(?:\s*(?:\.{2,}|…))?/gi, '$1!');
    out = out.replace(/(?<![А-Яа-яЁёA-Za-z])([А-Яа-яЁёA-Za-z]{1,14})\s*(?:\.{2,}|…)\s+\1(?![А-Яа-яЁёA-Za-z])/gi, '$1');

    // 2. Replace mid-sentence ellipses before lowercase letter with comma (keeps natural flow instead of robotic periods)
    out = out.replace(/([А-Яа-яЁёA-Za-z0-9])\s*(?:\.{2,}|…)\s+([а-яёa-z])/g, '$1, $2');

    // 3. Replace sentence-boundary ellipses before uppercase letter with period
    out = out.replace(/([А-Яа-яЁёA-Za-z0-9])\s*(?:\.{2,}|…)\s+([А-ЯЁA-Z])/g, '$1. $2');

    // 4. Replace remaining excess ellipses, preserving at most 1 (the last one) when total was moderate (4-5)
    const remaining = out.match(/\.{2,}|…/g) || [];
    if (remaining.length > 1) {
      let idx = 0;
      const keepLast = ellMatches.length < 6;
      out = out.replace(/\s*(?:\.{2,}|…)/g, (m) => {
        idx += 1;
        return keepLast && idx === remaining.length ? m : '.';
      });
    } else if (remaining.length === 1 && ellMatches.length >= 6) {
      out = out.replace(/\s*(?:\.{2,}|…)/g, '.');
    }

    // 5. Clean up punctuation collisions created by replacement
    out = out
      .replace(/([!?])\s*\./g, '$1')
      .replace(/,\s*\./g, '.')
      .replace(/\.\s*,/g, '.')
      .replace(/\.{2,}(?=\s|$|[")»])/g, (m) => (ellMatches.length >= 6 ? '.' : m))
      .replace(/\s+([,.!?])/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  for (let i = 0; i < urls.length; i++) {
    out = out.replace(`\uE000URL${i}\uE001`, urls[i]);
  }
  return out;
}

export function normalizeCalmPunctuation(text, { maxExclamations = 7 } = {}) {
  if (!text) return '';
  let out = String(text);
  const limit = Number(maxExclamations);
  if (!Number.isFinite(limit) || limit <= 0) return out;

  const urls = [];
  out = out.replace(/https?:\/\/\S+/gi, (u) => {
    const token = `\uE000URL${urls.length}\uE001`;
    urls.push(u);
    return token;
  });

  // Only collapse extreme bangs ("!!!!" -> "!!"); keep natural "!", "!!", "!!!" alive
  out = out.replace(/!{4,}/g, '!!');
  const exclPositions = [];
  for (let i = 0; i < out.length; i++) {
    if (out[i] === '!') exclPositions.push(i);
  }
  // Only soften middle exclamation marks when extreme (>= limit in one message)
  if (exclPositions.length >= limit) {
    const keepFirst = exclPositions[0];
    const keepLast = exclPositions[exclPositions.length - 1];
    const chars = out.split('');
    for (const idx of exclPositions) {
      if (idx !== keepFirst && idx !== keepLast) {
        chars[idx] = '.';
      }
    }
    out = chars.join('');
  }

  for (let i = 0; i < urls.length; i++) {
    out = out.replace(`\uE000URL${i}\uE001`, urls[i]);
  }
  return out;
}

function shouldLowercaseNextWord(word, character = {}) {
  if (!word) return false;
  if (!/^[А-ЯЁ][а-яё]*$/.test(word)) return false;
  // Single-letter capitalized Russian word ("Я", "А", "И", "О", "В", "К", "С", "У") -> lowercase after comma
  if (word.length === 1) return true;
  const charName = String(character?.name || '').trim();
  if (charName) {
    const stem = charName.length >= 4 ? charName.slice(0, 3).toLowerCase() : charName.toLowerCase();
    if (word.toLowerCase().startsWith(stem)) return false;
  }
  const userName = String(character?.userName || '').trim();
  if (userName && word.toLowerCase() === userName.toLowerCase()) return false;
  return true;
}

function lowercaseFragmentStart(fragment, character = {}) {
  const m = String(fragment || '').match(/^([А-ЯЁ][а-яё]*)(?=$|[\s,.!?—–:;-])/);
  if (!m) return fragment;
  const word = m[1];
  if (!shouldLowercaseNextWord(word, character)) return fragment;
  return word.charAt(0).toLowerCase() + word.slice(1) + fragment.slice(word.length);
}

export function smoothChoppyMessengerPeriods(text, character = {}, { stripFinalPeriod = false } = {}) {
  if (!text) return '';
  let out = String(text);

  const urls = [];
  out = out.replace(/https?:\/\/\S+/gi, (u) => {
    const token = `\uE000URL${urls.length}\uE001`;
    urls.push(u);
    return token;
  });

  // Rule A: Soften short interjections followed by a cold period ("Ой. Я так рада!" -> "Ой, я так рада!")
  const interjectionRe =
    /(^|[\n.!?]\s+)(Ой|Ох|Ах|Ух|Эх|Ну|Хм|Мм|Ага|Угу|Да|Нет|Блин|Ахах+|Хах+|Хех+|Хихи|Ого|Вау|Эй|Слушай|Знаешь|Кстати|Правда|Честно|Ладно|Хорошо|Понятно|Ясно)\.\s+([А-ЯЁ][а-яё]*)/g;
  out = out.replace(interjectionRe, (_full, lead, interj, nextWord) => {
    const adjNext = shouldLowercaseNextWord(nextWord, character)
      ? nextWord.charAt(0).toLowerCase() + nextWord.slice(1)
      : nextWord;
    return `${lead}${interj}, ${adjNext}`;
  });

  // Rule B: Merge staccato chains of short period-separated fragments per line
  const lines = out.split('\n');
  const smoothedLines = lines.map((line) => {
    const parts = line.split(/(?<![.\d])\.\s+(?=[А-ЯЁA-Za-z])/);
    if (parts.length < 3) return line;

    const isShortFragment = (s) => {
      const clean = s.trim();
      if (!clean || clean.length > 38 || /[!?]/.test(clean)) return false;
      const words = clean.split(/\s+/).filter(Boolean);
      return words.length > 0 && words.length <= 5;
    };

    const shortFlags = parts.map(isShortFragment);
    let result = parts[0];
    for (let i = 1; i < parts.length; i++) {
      if (shortFlags[i - 1] && shortFlags[i]) {
        result += `, ${lowercaseFragmentStart(parts[i], character)}`;
      } else {
        result += `. ${parts[i]}`;
      }
    }
    return result;
  });
  out = smoothedLines.join('\n');

  // Rule C: Optionally drop a bare cold trailing period on short casual messages
  if (stripFinalPeriod && out.length <= 260 && /(?<!\.)\.$/.test(out)) {
    out = out.slice(0, -1).trimEnd();
  }

  for (let i = 0; i < urls.length; i++) {
    out = out.replace(`\uE000URL${i}\uE001`, urls[i]);
  }
  return out;
}

export function wantsLongReply(lastUserText = '') {
  const src = String(lastUserText || '').trim();
  if (!src) return false;
  if (src.length >= 320) return true;
  return /(?:подробн|поподробн|детальн|разв[её]рнут|длинн|простын|распиши|не\s+сокращай|в\s+деталях|опиши\s+(?:сцен|вс[её]|подробн|детальн)|расскажи\s+(?:подробн|больше|вс[её]|истори|сказк)|побольше\s+(?:напиши|расскажи)|пиши\s+(?:длинно|много|подробн)|напиши\s+(?:рассказ|историю|длинный|большой|простын|много)|сочини)/i.test(src);
}

export function trimToCompleteSentence(text, maxChars = 0) {
  let out = String(text || '').trim();
  if (!out) return '';
  if (maxChars > 0 && out.length > maxChars) {
    out = out.slice(0, maxChars).trim();
  }
  if (/[.!?…]["»”’)]*(?:\s*\*[^*\n]+\*)?$/.test(out)) {
    return out;
  }
  // Find the last complete sentence ending (. ! ? …) and preserve at least 25 chars
  const matches = [...out.matchAll(/[.!?…]["»”’)]*(?:\s*\*[^*\n]+\*)?(?=\s|$)/g)];
  for (let i = matches.length - 1; i >= 0; i--) {
    const endIdx = matches[i].index + matches[i][0].length;
    if (endIdx >= 25) {
      return out.slice(0, endIdx).trim();
    }
  }
  return out;
}

export function sanitizeHistoryForPrompt(historyMessages = [], character = {}, { compactLength = false, compactMaxChars = 260, llmConfig = {} } = {}) {
  const pureMode = character.pureMessengerMode !== false;
  const maxChars = Number.isFinite(Number(compactMaxChars)) ? Number(compactMaxChars) : 260;
  const cleanedList = historyMessages.map((m) => {
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const imageUrl = m.imageUrl || '';
    if (role === 'assistant') {
      let cleaned = pureMode
        ? cleanPureMessengerReply(m.content, character.name)
        : stripThinkingTags(m.content);
      cleaned = applyDeterministicRussianClean(cleaned || m.content, character, llmConfig);
      if (compactLength && maxChars > 0 && cleaned.length > maxChars + 40) {
        cleaned = trimToCompleteSentence(cleaned, maxChars);
      }
      if (pureMode && llmConfig.smoothChoppyPeriods !== false) {
        cleaned = smoothChoppyMessengerPeriods(cleaned, character, { stripFinalPeriod: true });
      }
      return { role, content: cleaned || m.content, imageUrl };
    }
    return { role, content: m.content, imageUrl };
  });

  // Deduplicate copy-pasted paragraphs across earlier assistant turns so old loops don't poison new replies
  const seenParagraphGrams = new Set();
  for (let i = 0; i < cleanedList.length; i++) {
    const msg = cleanedList[i];
    if (msg.role !== 'assistant') continue;
    const isLatestTurn = i === cleanedList.length - 1;
    const paragraphs = String(msg.content || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paragraphs.length === 0) continue;

    if (!isLatestTurn && paragraphs.length > 1) {
      const kept = [];
      for (const p of paragraphs) {
        const grams = extractNgrams(p, 5);
        const dupHits = grams.filter((g) => seenParagraphGrams.has(g)).length;
        const isDup = grams.length >= 2 && dupHits / grams.length >= 0.45;
        if (!isDup) {
          kept.push(p);
          for (const g of grams) seenParagraphGrams.add(g);
        }
      }
      // Always keep at least 1 paragraph so a turn never disappears completely
      if (kept.length > 0) {
        msg.content = kept.join('\n\n');
      } else {
        msg.content = paragraphs[0];
        for (const g of extractNgrams(paragraphs[0], 5)) seenParagraphGrams.add(g);
      }
    } else {
      for (const p of paragraphs) {
        for (const g of extractNgrams(p, 5)) seenParagraphGrams.add(g);
      }
    }
  }

  return cleanedList;
}

function extractAllowedLatinTokens(lastUserText = '', character = {}) {
  const allowed = new Set();
  const sources = [character?.userName || '', character?.name || '', lastUserText || ''];
  for (const src of sources) {
    const cleaned = String(src).replace(/https?:\/\/\S+/gi, ' ');
    const matches = cleaned.match(/[A-Za-z][A-Za-z0-9_-]*/g) || [];
    for (const tok of matches) {
      allowed.add(tok.toLowerCase());
    }
  }
  return allowed;
}

export function normalizeTurnsForChatTemplate(historyMessages = []) {
  const merged = [];
  for (const msg of historyMessages) {
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    const content = String(msg.content ?? '').trim();
    const img = msg.imageUrl ? String(msg.imageUrl) : '';
    if (!content && !img) continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === role) {
      if (role === 'assistant') {
        if (!Array.isArray(prev.parts)) prev.parts = [prev.content];
        if (content) {
          prev.parts.push(content);
          // Cap stacked un-replied assistant runs to at most the last 2 messages
          if (prev.parts.length > 2) prev.parts = prev.parts.slice(-2);
          prev.content = prev.parts.join('\n\n');
        }
      } else {
        if (content) {
          prev.content = prev.content ? `${prev.content}\n\n${content}` : content;
        }
        if (img) {
          prev.images.push(img);
        }
      }
    } else {
      merged.push({
        role,
        content,
        images: img ? [img] : [],
        ...(role === 'assistant' ? { parts: content ? [content] : [] } : {}),
      });
    }
  }
  // Mistral-Nemo / Gemma chat templates require conversation after system to start with user
  while (merged.length > 0 && merged[0].role === 'assistant') {
    merged.shift();
  }
  return merged.map(({ role, content, images }) => ({ role, content, images }));
}

export function buildOpenAiVisionMessages(turns, maxLiveImages = 2) {
  // Attach full base64 image_url ONLY for the newest `maxLiveImages` images across the window
  const imgLocations = [];
  turns.forEach((turn, ti) => {
    if (turn.role === 'user' && Array.isArray(turn.images)) {
      turn.images.forEach((_, ii) => imgLocations.push({ ti, ii }));
    }
  });
  const keepSet = new Set(
    imgLocations.slice(-maxLiveImages).map((loc) => `${loc.ti}:${loc.ii}`)
  );

  return turns.map((turn, ti) => {
    if (!turn.images || turn.images.length === 0) {
      return { role: turn.role, content: turn.content };
    }
    const keptUrls = [];
    let droppedCount = 0;
    turn.images.forEach((url, ii) => {
      if (keepSet.has(`${ti}:${ii}`)) {
        keptUrls.push(url);
      } else {
        droppedCount += 1;
      }
    });

    const prefix = droppedCount > 0 ? '[ранее прикреплено фото] ' : '';
    const text = (prefix + (turn.content || '')).trim();
    if (keptUrls.length === 0) {
      return { role: turn.role, content: text || '[прикреплено фото]' };
    }

    return {
      role: turn.role,
      content: [
        ...keptUrls.map((url) => ({ type: 'image_url', image_url: { url } })),
        { type: 'text', text: text || 'Посмотри на это фото.' },
      ],
    };
  });
}

export function endsWithQuestion(text) {
  if (!text) return false;
  // Strip trailing *action* blocks and closing quotes/spaces
  const cleaned = String(text)
    .replace(/(?:\s*\*[^*\n]{1,220}\*\s*)+$/g, ' ')
    .replace(/[\s"'»”’)]+$/g, '')
    .trim();
  return cleaned.endsWith('?');
}

function extractNgrams(text, n = 6) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .match(/[а-яa-z0-9]+/g) || [];
  const grams = [];
  for (let i = 0; i <= words.length - n; i++) {
    grams.push(words.slice(i, i + n).join(' '));
  }
  return grams;
}

export function detectReplyIssues(reply, lastUserText = '', character = {}, recentAssistantMessages = [], llmConfig = {}) {
  const issues = [];
  if (!reply) return issues;

  const isEn = detectCharacterLanguage(character, lastUserText) === 'en';
  const withoutUrls = String(reply).replace(/https?:\/\/\S+/gi, ' ');
  const allowedLatin = extractAllowedLatinTokens(lastUserText, character);

  if (!isEn) {
    // Mixed Cyrillic+Latin word (e.g. "ненormalной")
    const mixedTokens = withoutUrls.match(/[А-Яа-яЁё]+[A-Za-z]+|[A-Za-z]+[А-Яа-яЁё]+/g) || [];
    if (mixedTokens.length > 0) {
      issues.push(`mixed_script:${mixedTokens.slice(0, 3).join(',')}`);
    }

    // Stray English words (length >= 2) not present in user's prompt or nicknames
    const latinWords = withoutUrls.match(/(?<![А-Яа-яЁёA-Za-z0-9_])[A-Za-z][A-Za-z0-9_-]+(?![А-Яа-яЁёA-Za-z0-9_])/g) || [];
    const strayLatin = latinWords.filter((w) => !allowedLatin.has(w.toLowerCase()));
    if (strayLatin.length > 0) {
      issues.push(`english_words:${strayLatin.slice(0, 4).join(',')}`);
    }
  }

  // AI-assistant / robotic phrasing
  const slopHits = AI_SLOP_PATTERNS.filter((re) => re.test(reply));
  if (slopHits.length > 0) {
    issues.push('ai_slop');
  }

  // Broken markup, syllable stutters & garbled Russian artifacts
  const hasSyllableStutter = /([а-яё]{2,4})\1{2,}/i.test(reply);
  const hasLeftoverEmoji = /\p{Extended_Pictographic}/u.test(reply);
  const hasBrokenMarkup =
    hasSyllableStutter ||
    hasLeftoverEmoji ||
    /[.!?…]\)\s*\*|\)\)\s*\*|[а-яё]{3,}[.,!?]\)\s*(?=[а-яё*"]|$)/i.test(reply) ||
    /(?:сяся|лаше|щетски|тоббео|глазашин|илище|местами\s+место|что-что\s+то|чего-[а-яё]{2,}|чего-\s+[а-яё]*верх)/i.test(reply);
  if (hasBrokenMarkup) {
    issues.push('broken_markup');
  }

  // Repetition loop detection: configurable N-gram phrase within reply / last 8 turns (0 = disabled)
  const ngramN = llmConfig.repetitionNgramSize !== undefined ? Math.round(Number(llmConfig.repetitionNgramSize)) : 5;
  if (ngramN > 0) {
    const replyGrams = extractNgrams(reply, ngramN);
    let hasLoop = false;
    if (replyGrams.length > 0) {
      const seenInReply = new Set();
      for (const g of replyGrams) {
        if (seenInReply.has(g)) {
          hasLoop = true;
          break;
        }
        seenInReply.add(g);
      }
      if (!hasLoop && Array.isArray(recentAssistantMessages) && recentAssistantMessages.length > 0) {
        const prevSet = new Set();
        for (const prev of recentAssistantMessages.slice(-8)) {
          for (const g of extractNgrams(prev, ngramN)) prevSet.add(g);
        }
        if (replyGrams.some((g) => prevSet.has(g))) {
          hasLoop = true;
        }
      }
    }
    if (hasLoop) {
      issues.push('repetition_loop');
    }
  }

  // Leftover *action* narration in pure messenger mode
  if (character?.pureMessengerMode !== false && /\*[^*\n]{2,180}\*/.test(reply)) {
    issues.push('asterisks');
  }

  // Excessive ellipsis spam ("..." after every few words)
  const ellLimit = llmConfig.ellipsisMaxCount !== undefined ? Number(llmConfig.ellipsisMaxCount) : 4;
  if (ellLimit > 0 && (String(reply).match(/\.{2,}|…/g) || []).length >= ellLimit + 1) {
    issues.push('ellipsis_spam');
  }

  // Question-burst interrogation guard (4+ questions in a short/medium message)
  const userAskedForQuestions = /спроси|задай\s+вопрос|опроси/i.test(String(lastUserText || ''));
  if (!userAskedForQuestions && String(reply).length <= 420 && (String(reply).match(/\?/g) || []).length >= 4) {
    issues.push('question_burst');
  }

  // Question-streak guard: avoid ending consecutive assistant replies with a question
  const antiQ = llmConfig.antiQuestionStreak !== false;
  const lastAssistant =
    Array.isArray(recentAssistantMessages) && recentAssistantMessages.length > 0
      ? recentAssistantMessages[recentAssistantMessages.length - 1]
      : null;
  if (antiQ && !userAskedForQuestions && lastAssistant && endsWithQuestion(lastAssistant) && endsWithQuestion(reply)) {
    issues.push('trailing_question');
  }

  return issues;
}

export function applyDeterministicRussianClean(text, character = {}, llmConfig = {}) {
  if (!text) return '';
  let out = String(text);
  // Strip all Unicode emojis, variation selectors and zero-width joiners when enabled
  if (llmConfig.stripEmojis !== false) {
    out = out
      .replace(/\p{Extended_Pictographic}/gu, '')
      .replace(/[\uFE0F\u200D]/g, '');
  }
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.!?…])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
  // Collapse syllable-stutter seizures (e.g. "маленькиечикикикикикики" -> "маленькиечи")
  out = out.replace(/([а-яё]{2,4})\1{2,}/gi, '$1');
  // Normalize smart/mixed quotation marks
  out = out.replace(/[„“”]/g, '"');
  // Fix broken action punctuation like ".)*", "))*", ")*"
  out = out
    .replace(/([.!?…])\)\s*\*/g, '$1*')
    .replace(/\)\)+\s*\*/g, '*')
    .replace(/(\s)\)\s*\*/g, '$1*');

  if (character?.userGender === 'male') {
    out = out.replace(/([А-Яа-яЁё]+)\((?:а|ла|ась|лась)\)/gi, '$1');
  } else if (character?.userGender === 'female') {
    out = out.replace(/([А-Яа-яЁё]+)\((а|ла|ась|лась)\)/gi, '$1$2');
  }
  out = normalizeExcessiveEllipses(out, {
    pureMode: character?.pureMessengerMode !== false,
    maxEllipses: llmConfig.ellipsisMaxCount !== undefined ? llmConfig.ellipsisMaxCount : 4,
  });
  out = normalizeCalmPunctuation(out, {
    maxExclamations: llmConfig.calmExclamationLimit !== undefined ? llmConfig.calmExclamationLimit : 7,
  });
  if (character?.pureMessengerMode !== false && llmConfig.smoothChoppyPeriods !== false && detectCharacterLanguage(character) !== 'en') {
    out = smoothChoppyMessengerPeriods(out, character, { stripFinalPeriod: false });
  }
  return out;
}

export function stripTackedOnTrailingQuestion(text) {
  if (!text || !endsWithQuestion(text)) return null;
  // Find the last sentence ending (. ! …) before a trailing question sentence
  const src = String(text).trim();
  const match = src.match(/^([\s\S]*[.!…]["»”’)]*(?:\s*\*[^*\n]{1,220}\*)?)\s+[^.!?\n]*\?["»”’)]*(?:\s*\*[^*\n]{1,220}\*)?$/);
  if (!match) return null;
  const trimmed = match[1].trim();
  if (trimmed.length < 20) return null;
  return trimmed;
}

async function rewriteToNaturalRussian(
  character,
  draftReply,
  lastUserText,
  issues,
  llmConfig,
  recentTurns = [],
  signal = null
) {
  const userLabel = character.userName ? `с ${character.userName}` : 'с близким другом';
  const pureMode = character.pureMessengerMode !== false;
  const formatRule = pureMode
    ? '- БЕЗ действий в звёздочках (*...*) и БЕЗ кавычек.'
    : '- Пиши в формате `"простая разговорная речь," *обычное живое действие.*` — сохраняй уместную длину и детали.';

  const noQuestionRule = issues.includes('trailing_question')
    ? '- Убери вопрос в конце сообщения — закончи утверждением, эмоцией или действием.'
    : '';

  const calmRewriteRule =
    issues.includes('question_burst') || issues.includes('ellipsis_spam') || issues.includes('repetition_loop')
      ? '- Убери панику, зацикленные повторы и спам многоточиями, но сохрани живые эмоции, тепло и естественный характер.'
      : '';

  const systemPrompt = [
    `Ты — ${character.name}. Перепиши черновик чистым, грамотным и живым русским языком, как общаются ${userLabel}.`,
    '- ТОЛЬКО правильный русский язык, без искажённых слов, опечаток, повторов и латиницы (кроме ников).',
    '- Сохраняй эмоции, тепло, юмор, игривость и живую интонацию — НЕ делай ответ сухим, плоским или телеграфным.',
    '- Не дроби текст на короткие рубленые фразы через точку — связывай мысли плавно запятыми, тире и союзами.',
    '- Отвечай прямо и по делу на последнее сообщение собеседника. Не повторяй фразы из прошлых реплик.',
    '- Не путай, кто что сказал («я» — ты, «ты» — собеседник).',
    noQuestionRule,
    calmRewriteRule,
    formatRule,
    '- Верни только готовое сообщение.',
  ]
    .filter(Boolean)
    .join('\n');

  const contextLines = Array.isArray(recentTurns) && recentTurns.length > 0
    ? recentTurns.slice(-6).map((m) => {
        const who = m.role === 'assistant' ? character.name : (character.userName || 'Собеседник');
        return `${who}: ${String(m.content || '').slice(0, 300)}`;
      })
    : [];

  const userPrompt = [
    contextLines.length > 0 ? 'Последние реплики:\n' + contextLines.join('\n') : '',
    lastUserText ? `Последнее сообщение собеседника: ${lastUserText}` : '',
    `Черновик: ${draftReply}`,
    '',
    'Перепиши естественно только по-русски:',
  ]
    .filter(Boolean)
    .join('\n\n');

  const rewrittenRaw = await postChatCompletion(
    llmConfig,
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    {
      temperature: llmConfig.rewriteTemperature !== undefined ? Number(llmConfig.rewriteTemperature) : 0.62,
      maxTokens: Math.max(512, Math.min(Number(llmConfig.maxTokens) || 768, 1024)),
      repeatPenalty: 1.03,
      signal,
    }
  );

  let cleaned =
    character.pureMessengerMode !== false
      ? cleanPureMessengerReply(rewrittenRaw, character.name)
      : stripThinkingTags(rewrittenRaw);

  if (!cleaned) return null;
  return applyDeterministicRussianClean(cleaned, character, llmConfig);
}

async function applyStyleGuard(
  character,
  rawReply,
  lastUserText,
  recentAssistantTexts,
  llmConfig,
  recentTurns,
  signal = null
) {
  if (signal?.aborted) throw createAbortError();
  let cleaned =
    character.pureMessengerMode !== false
      ? cleanPureMessengerReply(rawReply, character.name)
      : stripThinkingTags(rawReply);
  if (!cleaned) {
    throw new Error('Модель вернула пустой ответ');
  }

  cleaned = applyDeterministicRussianClean(cleaned, character, llmConfig);
  const issues = detectReplyIssues(cleaned, lastUserText, character, recentAssistantTexts, llmConfig);
  if (issues.length === 0) return cleaned;

  // Deterministic fix when the ONLY issue is a tacked-on trailing question
  if (issues.length === 1 && issues[0] === 'trailing_question') {
    const trimmedQ = stripTackedOnTrailingQuestion(cleaned);
    if (trimmedQ) {
      console.log(`[Style] ${character.name}: stripped tacked-on trailing question`);
      return trimmedQ;
    }
  }

  if (llmConfig.autoStyleRewrite === false || detectCharacterLanguage(character, lastUserText) === 'en') return cleaned;

  if (signal?.aborted) throw createAbortError();
  console.log(`[Style] ${character.name}: auto-rewrite (${issues.join(', ')})`);
  try {
    const rewritten = await rewriteToNaturalRussian(
      character,
      cleaned,
      lastUserText,
      issues,
      llmConfig,
      recentTurns,
      signal
    );
    if (!rewritten) return cleaned;
    const newIssues = detectReplyIssues(rewritten, lastUserText, character, recentAssistantTexts, llmConfig);
    // Strict acceptance gate: NEVER accept a rewrite that is not strictly cleaner!
    if (newIssues.length < issues.length) {
      return rewritten;
    }
    console.log(
      `[Стиль] ${character.name}: автокоррекция отклонена (${newIssues.length} >= ${issues.length}), оставлен оригинал`
    );
    return cleaned;
  } catch (err) {
    if (err?.aborted || signal?.aborted) throw createAbortError();
    return cleaned;
  }
}

export function getRussianTimeOfDay(date = new Date()) {
  const h = date.getHours();
  if (h >= 0 && h < 5) return 'глубокая ночь';
  if (h >= 5 && h < 7) return 'раннее утро';
  if (h >= 7 && h < 12) return 'утро';
  if (h >= 12 && h < 17) return 'день';
  if (h >= 17 && h < 22) return 'вечер';
  return 'поздний вечер';
}

export function isWeekend(date = new Date()) {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function formatRelativeMomentRussian(ts, nowMs = Date.now()) {
  const d = new Date(ts);
  const now = new Date(nowMs);
  const timeInfo = formatRussianTimestamp(ts);
  const tod = getRussianTimeOfDay(d);

  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((dayStart - targetDayStart) / 86_400_000);

  if (diffDays === 0) return `сегодня в ${timeInfo.time} (${tod})`;
  if (diffDays === 1) return `вчера в ${timeInfo.time} (${tod})`;
  if (diffDays === 2) return `позавчера в ${timeInfo.time} (${tod})`;
  return `${timeInfo.dayMonth}, ${timeInfo.time} (${tod})`;
}

export function buildTemporalContext(historyMessages = [], { now = Date.now(), isHeartbeat = false } = {}) {
  const nowDate = new Date(now);
  const nowInfo = formatRussianTimestamp(now);
  const tod = getRussianTimeOfDay(nowDate);

  const lines = [
    `Сейчас ${nowInfo.time} (${tod}).`,
  ];

  // Determine the message immediately preceding the current turn
  let prevMsg = null;
  let refTs = now;
  if (Array.isArray(historyMessages) && historyMessages.length > 0) {
    if (isHeartbeat) {
      prevMsg = historyMessages[historyMessages.length - 1];
      refTs = now;
    } else if (historyMessages.length >= 2) {
      const latest = historyMessages[historyMessages.length - 1];
      prevMsg = historyMessages[historyMessages.length - 2];
      refTs = Number(latest?.createdAt) || now;
    }
  }

  if (prevMsg?.createdAt) {
    const gapMs = Math.max(0, refTs - Number(prevMsg.createdAt));
    const whenText = formatRelativeMomentRussian(prevMsg.createdAt, now);
    if (gapMs < 2 * 60_000) {
      lines.push(`Пауза до этого сообщения: меньше 2 минут (живой диалог идёт прямо сейчас).`);
    } else if (gapMs < 25 * 60_000) {
      lines.push(`Пауза: ${formatElapsedRussian(gapMs)} (предыдущее сообщение — ${whenText}).`);
    } else if (gapMs < 6 * 3600_000) {
      lines.push(`Прошла заметная пауза: ${formatElapsedRussian(gapMs)} (до этого общались ${whenText}).`);
    } else {
      lines.push(`Прошла долгая пауза: ${formatElapsedRussian(gapMs)} (до этого общались ${whenText}). Учитывай, что время с прошлого разговора прошло реально.`);
    }
  } else {
    lines.push('Предыдущих сообщений в этом окне нет.');
  }

  // Summarize activity today vs earlier days (keeps assistant turns clean without [HH:MM] prefixes)
  if (Array.isArray(historyMessages) && historyMessages.length > 0) {
    const todayKey = nowDate.toDateString();
    const todayCount = historyMessages.filter(
      (m) => m.createdAt && new Date(m.createdAt).toDateString() === todayKey
    ).length;
    const earlierCount = historyMessages.length - todayCount;
    if (todayCount > 0 && earlierCount > 0) {
      lines.push(`В текущей ленте: ${earlierCount} сообщ. с прошлых дней и ${todayCount} сообщ. за сегодня.`);
    } else if (todayCount > 0) {
      lines.push(`Вся текущая лента (${todayCount} сообщ.) — за сегодня.`);
    } else {
      lines.push(`Последнее сообщение было раньше сегодняшнего дня (за сегодня пока 0 сообщ.).`);
    }
  }

  lines.push(
    'Не упоминай вслух время суток, день недели и дату, если собеседник сам об этом не спросил.'
  );

  return lines.join('\n');
}

const ROOM_SPOT_LABELS_RU = {
  left: 'у левой стороны комнаты',
  center: 'в центре комнаты',
  right: 'у правой стороны комнаты',
  window: 'у окна',
};

const ROOM_SPOT_LABELS_EN = {
  left: 'on the left side of the room',
  center: 'in the center of the room',
  right: 'on the right side of the room',
  window: 'by the window',
};

export function describeRoomDiff(prevRoom, nextRoom, lang = 'en') {
  const prev = prevRoom && typeof prevRoom === 'object' ? prevRoom : {};
  const next = nextRoom && typeof nextRoom === 'object' ? nextRoom : {};
  const isRu = lang === 'ru';
  const changes = [];

  if (next.outfit && prev.outfit !== next.outfit) {
    const customList = Array.isArray(next.customOutfits) ? next.customOutfits : [];
    const custom = customList.find((o) => o.id === next.outfit);
    const label = custom ? (custom.description || custom.label) : next.outfit;
    changes.push(isRu ? `сменил наряд на «${label}»` : `changed outfit to "${label}"`);
  }

  if (next.hairAccessory !== undefined && prev.hairAccessory !== next.hairAccessory) {
    if (next.hairAccessory === 'none') {
      changes.push(isRu ? 'снял аксессуар' : 'removed the accessory');
    } else {
      const customAccs = Array.isArray(next.customAccessories) ? next.customAccessories : [];
      const customA = customAccs.find((a) => a.id === next.hairAccessory);
      const acc = customA ? (customA.description || customA.label) : next.hairAccessory;
      changes.push(isRu ? `добавил аксессуар «${acc}»` : `put on "${acc}"`);
    }
  }

  if (next.characterSpot && prev.characterSpot !== next.characterSpot) {
    const spotMap = isRu ? ROOM_SPOT_LABELS_RU : ROOM_SPOT_LABELS_EN;
    const spot = spotMap[next.characterSpot] || next.characterSpot;
    changes.push(isRu ? `переместил тебя ${spot}` : `moved you ${spot}`);
  }

  if (next.weather && prev.weather !== next.weather) {
    changes.push(
      next.weather === 'rain'
        ? (isRu ? 'включил дождь за окном' : 'turned on rain outside')
        : (isRu ? 'убрал дождь за окном' : 'cleared the weather outside')
    );
  }

  if (typeof next.fairyLights === 'boolean' && Boolean(prev.fairyLights) !== next.fairyLights) {
    changes.push(
      next.fairyLights
        ? (isRu ? 'включил гирлянду' : 'turned on fairy lights')
        : (isRu ? 'выключил гирлянду' : 'turned off fairy lights')
    );
  }

  if ((next.customBackgroundUrl || '') !== (prev.customBackgroundUrl || '')) {
    changes.push(
      next.customBackgroundUrl
        ? (isRu ? 'обновил фон комнаты' : 'updated the room background')
        : (isRu ? 'сбросил фон комнаты' : 'reset the room background')
    );
  }

  const prevCustom = Array.isArray(prev.customItems) ? prev.customItems : [];
  const nextCustom = Array.isArray(next.customItems) ? next.customItems : [];
  const prevById = new Map(prevCustom.map((it) => [it.id, it]));
  for (const nit of nextCustom) {
    if (!nit || !nit.id) continue;
    const pit = prevById.get(nit.id);
    if (!pit) {
      changes.push(isRu ? `добавил «${nit.label}»` : `added "${nit.label}"`);
    } else if (Boolean(pit.visible) !== Boolean(nit.visible)) {
      changes.push(
        nit.visible
          ? (isRu ? `показал «${nit.label}»` : `showed "${nit.label}"`)
          : (isRu ? `убрал «${nit.label}»` : `hid "${nit.label}"`)
      );
    } else if (nit.visible && Math.abs((Number(nit.x) || 0) - (Number(pit.x) || 0)) >= 6) {
      changes.push(isRu ? `переставил «${nit.label}»` : `moved "${nit.label}"`);
    }
  }

  return changes;
}

export function buildRoomContextLine(character) {
  const room = character?.roomState;
  if (!room || typeof room !== 'object') return '';

  const customOutfits = Array.isArray(room.customOutfits) ? room.customOutfits : [];
  const customAccs = Array.isArray(room.customAccessories) ? room.customAccessories : [];
  const customItemsVisible = (Array.isArray(room.customItems) ? room.customItems : [])
    .filter((it) => it && it.visible && it.label)
    .map((it) => it.label);

  const customOutfit = customOutfits.find((o) => o.id === room.outfit);
  const customAcc = customAccs.find((a) => a.id === room.hairAccessory);

  // Empty room -> inject nothing at all
  if (!customOutfit && !customAcc && customItemsVisible.length === 0 && !room.customBackgroundUrl) {
    return '';
  }

  const isEn = detectCharacterLanguage(character) === 'en';
  const parts = [];
  const spotMap = isEn ? ROOM_SPOT_LABELS_EN : ROOM_SPOT_LABELS_RU;
  const spot = spotMap[room.characterSpot] || spotMap.center;
  parts.push(isEn ? `Right now you are ${spot}` : `Сейчас ты ${spot}`);

  if (customOutfit) {
    const desc = customOutfit.description || customOutfit.label;
    parts.push(isEn ? `wearing ${desc}` : `в «${desc}»`);
  }
  if (customAcc) {
    const acc = customAcc.description || customAcc.label;
    parts.push(isEn ? `with ${acc}` : `с «${acc}»`);
  }
  if (customItemsVisible.length > 0) {
    parts.push(
      isEn
        ? `surrounded by: ${customItemsVisible.join(', ')}`
        : `рядом в комнате: ${customItemsVisible.join(', ')}`
    );
  }
  if (room.weather === 'rain') {
    parts.push(isEn ? 'rain outside' : 'за окном дождь');
  }
  if (room.fairyLights) {
    parts.push(isEn ? 'fairy lights glowing' : 'горит гирлянда');
  }

  return `${parts.join(', ')}.`;
}

export function buildOrderedSystemPrompt(character, memoryContext, extraLines = [], temporalBlock = null, llmConfig = {}) {
  const sections = [];
  const isEn = detectCharacterLanguage(character) === 'en';

  // 1. System prompt & character card
  const genderRule = isEn
    ? (character.userGender === 'male'
        ? 'Address the user naturally using masculine pronouns (he/him) when referring to them.'
        : character.userGender === 'female'
          ? 'Address the user naturally using feminine pronouns (she/her) when referring to them.'
          : '')
    : (character.userGender === 'male'
        ? `Обращайся к собеседнику на «ты» в мужском роде («ты сказал», «ты сделал», «ты напомнил»). Никогда не называй его словом «парень» или «партнёр» и не пиши скобки вроде «сказал(а)».`
        : character.userGender === 'female'
          ? `Собеседница (${character.userName || 'пользователь'}) — девушка. Всегда обращайся к ней строго в женском роде («ты сказала», «ты напомнила», «ты сделала»). Никогда не пиши скобки вроде «напомнил(а)» или «был(а)».`
          : '');

  const cleanedSystemPrompt = character.systemPrompt
    ? String(character.systemPrompt)
        .split(/\r?\n/)
        .filter((line) => !/^\s*-\s*Сама выбирай длину ответа/i.test(line))
        .join('\n')
        .trim()
    : '';

  const pureRuleText =
    String(llmConfig.pureMessengerRuleOverride || '').trim() ||
    (isEn ? PURE_MESSENGER_RULE_EN : PURE_MESSENGER_RULE);
  const actionRuleText =
    String(llmConfig.roleplayActionRuleOverride || '').trim() ||
    (isEn ? ROLEPLAY_ACTION_STYLE_RULE_EN : ROLEPLAY_ACTION_STYLE_RULE);

  const identityParts = isEn
    ? [
        `Your name is ${character.name}.`,
        character.userName ? `The user's name is ${character.userName}.` : '',
        genderRule,
        character.persona ? `Persona & backstory:\n${character.persona}` : '',
        cleanedSystemPrompt,
        character.pureMessengerMode !== false ? pureRuleText : actionRuleText,
      ].filter(Boolean)
    : [
        `Тебя зовут ${character.name}.`,
        character.userName ? `Собеседника (пользователя) зовут ${character.userName}.` : '',
        genderRule,
        character.persona ? `Личность и характер:\n${character.persona}` : '',
        cleanedSystemPrompt,
        character.pureMessengerMode !== false ? pureRuleText : actionRuleText,
      ].filter(Boolean);
  sections.push(identityParts.join('\n\n'));

  if (llmConfig.injectRoomContext !== false) {
    const roomLine = buildRoomContextLine(character);
    if (roomLine) {
      sections.push(roomLine);
    }
  }

  // 2. Блок «Что я знаю о пользователе» (Core Memory)
  if (memoryContext?.factsBlock) {
    sections.push(memoryContext.factsBlock);
  }

  // 3. Блок «Что было раньше» (Episodic Summaries + FTS5)
  if (memoryContext?.summariesBlock) {
    sections.push(memoryContext.summariesBlock);
  }

  // 4. Текущее локальное время, время суток, паузы и день недели
  if (temporalBlock && llmConfig.injectTemporalContext !== false) {
    sections.push(temporalBlock);
  }

  for (const line of extraLines) {
    if (line) sections.push(line);
  }

  return sections.join('\n\n');
}

export async function generateChatReply(
  character,
  historyMessages,
  llmConfig,
  memoryContext = {},
  extraPromptLines = [],
  signal = null
) {
  return enqueueLlmTask(async () => {
    const lastUserMsg = [...historyMessages].reverse().find((m) => m.role === 'user');
    const lastUserText = lastUserMsg?.content || '';
    const longRequested = wantsLongReply(lastUserText);

    const isEn = detectCharacterLanguage(character, lastUserText) === 'en';
    const temporalBlock = buildTemporalContext(historyMessages, { isHeartbeat: false });
    const defaultShortDirective = isEn
      ? 'Reply length now: write like a real chat message — 1–3 natural, flowing sentences (a couple of lines), warm and expressive, without chopping every thought with periods.'
      : 'Длина ответа сейчас: пиши как в живом чате — 1–3 плавные, связанные фразы (пара строчек), с теплом и интонацией, НЕ руби текст на короткие фразы через точку.';
    const defaultLongDirective = isEn
      ? 'The user asked for a detailed reply — write freely and thoroughly across multiple paragraphs if helpful.'
      : 'Пользователь попросил подробный/развёрнутый ответ — пиши свободно, подробно и детально, можно в несколько абзацев.';
    const lengthDirective = longRequested
      ? (String(llmConfig.longLengthDirectiveOverride || '').trim() || defaultLongDirective)
      : (String(llmConfig.shortLengthDirectiveOverride || '').trim() || defaultShortDirective);
    const extra = [
      isEn
        ? 'Reply only in character, without name prefixes or timestamps.'
        : 'Отвечай только от своего лица, без префиксов имени и без меток времени.',
      lengthDirective,
      ...(Array.isArray(extraPromptLines) ? extraPromptLines : []),
    ].filter(Boolean);
    const systemPrompt = buildOrderedSystemPrompt(
      character,
      memoryContext,
      extra,
      temporalBlock,
      llmConfig
    );

    const trimmed = trimMessagesToContext(
      systemPrompt,
      historyMessages,
      llmConfig.contextLimit,
      llmConfig.maxTokens,
      llmConfig.promptTokenBudget
    );

    const recentAssistantTexts = historyMessages
      .filter((m) => m.role === 'assistant')
      .slice(-8)
      .map((m) => m.content);
    const promptHistory = normalizeTurnsForChatTemplate(
      sanitizeHistoryForPrompt(trimmed, character, {
        compactLength: !longRequested,
        compactMaxChars: llmConfig.compactHistoryMaxChars ?? 260,
        llmConfig,
      })
    );

    const maxLiveImages = llmConfig.visionMaxImages !== undefined ? Number(llmConfig.visionMaxImages) : 2;
    const messages = [
      { role: 'system', content: systemPrompt },
      ...buildOpenAiVisionMessages(promptHistory, maxLiveImages),
    ];

    const shortCap = Number(llmConfig.shortMaxTokens) || 260;
    const longCap = Number(llmConfig.longMaxTokens) || 768;
    const effectiveMaxTokens = longRequested
      ? Math.max(Number(llmConfig.maxTokens) || longCap, longCap)
      : Math.min(Number(llmConfig.maxTokens) || shortCap, shortCap);

    const raw = await postChatCompletion(llmConfig, messages, {
      maxTokens: effectiveMaxTokens,
      signal,
    });
    const reply = await applyStyleGuard(
      character,
      raw,
      lastUserText,
      recentAssistantTexts,
      llmConfig,
      trimmed,
      signal
    );
    let finalReply = longRequested ? reply : trimToCompleteSentence(reply);
    if (!longRequested && character?.pureMessengerMode !== false && llmConfig.smoothChoppyPeriods !== false) {
      finalReply = smoothChoppyMessengerPeriods(finalReply, character, { stripFinalPeriod: true });
    }
    return finalReply;
  }, signal);
}

export async function generateContinuation(
  character,
  historyMessages,
  llmConfig,
  memoryContext = {},
  signal = null
) {
  return enqueueLlmTask(async () => {
    const isEn = detectCharacterLanguage(character) === 'en';
    const temporalBlock = buildTemporalContext(historyMessages, { isHeartbeat: true });
    const shortDir =
      String(llmConfig.shortLengthDirectiveOverride || '').trim() ||
      (isEn
        ? 'Reply length now: write like a real chat message — 1–3 natural, flowing sentences (a couple of lines), warm and expressive.'
        : 'Длина ответа сейчас: пиши как в живом чате — 1–3 плавные, связанные фразы (пара строчек), с теплом и интонацией, НЕ руби текст на короткие фразы через точку.');
    const systemPrompt = buildOrderedSystemPrompt(
      character,
      memoryContext,
      [
        isEn
          ? 'Reply only in character, without name prefixes or timestamps.'
          : 'Отвечай только от своего лица, без префиксов имени и без меток времени.',
        shortDir,
      ],
      temporalBlock,
      llmConfig
    );

    const trimmed = trimMessagesToContext(
      systemPrompt,
      historyMessages,
      llmConfig.contextLimit,
      llmConfig.maxTokens,
      llmConfig.promptTokenBudget
    );

    const continuationCue = {
      role: 'user',
      content: isEn
        ? '*(quietly waits to see what you say next)*'
        : '*(молча ждёт, что ты скажешь дальше)*',
    };

    const promptHistory = normalizeTurnsForChatTemplate([
      ...sanitizeHistoryForPrompt(trimmed, character, {
        compactLength: true,
        compactMaxChars: llmConfig.compactHistoryMaxChars ?? 260,
        llmConfig,
      }),
      continuationCue,
    ]);

    const shortCap = Number(llmConfig.shortMaxTokens) || 260;
    const raw = await postChatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        ...promptHistory,
      ],
      {
        maxTokens: Math.min(Number(llmConfig.maxTokens) || shortCap, shortCap),
        signal,
      }
    );

    const recentAssistantTexts = historyMessages
      .filter((m) => m.role === 'assistant')
      .slice(-8)
      .map((m) => m.content);
    const reply = await applyStyleGuard(
      character,
      raw,
      '',
      recentAssistantTexts,
      llmConfig,
      trimmed,
      signal
    );
    let finalReply = trimToCompleteSentence(reply);
    if (character?.pureMessengerMode !== false) {
      finalReply = smoothChoppyMessengerPeriods(finalReply, character, { stripFinalPeriod: true });
    }
    return finalReply;
  }, signal);
}

export async function generateRoomReaction(
  character,
  historyMessages,
  changes = [],
  llmConfig,
  memoryContext = {},
  signal = null
) {
  return enqueueLlmTask(async () => {
    const cleanChanges = (Array.isArray(changes) ? changes : [])
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .slice(0, 12);
    const isEn = detectCharacterLanguage(character) === 'en';
    const userLabel = character.userName || (isEn ? 'the user' : 'собеседник');
    const temporalBlock = buildTemporalContext(historyMessages, { isHeartbeat: true });
    const reactionRules = isEn
      ? [
          `${userLabel} just changed something in your room.`,
          'React naturally and warmly in character (1–3 short flowing sentences).',
          character.pureMessengerMode !== false
            ? 'Write only direct speech without asterisks or quotes.'
            : 'Use vivid actions in asterisks (*...*) and spoken dialogue in quotes ("...").',
          'Do not list the changes like a checklist and never sound like an assistant.',
          'Reply only in character, without name prefixes or timestamps.',
        ]
      : [
          `Только что ${userLabel} поменял обстановку или твой образ в твоей комнате.`,
          'Отреагируй живо и естественно в своём характере (1–3 коротких плавных фразы).',
          character.pureMessengerMode !== false
            ? 'Пиши только прямой речью без звёздочек и кавычек.'
            : 'Используй живые действия в звёздочках (*...*) и разговорную речь в кавычках ("...").',
          'Не перечисляй изменения списком и не звучи как помощник или нейросеть.',
          'Отвечай только от своего лица, без префиксов имени и без меток времени.',
        ];

    const systemPrompt = buildOrderedSystemPrompt(
      character,
      memoryContext,
      reactionRules,
      temporalBlock,
      llmConfig
    );

    const trimmed = trimMessagesToContext(
      systemPrompt,
      historyMessages,
      llmConfig.contextLimit,
      llmConfig.maxTokens,
      llmConfig.promptTokenBudget
    );

    const eventText = isEn
      ? `*(${userLabel} just changed in your room: ${cleanChanges.join('; ')})*`
      : `*(${userLabel} только что изменил в твоей комнате: ${cleanChanges.join('; ')})*`;
    const eventCue = {
      role: 'user',
      content: eventText,
    };

    const promptHistory = normalizeTurnsForChatTemplate([
      ...sanitizeHistoryForPrompt(trimmed, character),
      eventCue,
    ]);

    const raw = await postChatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        ...promptHistory,
      ],
      { signal }
    );

    const recentAssistantTexts = historyMessages
      .filter((m) => m.role === 'assistant')
      .slice(-8)
      .map((m) => m.content);

    return applyStyleGuard(
      character,
      raw,
      eventText,
      recentAssistantTexts,
      llmConfig,
      trimmed,
      signal
    );
  }, signal);
}

function tryLenientJsonParse(rawText) {
  const cleaned = stripThinkingTags(rawText);
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;

  const slice = cleaned.slice(start, end + 1);
  // Escape literal newlines/tabs inside JSON string literals & strip trailing commas
  let inString = false;
  let escaped = false;
  let repaired = '';
  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (escaped) {
      repaired += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      repaired += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      repaired += ch;
      continue;
    }
    if (inString && (ch === '\n' || ch === '\r' || ch === '\t')) {
      repaired += ch === '\n' ? '\\n' : ch === '\r' ? '' : '\\t';
      continue;
    }
    repaired += ch;
  }
  repaired = repaired.replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(repaired);
  } catch {
    return null;
  }
}

export function parseHeartbeatJson(rawText, heartbeatSettings, { forceSend = false } = {}) {
  const minM = heartbeatSettings.minIntervalMinutes || 5;
  const maxM = heartbeatSettings.maxIntervalMinutes || 240;
  const defM = heartbeatSettings.defaultIntervalMinutes || 30;
  const clampMinutes = (val) => {
    const num = Number(val);
    return Number.isFinite(num) ? Math.round(Math.max(minM, Math.min(maxM, num))) : defM;
  };

  let parsed = extractJsonObject(rawText);
  if (!parsed || typeof parsed !== 'object') {
    parsed = tryLenientJsonParse(rawText);
  }

  if (!parsed || typeof parsed !== 'object') {
    const cleaned = stripThinkingTags(String(rawText || '')).replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
    // Regex fallback for almost-JSON output (e.g. unescaped quotes inside message)
    const actionMatch = cleaned.match(/"action"\s*:\s*"(SEND|WAIT)"/i);
    if (actionMatch) {
      const nextMatch = cleaned.match(/"next_?check_?minutes"\s*:\s*(\d+)/i);
      const msgMatch = cleaned.match(/"message"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"[a-z_]+"|\})/i);
      const rawAct = actionMatch[1].toUpperCase();
      const msg = msgMatch ? msgMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim() : '';
      const action = rawAct === 'SEND' && msg.length > 0 ? 'SEND' : 'WAIT';
      return {
        action,
        nextCheckMinutes: clampMinutes(nextMatch ? nextMatch[1] : defM),
        message: action === 'SEND' ? msg : '',
        rawValid: true,
      };
    }

    // Plain-text wait signal
    if (/^(wait|подожд|не\s+пис|промолч)/i.test(cleaned)) {
      return {
        action: 'WAIT',
        nextCheckMinutes: defM,
        message: '',
        rawValid: true,
      };
    }

    // In forced test mode, accept clean dialogue text directly instead of failing
    if (forceSend && cleaned.length >= 2 && !cleaned.includes('{')) {
      return {
        action: 'SEND',
        nextCheckMinutes: defM,
        message: cleaned,
        rawValid: true,
      };
    }

    return {
      action: 'WAIT',
      nextCheckMinutes: defM,
      message: '',
      rawValid: false,
    };
  }

  const rawAction = String(parsed.action || 'WAIT').trim().toUpperCase();
  const nextCheckMinutes = clampMinutes(parsed.next_check_minutes ?? parsed.nextCheckMinutes);
  const message = stripThinkingTags(String(parsed.message ?? '').trim());
  const action = rawAction === 'SEND' && message.length > 0 ? 'SEND' : 'WAIT';

  return {
    action,
    nextCheckMinutes,
    message: action === 'SEND' ? message : '',
    rawValid: true,
  };
}

export async function runHeartbeatDecision(
  character,
  recentMessages,
  timeContext,
  llmConfig,
  heartbeatSettings,
  memoryContext = {},
  { forceSend = false } = {}
) {
  return enqueueLlmTask(async () => {
    const isEn = detectCharacterLanguage(character) === 'en';
    const temporalBlock = buildTemporalContext(recentMessages, { isHeartbeat: true });
    const instruction = isEn
      ? (forceSend
          ? [
              'This is a manual heartbeat test: you MUST send a short natural message in character appropriate for the time of day and chat context.',
              'Reply with STRICTLY ONE single-line valid JSON object, no markdown or explanation:',
              '{"action": "SEND", "next_check_minutes": <number>, "message": "<natural message text>"}',
              `Range for next_check_minutes: ${heartbeatSettings.minIntervalMinutes} to ${heartbeatSettings.maxIntervalMinutes}.`,
            ].join('\n')
          : [
              'Decide whether to message the user proactively right now or wait.',
              'Reply with STRICTLY ONE single-line valid JSON object, no markdown or explanation:',
              '{"action": "WAIT" | "SEND", "next_check_minutes": <number>, "message": "<text if SEND, else empty string>"}',
              `Range for next_check_minutes: ${heartbeatSettings.minIntervalMinutes} to ${heartbeatSettings.maxIntervalMinutes}.`,
              'Do not spam or loop; consider time of day, pause length, and recent messages.',
            ].join('\n'))
      : (forceSend
          ? [
              'Сейчас тестовая проверка фоновой инициативы: ОБЯЗАТЕЛЬНО напиши собеседнику живое короткое сообщение в своём характере, подходящее к текущему времени суток и контексту переписки.',
              'Отвечай СТРОГО одним валидным JSON-объектом В ОДНУ СТРОКУ без пояснений, markdown, переносов строк и неэкранированных кавычек внутри message:',
              '{"action": "SEND", "next_check_minutes": <число>, "message": "<живой текст сообщения>"}',
              `Диапазон next_check_minutes: от ${heartbeatSettings.minIntervalMinutes} до ${heartbeatSettings.maxIntervalMinutes}.`,
            ].join('\n')
          : [
              'Тебе нужно решить, стоит ли написать собеседнику первым прямо сейчас или подождать.',
              'Отвечай СТРОГО одним валидным JSON-объектом В ОДНУ СТРОКУ без пояснений, markdown, переносов строк и неэкранированных кавычек внутри message:',
              '{"action": "WAIT" | "SEND", "next_check_minutes": <число>, "message": "<текст, если SEND, иначе пустая строка>"}',
              `Диапазон next_check_minutes: от ${heartbeatSettings.minIntervalMinutes} до ${heartbeatSettings.maxIntervalMinutes}.`,
              'Не навязывайся без причины, учитывай время суток, паузу с последнего сообщения, память и контекст переписки.',
            ].join('\n'));

    const systemPrompt = buildOrderedSystemPrompt(
      character,
      memoryContext,
      [
        isEn
          ? 'This is an internal background initiative check for your private chat.'
          : 'Это внутренняя фоновая проверка твоей инициативы в личной переписке.',
        instruction,
      ],
      temporalBlock,
      llmConfig
    );

    const userLabel = character.userName || (isEn ? 'User' : 'Собеседник');
    const historyLines =
      recentMessages.length > 0
        ? recentMessages.map((m) => {
            const stamp = formatRussianTimestamp(m.createdAt).time;
            const speaker = m.role === 'assistant' ? character.name : userLabel;
            return `[${stamp}] ${speaker}: ${m.content}`;
          })
        : [isEn ? '(no messages yet)' : '(переписка пока пуста)'];

    const userPrompt = isEn
      ? [
          `Elapsed since last message: ${timeContext.elapsedText}.`,
          `Last sender: ${timeContext.lastSender}.`,
          `Your unanswered messages in a row: ${timeContext.consecutiveProactive} of ${timeContext.maxConsecutive}.`,
          !forceSend && timeContext.consecutiveProactive >= 1
            ? 'IMPORTANT: You already sent a message without a reply — do NOT repeat the same topic or worry. Either choose WAIT or share something brief and new.'
            : '',
          '',
          'Recent messages:',
          ...historyLines,
          '',
          forceSend
            ? 'Return ONLY one JSON line with action="SEND" and a natural message.'
            : 'Return ONLY one JSON decision line.',
        ].join('\n')
      : [
          `Прошло с последнего сообщения: ${timeContext.elapsedText}.`,
          `Последним писал(а): ${timeContext.lastSender}.`,
          `Твоих сообщений подряд без ответа: ${timeContext.consecutiveProactive} из ${timeContext.maxConsecutive}.`,
          !forceSend && timeContext.consecutiveProactive >= 1
            ? 'ВАЖНО: Ты уже писал(а) без ответа — НЕ повторяй прошлую тему и НЕ паникуй. Либо выбери WAIT, либо напиши коротко о чём-то новом.'
            : '',
          '',
          'Последние сообщения переписки:',
          ...historyLines,
          '',
          forceSend
            ? 'Верни ТОЛЬКО одну строку JSON с action="SEND" и подходящим сообщением.'
            : 'Верни ТОЛЬКО одну строку JSON-решения.',
        ].join('\n');

    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];

    const baseMaxTokens = Math.min(Math.max(Number(llmConfig.maxTokens) || 512, 256), 1024);
    const raw = await postChatCompletion(llmConfig, messages, {
      maxTokens: baseMaxTokens,
      temperature: forceSend
        ? Math.min(Number(llmConfig.temperature) || 0.7, 0.9)
        : Math.min(Number(llmConfig.temperature) || 0.7, 0.55),
    });

    let parsed = parseHeartbeatJson(raw, heartbeatSettings, { forceSend });
    let finalRaw = raw;

    // Automatic single strict JSON repair retry when the model didn't return valid JSON
    if (!parsed.rawValid) {
      const repairMessages = [
        {
          role: 'system',
          content:
            'Преобразуй ответ в СТРОГО один валидный JSON-объект в одну строку без пояснений и markdown. Формат: {"action": "WAIT" | "SEND", "next_check_minutes": <число>, "message": "<текст если SEND, иначе пустая строка>"}. Не используй переносы строк и двойные кавычки внутри message.',
        },
        {
          role: 'user',
          content:
            `Диапазон next_check_minutes: от ${heartbeatSettings.minIntervalMinutes} до ${heartbeatSettings.maxIntervalMinutes}.\n` +
            (forceSend ? 'Обязательно установи action="SEND" и сохрани живой текст сообщения.\n' : '') +
            `Исходный ответ:\n${stripThinkingTags(raw).slice(0, 600)}`,
        },
      ];
      try {
        const repairedRaw = await postChatCompletion(llmConfig, repairMessages, {
          maxTokens: 320,
          temperature: 0.2,
        });
        const repairedParsed = parseHeartbeatJson(repairedRaw, heartbeatSettings, { forceSend });
        if (repairedParsed.rawValid) {
          parsed = repairedParsed;
          finalRaw = repairedRaw;
        }
      } catch {
        // Keep original parse result
      }
    }

    if (parsed.action === 'SEND' && parsed.message) {
      const lastUserMsg = [...recentMessages].reverse().find((m) => m.role === 'user');
      const recentAssistantTexts = recentMessages
        .filter((m) => m.role === 'assistant')
        .slice(-8)
        .map((m) => m.content);
      parsed.message = await applyStyleGuard(
        character,
        parsed.message,
        lastUserMsg?.content || '',
        recentAssistantTexts,
        llmConfig,
        recentMessages
      );
    }
    return {
      ...parsed,
      rawPreview: stripThinkingTags(finalRaw).slice(0, 200),
    };
  });
}

export async function extractMemorySummaryAndFacts(character, existingFacts, messageBatch, llmConfig) {
  return enqueueLlmTask(async () => {
    const isEn = detectCharacterLanguage(character) === 'en';
    const factsLines =
      existingFacts.length > 0
        ? existingFacts.map((f) => `[#${f.id}] ${f.text}`)
        : [isEn ? '(no saved facts yet)' : '(список фактов пока пуст)'];

    const userLabel = character.userName || (isEn ? 'User' : 'Пользователь');
    const dialogueLines = messageBatch.map((m) => {
      const info = formatRussianTimestamp(m.createdAt);
      const speaker = m.role === 'assistant' ? character.name : userLabel;
      const imgPrefix = m.imageUrl ? (isEn ? '[sent a photo] ' : '[отправил фото] ') : '';
      return `[${info.dayMonth}, ${info.time}] ${speaker}: ${imgPrefix}${m.content}`;
    });

    const systemPrompt = isEn
      ? [
          'You are the long-term memory module for a private chat.',
          `Analyze this new segment of conversation between ${userLabel} and ${character.name}.`,
          'Write ONLY in clear natural English.',
          '1) Write a concise summary (3–6 sentences): what happened, topics discussed, mood, promises, and plans.',
          `2) Update stable facts about ${userLabel}, ${character.name}, their habits, key events, agreements, and shared topics.`,
          'Do NOT add duplicates or fleeting emotional worries, apologies, meals/sleep check-ins, or meta chatter about settings.',
          'Respond with STRICTLY ONE valid JSON object, no markdown:',
          '{"summary": "<summary>", "facts_to_add": ["<new fact>"], "facts_to_update": [{"id": <number>, "text": "<updated fact>"}], "facts_to_remove": [<id>]}',
        ].join('\n')
      : [
          'Ты — модуль долгосрочной памяти личного чата.',
          `Проанализируй новый фрагмент переписки между ${userLabel} и персонажем ${character.name}.`,
          'Пиши ТОЛЬКО на чистом русском языке, без английских слов, без опечаток со смешанным алфавитом и без упоминаний «ИИ-агент» или «программное происхождение».',
          '1) Составь краткую связную выжимку (3–6 предложений на русском): что произошло, какие темы обсудили, настроение, обещания и планы.',
          `2) Обнови список стабильных фактов о ${userLabel}, персонаже ${character.name}, их привычках, важных событиях, договорённостях и общих темах.`,
          'Не добавляй дубликаты уже известных фактов и случайные сиюминутные мелочи.',
          'НЕ добавляй в постоянные факты сиюминутные эмоции, тревоги, слёзы, извинения, переживания о еде/сне/усталости/погоде, а также мета-обсуждения длины сообщений, настроек или работы пульса.',
          'Отвечай СТРОГО одним JSON-объектом без markdown и пояснений:',
          '{"summary": "<выжимка>", "facts_to_add": ["<новый факт>"], "facts_to_update": [{"id": <число>, "text": "<обновлённый факт>"}], "facts_to_remove": [<id устаревшего факта>]}',
        ].join('\n');

    const userPrompt = isEn
      ? [
          'Current saved facts (with IDs):',
          ...factsLines,
          '',
          'Conversation segment:',
          ...dialogueLines,
          '',
          'Return strictly JSON.',
        ].join('\n')
      : [
          'Текущие сохранённые факты (с их id):',
          ...factsLines,
          '',
          'Фрагмент переписки для анализа:',
          ...dialogueLines,
          '',
          'Верни строго JSON.',
        ].join('\n');

    return postChatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        temperature: 0.3,
        maxTokens: 768,
        repeatPenalty: 1.05,
      }
    );
  });
}

export async function extractBootstrapMemory(character, notesText, existingFacts, llmConfig) {
  return enqueueLlmTask(async () => {
    const isEn = detectCharacterLanguage(character) === 'en';
    const userLabel = character.userName || (isEn ? 'User' : 'Пользователь');
    const factsLines =
      existingFacts.length > 0
        ? existingFacts.map((f) => `[#${f.id}] ${f.text}`)
        : [isEn ? '(no saved facts yet)' : '(список фактов пока пуст)'];

    const sourceText = String(notesText || '').trim() || [
      isEn ? `Character: ${character.name}` : `Персонаж: ${character.name}`,
      character.persona ? (isEn ? `Persona: ${character.persona}` : `Описание персонажа: ${character.persona}`) : '',
      isEn ? `User: ${userLabel}` : `Собеседник: ${userLabel}`,
    ].filter(Boolean).join('\n');

    const systemPrompt = isEn
      ? [
          'You are the starter memory module for a private chat.',
          `Based on the notes and persona of ${character.name}, create initial memory in English.`,
          '1) Write a concise intro summary (2–5 sentences in English).',
          '2) Extract key facts about the user, character, relationship, and plans (no duplicates).',
          'Respond with STRICTLY ONE JSON object, no markdown:',
          '{"summary": "<intro summary>", "facts_to_add": ["<fact>"], "facts_to_update": [], "facts_to_remove": []}',
        ].join('\n')
      : [
          'Ты — модуль инициализации долгосрочной памяти личного чата.',
          `На основе заметок пользователя и карточки персонажа ${character.name} сформируй стартовую память об их знакомстве и прошлых разговорах.`,
          '1) Составь краткую связную вводную выжимку (2–5 предложений на русском).',
          '2) Выдели ключевые факты о пользователе, персонаже, их отношениях и договорённостях (без дубликатов).',
          'Отвечай СТРОГО одним JSON-объектом без markdown и пояснений:',
          '{"summary": "<стартовая выжимка>", "facts_to_add": ["<факт>"], "facts_to_update": [], "facts_to_remove": []}',
        ].join('\n');

    const userPrompt = [
      `Имя персонажа: ${character.name}`,
      `Имя пользователя: ${userLabel}`,
      '',
      'Уже сохранённые факты:',
      ...factsLines,
      '',
      'Исходное описание/заметки:',
      sourceText,
      '',
      'Верни строго JSON.',
    ].join('\n');

    return postChatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      {
        temperature: 0.3,
        maxTokens: 768,
        repeatPenalty: 1.05,
      }
    );
  });
}

export async function findSemanticDuplicateMemories(character, facts, summaries, llmConfig) {
  const safeFacts = Array.isArray(facts) ? facts : [];
  const safeSummaries = Array.isArray(summaries) ? summaries : [];
  if (safeFacts.length < 2 && safeSummaries.length < 2) {
    return { factGroups: [], summaryGroups: [] };
  }

  return enqueueLlmTask(async () => {
    const isEn = detectCharacterLanguage(character) === 'en';
    const systemPrompt = isEn
      ? [
          'Analyze chat memory entries and find ONLY genuine semantic duplicates (exact repeats or rephrasings of the exact same fact/event).',
          'Do NOT merge entries that are merely on a similar topic but contain different information.',
          'Respond with STRICTLY ONE valid JSON object, no markdown:',
          '{"fact_groups": [{"ids": [1, 5], "reason": "<brief reason in English>"}], "summary_groups": [{"ids": [2, 4], "reason": "<brief reason in English>"}]}',
          'If there are no duplicates, return {"fact_groups": [], "summary_groups": []}.',
        ].join('\n')
      : [
          'Ты анализируешь память чат-бота и находишь ТОЛЬКО реально повторяющиеся по смыслу записи (дубликаты или перефразировки одного и того же факта/события).',
          'НЕ объединяй записи, которые просто на похожую тему, но несут разные факты.',
          'Отвечай СТРОГО одним валидным JSON-объектом без markdown и пояснений:',
          '{"fact_groups": [{"ids": [1, 5], "reason": "<краткая причина на русском>"}], "summary_groups": [{"ids": [2, 4], "reason": "<краткая причина на русском>"}]}',
          'Если дубликатов нет, верни {"fact_groups": [], "summary_groups": []}.',
        ].join('\n');

    const factsText =
      safeFacts.length >= 2
        ? safeFacts.map((f) => `[#${f.id}] ${String(f.text || '').replace(/\s+/g, ' ').slice(0, 220)}`).join('\n')
        : '(меньше двух записей)';
    const summariesText =
      safeSummaries.length >= 2
        ? safeSummaries.slice(-40).map((s) => `[#${s.id}] ${String(s.text || '').replace(/\s+/g, ' ').slice(0, 260)}`).join('\n')
        : '(меньше двух записей)';

    const userPrompt = [
      `Персонаж: ${character?.name || 'персонаж'}`,
      '',
      'Постоянные факты (ID):',
      factsText,
      '',
      'Выжимки диалогов (ID):',
      summariesText,
      '',
      'Верни строго JSON.',
    ].join('\n');

    const raw = await postChatCompletion(
      llmConfig,
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      { temperature: 0.2, maxTokens: 640, repeatPenalty: 1.03 }
    );

    const parsed = extractJsonObject(raw) || tryLenientJsonParse(raw);
    if (!parsed || typeof parsed !== 'object') {
      return { factGroups: [], summaryGroups: [] };
    }

    const normalizeGroups = (arr) =>
      (Array.isArray(arr) ? arr : [])
        .map((g) => ({
          ids: [...new Set((Array.isArray(g?.ids) ? g.ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))],
          reason: String(g?.reason || 'Смысловой дубликат').trim().slice(0, 120),
        }))
        .filter((g) => g.ids.length >= 2);

    return {
      factGroups: normalizeGroups(parsed.fact_groups),
      summaryGroups: normalizeGroups(parsed.summary_groups),
    };
  });
}

export async function testLlmConnection(llmConfig) {
  const baseUrl = normalizeBaseUrl(llmConfig.baseUrl);
  let models = [];
  let modelsError = null;
  let serverOnline = false;

  try {
    models = await fetchModels(llmConfig);
    serverOnline = true;
  } catch (err) {
    modelsError = err.message;
  }

  const model = llmConfig.model || models[0] || 'local-model';
  const start = Date.now();
  try {
    const reply = await enqueueLlmTask(async () => {
      const raw = await postChatCompletion(
        { ...llmConfig, baseUrl, model },
        [{ role: 'user', content: 'Ответь одним коротким словом: привет' }],
        { maxTokens: 32, temperature: 0.2 }
      );
      return stripThinkingTags(raw);
    });

    return {
      ok: true,
      serverOnline: true,
      baseUrl,
      model,
      models,
      modelsError,
      latencyMs: Date.now() - start,
      sampleReply: reply.slice(0, 80),
    };
  } catch (err) {
    const error = serverOnline
      ? `Сервер отвечает, но генерация завершилась ошибкой: ${err.message}`
      : err.message;
    const out = new Error(error);
    out.serverOnline = serverOnline;
    out.models = models;
    throw out;
  }
}
