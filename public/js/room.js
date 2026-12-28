import { api } from './api.js';
import { drawHinaHD, getHinaHitboxHD } from './hinaArt.js';
import { getLang, onLangChange, t } from './i18n.js';

// Full HD (16:9) Visual-Novel internal resolution; DB coordinates stay canonical in [4, 340]
const CANVAS_W = 1280;
const CANVAS_H = 720;
const CANON_W = 384;
const SX = CANVAS_W / CANON_W;
const FLOOR_Y = 496;
const WINDOW_RECT = { x: 470, y: 84, w: 340, h: 256 };

const OUTFITS = [
  { id: 'blue_shirt_jeans', label: 'Голубая рубашка и джинсы' },
  { id: 'kigurumi', label: 'Кигуруми' },
  { id: 'oversize_hoodie', label: 'Худи оверсайз' },
  { id: 'cozy_sweater', label: 'Уютный свитер' },
  { id: 'pajamas', label: 'Пижама' },
  { id: 'street_cyber', label: 'Кибер-куртка' },
];

const REVEALING_OUTFITS = [
  { id: 'silk_slip', label: 'Шёлковая сорочка' },
  { id: 'boyfriend_shirt', label: 'Рубашка на голое тело' },
  { id: 'crop_shorts', label: 'Кроп-топ и мини-шорты' },
  { id: 'swimsuit', label: 'Купальник' },
  { id: 'evening_dress', label: 'Вечернее мини-платье' },
  { id: 'black_lingerie', label: 'Чёрное бельё' },
  { id: 'red_lingerie', label: 'Красное бельё' },
];

const ACCESSORIES = [
  { id: 'none', label: 'Без' },
  { id: 'headphones', label: 'Наушники' },
  { id: 'cat_ears', label: 'Кошачьи ушки' },
  { id: 'ribbon', label: 'Лента' },
  { id: 'glasses', label: 'Очки' },
];

const EXPRESSIONS = [
  { id: 'soft_smile', label: 'Мягкая улыбка' },
  { id: 'shy', label: 'Смущение' },
  { id: 'cozy_sleepy', label: 'Сонная' },
  { id: 'happy', label: 'Радостная' },
];

const SPOTS = [
  { id: 'bed', label: 'На кровати' },
  { id: 'desk', label: 'У ПК' },
  { id: 'window', label: 'У окна' },
  { id: 'rug', label: 'На ковре' },
];

const WALL_STYLES = [
  { id: 'twilight_blue', label: 'Сумеречный', top: '#182138', mid: '#253354', low: '#1d2740', side: '#141c30', base: '#0f1524', accent: '#3d517d', trim: '#5871a8' },
  { id: 'warm_cream', label: 'Тёплый крем', top: '#5e4e46', mid: '#7d685d', low: '#615047', side: '#4a3d36', base: '#2e241f', accent: '#947e72', trim: '#b59f93' },
  { id: 'sakura_dusk', label: 'Сакура', top: '#3c2645', mid: '#593863', low: '#432b4a', side: '#2f1e36', base: '#1f1324', accent: '#7c5187', trim: '#a371ad' },
  { id: 'dark_loft', label: 'Тёмный лофт', top: '#181b24', mid: '#242936', low: '#1b1f29', side: '#12151c', base: '#0d0f14', accent: '#3b4357', trim: '#56617d' },
];

const FLOOR_STYLES = [
  { id: 'warm_wood', label: 'Тёплое дерево', a: '#5c3d30', b: '#4a3025', line: '#261712', hi: '#785242', grain: 'rgba(28, 12, 8, 0.16)' },
  { id: 'tatami', label: 'Татами', a: '#82734e', b: '#706241', line: '#3b3424', hi: '#9e8e63', grain: 'rgba(42, 36, 20, 0.14)' },
  { id: 'dark_oak', label: 'Тёмный дуб', a: '#382e34', b: '#2b2328', line: '#151114', hi: '#4d3f47', grain: 'rgba(10, 6, 10, 0.24)' },
];

const TIME_OPTIONS = [
  { id: 'auto', label: 'Авто' },
  { id: 'morning', label: 'Утро' },
  { id: 'day', label: 'День' },
  { id: 'sunset', label: 'Закат' },
  { id: 'night', label: 'Ночь' },
];

const WEATHER_OPTIONS = [
  { id: 'clear', label: 'Ясно' },
  { id: 'rain', label: 'Дождь' },
];

const BED_COLORS = [
  '#4e6fa8',
  '#a85a74',
  '#5d7d63',
  '#7e5aa8',
  '#b07d4f',
  '#3e4f63',
];

// Preloaded ComfyUI Variant A hi-bit pixel Hina sprites (extracted transparent PNGs)
const HD_OUTFIT_IDS = [
  'blue_shirt_jeans', 'kigurumi', 'oversize_hoodie', 'cozy_sweater', 'pajamas', 'street_cyber',
  'silk_slip', 'boyfriend_shirt', 'crop_shorts', 'swimsuit', 'evening_dress',
  'black_lingerie', 'red_lingerie',
];

// Measured face / eye / crown anchors per outfit (normalized 0..1) from extract_hd_sprites.ps1
const HD_SPRITE_METRICS = {
  crop_shorts:      { faceX: 0.494, leftEyeX: 0.411, rightEyeX: 0.571, eyeY: 0.121, crownY: 0.008 },
  silk_slip:        { faceX: 0.520, leftEyeX: 0.434, rightEyeX: 0.583, eyeY: 0.112, crownY: 0.008 },
  boyfriend_shirt:  { faceX: 0.530, leftEyeX: 0.455, rightEyeX: 0.605, eyeY: 0.134, crownY: 0.006 },
  swimsuit:         { faceX: 0.535, leftEyeX: 0.460, rightEyeX: 0.605, eyeY: 0.122, crownY: 0.006 },
  evening_dress:    { faceX: 0.501, leftEyeX: 0.422, rightEyeX: 0.578, eyeY: 0.123, crownY: 0.006 },
  blue_shirt_jeans: { faceX: 0.563, leftEyeX: 0.484, rightEyeX: 0.621, eyeY: 0.122, crownY: 0.008 },
  oversize_hoodie:  { faceX: 0.514, leftEyeX: 0.444, rightEyeX: 0.568, eyeY: 0.110, crownY: 0.008 },
  cozy_sweater:     { faceX: 0.546, leftEyeX: 0.462, rightEyeX: 0.606, eyeY: 0.118, crownY: 0.006 },
  pajamas:          { faceX: 0.534, leftEyeX: 0.436, rightEyeX: 0.605, eyeY: 0.146, crownY: 0.008 },
  street_cyber:     { faceX: 0.527, leftEyeX: 0.443, rightEyeX: 0.626, eyeY: 0.158, crownY: 0.006 },
  kigurumi:         { faceX: 0.463, leftEyeX: 0.422, rightEyeX: 0.531, eyeY: 0.156, crownY: 0.061 },
  black_lingerie:   { faceX: 0.551, leftEyeX: 0.469, rightEyeX: 0.607, eyeY: 0.111, crownY: 0.006 },
  red_lingerie:     { faceX: 0.549, leftEyeX: 0.470, rightEyeX: 0.613, eyeY: 0.115, crownY: 0.006 },
};

const FURN_SPRITE_IDS = ['bed', 'desk', 'bookshelf', 'plant', 'lamp', 'poster', 'rug', 'plushie'];
const ACC_SPRITE_IDS = ['cat_ears', 'headphones', 'ribbon', 'glasses'];

// Crisp 2x integer scale of existing hi-bit pixel furn_*.png assets (baseY in 1280x720 canvas space)
const FURN_LAYOUT = {
  bed:       { w: 280, h: 232, baseY: 598, canonW: 84 },
  desk:      { w: 320, h: 272, baseY: 604, canonW: 96 },
  bookshelf: { w: 162, h: 292, baseY: 530, canonW: 49 },
  plant:     { w: 122, h: 172, baseY: 552, canonW: 37 },
  lamp:      { w: 86,  h: 296, baseY: 540, canonW: 26 },
  poster:    { w: 142, h: 188, baseY: 298, canonW: 43 },
  rug:       { w: 292, h: 96,  baseY: 668, canonW: 88 },
  plushie:   { w: 126, h: 92,  baseY: 644, canonW: 38 },
};

const LAYOUT_PRESETS = [
  {
    name: 'Классика',
    hinaSpot: 'bed',
    items: [
      { id: 'bed', x: 34, visible: true },
      { id: 'desk', x: 256, visible: true },
      { id: 'bookshelf', x: 160, visible: true },
      { id: 'plant', x: 14, visible: true },
      { id: 'lamp', x: 126, visible: true },
      { id: 'poster', x: 56, visible: true },
      { id: 'rug', x: 146, visible: true },
      { id: 'plushie', x: 184, visible: true },
    ],
  },
  {
    name: 'Уютный уголок',
    hinaSpot: 'rug',
    items: [
      { id: 'bed', x: 24, visible: true },
      { id: 'desk', x: 274, visible: true },
      { id: 'bookshelf', x: 214, visible: true },
      { id: 'plant', x: 118, visible: true },
      { id: 'lamp', x: 14, visible: true },
      { id: 'poster', x: 46, visible: true },
      { id: 'rug', x: 128, visible: true },
      { id: 'plushie', x: 168, visible: true },
    ],
  },
  {
    name: 'У компьютера',
    hinaSpot: 'desk',
    items: [
      { id: 'bed', x: 272, visible: true },
      { id: 'desk', x: 38, visible: true },
      { id: 'bookshelf', x: 138, visible: true },
      { id: 'plant', x: 10, visible: true },
      { id: 'lamp', x: 246, visible: true },
      { id: 'poster', x: 294, visible: true },
      { id: 'rug', x: 136, visible: true },
      { id: 'plushie', x: 196, visible: true },
    ],
  },
];

const TAP_QUOTES = [
  'эй, не щекочи тт',
  'нравится моя комната?',
  'я тут, у тебя в компе~',
  'ой… ты чего смотришь?',
  'чай уже почти остыл',
  'мне тут так уютно',
  'поболтаем ещё?',
];

const INSTANT_REACTIONS = {
  outfit: {
    blue_shirt_jeans: { text: 'удобно и легко, мой любимый образ!', exp: 'happy', fx: 'hearts' },
    kigurumi: { text: 'хи-хи, смотри, я оленёнок~', exp: 'happy', fx: 'hearts' },
    oversize_hoodie: { text: 'мм, худи такое уютное~', exp: 'happy', fx: 'hearts' },
    cozy_sweater: { text: 'мягкий! прям как облачко', exp: 'happy', fx: 'hearts' },
    pajamas: { text: 'уже спать пора, да?..', exp: 'cozy_sleepy', fx: 'hearts' },
    street_cyber: { text: 'ого, выгляжу круто!', exp: 'happy', fx: 'sparkle' },
    silk_slip: { text: 'о-ой… она такая короткая и шёлковая тт', exp: 'shy', fx: 'hearts' },
    boyfriend_shirt: { text: 'твоя рубашка на мне… не смотри так пристально тт', exp: 'shy', fx: 'hearts' },
    crop_shorts: { text: 'ну и жарко же… тебе правда так нравится?', exp: 'shy', fx: 'hearts' },
    swimsuit: { text: 'в купальнике прямо в комнате?! я щас сгорю со стыда тт', exp: 'shy', fx: 'hearts' },
    evening_dress: { text: 'ух… чувствую себя такой смелой в этом платье~', exp: 'shy', fx: 'sparkle' },
    black_lingerie: { text: 'чёрное кружево… у меня аж сердце колотится, не смотри так тт', exp: 'shy', fx: 'hearts' },
    red_lingerie: { text: 'красное бельё?! ты специально меня до румянца доводишь тт', exp: 'shy', fx: 'hearts' },
  },
  hairAccessory: {
    none: { text: 'так полегче волосам', exp: 'soft_smile', fx: 'sparkle' },
    headphones: { text: 'врубаю любимый плейлист~', exp: 'happy', fx: 'sparkle' },
    cat_ears: { text: 'э-эй… не смейся тт', exp: 'shy', fx: 'hearts' },
    ribbon: { text: 'милая ленточка!', exp: 'shy', fx: 'hearts' },
    glasses: { text: 'ну что, я умная теперь?', exp: 'soft_smile', fx: 'sparkle' },
  },
  expression: {
    soft_smile: { text: 'просто хорошо с тобой', exp: 'soft_smile', fx: 'hearts' },
    shy: { text: 'перестань смотреть тт', exp: 'shy', fx: 'hearts' },
    cozy_sleepy: { text: 'чёт глаза слипаются…', exp: 'cozy_sleepy', fx: 'sparkle' },
    happy: { text: 'настроение супер!', exp: 'happy', fx: 'hearts' },
  },
  hinaSpot: {
    bed: { text: 'на кровати мягче всего', exp: 'cozy_sleepy', fx: 'hearts' },
    desk: { text: 'сяду поближе к чату', exp: 'happy', fx: 'sparkle' },
    window: { text: 'красиво за окном…', exp: 'soft_smile', fx: 'sparkle' },
    rug: { text: 'на ковре тепло и тихо', exp: 'soft_smile', fx: 'hearts' },
  },
  wallStyle: {
    twilight_blue: { text: 'спокойный синий оттенок', exp: 'soft_smile', fx: 'sparkle' },
    warm_cream: { text: 'стало как-то теплее!', exp: 'happy', fx: 'sparkle' },
    sakura_dusk: { text: 'ой, цвет сакуры~', exp: 'shy', fx: 'hearts' },
    dark_loft: { text: 'о, атмосферненько', exp: 'soft_smile', fx: 'sparkle' },
  },
  floorStyle: {
    warm_wood: { text: 'приятный тёплый пол', exp: 'soft_smile', fx: 'sparkle' },
    tatami: { text: 'как в настоящей комнате!', exp: 'happy', fx: 'sparkle' },
    dark_oak: { text: 'стильно смотрится', exp: 'soft_smile', fx: 'sparkle' },
  },
  timeOverride: {
    auto: { text: 'синхронизирую с тобой~', exp: 'soft_smile', fx: 'sparkle' },
    morning: { text: 'доброе утречко!', exp: 'happy', fx: 'sparkle' },
    day: { text: 'столько света сразу', exp: 'happy', fx: 'sparkle' },
    sunset: { text: 'обожаю такой закат…', exp: 'soft_smile', fx: 'hearts' },
    night: { text: 'тихая ночь, только мы', exp: 'cozy_sleepy', fx: 'hearts' },
  },
  weather: {
    clear: { text: 'о, тучи разошлись', exp: 'happy', fx: 'sparkle' },
    rain: { text: 'под дождик так уютно…', exp: 'cozy_sleepy', fx: 'hearts' },
  },
};

