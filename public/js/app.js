import { api } from './api.js';
import { applyTranslations, getLang, setLang, toggleLang, t } from './i18n.js';
import { registerServiceWorker, syncExistingPushSubscription } from './push.js';
import { initRoomModal } from './room.js';
import { initSettingsModal } from './settings.js';
import { applyAppearance, loadCachedAppearance } from './theme.js';

loadCachedAppearance();

const appEl = document.getElementById('app');
const pinOverlay = document.getElementById('pinOverlay');
const pinForm = document.getElementById('pinForm');
const pinInput = document.getElementById('pinInput');
const pinError = document.getElementById('pinError');

const onboardingOverlay = document.getElementById('onboardingOverlay');
const onboardLangBtns = onboardingOverlay ? Array.from(onboardingOverlay.querySelectorAll('.onboard-lang-btn')) : [];
const onboardStarterBtn = document.getElementById('onboardStarterBtn');
const onboardCustomBtn = document.getElementById('onboardCustomBtn');
const onboardingError = document.getElementById('onboardingError');

const chatListEl = document.getElementById('chatList');
const chatHeaderAvatar = document.getElementById('chatHeaderAvatar');
const chatHeaderName = document.getElementById('chatHeaderName');
const chatHeaderStatus = document.getElementById('chatHeaderStatus');

const backToListBtn = document.getElementById('backToListBtn');
const langToggleBtn = document.getElementById('langToggleBtn');
const openNewChatBtn = document.getElementById('openNewChatBtn');
const openSettingsSidebarBtn = document.getElementById('openSettingsSidebarBtn');
const openRoomBtn = document.getElementById('openRoomBtn');
const chatMenuBtn = document.getElementById('chatMenuBtn');
const chatMenuDropdown = document.getElementById('chatMenuDropdown');
const menuSettingsBtn = document.getElementById('menuSettingsBtn');
const menuClearChatBtn = document.getElementById('menuClearChatBtn');
const menuLogoutBtn = document.getElementById('menuLogoutBtn');

const messagesContainer = document.getElementById('messagesContainer');
const messagesListEl = document.getElementById('messagesList');
const typingBubble = document.getElementById('typingBubble');
const memorySummarizingBanner = document.getElementById('memorySummarizingBanner');

const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');
const attachImageBtn = document.getElementById('attachImageBtn');
const imageFileInput = document.getElementById('imageFileInput');
const imagePreviewBar = document.getElementById('imagePreviewBar');
const imagePreviewThumb = document.getElementById('imagePreviewThumb');
const clearImageBtn = document.getElementById('clearImageBtn');
const imageLightbox = document.getElementById('imageLightbox');
const lightboxImg = document.getElementById('lightboxImg');
const closeLightboxBtn = document.getElementById('closeLightboxBtn');
const continueBtn = document.getElementById('continueBtn');
const sendBtn = document.getElementById('sendBtn');
const stopBtn = document.getElementById('stopBtn');
const toastEl = document.getElementById('toast');

let pendingImageDataUrl = '';
let isSending = false;
let activeGenerationController = null;

let characters = [];
let activeCharacterId = null;
let messages = [];
let typingMap = new Map();
let summarizingMap = new Map();
let ws = null;
let wsReconnectTimer = null;
let toastTimer = null;
let pinRequired = false;
let msgContextMenu = null;
let contextTargetMsg = null;

