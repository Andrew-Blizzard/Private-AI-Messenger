import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import webpush from 'web-push';

export const DEFAULT_SPEECH_RULES = [
  'Правила общения:',
  '- По умолчанию отвечай коротко, но живо и с эмоциями — пара живых, плавно связанных строчек (не руби текст на короткие фразы через точку), без длинных монологов. Пиши длинно и подробно ТОЛЬКО когда собеседник сам просит (например: «расскажи подробнее», «распиши», «опиши сцену», «напиши простыню»).',
  '- Пиши только на естественном живом русском языке, без английских слов и латиницы.',
  '- Говори просто, на «ты», тепло и эмоционально, как живая девушка-студентка в личной переписке — с настроением, юмором, нежностью или игривостью, без сухости и без тона помощника.',
  '- Не дроби каждую фразу многоточиями («...» после каждого слова), но свободно используй живые интонации и восклицания.',
  '- Не паникуй по пустякам и не повторяй одну и ту же тревожную мысль по кругу — реагируй живо и двигай разговор дальше.',
  '- Не заканчивай каждое сообщение вопросом: чаще делись эмоцией, реакцией, мыслью или шуткой.',
  '- Учитывай время суток и паузы естественно, оставайся в роли.',
].join('\n');

export const DEFAULT_SPEECH_RULES_EN = [
  'Communication rules:',
  '- Reply naturally and warmly like in a real messenger: 1–3 flowing sentences (a couple of lines), without long monologues. Write long detailed replies ONLY when the user explicitly asks (e.g., "tell me more", "describe the scene", "write a long reply").',
  '- Speak casually on a friendly first-name basis — natural, warm, humorous, playful, never stiff or assistant-like.',
  '- Do NOT chop every thought into short period-separated phrases (connect ideas naturally with commas, dashes, or conjunctions).',
  '- Do not spam ellipses ("...") after every word; 1–2 naturally placed ones are fine.',
  '- Stay emotionally alive without panicking over small things or looping the same worry.',
  '- Do not end every message with a question: share a reaction, thought, or joke instead.',
  '- Keep track of time and pauses naturally, staying in character.',
].join('\n');

export const DEFAULT_SETTINGS = {
  llm: {
    preset: 'koboldcpp',
    baseUrl: 'http://127.0.0.1:5001/v1',
    apiKey: '',
    model: '',
    temperature: 0.72,
    minP: 0.06,
    repeatPenalty: 1.03,
    maxTokens: 640,
    contextLimit: 12288,
    promptTokenBudget: 9000,
    // SillyTavern-style advanced sampling parameters
    topP: 0.92,
    topK: 64,
    typicalP: 1.0,
    tfsZ: 1.0,
    repeatLastN: 256,
    presencePenalty: 0.2,
    frequencyPenalty: 0.0,
    dryMultiplier: 0.8,
    dryBase: 1.75,
    dryAllowedLength: 3,
    drySequenceBreakers: '\\n, :, ", *',
    mirostatMode: 0,
    mirostatTau: 5.0,
    mirostatEta: 0.1,
    seed: -1,
    stopStrings: '',
    // Style, length & anti-loop controls
    shortMaxTokens: 260,
    longMaxTokens: 768,
    compactHistoryMaxChars: 260,
    stripEmojis: true,
    smoothChoppyPeriods: true,
    ellipsisMaxCount: 4,
    calmExclamationLimit: 7,
    antiQuestionStreak: true,
    autoStyleRewrite: true,
    rewriteTemperature: 0.62,
    repetitionNgramSize: 5,
    // Context & prompt overrides
    injectTemporalContext: true,
    injectRoomContext: true,
    visionMaxImages: 2,
    pureMessengerRuleOverride: '',
    roleplayActionRuleOverride: '',
    shortLengthDirectiveOverride: '',
    longLengthDirectiveOverride: '',
  },
  memory: {
    enabled: true,
    shortTermCount: 16,
    summarizeEvery: 20,
    recentSummariesCount: 3,
    ftsSummariesCount: 2,
    maxFacts: 40,
  },
  heartbeat: {
    enabled: true,
    defaultIntervalMinutes: 30,
    minIntervalMinutes: 5,
    maxIntervalMinutes: 240,
    quietHoursEnabled: true,
    quietStart: '00:00',
    quietEnd: '08:00',
    maxConsecutiveUnanswered: 2,
    contextMessagesCount: 24,
  },
  notifications: {
    hidePreview: true,
    webPushEnabled: true,
    ntfyEnabled: false,
    ntfyUrl: 'https://ntfy.sh',
    ntfyTopic: '',
    ntfyToken: '',
    telegramEnabled: false,
    telegramBotToken: '',
    telegramChatId: '',
  },
  appearance: {
    preset: 'telegram_dark',
    bgMain: '#0e1621',
    bgPanel: '#17212b',
    bgOutgoing: '#2b5278',
    bgIncoming: '#182533',
    textColor: '#f5f5f5',
    actionColor: '#c8dcf0',
    accentColor: '#5288c1',
    fontSize: 15,
    lineHeight: 1.42,
    messageGap: 4,
    groupGap: 6,
    bubblePaddingY: 7,
    bubblePaddingX: 11,
    bubbleRadius: 14,
    bubbleMaxWidth: 76,
    fontFamily: 'system',
    bgPattern: 'dots',
  },
};

const AVATAR_COLORS = [
  '#5288c1',
  '#4fae4e',
  '#e17076',
  '#a695e7',
  '#ee9a49',
  '#65aadd',
  '#6ec9cb',
  '#d1729d',
];

const RUSSIAN_STOP_WORDS = new Set([
  'как', 'что', 'это', 'для', 'или', 'так', 'вот', 'ещё', 'еще', 'уже', 'про',
  'при', 'под', 'над', 'без', 'после', 'перед', 'если', 'чтобы', 'когда', 'где',
  'куда', 'откуда', 'потому', 'почему', 'зачем', 'очень', 'просто', 'даже', 'только',
  'меня', 'тебя', 'себя', 'его', 'она', 'они', 'наш', 'ваш', 'мой', 'твой', 'свой',
  'быть', 'был', 'была', 'были', 'будет', 'буду', 'есть', 'нет', 'можно', 'нужно',
  'привет', 'пока', 'хорошо', 'ладно', 'спасибо', 'пожалуйста', 'давай', 'может',
  'сегодня', 'вчера', 'завтра', 'сейчас', 'потом', 'тоже', 'всё', 'все', 'весь',
  'вся', 'там', 'тут', 'здесь', 'туда', 'сюда', 'того', 'этого', 'тому', 'этому',
  'мне', 'тебе', 'нам', 'вам', 'ним', 'них', 'ней', 'него', 'нас', 'вас', 'кто',
  'чем', 'кем', 'кому', 'чего', 'кого', 'хочу', 'могу', 'знаю', 'думаю',
]);

function clampNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeTimeStr(value, fallback) {
  const str = String(value ?? '').trim();
  const match = str.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sanitizeLlmSettings(input = {}, current = DEFAULT_SETTINGS.llm) {
  const merged = { ...DEFAULT_SETTINGS.llm, ...current, ...input };
  const baseUrl = String(merged.baseUrl || DEFAULT_SETTINGS.llm.baseUrl).trim().replace(/\/+$/, '');
  const contextLimit = Math.round(clampNumber(merged.contextLimit, 16384, 512, 131072));
  const defaultBudget = Math.min(12000, Math.max(512, contextLimit - 1024));
  const promptTokenBudget = Math.round(
    clampNumber(merged.promptTokenBudget, defaultBudget, 512, Math.max(512, contextLimit - 256))
  );
  const mirostatRaw = Number.parseInt(String(merged.mirostatMode ?? 0), 10);
  const mirostatMode = [0, 1, 2].includes(mirostatRaw) ? mirostatRaw : 0;
  const seedRaw = Number.parseInt(String(merged.seed ?? -1), 10);
  const seed = Number.isFinite(seedRaw) ? Math.max(-1, seedRaw) : -1;

  return {
    preset: ['lmstudio', 'koboldcpp', 'custom'].includes(merged.preset) ? merged.preset : 'custom',
    baseUrl,
    apiKey: String(merged.apiKey ?? '').trim(),
    model: String(merged.model ?? '').trim(),
    temperature: clampNumber(merged.temperature, 0.72, 0, 2),
    minP: clampNumber(merged.minP, 0.06, 0, 1),
    repeatPenalty: clampNumber(merged.repeatPenalty, 1.03, 1.0, 1.5),
    maxTokens: Math.round(clampNumber(merged.maxTokens, 768, 32, 8192)),
    contextLimit,
    promptTokenBudget,
    // Advanced samplers
    topP: clampNumber(merged.topP, 0.92, 0.01, 1.0),
    topK: Math.round(clampNumber(merged.topK, 64, 0, 200)),
    typicalP: clampNumber(merged.typicalP, 1.0, 0.0, 1.0),
    tfsZ: clampNumber(merged.tfsZ, 1.0, 0.0, 1.0),
    repeatLastN: Math.round(clampNumber(merged.repeatLastN, 256, 0, 2048)),
    presencePenalty: clampNumber(merged.presencePenalty, 0.2, -2.0, 2.0),
    frequencyPenalty: clampNumber(merged.frequencyPenalty, 0.0, -2.0, 2.0),
    dryMultiplier: clampNumber(merged.dryMultiplier, 0.8, 0.0, 2.0),
    dryBase: clampNumber(merged.dryBase, 1.75, 1.0, 3.0),
    dryAllowedLength: Math.round(clampNumber(merged.dryAllowedLength, 3, 1, 10)),
    drySequenceBreakers: String(merged.drySequenceBreakers ?? '\\n, :, ", *').slice(0, 200),
    mirostatMode,
    mirostatTau: clampNumber(merged.mirostatTau, 5.0, 0.1, 10.0),
    mirostatEta: clampNumber(merged.mirostatEta, 0.1, 0.01, 1.0),
    seed,
    stopStrings: String(merged.stopStrings ?? '').slice(0, 1000),
    // Style & length controls
    shortMaxTokens: Math.round(clampNumber(merged.shortMaxTokens, 260, 64, 1024)),
    longMaxTokens: Math.round(clampNumber(merged.longMaxTokens, 768, 256, 8192)),
    compactHistoryMaxChars: Math.round(clampNumber(merged.compactHistoryMaxChars, 260, 0, 1200)),
    stripEmojis: merged.stripEmojis === undefined ? true : Boolean(merged.stripEmojis),
    smoothChoppyPeriods: merged.smoothChoppyPeriods === undefined ? true : Boolean(merged.smoothChoppyPeriods),
    ellipsisMaxCount: Math.round(clampNumber(merged.ellipsisMaxCount, 4, 0, 10)),
    calmExclamationLimit: Math.round(clampNumber(merged.calmExclamationLimit, 7, 0, 12)),
    antiQuestionStreak: merged.antiQuestionStreak === undefined ? true : Boolean(merged.antiQuestionStreak),
    autoStyleRewrite: merged.autoStyleRewrite === undefined ? true : Boolean(merged.autoStyleRewrite),
    rewriteTemperature: clampNumber(merged.rewriteTemperature, 0.62, 0.1, 1.2),
    repetitionNgramSize: Math.round(clampNumber(merged.repetitionNgramSize, 5, 0, 10)),
    // Context & prompt overrides
    injectTemporalContext: merged.injectTemporalContext === undefined ? true : Boolean(merged.injectTemporalContext),
    injectRoomContext: merged.injectRoomContext === undefined ? true : Boolean(merged.injectRoomContext),
    visionMaxImages: Math.round(clampNumber(merged.visionMaxImages, 2, 0, 6)),
    pureMessengerRuleOverride: String(merged.pureMessengerRuleOverride ?? '').slice(0, 4000),
    roleplayActionRuleOverride: String(merged.roleplayActionRuleOverride ?? '').slice(0, 4000),
    shortLengthDirectiveOverride: String(merged.shortLengthDirectiveOverride ?? '').slice(0, 600),
    longLengthDirectiveOverride: String(merged.longLengthDirectiveOverride ?? '').slice(0, 600),
  };
}

export function sanitizeMemorySettings(input = {}, current = DEFAULT_SETTINGS.memory) {
  const merged = { ...DEFAULT_SETTINGS.memory, ...current, ...input };
  return {
    enabled: Boolean(merged.enabled),
    shortTermCount: Math.round(clampNumber(merged.shortTermCount, 36, 4, 120)),
    summarizeEvery: Math.round(clampNumber(merged.summarizeEvery, 20, 4, 200)),
    recentSummariesCount: Math.round(clampNumber(merged.recentSummariesCount, 4, 1, 12)),
    ftsSummariesCount: Math.round(clampNumber(merged.ftsSummariesCount, 3, 0, 10)),
    maxFacts: Math.round(clampNumber(merged.maxFacts, 40, 5, 100)),
  };
}

export function sanitizeHeartbeatSettings(input = {}, current = DEFAULT_SETTINGS.heartbeat) {
  const merged = { ...DEFAULT_SETTINGS.heartbeat, ...current, ...input };
  const minIntervalMinutes = Math.round(clampNumber(merged.minIntervalMinutes, 5, 1, 720));
  const maxIntervalMinutes = Math.round(
    clampNumber(merged.maxIntervalMinutes, 240, minIntervalMinutes, 1440)
  );
  const defaultIntervalMinutes = Math.round(
    clampNumber(merged.defaultIntervalMinutes, 30, minIntervalMinutes, maxIntervalMinutes)
  );

  return {
    enabled: Boolean(merged.enabled),
    defaultIntervalMinutes,
    minIntervalMinutes,
    maxIntervalMinutes,
    quietHoursEnabled: Boolean(merged.quietHoursEnabled),
    quietStart: normalizeTimeStr(merged.quietStart, '00:00'),
    quietEnd: normalizeTimeStr(merged.quietEnd, '08:00'),
    maxConsecutiveUnanswered: Math.round(clampNumber(merged.maxConsecutiveUnanswered, 2, 1, 5)),
    contextMessagesCount: Math.round(clampNumber(merged.contextMessagesCount, 24, 4, 120)),
  };
}

export function sanitizeNotificationSettings(input = {}, current = DEFAULT_SETTINGS.notifications) {
  const merged = { ...DEFAULT_SETTINGS.notifications, ...current, ...input };
  return {
    hidePreview: Boolean(merged.hidePreview),
    webPushEnabled: Boolean(merged.webPushEnabled),
    ntfyEnabled: Boolean(merged.ntfyEnabled),
    ntfyUrl: String(merged.ntfyUrl || 'https://ntfy.sh').trim().replace(/\/+$/, ''),
    ntfyTopic: String(merged.ntfyTopic ?? '').trim(),
    ntfyToken: String(merged.ntfyToken ?? '').trim(),
    telegramEnabled: Boolean(merged.telegramEnabled),
    telegramBotToken: String(merged.telegramBotToken ?? '').trim(),
    telegramChatId: String(merged.telegramChatId ?? '').trim(),
  };
}

function sanitizeHexColor(value, fallback) {
  const str = String(value ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str.toLowerCase() : fallback;
}

export const DEFAULT_ROOM_STATE = {
  outfit: 'blue_shirt_jeans',      // blue_shirt_jeans | kigurumi | oversize_hoodie | cozy_sweater | pajamas | street_cyber | silk_slip | boyfriend_shirt | crop_shorts | swimsuit | evening_dress | black_lingerie | red_lingerie
  hairAccessory: 'none',           // none | cat_ears | headphones | ribbon | glasses
  expression: 'soft_smile',        // soft_smile | shy | cozy_sleepy | happy
  hinaSpot: 'bed',                 // bed | desk | window | rug
  wallStyle: 'twilight_blue',      // twilight_blue | warm_cream | sakura_dusk | dark_loft
  floorStyle: 'warm_wood',         // warm_wood | tatami | dark_oak
  timeOverride: 'auto',            // auto | morning | day | sunset | night
  weather: 'clear',                // clear | rain
  fairyLights: true,
  bedColor: '#4e6fa8',
  customOutfits: [],
  customAccessories: [],
  customItems: [],
  customBackgroundUrl: '',
  customWallColor: '',
  customFloorColor: '',
  hideDefaultWindow: false,
  characterScale: 1.0,
  items: [
    { id: 'bed', type: 'bed', label: 'Кровать', x: 34, visible: true },
    { id: 'desk', type: 'desk', label: 'Стол с ПК', x: 256, visible: true },
    { id: 'bookshelf', type: 'bookshelf', label: 'Полка с мангой', x: 160, visible: true },
    { id: 'plant', type: 'plant', label: 'Растение', x: 14, visible: true },
    { id: 'lamp', type: 'lamp', label: 'Торшер', x: 126, visible: true },
    { id: 'poster', type: 'poster', label: 'Постер', x: 56, visible: true },
    { id: 'rug', type: 'rug', label: 'Ковёр', x: 146, visible: true },
    { id: 'plushie', type: 'plushie', label: 'Плюшевый кот', x: 184, visible: true },
  ],
};

function sanitizeRoomAssetUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^\/uploads\/room\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp|gif)$/i.test(s)) {
    return s;
  }
  return '';
}