function createDefaultRoomState() {
  return {
    outfit: 'blue_shirt_jeans',
    hairAccessory: 'none',
    expression: 'soft_smile',
    hinaSpot: 'bed',
    wallStyle: 'twilight_blue',
    floorStyle: 'warm_wood',
    timeOverride: 'auto',
    weather: 'clear',
    fairyLights: true,
    bedColor: '#4e6fa8',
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
}

function cloneRoomState(state) {
  const base = createDefaultRoomState();
  const src = state && typeof state === 'object' ? state : base;
  const byId = new Map(
    (Array.isArray(src.items) ? src.items : []).map((it) => [it.id, it])
  );
  return {
    ...base,
    ...src,
    customOutfits: Array.isArray(src.customOutfits) ? src.customOutfits.map((o) => ({ ...o })) : [],
    customAccessories: Array.isArray(src.customAccessories) ? src.customAccessories.map((a) => ({ ...a })) : [],
    customItems: Array.isArray(src.customItems) ? src.customItems.map((it) => ({ ...it })) : [],
    customBackgroundUrl: src.customBackgroundUrl || '',
    customWallColor: src.customWallColor || '',
    customFloorColor: src.customFloorColor || '',
    hideDefaultWindow: Boolean(src.hideDefaultWindow),
    characterScale: Number.isFinite(Number(src.characterScale)) ? Number(src.characterScale) : 1.0,
    items: base.items.map((def) => {
      const incoming = byId.get(def.id);
      return incoming
        ? {
            id: def.id,
            type: def.type,
            label: def.label,
            x: Math.max(4, Math.min(340, Math.round(Number(incoming.x) || def.x))),
            visible: incoming.visible === undefined ? def.visible : Boolean(incoming.visible),
          }
        : { ...def };
    }),
  };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function resolveTimeOfDay(timeOverride) {
  if (timeOverride && timeOverride !== 'auto') return timeOverride;
  const h = new Date().getHours();
  if (h >= 6 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'sunset';
  return 'night';
}

function getSkyPalette(tod) {
  switch (tod) {
    case 'morning':
      return {
        sky: ['#3d629c', '#74a2d4', '#cbbcd4', '#f2cba8'],
        tint: 'rgba(255, 224, 182, 0.06)',
        beamTop: 'rgba(255, 236, 198, 0.22)',
        beamBot: 'rgba(255, 236, 198, 0.0)',
        floorGlow: 'rgba(255, 232, 185, 0.16)',
        cityFar: '#59749c',
        cityNear: '#395175',
        winGlow: '#ffebb0',
      };
    case 'day':
      return {
        sky: ['#2a6eb8', '#5298de', '#87c0f0', '#d4ecff'],
        tint: 'rgba(255, 255, 255, 0.01)',
        beamTop: 'rgba(255, 252, 232, 0.18)',
        beamBot: 'rgba(255, 252, 232, 0.0)',
        floorGlow: 'rgba(255, 250, 225, 0.14)',
        cityFar: '#6d90ba',
        cityNear: '#476891',
        winGlow: '#f2f7ff',
      };
    case 'sunset':
      return {
        sky: ['#211c45', '#5c3168', '#b5526c', '#f7b267'],
        tint: 'rgba(235, 112, 84, 0.09)',
        beamTop: 'rgba(255, 174, 112, 0.25)',
        beamBot: 'rgba(255, 140, 88, 0.0)',
        floorGlow: 'rgba(255, 168, 108, 0.18)',
        cityFar: '#49274c',
        cityNear: '#271733',
        winGlow: '#ffcf8f',
      };
    case 'night':
    default:
      return {
        sky: ['#070b1a', '#0f1833', '#192750', '#2b4278'],
        tint: 'rgba(12, 18, 42, 0.22)',
        beamTop: 'rgba(148, 186, 255, 0.16)',
        beamBot: 'rgba(110, 145, 235, 0.0)',
        floorGlow: 'rgba(140, 178, 255, 0.14)',
        cityFar: '#141f3d',
        cityNear: '#090f21',
        winGlow: '#f5d98e',
      };
  }
}

function shadeHex(hex, amt) {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (num & 255) + amt));
  return `rgb(${r}, ${g}, ${b})`;
}

function renderFormattedText(container, text) {
  const source = String(text ?? '');
  const regex = /(\*[^*\n]{1,300}\*)/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(source.slice(lastIndex, match.index)));
    }
    const em = document.createElement('em');
    em.className = 'msg-action';
    em.textContent = match[1].slice(1, -1);
    container.appendChild(em);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < source.length) {
    container.appendChild(document.createTextNode(source.slice(lastIndex)));
  }
}