function ensureMessageContextMenu() {
  if (msgContextMenu) return msgContextMenu;
  msgContextMenu = document.createElement('div');
  msgContextMenu.id = 'msgContextMenu';
  msgContextMenu.className = 'msg-context-menu hidden';
  msgContextMenu.setAttribute('role', 'menu');

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'dropdown-item';
  copyBtn.textContent = 'Копировать';
  copyBtn.addEventListener('click', async () => {
    const target = contextTargetMsg;
    hideMessageContextMenu();
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target.content);
      showToast('Скопировано', 1600);
    } catch {
      showToast('Не удалось скопировать');
    }
  });

  const branchBtn = document.createElement('button');
  branchBtn.type = 'button';
  branchBtn.className = 'dropdown-item';
  branchBtn.textContent = 'Копия чата отсюда';
  branchBtn.addEventListener('click', async () => {
    const target = contextTargetMsg;
    hideMessageContextMenu();
    if (!target || !activeCharacterId) return;
    try {
      const res = await api.branchChat(activeCharacterId, target.id);
      if (res?.character?.id) {
        await loadCharacters(res.character.id);
        showToast(
          `Создана копия «${res.character.name}» (сообщ.: ${res.copiedMessages}, фактов: ${res.copiedFacts})`,
          3800
        );
      }
    } catch (err) {
      showToast(err.message);
    }
  });

  const delOneBtn = document.createElement('button');
  delOneBtn.type = 'button';
  delOneBtn.className = 'dropdown-item danger';
  delOneBtn.textContent = 'Удалить сообщение';
  delOneBtn.addEventListener('click', async () => {
    const target = contextTargetMsg;
    hideMessageContextMenu();
    if (!target || !activeCharacterId) return;
    try {
      const res = await api.deleteMessage(activeCharacterId, target.id, false);
      applyDeletedMessages(activeCharacterId, res.deletedIds, res.lastMessage);
    } catch (err) {
      showToast(err.message);
    }
  });

  const delFromHereBtn = document.createElement('button');
  delFromHereBtn.type = 'button';
  delFromHereBtn.className = 'dropdown-item danger';
  delFromHereBtn.textContent = 'Удалить это и ниже';
  delFromHereBtn.addEventListener('click', async () => {
    const target = contextTargetMsg;
    hideMessageContextMenu();
    if (!target || !activeCharacterId) return;
    if (!confirm('Удалить это сообщение и все сообщения ниже? Персонаж полностью забудет их.')) return;
    try {
      const res = await api.deleteMessage(activeCharacterId, target.id, true);
      applyDeletedMessages(activeCharacterId, res.deletedIds, res.lastMessage);
    } catch (err) {
      showToast(err.message);
    }
  });

  msgContextMenu.append(copyBtn, branchBtn, delOneBtn, delFromHereBtn);
  document.body.appendChild(msgContextMenu);
  return msgContextMenu;
}

function showMessageContextMenu(msg, clientX, clientY) {
  const menu = ensureMessageContextMenu();
  contextTargetMsg = msg;
  menu.classList.remove('hidden');

  const menuW = 200;
  const menuH = 176;
  const pad = 10;
  const x = Math.max(pad, Math.min(window.innerWidth - menuW - pad, clientX));
  const y = Math.max(pad, Math.min(window.innerHeight - menuH - pad, clientY));
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}

function hideMessageContextMenu() {
  contextTargetMsg = null;
  if (msgContextMenu) {
    msgContextMenu.classList.add('hidden');
  }
}

function renderFormattedMessageText(container, text) {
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

function applyDeletedMessages(characterId, deletedIds, lastMessage) {
  const idSet = new Set((deletedIds || []).map(Number));
  if (characterId === activeCharacterId && idSet.size > 0) {
    messages = messages.filter((m) => !idSet.has(Number(m.id)));
    for (const id of idSet) {
      const el = messagesListEl.querySelector(`[data-msg-id="${id}"]`);
      if (el) el.remove();
    }
    // Remove orphaned date dividers that have no message row before the next divider/end
    const children = Array.from(messagesListEl.children);
    for (let i = 0; i < children.length; i++) {
      if (!children[i].classList.contains('date-divider')) continue;
      const next = children[i + 1];
      if (!next || next.classList.contains('date-divider')) {
        children[i].remove();
      }
    }
  }
  const char = characters.find((c) => c.id === characterId);
  if (char && lastMessage !== undefined) {
    char.lastMessage = lastMessage;
    renderChatList();
  }
}

function showToast(text, durationMs = 3200) {
  clearTimeout(toastTimer);
  toastEl.textContent = text;
  toastEl.classList.remove('hidden');
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, durationMs);
}

function renderAvatar(el, char) {
  el.innerHTML = '';
  el.style.backgroundColor = char?.avatarColor || '#5288c1';
  if (char?.avatarUrl) {
    const img = document.createElement('img');
    img.src = char.avatarUrl;
    img.alt = char.name || '';
    el.appendChild(img);
  } else {
    el.textContent = (char?.name || '?').trim().charAt(0).toUpperCase();
  }
}

