import { api } from './api.js';
import { t } from './i18n.js';

const ADV_DEFAULTS = {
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
  injectTemporalContext: true,
  injectRoomContext: true,
  visionMaxImages: 2,
  pureMessengerRuleOverride: '',
  roleplayActionRuleOverride: '',
  shortLengthDirectiveOverride: '',
  longLengthDirectiveOverride: '',
};

export function createAdvancedSettingsController({ getActiveCharacterId, collectBaseLlm, showToast, onSaved }) {
  const modal = document.getElementById('advancedSettingsModal');
  if (!modal) return { open: () => {}, close: () => {} };

  const closeBtn = document.getElementById('closeAdvancedSettingsBtn');
  const cancelBtn = document.getElementById('cancelAdvancedSettingsBtn');
  const resetBtn = document.getElementById('resetAdvancedSettingsBtn');
  const saveBtn = document.getElementById('saveAdvancedSettingsBtn');
  const statusBox = document.getElementById('advStatusBox');
  const tabBtns = modal.querySelectorAll('.adv-tab-btn');
  const tabPanels = modal.querySelectorAll('.adv-tab-panel');

  const el = (id) => document.getElementById(id);
  const fields = {
    topP: el('advTopP'),
    topK: el('advTopK'),
    typicalP: el('advTypicalP'),
    tfsZ: el('advTfsZ'),
    repeatLastN: el('advRepeatLastN'),
    presencePenalty: el('advPresencePenalty'),
    frequencyPenalty: el('advFrequencyPenalty'),
    dryMultiplier: el('advDryMultiplier'),
    dryBase: el('advDryBase'),
    dryAllowedLength: el('advDryAllowedLength'),
    drySequenceBreakers: el('advDrySequenceBreakers'),
    mirostatMode: el('advMirostatMode'),
    mirostatTau: el('advMirostatTau'),
    mirostatEta: el('advMirostatEta'),
    seed: el('advSeed'),
    stopStrings: el('advStopStrings'),
    shortMaxTokens: el('advShortMaxTokens'),
    longMaxTokens: el('advLongMaxTokens'),
    compactHistoryMaxChars: el('advCompactHistoryMaxChars'),
    stripEmojis: el('advStripEmojis'),
    smoothChoppyPeriods: el('advSmoothChoppyPeriods'),
    ellipsisMaxCount: el('advEllipsisMaxCount'),
    calmExclamationLimit: el('advCalmExclamationLimit'),
    antiQuestionStreak: el('advAntiQuestionStreak'),
    autoStyleRewrite: el('advAutoStyleRewrite'),
    rewriteTemperature: el('advRewriteTemperature'),
    repetitionNgramSize: el('advRepetitionNgramSize'),
    injectTemporalContext: el('advInjectTemporalContext'),
    injectRoomContext: el('advInjectRoomContext'),
    visionMaxImages: el('advVisionMaxImages'),
    pureMessengerRuleOverride: el('advPureOverride'),
    roleplayActionRuleOverride: el('advActionOverride'),
    shortLengthDirectiveOverride: el('advShortDirOverride'),
    longLengthDirectiveOverride: el('advLongDirOverride'),
  };

  function setStatus(msg, cls = '') {
    if (!statusBox) return;
    if (!msg) {
      statusBox.classList.add('hidden');
      return;
    }
    statusBox.textContent = msg;
    statusBox.className = `info-box ${cls}`.trim();
  }

  function fillForm(llmCfg = {}) {
    const merged = { ...ADV_DEFAULTS, ...llmCfg };
    for (const [key, input] of Object.entries(fields)) {
      if (!input) continue;
      if (input.type === 'checkbox') {
        input.checked = Boolean(merged[key]);
      } else {
        input.value = merged[key] ?? '';
      }
    }
  }

  function collectForm() {
    const out = {};
    for (const [key, input] of Object.entries(fields)) {
      if (!input) continue;
      if (input.type === 'checkbox') {
        out[key] = input.checked;
      } else if (input.type === 'number' || input.tagName === 'SELECT') {
        out[key] = Number(input.value);
      } else {
        out[key] = String(input.value ?? '');
      }
    }
    return out;
  }

  function switchTab(tabName) {
    for (const btn of tabBtns) {
      btn.classList.toggle('active', btn.dataset.advTab === tabName);
    }
    for (const panel of tabPanels) {
      panel.classList.toggle('active', panel.id === `adv-tab-${tabName}`);
    }
  }

  for (const btn of tabBtns) {
    btn.addEventListener('click', () => switchTab(btn.dataset.advTab));
  }

  function close() {
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function open() {
    setStatus('');
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    switchTab('sampling');
    try {
      const s = await api.getSettings(getActiveCharacterId());
      fillForm(s.llm || {});
    } catch (err) {
      setStatus(err.message, 'err');
    }
  }

  if (closeBtn) closeBtn.addEventListener('click', close);
  if (cancelBtn) cancelBtn.addEventListener('click', close);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      fillForm(ADV_DEFAULTS);
      setStatus(t('common.reset'), 'ok');
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      try {
        const baseLlm = typeof collectBaseLlm === 'function' ? collectBaseLlm() : {};
        const advLlm = collectForm();
        await api.updateSettings({ llm: { ...baseLlm, ...advLlm } }, getActiveCharacterId());
        setStatus(t('adv.savedToast'), 'ok');
        if (typeof showToast === 'function') showToast(t('adv.savedToast'));
        if (typeof onSaved === 'function') await onSaved();
        setTimeout(() => close(), 400);
      } catch (err) {
        setStatus(err.message, 'err');
      } finally {
        saveBtn.disabled = false;
      }
    });
  }

  return { open, close };
}
