import { api } from './api.js';
import { onLangChange, t } from './i18n.js';

const CANVAS_W = 1280;
const CANVAS_H = 720;
const CANON_W = 384;
const SX = CANVAS_W / CANON_W;
const FLOOR_Y = 496;
const WINDOW_RECT = { x: 470, y: 84, w: 340, h: 256 };

const WALL_STYLES = [
  { id: 'twilight_blue', key: 'room.wallTwilight', top: '#182138', mid: '#253354', low: '#1d2740', side: '#141c30', base: '#0f1524', accent: '#3d517d', trim: '#5871a8' },
  { id: 'warm_cream', key: 'room.wallCream', top: '#5e4e46', mid: '#7d685d', low: '#615047', side: '#4a3d36', base: '#2e241f', accent: '#947e72', trim: '#b59f93' },
  { id: 'sakura_dusk', key: 'room.wallSakura', top: '#3c2645', mid: '#593863', low: '#432b4a', side: '#2f1e36', base: '#1f1324', accent: '#7c5187', trim: '#a371ad' },
  { id: 'dark_loft', key: 'room.wallLoft', top: '#181b24', mid: '#242936', low: '#1b1f29', side: '#12151c', base: '#0d0f14', accent: '#3b4357', trim: '#56617d' },
];

const FLOOR_STYLES = [
  { id: 'warm_wood', key: 'room.floorWood', a: '#5c3d30', b: '#4a3025', line: '#261712', hi: '#785242' },
  { id: 'tatami', key: 'room.floorTatami', a: '#82734e', b: '#706241', line: '#3b3424', hi: '#9e8e63' },
  { id: 'dark_oak', key: 'room.floorOak', a: '#382e34', b: '#2b2328', line: '#151114', hi: '#4d3f47' },
];

const TIME_OPTIONS = [
  { id: 'auto', key: 'room.timeAuto' },
  { id: 'morning', key: 'room.timeMorning' },
  { id: 'day', key: 'room.timeDay' },
  { id: 'sunset', key: 'room.timeSunset' },
  { id: 'night', key: 'room.timeNight' },
];

const WEATHER_OPTIONS = [
  { id: 'clear', key: 'room.weatherClear' },
  { id: 'rain', key: 'room.weatherRain' },
];

const SPOT_OPTIONS = [
  { id: 'left', key: 'room.spotLeft', x: 300, y: 668 },
  { id: 'center', key: 'room.spotCenter', x: CANVAS_W / 2, y: 668 },
  { id: 'right', key: 'room.spotRight', x: CANVAS_W - 300, y: 668 },
  { id: 'window', key: 'room.spotWindow', x: WINDOW_RECT.x + WINDOW_RECT.w / 2, y: 646 },
];

function createEmptyRoomState() {
  return {
    outfit: '',
    hairAccessory: 'none',
    expression: 'soft_smile',
    characterSpot: 'center',
    wallStyle: 'twilight_blue',
    floorStyle: 'warm_wood',
    timeOverride: 'auto',
    weather: 'clear',
    fairyLights: false,
    customOutfits: [],
    customAccessories: [],
    customItems: [],
    customBackgroundUrl: '',
    customWallColor: '',
    customFloorColor: '',
    hideDefaultWindow: false,
    characterScale: 1.0,
    items: [],
  };
}

function cloneRoomState(state) {
  const base = createEmptyRoomState();
  const src = state && typeof state === 'object' ? state : {};
  return {
    ...base,
    ...src,
    outfit: typeof src.outfit === 'string' ? src.outfit : '',
    hairAccessory: typeof src.hairAccessory === 'string' ? src.hairAccessory : 'none',
    characterSpot: ['left', 'center', 'right', 'window'].includes(src.characterSpot) ? src.characterSpot : 'center',
    customOutfits: Array.isArray(src.customOutfits) ? src.customOutfits.map((o) => ({ ...o })) : [],
    customAccessories: Array.isArray(src.customAccessories) ? src.customAccessories.map((a) => ({ ...a })) : [],
    customItems: Array.isArray(src.customItems) ? src.customItems.map((it) => ({ ...it })) : [],
    customBackgroundUrl: src.customBackgroundUrl || '',
    customWallColor: src.customWallColor || '',
    customFloorColor: src.customFloorColor || '',
    hideDefaultWindow: Boolean(src.hideDefaultWindow),
    characterScale: Number.isFinite(Number(src.characterScale)) ? Number(src.characterScale) : 1.0,
    items: [],
  };
}

function isRoomEmpty(state) {
  if (!state) return true;
  const hasOutfit = Array.isArray(state.customOutfits) && state.customOutfits.length > 0;
  const hasItems = Array.isArray(state.customItems) && state.customItems.length > 0;
  const hasBg = Boolean(state.customBackgroundUrl);
  return !hasOutfit && !hasItems && !hasBg;
}