function formatTime(ts) {
  return new Intl.DateTimeFormat('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(ts));
}

function formatListTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return formatTime(ts);
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Вчера';
  }
  return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit' }).format(d);
}

function formatDateDivider(ts) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Сегодня';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Вчера';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  }).format(d);
}

function getActiveCharacter() {
  return characters.find((c) => c.id === activeCharacterId) || null;
}

function updateSummarizingBanner() {
  if (!memorySummarizingBanner) return;
  const active = Boolean(activeCharacterId && summarizingMap.get(activeCharacterId));
  memorySummarizingBanner.classList.toggle('hidden', !active);
}

function updateHeaderStatus() {
  const char = getActiveCharacter();
  if (!char) {
    chatHeaderName.textContent = 'Нет чатов';
    chatHeaderStatus.textContent = '';
    chatHeaderStatus.classList.remove('typing');
    renderAvatar(chatHeaderAvatar, { name: '?', avatarColor: '#334354' });
    return;
  }

  chatHeaderName.textContent = char.name;
  renderAvatar(chatHeaderAvatar, char);

  const isTyping = Boolean(typingMap.get(char.id));
  if (isTyping) {
    chatHeaderStatus.textContent = 'печатает...';
    chatHeaderStatus.classList.add('typing');
    typingBubble.classList.remove('hidden');
    scrollToBottomIfNear(true);
  } else {
    chatHeaderStatus.textContent = char.statusText || 'в сети';
    chatHeaderStatus.classList.remove('typing');
    typingBubble.classList.add('hidden');
  }
}

