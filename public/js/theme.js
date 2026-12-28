export const DEFAULT_APPEARANCE = {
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
};

export const THEME_PRESETS = {
  telegram_dark: {
    label: 'Telegram Dark',
    bgMain: '#0e1621',
    bgPanel: '#17212b',
    bgOutgoing: '#2b5278',
    bgIncoming: '#182533',
    textColor: '#f5f5f5',
    actionColor: '#c8dcf0',
    accentColor: '#5288c1',
  },
  oled_black: {
    label: 'OLED Чёрный',
    bgMain: '#050507',
    bgPanel: '#101216',
    bgOutgoing: '#233b57',
    bgIncoming: '#15181f',
    textColor: '#f2f4f7',
    actionColor: '#b7c8db',
    accentColor: '#4c8ed9',
  },
  warm_night: {
    label: 'Тёплая ночь',
    bgMain: '#181414',
    bgPanel: '#221d1c',
    bgOutgoing: '#5a3d46',
    bgIncoming: '#2b2525',
    textColor: '#f7ecec',
    actionColor: '#dfbfc8',
    accentColor: '#d07a93',
  },
  deep_indigo: {
    label: 'Индиго',
    bgMain: '#10101e',
    bgPanel: '#18182b',
    bgOutgoing: '#3c3a78',
    bgIncoming: '#20203a',
    textColor: '#f2f2fa',
    actionColor: '#c7c5f0',
    accentColor: '#7a75e6',
  },
};

const FONT_STACKS = {
  system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  rounded: '"Nunito", "Comfortaa", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  serif: 'Georgia, "Times New Roman", "Cambria", serif',
  mono: '"Cascadia Mono", "Consolas", "Courier New", monospace',
};

const STORAGE_KEY = 'chat_appearance_v1';

export function applyAppearance(input = {}, { saveCache = true } = {}) {
  const a = { ...DEFAULT_APPEARANCE, ...input };
  const root = document.documentElement;

  root.style.setProperty('--bg-main', a.bgMain);
  root.style.setProperty('--bg-panel', a.bgPanel);
  root.style.setProperty('--bg-outgoing', a.bgOutgoing);
  root.style.setProperty('--bg-incoming', a.bgIncoming);
  root.style.setProperty('--bg-active-chat', a.bgOutgoing);
  root.style.setProperty('--text', a.textColor);
  root.style.setProperty('--action-color', a.actionColor);
  root.style.setProperty('--accent', a.accentColor);
  root.style.setProperty('--accent-hover', a.accentColor);
  root.style.setProperty('--msg-font-size', `${a.fontSize}px`);
  root.style.setProperty('--msg-line-height', String(a.lineHeight));
  root.style.setProperty('--msg-gap', `${a.messageGap}px`);
  root.style.setProperty('--msg-group-gap', `${a.groupGap}px`);
  root.style.setProperty('--bubble-py', `${a.bubblePaddingY}px`);
  root.style.setProperty('--bubble-px', `${a.bubblePaddingX}px`);
  root.style.setProperty('--bubble-radius', `${a.bubbleRadius}px`);
  root.style.setProperty('--bubble-max-width', `${a.bubbleMaxWidth}%`);
  root.style.setProperty('--font', FONT_STACKS[a.fontFamily] || FONT_STACKS.system);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', a.bgPanel);
  }

  const msgContainer = document.getElementById('messagesContainer');
  if (msgContainer) {
    msgContainer.classList.remove('pattern-dots', 'pattern-grid', 'pattern-none');
    msgContainer.classList.add(`pattern-${a.bgPattern || 'dots'}`);
  }

  if (saveCache) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(a));
    } catch {
      // ignore storage errors
    }
  }

  return a;
}

export function loadCachedAppearance() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return applyAppearance(JSON.parse(raw), { saveCache: false });
    }
  } catch {
    // ignore corrupt cache
  }
  return applyAppearance(DEFAULT_APPEARANCE, { saveCache: false });
}