function shadeHex(hex, amt) {
  const num = parseInt(String(hex || '#253354').replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (num & 255) + amt));
  return `rgb(${r}, ${g}, ${b})`;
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
  if (tod === 'morning') {
    return { sky: ['#3d629c', '#74a2d4', '#cbbcd4', '#f2cba8'], tint: 'rgba(255,224,182,0.05)' };
  }
  if (tod === 'day') {
    return { sky: ['#2a6eb8', '#5298de', '#87c0f0', '#d4ecff'], tint: 'rgba(255,255,255,0.01)' };
  }
  if (tod === 'sunset') {
    return { sky: ['#211c45', '#5c3168', '#b5526c', '#f7b267'], tint: 'rgba(235,112,84,0.08)' };
  }
  return { sky: ['#070b1a', '#0f1833', '#192750', '#2b4278'], tint: 'rgba(12,18,42,0.18)' };
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function initRoomModal({ getActiveCharacter, showToast }) {
  const modal = document.getElementById('roomModal');
  const titleEl = document.getElementById('roomTitle');
  const saveIndicatorEl = document.getElementById('roomSaveIndicator');
  const autoReactToggle = document.getElementById('roomAutoReactToggle');
  const askReactionBtn = document.getElementById('roomAskReactionBtn');
  const closeBtn = document.getElementById('closeRoomBtn');
  const canvas = document.getElementById('roomCanvas');
  const ctx = canvas.getContext('2d');
  const zoomToggleBtn = document.getElementById('roomZoomToggleBtn');
  const emptyOverlay = document.getElementById('roomEmptyOverlay');
  const emptyCreateBtn = document.getElementById('roomEmptyCreateBtn');
  const reactionBanner = document.getElementById('roomReactionBanner');
  const reactionBannerName = document.getElementById('roomReactionName');
  const reactionBannerText = document.getElementById('roomReactionText');
  const reactionBannerClose = document.getElementById('roomReactionCloseBtn');
  const tabBtns = Array.from(modal.querySelectorAll('.room-tab-btn'));
  const controlsBody = document.getElementById('roomControlsBody');

  let isOpen = false;
  let activeTab = 'outfits';
  let roomState = createEmptyRoomState();
  let currentCharacterId = null;
  let saveTimer = null;
  let reactTimer = null;
  let bannerTimer = null;
  let isRequestingReaction = false;
  let sessionChanges = [];
  let autoReact = localStorage.getItem('roomAutoReact') !== 'false';
  let rafId = null;
  let startTime = performance.now();
  let isCloseUp = false;
  let camZoom = 1;
  let camX = CANVAS_W / 2;
  let camY = CANVAS_H / 2;
  let selectedItemId = null;
  let draggingItemId = null;
  let dragOffsetCanonX = 0;

  const customImgCache = new Map();
  function getCustomImage(url) {
    if (!url) return null;
    if (customImgCache.has(url)) return customImgCache.get(url);
    const img = new Image();
    img.src = url;
    customImgCache.set(url, img);
    return img;
  }

  const raindrops = Array.from({ length: 64 }, (_, i) => ({
    x: WINDOW_RECT.x + ((i * 39) % WINDOW_RECT.w),
    y: WINDOW_RECT.y + ((i * 57) % WINDOW_RECT.h),
    len: 14 + (i % 4) * 6,
    speed: 220 + (i % 5) * 55,
  }));

  function switchTab(tabName) {
    activeTab = tabName;
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.roomTab === tabName));
    canvas.classList.toggle('is-layout-mode', activeTab === 'layout');
    if (activeTab === 'layout' || activeTab === 'customize') isCloseUp = false;
    updateUIState();
    renderControls();
  }

  function updateUIState() {
    const empty = isRoomEmpty(roomState);
    if (emptyOverlay) {
      emptyOverlay.classList.toggle('hidden', !empty || activeTab === 'customize');
    }
    if (zoomToggleBtn) {
      zoomToggleBtn.textContent = isCloseUp ? t('room.zoomOut') : t('room.zoomIn');
      zoomToggleBtn.classList.toggle('active', isCloseUp);
      zoomToggleBtn.classList.toggle('hidden', empty || activeTab === 'layout' || activeTab === 'customize');
    }
  }

  if (emptyCreateBtn) {
    emptyCreateBtn.addEventListener('click', () => switchTab('customize'));
  }

  if (zoomToggleBtn) {
    zoomToggleBtn.addEventListener('click', () => {
      if (isRoomEmpty(roomState) || activeTab === 'layout' || activeTab === 'customize') return;
      isCloseUp = !isCloseUp;
      updateUIState();
    });
  }

  if (autoReactToggle) {
    autoReactToggle.checked = autoReact;
    autoReactToggle.addEventListener('change', () => {
      autoReact = autoReactToggle.checked;
      localStorage.setItem('roomAutoReact', autoReact ? 'true' : 'false');
      if (!autoReact) clearTimeout(reactTimer);
      else if (sessionChanges.length > 0) scheduleReactionFlush(2000);
    });
  }

  onLangChange(() => {
    if (!isOpen) return;
    const char = getActiveCharacter();
    if (char) titleEl.textContent = `${t('room.title')} — ${char.name}`;
    updateUIState();
    renderControls();
  });

  function findCustomOutfit(id) {
    return (roomState.customOutfits || []).find((o) => o.id === id) || null;
  }

  function findCustomAccessory(id) {
    return (roomState.customAccessories || []).find((a) => a.id === id) || null;
  }

  function getCustomItem(id) {
    return (roomState.customItems || []).find((it) => it.id === id) || null;
  }

  function getCustomItemBox(it) {
    if (!it) return null;
    const x = Math.round((Number(it.x) || 160) * SX);
    const w = Math.max(40, Math.round(Number(it.w) || 160));
    const h = Math.max(40, Math.round(Number(it.h) || 160));
    const baseY = Math.round(Number(it.baseY) || 560);
    return { x, y: baseY - h, w, h };
  }

  function getCharacterAnchor() {
    const found = SPOT_OPTIONS.find((s) => s.id === roomState.characterSpot) || SPOT_OPTIONS[1];
    return { x: found.x, y: found.y };
  }

  function drawWindow(tod, tSec) {
    const { x, y, w, h } = WINDOW_RECT;
    const pal = getSkyPalette(tod);
    ctx.fillStyle = '#192030';
    ctx.beginPath(); ctx.roundRect(x - 14, y - 14, w + 28, h + 28, 4); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const skyGrad = ctx.createLinearGradient(0, y, 0, y + h);
    pal.sky.forEach((col, i) => skyGrad.addColorStop(i / (pal.sky.length - 1), col));
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x, y, w, h);
    if (roomState.weather === 'rain') {
      ctx.strokeStyle = 'rgba(200,225,255,0.55)';
      ctx.lineWidth = 1.5;
      for (const r of raindrops) {
        const ry = y + ((r.y - y + tSec * r.speed) % h);
        const rx = x + ((r.x - x + tSec * r.speed * 0.2) % w);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + r.len); ctx.stroke();
      }
    }
    ctx.restore();
    ctx.fillStyle = '#252e42';
    ctx.fillRect(x + w / 2 - 4, y, 8, h);
    ctx.fillRect(x, y + h * 0.56, w, 8);
  }

  function drawFairyLights(tSec) {
    if (!roomState.fairyLights) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 34, 46, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(40, 48);
    ctx.quadraticCurveTo(CANVAS_W / 2, 128, CANVAS_W - 40, 48);
    ctx.stroke();
    for (let i = 1; i <= 16; i++) {
      const u = i / 17;
      const lx = (1 - u) * 40 + u * (CANVAS_W - 40);
      const ly = (1 - u) * (1 - u) * 48 + 2 * (1 - u) * u * 128 + u * u * 48;
      const pulse = 0.7 + 0.3 * Math.sin(tSec * 2.2 + i * 0.9);
      const g = ctx.createRadialGradient(lx, ly + 4, 1, lx, ly + 4, 18);
      g.addColorStop(0, `rgba(255, 232, 165, ${(0.95 * pulse).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255, 200, 110, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lx, ly + 4, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5d1';
      ctx.beginPath(); ctx.arc(lx, ly + 4, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawBackground(wall, floor, tod, tSec) {
    if (roomState.customBackgroundUrl) {
      const bgImg = getCustomImage(roomState.customBackgroundUrl);
      if (bgImg?.complete && bgImg.naturalWidth > 0) {
        const scale = Math.max(CANVAS_W / bgImg.naturalWidth, CANVAS_H / bgImg.naturalHeight);
        const dw = Math.ceil(bgImg.naturalWidth * scale);
        const dh = Math.ceil(bgImg.naturalHeight * scale);
        ctx.drawImage(bgImg, Math.round((CANVAS_W - dw) / 2), Math.round((CANVAS_H - dh) / 2), dw, dh);
        if (!roomState.hideDefaultWindow) drawWindow(tod, tSec);
        return;
      }
    }

    const effWall = roomState.customWallColor
      ? { ...wall, top: shadeHex(roomState.customWallColor, -22), mid: roomState.customWallColor, low: shadeHex(roomState.customWallColor, -12), base: shadeHex(roomState.customWallColor, -42) }
      : wall;
    const effFloor = roomState.customFloorColor
      ? { ...floor, a: roomState.customFloorColor, b: shadeHex(roomState.customFloorColor, -18), line: shadeHex(roomState.customFloorColor, -55) }
      : floor;

    const wallGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
    wallGrad.addColorStop(0, effWall.top);
    wallGrad.addColorStop(0.55, effWall.mid);
    wallGrad.addColorStop(1, effWall.low);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, CANVAS_W, FLOOR_Y);

    ctx.fillStyle = effWall.base;
    ctx.fillRect(0, FLOOR_Y - 22, CANVAS_W, 22);

    const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, CANVAS_H);
    floorGrad.addColorStop(0, effFloor.b);
    floorGrad.addColorStop(1, effFloor.a);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, FLOOR_Y, CANVAS_W, CANVAS_H - FLOOR_Y);

    ctx.strokeStyle = effFloor.line;
    ctx.lineWidth = 1.5;
    for (let y = FLOOR_Y + 34; y < CANVAS_H; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_W, y); ctx.stroke();
    }

    if (!roomState.hideDefaultWindow) drawWindow(tod, tSec);
  }

  function drawCustomItem(it) {
    if (!it || !it.visible) return;
    const img = getCustomImage(it.imageUrl);
    if (!img?.complete || img.naturalWidth === 0) return;
    const box = getCustomItemBox(it);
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

  function drawCharacter(anchor, tSec) {
    const outfit = findCustomOutfit(roomState.outfit) || (roomState.customOutfits || [])[0] || null;
    if (!outfit) return;
    const img = getCustomImage(outfit.imageUrl);
    if (!img?.complete || img.naturalWidth === 0) return;

    const charScale = Number.isFinite(Number(roomState.characterScale)) ? Number(roomState.characterScale) : 1.0;
    const outfitScale = Number.isFinite(Number(outfit.scale)) ? Number(outfit.scale) : 1.0;
    const drawH = Math.round(465 * charScale * outfitScale);
    const drawW = Math.round((img.naturalWidth * drawH) / img.naturalHeight);
    const offsetY = Number(outfit.offsetY) || 0;
    const breathY = 1 + Math.sin(tSec * 2.1) * 0.006;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(anchor.x, anchor.y - 4, drawW * 0.36, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(anchor.x, anchor.y + offsetY);
    ctx.scale(1, breathY);
    ctx.drawImage(img, Math.round(-drawW / 2), -drawH, drawW, drawH);

    if (roomState.hairAccessory && roomState.hairAccessory !== 'none') {
      const acc = findCustomAccessory(roomState.hairAccessory);
      if (acc) {
        const aImg = getCustomImage(acc.imageUrl);
        if (aImg?.complete && aImg.naturalWidth > 0) {
          const aScale = Number.isFinite(Number(acc.scale)) ? Number(acc.scale) : 1.0;
          const aw = Math.round(drawH * 0.22 * aScale);
          const ah = Math.round((aImg.naturalHeight / aImg.naturalWidth) * aw);
          const ox = Number(acc.offsetX) || 0;
          const oy = Number(acc.offsetY) || 0;
          ctx.drawImage(aImg, Math.round(-aw / 2 + ox), Math.round(-drawH + oy), aw, ah);
        }
      }
    }
    ctx.restore();
  }

  function renderFrame(nowMs) {
    if (!isOpen) return;
    const tSec = (nowMs - startTime) / 1000;
    const wall = WALL_STYLES.find((w) => w.id === roomState.wallStyle) || WALL_STYLES[0];
    const floor = FLOOR_STYLES.find((f) => f.id === roomState.floorStyle) || FLOOR_STYLES[0];
    const tod = resolveTimeOfDay(roomState.timeOverride);
    const sky = getSkyPalette(tod);
    const anchor = getCharacterAnchor();
    const charH = Math.round(465 * (Number(roomState.characterScale) || 1.0));

    const targetZoom = isCloseUp && !isRoomEmpty(roomState) && activeTab !== 'layout' && activeTab !== 'customize' ? 1.56 : 1.0;
    const targetX = targetZoom > 1 ? Math.max(CANVAS_W / (2 * targetZoom), Math.min(CANVAS_W - CANVAS_W / (2 * targetZoom), anchor.x)) : CANVAS_W / 2;
    const targetY = targetZoom > 1 ? Math.max(CANVAS_H / (2 * targetZoom), Math.min(CANVAS_H - CANVAS_H / (2 * targetZoom), anchor.y - charH * 0.5)) : CANVAS_H / 2;

    camZoom += (targetZoom - camZoom) * 0.12;
    camX += (targetX - camX) * 0.12;
    camY += (targetY - camY) * 0.12;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.save();
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);

    if (isRoomEmpty(roomState)) {
      ctx.fillStyle = '#0e1422';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    } else {
      drawBackground(wall, floor, tod, tSec);
      drawFairyLights(tSec);
      const customItems = roomState.customItems || [];
      for (const it of customItems) {
        if (it.layer !== 'front') drawCustomItem(it);
      }
      drawCharacter(anchor, tSec);
      for (const it of customItems) {
        if (it.layer === 'front') drawCustomItem(it);
      }
      ctx.fillStyle = sky.tint;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
    ctx.restore();
    rafId = requestAnimationFrame(renderFrame);
  }

  function setSaveStatus(text) {
    if (saveIndicatorEl) saveIndicatorEl.textContent = text;
  }

  function showReactionBanner(text) {
    if (!reactionBanner || !reactionBannerText) return;
    const char = getActiveCharacter();
    if (reactionBannerName) reactionBannerName.textContent = char?.name || '';
    reactionBannerText.textContent = String(text || '');
    reactionBanner.classList.remove('hidden');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => reactionBanner.classList.add('hidden'), 12000);
  }

  function hideReactionBanner() {
    clearTimeout(bannerTimer);
    if (reactionBanner) reactionBanner.classList.add('hidden');
  }

  function addUniqueChanges(list) {
    if (!Array.isArray(list)) return;
    for (const c of list) {
      const clean = String(c || '').trim();
      if (clean && !sessionChanges.includes(clean)) sessionChanges.push(clean);
    }
    sessionChanges = sessionChanges.slice(-12);
    if (askReactionBtn) askReactionBtn.disabled = sessionChanges.length === 0 || isRequestingReaction;
  }

  async function flushRoomReaction({ force = false } = {}) {
    clearTimeout(reactTimer);
    if (!currentCharacterId || sessionChanges.length === 0 || isRequestingReaction) return;
    const toSend = [...sessionChanges];
    sessionChanges = [];
    isRequestingReaction = true;
    if (askReactionBtn) askReactionBtn.disabled = true;
    const char = getActiveCharacter();
    setSaveStatus(`${char?.name || ''} ${t('room.looking')}`.trim());
    try {
      const res = await api.reactToRoom(currentCharacterId, toSend, { force });
      if (res?.assistantMessage?.content && isOpen) showReactionBanner(res.assistantMessage.content);
      setSaveStatus(t('common.saved'));
    } catch (err) {
      setSaveStatus(t('room.error'));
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
    setSaveStatus(t('room.saving'));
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
        setSaveStatus(t('common.saved'));
      } catch (err) {
        setSaveStatus(t('room.error'));
        showToast(err.message);
      }
    }, 260);
  }

  function mutateRoom(fn, { rerenderControls = true } = {}) {
    fn(roomState);
    updateUIState();
    if (rerenderControls) renderControls();
    scheduleSave();
  }

  function toCanvasCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    const vx = ((ev.clientX - rect.left) / rect.width) * CANVAS_W;
    const vy = ((ev.clientY - rect.top) / rect.height) * CANVAS_H;
    return { x: (vx - CANVAS_W / 2) / camZoom + camX, y: (vy - CANVAS_H / 2) / camZoom + camY };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (activeTab !== 'layout') return;
    const pt = toCanvasCoords(ev);
    const list = roomState.customItems || [];
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (!it?.visible) continue;
      const box = getCustomItemBox(it);
      if (box && pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h) {
        selectedItemId = it.id;
        draggingItemId = it.id;
        dragOffsetCanonX = pt.x / SX - it.x;
        canvas.setPointerCapture?.(ev.pointerId);
        renderControls();
        return;
      }
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!draggingItemId) return;
    const it = getCustomItem(draggingItemId);
    if (!it) return;
    const pt = toCanvasCoords(ev);
    const maxCanonW = Math.max(20, Math.round((Number(it.w) || 120) / SX));
    it.x = Math.max(4, Math.min(CANON_W - maxCanonW - 4, Math.round(pt.x / SX - dragOffsetCanonX)));
  });

  const endDrag = () => {
    if (!draggingItemId) return;
    draggingItemId = null;
    scheduleSave();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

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
      btn.textContent = opt.key ? t(opt.key) : opt.label;
      btn.addEventListener('click', () => onPick(opt.id));
      grid.appendChild(btn);
    }
    sec.append(h, grid);
    return sec;
  }

  function makeEmptyJump(messageKey) {
    const box = document.createElement('div');
    box.className = 'cust-card';
    const p = document.createElement('div');
    p.className = 'hint-text';
    p.textContent = t(messageKey);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-primary btn-xs';
    btn.textContent = t('room.goCustomizeBtn');
    btn.addEventListener('click', () => switchTab('customize'));
    box.append(p, btn);
    return box;
  }

  function renderCustomizeTab() {
    const intro = document.createElement('div');
    intro.className = 'hint-text';
    intro.style.marginBottom = '10px';
    intro.textContent = t('cust.intro');
    controlsBody.appendChild(intro);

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
        img.src = it.imageUrl; img.alt = it.label; img.className = 'cust-thumb-img';
        const meta = document.createElement('div');
        meta.className = 'cust-thumb-meta'; meta.textContent = it.label;
        row.append(img, meta);
        if (onApply) {
          const applyBtn = document.createElement('button');
          applyBtn.type = 'button'; applyBtn.className = 'btn-secondary btn-xs'; applyBtn.textContent = t('common.apply');
          applyBtn.addEventListener('click', () => onApply(it));
          row.appendChild(applyBtn);
        }
        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'btn-danger btn-xs'; delBtn.textContent = t('common.delete');
        delBtn.addEventListener('click', () => onDelete(it));
        row.appendChild(delBtn);
        list.appendChild(row);
      }
      return list;
    };

    // 1. Outfit / Character Sprite
    const oCard = document.createElement('div'); oCard.className = 'cust-card';
    const oTitle = document.createElement('div'); oTitle.className = 'section-title'; oTitle.textContent = t('cust.outfitTitle');
    const oSpec = document.createElement('div'); oSpec.className = 'cust-spec'; oSpec.textContent = t('cust.outfitSpec');
    const oRow1 = document.createElement('div'); oRow1.className = 'field-row';
    const oName = makeInput('text', t('cust.outfitNamePh'), '', { maxlength: 48 });
    const oCat = document.createElement('select'); oCat.className = 'field-input';
    oCat.innerHTML = `<option value="casual">${t('cust.outfitCatCasual')}</option><option value="revealing">${t('cust.outfitCatRevealing')}</option>`;
    oRow1.append(oName, oCat);
    const oDesc = makeInput('text', t('cust.outfitDescPh'), '', { maxlength: 200 });
    const oRow2 = document.createElement('div'); oRow2.className = 'field-row';
    const oScale = makeInput('number', '1.0', '1.0', { min: '0.5', max: '1.8', step: '0.05' });
    const oOffY = makeInput('number', '0', '0', { min: '-120', max: '120', step: '2' });
    oRow2.append(makeLabeled(t('cust.scale'), oScale), makeLabeled(t('cust.offsetY'), oOffY));
    let oFile = null;
    const oPicker = makeFilePicker(t('cust.pickFile'), (f) => { oFile = f; });
    const oAddBtn = document.createElement('button'); oAddBtn.type = 'button'; oAddBtn.className = 'btn-primary btn-xs'; oAddBtn.textContent = t('common.add');
    oAddBtn.addEventListener('click', async () => {
      if (!oFile) return showToast(t('cust.needFile'));
      oAddBtn.disabled = true; oAddBtn.textContent = t('cust.uploading');
      try {
        const up = await api.uploadRoomAsset(currentCharacterId, await readFileAsDataUrl(oFile), 'outfit');
        const next = {
          id: `outfit_${Date.now().toString(36)}`,
          label: oName.value.trim() || oFile.name.replace(/\.[^.]+$/, '').slice(0, 48),
          category: oCat.value === 'revealing' ? 'revealing' : 'casual',
          description: oDesc.value.trim(),
          imageUrl: up.url,
          scale: Number(oScale.value) || 1.0,
          offsetY: Number(oOffY.value) || 0,
        };
        oFile = null; oPicker.reset(); oName.value = ''; oDesc.value = '';
        mutateRoom((s) => { s.customOutfits = [...(s.customOutfits || []), next]; s.outfit = next.id; });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        oAddBtn.disabled = false; oAddBtn.textContent = t('common.add');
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
          if (s.outfit === it.id) s.outfit = s.customOutfits[0]?.id || '';
        });
        showToast(t('cust.deleted'));
      }
    );
    oCard.append(oTitle, oSpec, oRow1, oDesc, oRow2, oPicker.wrap, oList);
    controlsBody.appendChild(oCard);

    // 2. Accessory
    const aCard = document.createElement('div'); aCard.className = 'cust-card';
    const aTitle = document.createElement('div'); aTitle.className = 'section-title'; aTitle.textContent = t('cust.accTitle');
    const aSpec = document.createElement('div'); aSpec.className = 'cust-spec'; aSpec.textContent = t('cust.accSpec');
    const aName = makeInput('text', t('cust.accNamePh'), '', { maxlength: 48 });
    const aDesc = makeInput('text', t('cust.accDescPh'), '', { maxlength: 200 });
    const aRow = document.createElement('div'); aRow.className = 'field-row three-col';
    const aOffX = makeInput('number', '0', '0', { min: '-160', max: '160', step: '2' });
    const aOffY = makeInput('number', '0', '0', { min: '-200', max: '200', step: '2' });
    const aScale = makeInput('number', '1.0', '1.0', { min: '0.3', max: '2.5', step: '0.05' });
    aRow.append(makeLabeled(t('cust.offsetX'), aOffX), makeLabeled(t('cust.offsetY'), aOffY), makeLabeled(t('cust.scale'), aScale));
    let aFile = null;
    const aPicker = makeFilePicker(t('cust.pickFile'), (f) => { aFile = f; });
    const aAddBtn = document.createElement('button'); aAddBtn.type = 'button'; aAddBtn.className = 'btn-primary btn-xs'; aAddBtn.textContent = t('common.add');
    aAddBtn.addEventListener('click', async () => {
      if (!aFile) return showToast(t('cust.needFile'));
      aAddBtn.disabled = true; aAddBtn.textContent = t('cust.uploading');
      try {
        const up = await api.uploadRoomAsset(currentCharacterId, await readFileAsDataUrl(aFile), 'accessory');
        const next = {
          id: `acc_${Date.now().toString(36)}`,
          label: aName.value.trim() || aFile.name.replace(/\.[^.]+$/, '').slice(0, 48),
          description: aDesc.value.trim(),
          imageUrl: up.url,
          offsetX: Number(aOffX.value) || 0,
          offsetY: Number(aOffY.value) || 0,
          scale: Number(aScale.value) || 1.0,
        };
        aFile = null; aPicker.reset(); aName.value = ''; aDesc.value = '';
        mutateRoom((s) => { s.customAccessories = [...(s.customAccessories || []), next]; s.hairAccessory = next.id; });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        aAddBtn.disabled = false; aAddBtn.textContent = t('common.add');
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
    aCard.append(aTitle, aSpec, aName, aDesc, aRow, aPicker.wrap, aList);
    controlsBody.appendChild(aCard);

    // 3. Furniture / Prop
    const iCard = document.createElement('div'); iCard.className = 'cust-card';
    const iTitle = document.createElement('div'); iTitle.className = 'section-title'; iTitle.textContent = t('cust.itemTitle');
    const iSpec = document.createElement('div'); iSpec.className = 'cust-spec'; iSpec.textContent = t('cust.itemSpec');
    const iName = makeInput('text', t('cust.itemNamePh'), '', { maxlength: 48 });
    const iRow = document.createElement('div'); iRow.className = 'field-row three-col';
    const iW = makeInput('number', '180', '180', { min: '40', max: '520', step: '10' });
    const iH = makeInput('number', '180', '180', { min: '40', max: '520', step: '10' });
    const iY = makeInput('number', '560', '560', { min: '100', max: '710', step: '10' });
    iRow.append(makeLabeled(t('cust.widthPx'), iW), makeLabeled(t('cust.heightPx'), iH), makeLabeled(t('cust.baseYPx'), iY));
    const iLayer = document.createElement('select'); iLayer.className = 'field-input';
    iLayer.innerHTML = `<option value="behind">${t('cust.layerBehind')}</option><option value="front">${t('cust.layerFront')}</option>`;
    let iFile = null;
    const iPicker = makeFilePicker(t('cust.pickFile'), (f) => { iFile = f; });
    const iAddBtn = document.createElement('button'); iAddBtn.type = 'button'; iAddBtn.className = 'btn-primary btn-xs'; iAddBtn.textContent = t('common.add');
    iAddBtn.addEventListener('click', async () => {
      if (!iFile) return showToast(t('cust.needFile'));
      iAddBtn.disabled = true; iAddBtn.textContent = t('cust.uploading');
      try {
        const up = await api.uploadRoomAsset(currentCharacterId, await readFileAsDataUrl(iFile), 'item');
        const next = {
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
        iFile = null; iPicker.reset(); iName.value = '';
        mutateRoom((s) => { s.customItems = [...(s.customItems || []), next]; });
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        iAddBtn.disabled = false; iAddBtn.textContent = t('common.add');
      }
    });
    iPicker.wrap.appendChild(iAddBtn);
    const iList = makeThumbList(
      roomState.customItems || [],
      null,
      async (it) => {
        try { await api.deleteRoomAsset(currentCharacterId, it.imageUrl); } catch {}
        mutateRoom((s) => { s.customItems = (s.customItems || []).filter((x) => x.id !== it.id); });
        showToast(t('cust.deleted'));
      }
    );
    iCard.append(iTitle, iSpec, iName, iRow, makeLabeled(t('cust.layer'), iLayer), iPicker.wrap, iList);
    controlsBody.appendChild(iCard);

    // 4. Background, Colors & Character Scale
    const bCard = document.createElement('div'); bCard.className = 'cust-card';
    const bTitle = document.createElement('div'); bTitle.className = 'section-title'; bTitle.textContent = t('cust.bgTitle');
    const bSpec = document.createElement('div'); bSpec.className = 'cust-spec'; bSpec.textContent = t('cust.bgSpec');
    const bgBtns = document.createElement('div'); bgBtns.className = 'form-actions compact';
    const bgLbl = document.createElement('label'); bgLbl.className = 'btn-secondary btn-xs file-label'; bgLbl.textContent = t('cust.uploadBg');
    const bgInp = document.createElement('input'); bgInp.type = 'file'; bgInp.accept = 'image/png,image/webp,image/jpeg,image/gif'; bgInp.hidden = true;
    bgInp.addEventListener('change', async () => {
      const f = bgInp.files?.[0];
      if (!f) return;
      try {
        const up = await api.uploadRoomAsset(currentCharacterId, await readFileAsDataUrl(f), 'background');
        const oldUrl = roomState.customBackgroundUrl;
        mutateRoom((s) => { s.customBackgroundUrl = up.url; });
        if (oldUrl && oldUrl !== up.url) { try { await api.deleteRoomAsset(currentCharacterId, oldUrl); } catch {} }
        showToast(t('cust.added'));
      } catch (err) {
        showToast(err.message);
      } finally {
        bgInp.value = '';
      }
    });
    bgLbl.appendChild(bgInp);
    const bgClearBtn = document.createElement('button'); bgClearBtn.type = 'button'; bgClearBtn.className = 'btn-ghost btn-xs'; bgClearBtn.textContent = t('cust.clearBg');
    bgClearBtn.disabled = !roomState.customBackgroundUrl;
    bgClearBtn.addEventListener('click', async () => {
      const oldUrl = roomState.customBackgroundUrl;
      mutateRoom((s) => { s.customBackgroundUrl = ''; });
      if (oldUrl) { try { await api.deleteRoomAsset(currentCharacterId, oldUrl); } catch {} }
    });
    bgBtns.append(bgLbl, bgClearBtn);

    const colRow = document.createElement('div'); colRow.className = 'field-row';
    const wallPick = makeInput('color', '', roomState.customWallColor || '#253354');
    wallPick.addEventListener('change', () => mutateRoom((s) => { s.customWallColor = wallPick.value; }, { rerenderControls: false }));
    const wallReset = document.createElement('button'); wallReset.type = 'button'; wallReset.className = 'btn-ghost btn-xs'; wallReset.textContent = t('cust.clearColor');
    wallReset.addEventListener('click', () => mutateRoom((s) => { s.customWallColor = ''; }));
    const wallWrap = document.createElement('div'); wallWrap.className = 'form-actions compact'; wallWrap.append(wallPick, wallReset);

    const floorPick = makeInput('color', '', roomState.customFloorColor || '#5c3d30');
    floorPick.addEventListener('change', () => mutateRoom((s) => { s.customFloorColor = floorPick.value; }, { rerenderControls: false }));
    const floorReset = document.createElement('button'); floorReset.type = 'button'; floorReset.className = 'btn-ghost btn-xs'; floorReset.textContent = t('cust.clearColor');
    floorReset.addEventListener('click', () => mutateRoom((s) => { s.customFloorColor = ''; }));
    const floorWrap = document.createElement('div'); floorWrap.className = 'form-actions compact'; floorWrap.append(floorPick, floorReset);
    colRow.append(makeLabeled(t('cust.customWall'), wallWrap), makeLabeled(t('cust.customFloor'), floorWrap));

    const winRow = document.createElement('label'); winRow.className = 'switch-row room-switch';
    const winSpan = document.createElement('span'); winSpan.textContent = t('cust.hideWindow');
    const winToggle = document.createElement('input'); winToggle.type = 'checkbox'; winToggle.className = 'toggle';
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
    const scaleField = document.createElement('label'); scaleField.className = 'field'; scaleField.append(scaleLabel, scaleSlider);

    bCard.append(bTitle, bSpec, bgBtns, colRow, winRow, scaleField);
    controlsBody.appendChild(bCard);
  }

  function renderControls() {
    controlsBody.innerHTML = '';

    if (activeTab === 'outfits') {
      const outfits = roomState.customOutfits || [];
      if (outfits.length === 0) {
        controlsBody.appendChild(makeEmptyJump('room.noOutfitsYet'));
      } else {
        controlsBody.appendChild(
          makeChipGroup(t('room.outfitGroup'), outfits.map((o) => ({ id: o.id, label: o.label })), roomState.outfit, (val) =>
            mutateRoom((s) => { s.outfit = val; })
          )
        );
      }
      const accs = roomState.customAccessories || [];
      if (accs.length > 0) {
        controlsBody.appendChild(
          makeChipGroup(
            t('room.accessoryGroup'),
            [{ id: 'none', key: 'room.noneAcc' }, ...accs.map((a) => ({ id: a.id, label: a.label }))],
            roomState.hairAccessory,
            (val) => mutateRoom((s) => { s.hairAccessory = val; })
          )
        );
      }
      controlsBody.appendChild(
        makeChipGroup(t('room.spotGroup'), SPOT_OPTIONS, roomState.characterSpot, (val) =>
          mutateRoom((s) => { s.characterSpot = val; })
        )
      );
    } else if (activeTab === 'layout') {
      const items = roomState.customItems || [];
      if (items.length === 0) {
        controlsBody.appendChild(makeEmptyJump('room.noItemsYet'));
      } else {
        const hint = document.createElement('div');
        hint.className = 'hint-text';
        hint.textContent = t('room.layoutHint');
        controlsBody.appendChild(hint);

        const listSec = document.createElement('div');
        listSec.className = 'room-items-list';
        for (const it of items) {
          const row = document.createElement('div');
          row.className = `room-item-row${it.id === selectedItemId ? ' selected' : ''}`;
          const nameBtn = document.createElement('button');
          nameBtn.type = 'button'; nameBtn.className = 'room-item-name'; nameBtn.textContent = it.label;
          nameBtn.addEventListener('click', () => { selectedItemId = it.id; renderControls(); });

          const actions = document.createElement('div');
          actions.className = 'room-item-actions';
          const leftBtn = document.createElement('button'); leftBtn.type = 'button'; leftBtn.className = 'btn-ghost btn-xs'; leftBtn.textContent = '◀'; leftBtn.title = t('room.left');
          leftBtn.addEventListener('click', () => mutateRoom((s) => { const target = (s.customItems || []).find((x) => x.id === it.id); if (target) target.x = Math.max(4, target.x - 10); }));
          const rightBtn = document.createElement('button'); rightBtn.type = 'button'; rightBtn.className = 'btn-ghost btn-xs'; rightBtn.textContent = '▶'; rightBtn.title = t('room.right');
          rightBtn.addEventListener('click', () => mutateRoom((s) => { const target = (s.customItems || []).find((x) => x.id === it.id); if (target) target.x = Math.min(CANON_W - 20, target.x + 10); }));
          const visBtn = document.createElement('button'); visBtn.type = 'button'; visBtn.className = `btn-xs ${it.visible ? 'btn-secondary' : 'btn-ghost'}`; visBtn.textContent = it.visible ? t('room.shown') : t('room.hidden');
          visBtn.addEventListener('click', () => mutateRoom((s) => { const target = (s.customItems || []).find((x) => x.id === it.id); if (target) target.visible = !target.visible; }));
          actions.append(leftBtn, rightBtn, visBtn);
          row.append(nameBtn, actions);
          listSec.appendChild(row);
        }
        controlsBody.appendChild(listSec);
      }
    } else if (activeTab === 'customize') {
      renderCustomizeTab();
    } else {
      controlsBody.appendChild(makeChipGroup(t('room.wallsGroup'), WALL_STYLES, roomState.wallStyle, (val) => mutateRoom((s) => { s.wallStyle = val; })));
      controlsBody.appendChild(makeChipGroup(t('room.floorGroup'), FLOOR_STYLES, roomState.floorStyle, (val) => mutateRoom((s) => { s.floorStyle = val; })));
      controlsBody.appendChild(makeChipGroup(t('room.timeGroup'), TIME_OPTIONS, roomState.timeOverride, (val) => mutateRoom((s) => { s.timeOverride = val; })));
      controlsBody.appendChild(makeChipGroup(t('room.weatherGroup'), WEATHER_OPTIONS, roomState.weather, (val) => mutateRoom((s) => { s.weather = val; })));

      const lightsRow = document.createElement('label'); lightsRow.className = 'switch-row room-switch';
      const lightsText = document.createElement('span'); lightsText.textContent = t('room.fairyLights');
      const lightsToggle = document.createElement('input'); lightsToggle.type = 'checkbox'; lightsToggle.className = 'toggle';
      lightsToggle.checked = Boolean(roomState.fairyLights);
      lightsToggle.addEventListener('change', () => mutateRoom((s) => { s.fairyLights = lightsToggle.checked; }, { rerenderControls: false }));
      lightsRow.append(lightsText, lightsToggle);
      controlsBody.appendChild(lightsRow);
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchTab(btn.dataset.roomTab));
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
    activeTab = isRoomEmpty(roomState) ? 'outfits' : activeTab;
    tabBtns.forEach((b) => b.classList.toggle('active', b.dataset.roomTab === activeTab));
    updateUIState();
    renderControls();

    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(renderFrame);

    try {
      const res = await api.getRoom(char.id);
      if (res?.roomState && isOpen && currentCharacterId === char.id) {
        roomState = cloneRoomState(res.roomState);
        char.roomState = res.roomState;
        updateUIState();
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
      updateUIState();
      renderControls();
    }
  }

  closeBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen) close(); });

  return { open, close, handleRoomUpdated };
}