function renderChatList() {
  chatListEl.innerHTML = '';
  if (characters.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'Список чатов пуст. Нажмите «+», чтобы создать контакт.';
    chatListEl.appendChild(empty);
    return;
  }

  for (const c of characters) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chat-item${c.id === activeCharacterId ? ' active' : ''}`;
    btn.addEventListener('click', () => {
      selectCharacter(c.id, true);
    });

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    renderAvatar(avatar, c);

    const body = document.createElement('div');
    body.className = 'chat-item-body';

    const top = document.createElement('div');
    top.className = 'chat-item-top';

    const name = document.createElement('div');
    name.className = 'chat-item-name';
    name.textContent = c.name;

    const time = document.createElement('div');
    time.className = 'chat-item-time';
    time.textContent = c.lastMessage ? formatListTime(c.lastMessage.createdAt) : '';

    top.append(name, time);

    const bottom = document.createElement('div');
    bottom.className = 'chat-item-bottom';

    const preview = document.createElement('div');
    preview.className = 'chat-item-preview';
    if (typingMap.get(c.id)) {
      preview.textContent = 'печатает...';
    } else if (c.lastMessage) {
      const prefix = c.lastMessage.role === 'user' ? 'Вы: ' : '';
      const bodyText = c.lastMessage.content
        ? c.lastMessage.content.replace(/\s+/g, ' ')
        : c.lastMessage.imageUrl
          ? 'Фото'
          : '';
      preview.textContent = prefix + (c.lastMessage.imageUrl && c.lastMessage.content ? `Фото · ${bodyText}` : bodyText);
    } else {
      preview.textContent = 'Нет сообщений';
    }

    bottom.appendChild(preview);

    if (c.unreadCount > 0 && c.id !== activeCharacterId) {
      const badge = document.createElement('span');
      badge.className = 'unread-badge';
      badge.textContent = String(c.unreadCount);
      bottom.appendChild(badge);
    }

    body.append(top, bottom);
    btn.append(avatar, body);
    chatListEl.appendChild(btn);
  }
}

function createMessageElement(msg, isGroupStart) {
  const row = document.createElement('div');
  const isUser = msg.role === 'user';
  row.className = `msg-row ${isUser ? 'outgoing' : 'incoming'}${isGroupStart ? ' group-start' : ''}`;
  row.dataset.msgId = String(msg.id);

  const menuTrigger = document.createElement('button');
  menuTrigger.type = 'button';
  menuTrigger.className = 'msg-menu-trigger';
  menuTrigger.title = 'Действия';
  menuTrigger.setAttribute('aria-label', 'Действия с сообщением');
  menuTrigger.innerHTML =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>';
  menuTrigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = menuTrigger.getBoundingClientRect();
    showMessageContextMenu(msg, rect.left, rect.bottom + 4);
  });

  const bubble = document.createElement('div');
  bubble.className = 'bubble';

  if (msg.imageUrl) {
    const img = document.createElement('img');
    img.src = msg.imageUrl;
    img.alt = 'Фото';
    img.className = `msg-image${msg.content ? '' : ' only-image'}`;
    img.loading = 'lazy';
    img.addEventListener('click', (e) => {
      e.stopPropagation();
      openLightbox(msg.imageUrl);
    });
    bubble.appendChild(img);
  }

  const textSpan = document.createElement('span');
  textSpan.className = 'msg-text';
  if (msg.content) {
    renderFormattedMessageText(textSpan, msg.content);
  }

  const meta = document.createElement('span');
  meta.className = 'msg-time';
  meta.textContent = formatTime(msg.createdAt);

  if (isUser) {
    const checks = document.createElement('span');
    checks.className = 'msg-checks';
    checks.textContent = '✓✓';
    meta.appendChild(checks);
  }

  if (msg.content) {
    bubble.append(textSpan, meta);
  } else {
    bubble.appendChild(meta);
  }
  bubble.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    showMessageContextMenu(msg, e.clientX, e.clientY);
  });
  bubble.addEventListener('click', (e) => {
    if (!window.matchMedia('(pointer: coarse)').matches) return;
    const sel = window.getSelection?.()?.toString();
    if (sel) return;
    e.stopPropagation();
    showMessageContextMenu(msg, e.clientX, e.clientY);
  });

  if (isUser) {
    row.append(menuTrigger, bubble);
  } else {
    row.append(bubble, menuTrigger);
  }
  return row;
}

function renderMessages() {
  messagesListEl.innerHTML = '';
  let lastDayKey = '';
  let lastRole = '';

  for (const msg of messages) {
    const dayKey = new Date(msg.createdAt).toDateString();
    if (dayKey !== lastDayKey) {
      const divider = document.createElement('div');
      divider.className = 'date-divider';
      divider.textContent = formatDateDivider(msg.createdAt);
      messagesListEl.appendChild(divider);
      lastDayKey = dayKey;
      lastRole = '';
    }

    const isGroupStart = msg.role !== lastRole;
    messagesListEl.appendChild(createMessageElement(msg, isGroupStart));
    lastRole = msg.role;
  }

  scrollToBottom(true);
}

function appendMessage(msg) {
  if (messages.some((m) => m.id === msg.id)) return;
  const prev = messages[messages.length - 1];
  const dayKey = new Date(msg.createdAt).toDateString();
  const prevDayKey = prev ? new Date(prev.createdAt).toDateString() : '';

  if (dayKey !== prevDayKey) {
    const divider = document.createElement('div');
    divider.className = 'date-divider';
    divider.textContent = formatDateDivider(msg.createdAt);
    messagesListEl.appendChild(divider);
  }

  const isGroupStart = !prev || dayKey !== prevDayKey || prev.role !== msg.role;
  messages.push(msg);
  messagesListEl.appendChild(createMessageElement(msg, isGroupStart));
  scrollToBottomIfNear(msg.role === 'user');
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  });
}

function scrollToBottomIfNear(force = false) {
  const distance =
    messagesContainer.scrollHeight - messagesContainer.scrollTop - messagesContainer.clientHeight;
  if (force || distance < 160) {
    scrollToBottom();
  }
}

function updateCharacterPreview(characterId, message) {
  const char = characters.find((c) => c.id === characterId);
  if (!char) return;
  char.lastMessage = message;
  if (message.role === 'assistant' && characterId !== activeCharacterId) {
    char.unreadCount = (char.unreadCount || 0) + 1;
  }
  renderChatList();
}

function syncComposerState() {
  const generating = isSending || Boolean(activeCharacterId && typingMap.get(activeCharacterId));
  sendBtn.classList.toggle('hidden', generating);
  stopBtn.classList.toggle('hidden', !generating);
  sendBtn.disabled = generating;
  continueBtn.disabled = generating;
}

async function handleStopGeneration() {
  const charId = activeCharacterId;
  if (activeGenerationController) {
    try {
      activeGenerationController.abort();
    } catch {
      // ignore
    }
    activeGenerationController = null;
  }
  isSending = false;
  if (charId) {
    typingMap.set(charId, false);
    updateHeaderStatus();
    renderChatList();
    api.stopGeneration(charId).catch(() => {});
  }
  syncComposerState();
  messageInput.focus();
}

async function selectCharacter(id, openPaneOnMobile = false) {
  activeCharacterId = id;
  localStorage.setItem('activeChatId', id || '');
  const char = getActiveCharacter();
  if (char) char.unreadCount = 0;

  if (openPaneOnMobile) {
    appEl.classList.remove('view-list');
    appEl.classList.add('view-chat');
  }

  renderChatList();
  updateHeaderStatus();
  updateSummarizingBanner();
  syncComposerState();

  if (!id) {
    messages = [];
    renderMessages();
    return;
  }

  try {
    const res = await api.getMessages(id, true);
    if (activeCharacterId !== id) return;
    messages = res.messages || [];
    if (typeof res.memorySummarizing === 'boolean') {
      summarizingMap.set(id, res.memorySummarizing);
      updateSummarizingBanner();
    }
    renderMessages();
    api.getSettings(id).then((s) => {
      if (activeCharacterId === id && s?.appearance) {
        applyAppearance(s.appearance, { saveCache: false });
      }
    }).catch(() => {});
  } catch (err) {
    if (err.status === 401) {
      showPinOverlay();
      return;
    }
    showToast(err.message);
  }
}

async function loadCharacters(preferredId = null) {
  const res = await api.listCharacters();
  characters = res.characters || [];

  const urlChat = new URLSearchParams(location.search).get('chat');
  const saved = localStorage.getItem('activeChatId');
  const candidate = preferredId || urlChat || activeCharacterId || saved;
  const target = characters.find((c) => c.id === candidate) || characters[0] || null;

  if (urlChat) {
    history.replaceState(null, '', '/');
  }

  await selectCharacter(target ? target.id : null, false);
}

async function syncCurrentChat() {
  if (!activeCharacterId) return;
  try {
    const res = await api.getMessages(activeCharacterId, true);
    messages = res.messages || [];
    if (typeof res.memorySummarizing === 'boolean') {
      summarizingMap.set(activeCharacterId, res.memorySummarizing);
      updateSummarizingBanner();
    }
    renderMessages();
  } catch {
    // silent retry later
  }
}

function connectWebSocket() {
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  clearTimeout(wsReconnectTimer);

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  ws = new WebSocket(`${proto}//${location.host}/ws`);

  ws.addEventListener('open', () => {
    syncCurrentChat();
  });

  ws.addEventListener('message', (event) => {
    let payload = null;
    try {
      payload = JSON.parse(event.data);
    } catch {
      return;
    }

    if (payload.type === 'typing') {
      typingMap.set(payload.characterId, Boolean(payload.isTyping));
      if (payload.characterId === activeCharacterId) {
        updateHeaderStatus();
        syncComposerState();
      }
      renderChatList();
    } else if (payload.type === 'new_message') {
      const msg = payload.message;
      updateCharacterPreview(payload.characterId, msg);
      if (payload.characterId === activeCharacterId) {
        appendMessage(msg);
      }
    } else if (payload.type === 'messages_deleted') {
      applyDeletedMessages(payload.characterId, payload.deletedIds, payload.lastMessage);
    } else if (payload.type === 'chat_cleared') {
      if (payload.characterId === activeCharacterId) {
        messages = [];
        renderMessages();
      }
      const char = characters.find((c) => c.id === payload.characterId);
      if (char) {
        char.lastMessage = null;
        char.unreadCount = 0;
        renderChatList();
      }
    } else if (payload.type === 'characters_updated') {
      loadCharacters().catch(() => {});
    } else if (payload.type === 'import_progress') {
      settings.handleImportProgress(payload.job);
    } else if (payload.type === 'memory_updated') {
      settings.handleMemoryUpdated();
    } else if (payload.type === 'memory_summarizing') {
      if (payload.characterId) {
        summarizingMap.set(payload.characterId, Boolean(payload.inFlight));
        if (payload.characterId === activeCharacterId) {
          updateSummarizingBanner();
        }
      }
    } else if (payload.type === 'settings_updated' && payload.appearance) {
      if (!payload.characterId || payload.characterId === activeCharacterId) {
        applyAppearance(payload.appearance, { saveCache: !payload.characterId });
      }
    } else if (payload.type === 'room_updated') {
      roomModal.handleRoomUpdated(payload.characterId, payload.roomState);
    }
  });

  ws.addEventListener('close', () => {
    ws = null;
    wsReconnectTimer = setTimeout(connectWebSocket, 3000);
  });

  ws.addEventListener('error', () => {
    try {
      ws.close();
    } catch {
      // ignore
    }
  });
}

