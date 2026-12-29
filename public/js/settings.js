import { api } from './api.js';
import { createAdvancedSettingsController } from './advancedSettings.js';
import { getLang, t } from './i18n.js';
import {
  getCurrentSubscription,
  getPushEnvironmentInfo,
  subscribeDevicePush,
  unsubscribeDevicePush,
} from './push.js';
import { applyAppearance, DEFAULT_APPEARANCE, THEME_PRESETS } from './theme.js';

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

const LLM_PRESETS = {
  koboldcpp: 'http://127.0.0.1:5001/v1',
  lmstudio: 'http://127.0.0.1:1234/v1',
};

function renderAvatar(el, { name = '?', avatarColor = '#5288c1', avatarUrl = '' }) {
  el.innerHTML = '';
  el.style.backgroundColor = avatarColor || '#5288c1';
  if (avatarUrl) {
    const img = document.createElement('img');
    img.src = avatarUrl;
    img.alt = name;
    el.appendChild(img);
  } else {
    el.textContent = (name || '?').trim().charAt(0).toUpperCase();
  }
}

function resizeImageToDataUrl(file, maxSize = 160) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => reject(new Error('Не удалось прочитать изображение'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Не удалось загрузить файл'));
    reader.readAsDataURL(file);
  });
}

function formatDateTime(ts) {
  if (!ts) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

function setInfoBox(el, text, variant = '') {
  el.classList.remove('hidden', 'ok', 'err');
  if (variant) el.classList.add(variant);
  el.textContent = text;
}

export function initSettingsModal({ getActiveCharacterId, onDataChanged, showToast }) {
  const modal = document.getElementById('settingsModal');
  const closeBtn = document.getElementById('closeSettingsBtn');
  const tabBtns = Array.from(modal.querySelectorAll('.tab-btn'));
  const tabPanels = Array.from(modal.querySelectorAll('.tab-panel'));

  // Character fields
  const charToolbar = document.getElementById('charToolbar');
  const newCharBanner = document.getElementById('newCharBanner');
  const cancelNewCharBtn = document.getElementById('cancelNewCharBtn');
  const charSaveBtn = document.getElementById('charSaveBtn');
  const charSelect = document.getElementById('settingsCharSelect');
  const newCharBtn = document.getElementById('newCharBtn');
  const deleteCharBtn = document.getElementById('deleteCharBtn');
  const charForm = document.getElementById('characterForm');
  const charAvatarPreview = document.getElementById('charAvatarPreview');
  const charAvatarFile = document.getElementById('charAvatarFile');
  const charAvatarClearBtn = document.getElementById('charAvatarClearBtn');
  const swatchesEl = document.getElementById('avatarColorSwatches');
  const charName = document.getElementById('charName');
  const charUserName = document.getElementById('charUserName');
  const charUserGender = document.getElementById('charUserGender');
  const charStatusText = document.getElementById('charStatusText');
  const charPersona = document.getElementById('charPersona');
  const charSystemPrompt = document.getElementById('charSystemPrompt');
  const resetSpeechRulesBtn = document.getElementById('resetSpeechRulesBtn');
  const charPureMessengerMode = document.getElementById('charPureMessengerMode');
  const charFirstMessage = document.getElementById('charFirstMessage');
  const charHeartbeatEnabled = document.getElementById('charHeartbeatEnabled');
  const charSaveStatus = document.getElementById('charSaveStatus');

  // Appearance fields
  const appearanceForm = document.getElementById('appearanceForm');
  const themePresetBtns = Array.from(modal.querySelectorAll('.theme-preset-btn'));
  const appBgMain = document.getElementById('appBgMain');
  const appBgPanel = document.getElementById('appBgPanel');
  const appBgOutgoing = document.getElementById('appBgOutgoing');
  const appBgIncoming = document.getElementById('appBgIncoming');
  const appTextColor = document.getElementById('appTextColor');
  const appActionColor = document.getElementById('appActionColor');
  const appAccentColor = document.getElementById('appAccentColor');
  const appFontFamily = document.getElementById('appFontFamily');
  const appBgPattern = document.getElementById('appBgPattern');
  const appFontSize = document.getElementById('appFontSize');
  const appFontSizeVal = document.getElementById('appFontSizeVal');
  const appLineHeight = document.getElementById('appLineHeight');
  const appLineHeightVal = document.getElementById('appLineHeightVal');
  const appMessageGap = document.getElementById('appMessageGap');
  const appMessageGapVal = document.getElementById('appMessageGapVal');
  const appGroupGap = document.getElementById('appGroupGap');
  const appGroupGapVal = document.getElementById('appGroupGapVal');
  const appPadY = document.getElementById('appPadY');
  const appPadYVal = document.getElementById('appPadYVal');
  const appPadX = document.getElementById('appPadX');
  const appPadXVal = document.getElementById('appPadXVal');
  const appRadius = document.getElementById('appRadius');
  const appRadiusVal = document.getElementById('appRadiusVal');
  const appMaxWidth = document.getElementById('appMaxWidth');
  const appMaxWidthVal = document.getElementById('appMaxWidthVal');
  const resetAppearanceBtn = document.getElementById('resetAppearanceBtn');
  const appearanceStatusBox = document.getElementById('appearanceStatusBox');

  // LLM fields
  const llmForm = document.getElementById('llmForm');
  const presetBtns = Array.from(modal.querySelectorAll('.preset-btn'));
  const llmBaseUrl = document.getElementById('llmBaseUrl');
  const llmApiKey = document.getElementById('llmApiKey');
  const llmModel = document.getElementById('llmModel');
  const llmModelsList = document.getElementById('llmModelsList');
  const fetchModelsBtn = document.getElementById('fetchModelsBtn');
  const llmTemperature = document.getElementById('llmTemperature');
  const llmTempVal = document.getElementById('llmTempVal');
  const llmMinP = document.getElementById('llmMinP');
  const llmMinPVal = document.getElementById('llmMinPVal');
  const llmRepeatPenalty = document.getElementById('llmRepeatPenalty');
  const llmRepeatPenaltyVal = document.getElementById('llmRepeatPenaltyVal');
  const llmContextLimit = document.getElementById('llmContextLimit');
  const llmPromptBudget = document.getElementById('llmPromptBudget');
  const llmMaxTokens = document.getElementById('llmMaxTokens');
  const testLlmBtn = document.getElementById('testLlmBtn');
  const openAdvancedSettingsBtn = document.getElementById('openAdvancedSettingsBtn');
  const llmStatusBox = document.getElementById('llmStatusBox');

  // Memory fields
  const memoryMetaBar = document.getElementById('memoryMetaBar');
  const memorySettingsForm = document.getElementById('memorySettingsForm');
  const memEnabled = document.getElementById('memEnabled');
  const memShortTermCount = document.getElementById('memShortTermCount');
  const memSummarizeEvery = document.getElementById('memSummarizeEvery');
  const memRecentSummaries = document.getElementById('memRecentSummaries');
  const memFtsSummaries = document.getElementById('memFtsSummaries');
  const memMaxFacts = document.getElementById('memMaxFacts');
  const summarizeNowBtn = document.getElementById('summarizeNowBtn');
  const refreshMemoryBtn = document.getElementById('refreshMemoryBtn');
  const memoryStatusBox = document.getElementById('memoryStatusBox');
  const bootstrapMemoryNotes = document.getElementById('bootstrapMemoryNotes');
  const bootstrapMemoryBtn = document.getElementById('bootstrapMemoryBtn');
  const newFactInput = document.getElementById('newFactInput');
  const expandNewFactBtn = document.getElementById('expandNewFactBtn');
  const addFactBtn = document.getElementById('addFactBtn');
  const findDuplicatesBtn = document.getElementById('findDuplicatesBtn');
  const memoryFactsList = document.getElementById('memoryFactsList');
  const summarySearchInput = document.getElementById('summarySearchInput');
  const summarySearchBtn = document.getElementById('summarySearchBtn');
  const summarySearchClearBtn = document.getElementById('summarySearchClearBtn');
  const newSummaryInput = document.getElementById('newSummaryInput');
  const addSummaryBtn = document.getElementById('addSummaryBtn');
  const memorySummariesList = document.getElementById('memorySummariesList');

  // Memory Editor Modal
  const memoryEditorModal = document.getElementById('memoryEditorModal');
  const memoryEditorTitle = document.getElementById('memoryEditorTitle');
  const memoryEditorTextarea = document.getElementById('memoryEditorTextarea');
  const memoryEditorCounter = document.getElementById('memoryEditorCounter');
  const closeMemoryEditorBtn = document.getElementById('closeMemoryEditorBtn');
  const cancelMemoryEditorBtn = document.getElementById('cancelMemoryEditorBtn');
  const saveMemoryEditorBtn = document.getElementById('saveMemoryEditorBtn');

  // Duplicates Cleaner Modal
  const duplicatesModal = document.getElementById('duplicatesModal');
  const duplicatesSubtitle = document.getElementById('duplicatesSubtitle');
  const duplicatesList = document.getElementById('duplicatesList');
  const selectRecommendedDupBtn = document.getElementById('selectRecommendedDupBtn');
  const clearDupSelectionBtn = document.getElementById('clearDupSelectionBtn');
  const closeDuplicatesBtn = document.getElementById('closeDuplicatesBtn');
  const cancelDuplicatesBtn = document.getElementById('cancelDuplicatesBtn');
  const confirmDeleteDuplicatesBtn = document.getElementById('confirmDeleteDuplicatesBtn');

  // Heartbeat fields
  const hbForm = document.getElementById('heartbeatForm');
  const hbEnabled = document.getElementById('hbEnabled');
  const hbDefaultInterval = document.getElementById('hbDefaultInterval');
  const hbMinInterval = document.getElementById('hbMinInterval');
  const hbMaxInterval = document.getElementById('hbMaxInterval');
  const hbQuietEnabled = document.getElementById('hbQuietEnabled');
  const hbQuietStart = document.getElementById('hbQuietStart');
  const hbQuietEnd = document.getElementById('hbQuietEnd');
  const hbMaxConsecutive = document.getElementById('hbMaxConsecutive');
  const hbContextCount = document.getElementById('hbContextCount');
  const triggerHeartbeatBtn = document.getElementById('triggerHeartbeatBtn');
  const triggerHeartbeatSendBtn = document.getElementById('triggerHeartbeatSendBtn');
  const refreshHeartbeatBtn = document.getElementById('refreshHeartbeatBtn');
  const heartbeatStatusBox = document.getElementById('heartbeatStatusBox');

  // Notifications fields
  const notifForm = document.getElementById('notificationsForm');
  const notifHidePreview = document.getElementById('notifHidePreview');
  const notifWebPushEnabled = document.getElementById('notifWebPushEnabled');
  const pushSupportHint = document.getElementById('pushSupportHint');
  const pushSubscribeBtn = document.getElementById('pushSubscribeBtn');
  const pushUnsubscribeBtn = document.getElementById('pushUnsubscribeBtn');
  const pushTestBtn = document.getElementById('pushTestBtn');
  const notifNtfyEnabled = document.getElementById('notifNtfyEnabled');
  const notifNtfyUrl = document.getElementById('notifNtfyUrl');
  const notifNtfyTopic = document.getElementById('notifNtfyTopic');
  const notifNtfyToken = document.getElementById('notifNtfyToken');
  const ntfyTestBtn = document.getElementById('ntfyTestBtn');
  const notifTelegramEnabled = document.getElementById('notifTelegramEnabled');
  const notifTelegramToken = document.getElementById('notifTelegramToken');
  const notifTelegramChatId = document.getElementById('notifTelegramChatId');
  const telegramTestBtn = document.getElementById('telegramTestBtn');
  const notifStatusBox = document.getElementById('notifStatusBox');

  // Data / Character.AI Import fields
  const caiFileInput = document.getElementById('caiFileInput');
  const caiPreviewCard = document.getElementById('caiPreviewCard');
  const caiAvatarPreview = document.getElementById('caiAvatarPreview');
  const caiPreviewTitle = document.getElementById('caiPreviewTitle');
  const caiPreviewStats = document.getElementById('caiPreviewStats');
  const caiCustomAvatarInput = document.getElementById('caiCustomAvatarInput');
  const caiResetAvatarBtn = document.getElementById('caiResetAvatarBtn');
  const caiTargetMode = document.getElementById('caiTargetMode');
  const caiOverrideName = document.getElementById('caiOverrideName');
  const caiOverrideUserName = document.getElementById('caiOverrideUserName');
  const caiImportStartBtn = document.getElementById('caiImportStartBtn');
  const caiImportProgressBox = document.getElementById('caiImportProgressBox');
  const caiProgressText = document.getElementById('caiProgressText');
  const caiProgressBarFill = document.getElementById('caiProgressBarFill');
  const caiProgressDetails = document.getElementById('caiProgressDetails');

  const exportCurrentBtn = document.getElementById('exportCurrentBtn');
  const exportAllBtn = document.getElementById('exportAllBtn');
  const importFileInput = document.getElementById('importFileInput');
  const dataStatusBox = document.getElementById('dataStatusBox');

  let characters = [];
  let editingCharId = null;
  let draftAvatarColor = AVATAR_COLORS[0];
  let draftAvatarUrl = '';
  let currentLlmPreset = 'koboldcpp';
  let currentAppearancePreset = 'telegram_dark';
  let defaultSpeechRules = '';
  let defaultSpeechRulesEn = '';
  let caiDraftPayload = null;
  let caiCustomAvatarUrl = '';
  let activeImportJobId = null;
  let importPollTimer = null;

  // Color swatches
  for (const color of AVATAR_COLORS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.style.backgroundColor = color;
    btn.dataset.color = color;
    btn.addEventListener('click', () => {
      draftAvatarColor = color;
      updateSwatches();
      renderAvatar(charAvatarPreview, {
        name: charName.value || '?',
        avatarColor: draftAvatarColor,
        avatarUrl: draftAvatarUrl,
      });
    });
    swatchesEl.appendChild(btn);
  }

  function updateSwatches() {
    for (const s of swatchesEl.querySelectorAll('.swatch')) {
      s.classList.toggle('selected', s.dataset.color === draftAvatarColor);
    }
  }

  function switchTab(tabName) {
    for (const b of tabBtns) {
      b.classList.toggle('active', b.dataset.tab === tabName);
    }
    for (const p of tabPanels) {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    }
    if (tabName === 'heartbeat') {
      loadHeartbeatStatus().catch(() => {});
    } else if (tabName === 'notifications') {
      refreshPushHint().catch(() => {});
    } else if (tabName === 'memory') {
      loadMemory().catch(() => {});
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  }

  function getActiveDefaultSpeechRules() {
    return getLang() === 'en' ? (defaultSpeechRulesEn || defaultSpeechRules) : (defaultSpeechRules || defaultSpeechRulesEn);
  }

  function fillCharacterForm(char) {
    charSaveStatus.textContent = '';
    if (!char) {
      editingCharId = null;
      if (charToolbar) charToolbar.classList.add('hidden');
      if (newCharBanner) newCharBanner.classList.remove('hidden');
      if (charSaveBtn) charSaveBtn.textContent = t('char.createBtn');
      charName.value = '';
      charUserName.value = '';
      charUserGender.value = '';
      charStatusText.value = t('chat.online');
      charPersona.value = '';
      charSystemPrompt.value = getActiveDefaultSpeechRules() || '';
      charPureMessengerMode.checked = true;
      charFirstMessage.value = '';
      charHeartbeatEnabled.checked = true;
      draftAvatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
      draftAvatarUrl = '';
      deleteCharBtn.disabled = true;
    } else {
      editingCharId = char.id;
      if (charToolbar) charToolbar.classList.remove('hidden');
      if (newCharBanner) newCharBanner.classList.add('hidden');
      if (charSaveBtn) charSaveBtn.textContent = t('char.saveBtn');
      charName.value = char.name || '';
      charUserName.value = char.userName || '';
      charUserGender.value = char.userGender || '';
      charStatusText.value = char.statusText || t('chat.online');
      charPersona.value = char.persona || '';
      charSystemPrompt.value = char.systemPrompt || '';
      charPureMessengerMode.checked = char.pureMessengerMode !== false;
      charFirstMessage.value = char.firstMessage || '';
      charHeartbeatEnabled.checked = Boolean(char.heartbeatEnabled);
      draftAvatarColor = char.avatarColor || AVATAR_COLORS[0];
      draftAvatarUrl = char.avatarUrl || '';
      deleteCharBtn.disabled = false;
    }
    updateSwatches();
    renderAvatar(charAvatarPreview, {
      name: charName.value || '?',
      avatarColor: draftAvatarColor,
      avatarUrl: draftAvatarUrl,
    });
  }

  async function loadCharactersList(selectId = null) {
    const res = await api.listCharacters();
    characters = res.characters || [];
    charSelect.innerHTML = '';

    for (const c of characters) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      charSelect.appendChild(opt);
    }

    if (selectId === '__NEW__') {
      fillCharacterForm(null);
      return;
    }

    const targetId = selectId || getActiveCharacterId() || characters[0]?.id;
    const found = characters.find((c) => c.id === targetId) || characters[0] || null;
    if (found) {
      charSelect.value = found.id;
    }
    fillCharacterForm(found);
  }

  function updatePresetButtons() {
    for (const btn of presetBtns) {
      btn.classList.toggle('active', btn.dataset.preset === currentLlmPreset);
    }
  }

  function collectLlmForm() {
    return {
      preset: currentLlmPreset,
      baseUrl: llmBaseUrl.value.trim(),
      apiKey: llmApiKey.value.trim(),
      model: llmModel.value.trim(),
      temperature: Number(llmTemperature.value),
      minP: Number(llmMinP.value),
      repeatPenalty: Number(llmRepeatPenalty.value),
      contextLimit: Number(llmContextLimit.value),
      promptTokenBudget: Number(llmPromptBudget.value),
      maxTokens: Number(llmMaxTokens.value),
    };
  }

  function collectMemorySettingsForm() {
    return {
      enabled: memEnabled.checked,
      shortTermCount: Number(memShortTermCount.value),
      summarizeEvery: Number(memSummarizeEvery.value),
      recentSummariesCount: Number(memRecentSummaries.value),
      ftsSummariesCount: Number(memFtsSummaries.value),
      maxFacts: Number(memMaxFacts.value),
    };
  }

  function collectNotificationsForm() {
    return {
      hidePreview: notifHidePreview ? notifHidePreview.checked : true,
      webPushEnabled: notifWebPushEnabled.checked,
      ntfyEnabled: notifNtfyEnabled.checked,
      ntfyUrl: notifNtfyUrl.value.trim(),
      ntfyTopic: notifNtfyTopic.value.trim(),
      ntfyToken: notifNtfyToken.value.trim(),
      telegramEnabled: notifTelegramEnabled.checked,
      telegramBotToken: notifTelegramToken.value.trim(),
      telegramChatId: notifTelegramChatId.value.trim(),
    };
  }

  function collectAppearanceForm() {
    return {
      preset: currentAppearancePreset,
      bgMain: appBgMain.value,
      bgPanel: appBgPanel.value,
      bgOutgoing: appBgOutgoing.value,
      bgIncoming: appBgIncoming.value,
      textColor: appTextColor.value,
      actionColor: appActionColor.value,
      accentColor: appAccentColor.value,
      fontFamily: appFontFamily.value,
      bgPattern: appBgPattern.value,
      fontSize: Number(appFontSize.value),
      lineHeight: Number(appLineHeight.value),
      messageGap: Number(appMessageGap.value),
      groupGap: Number(appGroupGap.value),
      bubblePaddingY: Number(appPadY.value),
      bubblePaddingX: Number(appPadX.value),
      bubbleRadius: Number(appRadius.value),
      bubbleMaxWidth: Number(appMaxWidth.value),
    };
  }

  function fillAppearanceForm(a = DEFAULT_APPEARANCE) {
    const merged = { ...DEFAULT_APPEARANCE, ...a };
    currentAppearancePreset = merged.preset || 'custom';
    appBgMain.value = merged.bgMain;
    appBgPanel.value = merged.bgPanel;
    appBgOutgoing.value = merged.bgOutgoing;
    appBgIncoming.value = merged.bgIncoming;
    appTextColor.value = merged.textColor;
    appActionColor.value = merged.actionColor;
    appAccentColor.value = merged.accentColor;
    appFontFamily.value = merged.fontFamily;
    appBgPattern.value = merged.bgPattern;
    appFontSize.value = merged.fontSize;
    appFontSizeVal.textContent = String(merged.fontSize);
    appLineHeight.value = merged.lineHeight;
    appLineHeightVal.textContent = Number(merged.lineHeight).toFixed(2);
    appMessageGap.value = merged.messageGap;
    appMessageGapVal.textContent = String(merged.messageGap);
    appGroupGap.value = merged.groupGap;
    appGroupGapVal.textContent = String(merged.groupGap);
    appPadY.value = merged.bubblePaddingY;
    appPadYVal.textContent = String(merged.bubblePaddingY);
    appPadX.value = merged.bubblePaddingX;
    appPadXVal.textContent = String(merged.bubblePaddingX);
    appRadius.value = merged.bubbleRadius;
    appRadiusVal.textContent = String(merged.bubbleRadius);
    appMaxWidth.value = merged.bubbleMaxWidth;
    appMaxWidthVal.textContent = String(merged.bubbleMaxWidth);
    for (const btn of themePresetBtns) {
      btn.classList.toggle('active', btn.dataset.themePreset === currentAppearancePreset);
    }
  }

  function previewAppearanceLive(markCustom = true) {
    if (markCustom) {
      currentAppearancePreset = 'custom';
      for (const btn of themePresetBtns) btn.classList.remove('active');
    }
    const vals = collectAppearanceForm();
    appFontSizeVal.textContent = String(vals.fontSize);
    appLineHeightVal.textContent = Number(vals.lineHeight).toFixed(2);
    appMessageGapVal.textContent = String(vals.messageGap);
    appGroupGapVal.textContent = String(vals.groupGap);
    appPadYVal.textContent = String(vals.bubblePaddingY);
    appPadXVal.textContent = String(vals.bubblePaddingX);
    appRadiusVal.textContent = String(vals.bubbleRadius);
    appMaxWidthVal.textContent = String(vals.bubbleMaxWidth);
    applyAppearance(vals, { saveCache: false });
  }

  for (const el of [
    appBgMain, appBgPanel, appBgOutgoing, appBgIncoming, appTextColor, appActionColor, appAccentColor,
    appFontFamily, appBgPattern, appFontSize, appLineHeight, appMessageGap, appGroupGap,
    appPadY, appPadX, appRadius, appMaxWidth,
  ]) {
    el.addEventListener('input', () => previewAppearanceLive(true));
    el.addEventListener('change', () => previewAppearanceLive(true));
  }

  for (const btn of themePresetBtns) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.themePreset;
      const preset = THEME_PRESETS[id];
      if (!preset) return;
      const merged = { ...collectAppearanceForm(), ...preset, preset: id };
      fillAppearanceForm(merged);
      applyAppearance(merged, { saveCache: false });
    });
  }

  resetAppearanceBtn.addEventListener('click', () => {
    fillAppearanceForm(DEFAULT_APPEARANCE);
    applyAppearance(DEFAULT_APPEARANCE, { saveCache: false });
  });

  appearanceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api.updateSettings({ appearance: collectAppearanceForm() }, getActiveCharacterId());
      applyAppearance(res.appearance, { saveCache: false });
      fillAppearanceForm(res.appearance);
      setInfoBox(appearanceStatusBox, 'Оформление сохранено и применено для этого чата.', 'ok');
    } catch (err) {
      setInfoBox(appearanceStatusBox, err.message, 'err');
    }
  });

  async function loadSettings() {
    const s = await api.getSettings(getActiveCharacterId());
    if (s.defaultSpeechRules) {
      defaultSpeechRules = s.defaultSpeechRules;
    }
    if (s.defaultSpeechRulesEn) {
      defaultSpeechRulesEn = s.defaultSpeechRulesEn;
    }
    if (s.appearance) {
      fillAppearanceForm(s.appearance);
      applyAppearance(s.appearance, { saveCache: true });
    }

    currentLlmPreset = s.llm.preset || 'custom';
    llmBaseUrl.value = s.llm.baseUrl;
    llmApiKey.value = s.llm.apiKey || '';
    llmModel.value = s.llm.model || '';
    llmTemperature.value = s.llm.temperature;
    llmTempVal.textContent = Number(s.llm.temperature).toFixed(2);
    llmMinP.value = s.llm.minP;
    llmMinPVal.textContent = Number(s.llm.minP).toFixed(2);
    llmRepeatPenalty.value = s.llm.repeatPenalty ?? 1.08;
    llmRepeatPenaltyVal.textContent = Number(s.llm.repeatPenalty ?? 1.08).toFixed(2);
    llmContextLimit.value = s.llm.contextLimit;
    llmPromptBudget.value = s.llm.promptTokenBudget ?? 12000;
    llmMaxTokens.value = s.llm.maxTokens;
    updatePresetButtons();

    if (s.memory) {
      memEnabled.checked = Boolean(s.memory.enabled);
      memShortTermCount.value = s.memory.shortTermCount;
      memSummarizeEvery.value = s.memory.summarizeEvery;
      memRecentSummaries.value = s.memory.recentSummariesCount;
      memFtsSummaries.value = s.memory.ftsSummariesCount;
      memMaxFacts.value = s.memory.maxFacts;
    }

    hbEnabled.checked = Boolean(s.heartbeat.enabled);
    hbDefaultInterval.value = s.heartbeat.defaultIntervalMinutes;
    hbMinInterval.value = s.heartbeat.minIntervalMinutes;
    hbMaxInterval.value = s.heartbeat.maxIntervalMinutes;
    hbQuietEnabled.checked = Boolean(s.heartbeat.quietHoursEnabled);
    hbQuietStart.value = s.heartbeat.quietStart;
    hbQuietEnd.value = s.heartbeat.quietEnd;
    hbMaxConsecutive.value = s.heartbeat.maxConsecutiveUnanswered;
    hbContextCount.value = s.heartbeat.contextMessagesCount;

    if (notifHidePreview) notifHidePreview.checked = Boolean(s.notifications.hidePreview);
    notifWebPushEnabled.checked = Boolean(s.notifications.webPushEnabled);
    notifNtfyEnabled.checked = Boolean(s.notifications.ntfyEnabled);
    notifNtfyUrl.value = s.notifications.ntfyUrl || 'https://ntfy.sh';
    notifNtfyTopic.value = s.notifications.ntfyTopic || '';
    notifNtfyToken.value = s.notifications.ntfyToken || '';
    notifTelegramEnabled.checked = Boolean(s.notifications.telegramEnabled);
    notifTelegramToken.value = s.notifications.telegramBotToken || '';
    notifTelegramChatId.value = s.notifications.telegramChatId || '';

    await refreshPushHint(s.pushSubscriptionsCount);
  }

  async function refreshPushHint(serverCount = null) {
    const env = getPushEnvironmentInfo();
    const sub = await getCurrentSubscription().catch(() => null);
    let count = serverCount;
    if (count === null) {
      try {
        const res = await api.getVapidPublicKey();
        count = res.subscriptionsCount;
      } catch {
        count = '?';
      }
    }

    if (!env.isSecure) {
      pushSupportHint.textContent =
        `Сайт открыт по HTTP (${location.origin}). Для Web Push на телефоне откройте ссылку https://...ts.net через Tailscale Serve (или включите ntfy / Telegram ниже). Подписок на сервере: ${count}.`;
    } else if (env.isIos && !env.isStandalone) {
      pushSupportHint.textContent =
        `На iPhone сначала добавьте чат на главный экран (Поделиться → На экран «Домой»), затем откройте его оттуда и нажмите «Включить на этом устройстве». Подписок на сервере: ${count}.`;
    } else if (!env.supported) {
      pushSupportHint.textContent =
        `Этот браузер не поддерживает Web Push. Используйте ntfy или Telegram. Подписок на сервере: ${count}.`;
    } else if (sub) {
      pushSupportHint.textContent = `Устройство подписано на Web Push. Всего подписок на сервере: ${count}.`;
    } else {
      pushSupportHint.textContent =
        `Web Push доступен (разрешение: ${env.permission}). Подписок на сервере: ${count}.`;
    }
  }

  async function loadHeartbeatStatus() {
    const st = await api.heartbeatStatus(getActiveCharacterId());
    const lines = [
      `Состояние: ${st.globalEnabled ? 'включён' : 'выключен'}${st.inQuietHours ? ' (сейчас тихие часы)' : ''}`,
      `Тихие часы: ${st.quietStart}–${st.quietEnd} | Лимит подряд: ${st.maxConsecutiveUnanswered}`,
      '',
    ];
    for (const c of st.characters || []) {
      const state = c.inFlight
        ? 'проверка идёт...'
        : c.heartbeatEnabled
          ? `след. ${formatDateTime(c.nextHeartbeatAt)}`
          : 'выключен';
      const last = c.lastHeartbeatStatus ? ` | последн.: ${c.lastHeartbeatStatus} (${formatDateTime(c.lastHeartbeatAt)})` : '';
      lines.push(`• ${c.name}: ${state}, подряд ${c.consecutiveProactive}/${st.maxConsecutiveUnanswered}${last}`);
    }
    heartbeatStatusBox.textContent = lines.join('\n');
    heartbeatStatusBox.classList.remove('hidden', 'ok', 'err');
  }

  // Events
  closeBtn.addEventListener('click', () => close());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });

  charSelect.addEventListener('change', () => {
    const found = characters.find((c) => c.id === charSelect.value);
    fillCharacterForm(found || null);
  });

  charName.addEventListener('input', () => {
    renderAvatar(charAvatarPreview, {
      name: charName.value || '?',
      avatarColor: draftAvatarColor,
      avatarUrl: draftAvatarUrl,
    });
  });

  charAvatarFile.addEventListener('change', async () => {
    const file = charAvatarFile.files?.[0];
    if (!file) return;
    try {
      draftAvatarUrl = await resizeImageToDataUrl(file, 160);
      renderAvatar(charAvatarPreview, {
        name: charName.value || '?',
        avatarColor: draftAvatarColor,
        avatarUrl: draftAvatarUrl,
      });
    } catch (err) {
      showToast(err.message);
    } finally {
      charAvatarFile.value = '';
    }
  });

  charAvatarClearBtn.addEventListener('click', () => {
    draftAvatarUrl = '';
    renderAvatar(charAvatarPreview, {
      name: charName.value || '?',
      avatarColor: draftAvatarColor,
      avatarUrl: '',
    });
  });

  newCharBtn.addEventListener('click', () => {
    fillCharacterForm(null);
    charName.focus();
  });

  if (cancelNewCharBtn) {
    cancelNewCharBtn.addEventListener('click', () => {
      const targetId = getActiveCharacterId() || characters[0]?.id;
      const found = characters.find((c) => c.id === targetId) || characters[0] || null;
      if (found) charSelect.value = found.id;
      fillCharacterForm(found);
    });
  }

  deleteCharBtn.addEventListener('click', async () => {
    if (!editingCharId) return;
    const name = charName.value || 'персонажа';
    if (!confirm(`Удалить «${name}» и всю его переписку?`)) return;
    try {
      await api.deleteCharacter(editingCharId);
      showToast('Персонаж удалён');
      await loadCharactersList();
      await onDataChanged();
    } catch (err) {
      showToast(err.message);
    }
  });

  resetSpeechRulesBtn.addEventListener('click', () => {
    const tpl = getActiveDefaultSpeechRules();
    if (!tpl) return;
    if (charSystemPrompt.value.trim() && !confirm(getLang() === 'en' ? 'Replace speech rules with default template?' : 'Заменить текст правил речи шаблоном?')) {
      return;
    }
    charSystemPrompt.value = tpl;
  });

  charForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wasCreating = !editingCharId;
    const payload = {
      name: charName.value.trim(),
      userName: charUserName.value.trim(),
      userGender: charUserGender.value,
      statusText: charStatusText.value.trim() || t('chat.online'),
      persona: charPersona.value.trim(),
      systemPrompt: charSystemPrompt.value.trim(),
      pureMessengerMode: charPureMessengerMode.checked,
      firstMessage: charFirstMessage.value.trim(),
      heartbeatEnabled: charHeartbeatEnabled.checked,
      avatarColor: draftAvatarColor,
      avatarUrl: draftAvatarUrl,
      language: getLang(),
    };

    try {
      let savedId = editingCharId;
      if (editingCharId) {
        const res = await api.updateCharacter(editingCharId, payload);
        savedId = res.character.id;
      } else {
        const res = await api.createCharacter(payload);
        savedId = res.character.id;
      }
      charSaveStatus.textContent = t('common.saved');
      await loadCharactersList(savedId);
      await onDataChanged(savedId);
      if (wasCreating) {
        showToast(getLang() === 'en' ? `Created "${payload.name}"` : `Создан «${payload.name}»`);
        close();
      } else {
        setTimeout(() => {
          charSaveStatus.textContent = '';
        }, 2500);
      }
    } catch (err) {
      showToast(err.message);
    }
  });

  const advancedSettings = createAdvancedSettingsController({
    getActiveCharacterId,
    collectBaseLlm: collectLlmForm,
    showToast,
    onSaved: async () => {
      await loadSettings();
    },
  });

  if (openAdvancedSettingsBtn) {
    openAdvancedSettingsBtn.addEventListener('click', () => {
      advancedSettings.open();
    });
  }

  // LLM events
  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      currentLlmPreset = btn.dataset.preset;
      if (LLM_PRESETS[currentLlmPreset]) {
        llmBaseUrl.value = LLM_PRESETS[currentLlmPreset];
      }
      updatePresetButtons();
    });
  }

  llmTemperature.addEventListener('input', () => {
    llmTempVal.textContent = Number(llmTemperature.value).toFixed(2);
  });

  llmMinP.addEventListener('input', () => {
    llmMinPVal.textContent = Number(llmMinP.value).toFixed(2);
  });

  llmRepeatPenalty.addEventListener('input', () => {
    llmRepeatPenaltyVal.textContent = Number(llmRepeatPenalty.value).toFixed(2);
  });

  fetchModelsBtn.addEventListener('click', async () => {
    setInfoBox(llmStatusBox, 'Запрос списка моделей...');
    try {
      const res = await api.fetchModels(collectLlmForm());
      const models = res.models || [];
      llmModelsList.innerHTML = '';
      for (const m of models) {
        const opt = document.createElement('option');
        opt.value = m;
        llmModelsList.appendChild(opt);
      }
      if (models.length > 0 && !llmModel.value.trim()) {
        llmModel.value = models[0];
      }
      setInfoBox(
        llmStatusBox,
        models.length > 0 ? `Найдено моделей: ${models.length}\n${models.join('\n')}` : 'Сервер вернул пустой список моделей.',
        'ok'
      );
    } catch (err) {
      setInfoBox(llmStatusBox, err.message, 'err');
    }
  });

  testLlmBtn.addEventListener('click', async () => {
    setInfoBox(llmStatusBox, 'Проверка подключения к локальной LLM...');
    try {
      const res = await api.testLlm(collectLlmForm());
      setInfoBox(
        llmStatusBox,
        `Статус: сервер онлайн\nURL: ${res.baseUrl}\nМодель: ${res.model}\nЗадержка: ${res.latencyMs} мс\nОтвет: ${res.sampleReply || '(пусто)'}`,
        'ok'
      );
    } catch (err) {
      const extra =
        err.data?.serverOnline && err.data?.models?.length
          ? `\nСервер онлайн, найдены модели: ${err.data.models.join(', ')}`
          : '';
      setInfoBox(llmStatusBox, `${err.message}${extra}`, 'err');
    }
  });

  // --- Memory Tab ---
  let memoryEditorState = null;

  function updateEditorCounter() {
    if (!memoryEditorState || !memoryEditorCounter) return;
    const maxLen = memoryEditorState.maxLength || 400;
    memoryEditorCounter.textContent = `${memoryEditorTextarea.value.length} / ${maxLen}`;
  }

  function closeMemoryEditor() {
    memoryEditorState = null;
    if (!memoryEditorModal) return;
    memoryEditorModal.classList.add('hidden');
    memoryEditorModal.setAttribute('aria-hidden', 'true');
  }

  function openMemoryEditor({ title, initialText = '', maxLength = 400, placeholder = '', onSave }) {
    if (!memoryEditorModal) return;
    memoryEditorState = { maxLength, onSave };
    memoryEditorTitle.textContent = title || 'Редактировать запись';
    memoryEditorTextarea.value = initialText || '';
    memoryEditorTextarea.maxLength = maxLength;
    memoryEditorTextarea.placeholder = placeholder || 'Введите текст...';
    updateEditorCounter();
    memoryEditorModal.classList.remove('hidden');
    memoryEditorModal.setAttribute('aria-hidden', 'false');
    setTimeout(() => memoryEditorTextarea.focus(), 40);
  }

  if (memoryEditorModal) {
    memoryEditorTextarea.addEventListener('input', updateEditorCounter);
    closeMemoryEditorBtn.addEventListener('click', closeMemoryEditor);
    cancelMemoryEditorBtn.addEventListener('click', closeMemoryEditor);
    memoryEditorModal.addEventListener('click', (e) => {
      if (e.target === memoryEditorModal) closeMemoryEditor();
    });
    saveMemoryEditorBtn.addEventListener('click', async () => {
      if (!memoryEditorState) return;
      const trimmed = memoryEditorTextarea.value.trim();
      if (!trimmed) {
        showToast('Текст не может быть пустым');
        return;
      }
      saveMemoryEditorBtn.disabled = true;
      try {
        await memoryEditorState.onSave(trimmed);
        closeMemoryEditor();
      } catch (err) {
        showToast(err.message);
      } finally {
        saveMemoryEditorBtn.disabled = false;
      }
    });
  }

  // --- Duplicates Cleaner Modal ---
  let dupGroups = [];
  let dupCharId = null;
  const selectedDupFactIds = new Set();
  const selectedDupSummaryIds = new Set();

  function closeDuplicatesModal() {
    dupGroups = [];
    dupCharId = null;
    selectedDupFactIds.clear();
    selectedDupSummaryIds.clear();
    if (!duplicatesModal) return;
    duplicatesModal.classList.add('hidden');
    duplicatesModal.setAttribute('aria-hidden', 'true');
  }

  function updateDupDeleteButton() {
    if (!confirmDeleteDuplicatesBtn) return;
    const total = selectedDupFactIds.size + selectedDupSummaryIds.size;
    confirmDeleteDuplicatesBtn.textContent = `Удалить выбранные (${total})`;
    confirmDeleteDuplicatesBtn.disabled = total === 0;
  }

  function renderDuplicatesModal() {
    if (!duplicatesList) return;
    duplicatesList.innerHTML = '';

    for (const group of dupGroups) {
      const card = document.createElement('div');
      card.className = 'dup-group';

      const hdr = document.createElement('div');
      hdr.className = 'dup-group-header';
      const kindEl = document.createElement('span');
      kindEl.className = 'dup-group-kind';
      kindEl.textContent = group.kind === 'fact' ? 'Постоянные факты' : 'Выжимки диалогов';
      const reasonEl = document.createElement('span');
      reasonEl.textContent = group.reason || 'Повторяющаяся запись';
      hdr.append(kindEl, reasonEl);
      card.appendChild(hdr);

      const idSet = group.kind === 'fact' ? selectedDupFactIds : selectedDupSummaryIds;
      for (const item of group.items) {
        const label = document.createElement('label');
        const isDel = idSet.has(item.id);
        label.className = `dup-item${isDel ? ' marked-delete' : ''}`;

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = isDel;

        const body = document.createElement('div');
        body.className = 'dup-item-body';

        const meta = document.createElement('div');
        meta.className = 'dup-item-meta';
        const idSpan = document.createElement('span');
        idSpan.textContent = `#${item.id} · ${formatDateTime(item.createdAt)}`;
        const badge = document.createElement('span');
        badge.className = isDel ? 'dup-badge-del' : 'dup-badge-keep';
        badge.textContent = isDel ? 'Удалить' : 'Оставить';
        meta.append(idSpan, badge);

        const textEl = document.createElement('div');
        textEl.className = 'dup-item-text';
        textEl.textContent = item.text;

        cb.addEventListener('change', () => {
          if (cb.checked) idSet.add(item.id);
          else idSet.delete(item.id);
          label.classList.toggle('marked-delete', cb.checked);
          badge.className = cb.checked ? 'dup-badge-del' : 'dup-badge-keep';
          badge.textContent = cb.checked ? 'Удалить' : 'Оставить';
          updateDupDeleteButton();
        });

        body.append(meta, textEl);
        label.append(cb, body);
        card.appendChild(label);
      }

      duplicatesList.appendChild(card);
    }

    updateDupDeleteButton();
  }

  function applyRecommendedDupSelection() {
    selectedDupFactIds.clear();
    selectedDupSummaryIds.clear();
    for (const group of dupGroups) {
      const idSet = group.kind === 'fact' ? selectedDupFactIds : selectedDupSummaryIds;
      for (const item of group.items) {
        if (item.suggestedDelete) idSet.add(item.id);
      }
    }
    renderDuplicatesModal();
  }

  if (duplicatesModal) {
    closeDuplicatesBtn.addEventListener('click', closeDuplicatesModal);
    cancelDuplicatesBtn.addEventListener('click', closeDuplicatesModal);
    duplicatesModal.addEventListener('click', (e) => {
      if (e.target === duplicatesModal) closeDuplicatesModal();
    });
    selectRecommendedDupBtn.addEventListener('click', applyRecommendedDupSelection);
    clearDupSelectionBtn.addEventListener('click', () => {
      selectedDupFactIds.clear();
      selectedDupSummaryIds.clear();
      renderDuplicatesModal();
    });
    confirmDeleteDuplicatesBtn.addEventListener('click', async () => {
      if (!dupCharId) return;
      const factIds = Array.from(selectedDupFactIds);
      const summaryIds = Array.from(selectedDupSummaryIds);
      if (factIds.length === 0 && summaryIds.length === 0) return;

      confirmDeleteDuplicatesBtn.disabled = true;
      try {
        const res = await api.deleteMemoryBatch(dupCharId, { factIds, summaryIds });
        closeDuplicatesModal();
        const total = (res.deletedFacts || 0) + (res.deletedSummaries || 0);
        setInfoBox(
          memoryStatusBox,
          `Удалено записей: ${total} (факты: ${res.deletedFacts || 0}, выжимки: ${res.deletedSummaries || 0}).`,
          'ok'
        );
        showToast(`Удалено дубликатов: ${total}`);
        await loadMemory();
      } catch (err) {
        showToast(err.message);
        updateDupDeleteButton();
      }
    });
  }

  function renderFactsList(facts, charId) {
    memoryFactsList.innerHTML = '';
    if (!facts || facts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = 'Сохранённых фактов пока нет.';
      memoryFactsList.appendChild(empty);
      return;
    }

    for (const fact of facts) {
      const item = document.createElement('div');
      item.className = 'memory-item';

      const meta = document.createElement('div');
      meta.className = 'memory-item-meta';
      const editedSuffix =
        fact.updatedAt && fact.createdAt && fact.updatedAt - fact.createdAt > 1000
          ? ` · изм. ${formatDateTime(fact.updatedAt)}`
          : '';
      meta.textContent = `#${fact.id} · добавлено ${formatDateTime(fact.createdAt)}${editedSuffix}`;

      const textEl = document.createElement('div');
      textEl.className = 'memory-item-text';
      textEl.textContent = fact.text;

      const actions = document.createElement('div');
      actions.className = 'memory-item-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-ghost btn-xs';
      editBtn.textContent = 'Изменить';
      editBtn.addEventListener('click', () => {
        openMemoryEditor({
          title: `Редактировать факт #${fact.id}`,
          initialText: fact.text,
          maxLength: 400,
          placeholder: 'Текст факта...',
          onSave: async (trimmed) => {
            await api.updateFact(charId, fact.id, { text: trimmed });
            await loadMemory();
          },
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger btn-xs';
      delBtn.textContent = 'Удалить';
      delBtn.addEventListener('click', async () => {
        try {
          await api.deleteFact(charId, fact.id);
          await loadMemory();
        } catch (err) {
          showToast(err.message);
        }
      });

      actions.append(editBtn, delBtn);
      item.append(meta, textEl, actions);
      memoryFactsList.appendChild(item);
    }
  }

  function renderSummariesList(summaries, charId) {
    memorySummariesList.innerHTML = '';
    if (!summaries || summaries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = 'Выжимок пока нет.';
      memorySummariesList.appendChild(empty);
      return;
    }

    for (const s of summaries) {
      const item = document.createElement('div');
      item.className = 'memory-item';

      const meta = document.createElement('div');
      meta.className = 'memory-item-meta';
      const range = s.messageCount > 0 ? ` · ${s.messageCount} сообщ.` : '';
      meta.textContent = `#${s.id} · ${formatDateTime(s.periodStart)} — ${formatDateTime(s.periodEnd)}${range}`;

      const textEl = document.createElement('div');
      textEl.className = 'memory-item-text';
      textEl.textContent = s.text;

      const actions = document.createElement('div');
      actions.className = 'memory-item-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-ghost btn-xs';
      editBtn.textContent = 'Изменить';
      editBtn.addEventListener('click', () => {
        openMemoryEditor({
          title: `Редактировать выжимку #${s.id}`,
          initialText: s.text,
          maxLength: 3000,
          placeholder: 'Текст выжимки...',
          onSave: async (trimmed) => {
            await api.updateSummary(charId, s.id, { text: trimmed });
            await loadMemory();
          },
        });
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-danger btn-xs';
      delBtn.textContent = 'Удалить';
      delBtn.addEventListener('click', async () => {
        try {
          await api.deleteSummary(charId, s.id);
          await loadMemory();
        } catch (err) {
          showToast(err.message);
        }
      });

      actions.append(editBtn, delBtn);
      item.append(meta, textEl, actions);
      memorySummariesList.appendChild(item);
    }
  }

  async function loadMemory() {
    const charId = getActiveCharacterId();
    if (!charId) {
      memoryMetaBar.textContent = 'Нет активного чата.';
      memoryFactsList.innerHTML = '';
      memorySummariesList.innerHTML = '';
      return;
    }

    const overview = await api.getMemory(charId);
    const st = overview.stats;
    memoryMetaBar.textContent =
      `Персонаж: ${overview.characterName} | Фактов: ${st.factsCount}/${st.maxFacts} | ` +
      `Выжимок: ${st.summariesCount} | Не обработано сообщений: ${st.unsummarizedCount} из ${st.summarizeEvery}` +
      (overview.inFlight ? ' (выполняется выжимка...)' : '');

    if (overview.settings) {
      memEnabled.checked = Boolean(overview.settings.enabled);
      memShortTermCount.value = overview.settings.shortTermCount;
      memSummarizeEvery.value = overview.settings.summarizeEvery;
      memRecentSummaries.value = overview.settings.recentSummariesCount;
      memFtsSummaries.value = overview.settings.ftsSummariesCount;
      memMaxFacts.value = overview.settings.maxFacts;
    }

    renderFactsList(overview.facts, charId);
    renderSummariesList(overview.summaries, charId);
    summarySearchClearBtn.classList.add('hidden');
  }

  memorySettingsForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings({ memory: collectMemorySettingsForm() }, getActiveCharacterId());
      setInfoBox(memoryStatusBox, 'Настройки памяти сохранены.', 'ok');
      await loadMemory();
    } catch (err) {
      setInfoBox(memoryStatusBox, err.message, 'err');
    }
  });

  refreshMemoryBtn.addEventListener('click', () => {
    loadMemory().catch((err) => setInfoBox(memoryStatusBox, err.message, 'err'));
  });

  summarizeNowBtn.addEventListener('click', async () => {
    const charId = getActiveCharacterId();
    if (!charId) return;
    summarizeNowBtn.disabled = true;
    setInfoBox(memoryStatusBox, 'Выполняется выжимка и обновление фактов...');
    try {
      const res = await api.summarizeMemory(charId, true);
      if (res.skipped) {
        setInfoBox(memoryStatusBox, res.reason || 'Пропущено.');
      } else if (res.ok) {
        const fb = res.usedFallback ? ' (безопасный fallback)' : '';
        setInfoBox(
          memoryStatusBox,
          `Готово! Обработано сообщений: ${res.processedMessages}. ` +
            `Факты: +${res.facts.added} / ~${res.facts.updated} / -${res.facts.removed}${fb}`,
          'ok'
        );
      } else {
        setInfoBox(memoryStatusBox, res.error || 'Ошибка выжимки', 'err');
      }
      await loadMemory();
    } catch (err) {
      setInfoBox(memoryStatusBox, err.message, 'err');
    } finally {
      summarizeNowBtn.disabled = false;
    }
  });

  if (expandNewFactBtn) {
    expandNewFactBtn.addEventListener('click', () => {
      const charId = getActiveCharacterId();
      if (!charId) return;
      openMemoryEditor({
        title: 'Новый постоянный факт',
        initialText: newFactInput.value,
        maxLength: 400,
        placeholder: 'Опишите постоянный факт о пользователе или персонаже...',
        onSave: async (trimmed) => {
          await api.addFact(charId, { text: trimmed });
          newFactInput.value = '';
          await loadMemory();
        },
      });
    });
  }

  addFactBtn.addEventListener('click', async () => {
    const charId = getActiveCharacterId();
    const text = newFactInput.value.trim();
    if (!charId || !text) return;
    try {
      await api.addFact(charId, { text });
      newFactInput.value = '';
      await loadMemory();
    } catch (err) {
      setInfoBox(memoryStatusBox, err.message, 'err');
    }
  });

  if (findDuplicatesBtn) {
    findDuplicatesBtn.addEventListener('click', async () => {
      const charId = getActiveCharacterId();
      if (!charId) return;
      const origLabel = findDuplicatesBtn.textContent;
      findDuplicatesBtn.disabled = true;
      findDuplicatesBtn.textContent = 'Анализ…';
      setInfoBox(memoryStatusBox, 'Поиск повторяющихся воспоминаний…');
      try {
        const res = await api.analyzeMemoryDuplicates(charId);
        const groups = res.groups || [];
        if (groups.length === 0) {
          setInfoBox(
            memoryStatusBox,
            `Повторяющихся воспоминаний не найдено.${res.usedLlm ? ' (проверено с ИИ)' : ' (проверено локально)'}`,
            'ok'
          );
          showToast('Дубликатов не найдено');
          return;
        }
        dupCharId = charId;
        dupGroups = groups;
        duplicatesSubtitle.textContent =
          `Найдено групп: ${groups.length}${res.usedLlm ? ' (эвристика + ИИ)' : ' (локальный анализ)'}. Отметьте лишние записи.`;
        applyRecommendedDupSelection();
        duplicatesModal.classList.remove('hidden');
        duplicatesModal.setAttribute('aria-hidden', 'false');
        setInfoBox(memoryStatusBox, `Найдено групп дубликатов: ${groups.length}.`, 'ok');
      } catch (err) {
        setInfoBox(memoryStatusBox, err.message, 'err');
        showToast(err.message);
      } finally {
        findDuplicatesBtn.disabled = false;
        findDuplicatesBtn.textContent = origLabel;
      }
    });
  }

  addSummaryBtn.addEventListener('click', async () => {
    const charId = getActiveCharacterId();
    const text = newSummaryInput.value.trim();
    if (!charId || !text) return;
    try {
      await api.addSummary(charId, { text });
      newSummaryInput.value = '';
      await loadMemory();
    } catch (err) {
      setInfoBox(memoryStatusBox, err.message, 'err');
    }
  });

  summarySearchBtn.addEventListener('click', async () => {
    const charId = getActiveCharacterId();
    const q = summarySearchInput.value.trim();
    if (!charId || !q) return;
    try {
      const res = await api.searchMemory(charId, q);
      renderSummariesList(res.summaries, charId);
      summarySearchClearBtn.classList.remove('hidden');
    } catch (err) {
      showToast(err.message);
    }
  });

  summarySearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      summarySearchBtn.click();
    }
  });

  summarySearchClearBtn.addEventListener('click', () => {
    summarySearchInput.value = '';
    loadMemory().catch(() => {});
  });

  bootstrapMemoryBtn.addEventListener('click', async () => {
    const charId = getActiveCharacterId();
    if (!charId) return;
    bootstrapMemoryBtn.disabled = true;
    setInfoBox(memoryStatusBox, 'Генерация стартовой памяти...');
    try {
      const res = await api.bootstrapMemory(charId, bootstrapMemoryNotes.value.trim());
      if (res.ok) {
        const warn = res.warning ? `\n${res.warning}` : '';
        setInfoBox(
          memoryStatusBox,
          `Стартовая память создана! Выжимка: ${res.summary ? 'да' : 'нет'}, факты: +${res.facts.added}.${warn}`,
          'ok'
        );
        bootstrapMemoryNotes.value = '';
        await loadMemory();
      } else {
        setInfoBox(memoryStatusBox, res.error || 'Не удалось создать стартовую память', 'err');
      }
    } catch (err) {
      setInfoBox(memoryStatusBox, err.message, 'err');
    } finally {
      bootstrapMemoryBtn.disabled = false;
    }
  });

  llmForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings({ llm: collectLlmForm() }, getActiveCharacterId());
      setInfoBox(llmStatusBox, 'Настройки API сохранены.', 'ok');
    } catch (err) {
      setInfoBox(llmStatusBox, err.message, 'err');
    }
  });

  // Heartbeat events
  hbForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings({
        heartbeat: {
          enabled: hbEnabled.checked,
          defaultIntervalMinutes: Number(hbDefaultInterval.value),
          minIntervalMinutes: Number(hbMinInterval.value),
          maxIntervalMinutes: Number(hbMaxInterval.value),
          quietHoursEnabled: hbQuietEnabled.checked,
          quietStart: hbQuietStart.value,
          quietEnd: hbQuietEnd.value,
          maxConsecutiveUnanswered: Number(hbMaxConsecutive.value),
          contextMessagesCount: Number(hbContextCount.value),
        },
      }, getActiveCharacterId());
      showToast('Настройки пульса сохранены');
      await loadHeartbeatStatus();
    } catch (err) {
      showToast(err.message);
    }
  });

  refreshHeartbeatBtn.addEventListener('click', () => {
    loadHeartbeatStatus().catch((err) => showToast(err.message));
  });

  function formatPushSummary(pushResults) {
    if (!pushResults || typeof pushResults !== 'object') return '';
    const parts = [];
    for (const [k, v] of Object.entries(pushResults)) {
      if (k === 'webPush') {
        if (v.total === 0) parts.push('webPush: нет подписок устройств');
        else if (v.ok) parts.push(`webPush: отправлено ${v.sent}/${v.total}`);
        else parts.push(`webPush: ошибка (${v.errors?.join(', ') || v.failed})`);
      } else {
        parts.push(`${k}: ${v.ok ? 'OK' : v.error || 'ошибка'}`);
      }
    }
    return parts.length ? `\nУведомления: ${parts.join(' | ')}` : '';
  }

  async function runHeartbeatTest(forceSend) {
    triggerHeartbeatBtn.disabled = true;
    triggerHeartbeatSendBtn.disabled = true;
    heartbeatStatusBox.textContent = forceSend
      ? 'Генерируется тестовое сообщение и отправка Push...'
      : 'Выполняется фоновая проверка пульса...';
    try {
      const activeId = getActiveCharacterId();
      const res = await api.triggerHeartbeat(activeId, true, forceSend);
      let summary = '';
      if (res.ok) {
        if (res.action === 'SEND') {
          summary =
            `Решение: SEND (след. проверка через ${res.nextCheckMinutes} мин.)\n` +
            `Сообщение: «${res.message?.content || ''}»` +
            formatPushSummary(res.pushResults);
        } else if (res.skipped) {
          summary = `Пропущено: ${res.reason}`;
        } else {
          summary = `Решение: WAIT (след. проверка через ${res.nextCheckMinutes} мин.)`;
        }
        showToast(summary.split('\n')[0]);
      } else {
        summary = `Ошибка: ${res.error || 'не удалось выполнить пульс'}`;
        showToast(summary);
      }
      await loadHeartbeatStatus();
      heartbeatStatusBox.textContent = `${summary}\n\n${heartbeatStatusBox.textContent}`;
      heartbeatStatusBox.classList.remove('hidden', 'ok', 'err');
      heartbeatStatusBox.classList.add(res.ok ? 'ok' : 'err');
      await onDataChanged();
    } catch (err) {
      showToast(err.message);
      setInfoBox(heartbeatStatusBox, err.message, 'err');
    } finally {
      triggerHeartbeatBtn.disabled = false;
      triggerHeartbeatSendBtn.disabled = false;
    }
  }

  triggerHeartbeatBtn.addEventListener('click', () => runHeartbeatTest(false));
  triggerHeartbeatSendBtn.addEventListener('click', () => runHeartbeatTest(true));

  // Notifications events
  notifForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings({ notifications: collectNotificationsForm() });
      setInfoBox(notifStatusBox, 'Настройки уведомлений сохранены.', 'ok');
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  pushSubscribeBtn.addEventListener('click', async () => {
    try {
      await subscribeDevicePush();
      setInfoBox(notifStatusBox, 'Устройство успешно подписано на Web Push.', 'ok');
      await refreshPushHint();
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  pushUnsubscribeBtn.addEventListener('click', async () => {
    try {
      const removed = await unsubscribeDevicePush();
      setInfoBox(
        notifStatusBox,
        removed ? 'Подписка на этом устройстве отключена.' : 'Активной подписки не было.',
        'ok'
      );
      await refreshPushHint();
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  function formatTestResult(res) {
    const lines = [];
    for (const [key, val] of Object.entries(res.results || {})) {
      if (val.ok) {
        const extra = key === 'webPush' ? ` (отправлено: ${val.sent}/${val.total})` : '';
        lines.push(`• ${key}: OK${extra}`);
      } else {
        lines.push(`• ${key}: ошибка — ${val.error || val.errors?.join(', ') || 'неизвестно'}`);
      }
    }
    const allOk = Object.values(res.results || {}).every((v) => v.ok);
    setInfoBox(notifStatusBox, lines.join('\n') || 'Нет активных каналов', allOk ? 'ok' : 'err');
  }

  pushTestBtn.addEventListener('click', async () => {
    try {
      formatTestResult(await api.testPush('webPush', collectNotificationsForm()));
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  ntfyTestBtn.addEventListener('click', async () => {
    try {
      formatTestResult(await api.testPush('ntfy', collectNotificationsForm()));
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  telegramTestBtn.addEventListener('click', async () => {
    try {
      formatTestResult(await api.testPush('telegram', collectNotificationsForm()));
    } catch (err) {
      setInfoBox(notifStatusBox, err.message, 'err');
    }
  });

  // Character.AI Import
  function renderImportJob(job) {
    if (!job) return;
    caiImportProgressBox.classList.remove('hidden');

    const total = job.totalBlocks || 0;
    const done = job.processedBlocks || 0;
    const pct = total === 0 ? 100 : Math.min(100, Math.round((done / total) * 100));
    caiProgressBarFill.style.width = `${pct}%`;

    if (job.status === 'running') {
      caiProgressText.textContent = `Обработано блоков памяти: ${done} / ${total} (${pct}%)`;
      setInfoBox(
        caiProgressDetails,
        `В чат добавлено последних сообщений: ${job.liveMessagesImported}. ` +
          `Выжимок создано: ${job.summariesCreated}, фактов добавлено: ${job.factsAdded}.`
      );
    } else {
      const statusLabel =
        job.status === 'completed'
          ? 'Импорт завершён!'
          : job.status === 'completed_with_errors'
            ? 'Импорт завершён с предупреждениями'
            : 'Импорт завершился с ошибкой';
      caiProgressText.textContent =
        total > 0 ? `${statusLabel} Обработано блоков памяти: ${done} / ${total}` : statusLabel;

      const lines = [
        `Персонаж: ${job.characterName}`,
        `Сообщений в файле: ${job.totalRawMessages} (валидных: ${job.validMessages}, отфильтровано: ${job.filteredMessages})`,
        `В активный чат загружено последних: ${job.liveMessagesImported}`,
        `Создано выжимок (FTS5): ${job.summariesCreated} | Факты: +${job.factsAdded} / ~${job.factsUpdated} / -${job.factsRemoved}`,
      ];
      if (job.errors?.length) {
        lines.push('', 'Ошибки:', ...job.errors.slice(0, 5));
      }
      setInfoBox(
        caiProgressDetails,
        lines.join('\n'),
        job.status === 'failed' ? 'err' : 'ok'
      );

      clearInterval(importPollTimer);
      importPollTimer = null;
      caiImportStartBtn.disabled = false;
    }
  }

  function startJobPolling(jobId) {
    clearInterval(importPollTimer);
    importPollTimer = setInterval(async () => {
      try {
        const res = await api.getCaiImportStatus(jobId);
        if (res.job) {
          renderImportJob(res.job);
        }
      } catch {
        // ignore transient polling error
      }
    }, 1500);
  }

  function updateCaiAvatarPreview() {
    const src = caiCustomAvatarUrl || caiDraftPayload?.character?.avatar || '';
    renderAvatar(caiAvatarPreview, {
      name: caiOverrideName.value || caiDraftPayload?.character?.name || '?',
      avatarColor: '#5288c1',
      avatarUrl: src,
    });
  }

  caiFileInput.addEventListener('change', async () => {
    const file = caiFileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (!Array.isArray(json.messages)) {
        throw new Error('В выбранном JSON отсутствует массив messages');
      }
      caiDraftPayload = json;
      caiCustomAvatarUrl = '';
      const charNameVal = json.character?.name || 'Персонаж';
      const userNameVal = json.persona?.name || '';
      const totalMsgs = json.messages.length;
      const earlier = Math.max(0, totalMsgs - 20);
      const blocksEst = Math.ceil(earlier / 20);

      caiPreviewTitle.textContent = charNameVal + (userNameVal ? ` ↔ ${userNameVal}` : '');
      caiPreviewStats.textContent =
        `Сообщений: ${totalMsgs} (в чат: до 20, в блоки памяти: ~${earlier}, блоков: ${blocksEst})`;
      caiOverrideName.value = charNameVal;
      caiOverrideUserName.value = userNameVal;
      updateCaiAvatarPreview();
      caiPreviewCard.classList.remove('hidden');
      caiImportProgressBox.classList.add('hidden');
    } catch (err) {
      caiDraftPayload = null;
      caiPreviewCard.classList.add('hidden');
      setInfoBox(dataStatusBox, `Ошибка чтения JSON: ${err.message}`, 'err');
    } finally {
      caiFileInput.value = '';
    }
  });

  caiCustomAvatarInput.addEventListener('change', async () => {
    const file = caiCustomAvatarInput.files?.[0];
    if (!file) return;
    try {
      caiCustomAvatarUrl = await resizeImageToDataUrl(file, 160);
      updateCaiAvatarPreview();
    } catch (err) {
      showToast(err.message);
    } finally {
      caiCustomAvatarInput.value = '';
    }
  });

  caiResetAvatarBtn.addEventListener('click', () => {
    caiCustomAvatarUrl = '';
    updateCaiAvatarPreview();
  });

  caiOverrideName.addEventListener('input', updateCaiAvatarPreview);

  caiImportStartBtn.addEventListener('click', async () => {
    if (!caiDraftPayload) return;
    const targetCharacterId =
      caiTargetMode.value === 'current' ? getActiveCharacterId() : null;
    if (caiTargetMode.value === 'current' && !targetCharacterId) {
      showToast('Нет активного чата для импорта');
      return;
    }

    caiImportStartBtn.disabled = true;
    caiImportProgressBox.classList.remove('hidden');
    caiProgressText.textContent = 'Загрузка JSON и сохранение последних 20 сообщений...';
    caiProgressBarFill.style.width = '5%';

    try {
      const res = await api.importCharacterAi({
        data: caiDraftPayload,
        targetCharacterId,
        overrideName: caiOverrideName.value.trim(),
        overrideUserName: caiOverrideUserName.value.trim(),
        overrideAvatarUrl: caiCustomAvatarUrl,
      });
      activeImportJobId = res.job.id;
      renderImportJob(res.job);
      await loadCharactersList(res.character.id);
      await onDataChanged(res.character.id);
      if (res.job.status === 'running') {
        startJobPolling(res.job.id);
      }
    } catch (err) {
      caiProgressText.textContent = 'Ошибка импорта';
      setInfoBox(caiProgressDetails, err.message, 'err');
      caiImportStartBtn.disabled = false;
    }
  });

  // Export / Import
  exportCurrentBtn.addEventListener('click', () => {
    const id = getActiveCharacterId();
    if (!id) return;
    window.location.href = `/api/export?characterId=${encodeURIComponent(id)}`;
  });

  exportAllBtn.addEventListener('click', () => {
    window.location.href = '/api/export';
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await api.importData(json);
      setInfoBox(
        dataStatusBox,
        `Импортировано персонажей: ${res.imported.characters}, сообщений: ${res.imported.messages}.`,
        'ok'
      );
      await loadCharactersList();
      await onDataChanged();
    } catch (err) {
      setInfoBox(dataStatusBox, `Ошибка импорта: ${err.message}`, 'err');
    } finally {
      importFileInput.value = '';
    }
  });

  async function open(tab = 'characters', selectCharId = null) {
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    switchTab(tab);
    try {
      await loadSettings();
      await loadCharactersList(selectCharId);
      if (selectCharId === '__NEW__') {
        setTimeout(() => charName.focus(), 60);
      }
      if (tab === 'heartbeat') {
        await loadHeartbeatStatus();
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  function close() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  function handleImportProgress(job) {
    if (!job) return;
    if (!activeImportJobId || job.id === activeImportJobId) {
      activeImportJobId = job.id;
      renderImportJob(job);
    }
  }

  function handleMemoryUpdated() {
    if (!modal.classList.contains('hidden')) {
      const memPanel = document.getElementById('tab-memory');
      if (memPanel?.classList.contains('active')) {
        loadMemory().catch(() => {});
      }
    }
  }

  return { open, close, handleImportProgress, handleMemoryUpdated };
}