export function initRoomModal({ getActiveCharacter, showToast }) {
  const modal = document.getElementById('roomModal');
  const closeBtn = document.getElementById('closeRoomBtn');
  const titleEl = document.getElementById('roomTitle');
  const saveIndicatorEl = document.getElementById('roomSaveIndicator');
  const autoReactToggle = document.getElementById('roomAutoReactToggle');
  const askReactionBtn = document.getElementById('roomAskReactionBtn');
  const reactionBanner = document.getElementById('roomReactionBanner');
  const reactionBannerName = document.getElementById('roomReactionName');
  const reactionBannerText = document.getElementById('roomReactionText');
  const reactionBannerClose = document.getElementById('roomReactionCloseBtn');
  const zoomToggleBtn = document.getElementById('roomZoomToggleBtn');
  const canvas = document.getElementById('roomCanvas');
  const controlsBody = document.getElementById('roomControlsBody');
  const tabBtns = Array.from(modal.querySelectorAll('.room-tab-btn'));

  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Preload all 11 hi-bit ComfyUI Hina sprites + 8 existing crisp pixel furniture sprites
  const hinaSprites = {};
  for (const id of HD_OUTFIT_IDS) {
    const img = new Image();
    img.src = `/assets/room/hd/hina_${id}.png`;
    hinaSprites[id] = img;
  }

  const furnSprites = {};
  for (const id of FURN_SPRITE_IDS) {
    const img = new Image();
    img.src = `/assets/room/furn_${id}.png`;
    furnSprites[id] = img;
  }

  const accSprites = {};
  for (const id of ACC_SPRITE_IDS) {
    const img = new Image();
    img.src = `/assets/room/hd/acc_${id}.png`;
    accSprites[id] = img;
  }

  // Offscreen cache for alpha-masked bed blanket color tint
  const bedTintCanvas = document.createElement('canvas');
  bedTintCanvas.width = FURN_LAYOUT.bed.w;
  bedTintCanvas.height = FURN_LAYOUT.bed.h;
  const bedTintCtx = bedTintCanvas.getContext('2d');
  let cachedBedColor = null;

  function updateBedTintCanvas(img, hexColor) {
    if (cachedBedColor === hexColor) return;
    cachedBedColor = hexColor;
    const { w, h } = FURN_LAYOUT.bed;
    bedTintCtx.clearRect(0, 0, w, h);
    bedTintCtx.imageSmoothingEnabled = false;
    bedTintCtx.globalCompositeOperation = 'source-over';
    bedTintCtx.drawImage(img, 0, 0, w, h);
    // Tint only blue blanket pixels so wooden frame, white sheet & throw pillow stay untouched
    const imgData = bedTintCtx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const num = parseInt(hexColor.replace('#', ''), 16);
    const tr = (num >> 16) & 255;
    const tg = (num >> 8) & 255;
    const tb = num & 255;
    const maxT = Math.max(tr, tg, tb) || 1;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 128) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // Blanket region in furn_bed.png has dominant blue channel (distinct from brown wood & warm white pillows)
      if (b > r + 14 && b > g + 6 && r < 175) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 140;
        const nr = Math.min(255, Math.round((tr / maxT) * 200 * lum));
        const ng = Math.min(255, Math.round((tg / maxT) * 200 * lum));
        const nb = Math.min(255, Math.round((tb / maxT) * 200 * lum));
        data[i] = Math.round(r * 0.25 + nr * 0.75);
        data[i + 1] = Math.round(g * 0.25 + ng * 0.75);
        data[i + 2] = Math.round(b * 0.25 + nb * 0.75);
      } else {
        data[i + 3] = 0;
      }
    }
    bedTintCtx.putImageData(imgData, 0, 0);
  }

  let isOpen = false;
  let activeTab = 'outfits';
  let roomState = createDefaultRoomState();
  let currentCharacterId = null;
  let saveTimer = null;
  let reactTimer = null;
  let bannerTimer = null;
  let isRequestingReaction = false;
  let sessionChanges = [];
  let autoReact = localStorage.getItem('roomAutoReact') !== 'false';
  let rafId = null;
  let startTime = performance.now();

  // Smooth animated camera state for Close-up / Full-room toggle
  let isCloseUp = false;
  let camZoom = 1;
  let camX = CANVAS_W / 2;
  let camY = CANVAS_H / 2;

  function updateZoomBtnUI() {
    if (!zoomToggleBtn) return;
    zoomToggleBtn.textContent = isCloseUp ? t('room.zoomOut') : t('room.zoomIn');
    zoomToggleBtn.classList.toggle('active', isCloseUp);
    zoomToggleBtn.classList.toggle('hidden', activeTab === 'layout' || activeTab === 'customize');
  }

  onLangChange(() => {
    if (!isOpen) return;
    const char = getActiveCharacter();
    if (char) titleEl.textContent = `${t('room.title')} — ${char.name}`;
    updateZoomBtnUI();
    renderControls();
  });

  // Dynamic image cache for user-uploaded custom room assets
  const customImgCache = new Map();
  function getCustomImage(url) {
    if (!url) return null;
    if (customImgCache.has(url)) return customImgCache.get(url);
    const img = new Image();
    img.src = url;
    customImgCache.set(url, img);
    return img;
  }

  function findCustomOutfit(id) {
    return (Array.isArray(roomState.customOutfits) ? roomState.customOutfits : []).find((o) => o.id === id) || null;
  }

  function findCustomAccessory(id) {
    return (Array.isArray(roomState.customAccessories) ? roomState.customAccessories : []).find((a) => a.id === id) || null;
  }

  function getCustomItem(id) {
    return (Array.isArray(roomState.customItems) ? roomState.customItems : []).find((it) => it.id === id) || null;
  }

  function getCustomItemHitboxCanvas(it) {
    if (!it) return null;
    const x = Math.round(it.x * SX);
    const w = Math.max(40, Math.round(Number(it.w) || 160));
    const h = Math.max(40, Math.round(Number(it.h) || 160));
    const baseY = Math.round(Number(it.baseY) || 560);
    return { x, y: baseY - h, w, h };
  }

  function drawCustomItem(it, t) {
    if (!it || !it.visible) return;
    const img = getCustomImage(it.imageUrl);
    if (!img?.complete || img.naturalWidth === 0) return;
    const box = getCustomItemHitboxCanvas(it);
    if (!box) return;
    ctx.save();
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    if (activeTab === 'layout' && it.id === selectedItemId) {
      ctx.strokeStyle = '#75b8ff';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
    }
    ctx.restore();
  }

  if (zoomToggleBtn) {
    zoomToggleBtn.addEventListener('click', () => {
      if (activeTab === 'layout') return;
      isCloseUp = !isCloseUp;
      updateZoomBtnUI();
    });
  }

  if (autoReactToggle) {
    autoReactToggle.checked = autoReact;
    autoReactToggle.addEventListener('change', () => {
      autoReact = autoReactToggle.checked;
      localStorage.setItem('roomAutoReact', autoReact ? 'true' : 'false');
      if (!autoReact) {
        clearTimeout(reactTimer);
      } else if (sessionChanges.length > 0) {
        scheduleReactionFlush(2000);
      }
    });
  }

  // Interactive state
  let selectedItemId = 'bed';
  let draggingItemId = null;
  let dragOffsetCanonX = 0;
  let particles = [];
  let speechBubble = null;
  let blushUntil = 0;
  let reactExp = null;
  let reactExpUntil = 0;
  let bounceStartAt = 0;
  let nextBlinkAt = performance.now() + 3400;
  let blinkEndAt = 0;

  // Environmental particles
  const stars = Array.from({ length: 56 }, (_, i) => ({
    x: WINDOW_RECT.x + 14 + ((i * 53 + 19) % (WINDOW_RECT.w - 28)),
    y: WINDOW_RECT.y + 12 + ((i * 37 + 11) % (WINDOW_RECT.h - 90)),
    r: i % 5 === 0 ? 2.0 : 1.2,
    phase: i * 0.77,
  }));
  const raindrops = Array.from({ length: 78 }, (_, i) => ({
    x: WINDOW_RECT.x + ((i * 39) % WINDOW_RECT.w),
    y: WINDOW_RECT.y + ((i * 57) % WINDOW_RECT.h),
    len: 16 + (i % 4) * 7,
    speed: 220 + (i % 5) * 58,
  }));
  const glassDrops = Array.from({ length: 18 }, (_, i) => ({
    x: WINDOW_RECT.x + 16 + ((i * 61) % (WINDOW_RECT.w - 32)),
    y: WINDOW_RECT.y + ((i * 41) % WINDOW_RECT.h),
    speed: 10 + (i % 3) * 8,
  }));
  const clouds = [
    { x: -30, y: 48, w: 120, h: 28, speed: 9 },
    { x: 140, y: 86, w: 94, h: 22, speed: 6.2 },
    { x: 260, y: 38, w: 108, h: 24, speed: 4.8 },
  ];
  const dustMotes = Array.from({ length: 30 }, (_, i) => ({
    x: 400 + ((i * 79) % 540),
    y: 160 + ((i * 47) % 440),
    r: 1.4 + (i % 3) * 0.9,
    phase: i * 1.13,
    speed: 8 + (i % 4) * 5,
  }));

  function getItem(id) {
    return roomState.items.find((it) => it.id === id) || null;
  }

  function itemCanvasX(item) {
    return Math.round(item.x * SX);
  }

  function getItemHitboxCanvas(item) {
    const b = FURN_LAYOUT[item.id];
    if (!b) return null;
    const x = itemCanvasX(item);
    return { x, y: b.baseY - b.h, w: b.w, h: b.h };
  }

  function getHinaAnchor() {
    const bed = getItem('bed');
    const desk = getItem('desk');
    const rug = getItem('rug');

    if (roomState.hinaSpot === 'bed' && bed?.visible) {
      return { x: itemCanvasX(bed) + 158, y: 668 };
    }
    if (roomState.hinaSpot === 'desk' && desk?.visible) {
      return { x: itemCanvasX(desk) + 158, y: 676 };
    }
    if (roomState.hinaSpot === 'window') {
      return { x: WINDOW_RECT.x + WINDOW_RECT.w / 2, y: 646 };
    }
    if (roomState.hinaSpot === 'rug' && rug?.visible) {
      return { x: itemCanvasX(rug) + 165, y: 676 };
    }
    return { x: CANVAS_W / 2, y: 668 };
  }

  function getHinaHeight() {
    const customOutfit = findCustomOutfit(roomState.outfit);
    const baseH = roomState.outfit === 'kigurumi' ? 490 : 465;
    const charScale = Number.isFinite(Number(roomState.characterScale)) ? Number(roomState.characterScale) : 1.0;
    const outfitScale = customOutfit && Number.isFinite(Number(customOutfit.scale)) ? Number(customOutfit.scale) : 1.0;
    return Math.round(baseH * charScale * outfitScale);
  }

  function getHinaHitbox(anchorX, feetY, height) {
    const customOutfit = findCustomOutfit(roomState.outfit);
    const img = customOutfit ? getCustomImage(customOutfit.imageUrl) : hinaSprites[roomState.outfit];
    if (img?.complete && img.naturalWidth > 0) {
      const w = Math.round((img.naturalWidth * height) / img.naturalHeight);
      const offsetY = customOutfit ? (Number(customOutfit.offsetY) || 0) : 0;
      return { x: anchorX - w * 0.5, y: feetY - height + offsetY, w, h: height };
    }
    return getHinaHitboxHD(anchorX, feetY, height);
  }

  function drawHinaSprite(img, opts) {
    const { anchorX, feetY, height, outfit, expression, hairAccessory, blushing, timeSec, bounceY, offsetY = 0, isCustom = false } = opts;
    const metrics = HD_SPRITE_METRICS[outfit] || { faceX: 0.5, leftEyeX: 0.42, rightEyeX: 0.58, eyeY: 0.125, crownY: 0.008 };
    const drawH = height;
    const drawW = Math.round((img.naturalWidth * drawH) / img.naturalHeight);
    const breathY = 1 + Math.sin(timeSec * 2.1) * 0.007;
    const breathX = 1 - Math.sin(timeSec * 2.1) * 0.003;

    // Ground contact shadow beneath feet
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.beginPath();
    ctx.ellipse(anchorX, feetY - 4, drawW * 0.38, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle breathing + tap bounce anchored at feet
    ctx.translate(anchorX, feetY + bounceY + offsetY);
    ctx.scale(breathX, breathY);
    const dx = Math.round(-drawW / 2);
    const dy = -drawH;

    // Crisp hi-bit pixel rendering for built-in pixel sprites; smooth for custom HD uploads
    ctx.imageSmoothingEnabled = Boolean(isCustom);
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.imageSmoothingEnabled = true;

    // Calibrated head coordinates in local sprite space
    const headX = dx + drawW * metrics.faceX;
    const eyeYPos = dy + drawH * metrics.eyeY;
    const lEyeX = dx + drawW * metrics.leftEyeX;
    const rEyeX = dx + drawW * metrics.rightEyeX;
    const crownYPos = dy + drawH * metrics.crownY;
    const eyeSpan = Math.max(18, rEyeX - lEyeX);

    // Subtle crisp hi-bit mood blush accent
    if (blushing) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 118, 152, 0.28)';
      ctx.beginPath();
      ctx.ellipse(lEyeX - eyeSpan * 0.14, eyeYPos + eyeSpan * 0.34, eyeSpan * 0.24, eyeSpan * 0.12, 0, 0, Math.PI * 2);
      ctx.ellipse(rEyeX + eyeSpan * 0.14, eyeYPos + eyeSpan * 0.34, eyeSpan * 0.24, eyeSpan * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 98, 138, 0.52)';
      const bx1 = Math.round(lEyeX - eyeSpan * 0.26);
      const bx2 = Math.round(rEyeX + eyeSpan * 0.04);
      const by = Math.round(eyeYPos + eyeSpan * 0.30);
      for (const bx of [bx1, bx2]) {
        ctx.fillRect(bx, by, 2, 4);
        ctx.fillRect(bx + 4, by, 2, 4);
      }
      ctx.restore();
    }

    // Calibrated hi-bit pixel-art accessories (or custom uploaded accessory)
    if (hairAccessory && hairAccessory !== 'none') {
      const headUnit = Math.max(24, Math.min(31, eyeSpan));
      const customAcc = findCustomAccessory(hairAccessory);
      if (customAcc) {
        const cAccImg = getCustomImage(customAcc.imageUrl);
        if (cAccImg?.complete && cAccImg.naturalWidth > 0) {
          const sc = Number.isFinite(Number(customAcc.scale)) ? Number(customAcc.scale) : 1.0;
          const aw = Math.round(headUnit * 3.0 * sc);
          const ah = Math.round((cAccImg.naturalHeight / cAccImg.naturalWidth) * aw);
          const ox = Number(customAcc.offsetX) || 0;
          const oy = Number(customAcc.offsetY) || 0;
          ctx.drawImage(cAccImg, Math.round(headX - aw / 2 + ox), Math.round(crownYPos - ah * 0.45 + oy), aw, ah);
        }
      } else {
      const accImg = accSprites[hairAccessory];
      if (accImg?.complete && accImg.naturalWidth > 0) {
        const aspect = accImg.naturalHeight / accImg.naturalWidth;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (hairAccessory === 'cat_ears') {
          const aw = Math.round(headUnit * 2.78);
          const ah = Math.round(aw * aspect);
          const ax = Math.round(headX - aw / 2);
          const ay = Math.round(crownYPos + drawH * 0.080 - ah);
          ctx.drawImage(accImg, ax, ay, aw, ah);
        } else if (hairAccessory === 'headphones') {
          const aw = Math.round(headUnit * 3.45);
          const ah = Math.round(aw * aspect);
          const ax = Math.round(headX - aw / 2);
          const ay = Math.round(crownYPos - drawH * 0.014);
          ctx.drawImage(accImg, ax, ay, aw, ah);
        } else if (hairAccessory === 'ribbon') {
          const aw = Math.round(headUnit * 2.1);
          const ah = Math.round(aw * aspect);
          const rx = headX - headUnit * 0.92;
          const ry = crownYPos + drawH * 0.048;
          ctx.translate(rx, ry);
          ctx.rotate(-0.16);
          ctx.drawImage(accImg, Math.round(-aw / 2), Math.round(-ah / 2), aw, ah);
        } else if (hairAccessory === 'glasses') {
          const aw = Math.round(eyeSpan * 1.92);
          const ah = Math.round(aw * aspect);
          const gx = Math.round((lEyeX + rEyeX) / 2 - aw / 2);
          const gy = Math.round(eyeYPos - ah * 0.54);
          ctx.drawImage(accImg, gx, gy, aw, ah);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.restore();
      } else {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (hairAccessory === 'cat_ears') {
          const earBaseY = crownYPos + drawH * 0.012;
          const earW = eyeSpan * 0.56;
          const earH = eyeSpan * 0.74;
          for (const side of [-1, 1]) {
            const ex = headX + side * eyeSpan * 0.70;
            ctx.fillStyle = '#5c3322';
            ctx.strokeStyle = '#1d1210';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ex - side * earW * 0.45, earBaseY + earH * 0.2);
            ctx.lineTo(ex + side * earW * 0.22, earBaseY - earH * 0.92);
            ctx.lineTo(ex + side * earW * 0.65, earBaseY + earH * 0.3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f5a6ba';
            ctx.beginPath();
            ctx.moveTo(ex - side * earW * 0.18, earBaseY + earH * 0.16);
            ctx.lineTo(ex + side * earW * 0.18, earBaseY - earH * 0.56);
            ctx.lineTo(ex + side * earW * 0.42, earBaseY + earH * 0.2);
            ctx.closePath();
            ctx.fill();
          }
        } else if (hairAccessory === 'headphones') {
          const r = eyeSpan * 0.95;
          ctx.strokeStyle = '#1f2636';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(headX, eyeYPos - eyeSpan * 0.08, r, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
          ctx.strokeStyle = '#73c6ff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(headX, eyeYPos - eyeSpan * 0.08, r, Math.PI * 1.18, Math.PI * 1.82);
          ctx.stroke();
          for (const side of [-1, 1]) {
            ctx.fillStyle = '#252e42';
            ctx.strokeStyle = '#10141f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.ellipse(headX + side * (r + 2), eyeYPos, 8, 13, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ff80b5';
            ctx.beginPath();
            ctx.ellipse(headX + side * (r + 2), eyeYPos, 3.5, 7, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (hairAccessory === 'ribbon') {
          const rx = headX - eyeSpan * 0.72;
          const ry = crownYPos + drawH * 0.048;
          ctx.fillStyle = '#e85d84';
          ctx.strokeStyle = '#3b1522';
          ctx.lineWidth = 2;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.ellipse(rx + side * 12, ry, 13, 8, side * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = '#ff9cb8';
          ctx.beginPath();
          ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (hairAccessory === 'glasses') {
          ctx.strokeStyle = '#1d2230';
          ctx.lineWidth = 2.4;
          const gw = eyeSpan * 0.42;
          const gh = eyeSpan * 0.30;
          ctx.fillStyle = 'rgba(200, 232, 255, 0.20)';
          ctx.beginPath();
          ctx.roundRect(lEyeX - gw * 0.55, eyeYPos - gh * 0.5, gw, gh, 4);
          ctx.roundRect(rEyeX - gw * 0.45, eyeYPos - gh * 0.5, gw, gh, 4);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(lEyeX + gw * 0.45, eyeYPos);
          ctx.lineTo(rEyeX - gw * 0.45, eyeYPos);
          ctx.stroke();
        }
        ctx.restore();
      }
      }
    }

    // Crisp pixel mood indicators (sleepy zZz / happy 4-point pixel star)
    if (expression === 'cozy_sleepy') {
      ctx.save();
      const drawPixelZ = (ox, oy, s, col, out) => {
        const px = Math.round(ox), py = Math.round(oy);
        ctx.fillStyle = out;
        ctx.fillRect(px - 1, py - 1, s * 5 + 2, s + 2);
        ctx.fillRect(px - 1, py + s * 4 - 1, s * 5 + 2, s + 2);
        ctx.fillStyle = col;
        ctx.fillRect(px, py, s * 5, s);
        for (let k = 1; k < 4; k++) {
          ctx.fillStyle = out;
          ctx.fillRect(px + (4 - k) * s - 1, py + k * s - 1, s + 2, s + 2);
          ctx.fillStyle = col;
          ctx.fillRect(px + (4 - k) * s, py + k * s, s, s);
        }
        ctx.fillRect(px, py + s * 4, s * 5, s);
      };
      for (let i = 0; i < 2; i++) {
        const phase = (timeSec * 0.65 + i * 0.5) % 1;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.9;
        const zx = headX + drawW * 0.28 + phase * 18;
        const zy = crownYPos + 10 - phase * 42;
        drawPixelZ(zx, zy, i === 0 ? 2 : 3, '#dcebff', '#1c2640');
      }
      ctx.restore();
    } else if (expression === 'happy') {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 3.8);
      const sx = Math.round(headX + drawW * 0.36);
      const sy = Math.round(crownYPos + 20 + Math.sin(timeSec * 2.4) * 5);
      ctx.save();
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      ctx.fillStyle = '#ffef9c';
      ctx.fillRect(sx - 2, sy - 6, 4, 12);
      ctx.fillRect(sx - 6, sy - 2, 12, 4);
      ctx.fillStyle = '#fffde6';
      ctx.fillRect(sx - 1, sy - 1, 2, 2);
      ctx.restore();
    }

    ctx.restore();
  }

  function spawnParticles(type = 'hearts', count = 6) {
    const a = getHinaAnchor();
    const h = getHinaHeight();
    for (let i = 0; i < count; i++) {
      particles.push({
        type,
        x: a.x + (Math.random() - 0.5) * 140,
        y: a.y - h * 0.72 - Math.random() * 60,
        age: i * 0.12,
        maxAge: type === 'hearts' ? 1.8 : 1.4,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  function triggerInstantReaction(text, exp = 'soft_smile', fx = 'sparkle', durationMs = 3000) {
    const now = performance.now();
    bounceStartAt = now;
    if (text) speechBubble = { text, until: now + durationMs };
    reactExp = exp;
    reactExpUntil = now + durationMs;
    if (exp === 'shy') blushUntil = now + durationMs;
    if (fx) spawnParticles(fx, fx === 'hearts' ? 6 : 7);
  }

  function showReactionBanner(text) {
    if (!reactionBanner || !reactionBannerText) return;
    const char = getActiveCharacter();
    if (reactionBannerName) reactionBannerName.textContent = char?.name || 'Хина';
    reactionBannerText.innerHTML = '';
    renderFormattedText(reactionBannerText, text);
    reactionBanner.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => reactionBanner.classList.add('hidden'), 14_000);
  }

  function hideReactionBanner() {
    clearTimeout(bannerTimer);
    if (reactionBanner) reactionBanner.classList.add('hidden');
  }

  // ---------- Painterly Visual-Novel Room Background ----------

  function drawBackground(wall, floor, tod, t) {
    // If a custom 1280x720 background image is uploaded, render it covering the room
    if (roomState.customBackgroundUrl) {
      const bgImg = getCustomImage(roomState.customBackgroundUrl);
      if (bgImg?.complete && bgImg.naturalWidth > 0) {
        const scale = Math.max(CANVAS_W / bgImg.naturalWidth, CANVAS_H / bgImg.naturalHeight);
        const dw = Math.ceil(bgImg.naturalWidth * scale);
        const dh = Math.ceil(bgImg.naturalHeight * scale);
        ctx.drawImage(bgImg, Math.round((CANVAS_W - dw) / 2), Math.round((CANVAS_H - dh) / 2), dw, dh);
        if (!roomState.hideDefaultWindow) drawWindow(tod, t);
        return;
      }
    }

    const effWall = roomState.customWallColor
      ? {
          ...wall,
          top: shadeHex(roomState.customWallColor, -22),
          mid: roomState.customWallColor,
          low: shadeHex(roomState.customWallColor, -12),
          side: shadeHex(roomState.customWallColor, -34),
          base: shadeHex(roomState.customWallColor, -48),
          accent: shadeHex(roomState.customWallColor, 18),
          trim: shadeHex(roomState.customWallColor, 36),
        }
      : wall;
    const effFloor = roomState.customFloorColor
      ? {
          ...floor,
          a: roomState.customFloorColor,
          b: shadeHex(roomState.customFloorColor, -18),
          line: shadeHex(roomState.customFloorColor, -55),
          hi: shadeHex(roomState.customFloorColor, 26),
        }
      : floor;
    wall = effWall;
    floor = effFloor;

    // Wall vertical architectural gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    wallGrad.addColorStop(0, wall.top);
    wallGrad.addColorStop(0.55, wall.mid);
    wallGrad.addColorStop(1, wall.low);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, CANVAS_W, FLOOR_Y);

    // Subtle vertical wallpaper stripe shading
    ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let x = 60; x < CANVAS_W - 60; x += 52) {
      ctx.fillRect(x, 28, 22, FLOOR_Y - 56);
    }

    // Subtle side perspective walls
    const drawSideWall = (isLeft) => {
      const g = ctx.createLinearGradient(isLeft ? 0 : CANVAS_W, 0, isLeft ? 62 : CANVAS_W - 62, 0);
      g.addColorStop(0, wall.side);
      g.addColorStop(1, 'rgba(0,0,0,0.08)');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(0, 0); ctx.lineTo(62, 26); ctx.lineTo(62, FLOOR_Y - 22); ctx.lineTo(0, FLOOR_Y + 52);
      } else {
        ctx.moveTo(CANVAS_W, 0); ctx.lineTo(CANVAS_W - 62, 26); ctx.lineTo(CANVAS_W - 62, FLOOR_Y - 22); ctx.lineTo(CANVAS_W, FLOOR_Y + 52);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawSideWall(true);
    drawSideWall(false);

    // Ceiling molding & crown trim
    ctx.fillStyle = wall.base;
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(CANVAS_W, 0); ctx.lineTo(CANVAS_W - 62, 26); ctx.lineTo(62, 26);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = wall.accent;
    ctx.fillRect(62, 26, CANVAS_W - 124, 9);
    ctx.fillStyle = wall.trim;
    ctx.fillRect(62, 35, CANVAS_W - 124, 2);

    // Soft corner ambient occlusion shadows
    const leftAO = ctx.createLinearGradient(62, 0, 128, 0);
    leftAO.addColorStop(0, 'rgba(0,0,0,0.28)'); leftAO.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftAO; ctx.fillRect(62, 26, 66, FLOOR_Y - 48);
    const rightAO = ctx.createLinearGradient(CANVAS_W - 62, 0, CANVAS_W - 128, 0);
    rightAO.addColorStop(0, 'rgba(0,0,0,0.28)'); rightAO.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rightAO; ctx.fillRect(CANVAS_W - 128, 26, 66, FLOOR_Y - 48);

    // Baseboard molding
    ctx.fillStyle = wall.trim;
    ctx.fillRect(62, FLOOR_Y - 28, CANVAS_W - 124, 3);
    ctx.fillStyle = wall.base;
    ctx.fillRect(62, FLOOR_Y - 25, CANVAS_W - 124, 25);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(62, FLOOR_Y - 4, CANVAS_W - 124, 4);

    // Floor base gradient with perspective planks / tatami
    const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, CANVAS_H);
    floorGrad.addColorStop(0, floor.b);
    floorGrad.addColorStop(1, floor.a);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, FLOOR_Y, CANVAS_W, CANVAS_H - FLOOR_Y);

    if (floor.id === 'tatami') {
      const rows = [FLOOR_Y, FLOOR_Y + 52, FLOOR_Y + 116, FLOOR_Y + 190];
      rows.forEach((ry, ri) => {
        const rh = (rows[ri + 1] || CANVAS_H) - ry;
        ctx.fillStyle = ri % 2 === 0 ? floor.a : floor.b;
        ctx.fillRect(0, ry, CANVAS_W, rh);
        ctx.fillStyle = floor.line;
        ctx.fillRect(0, ry, CANVAS_W, 4);
        ctx.fillStyle = floor.hi;
        ctx.fillRect(0, ry + 4, CANVAS_W, 2);
        const shift = (ri % 2) * 116;
        for (let x = shift + 128; x < CANVAS_W; x += 256) {
          ctx.fillStyle = floor.line;
          ctx.fillRect(x, ry, 5, rh);
        }
        ctx.fillStyle = floor.grain;
        for (let y = ry + 10; y < ry + rh - 4; y += 6) ctx.fillRect(0, y, CANVAS_W, 1.5);
      });
    } else {
      let y = FLOOR_Y;
      let ri = 0;
      while (y < CANVAS_H) {
        const plankH = 22 + ri * 5;
        ctx.fillStyle = ri % 2 === 0 ? floor.a : floor.b;
        ctx.fillRect(0, y, CANVAS_W, plankH);
        ctx.fillStyle = floor.hi;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(0, y, CANVAS_W, 2);
        ctx.globalAlpha = 1;
        ctx.fillStyle = floor.line;
        ctx.fillRect(0, y + plankH - 1.5, CANVAS_W, 1.5);
        for (let p = -4; p <= 4; p++) {
          const tTop = (y - FLOOR_Y) / (CANVAS_H - FLOOR_Y);
          const tBot = (y + plankH - FLOOR_Y) / (CANVAS_H - FLOOR_Y);
          const stagger = ((ri % 3) - 1) * 52;
          const xTop = CANVAS_W / 2 + p * (150 + tTop * 95) + stagger;
          const xBot = CANVAS_W / 2 + p * (150 + tBot * 95) + stagger;
          ctx.strokeStyle = floor.line;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(xTop, y);
          ctx.lineTo(xBot, y + plankH);
          ctx.stroke();
        }
        // Subtle wood grain sheen
        ctx.fillStyle = floor.grain;
        ctx.fillRect((ri * 143) % 860, y + 7, 175, 2);
        ctx.fillRect((ri * 271 + 310) % 1020, y + Math.floor(plankH * 0.65), 130, 1.5);
        y += plankH;
        ri += 1;
      }
    }

    // Minimalist modern analog wall clock
    const cx = 1090;
    const cy = 148;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.arc(cx + 4, cy + 6, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = wall.base;
    ctx.beginPath(); ctx.arc(cx, cy, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#edf1f8';
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      ctx.fillStyle = h % 3 === 0 ? '#2b3447' : '#6c7991';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20, h % 3 === 0 ? 2.2 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const now = new Date();
    const minA = (now.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
    const hrA = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e2538'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(hrA) * 12, cy + Math.sin(hrA) * 12); ctx.stroke();
    ctx.strokeStyle = '#4e84c2'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(minA) * 19, cy + Math.sin(minA) * 19); ctx.stroke();
    ctx.fillStyle = '#d95b6a';
    ctx.beginPath(); ctx.arc(cx, cy, 2.8, 0, Math.PI * 2); ctx.fill();

    if (!roomState.hideDefaultWindow) {
      drawWindow(tod, t);
    }
  }

  function drawWindow(tod, t) {
    const { x, y, w, h } = WINDOW_RECT;
    const pal = getSkyPalette(tod);

    // Outer frame drop shadow & casing
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.roundRect(x - 16, y - 10, w + 32, h + 32, 6); ctx.fill();
    ctx.fillStyle = '#192030';
    ctx.beginPath(); ctx.roundRect(x - 14, y - 14, w + 28, h + 28, 4); ctx.fill();
    ctx.fillStyle = '#3d4a66';
    ctx.fillRect(x - 10, y - 10, w + 20, h + 20);

    // Clip sky scene inside window glass
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();

    const skyGrad = ctx.createLinearGradient(0, y, 0, y + h);
    pal.sky.forEach((col, i) => skyGrad.addColorStop(i / (pal.sky.length - 1), col));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x, y, w, h);

    if (tod === 'night') {
      for (const s of stars) {
        const tw = 0.4 + 0.6 * Math.sin(t * 2.0 + s.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${(tw * 0.9).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      // Moon glow corona + crescent moon
      const mg = ctx.createRadialGradient(x + 255, y + 60, 8, x + 255, y + 60, 74);
      mg.addColorStop(0, 'rgba(225, 238, 255, 0.55)');
      mg.addColorStop(1, 'rgba(180, 210, 255, 0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(x + 255, y + 60, 74, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6d1';
      ctx.beginPath(); ctx.arc(x + 255, y + 60, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.sky[0];
      ctx.beginPath(); ctx.arc(x + 266, y + 53, 21, 0, Math.PI * 2); ctx.fill();
    } else if (tod === 'morning' || tod === 'day') {
      const sg = ctx.createRadialGradient(x + 248, y + 62, 10, x + 248, y + 62, 86);
      sg.addColorStop(0, 'rgba(255, 244, 198, 0.72)');
      sg.addColorStop(1, 'rgba(255, 232, 175, 0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x + 248, y + 62, 86, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath(); ctx.arc(x + 248, y + 62, 24, 0, Math.PI * 2); ctx.fill();
      for (const c of clouds) {
        const cx = x + ((c.x + t * c.speed) % (w + c.w + 40)) - c.w;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(cx + c.w * 0.5, y + c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + c.w * 0.35, y + c.y - 7, c.w * 0.28, c.h * 0.45, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + c.w * 0.65, y + c.y - 5, c.w * 0.24, c.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (tod === 'sunset') {
      const sg = ctx.createRadialGradient(x + 170, y + 168, 12, x + 170, y + 168, 106);
      sg.addColorStop(0, 'rgba(255, 206, 138, 0.85)');
      sg.addColorStop(1, 'rgba(255, 130, 96, 0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x + 170, y + 168, 106, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe3a3';
      ctx.beginPath(); ctx.arc(x + 170, y + 168, 32, 0, Math.PI * 2); ctx.fill();
    }

    // Far & near city silhouette with soft glowing bokeh windows
    ctx.fillStyle = pal.cityFar;
    for (const [bx, bw, bh] of [[0, 48, 72], [44, 52, 96], [92, 58, 66], [148, 44, 114], [190, 62, 82], [250, 56, 98], [302, 42, 74]]) {
      ctx.fillRect(x + bx, y + h - bh, bw, bh);
    }
    ctx.fillStyle = pal.cityNear;
    for (const [bx, bw, bh] of [[0, 42, 52], [36, 56, 78], [88, 42, 48], [126, 52, 98], [178, 46, 60], [222, 58, 86], [280, 62, 58]]) {
      ctx.fillRect(x + bx, y + h - bh, bw, bh);
      if (bh === 98) {
        ctx.fillRect(x + bx + 25, y + h - bh - 22, 2.5, 22);
        if (Math.sin(t * 3) > 0) {
          ctx.fillStyle = '#ff6378';
          ctx.beginPath(); ctx.arc(x + bx + 26, y + h - bh - 24, 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = pal.cityNear;
        }
      }
      if (tod === 'night' || tod === 'sunset') {
        ctx.fillStyle = pal.winGlow;
        for (let wy = y + h - bh + 10; wy < y + h - 8; wy += 12) {
          for (let wx = x + bx + 7; wx < x + bx + bw - 8; wx += 11) {
            if (((wx * 7 + wy * 3) % 11) > 3) {
              ctx.globalAlpha = 0.72;
              ctx.fillRect(wx, wy, 4.5, 6);
            }
          }
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.cityNear;
      }
    }

    // Rain overlay & sliding window droplets
    if (roomState.weather === 'rain') {
      ctx.fillStyle = 'rgba(18, 28, 52, 0.25)';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = tod === 'night' ? 'rgba(188, 218, 255, 0.48)' : 'rgba(232, 244, 255, 0.62)';
      ctx.lineWidth = 1.4;
      for (const r of raindrops) {
        const ry = y + ((r.y - y + t * r.speed) % h);
        const rx = x + ((r.x - x + t * r.speed * 0.2) % w);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + r.len); ctx.stroke();
      }
      for (const d of glassDrops) {
        const dy = y + ((d.y - y + t * d.speed) % (h - 8));
        ctx.fillStyle = 'rgba(225, 240, 255, 0.22)';
        ctx.fillRect(d.x - 1, dy - 14, 2, 14);
        ctx.fillStyle = 'rgba(235, 245, 255, 0.72)';
        ctx.beginPath(); ctx.ellipse(d.x, dy, 2.4, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Diagonal glass sheen reflections
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(x + 28, y); ctx.lineTo(x + 86, y); ctx.lineTo(x + 12, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + 110);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // Window mullions (crossbar)
    ctx.fillStyle = '#252e42';
    ctx.fillRect(x + w / 2 - 4, y, 8, h);
    ctx.fillRect(x, y + h * 0.56, w, 8);
    ctx.fillStyle = '#4e5f85';
    ctx.fillRect(x + w / 2 - 4, y, 2, h);
    ctx.fillRect(x, y + h * 0.56, w, 2);

    // Curtain rod & soft draped curtains
    ctx.fillStyle = '#1f2536';
    ctx.fillRect(x - 52, y - 28, w + 104, 8);
    ctx.fillStyle = '#d4bc84';
    ctx.beginPath(); ctx.arc(x - 54, y - 24, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + w + 54, y - 24, 9, 0, Math.PI * 2); ctx.fill();

    const cDark = tod === 'night' ? '#242e4a' : '#586285';
    const cMid  = tod === 'night' ? '#3d4d75' : '#8590b8';
    const cHi   = tod === 'night' ? '#5e73a8' : '#b2bce0';
    const drawCurtain = (cxStart, isLeft) => {
      const cw = 72;
      const ch = h + 86;
      const cg = ctx.createLinearGradient(cxStart, 0, cxStart + cw, 0);
      cg.addColorStop(0, cDark);
      cg.addColorStop(0.22, cHi);
      cg.addColorStop(0.42, cMid);
      cg.addColorStop(0.66, cHi);
      cg.addColorStop(0.84, cDark);
      cg.addColorStop(1, cMid);
      ctx.fillStyle = cg;
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(cxStart, y - 24);
        ctx.lineTo(cxStart + cw, y - 24);
        ctx.quadraticCurveTo(cxStart + cw - 12, y + h * 0.42, cxStart + cw - 22, y + h * 0.64);
        ctx.quadraticCurveTo(cxStart + cw - 6, y + h * 0.84, cxStart + cw + 4, y + ch);
        ctx.lineTo(cxStart - 4, y + ch);
        ctx.quadraticCurveTo(cxStart + 4, y + h * 0.64, cxStart, y - 24);
      } else {
        ctx.moveTo(cxStart, y - 24);
        ctx.lineTo(cxStart + cw, y - 24);
        ctx.quadraticCurveTo(cxStart + cw - 4, y + h * 0.64, cxStart + cw + 4, y + ch);
        ctx.lineTo(cxStart - 4, y + ch);
        ctx.quadraticCurveTo(cxStart + 6, y + h * 0.84, cxStart + 22, y + h * 0.64);
        ctx.quadraticCurveTo(cxStart + 12, y + h * 0.42, cxStart, y - 24);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c9b079';
      ctx.beginPath();
      ctx.roundRect(cxStart + (isLeft ? 2 : 20), y + h * 0.62, cw - 22, 9, 4);
      ctx.fill();
    };
    drawCurtain(x - 46, true);
    drawCurtain(x + w - 26, false);

    // Window sill
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(x - 24, y + h + 18, w + 48, 8);
    ctx.fillStyle = '#2b364d';
    ctx.fillRect(x - 24, y + h + 6, w + 48, 14);
    ctx.fillStyle = '#5c7099';
    ctx.fillRect(x - 24, y + h + 4, w + 48, 4);
  }

  function drawFairyLights(t) {
    if (!roomState.fairyLights) return;
    const segments = [
      { x1: 62, y1: 48, x2: 448, y2: 64, droop: 46 },
      { x1: 448, y1: 64, x2: 832, y2: 58, droop: 34 },
      { x1: 832, y1: 58, x2: 1218, y2: 48, droop: 46 },
    ];
    const bulbCols = ['#ffe396', '#ffbad6', '#a8f0ef', '#fff0b8'];

    for (const seg of segments) {
      ctx.strokeStyle = '#222636';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const u = i / 40;
        const wx = seg.x1 + (seg.x2 - seg.x1) * u;
        const wy = seg.y1 + (seg.y2 - seg.y1) * u + Math.sin(u * Math.PI) * seg.droop;
        if (i === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();

      for (let i = 1; i < 8; i++) {
        const u = i / 8;
        const wx = seg.x1 + (seg.x2 - seg.x1) * u;
        const wy = seg.y1 + (seg.y2 - seg.y1) * u + Math.sin(u * Math.PI) * seg.droop;
        const pulse = 0.72 + 0.28 * Math.sin(t * 2.4 + wx * 0.02);
        const col = bulbCols[Math.floor(wx / 72) % bulbCols.length];

        const g = ctx.createRadialGradient(wx, wy + 8, 2, wx, wy + 8, 34);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(255,240,200,0)');
        ctx.save();
        ctx.globalAlpha = 0.36 * pulse;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(wx, wy + 8, 34, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(wx, wy + 7, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(wx - 1.5, wy + 5.5, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ---------- Painterly HD Visual-Novel Furniture ----------

  function drawFurnitureItem(item, tod, t) {
    if (!item?.visible) return;
    const layout = FURN_LAYOUT[item.id];
    if (!layout) return;
    const x = itemCanvasX(item);
    const y = layout.baseY - layout.h;
    const { w, h } = layout;

    ctx.save();

    if (item.id !== 'poster' && item.id !== 'rug') {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, layout.baseY - 4, w * 0.48, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle atmospheric glow behind crisp pixel lamp / desk sprites
    if (item.id === 'lamp') {
      const isLit = tod === 'night' || tod === 'sunset' || roomState.fairyLights;
      if (isLit) {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.5);
        const lg = ctx.createRadialGradient(x + w / 2, y + 48, 8, x + w / 2, y + 48, 155);
        lg.addColorStop(0, `rgba(255, 214, 140, ${(0.42 * pulse).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(255, 200, 120, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(x + w / 2, y + 48, 155, 0, Math.PI * 2); ctx.fill();
      }
    } else if (item.id === 'desk') {
      const mg = ctx.createRadialGradient(x + 148, y + 72, 10, x + 148, y + 72, 118);
      mg.addColorStop(0, 'rgba(110, 184, 255, 0.34)');
      mg.addColorStop(1, 'rgba(110, 184, 255, 0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(x + 148, y + 72, 118, 0, Math.PI * 2); ctx.fill();
    }

    // Primary crisp 2x hi-bit pixel furniture sprite
    const furnImg = furnSprites[item.id];
    if (furnImg?.complete && furnImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(furnImg, x, y, w, h);
      if (item.id === 'bed' && roomState.bedColor && roomState.bedColor !== '#4e6fa8') {
        updateBedTintCanvas(furnImg, roomState.bedColor);
        ctx.drawImage(bedTintCanvas, x, y, w, h);
      }
      ctx.imageSmoothingEnabled = true;

      // Subtle animated steam above desk mug when pixel desk is rendered
      if (item.id === 'desk') {
        ctx.strokeStyle = 'rgba(255,255,255,0.44)';
        ctx.lineWidth = 2;
        const st = (t * 22) % 30;
        ctx.beginPath();
        ctx.moveTo(x + 70, y + 124 - st * 0.55);
        ctx.quadraticCurveTo(x + 65, y + 112 - st * 0.55, x + 72, y + 100 - st * 0.55);
        ctx.stroke();
      }

      drawSelectionFrame(item);
      ctx.restore();
      return;
    }

    if (item.id === 'poster') {
      // Framed anime sunset poster
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(x + 8, y + 10, w, h);
      ctx.fillStyle = '#212636';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 4); ctx.fill();
      const pg = ctx.createLinearGradient(x, y + 10, x, y + h - 10);
      pg.addColorStop(0, '#332459');
      pg.addColorStop(0.55, '#c45b7d');
      pg.addColorStop(1, '#ffd08f');
      ctx.fillStyle = pg;
      ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
      ctx.fillStyle = '#fff1c9';
      ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.52, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b1b3d';
      ctx.beginPath();
      ctx.moveTo(x + 10, y + h - 10);
      ctx.lineTo(x + 10, y + h * 0.68);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.58, x + w - 10, y + h * 0.72);
      ctx.lineTo(x + w - 10, y + h - 10);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 10, y + 10, w - 20, h - 20);
    } else if (item.id === 'rug') {
      // Soft plush oval bedroom rug
      const rg = ctx.createRadialGradient(x + w / 2, y + h / 2, 14, x + w / 2, y + h / 2, w * 0.52);
      rg.addColorStop(0, '#85607c');
      rg.addColorStop(0.76, '#694961');
      rg.addColorStop(1, '#4c3446');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * 0.49, h * 0.46, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(235, 208, 224, 0.28)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w * 0.42, h * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    } else if (item.id === 'bookshelf') {
      // Tall warm walnut bookshelf packed with pastel manga spines
      ctx.fillStyle = '#3b241b';
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
      ctx.fillStyle = '#633e2e';
      ctx.fillRect(x + 6, y + 8, w - 12, h - 14);
      const bookCols = ['#e6889e', '#78a7d9', '#f0cf86', '#8ec79e', '#b38fd9', '#f0a67d', '#dce5f2'];
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = y + 20 + shelf * 64;
        ctx.fillStyle = '#2d1a13';
        ctx.fillRect(x + 12, sy, w - 24, 52);
        let bx = x + 16;
        let bi = shelf * 5;
        while (bx < x + w - 28) {
          const bw = 11 + (bi % 4) * 3;
          const bh = 38 + (bi % 3) * 5;
          ctx.fillStyle = bookCols[bi % bookCols.length];
          ctx.fillRect(bx, sy + 52 - bh, bw, bh);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(bx + 2, sy + 52 - bh + 6, bw - 4, 3);
          bx += bw + 3;
          bi++;
        }
        ctx.fillStyle = '#7a4d3a';
        ctx.fillRect(x + 10, sy + 52, w - 20, 8);
      }
    } else if (item.id === 'lamp') {
      // Tall warm floor lamp with glowing fabric shade
      const isLit = tod === 'night' || tod === 'sunset' || roomState.fairyLights;
      if (isLit) {
        const pulse = 0.88 + 0.12 * Math.sin(t * 2.5);
        const lg = ctx.createRadialGradient(x + w / 2, y + 48, 8, x + w / 2, y + 48, 155);
        lg.addColorStop(0, `rgba(255, 214, 140, ${(0.42 * pulse).toFixed(2)})`);
        lg.addColorStop(1, 'rgba(255, 200, 120, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(x + w / 2, y + 48, 155, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#2d2926';
      ctx.beginPath(); ctx.ellipse(x + w / 2, layout.baseY - 8, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#524942';
      ctx.fillRect(x + w / 2 - 4, y + 72, 8, h - 82);
      const sg = ctx.createLinearGradient(x, y, x + w, y);
      sg.addColorStop(0, isLit ? '#ffd491' : '#a8a098');
      sg.addColorStop(0.5, isLit ? '#fff5d9' : '#d6cfc7');
      sg.addColorStop(1, isLit ? '#e6a863' : '#8f877f');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(x + 14, y + 8); ctx.lineTo(x + w - 14, y + 8);
      ctx.lineTo(x + w - 2, y + 74); ctx.lineTo(x + 2, y + 74);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3d2f24'; ctx.lineWidth = 2; ctx.stroke();
    } else if (item.id === 'plant') {
      // Ceramic pot + lush arched pointed monstera leaves
      const leaves = [
        { ang: -0.92, len: 74, wid: 26, c: '#2f6342' },
        { ang: 0.85,  len: 68, wid: 24, c: '#285438' },
        { ang: -0.45, len: 86, wid: 30, c: '#44825a' },
        { ang: 0.42,  len: 82, wid: 28, c: '#3b734e' },
        { ang: 0.0,   len: 92, wid: 30, c: '#589c70' },
      ];
      const basePx = x + w / 2;
      const basePy = y + 96;
      for (const lf of leaves) {
        const a = lf.ang + Math.sin(t * 1.4 + lf.ang * 3) * 0.03;
        ctx.save();
        ctx.translate(basePx, basePy);
        ctx.rotate(a);
        ctx.strokeStyle = '#2b573b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -lf.len * 0.45); ctx.stroke();
        ctx.fillStyle = lf.c;
        ctx.beginPath();
        ctx.moveTo(0, -lf.len * 0.25);
        ctx.bezierCurveTo(-lf.wid, -lf.len * 0.4, -lf.wid * 0.85, -lf.len * 0.88, 0, -lf.len);
        ctx.bezierCurveTo(lf.wid * 0.85, -lf.len * 0.88, lf.wid, -lf.len * 0.4, 0, -lf.len * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(0, -lf.len * 0.3); ctx.lineTo(0, -lf.len * 0.9); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#cf9e7c';
      ctx.beginPath();
      ctx.moveTo(x + 24, y + 96); ctx.lineTo(x + w - 24, y + 96);
      ctx.lineTo(x + w - 32, layout.baseY - 4); ctx.lineTo(x + 32, layout.baseY - 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6e4933'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#e6b897';
      ctx.fillRect(x + 20, y + 90, w - 40, 12);
      ctx.strokeRect(x + 20, y + 90, w - 40, 12);
    } else if (item.id === 'bed') {
      // Cozy wooden bed with plump pillows & user-selected blanket color
      const blanket = roomState.bedColor || '#4e6fa8';
      const blanketDark = shadeHex(blanket, -38);
      const blanketHi = shadeHex(blanket, 36);
      // Headboard
      ctx.fillStyle = '#5c392b';
      ctx.beginPath(); ctx.roundRect(x, y, 52, h - 18, [18, 18, 4, 4]); ctx.fill();
      ctx.strokeStyle = '#2e1a12'; ctx.lineWidth = 2; ctx.stroke();
      // Mattress base
      ctx.fillStyle = '#e6ecf5';
      ctx.beginPath(); ctx.roundRect(x + 20, y + 66, w - 26, h - 102, 10); ctx.fill();
      ctx.strokeStyle = '#8d9bb0'; ctx.lineWidth = 2; ctx.stroke();
      // Plump pillows
      for (const [px, py, rot] of [[x + 36, y + 48, -0.18], [x + 62, y + 58, 0.1]]) {
        ctx.save(); ctx.translate(px + 28, py + 20); ctx.rotate(rot);
        ctx.fillStyle = '#f5f8fc';
        ctx.beginPath(); ctx.roundRect(-30, -22, 60, 42, 14); ctx.fill();
        ctx.strokeStyle = '#9aa8bd'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      }
      // Cozy folded blanket
      const bg = ctx.createLinearGradient(x + 80, y + 58, x + w, y + h);
      bg.addColorStop(0, blanketHi);
      bg.addColorStop(0.45, blanket);
      bg.addColorStop(1, blanketDark);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x + 86, y + 64, w - 90, h - 98, [12, 14, 10, 10]);
      ctx.fill();
      ctx.strokeStyle = shadeHex(blanket, -55); ctx.lineWidth = 2; ctx.stroke();
      // Folded white top sheet rim
      ctx.fillStyle = '#eef3fa';
      ctx.beginPath(); ctx.roundRect(x + 82, y + 62, 24, h - 94, 8); ctx.fill();
      // Wooden bed frame & legs
      ctx.fillStyle = '#6b4232';
      ctx.beginPath(); ctx.roundRect(x + 10, layout.baseY - 46, w - 14, 24, 5); ctx.fill();
      ctx.fillStyle = '#472a1f';
      ctx.fillRect(x + 18, layout.baseY - 22, 16, 22);
      ctx.fillRect(x + w - 34, layout.baseY - 22, 16, 22);
    } else if (item.id === 'desk') {
      // Modern anime bedroom PC setup with glowing monitor & steaming mug
      const mg = ctx.createRadialGradient(x + 148, y + 72, 10, x + 148, y + 72, 118);
      mg.addColorStop(0, 'rgba(110, 184, 255, 0.36)');
      mg.addColorStop(1, 'rgba(110, 184, 255, 0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(x + 148, y + 72, 118, 0, Math.PI * 2); ctx.fill();

      // Desk chair behind desk
      ctx.fillStyle = '#252938';
      ctx.beginPath(); ctx.roundRect(x + 98, y + 4, 92, 108, 22); ctx.fill();
      ctx.strokeStyle = '#12151f'; ctx.lineWidth = 2; ctx.stroke();

      // Monitor
      ctx.fillStyle = '#181c26';
      ctx.beginPath(); ctx.roundRect(x + 68, y + 26, 154, 92, 8); ctx.fill();
      const scr = ctx.createLinearGradient(x + 76, y + 34, x + 214, y + 110);
      scr.addColorStop(0, '#182438'); scr.addColorStop(1, '#263a5c');
      ctx.fillStyle = scr;
      ctx.fillRect(x + 76, y + 34, 138, 76);
      // Chat bubbles on screen
      ctx.fillStyle = '#4e84c2';
      ctx.beginPath(); ctx.roundRect(x + 144, y + 44, 60, 14, 6); ctx.fill();
      ctx.fillStyle = '#334866';
      ctx.beginPath(); ctx.roundRect(x + 86, y + 66, 72, 14, 6); ctx.fill();
      ctx.fillStyle = '#4e84c2';
      ctx.beginPath(); ctx.roundRect(x + 132, y + 88, 72, 14, 6); ctx.fill();
      ctx.fillStyle = '#272c3a';
      ctx.fillRect(x + 134, y + 118, 22, 16);
      ctx.fillRect(x + 114, y + 132, 62, 6);

      // RGB PC Tower
      ctx.fillStyle = '#1d2230';
      ctx.beginPath(); ctx.roundRect(x + 236, y + 22, 66, 118, 6); ctx.fill();
      ctx.strokeStyle = '#11141c'; ctx.lineWidth = 2; ctx.stroke();
      for (const [fy, fc] of [[50, '#ff80c4'], [82, '#73d8ff'], [114, '#a18cff']]) {
        ctx.strokeStyle = fc; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.arc(x + 269, y + fy, 11, 0, Math.PI * 2); ctx.stroke();
      }

      // Warm oak desktop
      ctx.fillStyle = '#87573c';
      ctx.beginPath(); ctx.roundRect(x, y + 134, w, 20, 4); ctx.fill();
      ctx.fillStyle = '#a87050';
      ctx.fillRect(x + 2, y + 134, w - 4, 5);
      // Drawers & legs
      ctx.fillStyle = '#633e2b';
      ctx.fillRect(x + 12, y + 154, 78, h - 154);
      ctx.fillRect(x + w - 28, y + 154, 16, h - 154);
      ctx.strokeStyle = '#3b2217'; ctx.lineWidth = 2;
      for (const dy of [164, 192, 220]) {
        ctx.strokeRect(x + 20, y + dy, 62, 22);
        ctx.fillStyle = '#d4b477';
        ctx.fillRect(x + 44, y + dy + 9, 14, 4);
      }

      // Steaming tea mug
      ctx.fillStyle = '#f2eadc';
      ctx.beginPath(); ctx.roundRect(x + 26, y + 106, 28, 30, 5); ctx.fill();
      ctx.strokeStyle = '#857766'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.48)'; ctx.lineWidth = 2.2;
      const st = (t * 22) % 30;
      ctx.beginPath();
      ctx.moveTo(x + 36, y + 100 - st * 0.6);
      ctx.quadraticCurveTo(x + 31, y + 88 - st * 0.6, x + 38, y + 76 - st * 0.6);
      ctx.stroke();
    } else if (item.id === 'plushie') {
      // Cute plump cream-white cat plushie with pink inner ears
      const cx = x + w / 2;
      const cy = y + h * 0.62;
      ctx.fillStyle = '#f7efe6';
      ctx.strokeStyle = '#80685c'; ctx.lineWidth = 2;
      // Body
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, 34, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Head
      ctx.beginPath(); ctx.ellipse(cx, cy - 26, 28, 23, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Ears
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#f7efe6';
        ctx.beginPath();
        ctx.moveTo(cx + s * 10, cy - 42); ctx.lineTo(cx + s * 22, cy - 62); ctx.lineTo(cx + s * 26, cy - 36);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f5b0c0';
        ctx.beginPath();
        ctx.moveTo(cx + s * 14, cy - 42); ctx.lineTo(cx + s * 21, cy - 54); ctx.lineTo(cx + s * 23, cy - 38);
        ctx.closePath(); ctx.fill();
      }
      // Face
      ctx.fillStyle = '#4a3530';
      ctx.beginPath(); ctx.arc(cx - 10, cy - 26, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 10, cy - 26, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f28ca6';
      ctx.beginPath(); ctx.arc(cx, cy - 20, 2.8, 0, Math.PI * 2); ctx.fill();
    }

    drawSelectionFrame(item);
    ctx.restore();
  }

  function drawSpeechBubble(cx, topY, text) {
    ctx.save();
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    const textW = Math.ceil(ctx.measureText(text).width);
    const bw = Math.min(CANVAS_W - 64, textW + 44);
    const bh = 48;
    const bx = Math.max(24, Math.min(CANVAS_W - bw - 24, Math.round(cx - bw / 2)));
    const by = Math.max(18, Math.round(topY - bh));

    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.roundRect(bx + 4, by + 5, bw, bh, 16); ctx.fill();

    ctx.fillStyle = '#f8faff';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 16); ctx.fill();
    ctx.strokeStyle = '#2d3a54'; ctx.lineWidth = 2.2; ctx.stroke();

    const tx = Math.max(bx + 24, Math.min(bx + bw - 24, cx));
    ctx.fillStyle = '#f8faff';
    ctx.beginPath(); ctx.moveTo(tx - 9, by + bh - 2); ctx.lineTo(tx + 9, by + bh - 2); ctx.lineTo(tx, by + bh + 12); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#1b2436';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 22, by + bh / 2 + 1);
    ctx.restore();
  }

  function drawParticles(t) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += 1 / 60;
      if (p.age > p.maxAge) {
        particles.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, 1 - p.age / p.maxAge);
      const pxPos = p.x + Math.sin(p.age * 4.5 + p.phase) * 14;
      const pyPos = p.y - p.age * 68;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.type === 'hearts') {
        ctx.fillStyle = '#ff6b98';
        ctx.beginPath();
        ctx.arc(pxPos - 6, pyPos, 6.5, 0, Math.PI * 2);
        ctx.arc(pxPos + 6, pyPos, 6.5, 0, Math.PI * 2);
        ctx.moveTo(pxPos - 12, pyPos + 2);
        ctx.lineTo(pxPos, pyPos + 18);
        ctx.lineTo(pxPos + 12, pyPos + 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#ffea9c';
        ctx.beginPath();
        ctx.moveTo(pxPos, pyPos - 11); ctx.lineTo(pxPos + 3, pyPos - 3);
        ctx.lineTo(pxPos + 11, pyPos); ctx.lineTo(pxPos + 3, pyPos + 3);
        ctx.lineTo(pxPos, pyPos + 11); ctx.lineTo(pxPos - 3, pyPos + 3);
        ctx.lineTo(pxPos - 11, pyPos); ctx.lineTo(pxPos - 3, pyPos - 3);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawSelectionFrame(item) {
    if (activeTab !== 'layout' || item.id !== selectedItemId || !item.visible) return;
    const box = getItemHitboxCanvas(item);
    if (!box) return;
    ctx.save();
    ctx.strokeStyle = '#75b8ff';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(box.x - 4, box.y - 4, box.w + 8, box.h + 8);
    ctx.restore();
  }

  // ---------- Main Full HD Render Loop ----------

  function renderFrame(nowMs) {
    if (!isOpen) return;
    const t = (nowMs - startTime) / 1000;
    const wall = WALL_STYLES.find((w) => w.id === roomState.wallStyle) || WALL_STYLES[0];
    const floor = FLOOR_STYLES.find((f) => f.id === roomState.floorStyle) || FLOOR_STYLES[0];
    const tod = resolveTimeOfDay(roomState.timeOverride);
    const sky = getSkyPalette(tod);

    // Automatic natural blinking
    if (nowMs > blinkEndAt && nowMs > nextBlinkAt) {
      nextBlinkAt = nowMs + 3200 + Math.random() * 2200;
      blinkEndAt = nextBlinkAt + 140;
    }
    const isBlinking = nowMs >= nextBlinkAt && nowMs <= blinkEndAt;
    const exp = nowMs < reactExpUntil && reactExp ? reactExp : roomState.expression;
    const blushing = exp === 'shy' || nowMs < blushUntil;
    let bounceY = 0;
    const dtBounce = nowMs - bounceStartAt;
    if (dtBounce >= 0 && dtBounce < 360) {
      bounceY = -Math.sin((dtBounce / 360) * Math.PI) * 16;
    }

    const anchor = getHinaAnchor();
    const hinaH = getHinaHeight();

    // Smooth camera interpolation toward Full-room or Close-up target (showing full figure + heels!)
    const targetZoom = isCloseUp && activeTab !== 'layout' ? 1.56 : 1.0;
    const targetX = isCloseUp && activeTab !== 'layout'
      ? Math.max(CANVAS_W / (2 * targetZoom), Math.min(CANVAS_W - CANVAS_W / (2 * targetZoom), anchor.x))
      : CANVAS_W / 2;
    const targetY = isCloseUp && activeTab !== 'layout'
      ? Math.max(CANVAS_H / (2 * targetZoom), Math.min(CANVAS_H - CANVAS_H / (2 * targetZoom), anchor.y - hinaH * 0.49))
      : CANVAS_H / 2;

    camZoom += (targetZoom - camZoom) * 0.12;
    camX += (targetX - camX) * 0.12;
    camY += (targetY - camY) * 0.12;
    if (Math.abs(targetZoom - camZoom) < 0.002) {
      camZoom = targetZoom; camX = targetX; camY = targetY;
    }

    ctx.save();
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    drawBackground(wall, floor, tod, t);
    drawFurnitureItem(getItem('poster'), tod, t);
    drawFairyLights(t);
    drawFurnitureItem(getItem('rug'), tod, t);
    drawFurnitureItem(getItem('bookshelf'), tod, t);
    drawFurnitureItem(getItem('lamp'), tod, t);
    drawFurnitureItem(getItem('plant'), tod, t);

    // Draw volumetric window light shaft & floor glow BEHIND Hina so no bright edge cuts across her chest!
    const beamGrad = ctx.createLinearGradient(0, WINDOW_RECT.y + WINDOW_RECT.h, 0, CANVAS_H);
    beamGrad.addColorStop(0, sky.beamTop);
    beamGrad.addColorStop(1, sky.beamBot);
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(WINDOW_RECT.x, WINDOW_RECT.y + WINDOW_RECT.h);
    ctx.lineTo(WINDOW_RECT.x + WINDOW_RECT.w, WINDOW_RECT.y + WINDOW_RECT.h);
    ctx.lineTo(WINDOW_RECT.x + WINDOW_RECT.w + 170, CANVAS_H);
    ctx.lineTo(WINDOW_RECT.x - 100, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = sky.floorGlow;
    ctx.beginPath();
    ctx.ellipse(WINDOW_RECT.x + WINDOW_RECT.w / 2 + 24, FLOOR_Y + 96, 195, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    const customItemsList = Array.isArray(roomState.customItems) ? roomState.customItems : [];
    for (const cit of customItemsList) {
      if (cit.layer !== 'front') drawCustomItem(cit, t);
    }

    const drawCharacter = () => {
      const customOutfit = findCustomOutfit(roomState.outfit);
      if (customOutfit) {
        const cSprite = getCustomImage(customOutfit.imageUrl);
        if (cSprite?.complete && cSprite.naturalWidth > 0) {
          drawHinaSprite(cSprite, {
            anchorX: anchor.x,
            feetY: anchor.y,
            height: hinaH,
            outfit: roomState.outfit,
            expression: exp,
            hairAccessory: roomState.hairAccessory,
            blushing,
            timeSec: t,
            bounceY,
            offsetY: Number(customOutfit.offsetY) || 0,
            isCustom: true,
          });
          return;
        }
      }
      const sprite = hinaSprites[roomState.outfit];
      if (sprite?.complete && sprite.naturalWidth > 0) {
        drawHinaSprite(sprite, {
          anchorX: anchor.x,
          feetY: anchor.y,
          height: hinaH,
          outfit: roomState.outfit,
          expression: exp,
          hairAccessory: roomState.hairAccessory,
          blushing,
          timeSec: t,
          bounceY,
        });
      } else {
        drawHinaHD(ctx, {
          anchorX: anchor.x,
          feetY: anchor.y,
          height: hinaH,
          outfit: roomState.outfit,
          expression: exp,
          hairAccessory: roomState.hairAccessory,
          isBlinking,
          blushing,
          timeSec: t,
          bounceY,
          hdOverrideImg: null,
        });
      }
    };

    if (roomState.hinaSpot === 'window') drawCharacter();
    drawFurnitureItem(getItem('bed'), tod, t);
    drawFurnitureItem(getItem('desk'), tod, t);
    if (roomState.hinaSpot !== 'window') drawCharacter();
    drawFurnitureItem(getItem('plushie'), tod, t);
    for (const cit of customItemsList) {
      if (cit.layer === 'front') drawCustomItem(cit, t);
    }

    ctx.fillStyle = tod === 'night' ? 'rgba(206, 224, 255, 0.44)' : 'rgba(255, 248, 220, 0.52)';
    for (const m of dustMotes) {
      const mx = m.x + Math.sin(t * 0.45 + m.phase) * 28;
      const my = m.y - ((t * m.speed) % 240) + 120;
      if (my > WINDOW_RECT.y + 60 && my < CANVAS_H - 20) {
        ctx.beginPath(); ctx.arc(mx, my, m.r, 0, Math.PI * 2); ctx.fill();
      }
    }

    drawParticles(t);

    if (speechBubble && nowMs < speechBubble.until) {
      drawSpeechBubble(anchor.x, anchor.y - hinaH - 12 + bounceY, speechBubble.text);
    }

    ctx.fillStyle = sky.tint;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    if (roomState.weather === 'rain') {
      ctx.fillStyle = 'rgba(18, 30, 56, 0.10)';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    ctx.restore();

    // Subtle cinematic vignette on viewport
    const vig = ctx.createRadialGradient(CANVAS_W / 2, CANVAS_H / 2, CANVAS_W * 0.34, CANVAS_W / 2, CANVAS_H / 2, CANVAS_W * 0.66);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(4, 6, 16, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    rafId = requestAnimationFrame(renderFrame);
  }

  // ---------- Saving & LLM Reactions ----------

  function setSaveStatus(text) {
    if (saveIndicatorEl) saveIndicatorEl.textContent = text;
  }

  function addUniqueChanges(newChanges) {
    if (!Array.isArray(newChanges)) return;
    for (const c of newChanges) {
      const clean = String(c || '').trim();
      if (clean && !sessionChanges.includes(clean)) sessionChanges.push(clean);
    }
    sessionChanges = sessionChanges.slice(-12);
    if (askReactionBtn) {
      askReactionBtn.disabled = sessionChanges.length === 0 || isRequestingReaction;
    }
  }

  async function flushRoomReaction({ force = false } = {}) {
    clearTimeout(reactTimer);
    if (!currentCharacterId || sessionChanges.length === 0 || isRequestingReaction) return;
    const toSend = [...sessionChanges];
    sessionChanges = [];
    isRequestingReaction = true;
    if (askReactionBtn) askReactionBtn.disabled = true;
    const activeChar = getActiveCharacter();
    setSaveStatus(`${activeChar?.name || ''} ${t('room.looking')}`.trim());

    try {
      const res = await api.reactToRoom(currentCharacterId, toSend, { force });
      if (res?.assistantMessage?.content) {
        if (isOpen) {
          showReactionBanner(res.assistantMessage.content);
          triggerInstantReaction(null, 'happy', 'hearts', 2400);
        }
        setSaveStatus('Сохранено');
      } else {
        setSaveStatus('');
      }
    } catch (err) {
      setSaveStatus('Ошибка');
      if (isOpen) showToast(err.message);
    } finally {
      isRequestingReaction = false;
      if (askReactionBtn) askReactionBtn.disabled = sessionChanges.length === 0;
    }
  }

  function scheduleReactionFlush(delayMs = 3500) {
    clearTimeout(reactTimer);
    if (!autoReact || sessionChanges.length === 0) return;
    reactTimer = setTimeout(() => flushRoomReaction({ force: false }), delayMs);
  }

  function scheduleSave() {
    if (!currentCharacterId) return;
    setSaveStatus('Сохранение…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        const res = await api.saveRoom(currentCharacterId, roomState);
        if (res?.roomState) {
          const char = getActiveCharacter();
          if (char && char.id === currentCharacterId) char.roomState = res.roomState;
        }
        if (Array.isArray(res?.changes) && res.changes.length > 0) {
          addUniqueChanges(res.changes);
          scheduleReactionFlush(3500);
        }
        setSaveStatus('Сохранено');
      } catch (err) {
        setSaveStatus('Ошибка');
        showToast(err.message);
      }
    }, 280);
  }

  function mutateRoom(fn, { rerenderControls = true, reaction = null } = {}) {
    fn(roomState);
    if (reaction) triggerInstantReaction(reaction.text, reaction.exp, reaction.fx);
    if (rerenderControls) renderControls();
    scheduleSave();
  }

  // ---------- Pointer Events (with camera inverse transform) ----------

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const vx = ((ev.clientX - rect.left) / rect.width) * CANVAS_W;
    const vy = ((ev.clientY - rect.top) / rect.height) * CANVAS_H;
    return {
      x: (vx - CANVAS_W / 2) / camZoom + camX,
      y: (vy - CANVAS_H / 2) / camZoom + camY,
    };
  }

  function hitTestBox(pxX, pxY, box) {
    return box && pxX >= box.x && pxX <= box.x + box.w && pxY >= box.y && pxY <= box.y + box.h;
  }

  function triggerHinaTap() {
    const text = TAP_QUOTES[Math.floor(Math.random() * TAP_QUOTES.length)];
    triggerInstantReaction(text, 'shy', 'hearts', 2800);
  }

  canvas.addEventListener('pointerdown', (ev) => {
    const pt = toCanvasCoords(ev);

    if (activeTab === 'layout') {
      const customList = Array.isArray(roomState.customItems) ? roomState.customItems : [];
      for (let i = customList.length - 1; i >= 0; i--) {
        const cit = customList[i];
        if (!cit?.visible) continue;
        if (hitTestBox(pt.x, pt.y, getCustomItemHitboxCanvas(cit))) {
          selectedItemId = cit.id;
          draggingItemId = cit.id;
          dragOffsetCanonX = pt.x / SX - cit.x;
          canvas.setPointerCapture?.(ev.pointerId);
          renderControls();
          return;
        }
      }
      const order = ['plushie', 'desk', 'bed', 'plant', 'lamp', 'bookshelf', 'rug', 'poster'];
      for (const id of order) {
        const it = getItem(id);
        if (!it?.visible) continue;
        if (hitTestBox(pt.x, pt.y, getItemHitboxCanvas(it))) {
          selectedItemId = id;
          draggingItemId = id;
          dragOffsetCanonX = pt.x / SX - it.x;
          canvas.setPointerCapture?.(ev.pointerId);
          renderControls();
          return;
        }
      }
    }

    const a = getHinaAnchor();
    if (hitTestBox(pt.x, pt.y, getHinaHitbox(a.x, a.y, getHinaHeight()))) {
      triggerHinaTap();
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!draggingItemId) return;
    const customItem = getCustomItem(draggingItemId);
    if (customItem) {
      const pt = toCanvasCoords(ev);
      const maxCanonW = Math.max(20, Math.round((Number(customItem.w) || 120) / SX));
      customItem.x = Math.max(4, Math.min(CANON_W - maxCanonW - 4, Math.round(pt.x / SX - dragOffsetCanonX)));
      return;
    }
    const item = getItem(draggingItemId);
    if (!item) return;
    const pt = toCanvasCoords(ev);
    const maxW = FURN_LAYOUT[item.id]?.canonW || 40;
    item.x = Math.max(4, Math.min(CANON_W - maxW - 4, Math.round(pt.x / SX - dragOffsetCanonX)));
  });

  function endDrag() {
    if (!draggingItemId) return;
    const moved = getItem(draggingItemId) || getCustomItem(draggingItemId);
    draggingItemId = null;
    if (moved && getLang() === 'ru') {
      triggerInstantReaction(`ого, ${moved.label.toLowerCase()} теперь тут!`, 'soft_smile', 'sparkle', 2400);
    }
    scheduleSave();
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // ---------- Controls UI ----------

  function makeChipGroup(title, options, currentVal, onPick) {
    const sec = document.createElement('div');
    sec.className = 'room-section';
    const h = document.createElement('div');
    h.className = 'room-section-title';
    h.textContent = title;
    const grid = document.createElement('div');
    grid.className = 'room-chip-grid';

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `room-chip${opt.id === currentVal ? ' active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => onPick(opt.id));
      grid.appendChild(btn);
    }
    sec.append(h, grid);
    return sec;
  }

  function renderCustomizeTab() {
    const intro = document.createElement('div');
    intro.className = 'hint-text';
    intro.style.marginBottom = '10px';
    intro.textContent = t('cust.intro');
    controlsBody.appendChild(intro);

    // Helper: create a file picker row with filename preview
    const makeFilePicker = (labelText, onFilePicked) => {
      const wrap = document.createElement('div');
      wrap.className = 'form-actions compact';
      const lbl = document.createElement('label');
      lbl.className = 'btn-secondary btn-xs file-label';
      lbl.textContent = labelText;
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/webp,image/jpeg,image/gif';
      inp.hidden = true;
      const fname = document.createElement('span');
      fname.className = 'cust-file-name';
      inp.addEventListener('change', () => {
        const f = inp.files?.[0] || null;
        fname.textContent = f ? f.name : '';
        onFilePicked(f);
      });
      lbl.appendChild(inp);
      wrap.append(lbl, fname);
      return { wrap, reset: () => { inp.value = ''; fname.textContent = ''; } };
    };

    const makeInput = (type, placeholder, val = '', attrs = {}) => {
      const i = document.createElement('input');
      i.type = type;
      i.className = 'field-input';
      if (placeholder) i.placeholder = placeholder;
      i.value = val;
      for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v);
      return i;
    };

    const makeLabeled = (text, el) => {
      const lbl = document.createElement('label');
      lbl.className = 'field';
      const sp = document.createElement('span');
      sp.textContent = text;
      lbl.append(sp, el);
      return lbl;
    };

    const makeThumbList = (items, onApply, onDelete) => {
      const list = document.createElement('div');
      list.className = 'cust-thumb-list';
      if (!items.length) {
        const em = document.createElement('div');
        em.className = 'hint-text';
        em.textContent = t('cust.emptyList');
        list.appendChild(em);
        return list;
      }
      for (const it of items) {
        const row = document.createElement('div');
        row.className = 'cust-thumb-row';
        const img = document.createElement('img');
        img.src = it.imageUrl;
        img.alt = it.label;
        img.className = 'cust-thumb-img';
        const meta = document.createElement('div');
        meta.className = 'cust-thumb-meta';
        meta.textContent = it.label;
        row.append(img, meta);
        if (onApply) {
          const applyBtn = document.createElement('button');
          applyBtn.type = 'button';
          applyBtn.className = 'btn-secondary btn-xs';
          applyBtn.textContent = t('common.apply');
          applyBtn.addEventListener('click', () => onApply(it));
          row.appendChild(applyBtn);
        }
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger btn-xs';
        delBtn.textContent = t('common.delete');
        delBtn.addEventListener('click', () => onDelete(it));
        row.appendChild(delBtn);
        list.appendChild(row);
      }
      return list;
    };

    // 1. Custom Outfit Card
    const outfitCard = document.createElement('div');
    outfitCard.className = 'cust-card';
    const oTitle = document.createElement('div');
    oTitle.className = 'section-title';
    oTitle.textContent = t('cust.outfitTitle');
    const oSpec = document.createElement('div');
    oSpec.className = 'cust-spec';
    oSpec.textContent = t('cust.outfitSpec');
    const oRow1 = document.createElement('div');
    oRow1.className = 'field-row';
    const oName = makeInput('text', t('cust.outfitNamePh'), '', { maxlength: 48 });
    const oCat = document.createElement('select');
    oCat.className = 'field-input';
    oCat.innerHTML = `<option value="casual">${t('cust.outfitCatCasual')}</option><option value="revealing">${t('cust.outfitCatRevealing')}</option>`;
    oRow1.append(oName, oCat);
    const oDesc = makeInput('text', t('cust.outfitDescPh'), '', { maxlength: 200 });
    const oRow2 = document.createElement('div');
    oRow2.className = 'field-row';
    const oScale = makeInput('number', '1.0', '1.0', { min: '0.5', max: '1.8', step: '0.05' });
    const oOffsetY = makeInput('number', '0', '0', { min: '-120', max: '120', step: '2' });
    oRow2.append(makeLabeled(t('cust.scale'), oScale), makeLabeled(t('cust.offsetY'), oOffsetY));
    let oFile = null;
    const oPicker = makeFilePicker(t('cust.pickFile'), (f) => { oFile = f; });
    const oAddBtn = document.createElement('button');
    oAddBtn.type = 'button';
    oAddBtn.className = 'btn-primary btn-xs';
    oAddBtn.textContent = t('common.add');
    oAddBtn.addEventListener('click', async () => {
      if (!oFile) return showToast(t('cust.needFile'));
      oAddBtn.disabled = true;
      oAddBtn.textContent = t('cust.uploading');
      try {
        const dataUrl = await readFileAsDataUrl(oFile);
        const up = await api.uploadRoomAsset(currentCharacterId, dataUrl, 'outfit');
        const newOutfit = {
          id: `outfit_${Date.now().toString(36)}`,
          label: oName.value.trim() || oFile.name.replace(/\.[^.]+$/, '').slice(0, 48),
          category: oCat.value === 'revealing' ? 'revealing' : 'casual',
          description: oDesc.value.trim(),
          imageUrl: up.url,
          scale: Number(oScale.value) || 1.0,
          offsetY: Number(oOffsetY.value) || 0,
        };
        oFile = null;
        oPicker.reset();
        oName.value = '';
        oDesc.value = '';
        mutateRoom((s) => {
          s.customOutfits = [...(s.customOutfits || []), newOutfit];
          s.outfit = newOutfit.id;
        });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        oAddBtn.disabled = false;
        oAddBtn.textContent = t('common.add');
      }
    });
    oPicker.wrap.appendChild(oAddBtn);
    const oList = makeThumbList(
      roomState.customOutfits || [],
      (it) => mutateRoom((s) => { s.outfit = it.id; }),
      async (it) => {
        try { await api.deleteRoomAsset(currentCharacterId, it.imageUrl); } catch {}
        mutateRoom((s) => {
          s.customOutfits = (s.customOutfits || []).filter((x) => x.id !== it.id);
          if (s.outfit === it.id) s.outfit = 'blue_shirt_jeans';
        });
        showToast(t('cust.deleted'));
      }
    );
    outfitCard.append(oTitle, oSpec, oRow1, oDesc, oRow2, oPicker.wrap, oList);
    controlsBody.appendChild(outfitCard);

    // 2. Custom Accessory Card
    const accCard = document.createElement('div');
    accCard.className = 'cust-card';
    const aTitle = document.createElement('div');
    aTitle.className = 'section-title';
    aTitle.textContent = t('cust.accTitle');
    const aSpec = document.createElement('div');
    aSpec.className = 'cust-spec';
    aSpec.textContent = t('cust.accSpec');
    const aName = makeInput('text', t('cust.accNamePh'), '', { maxlength: 48 });
    const aDesc = makeInput('text', t('cust.accDescPh'), '', { maxlength: 200 });
    const aRow = document.createElement('div');
    aRow.className = 'field-row three-col';
    const aOffX = makeInput('number', '0', '0', { min: '-160', max: '160', step: '2' });
    const aOffY = makeInput('number', '0', '0', { min: '-200', max: '200', step: '2' });
    const aScale = makeInput('number', '1.0', '1.0', { min: '0.3', max: '2.5', step: '0.05' });
    aRow.append(makeLabeled(t('cust.offsetX'), aOffX), makeLabeled(t('cust.offsetY'), aOffY), makeLabeled(t('cust.scale'), aScale));
    let aFile = null;
    const aPicker = makeFilePicker(t('cust.pickFile'), (f) => { aFile = f; });
    const aAddBtn = document.createElement('button');
    aAddBtn.type = 'button';
    aAddBtn.className = 'btn-primary btn-xs';
    aAddBtn.textContent = t('common.add');
    aAddBtn.addEventListener('click', async () => {
      if (!aFile) return showToast(t('cust.needFile'));
      aAddBtn.disabled = true;
      aAddBtn.textContent = t('cust.uploading');
      try {
        const dataUrl = await readFileAsDataUrl(aFile);
        const up = await api.uploadRoomAsset(currentCharacterId, dataUrl, 'accessory');
        const newAcc = {
          id: `acc_${Date.now().toString(36)}`,
          label: aName.value.trim() || aFile.name.replace(/\.[^.]+$/, '').slice(0, 48),
          description: aDesc.value.trim(),
          imageUrl: up.url,
          offsetX: Number(aOffX.value) || 0,
          offsetY: Number(aOffY.value) || 0,
          scale: Number(aScale.value) || 1.0,
        };
        aFile = null;
        aPicker.reset();
        aName.value = '';
        aDesc.value = '';
        mutateRoom((s) => {
          s.customAccessories = [...(s.customAccessories || []), newAcc];
          s.hairAccessory = newAcc.id;
        });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        aAddBtn.disabled = false;
        aAddBtn.textContent = t('common.add');
      }
    });
    aPicker.wrap.appendChild(aAddBtn);
    const aList = makeThumbList(
      roomState.customAccessories || [],
      (it) => mutateRoom((s) => { s.hairAccessory = it.id; }),
      async (it) => {
        try { await api.deleteRoomAsset(currentCharacterId, it.imageUrl); } catch {}
        mutateRoom((s) => {
          s.customAccessories = (s.customAccessories || []).filter((x) => x.id !== it.id);
          if (s.hairAccessory === it.id) s.hairAccessory = 'none';
        });
        showToast(t('cust.deleted'));
      }
    );
    accCard.append(aTitle, aSpec, aName, aDesc, aRow, aPicker.wrap, aList);
    controlsBody.appendChild(accCard);

    // 3. Custom Furniture / Prop Card
    const itemCard = document.createElement('div');
    itemCard.className = 'cust-card';
    const iTitle = document.createElement('div');
    iTitle.className = 'section-title';
    iTitle.textContent = t('cust.itemTitle');
    const iSpec = document.createElement('div');
    iSpec.className = 'cust-spec';
    iSpec.textContent = t('cust.itemSpec');
    const iName = makeInput('text', t('cust.itemNamePh'), '', { maxlength: 48 });
    const iRow = document.createElement('div');
    iRow.className = 'field-row three-col';
    const iW = makeInput('number', '180', '180', { min: '40', max: '520', step: '10' });
    const iH = makeInput('number', '180', '180', { min: '40', max: '520', step: '10' });
    const iY = makeInput('number', '560', '560', { min: '100', max: '710', step: '10' });
    iRow.append(makeLabeled(t('cust.widthPx'), iW), makeLabeled(t('cust.heightPx'), iH), makeLabeled(t('cust.baseYPx'), iY));
    const iLayer = document.createElement('select');
    iLayer.className = 'field-input';
    iLayer.innerHTML = `<option value="behind">${t('cust.layerBehind')}</option><option value="front">${t('cust.layerFront')}</option>`;
    let iFile = null;
    const iPicker = makeFilePicker(t('cust.pickFile'), (f) => { iFile = f; });
    const iAddBtn = document.createElement('button');
    iAddBtn.type = 'button';
    iAddBtn.className = 'btn-primary btn-xs';
    iAddBtn.textContent = t('common.add');
    iAddBtn.addEventListener('click', async () => {
      if (!iFile) return showToast(t('cust.needFile'));
      iAddBtn.disabled = true;
      iAddBtn.textContent = t('cust.uploading');
      try {
        const dataUrl = await readFileAsDataUrl(iFile);
        const up = await api.uploadRoomAsset(currentCharacterId, dataUrl, 'item');
        const newItem = {
          id: `item_${Date.now().toString(36)}`,
          label: iName.value.trim() || iFile.name.replace(/\.[^.]+$/, '').slice(0, 48),
          imageUrl: up.url,
          x: 160,
          baseY: Number(iY.value) || 560,
          w: Number(iW.value) || 180,
          h: Number(iH.value) || 180,
          layer: iLayer.value === 'front' ? 'front' : 'behind',
          visible: true,
        };
        iFile = null;
        iPicker.reset();
        iName.value = '';
        mutateRoom((s) => {
          s.customItems = [...(s.customItems || []), newItem];
        });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        iAddBtn.disabled = false;
        iAddBtn.textContent = t('common.add');
      }
    });
    iPicker.wrap.appendChild(iAddBtn);
    const iList = makeThumbList(
      roomState.customItems || [],
      null,
      async (it) => {
        try { await api.deleteRoomAsset(currentCharacterId, it.imageUrl); } catch {}
        mutateRoom((s) => {
          s.customItems = (s.customItems || []).filter((x) => x.id !== it.id);
        });
        showToast(t('cust.deleted'));
      }
    );
    itemCard.append(iTitle, iSpec, iName, iRow, makeLabeled(t('cust.layer'), iLayer), iPicker.wrap, iList);
    controlsBody.appendChild(itemCard);

    // 4. Background, Colors & Character Size Card
    const bgCard = document.createElement('div');
    bgCard.className = 'cust-card';
    const bTitle = document.createElement('div');
    bTitle.className = 'section-title';
    bTitle.textContent = t('cust.bgTitle');
    const bSpec = document.createElement('div');
    bSpec.className = 'cust-spec';
    bSpec.textContent = t('cust.bgSpec');
    const bgBtns = document.createElement('div');
    bgBtns.className = 'form-actions compact';
    const bgLbl = document.createElement('label');
    bgLbl.className = 'btn-secondary btn-xs file-label';
    bgLbl.textContent = t('cust.uploadBg');
    const bgInp = document.createElement('input');
    bgInp.type = 'file';
    bgInp.accept = 'image/png,image/webp,image/jpeg,image/gif';
    bgInp.hidden = true;
    bgInp.addEventListener('change', async () => {
      const f = bgInp.files?.[0];
      if (!f) return;
      try {
        const dataUrl = await readFileAsDataUrl(f);
        const up = await api.uploadRoomAsset(currentCharacterId, dataUrl, 'background');
        const oldUrl = roomState.customBackgroundUrl;
        mutateRoom((s) => { s.customBackgroundUrl = up.url; });
        if (oldUrl && oldUrl !== up.url) {
          try { await api.deleteRoomAsset(currentCharacterId, oldUrl); } catch {}
        }
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        bgInp.value = '';
      }
    });
    bgLbl.appendChild(bgInp);
    const bgClearBtn = document.createElement('button');
    bgClearBtn.type = 'button';
    bgClearBtn.className = 'btn-ghost btn-xs';
    bgClearBtn.textContent = t('cust.clearBg');
    bgClearBtn.disabled = !roomState.customBackgroundUrl;
    bgClearBtn.addEventListener('click', async () => {
      const oldUrl = roomState.customBackgroundUrl;
      mutateRoom((s) => { s.customBackgroundUrl = ''; });
      if (oldUrl) {
        try { await api.deleteRoomAsset(currentCharacterId, oldUrl); } catch {}
      }
    });
    bgBtns.append(bgLbl, bgClearBtn);

    const colRow = document.createElement('div');
    colRow.className = 'field-row';
    const wallPick = document.createElement('input');
    wallPick.type = 'color';
    wallPick.value = roomState.customWallColor || '#253354';
    wallPick.addEventListener('change', () => mutateRoom((s) => { s.customWallColor = wallPick.value; }, { rerenderControls: false }));
    const wallReset = document.createElement('button');
    wallReset.type = 'button'; wallReset.className = 'btn-ghost btn-xs'; wallReset.textContent = t('cust.clearColor');
    wallReset.addEventListener('click', () => mutateRoom((s) => { s.customWallColor = ''; }));
    const wallWrap = document.createElement('div');
    wallWrap.className = 'form-actions compact';
    wallWrap.append(wallPick, wallReset);

    const floorPick = document.createElement('input');
    floorPick.type = 'color';
    floorPick.value = roomState.customFloorColor || '#5c3d30';
    floorPick.addEventListener('change', () => mutateRoom((s) => { s.customFloorColor = floorPick.value; }, { rerenderControls: false }));
    const floorReset = document.createElement('button');
    floorReset.type = 'button'; floorReset.className = 'btn-ghost btn-xs'; floorReset.textContent = t('cust.clearColor');
    floorReset.addEventListener('click', () => mutateRoom((s) => { s.customFloorColor = ''; }));
    const floorWrap = document.createElement('div');
    floorWrap.className = 'form-actions compact';
    floorWrap.append(floorPick, floorReset);
    colRow.append(makeLabeled(t('cust.customWall'), wallWrap), makeLabeled(t('cust.customFloor'), floorWrap));

    const winRow = document.createElement('label');
    winRow.className = 'switch-row room-switch';
    const winSpan = document.createElement('span');
    winSpan.textContent = t('cust.hideWindow');
    const winToggle = document.createElement('input');
    winToggle.type = 'checkbox'; winToggle.className = 'toggle';
    winToggle.checked = Boolean(roomState.hideDefaultWindow);
    winToggle.addEventListener('change', () => mutateRoom((s) => { s.hideDefaultWindow = winToggle.checked; }, { rerenderControls: false }));
    winRow.append(winSpan, winToggle);

    const scaleSlider = document.createElement('input');
    scaleSlider.type = 'range'; scaleSlider.min = '0.6'; scaleSlider.max = '1.5'; scaleSlider.step = '0.05';
    scaleSlider.value = String(roomState.characterScale ?? 1.0);
    const scaleLabel = document.createElement('span');
    scaleLabel.textContent = `${t('cust.charScale')}: ${Math.round((Number(roomState.characterScale ?? 1.0)) * 100)}%`;
    scaleSlider.addEventListener('input', () => {
      const v = Number(scaleSlider.value) || 1.0;
      roomState.characterScale = v;
      scaleLabel.textContent = `${t('cust.charScale')}: ${Math.round(v * 100)}%`;
      scheduleSave();
    });
    const scaleField = document.createElement('label');
    scaleField.className = 'field';
    scaleField.append(scaleLabel, scaleSlider);

    bgCard.append(bTitle, bSpec, bgBtns, colRow, winRow, scaleField);
    controlsBody.appendChild(bgCard);
  }

  function renderControls() {
    controlsBody.innerHTML = '';

    if (activeTab === 'outfits') {
      controlsBody.appendChild(
        makeChipGroup(t('room.outfitGroup'), OUTFITS, roomState.outfit, (val) =>
          mutateRoom((s) => { s.outfit = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.outfit[val] : null })
        )
      );
      controlsBody.appendChild(
        makeChipGroup(t('room.revealingGroup'), REVEALING_OUTFITS, roomState.outfit, (val) =>
          mutateRoom((s) => { s.outfit = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.outfit[val] : null })
        )
      );
      if (Array.isArray(roomState.customOutfits) && roomState.customOutfits.length > 0) {
        controlsBody.appendChild(
          makeChipGroup(t('room.customOutfitsGroup'), roomState.customOutfits.map((o) => ({ id: o.id, label: o.label })), roomState.outfit, (val) =>
            mutateRoom((s) => { s.outfit = val; })
          )
        );
      }
      controlsBody.appendChild(
        makeChipGroup(t('room.accessoryGroup'), ACCESSORIES, roomState.hairAccessory, (val) =>
          mutateRoom((s) => { s.hairAccessory = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.hairAccessory[val] : null })
        )
      );
      if (Array.isArray(roomState.customAccessories) && roomState.customAccessories.length > 0) {
        controlsBody.appendChild(
          makeChipGroup(t('room.customAccGroup'), roomState.customAccessories.map((a) => ({ id: a.id, label: a.label })), roomState.hairAccessory, (val) =>
            mutateRoom((s) => { s.hairAccessory = val; })
          )
        );
      }
      controlsBody.appendChild(
        makeChipGroup(t('room.moodGroup'), EXPRESSIONS, roomState.expression, (val) =>
          mutateRoom((s) => { s.expression = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.expression[val] : null })
        )
      );
      controlsBody.appendChild(
        makeChipGroup(t('room.spotGroup'), SPOTS, roomState.hinaSpot, (val) =>
          mutateRoom((s) => { s.hinaSpot = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.hinaSpot[val] : null })
        )
      );
      const tip = document.createElement('div');
      tip.className = 'hint-text';
      tip.textContent = t('room.outfitTip');
      controlsBody.appendChild(tip);
    } else if (activeTab === 'layout') {
      const presetsSec = document.createElement('div');
      presetsSec.className = 'room-section';
      const pTitle = document.createElement('div');
      pTitle.className = 'room-section-title';
      pTitle.textContent = t('room.presetsGroup');
      const pGrid = document.createElement('div');
      pGrid.className = 'room-chip-grid';
      for (const preset of LAYOUT_PRESETS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'room-chip';
        btn.textContent = preset.name;
        btn.addEventListener('click', () => {
          mutateRoom(
            (s) => {
              s.hinaSpot = preset.hinaSpot;
              for (const p of preset.items) {
                const target = s.items.find((i) => i.id === p.id);
                if (target) { target.x = p.x; target.visible = p.visible; }
              }
            },
            { reaction: getLang() === 'ru' ? { text: `о, новая перестановка «${preset.name}»!`, exp: 'happy', fx: 'sparkle' } : null }
          );
        });
        pGrid.appendChild(btn);
      }
      presetsSec.append(pTitle, pGrid);
      controlsBody.appendChild(presetsSec);

      const hint = document.createElement('div');
      hint.className = 'hint-text';
      hint.textContent = t('room.layoutHint');
      controlsBody.appendChild(hint);

      const listSec = document.createElement('div');
      listSec.className = 'room-items-list';
      for (const item of roomState.items) {
        const row = document.createElement('div');
        row.className = `room-item-row${item.id === selectedItemId ? ' selected' : ''}`;

        const nameBtn = document.createElement('button');
        nameBtn.type = 'button';
        nameBtn.className = 'room-item-name';
        nameBtn.textContent = item.label;
        nameBtn.addEventListener('click', () => { selectedItemId = item.id; renderControls(); });

        const nudgeWrap = document.createElement('div');
        nudgeWrap.className = 'room-item-actions';

        const leftBtn = document.createElement('button');
        leftBtn.type = 'button'; leftBtn.className = 'btn-ghost btn-xs'; leftBtn.textContent = '◀'; leftBtn.title = t('room.left');
        leftBtn.addEventListener('click', () => {
          selectedItemId = item.id;
          mutateRoom((s) => {
            const target = s.items.find((i) => i.id === item.id);
            if (target) target.x = Math.max(4, target.x - 10);
          });
        });

        const rightBtn = document.createElement('button');
        rightBtn.type = 'button'; rightBtn.className = 'btn-ghost btn-xs'; rightBtn.textContent = '▶'; rightBtn.title = t('room.right');
        rightBtn.addEventListener('click', () => {
          selectedItemId = item.id;
          const maxW = FURN_LAYOUT[item.id]?.canonW || 40;
          mutateRoom((s) => {
            const target = s.items.find((i) => i.id === item.id);
            if (target) target.x = Math.min(CANON_W - maxW - 4, target.x + 10);
          });
        });

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `btn-xs ${item.visible ? 'btn-secondary' : 'btn-ghost'}`;
        toggleBtn.textContent = item.visible ? t('room.shown') : t('room.hidden');
        toggleBtn.addEventListener('click', () => {
          const nextVis = !item.visible;
          mutateRoom((s) => {
            const target = s.items.find((i) => i.id === item.id);
            if (target) target.visible = nextVis;
          });
        });

        nudgeWrap.append(leftBtn, rightBtn, toggleBtn);
        row.append(nameBtn, nudgeWrap);
        listSec.appendChild(row);
      }

      if (Array.isArray(roomState.customItems) && roomState.customItems.length > 0) {
        const ch = document.createElement('div');
        ch.className = 'room-section-title';
        ch.style.marginTop = '10px';
        ch.textContent = t('cust.customItemsList');
        listSec.appendChild(ch);

        for (const cit of roomState.customItems) {
          const row = document.createElement('div');
          row.className = `room-item-row${cit.id === selectedItemId ? ' selected' : ''}`;
          const nameBtn = document.createElement('button');
          nameBtn.type = 'button';
          nameBtn.className = 'room-item-name';
          nameBtn.textContent = cit.label;
          nameBtn.addEventListener('click', () => { selectedItemId = cit.id; renderControls(); });
          const nudgeWrap = document.createElement('div');
          nudgeWrap.className = 'room-item-actions';
          const leftBtn = document.createElement('button');
          leftBtn.type = 'button'; leftBtn.className = 'btn-ghost btn-xs'; leftBtn.textContent = '◀';
          leftBtn.addEventListener('click', () => {
            selectedItemId = cit.id;
            mutateRoom((s) => {
              const target = (s.customItems || []).find((i) => i.id === cit.id);
              if (target) target.x = Math.max(4, target.x - 10);
            });
          });
          const rightBtn = document.createElement('button');
          rightBtn.type = 'button'; rightBtn.className = 'btn-ghost btn-xs'; rightBtn.textContent = '▶';
          rightBtn.addEventListener('click', () => {
            selectedItemId = cit.id;
            mutateRoom((s) => {
              const target = (s.customItems || []).find((i) => i.id === cit.id);
              if (target) target.x = Math.min(CANON_W - 20, target.x + 10);
            });
          });
          const toggleBtn = document.createElement('button');
          toggleBtn.type = 'button';
          toggleBtn.className = `btn-xs ${cit.visible ? 'btn-secondary' : 'btn-ghost'}`;
          toggleBtn.textContent = cit.visible ? t('room.shown') : t('room.hidden');
          toggleBtn.addEventListener('click', () => {
            mutateRoom((s) => {
              const target = (s.customItems || []).find((i) => i.id === cit.id);
              if (target) target.visible = !target.visible;
            });
          });
          nudgeWrap.append(leftBtn, rightBtn, toggleBtn);
          row.append(nameBtn, nudgeWrap);
          listSec.appendChild(row);
        }
      }

      controlsBody.appendChild(listSec);
    } else if (activeTab === 'customize') {
      renderCustomizeTab();
    } else {
      controlsBody.appendChild(
        makeChipGroup(t('room.wallsGroup'), WALL_STYLES, roomState.wallStyle, (val) =>
          mutateRoom((s) => { s.wallStyle = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.wallStyle[val] : null })
        )
      );
      controlsBody.appendChild(
        makeChipGroup(t('room.floorGroup'), FLOOR_STYLES, roomState.floorStyle, (val) =>
          mutateRoom((s) => { s.floorStyle = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.floorStyle[val] : null })
        )
      );
      controlsBody.appendChild(
        makeChipGroup(t('room.timeGroup'), TIME_OPTIONS, roomState.timeOverride, (val) =>
          mutateRoom((s) => { s.timeOverride = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.timeOverride[val] : null })
        )
      );
      controlsBody.appendChild(
        makeChipGroup(t('room.weatherGroup'), WEATHER_OPTIONS, roomState.weather, (val) =>
          mutateRoom((s) => { s.weather = val; }, { reaction: getLang() === 'ru' ? INSTANT_REACTIONS.weather[val] : null })
        )
      );

      const lightsRow = document.createElement('label');
      lightsRow.className = 'switch-row room-switch';
      const lightsText = document.createElement('span');
      lightsText.textContent = t('room.fairyLights');
      const lightsToggle = document.createElement('input');
      lightsToggle.type = 'checkbox';
      lightsToggle.className = 'toggle';
      lightsToggle.checked = Boolean(roomState.fairyLights);
      lightsToggle.addEventListener('change', () =>
        mutateRoom(
          (s) => { s.fairyLights = lightsToggle.checked; },
          { rerenderControls: false }
        )
      );
      lightsRow.append(lightsText, lightsToggle);
      controlsBody.appendChild(lightsRow);

      const bedSec = document.createElement('div');
      bedSec.className = 'room-section';
      const bedTitle = document.createElement('div');
      bedTitle.className = 'room-section-title';
      bedTitle.textContent = t('room.bedColor');
      const swatches = document.createElement('div');
      swatches.className = 'color-swatches';
      for (const col of BED_COLORS) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `swatch${roomState.bedColor === col ? ' selected' : ''}`;
        sw.style.backgroundColor = col;
        sw.addEventListener('click', () =>
          mutateRoom((s) => { s.bedColor = col; })
        );
        swatches.appendChild(sw);
      }
      bedSec.append(bedTitle, swatches);
      controlsBody.appendChild(bedSec);
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.roomTab;
      tabBtns.forEach((b) => b.classList.toggle('active', b === btn));
      canvas.classList.toggle('is-layout-mode', activeTab === 'layout');
      if (activeTab === 'layout' && isCloseUp) isCloseUp = false;
      updateZoomBtnUI();
      renderControls();
    });
  }

  if (askReactionBtn) askReactionBtn.addEventListener('click', () => flushRoomReaction({ force: true }));
  if (reactionBannerClose) reactionBannerClose.addEventListener('click', hideReactionBanner);

  async function open() {
    const char = getActiveCharacter();
    if (!char) {
      showToast(t('room.selectChatFirst'));
      return;
    }
    currentCharacterId = char.id;
    titleEl.textContent = `${t('room.title')} — ${char.name}`;
    roomState = cloneRoomState(char.roomState);
    sessionChanges = [];
    isCloseUp = false;
    camZoom = 1; camX = CANVAS_W / 2; camY = CANVAS_H / 2;
    hideReactionBanner();
    if (askReactionBtn) askReactionBtn.disabled = true;
    setSaveStatus('');

    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    isOpen = true;
    startTime = performance.now();
    updateZoomBtnUI();
    renderControls();
    canvas.classList.toggle('is-layout-mode', activeTab === 'layout');

    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(renderFrame);

    try {
      const res = await api.getRoom(char.id);
      if (res?.roomState && isOpen && currentCharacterId === char.id) {
        roomState = cloneRoomState(res.roomState);
        char.roomState = res.roomState;
        renderControls();
      }
    } catch {
      // keep cached roomState
    }
  }

  function close() {
    const shouldFlushOnClose = autoReact && sessionChanges.length > 0;
    isOpen = false;
    cancelAnimationFrame(rafId);
    rafId = null;
    draggingItemId = null;
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    if (shouldFlushOnClose) flushRoomReaction({ force: false });
    else clearTimeout(reactTimer);
  }

  function handleRoomUpdated(characterId, nextRoomState) {
    if (!characterId || !nextRoomState) return;
    const char = getActiveCharacter();
    if (char && char.id === characterId) char.roomState = nextRoomState;
    if (isOpen && currentCharacterId === characterId && !draggingItemId) {
      roomState = cloneRoomState(nextRoomState);
      renderControls();
    }
  }

  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) close(); });

  return { open, close, handleRoomUpdated };
}