function showPinOverlay() {
  pinOverlay.classList.remove('hidden');
  pinOverlay.setAttribute('aria-hidden', 'false');
  pinInput.focus();
}

function hidePinOverlay() {
  pinOverlay.classList.add('hidden');
  pinOverlay.setAttribute('aria-hidden', 'true');
  pinError.classList.add('hidden');
  pinInput.value = '';
}

function autoResizeInput() {
  messageInput.style.height = 'auto';
  const next = Math.min(messageInput.scrollHeight, 140);
  messageInput.style.height = `${Math.max(40, next)}px`;
}

function compressChatImage(file, maxSide = 1024, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Не удалось обработать фото'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

function setPendingImage(dataUrl) {
  pendingImageDataUrl = dataUrl || '';
  if (pendingImageDataUrl) {
    imagePreviewThumb.src = pendingImageDataUrl;
    imagePreviewBar.classList.remove('hidden');
  } else {
    imagePreviewThumb.src = '';
    imagePreviewBar.classList.add('hidden');
  }
}

function openLightbox(src) {
  if (!src) return;
  lightboxImg.src = src;
  imageLightbox.classList.remove('hidden');
  imageLightbox.setAttribute('aria-hidden', 'false');
}

function closeLightbox() {
  imageLightbox.classList.add('hidden');
  imageLightbox.setAttribute('aria-hidden', 'true');
  lightboxImg.src = '';
}

async function handleSendMessage(e) {
  if (e) e.preventDefault();
  if (!activeCharacterId || isSending) return;
  const text = messageInput.value.trim();
  const imgToSend = pendingImageDataUrl;
  if (!text && !imgToSend) return;

  messageInput.value = '';
  setPendingImage('');
  autoResizeInput();
  const controller = new AbortController();
  activeGenerationController = controller;
  isSending = true;
  syncComposerState();

  try {
    const res = await api.sendMessage(activeCharacterId, text, imgToSend, { signal: controller.signal });
    if (res.userMessage) {
      appendMessage(res.userMessage);
      updateCharacterPreview(activeCharacterId, res.userMessage);
    }
    if (res.assistantMessage) {
      appendMessage(res.assistantMessage);
      updateCharacterPreview(activeCharacterId, res.assistantMessage);
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      // Stopped intentionally by user
    } else if (err.status === 401) {
      showPinOverlay();
    } else {
      showToast(err.message);
    }
  } finally {
    if (activeGenerationController === controller) {
      activeGenerationController = null;
    }
    isSending = false;
    syncComposerState();
    messageInput.focus();
  }
}

async function handleContinueChat() {
  if (!activeCharacterId || continueBtn.disabled || isSending) return;
  const controller = new AbortController();
  activeGenerationController = controller;
  isSending = true;
  syncComposerState();

  try {
    const res = await api.continueChat(activeCharacterId, { signal: controller.signal });
    if (res.assistantMessage) {
      appendMessage(res.assistantMessage);
      updateCharacterPreview(activeCharacterId, res.assistantMessage);
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      // Stopped intentionally by user
    } else if (err.status === 401) {
      showPinOverlay();
    } else {
      showToast(err.message);
    }
  } finally {
    if (activeGenerationController === controller) {
      activeGenerationController = null;
    }
    isSending = false;
    syncComposerState();
  }
}

const settings = initSettingsModal({
  getActiveCharacterId: () => activeCharacterId,
  onDataChanged: async (preferredId = null) => {
    await loadCharacters(preferredId);
  },
  showToast,
});

const roomModal = initRoomModal({
  getActiveCharacter,
  showToast,
});

// UI bindings
openRoomBtn.addEventListener('click', () => roomModal.open());
messageForm.addEventListener('submit', handleSendMessage);
continueBtn.addEventListener('click', handleContinueChat);
stopBtn.addEventListener('click', handleStopGeneration);
attachImageBtn.addEventListener('click', () => imageFileInput.click());
imageFileInput.addEventListener('change', async () => {
  const file = imageFileInput.files?.[0];
  imageFileInput.value = '';
  if (!file) return;
  try {
    const compressed = await compressChatImage(file, 1024, 0.85);
    setPendingImage(compressed);
  } catch (err) {
    showToast(err.message);
  }
});
clearImageBtn.addEventListener('click', () => setPendingImage(''));
imageLightbox.addEventListener('click', closeLightbox);
closeLightboxBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  closeLightbox();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !imageLightbox.classList.contains('hidden')) {
    closeLightbox();
  }
});
messageInput.addEventListener('paste', async (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type?.startsWith('image/')) {
      e.preventDefault();
      const file = item.getAsFile();
      if (file) {
        try {
          setPendingImage(await compressChatImage(file, 1024, 0.85));
        } catch (err) {
          showToast(err.message);
        }
      }
      break;
    }
  }
});
messageInput.addEventListener('input', autoResizeInput);
messageInput.addEventListener('keydown', (e) => {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (e.key === 'Enter' && !e.shiftKey && !isTouch) {
    e.preventDefault();
    handleSendMessage();
  }
});

