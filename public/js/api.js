async function request(url, options = {}) {
  const opts = {
    credentials: 'same-origin',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
    ...options,
  };

  if (opts.body && typeof opts.body !== 'string') {
    opts.body = JSON.stringify(opts.body);
  }

  const res = await fetch(url, opts);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const err = new Error(
      (typeof data === 'object' && data?.error) || `Ошибка запроса (HTTP ${res.status})`
    );
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  authStatus: () => request('/api/auth/status'),
  login: (pin) => request('/api/auth/login', { method: 'POST', body: { pin } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  onboardingStatus: () => request('/api/onboarding/status'),
  completeOnboarding: (language, mode = 'starter') =>
    request('/api/onboarding/complete', {
      method: 'POST',
      body: { language, mode },
    }),

  listCharacters: () => request('/api/characters'),
  createCharacter: (payload) => request('/api/characters', { method: 'POST', body: payload }),
  updateCharacter: (id, payload) =>
    request(`/api/characters/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  deleteCharacter: (id) =>
    request(`/api/characters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getRoom: (characterId) =>
    request(`/api/characters/${encodeURIComponent(characterId)}/room`),
  saveRoom: (characterId, roomState) =>
    request(`/api/characters/${encodeURIComponent(characterId)}/room`, {
      method: 'PUT',
      body: { roomState },
    }),

  uploadRoomAsset: (characterId, dataUrl, kind = 'item') =>
    request(`/api/characters/${encodeURIComponent(characterId)}/room/upload`, {
      method: 'POST',
      body: { dataUrl, kind },
    }),

  deleteRoomAsset: (characterId, url) =>
    request(`/api/characters/${encodeURIComponent(characterId)}/room/upload`, {
      method: 'DELETE',
      body: { url },
    }),
  reactToRoom: (characterId, changes = [], options = {}) =>
    request(`/api/characters/${encodeURIComponent(characterId)}/room/react`, {
      method: 'POST',
      body: { changes, force: Boolean(options.force) },
    }),

  getMessages: (characterId, markRead = true) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/messages?markRead=${markRead}`),
  sendMessage: (characterId, content, imageUrl = '', options = {}) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/messages`, {
      method: 'POST',
      body: { content, imageUrl },
      ...(options.signal ? { signal: options.signal } : {}),
    }),
  continueChat: (characterId, options = {}) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/continue`, {
      method: 'POST',
      ...(options.signal ? { signal: options.signal } : {}),
    }),
  stopGeneration: (characterId) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/stop`, {
      method: 'POST',
    }),
  clearMessages: (characterId) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/messages`, { method: 'DELETE' }),
  deleteMessage: (characterId, messageId, fromHere = false) =>
    request(
      `/api/chats/${encodeURIComponent(characterId)}/messages/${encodeURIComponent(messageId)}${fromHere ? '?fromHere=true' : ''}`,
      { method: 'DELETE' }
    ),
  branchChat: (characterId, messageId) =>
    request(`/api/chats/${encodeURIComponent(characterId)}/branch`, {
      method: 'POST',
      body: { messageId },
    }),

  getSettings: (characterId = '') =>
    request(characterId ? `/api/settings?characterId=${encodeURIComponent(characterId)}` : '/api/settings'),
  updateSettings: (payload, characterId = '') =>
    request('/api/settings', {
      method: 'PUT',
      body: characterId ? { ...payload, characterId } : payload,
    }),

  fetchModels: (llmConfig) => request('/api/llm/models', { method: 'POST', body: llmConfig }),
  testLlm: (llmConfig) => request('/api/llm/test', { method: 'POST', body: llmConfig }),

  getMemory: (characterId) => request(`/api/memory/${encodeURIComponent(characterId)}`),
  summarizeMemory: (characterId, force = true) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/summarize`, {
      method: 'POST',
      body: { force },
    }),
  bootstrapMemory: (characterId, notes = '') =>
    request(`/api/memory/${encodeURIComponent(characterId)}/bootstrap`, {
      method: 'POST',
      body: { notes },
    }),
  searchMemory: (characterId, q) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/search?q=${encodeURIComponent(q)}`),
  addFact: (characterId, payload) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/facts`, {
      method: 'POST',
      body: payload,
    }),
  updateFact: (characterId, factId, payload) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/facts/${factId}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteFact: (characterId, factId) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/facts/${factId}`, {
      method: 'DELETE',
    }),
  addSummary: (characterId, payload) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/summaries`, {
      method: 'POST',
      body: payload,
    }),
  updateSummary: (characterId, summaryId, payload) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/summaries/${summaryId}`, {
      method: 'PUT',
      body: payload,
    }),
  deleteSummary: (characterId, summaryId) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/summaries/${summaryId}`, {
      method: 'DELETE',
    }),
  analyzeMemoryDuplicates: (characterId) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/analyze-duplicates`, {
      method: 'POST',
    }),
  deleteMemoryBatch: (characterId, payload) =>
    request(`/api/memory/${encodeURIComponent(characterId)}/delete-batch`, {
      method: 'POST',
      body: payload,
    }),

  heartbeatStatus: (characterId = '') =>
    request(characterId ? `/api/heartbeat/status?characterId=${encodeURIComponent(characterId)}` : '/api/heartbeat/status'),
  triggerHeartbeat: (characterId = null, force = true, forceSend = false) =>
    request('/api/heartbeat/trigger', { method: 'POST', body: { characterId, force, forceSend } }),

  getVapidPublicKey: () => request('/api/push/vapid-public-key'),
  subscribePush: (subscription) =>
    request('/api/push/subscribe', { method: 'POST', body: { subscription } }),
  unsubscribePush: (endpoint) =>
    request('/api/push/unsubscribe', { method: 'POST', body: { endpoint } }),
  testPush: (channel, notifications) =>
    request('/api/push/test', { method: 'POST', body: { channel, notifications } }),

  importData: (payload) => request('/api/import', { method: 'POST', body: payload }),
  importCharacterAi: (payload) =>
    request('/api/import/character-ai', { method: 'POST', body: payload }),
  getCaiImportStatus: (jobId = '') =>
    request(
      jobId
        ? `/api/import/character-ai/status?jobId=${encodeURIComponent(jobId)}`
        : '/api/import/character-ai/status'
    ),
};