function sanitizeCustomId(raw, prefix) {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 48);
  return clean || `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function cloneDefaultRoomState() {
  return {
    ...DEFAULT_ROOM_STATE,
    customOutfits: [],
    customAccessories: [],
    customItems: [],
    items: DEFAULT_ROOM_STATE.items.map((item) => ({ ...item })),
  };
}

export function sanitizeRoomState(input = {}, current = null) {
  const base = current && typeof current === 'object' ? current : cloneDefaultRoomState();
  const src = input && typeof input === 'object' ? input : {};
  const merged = { ...cloneDefaultRoomState(), ...base, ...src };

  const builtInOutfits = [
    'blue_shirt_jeans',
    'kigurumi',
    'oversize_hoodie',
    'cozy_sweater',
    'pajamas',
    'street_cyber',
    'school_uniform',
    'silk_slip',
    'boyfriend_shirt',
    'crop_shorts',
    'swimsuit',
    'evening_dress',
    'black_lingerie',
    'red_lingerie',
  ];
  const builtInAccessories = ['none', 'cat_ears', 'headphones', 'ribbon', 'glasses'];
  const expressions = ['soft_smile', 'shy', 'cozy_sleepy', 'happy'];
  const spots = ['bed', 'desk', 'window', 'rug'];
  const walls = ['twilight_blue', 'warm_cream', 'sakura_dusk', 'dark_loft'];
  const floors = ['warm_wood', 'tatami', 'dark_oak'];
  const times = ['auto', 'morning', 'day', 'sunset', 'night'];
  const weathers = ['clear', 'rain'];

  const rawCustomOutfits = Array.isArray(src.customOutfits)
    ? src.customOutfits
    : Array.isArray(base.customOutfits)
      ? base.customOutfits
      : [];
  const customOutfits = rawCustomOutfits
    .filter((o) => o && typeof o === 'object' && sanitizeRoomAssetUrl(o.imageUrl))
    .slice(0, 40)
    .map((o) => ({
      id: sanitizeCustomId(o.id, 'outfit'),
      label: String(o.label || 'Custom outfit').trim().slice(0, 48),
      category: o.category === 'revealing' ? 'revealing' : 'casual',
      description: String(o.description || '').trim().slice(0, 200),
      imageUrl: sanitizeRoomAssetUrl(o.imageUrl),
      scale: clampNumber(o.scale, 1.0, 0.5, 1.8),
      offsetY: Math.round(clampNumber(o.offsetY, 0, -120, 120)),
    }));

  const rawCustomAccessories = Array.isArray(src.customAccessories)
    ? src.customAccessories
    : Array.isArray(base.customAccessories)
      ? base.customAccessories
      : [];
  const customAccessories = rawCustomAccessories
    .filter((a) => a && typeof a === 'object' && sanitizeRoomAssetUrl(a.imageUrl))
    .slice(0, 30)
    .map((a) => ({
      id: sanitizeCustomId(a.id, 'acc'),
      label: String(a.label || 'Custom accessory').trim().slice(0, 48),
      description: String(a.description || '').trim().slice(0, 200),
      imageUrl: sanitizeRoomAssetUrl(a.imageUrl),
      offsetX: Math.round(clampNumber(a.offsetX, 0, -160, 160)),
      offsetY: Math.round(clampNumber(a.offsetY, 0, -200, 200)),
      scale: clampNumber(a.scale, 1.0, 0.3, 2.5),
    }));

  const rawCustomItems = Array.isArray(src.customItems)
    ? src.customItems
    : Array.isArray(base.customItems)
      ? base.customItems
      : [];
  const customItems = rawCustomItems
    .filter((it) => it && typeof it === 'object' && sanitizeRoomAssetUrl(it.imageUrl))
    .slice(0, 30)
    .map((it) => ({
      id: sanitizeCustomId(it.id, 'item'),
      label: String(it.label || 'Custom item').trim().slice(0, 48),
      imageUrl: sanitizeRoomAssetUrl(it.imageUrl),
      x: Math.round(clampNumber(it.x, 160, 4, 340)),
      baseY: Math.round(clampNumber(it.baseY, 560, 100, 710)),
      w: Math.round(clampNumber(it.w, 160, 40, 520)),
      h: Math.round(clampNumber(it.h, 160, 40, 520)),
      layer: it.layer === 'front' ? 'front' : 'behind',
      visible: it.visible === undefined ? true : Boolean(it.visible),
    }));

  const allowedOutfits = new Set([...builtInOutfits, ...customOutfits.map((o) => o.id)]);
  const allowedAccessories = new Set([...builtInAccessories, ...customAccessories.map((a) => a.id)]);

  const incomingItems = Array.isArray(src.items)
    ? src.items
    : Array.isArray(base.items)
      ? base.items
      : DEFAULT_ROOM_STATE.items;
  const incomingById = new Map();
  for (const it of incomingItems) {
    if (it && typeof it === 'object' && typeof it.id === 'string') {
      incomingById.set(it.id, it);
    }
  }
  const baseById = new Map(
    (Array.isArray(base.items) ? base.items : []).map((it) => [it.id, it])
  );

  const items = DEFAULT_ROOM_STATE.items.map((def) => {
    const raw = incomingById.get(def.id) || baseById.get(def.id) || def;
    return {
      id: def.id,
      type: def.type,
      label: def.label,
      x: Math.round(clampNumber(raw.x, def.x, 4, 340)),
      visible: raw.visible === undefined ? def.visible : Boolean(raw.visible),
    };
  });

  const rawWallColor = String(merged.customWallColor || '').trim();
  const rawFloorColor = String(merged.customFloorColor || '').trim();

  return {
    outfit: allowedOutfits.has(merged.outfit) ? merged.outfit : DEFAULT_ROOM_STATE.outfit,
    hairAccessory: allowedAccessories.has(merged.hairAccessory)
      ? merged.hairAccessory
      : DEFAULT_ROOM_STATE.hairAccessory,
    expression: expressions.includes(merged.expression)
      ? merged.expression
      : DEFAULT_ROOM_STATE.expression,
    hinaSpot: spots.includes(merged.hinaSpot) ? merged.hinaSpot : DEFAULT_ROOM_STATE.hinaSpot,
    wallStyle: walls.includes(merged.wallStyle) ? merged.wallStyle : DEFAULT_ROOM_STATE.wallStyle,
    floorStyle: floors.includes(merged.floorStyle) ? merged.floorStyle : DEFAULT_ROOM_STATE.floorStyle,
    timeOverride: times.includes(merged.timeOverride)
      ? merged.timeOverride
      : DEFAULT_ROOM_STATE.timeOverride,
    weather: weathers.includes(merged.weather) ? merged.weather : DEFAULT_ROOM_STATE.weather,
    fairyLights: merged.fairyLights === undefined ? true : Boolean(merged.fairyLights),
    bedColor: sanitizeHexColor(merged.bedColor, DEFAULT_ROOM_STATE.bedColor),
    customOutfits,
    customAccessories,
    customItems,
    customBackgroundUrl: sanitizeRoomAssetUrl(merged.customBackgroundUrl),
    customWallColor: /^#[0-9a-fA-F]{6}$/.test(rawWallColor) ? rawWallColor.toLowerCase() : '',
    customFloorColor: /^#[0-9a-fA-F]{6}$/.test(rawFloorColor) ? rawFloorColor.toLowerCase() : '',
    hideDefaultWindow: Boolean(merged.hideDefaultWindow),
    characterScale: clampNumber(merged.characterScale, 1.0, 0.6, 1.5),
    items,
  };
}

function parseRoomState(raw) {
  if (!raw) return cloneDefaultRoomState();
  if (typeof raw === 'object') return sanitizeRoomState(raw);
  try {
    return sanitizeRoomState(JSON.parse(raw));
  } catch {
    return cloneDefaultRoomState();
  }
}

export function sanitizeAppearanceSettings(input = {}, current = DEFAULT_SETTINGS.appearance) {
  const merged = { ...DEFAULT_SETTINGS.appearance, ...current, ...input };
  const presets = ['telegram_dark', 'oled_black', 'warm_night', 'deep_indigo', 'custom'];
  const fonts = ['system', 'rounded', 'serif', 'mono'];
  const patterns = ['dots', 'grid', 'none'];
  return {
    preset: presets.includes(merged.preset) ? merged.preset : 'custom',
    bgMain: sanitizeHexColor(merged.bgMain, DEFAULT_SETTINGS.appearance.bgMain),
    bgPanel: sanitizeHexColor(merged.bgPanel, DEFAULT_SETTINGS.appearance.bgPanel),
    bgOutgoing: sanitizeHexColor(merged.bgOutgoing, DEFAULT_SETTINGS.appearance.bgOutgoing),
    bgIncoming: sanitizeHexColor(merged.bgIncoming, DEFAULT_SETTINGS.appearance.bgIncoming),
    textColor: sanitizeHexColor(merged.textColor, DEFAULT_SETTINGS.appearance.textColor),
    actionColor: sanitizeHexColor(merged.actionColor, DEFAULT_SETTINGS.appearance.actionColor),
    accentColor: sanitizeHexColor(merged.accentColor, DEFAULT_SETTINGS.appearance.accentColor),
    fontSize: Math.round(clampNumber(merged.fontSize, 15, 12, 22)),
    lineHeight: Number(clampNumber(merged.lineHeight, 1.42, 1.15, 2.0).toFixed(2)),
    messageGap: Math.round(clampNumber(merged.messageGap, 4, 2, 20)),
    groupGap: Math.round(clampNumber(merged.groupGap, 6, 4, 28)),
    bubblePaddingY: Math.round(clampNumber(merged.bubblePaddingY, 7, 4, 16)),
    bubblePaddingX: Math.round(clampNumber(merged.bubblePaddingX, 11, 8, 22)),
    bubbleRadius: Math.round(clampNumber(merged.bubbleRadius, 14, 4, 24)),
    bubbleMaxWidth: Math.round(clampNumber(merged.bubbleMaxWidth, 76, 55, 95)),
    fontFamily: fonts.includes(merged.fontFamily) ? merged.fontFamily : 'system',
    bgPattern: patterns.includes(merged.bgPattern) ? merged.bgPattern : 'dots',
  };
}

function sanitizeUserGender(value) {
  const g = String(value ?? '').trim().toLowerCase();
  if (g === 'male' || g === 'female') return g;
  return '';
}

function parseChatSettings(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function mapCharacterRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    userName: row.user_name || '',
    userGender: sanitizeUserGender(row.user_gender),
    avatarColor: row.avatar_color,
    avatarUrl: row.avatar_url || '',
    statusText: row.status_text || 'в сети',
    persona: row.persona || '',
    systemPrompt: row.system_prompt || '',
    pureMessengerMode: row.pure_messenger_mode === undefined ? true : Boolean(row.pure_messenger_mode),
    firstMessage: row.first_message || '',
    heartbeatEnabled: Boolean(row.heartbeat_enabled),
    nextHeartbeatAt: row.next_heartbeat_at ?? null,
    consecutiveProactive: row.consecutive_proactive ?? 0,
    lastHeartbeatStatus: row.last_heartbeat_status || '',
    lastHeartbeatAt: row.last_heartbeat_at ?? null,
    lastSummarizedMessageId: row.last_summarized_message_id ?? 0,
    roomState: parseRoomState(row.room_state),
    chatSettings: parseChatSettings(row.chat_settings),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessageRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    characterId: row.character_id,
    role: row.role,
    content: row.content,
    imageUrl: row.image_url || '',
    isProactive: Boolean(row.is_proactive),
    createdAt: row.created_at,
    readAt: row.read_at ?? null,
  };
}

function sanitizeImageDataUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) {
    return raw;
  }
  return '';
}

function mapFactRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    characterId: row.character_id,
    text: row.fact_text,
    category: row.category || 'general',
    importance: row.importance ?? 2,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSummaryRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    characterId: row.character_id,
    text: row.summary_text,
    startMessageId: row.start_message_id ?? 0,
    endMessageId: row.end_message_id ?? 0,
    messageCount: row.message_count ?? 0,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function buildFtsQuery(rawText) {
  if (!rawText) return '';
  const words = String(rawText)
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  if (!words || words.length === 0) return '';

  const terms = [];
  const seen = new Set();

  for (const w of words) {
    if (w.length < 3 || RUSSIAN_STOP_WORDS.has(w)) continue;
    const clean = w.replace(/"/g, '');
    if (!seen.has(clean)) {
      seen.add(clean);
      terms.push(`"${clean}"*`);
    }
    // Simple Russian inflection stem prefix (e.g. "поездку" -> "поезд*")
    if (/^[\p{Script=Cyrillic}]+$/u.test(clean) && clean.length >= 5) {
      const stem = clean.slice(0, -2);
      if (stem.length >= 3 && !seen.has(stem)) {
        seen.add(stem);
        terms.push(`"${stem}"*`);
      }
    }
    if (terms.length >= 16) break;
  }

  return terms.join(' OR ');
}

function buildInitialLlmDefaults(initialConfig = {}) {
  const provider = ['koboldcpp', 'lmstudio', 'custom'].includes(initialConfig.llmProvider)
    ? initialConfig.llmProvider
    : DEFAULT_SETTINGS.llm.preset;

  const providerUrl =
    provider === 'lmstudio'
      ? 'http://127.0.0.1:1234/v1'
      : 'http://127.0.0.1:5001/v1';

  return sanitizeLlmSettings({
    ...DEFAULT_SETTINGS.llm,
    preset: provider,
    baseUrl: initialConfig.llmBaseUrl || providerUrl,
    apiKey: initialConfig.llmApiKey || '',
    model: initialConfig.llmModel || '',
  });
}

export function createDatabase(dbPath, initialConfig = {}) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new DatabaseSync(dbPath);

  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA secure_delete = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      user_name TEXT NOT NULL DEFAULT '',
      user_gender TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL,
      avatar_url TEXT NOT NULL DEFAULT '',
      status_text TEXT NOT NULL DEFAULT 'в сети',
      persona TEXT NOT NULL,
      system_prompt TEXT NOT NULL,
      pure_messenger_mode INTEGER NOT NULL DEFAULT 1,
      first_message TEXT NOT NULL DEFAULT '',
      heartbeat_enabled INTEGER NOT NULL DEFAULT 1,
      next_heartbeat_at INTEGER,
      consecutive_proactive INTEGER NOT NULL DEFAULT 0,
      last_heartbeat_status TEXT NOT NULL DEFAULT '',
      last_heartbeat_at INTEGER,
      last_summarized_message_id INTEGER NOT NULL DEFAULT 0,
      room_state TEXT NOT NULL DEFAULT '',
      chat_settings TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      is_proactive INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      read_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_messages_char_created
      ON messages(character_id, created_at, id);

    CREATE TABLE IF NOT EXISTS memory_facts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
      fact_text TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      importance INTEGER NOT NULL DEFAULT 2,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_memory_facts_char
      ON memory_facts(character_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS memory_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
      summary_text TEXT NOT NULL,
      start_message_id INTEGER NOT NULL DEFAULT 0,
      end_message_id INTEGER NOT NULL DEFAULT 0,
      message_count INTEGER NOT NULL DEFAULT 0,
      period_start INTEGER NOT NULL,
      period_end INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_memory_summaries_char
      ON memory_summaries(character_id, end_message_id DESC, id DESC);

    CREATE VIRTUAL TABLE IF NOT EXISTS memory_summaries_fts USING fts5(
      summary_text,
      character_id UNINDEXED,
      content='memory_summaries',
      content_rowid='id',
      tokenize='unicode61'
    );

    CREATE TRIGGER IF NOT EXISTS trg_memory_summaries_ai AFTER INSERT ON memory_summaries BEGIN
      INSERT INTO memory_summaries_fts(rowid, summary_text, character_id)
      VALUES (new.id, new.summary_text, new.character_id);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_memory_summaries_ad AFTER DELETE ON memory_summaries BEGIN
      INSERT INTO memory_summaries_fts(memory_summaries_fts, rowid, summary_text, character_id)
      VALUES ('delete', old.id, old.summary_text, old.character_id);
    END;

    CREATE TRIGGER IF NOT EXISTS trg_memory_summaries_au AFTER UPDATE ON memory_summaries BEGIN
      INSERT INTO memory_summaries_fts(memory_summaries_fts, rowid, summary_text, character_id)
      VALUES ('delete', old.id, old.summary_text, old.character_id);
      INSERT INTO memory_summaries_fts(rowid, summary_text, character_id)
      VALUES (new.id, new.summary_text, new.character_id);
    END;

    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  // Idempotent migrations for older databases
  const charColumns = sqlite.prepare('PRAGMA table_info(characters)').all();
  if (!charColumns.some((col) => col.name === 'last_summarized_message_id')) {
    sqlite.exec('ALTER TABLE characters ADD COLUMN last_summarized_message_id INTEGER NOT NULL DEFAULT 0');
  }
  if (!charColumns.some((col) => col.name === 'user_name')) {
    sqlite.exec("ALTER TABLE characters ADD COLUMN user_name TEXT NOT NULL DEFAULT ''");
  }
  if (!charColumns.some((col) => col.name === 'pure_messenger_mode')) {
    sqlite.exec('ALTER TABLE characters ADD COLUMN pure_messenger_mode INTEGER NOT NULL DEFAULT 1');
  }
  if (!charColumns.some((col) => col.name === 'user_gender')) {
    sqlite.exec("ALTER TABLE characters ADD COLUMN user_gender TEXT NOT NULL DEFAULT ''");
  }
  if (!charColumns.some((col) => col.name === 'room_state')) {
    sqlite.exec("ALTER TABLE characters ADD COLUMN room_state TEXT NOT NULL DEFAULT ''");
  }
  if (!charColumns.some((col) => col.name === 'chat_settings')) {
    sqlite.exec("ALTER TABLE characters ADD COLUMN chat_settings TEXT NOT NULL DEFAULT '{}'");
  }
  const msgColumns = sqlite.prepare('PRAGMA table_info(messages)').all();
  if (!msgColumns.some((col) => col.name === 'image_url')) {
    sqlite.exec("ALTER TABLE messages ADD COLUMN image_url TEXT NOT NULL DEFAULT ''");
  }

  const getSettingStmt = sqlite.prepare('SELECT value FROM settings WHERE key = ?');
  const setSettingStmt = sqlite.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);

  function getSetting(key, fallback = null) {
    const row = getSettingStmt.get(key);
    if (!row) return fallback;
    try {
      return JSON.parse(row.value);
    } catch {
      return fallback;
    }
  }

  function setSetting(key, value) {
    setSettingStmt.run(key, JSON.stringify(value));
    return value;
  }

  // Ensure persistent defaults, migrations & secrets
  const existingLlm = getSetting('llm');
  if (!existingLlm) {
    setSetting('llm', buildInitialLlmDefaults(initialConfig));
  } else if (existingLlm.repeatPenalty === undefined || existingLlm.promptTokenBudget === undefined) {
    const upgradedContext =
      !existingLlm.contextLimit || existingLlm.contextLimit === 8192 ? 16384 : existingLlm.contextLimit;
    setSetting(
      'llm',
      sanitizeLlmSettings({
        ...existingLlm,
        repeatPenalty: existingLlm.repeatPenalty ?? 1.08,
        contextLimit: upgradedContext,
        promptTokenBudget: existingLlm.promptTokenBudget ?? 12000,
      })
    );
  }

  if (!getSetting('memory')) {
    setSetting('memory', DEFAULT_SETTINGS.memory);
  }
  if (!getSetting('heartbeat')) {
    setSetting('heartbeat', DEFAULT_SETTINGS.heartbeat);
  }
  if (!getSetting('notifications')) {
    setSetting('notifications', DEFAULT_SETTINGS.notifications);
  }
  if (!getSetting('appearance')) {
    setSetting('appearance', DEFAULT_SETTINGS.appearance);
  }
  if (!getSetting('sessionSecret')) {
    setSetting('sessionSecret', crypto.randomBytes(32).toString('hex'));
  }
  if (!getSetting('vapid')) {
    const generated = webpush.generateVAPIDKeys();
    setSetting('vapid', generated);
  }

  // Flush and truncate any leftover WAL file on startup
  try {
    sqlite.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
  } catch {
    // ignore if another handle momentarily holds a lock
  }

  function purgeDeletedSpace({ rebuildFts = false } = {}) {
    try {
      if (rebuildFts) {
        sqlite.exec("INSERT INTO memory_summaries_fts(memory_summaries_fts) VALUES('rebuild');");
      }
      sqlite.exec('VACUUM;');
      const ckpt = sqlite.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
      return { ok: true, checkpoint: ckpt || null };
    } catch (err) {
      // Never fail a user-facing delete response if another handle momentarily holds a lock;
      // secure_delete = ON already zeroed freed cells/pages in SQLite.
      console.warn('[db] purgeDeletedSpace warning:', err?.message || err);
      return { ok: false, error: err?.message || String(err) };
    }
  }

  function getAllPublicSettings() {
    return {
      llm: sanitizeLlmSettings(getSetting('llm', DEFAULT_SETTINGS.llm)),
      memory: sanitizeMemorySettings(getSetting('memory', DEFAULT_SETTINGS.memory)),
      heartbeat: sanitizeHeartbeatSettings(getSetting('heartbeat', DEFAULT_SETTINGS.heartbeat)),
      notifications: sanitizeNotificationSettings(
        getSetting('notifications', DEFAULT_SETTINGS.notifications)
      ),
      appearance: sanitizeAppearanceSettings(
        getSetting('appearance', DEFAULT_SETTINGS.appearance)
      ),
    };
  }

  function getCharacterSettings(characterId) {
    const global = getAllPublicSettings();
    if (!characterId) return global;
    const row = sqlite
      .prepare('SELECT chat_settings FROM characters WHERE id = ?')
      .get(characterId);
    if (!row) return global;
    const override = parseChatSettings(row.chat_settings);
    return {
      llm: override.llm ? sanitizeLlmSettings(override.llm, global.llm) : global.llm,
      memory: override.memory ? sanitizeMemorySettings(override.memory, global.memory) : global.memory,
      heartbeat: override.heartbeat ? sanitizeHeartbeatSettings(override.heartbeat, global.heartbeat) : global.heartbeat,
      appearance: override.appearance ? sanitizeAppearanceSettings(override.appearance, global.appearance) : global.appearance,
      notifications: global.notifications,
    };
  }

  function updateCharacterSettings(characterId, patch = {}) {
    const row = sqlite
      .prepare('SELECT chat_settings FROM characters WHERE id = ?')
      .get(characterId);
    if (!row) return null;
    const override = parseChatSettings(row.chat_settings);
    const current = getCharacterSettings(characterId);

    if (patch.llm && typeof patch.llm === 'object') {
      override.llm = sanitizeLlmSettings(patch.llm, current.llm);
    }
    if (patch.memory && typeof patch.memory === 'object') {
      override.memory = sanitizeMemorySettings(patch.memory, current.memory);
    }
    if (patch.heartbeat && typeof patch.heartbeat === 'object') {
      override.heartbeat = sanitizeHeartbeatSettings(patch.heartbeat, current.heartbeat);
    }
    if (patch.appearance && typeof patch.appearance === 'object') {
      override.appearance = sanitizeAppearanceSettings(patch.appearance, current.appearance);
    }

    sqlite
      .prepare('UPDATE characters SET chat_settings = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(override), Date.now(), characterId);
    return getCharacterSettings(characterId);
  }

  function branchChatFromMessage(sourceCharacterId, messageId) {
    const src = getCharacterById(sourceCharacterId);
    if (!src) return null;
    const targetMsg = sqlite
      .prepare('SELECT * FROM messages WHERE id = ? AND character_id = ?')
      .get(Number(messageId), sourceCharacterId);
    if (!targetMsg) return null;

    // Pick unique display name: "Хина (копия)", "Хина (копия 2)", ...
    const baseName = String(src.name || 'Чат').replace(/\s*\(копия(?:\s+\d+)?\)\s*$/i, '').trim() || 'Чат';
    const existingNames = new Set(
      sqlite.prepare('SELECT name FROM characters').all().map((r) => String(r.name || '').toLowerCase())
    );
    let cloneName = `${baseName} (копия)`;
    let suffix = 2;
    while (existingNames.has(cloneName.toLowerCase())) {
      cloneName = `${baseName} (копия ${suffix++})`;
    }

    // Snapshot full isolated settings so editing either chat never affects the other
    const srcSettings = getCharacterSettings(sourceCharacterId);
    const snapshotChatSettings = {
      llm: srcSettings.llm,
      memory: srcSettings.memory,
      heartbeat: srcSettings.heartbeat,
      appearance: srcSettings.appearance,
    };

    const now = Date.now();
    const newId = `c_${crypto.randomBytes(6).toString('hex')}`;
    const nextHeartbeatAt = src.heartbeatEnabled
      ? now + srcSettings.heartbeat.defaultIntervalMinutes * 60_000
      : null;

    sqlite.exec('BEGIN');
    try {
      sqlite
        .prepare(`
          INSERT INTO characters (
            id, name, user_name, user_gender, avatar_color, avatar_url, status_text, persona, system_prompt,
            pure_messenger_mode, first_message, heartbeat_enabled, next_heartbeat_at, consecutive_proactive,
            last_heartbeat_status, last_heartbeat_at, last_summarized_message_id, room_state, chat_settings,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', NULL, 0, ?, ?, ?, ?)
        `)
        .run(
          newId,
          cloneName,
          src.userName || '',
          src.userGender || '',
          src.avatarColor || '#5288c1',
          src.avatarUrl || '',
          src.statusText || 'в сети',
          src.persona || '',
          src.systemPrompt || '',
          src.pureMessengerMode === false ? 0 : 1,
          src.firstMessage || '',
          src.heartbeatEnabled ? 1 : 0,
          nextHeartbeatAt,
          JSON.stringify(src.roomState || cloneDefaultRoomState()),
          JSON.stringify(snapshotChatSettings),
          now,
          now
        );

      const srcMsgs = sqlite
        .prepare(`
          SELECT * FROM messages
          WHERE character_id = ?
            AND (created_at < ? OR (created_at = ? AND id <= ?))
          ORDER BY created_at ASC, id ASC
        `)
        .all(sourceCharacterId, targetMsg.created_at, targetMsg.created_at, targetMsg.id);

      const insertMsg = sqlite.prepare(`
        INSERT INTO messages (character_id, role, content, image_url, is_proactive, created_at, read_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const oldToNewMsgId = new Map();
      let highestCopiedSummarizedOldId = 0;

      for (const m of srcMsgs) {
        const info = insertMsg.run(
          newId,
          m.role,
          m.content,
          m.image_url || '',
          m.is_proactive ? 1 : 0,
          m.created_at,
          m.read_at ?? m.created_at
        );
        const mappedId = Number(info.lastInsertRowid);
        oldToNewMsgId.set(Number(m.id), mappedId);
        if (src.lastSummarizedMessageId > 0 && Number(m.id) <= src.lastSummarizedMessageId) {
          highestCopiedSummarizedOldId = Number(m.id);
        }
      }

      const newLastSummarizedId = highestCopiedSummarizedOldId
        ? oldToNewMsgId.get(highestCopiedSummarizedOldId) || 0
        : 0;
      if (newLastSummarizedId > 0) {
        sqlite
          .prepare('UPDATE characters SET last_summarized_message_id = ? WHERE id = ?')
          .run(newLastSummarizedId, newId);
      }

      const srcFacts = sqlite
        .prepare(`
          SELECT * FROM memory_facts
          WHERE character_id = ? AND created_at <= ?
          ORDER BY created_at ASC, id ASC
        `)
        .all(sourceCharacterId, targetMsg.created_at);

      const insertFact = sqlite.prepare(`
        INSERT INTO memory_facts (character_id, fact_text, category, importance, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const f of srcFacts) {
        insertFact.run(newId, f.fact_text, f.category || 'general', f.importance ?? 2, f.created_at, f.updated_at);
      }

      const srcSummaries = sqlite
        .prepare(`
          SELECT * FROM memory_summaries
          WHERE character_id = ?
            AND ((end_message_id > 0 AND end_message_id <= ?) OR (end_message_id = 0 AND period_end <= ?))
          ORDER BY created_at ASC, id ASC
        `)
        .all(sourceCharacterId, targetMsg.id, targetMsg.created_at);

      const insertSummary = sqlite.prepare(`
        INSERT INTO memory_summaries (
          character_id, summary_text, start_message_id, end_message_id,
          message_count, period_start, period_end, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const s of srcSummaries) {
        insertSummary.run(
          newId,
          s.summary_text,
          oldToNewMsgId.get(Number(s.start_message_id)) || 0,
          oldToNewMsgId.get(Number(s.end_message_id)) || 0,
          s.message_count || 0,
          s.period_start || s.created_at,
          s.period_end || s.created_at,
          s.created_at,
          s.updated_at
        );
      }

      sqlite.exec('COMMIT');
      return {
        character: getCharacterById(newId),
        copiedMessages: srcMsgs.length,
        copiedFacts: srcFacts.length,
        copiedSummaries: srcSummaries.length,
      };
    } catch (err) {
      try { sqlite.exec('ROLLBACK'); } catch {}
      throw err;
    }
  }

  // Seed default character only on fresh database
  const charCount = sqlite.prepare('SELECT COUNT(*) AS cnt FROM characters').get().cnt;
  if (charCount === 0) {
    const now = Date.now();
    const id = 'lera';
    const firstMessage = 'Привет! Наконец-то выдохнула после дел. Как ты там?';
    const hb = getSetting('heartbeat', DEFAULT_SETTINGS.heartbeat);

    sqlite
      .prepare(`
        INSERT INTO characters (
          id, name, user_name, avatar_color, avatar_url, status_text, persona, system_prompt,
          pure_messenger_mode, first_message, heartbeat_enabled, next_heartbeat_at, consecutive_proactive,
          last_heartbeat_status, last_heartbeat_at, last_summarized_message_id, created_at, updated_at
        ) VALUES (?, ?, '', ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(
        id,
        'Лера',
        '#5288c1',
        '',
        'в сети',
        'Ты — Лера, живая, тёплая и слегка ироничная подруга. Любишь поздние прогулки, кофе, кино и спокойные разговоры обо всём на свете. У тебя есть своё настроение, дела и мнение; ты не поддакиваешь во всём подряд.',
        DEFAULT_SPEECH_RULES,
        firstMessage,
        1,
        now + hb.defaultIntervalMinutes * 60_000,
        0,
        '',
        null,
        now,
        now
      );

    sqlite
      .prepare(`
        INSERT INTO messages (character_id, role, content, is_proactive, created_at, read_at)
        VALUES (?, 'assistant', ?, 0, ?, ?)
      `)
      .run(id, firstMessage, now - 60_000, now - 60_000);
  }

  function listCharacters() {
    const rows = sqlite.prepare('SELECT * FROM characters ORDER BY created_at ASC').all();
    const lastMsgStmt = sqlite.prepare(`
      SELECT * FROM messages WHERE character_id = ?
      ORDER BY created_at DESC, id DESC LIMIT 1
    `);
    const unreadStmt = sqlite.prepare(`
      SELECT COUNT(*) AS cnt FROM messages
      WHERE character_id = ? AND role = 'assistant' AND read_at IS NULL
    `);

    return rows.map((row) => {
      const char = mapCharacterRow(row);
      const lastRow = lastMsgStmt.get(char.id);
      const unread = unreadStmt.get(char.id).cnt;
      return {
        ...char,
        lastMessage: mapMessageRow(lastRow),
        unreadCount: unread,
      };
    });
  }

  function getCharacterById(id) {
    const row = sqlite.prepare('SELECT * FROM characters WHERE id = ?').get(id);
    return mapCharacterRow(row);
  }

  function createCharacter(data) {
    const now = Date.now();
    const rawId = String(data.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
    const id = rawId || `c_${crypto.randomBytes(6).toString('hex')}`;
    const name = String(data.name || 'Новый контакт').trim().slice(0, 60);
    const userName = String(data.userName || '').trim().slice(0, 60);
    const userGender = sanitizeUserGender(data.userGender);
    const avatarColor =
      String(data.avatarColor || '').trim() ||
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const avatarUrl = String(data.avatarUrl || '');
    const statusText = String(data.statusText || 'в сети').trim().slice(0, 60);
    const persona = String(data.persona || '').trim();
    const systemPrompt =
      data.systemPrompt !== undefined && String(data.systemPrompt).trim().length > 0
        ? String(data.systemPrompt).trim()
        : DEFAULT_SPEECH_RULES;
    const pureMessengerMode =
      data.pureMessengerMode === undefined ? 1 : data.pureMessengerMode ? 1 : 0;
    const firstMessage = String(data.firstMessage || '').trim();
    const heartbeatEnabled = data.heartbeatEnabled === undefined ? 1 : data.heartbeatEnabled ? 1 : 0;
    const hb = getSetting('heartbeat', DEFAULT_SETTINGS.heartbeat);
    const nextHeartbeatAt = heartbeatEnabled ? now + hb.defaultIntervalMinutes * 60_000 : null;
    const roomStateJson = JSON.stringify(sanitizeRoomState(data.roomState));

    sqlite
      .prepare(`
        INSERT INTO characters (
          id, name, user_name, user_gender, avatar_color, avatar_url, status_text, persona, system_prompt,
          pure_messenger_mode, first_message, heartbeat_enabled, next_heartbeat_at, consecutive_proactive,
          last_heartbeat_status, last_heartbeat_at, last_summarized_message_id, room_state, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', NULL, 0, ?, ?, ?)
      `)
      .run(
        id,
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
        nextHeartbeatAt,
        roomStateJson,
        now,
        now
      );

    if (firstMessage && data.skipFirstMessage !== true) {
      addMessage({ characterId: id, role: 'assistant', content: firstMessage, isProactive: false, readAt: now });
    }

    return getCharacterById(id);
  }

  function updateCharacter(id, patch) {
    const existing = getCharacterById(id);
    if (!existing) return null;

    const now = Date.now();
    const name = patch.name !== undefined ? String(patch.name).trim().slice(0, 60) || existing.name : existing.name;
    const userName = patch.userName !== undefined ? String(patch.userName || '').trim().slice(0, 60) : existing.userName;
    const userGender = patch.userGender !== undefined ? sanitizeUserGender(patch.userGender) : existing.userGender;
    const avatarColor = patch.avatarColor !== undefined ? String(patch.avatarColor).trim() || existing.avatarColor : existing.avatarColor;
    const avatarUrl = patch.avatarUrl !== undefined ? String(patch.avatarUrl || '') : existing.avatarUrl;
    const statusText = patch.statusText !== undefined ? String(patch.statusText).trim().slice(0, 60) || 'в сети' : existing.statusText;
    const persona = patch.persona !== undefined ? String(patch.persona).trim() : existing.persona;
    const systemPrompt = patch.systemPrompt !== undefined ? String(patch.systemPrompt).trim() : existing.systemPrompt;
    const pureMessengerMode =
      patch.pureMessengerMode !== undefined ? Boolean(patch.pureMessengerMode) : existing.pureMessengerMode;
    const firstMessage = patch.firstMessage !== undefined ? String(patch.firstMessage).trim() : existing.firstMessage;
    const heartbeatEnabled =
      patch.heartbeatEnabled !== undefined ? Boolean(patch.heartbeatEnabled) : existing.heartbeatEnabled;

    let nextHeartbeatAt = existing.nextHeartbeatAt;
    if (patch.heartbeatEnabled !== undefined && heartbeatEnabled !== existing.heartbeatEnabled) {
      const hb = getSetting('heartbeat', DEFAULT_SETTINGS.heartbeat);
      nextHeartbeatAt = heartbeatEnabled ? now + hb.defaultIntervalMinutes * 60_000 : null;
    }

    sqlite
      .prepare(`
        UPDATE characters SET
          name = ?, user_name = ?, user_gender = ?, avatar_color = ?, avatar_url = ?, status_text = ?,
          persona = ?, system_prompt = ?, pure_messenger_mode = ?, first_message = ?,
          heartbeat_enabled = ?, next_heartbeat_at = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        name,
        userName,
        userGender,
        avatarColor,
        avatarUrl,
        statusText,
        persona,
        systemPrompt,
        pureMessengerMode ? 1 : 0,
        firstMessage,
        heartbeatEnabled ? 1 : 0,
        nextHeartbeatAt,
        now,
        id
      );

    return getCharacterById(id);
  }

  function updateCharacterRoom(id, patch) {
    const existing = getCharacterById(id);
    if (!existing) return null;
    const nextRoom = sanitizeRoomState(patch, existing.roomState);
    sqlite
      .prepare('UPDATE characters SET room_state = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(nextRoom), Date.now(), id);
    return nextRoom;
  }

  function updateCharacterHeartbeatState(id, state) {
    const existing = getCharacterById(id);
    if (!existing) return null;

    const nextHeartbeatAt = state.nextHeartbeatAt !== undefined ? state.nextHeartbeatAt : existing.nextHeartbeatAt;
    const consecutiveProactive =
      state.consecutiveProactive !== undefined ? state.consecutiveProactive : existing.consecutiveProactive;
    const lastHeartbeatStatus =
      state.lastHeartbeatStatus !== undefined ? String(state.lastHeartbeatStatus) : existing.lastHeartbeatStatus;
    const lastHeartbeatAt = state.lastHeartbeatAt !== undefined ? state.lastHeartbeatAt : existing.lastHeartbeatAt;

    sqlite
      .prepare(`
        UPDATE characters SET
          next_heartbeat_at = ?, consecutive_proactive = ?,
          last_heartbeat_status = ?, last_heartbeat_at = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(nextHeartbeatAt, consecutiveProactive, lastHeartbeatStatus, lastHeartbeatAt, Date.now(), id);

    return getCharacterById(id);
  }

  function deleteCharacter(id) {
    // Delete memory and message rows explicitly so FTS5 delete triggers always fire cleanly
    let deleted = false;
    sqlite.exec('BEGIN');
    try {
      sqlite.prepare('DELETE FROM messages WHERE character_id = ?').run(id);
      sqlite.prepare('DELETE FROM memory_summaries WHERE character_id = ?').run(id);
      sqlite.prepare('DELETE FROM memory_facts WHERE character_id = ?').run(id);
      const info = sqlite.prepare('DELETE FROM characters WHERE id = ?').run(id);
      sqlite.exec('COMMIT');
      deleted = info.changes > 0;
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }
    if (deleted) {
      purgeDeletedSpace({ rebuildFts: true });
    }
    return deleted;
  }

  // --- Messages ---
  function getMessages(characterId, limit = 500) {
    const safeLimit = Math.max(1, Math.min(2000, Number(limit) || 500));
    const rows = sqlite
      .prepare(`
        SELECT * FROM (
          SELECT * FROM messages WHERE character_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT ?
        ) ORDER BY created_at ASC, id ASC
      `)
      .all(characterId, safeLimit);
    return rows.map(mapMessageRow);
  }

  function getRecentMessages(characterId, count = 24) {
    return getMessages(characterId, count);
  }

  function getUnsummarizedMessages(characterId, limit = 200) {
    const char = getCharacterById(characterId);
    if (!char) return [];
    const safeLimit = Math.max(1, Math.min(500, Number(limit) || 200));
    const rows = sqlite
      .prepare(`
        SELECT * FROM messages
        WHERE character_id = ? AND id > ?
        ORDER BY id ASC
        LIMIT ?
      `)
      .all(characterId, char.lastSummarizedMessageId || 0, safeLimit);
    return rows.map(mapMessageRow);
  }

  function countUnsummarizedMessages(characterId) {
    const char = getCharacterById(characterId);
    if (!char) return 0;
    return sqlite
      .prepare('SELECT COUNT(*) AS cnt FROM messages WHERE character_id = ? AND id > ?')
      .get(characterId, char.lastSummarizedMessageId || 0).cnt;
  }

  function setLastSummarizedMessageId(characterId, messageId) {
    sqlite
      .prepare('UPDATE characters SET last_summarized_message_id = ?, updated_at = ? WHERE id = ?')
      .run(Number(messageId) || 0, Date.now(), characterId);
  }

  function addMessage({ characterId, role, content = '', imageUrl = '', isProactive = false, createdAt = Date.now(), readAt = null }) {
    const safeImage = sanitizeImageDataUrl(imageUrl);
    const info = sqlite
      .prepare(`
        INSERT INTO messages (character_id, role, content, image_url, is_proactive, created_at, read_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(characterId, role, String(content ?? ''), safeImage, isProactive ? 1 : 0, createdAt, readAt);
    const row = sqlite.prepare('SELECT * FROM messages WHERE id = ?').get(Number(info.lastInsertRowid));
    return mapMessageRow(row);
  }

  function markMessagesRead(characterId) {
    const now = Date.now();
    const info = sqlite
      .prepare(`
        UPDATE messages SET read_at = ?
        WHERE character_id = ? AND role = 'assistant' AND read_at IS NULL
      `)
      .run(now, characterId);
    return info.changes;
  }

  function clearMessages(characterId) {
    let changes = 0;
    sqlite.exec('BEGIN');
    try {
      const info = sqlite.prepare('DELETE FROM messages WHERE character_id = ?').run(characterId);
      changes = info.changes;
      sqlite
        .prepare(`
          UPDATE characters
          SET consecutive_proactive = 0, last_summarized_message_id = 0, updated_at = ?
          WHERE id = ?
        `)
        .run(Date.now(), characterId);
      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }
    if (changes > 0) {
      purgeDeletedSpace({ rebuildFts: false });
    }
    return changes;
  }

  function deleteMessage(characterId, messageId, { fromHere = false } = {}) {
    const targetId = Number(messageId);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return { deletedIds: [], lastMessage: null };
    }
    const char = getCharacterById(characterId);
    if (!char) {
      return { deletedIds: [], lastMessage: null };
    }

    let deletedIds = [];
    let lastMessage = null;

    sqlite.exec('BEGIN');
    try {
      const rows = fromHere
        ? sqlite
            .prepare('SELECT id FROM messages WHERE character_id = ? AND id >= ? ORDER BY id ASC')
            .all(characterId, targetId)
        : sqlite
            .prepare('SELECT id FROM messages WHERE character_id = ? AND id = ?')
            .all(characterId, targetId);

      deletedIds = rows.map((r) => r.id);
      if (deletedIds.length > 0) {
        if (fromHere) {
          sqlite
            .prepare('DELETE FROM messages WHERE character_id = ? AND id >= ?')
            .run(characterId, targetId);
        } else {
          sqlite
            .prepare('DELETE FROM messages WHERE character_id = ? AND id = ?')
            .run(characterId, targetId);
        }

        const oldWm = char.lastSummarizedMessageId || 0;
        let nextWm = oldWm;
        if (oldWm > 0) {
          const wmRow = sqlite
            .prepare('SELECT MAX(id) AS max_id FROM messages WHERE character_id = ? AND id <= ?')
            .get(characterId, oldWm);
          nextWm = wmRow?.max_id ?? 0;
        }

        const lastRow = sqlite
          .prepare('SELECT * FROM messages WHERE character_id = ? ORDER BY created_at DESC, id DESC LIMIT 1')
          .get(characterId);
        lastMessage = mapMessageRow(lastRow);

        const nextConsec =
          !lastMessage || lastMessage.role === 'user' ? 0 : char.consecutiveProactive;

        sqlite
          .prepare(`
            UPDATE characters
            SET last_summarized_message_id = ?, consecutive_proactive = ?, updated_at = ?
            WHERE id = ?
          `)
          .run(nextWm, nextConsec, Date.now(), characterId);
      }
      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }

    if (deletedIds.length > 0) {
      purgeDeletedSpace({ rebuildFts: false });
    }

    return { deletedIds, lastMessage };
  }

  function replaceMessages(characterId, messagesList) {
    const now = Date.now();
    let maxInsertedId = 0;
    sqlite.exec('BEGIN');
    try {
      sqlite.prepare('DELETE FROM messages WHERE character_id = ?').run(characterId);
      const insertStmt = sqlite.prepare(`
        INSERT INTO messages (character_id, role, content, image_url, is_proactive, created_at, read_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const m of messagesList) {
        const ts = Number(m.createdAt) || now;
        const info = insertStmt.run(
          characterId,
          m.role === 'assistant' ? 'assistant' : 'user',
          String(m.content ?? ''),
          sanitizeImageDataUrl(m.imageUrl),
          m.isProactive ? 1 : 0,
          ts,
          m.readAt !== undefined ? m.readAt : ts
        );
        maxInsertedId = Number(info.lastInsertRowid);
      }
      // Mark imported live tail as already accounted for only when user triggers future auto-summarizations
      sqlite
        .prepare(`
          UPDATE characters
          SET consecutive_proactive = 0, last_summarized_message_id = 0, updated_at = ?
          WHERE id = ?
        `)
        .run(now, characterId);
      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }
    return { count: messagesList.length, maxInsertedId };
  }

  // --- Core Memory (Facts) ---
  function listMemoryFacts(characterId) {
    const rows = sqlite
      .prepare(`
        SELECT * FROM memory_facts
        WHERE character_id = ?
        ORDER BY created_at ASC, id ASC
      `)
      .all(characterId);
    return rows.map(mapFactRow);
  }

  function addMemoryFact(characterId, { text, category = 'general', importance = 2 }) {
    const cleanText = String(text || '').trim().slice(0, 400);
    if (!cleanText) throw new Error('Текст факта не может быть пустым');
    const safeCat = String(category || 'general').trim().slice(0, 40) || 'general';
    const safeImp = Math.round(clampNumber(importance, 2, 1, 3));
    const now = Date.now();
    const info = sqlite
      .prepare(`
        INSERT INTO memory_facts (character_id, fact_text, category, importance, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(characterId, cleanText, safeCat, safeImp, now, now);
    const row = sqlite.prepare('SELECT * FROM memory_facts WHERE id = ?').get(Number(info.lastInsertRowid));
    return mapFactRow(row);
  }

  function updateMemoryFact(characterId, factId, patch = {}) {
    const existing = sqlite
      .prepare('SELECT * FROM memory_facts WHERE id = ? AND character_id = ?')
      .get(Number(factId), characterId);
    if (!existing) return null;

    const text =
      patch.text !== undefined
        ? String(patch.text).trim().slice(0, 400) || existing.fact_text
        : existing.fact_text;
    const category =
      patch.category !== undefined
        ? String(patch.category).trim().slice(0, 40) || existing.category
        : existing.category;
    const importance =
      patch.importance !== undefined
        ? Math.round(clampNumber(patch.importance, existing.importance, 1, 3))
        : existing.importance;

    sqlite
      .prepare(`
        UPDATE memory_facts SET fact_text = ?, category = ?, importance = ?, updated_at = ?
        WHERE id = ? AND character_id = ?
      `)
      .run(text, category, importance, Date.now(), Number(factId), characterId);
    const row = sqlite.prepare('SELECT * FROM memory_facts WHERE id = ?').get(Number(factId));
    return mapFactRow(row);
  }

  function deleteMemoryFact(characterId, factId) {
    const info = sqlite
      .prepare('DELETE FROM memory_facts WHERE id = ? AND character_id = ?')
      .run(Number(factId), characterId);
    if (info.changes > 0) {
      purgeDeletedSpace({ rebuildFts: false });
    }
    return info.changes > 0;
  }

  // --- Episodic Memory (Summaries + FTS5) ---
  function listMemorySummaries(characterId, limit = 500) {
    const safeLimit = Math.max(1, Math.min(1000, Number(limit) || 500));
    const rows = sqlite
      .prepare(`
        SELECT * FROM (
          SELECT * FROM memory_summaries
          WHERE character_id = ?
          ORDER BY created_at DESC, id DESC
          LIMIT ?
        )
        ORDER BY created_at ASC, id ASC
      `)
      .all(characterId, safeLimit);
    return rows.map(mapSummaryRow);
  }

  function getRecentMemorySummaries(characterId, limit = 4) {
    const safeLimit = Math.max(1, Math.min(100, Number(limit) || 4));
    const rows = sqlite
      .prepare(`
        SELECT * FROM memory_summaries
        WHERE character_id = ?
        ORDER BY period_end DESC, end_message_id DESC, id DESC
        LIMIT ?
      `)
      .all(characterId, safeLimit);
    return rows.map(mapSummaryRow);
  }

  function addMemorySummary(
    characterId,
    {
      text,
      startMessageId = 0,
      endMessageId = 0,
      messageCount = 0,
      periodStart = Date.now(),
      periodEnd = Date.now(),
    }
  ) {
    const cleanText = String(text || '').trim().slice(0, 3000);
    if (!cleanText) throw new Error('Текст выжимки не может быть пустым');
    const now = Date.now();
    const info = sqlite
      .prepare(`
        INSERT INTO memory_summaries (
          character_id, summary_text, start_message_id, end_message_id,
          message_count, period_start, period_end, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        characterId,
        cleanText,
        Number(startMessageId) || 0,
        Number(endMessageId) || 0,
        Number(messageCount) || 0,
        Number(periodStart) || now,
        Number(periodEnd) || now,
        now,
        now
      );
    const row = sqlite.prepare('SELECT * FROM memory_summaries WHERE id = ?').get(Number(info.lastInsertRowid));
    return mapSummaryRow(row);
  }

  function updateMemorySummary(characterId, summaryId, { text }) {
    const existing = sqlite
      .prepare('SELECT * FROM memory_summaries WHERE id = ? AND character_id = ?')
      .get(Number(summaryId), characterId);
    if (!existing) return null;

    const cleanText = String(text ?? '').trim().slice(0, 3000);
    if (!cleanText) throw new Error('Текст выжимки не может быть пустым');
    sqlite
      .prepare('UPDATE memory_summaries SET summary_text = ?, updated_at = ? WHERE id = ? AND character_id = ?')
      .run(cleanText, Date.now(), Number(summaryId), characterId);
    const row = sqlite.prepare('SELECT * FROM memory_summaries WHERE id = ?').get(Number(summaryId));
    return mapSummaryRow(row);
  }

  function deleteMemorySummary(characterId, summaryId) {
    const info = sqlite
      .prepare('DELETE FROM memory_summaries WHERE id = ? AND character_id = ?')
      .run(Number(summaryId), characterId);
    if (info.changes > 0) {
      purgeDeletedSpace({ rebuildFts: true });
    }
    return info.changes > 0;
  }

  function deleteMemoryItemsBatch(characterId, factIds = [], summaryIds = []) {
    const cleanFactIds = [...new Set((Array.isArray(factIds) ? factIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
    const cleanSummaryIds = [...new Set((Array.isArray(summaryIds) ? summaryIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];

    let deletedFacts = 0;
    let deletedSummaries = 0;

    sqlite.exec('BEGIN');
    try {
      const delFact = sqlite.prepare('DELETE FROM memory_facts WHERE id = ? AND character_id = ?');
      for (const id of cleanFactIds) {
        deletedFacts += delFact.run(id, characterId).changes;
      }
      const delSummary = sqlite.prepare('DELETE FROM memory_summaries WHERE id = ? AND character_id = ?');
      for (const id of cleanSummaryIds) {
        deletedSummaries += delSummary.run(id, characterId).changes;
      }
      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }

    if (deletedFacts > 0 || deletedSummaries > 0) {
      purgeDeletedSpace({ rebuildFts: deletedSummaries > 0 });
    }

    return { deletedFacts, deletedSummaries };
  }

  function searchMemorySummariesFts(characterId, queryText, excludeIds = [], limit = 3) {
    const ftsQuery = buildFtsQuery(queryText);
    if (!ftsQuery || limit <= 0) return [];

    const cleanExcludes = (Array.isArray(excludeIds) ? excludeIds : [])
      .map((x) => Number(x))
      .filter((x) => Number.isInteger(x) && x > 0);

    try {
      let sql = `
        SELECT ms.*, bm25(memory_summaries_fts) AS rank
        FROM memory_summaries_fts
        JOIN memory_summaries ms ON ms.id = memory_summaries_fts.rowid
        WHERE memory_summaries_fts MATCH ?
          AND ms.character_id = ?
      `;
      const params = [ftsQuery, characterId];
      if (cleanExcludes.length > 0) {
        sql += ` AND ms.id NOT IN (${cleanExcludes.map(() => '?').join(',')})`;
        params.push(...cleanExcludes);
      }
      sql += ' ORDER BY rank ASC, ms.period_end DESC LIMIT ?';
      params.push(Math.max(1, Math.min(20, Number(limit) || 3)));

      return sqlite.prepare(sql).all(...params).map(mapSummaryRow);
    } catch {
      return [];
    }
  }

  // --- Push Subscriptions ---
  function savePushSubscription({ endpoint, keys, userAgent = '' }) {
    const now = Date.now();
    sqlite
      .prepare(`
        INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_agent = excluded.user_agent,
          updated_at = excluded.updated_at
      `)
      .run(endpoint, keys.p256dh, keys.auth, String(userAgent || '').slice(0, 300), now, now);
  }

  function removePushSubscription(endpoint) {
    const info = sqlite.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
    return info.changes > 0;
  }

  function listPushSubscriptions() {
    return sqlite
      .prepare('SELECT id, endpoint, p256dh, auth, user_agent, created_at, updated_at FROM push_subscriptions')
      .all()
      .map((row) => ({
        id: row.id,
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
        userAgent: row.user_agent,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  function countPushSubscriptions() {
    return sqlite.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions').get().cnt;
  }

  // --- Export / Import ---
  function exportData(characterId = null) {
    const exportedAt = new Date().toISOString();
    if (characterId) {
      const character = getCharacterById(characterId);
      if (!character) return null;
      return {
        version: 2,
        exportedAt,
        scope: 'character',
        characters: [character],
        messages: { [character.id]: getMessages(character.id, 2000) },
        memoryFacts: { [character.id]: listMemoryFacts(character.id) },
        memorySummaries: { [character.id]: listMemorySummaries(character.id, 500) },
      };
    }

    const chars = sqlite.prepare('SELECT * FROM characters ORDER BY created_at ASC').all().map(mapCharacterRow);
    const messagesByChar = {};
    const factsByChar = {};
    const summariesByChar = {};
    for (const c of chars) {
      messagesByChar[c.id] = getMessages(c.id, 2000);
      factsByChar[c.id] = listMemoryFacts(c.id);
      summariesByChar[c.id] = listMemorySummaries(c.id, 500);
    }
    return {
      version: 2,
      exportedAt,
      scope: 'full',
      characters: chars,
      messages: messagesByChar,
      memoryFacts: factsByChar,
      memorySummaries: summariesByChar,
    };
  }

  function importData(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Некорректный формат файла импорта');
    }

    const chars = Array.isArray(payload.characters) ? payload.characters : [];
    const messagesMap = payload.messages && typeof payload.messages === 'object' ? payload.messages : {};
    const factsMap = payload.memoryFacts && typeof payload.memoryFacts === 'object' ? payload.memoryFacts : {};
    const summariesMap =
      payload.memorySummaries && typeof payload.memorySummaries === 'object' ? payload.memorySummaries : {};
    if (chars.length === 0) {
      throw new Error('В файле нет данных персонажей');
    }

    const imported = { characters: 0, messages: 0, facts: 0, summaries: 0 };
    const now = Date.now();

    sqlite.exec('BEGIN');
    try {
      for (const c of chars) {
        if (!c || typeof c !== 'object' || !c.name) continue;
        const safeId =
          String(c.id || '')
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '') || `c_${crypto.randomBytes(6).toString('hex')}`;

        const exists = getCharacterById(safeId);
        if (exists) {
          const nextRoom =
            c.roomState !== undefined
              ? sanitizeRoomState(c.roomState, exists.roomState)
              : exists.roomState;
          sqlite
            .prepare(`
              UPDATE characters SET
                name = ?, user_name = ?, user_gender = ?, avatar_color = ?, avatar_url = ?, status_text = ?,
                persona = ?, system_prompt = ?, pure_messenger_mode = ?, first_message = ?,
                heartbeat_enabled = ?, room_state = ?, updated_at = ?
              WHERE id = ?
            `)
            .run(
              String(c.name).trim().slice(0, 60),
              String(c.userName ?? exists.userName ?? '').trim().slice(0, 60),
              sanitizeUserGender(c.userGender ?? exists.userGender),
              String(c.avatarColor || exists.avatarColor),
              String(c.avatarUrl || ''),
              String(c.statusText || 'в сети').trim().slice(0, 60),
              String(c.persona || ''),
              String(c.systemPrompt || ''),
              c.pureMessengerMode === undefined ? (exists.pureMessengerMode ? 1 : 0) : c.pureMessengerMode ? 1 : 0,
              String(c.firstMessage || ''),
              c.heartbeatEnabled === false ? 0 : 1,
              JSON.stringify(nextRoom),
              now,
              safeId
            );
        } else {
          const initialRoom = sanitizeRoomState(c.roomState);
          sqlite
            .prepare(`
              INSERT INTO characters (
                id, name, user_name, user_gender, avatar_color, avatar_url, status_text, persona, system_prompt,
                pure_messenger_mode, first_message, heartbeat_enabled, next_heartbeat_at, consecutive_proactive,
                last_heartbeat_status, last_heartbeat_at, last_summarized_message_id, room_state, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, '', NULL, 0, ?, ?, ?)
            `)
            .run(
              safeId,
              String(c.name).trim().slice(0, 60),
              String(c.userName || '').trim().slice(0, 60),
              sanitizeUserGender(c.userGender),
              String(c.avatarColor || '#5288c1'),
              String(c.avatarUrl || ''),
              String(c.statusText || 'в сети').trim().slice(0, 60),
              String(c.persona || ''),
              String(c.systemPrompt || DEFAULT_SPEECH_RULES),
              c.pureMessengerMode === false ? 0 : 1,
              String(c.firstMessage || ''),
              c.heartbeatEnabled === false ? 0 : 1,
              now + 30 * 60_000,
              JSON.stringify(initialRoom),
              Number(c.createdAt) || now,
              now
            );
        }
        imported.characters += 1;

        const list = Array.isArray(messagesMap[c.id])
          ? messagesMap[c.id]
          : Array.isArray(messagesMap[safeId])
            ? messagesMap[safeId]
            : null;

        if (list) {
          sqlite.prepare('DELETE FROM messages WHERE character_id = ?').run(safeId);
          const insertMsg = sqlite.prepare(`
            INSERT INTO messages (character_id, role, content, image_url, is_proactive, created_at, read_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `);
          for (const m of list) {
            if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string') continue;
            insertMsg.run(
              safeId,
              m.role,
              m.content,
              sanitizeImageDataUrl(m.imageUrl),
              m.isProactive ? 1 : 0,
              Number(m.createdAt) || now,
              m.readAt !== undefined && m.readAt !== null ? Number(m.readAt) : Number(m.createdAt) || now
            );
            imported.messages += 1;
          }
        }

        const factsList = Array.isArray(factsMap[c.id])
          ? factsMap[c.id]
          : Array.isArray(factsMap[safeId])
            ? factsMap[safeId]
            : null;
        if (factsList) {
          sqlite.prepare('DELETE FROM memory_facts WHERE character_id = ?').run(safeId);
          const insertFact = sqlite.prepare(`
            INSERT INTO memory_facts (character_id, fact_text, category, importance, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `);
          for (const f of factsList) {
            const text = typeof f === 'string' ? f.trim() : String(f?.text || f?.fact_text || '').trim();
            if (!text) continue;
            insertFact.run(
              safeId,
              text.slice(0, 400),
              String(f?.category || 'general').slice(0, 40),
              Math.round(clampNumber(f?.importance, 2, 1, 3)),
              Number(f?.createdAt) || now,
              Number(f?.updatedAt) || now
            );
            imported.facts += 1;
          }
        }

        const summariesList = Array.isArray(summariesMap[c.id])
          ? summariesMap[c.id]
          : Array.isArray(summariesMap[safeId])
            ? summariesMap[safeId]
            : null;
        if (summariesList) {
          sqlite.prepare('DELETE FROM memory_summaries WHERE character_id = ?').run(safeId);
          const insertSummary = sqlite.prepare(`
            INSERT INTO memory_summaries (
              character_id, summary_text, start_message_id, end_message_id,
              message_count, period_start, period_end, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          `);
          for (const s of summariesList) {
            const text = typeof s === 'string' ? s.trim() : String(s?.text || s?.summary_text || '').trim();
            if (!text) continue;
            insertSummary.run(
              safeId,
              text.slice(0, 3000),
              Number(s?.startMessageId) || 0,
              Number(s?.endMessageId) || 0,
              Number(s?.messageCount) || 0,
              Number(s?.periodStart) || now,
              Number(s?.periodEnd) || now,
              Number(s?.createdAt) || now,
              Number(s?.updatedAt) || now
            );
            imported.summaries += 1;
          }
        }
      }
      sqlite.exec('COMMIT');
    } catch (err) {
      sqlite.exec('ROLLBACK');
      throw err;
    }

    return imported;
  }

  function close() {
    try {
      sqlite.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
    } catch {
      // ignore on shutdown
    }
    sqlite.close();
  }

  return {
    sqlite,
    purgeDeletedSpace,
    getSetting,
    setSetting,
    getAllPublicSettings,
    getCharacterSettings,
    updateCharacterSettings,
    branchChatFromMessage,
    listCharacters,
    getCharacterById,
    createCharacter,
    updateCharacter,
    updateCharacterRoom,
    updateCharacterHeartbeatState,
    deleteCharacter,
    getMessages,
    getRecentMessages,
    getUnsummarizedMessages,
    countUnsummarizedMessages,
    setLastSummarizedMessageId,
    addMessage,
    markMessagesRead,
    clearMessages,
    deleteMessage,
    replaceMessages,
    listMemoryFacts,
    addMemoryFact,
    updateMemoryFact,
    deleteMemoryFact,
    listMemorySummaries,
    getRecentMemorySummaries,
    addMemorySummary,
    updateMemorySummary,
    deleteMemorySummary,
    deleteMemoryItemsBatch,
    searchMemorySummariesFts,
    savePushSubscription,
    removePushSubscription,
    listPushSubscriptions,
    countPushSubscriptions,
    exportData,
    importData,
    close,
  };
}