backToListBtn.addEventListener('click', () => {
  appEl.classList.remove('view-chat');
  appEl.classList.add('view-list');
});

openNewChatBtn.addEventListener('click', () => {
  settings.open('characters', '__NEW__');
});

if (langToggleBtn) {
  langToggleBtn.addEventListener('click', () => {
    toggleLang();
    renderChatList();
    api.updateSettings({ uiLanguage: getLang() }).catch(() => {});
  });
}

openSettingsSidebarBtn.addEventListener('click', () => {
  settings.open('characters');
});

chatMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  chatMenuDropdown.classList.toggle('hidden');
});

document.addEventListener('click', () => {
  chatMenuDropdown.classList.add('hidden');
  hideMessageContextMenu();
});
messagesContainer.addEventListener('scroll', hideMessageContextMenu);

menuSettingsBtn.addEventListener('click', () => {
  chatMenuDropdown.classList.add('hidden');
  settings.open('characters');
});

menuClearChatBtn.addEventListener('click', async () => {
  chatMenuDropdown.classList.add('hidden');
  if (!activeCharacterId) return;
  const char = getActiveCharacter();
  if (!confirm(`Очистить всю переписку с «${char?.name || 'контактом'}»?`)) return;
  try {
    await api.clearMessages(activeCharacterId);
    messages = [];
    renderMessages();
    if (char) {
      char.lastMessage = null;
      char.unreadCount = 0;
      renderChatList();
    }
  } catch (err) {
    showToast(err.message);
  }
});

menuLogoutBtn.addEventListener('click', async () => {
  chatMenuDropdown.classList.add('hidden');
  await api.logout();
  if (ws) {
    ws.close();
    ws = null;
  }
  showPinOverlay();
});

pinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  pinError.classList.add('hidden');
  try {
    await api.login(pinInput.value);
    hidePinOverlay();
    await bootAuthenticated();
  } catch (err) {
    pinError.textContent = err.message;
    pinError.classList.remove('hidden');
    pinInput.select();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && pinOverlay.classList.contains('hidden')) {
    syncCurrentChat();
    if (!ws) connectWebSocket();
  }
});

let selectedOnboardLang = getLang();

function updateOnboardLangSelection(lang) {
  selectedOnboardLang = lang === 'ru' ? 'ru' : 'en';
  for (const btn of onboardLangBtns) {
    btn.classList.toggle('active', btn.dataset.onboardLang === selectedOnboardLang);
  }
  setLang(selectedOnboardLang);
}

for (const btn of onboardLangBtns) {
  btn.addEventListener('click', () => {
    updateOnboardLangSelection(btn.dataset.onboardLang);
  });
}

async function finishOnboarding(mode) {
  if (!onboardingOverlay) return;
  if (onboardStarterBtn) onboardStarterBtn.disabled = true;
  if (onboardCustomBtn) onboardCustomBtn.disabled = true;
  if (onboardingError) onboardingError.classList.add('hidden');
  try {
    setLang(selectedOnboardLang);
    await api.completeOnboarding(selectedOnboardLang, mode);
    onboardingOverlay.classList.add('hidden');
    onboardingOverlay.setAttribute('aria-hidden', 'true');
    await loadCharacters();
    connectWebSocket();
    syncExistingPushSubscription();
    if (mode === 'custom') {
      settings.open('characters', '__NEW__');
    }
  } catch (err) {
    if (onboardingError) {
      onboardingError.textContent = err.message;
      onboardingError.classList.remove('hidden');
    }
  } finally {
    if (onboardStarterBtn) onboardStarterBtn.disabled = false;
    if (onboardCustomBtn) onboardCustomBtn.disabled = false;
  }
}

if (onboardStarterBtn) {
  onboardStarterBtn.addEventListener('click', () => finishOnboarding('starter'));
}
if (onboardCustomBtn) {
  onboardCustomBtn.addEventListener('click', () => finishOnboarding('custom'));
}

async function bootAuthenticated() {
  menuLogoutBtn.classList.toggle('hidden', !pinRequired);
  api.getSettings().then((s) => {
    if (s.appearance) applyAppearance(s.appearance, { saveCache: true });
  }).catch(() => {});

  try {
    const ob = await api.onboardingStatus();
    if (ob?.needsOnboarding && onboardingOverlay) {
      updateOnboardLangSelection(ob.language || getLang());
      onboardingOverlay.classList.remove('hidden');
      onboardingOverlay.setAttribute('aria-hidden', 'false');
      return;
    }
    if (ob?.language && !localStorage.getItem('appLang')) {
      setLang(ob.language);
    }
  } catch {
    // fallback cleanly if onboarding endpoint unavailable
  }

  await loadCharacters();
  connectWebSocket();
  syncExistingPushSubscription();
}

function initMobileViewportFix() {
  const vv = window.visualViewport;
  let baseHeight = vv ? Math.round(vv.height) : window.innerHeight;
  let rafId = null;

  const isTextInputFocused = () => {
    const el = document.activeElement;
    if (!el) return false;
    return el.matches('textarea, input[type="text"], input[type="search"], input[type="password"], input[type="url"], input[type="number"]');
  };

  const applyViewport = () => {
    rafId = null;
    const vh = vv ? Math.round(vv.height) : window.innerHeight;
    if (vh > baseHeight) baseHeight = vh;
    document.documentElement.style.setProperty('--app-height', `${vh}px`);

    const kbOpen =
      baseHeight - vh > 100 ||
      (isTextInputFocused() && window.matchMedia('(pointer: coarse)').matches);
    document.documentElement.classList.toggle('keyboard-open', kbOpen);

    if (kbOpen && document.activeElement === messageInput) {
      window.scrollTo(0, 0);
      scrollToBottomIfNear(true);
    }
  };

  const scheduleUpdate = () => {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(applyViewport);
  };

  if (vv) {
    vv.addEventListener('resize', scheduleUpdate);
    vv.addEventListener('scroll', scheduleUpdate);
  }
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('orientationchange', () => {
    baseHeight = 0;
    setTimeout(applyViewport, 120);
  });
  document.addEventListener('focusin', () => setTimeout(applyViewport, 60));
  document.addEventListener('focusout', () => setTimeout(applyViewport, 120));
  applyViewport();
}

async function init() {
  applyTranslations();
  initMobileViewportFix();
  registerServiceWorker();
  try {
    const auth = await api.authStatus();
    pinRequired = Boolean(auth.pinRequired);
    if (auth.pinRequired && !auth.authenticated) {
      showPinOverlay();
      return;
    }
    await bootAuthenticated();
  } catch (err) {
    showToast(err.message);
  }
}

init();
