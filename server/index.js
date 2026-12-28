import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';

import { config as defaultConfig, loadConfig, getNetworkAddresses } from './config.js';
import { APP_VERSION, runInteractiveConfigMenu } from './cliConfig.js';
import { createDatabase } from './db.js';
import { createSecurity } from './security.js';
import { loadOrGenerateCerts } from './certs.js';
import * as llm from './llm.js';
import { createMemoryManager } from './memory.js';
import { createCaiImportService } from './caiImport.js';
import { createNotificationService } from './notifications.js';
import { createHeartbeatManager } from './heartbeat.js';
import { createApiRouter } from './routes.js';

export async function startApp(overrideConfig = {}) {
  const cfg = { ...defaultConfig, ...overrideConfig };
  const uploadsDir = cfg.uploadsDir || path.join(path.dirname(cfg.dbPath), 'uploads');
  fs.mkdirSync(path.join(uploadsDir, 'room'), { recursive: true });

  const db = createDatabase(cfg.dbPath, cfg);
  const sessionSecret = db.getSetting('sessionSecret');
  const security = createSecurity({
    authPin: cfg.authPin,
    allowedSubnetsEnabled: cfg.allowedSubnetsEnabled,
    allowLan: cfg.allowLan,
    allowTailscale: cfg.allowTailscale,
    extraAllowedCidrs: cfg.extraAllowedCidrs,
    sessionSecret,
    initialRevokedSessions: db.getSetting('revokedSessions', {}),
    onRevokedSessionsChange: (mapObj) => db.setSetting('revokedSessions', mapObj),
  });

  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set();

  function broadcast(payload) {
    const data = JSON.stringify(payload);
    for (const ws of clients) {
      if (ws.readyState === 1) {
        try {
          ws.send(data);
        } catch {
          // ignore broken socket
        }
      }
    }
  }

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('close', () => {
      clients.delete(ws);
    });
    ws.on('error', () => {
      clients.delete(ws);
    });
  });

  const wsPingTimer = setInterval(() => {
    for (const ws of clients) {
      if (ws.isAlive === false) {
        clients.delete(ws);
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30_000);
  if (typeof wsPingTimer.unref === 'function') wsPingTimer.unref();

  const memory = createMemoryManager({ db, llm, broadcast });
  const caiImport = createCaiImportService({ db, memory, broadcast });
  const notifications = createNotificationService({ db });
  const heartbeat = createHeartbeatManager({ db, llm, memory, notifications, broadcast });

  const app = express();
  app.disable('x-powered-by');
  app.use(security.subnetMiddleware);
  app.use(express.json({ limit: '30mb' }));

  app.use('/api', security.authMiddleware, createApiRouter({
    db,
    security,
    llm,
    memory,
    caiImport,
    notifications,
    heartbeat,
    broadcast,
    uploadsDir,
  }));

  // Serve uploaded custom room images behind subnet & PIN auth
  app.use(
    '/uploads/room',
    security.authMiddleware,
    express.static(path.join(uploadsDir, 'room'), {
      etag: true,
      maxAge: '1h',
      dotfiles: 'ignore',
    })
  );

  app.use(express.static(cfg.publicDir, {
    etag: true,
    maxAge: 0,
    setHeaders(res, filePath) {
      if (filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Service-Worker-Allowed', '/');
      } else if (filePath.endsWith('.webmanifest')) {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      }
    },
  }));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) return next();
    res.sendFile(path.join(cfg.publicDir, 'index.html'));
  });

  function attachUpgradeHandler(server) {
    server.on('upgrade', (req, socket, head) => {
      const urlPath = (req.url || '').split('?')[0];
      if (urlPath !== '/ws') {
        socket.destroy();
        return;
      }
      if (!security.isWsAuthorized(req)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    });
  }

  const servers = [];
  let httpServer = null;
  let httpsServer = null;
  let certInfo = null;

  if (!cfg.httpsOnly) {
    httpServer = http.createServer(app);
    attachUpgradeHandler(httpServer);
    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen(cfg.port, cfg.host, resolve);
    });
    servers.push(httpServer);
  }

  if (cfg.httpsEnabled || cfg.httpsOnly) {
    certInfo = await loadOrGenerateCerts(cfg);
    httpsServer = https.createServer({ key: certInfo.key, cert: certInfo.cert }, app);
    attachUpgradeHandler(httpsServer);
    await new Promise((resolve, reject) => {
      httpsServer.once('error', reject);
      httpsServer.listen(cfg.httpsPort, cfg.host, resolve);
    });
    servers.push(httpsServer);
  }

  heartbeat.start();

  function printBanner(lang = 'en') {
    const isRu = lang === 'ru';
    const { lan, tailscale } = getNetworkAddresses();
    const lines = [
      '',
      '======================================================',
      isRu
        ? `  Приватный AI-мессенджер (${APP_VERSION}) запущен`
        : `  Private AI Messenger (${APP_VERSION}) is running`,
      '======================================================',
    ];

    if (httpServer) {
      const actualPort = httpServer.address().port;
      lines.push(
        isRu
          ? `  Локальный ПК:       http://127.0.0.1:${actualPort} (bind ${cfg.host})`
          : `  Local PC:           http://127.0.0.1:${actualPort} (bind ${cfg.host})`
      );
      if (cfg.host === '0.0.0.0') {
        if (!cfg.allowLan) {
          lines.push(isRu ? '  Wi-Fi / LAN:        ЗАБЛОКИРОВАН (ALLOW_LAN=false)' : '  Wi-Fi / LAN:        BLOCKED (ALLOW_LAN=false)');
        } else if (lan.length > 0) {
          for (const entry of lan) {
            lines.push(`  Wi-Fi / LAN:        http://${entry.ip}:${actualPort}  (${entry.interface})`);
          }
        }
        if (!cfg.allowTailscale) {
          lines.push(isRu ? '  Tailscale:          ЗАБЛОКИРОВАН (ALLOW_TAILSCALE=false)' : '  Tailscale:          BLOCKED (ALLOW_TAILSCALE=false)');
        } else if (tailscale.length > 0) {
          for (const entry of tailscale) {
            lines.push(`  Tailscale:          http://${entry.ip}:${actualPort}  (${entry.interface})`);
          }
        }
      } else {
        lines.push(
          isRu
            ? '  Сетевой доступ:     только через Tailscale Serve HTTPS (127.0.0.1)'
            : '  Network access:     via Tailscale Serve HTTPS proxy only (127.0.0.1)'
        );
      }
    }

    if (httpsServer) {
      const actualHttpsPort = httpsServer.address().port;
      const srcLabel = certInfo?.source === 'custom'
        ? (isRu ? 'пользовательский сертификат' : 'custom certificate')
        : (isRu ? 'самоподписанный сертификат' : 'self-signed certificate');
      lines.push('');
      lines.push(`  HTTPS (${srcLabel}):`);
      lines.push(`  Local PC:           https://127.0.0.1:${actualHttpsPort}`);
    }

    const { llm: llmCfg, heartbeat: hbCfg, memory: memCfg } = db.getAllPublicSettings();
    lines.push('');
    lines.push(`  LLM API:            ${llmCfg.baseUrl} (${llmCfg.preset})`);
    lines.push(`  Memory (SQLite):    ${memCfg.enabled ? `ON (K=${memCfg.shortTermCount}, N=${memCfg.summarizeEvery})` : 'OFF'}`);
    lines.push(`  Heartbeat:          ${hbCfg.enabled ? `ON (${hbCfg.quietStart}–${hbCfg.quietEnd})` : 'OFF'}`);
    lines.push(`  PIN auth:           ${security.pinEnabled ? (isRu ? 'ВКЛ' : 'ON') : (isRu ? 'ВЫКЛ' : 'OFF')}`);
    lines.push(`  Subnet filter:      ${cfg.allowedSubnetsEnabled ? (isRu ? 'ВКЛ' : 'ON') : (isRu ? 'ВЫКЛ' : 'OFF')}`);
    lines.push('------------------------------------------------------');
    lines.push(
      isRu
        ? '  Терминал: [s] Настройки | [r] Перезапуск | [h] Адреса | [l] EN/RU | [q] Выход'
        : '  Terminal: [s] Settings | [r] Restart | [h] URLs | [l] EN/RU | [q] Quit'
    );
    lines.push('======================================================');
    lines.push('');
    console.log(lines.join('\n'));
  }

  if (!overrideConfig.silent) {
    printBanner(overrideConfig.lang || 'en');
  }

  async function stop() {
    heartbeat.stop();
    clearInterval(wsPingTimer);
    for (const ws of clients) {
      ws.close();
    }
    clients.clear();
    wss.close();
    await Promise.all(
      servers.map(
        (srv) =>
          new Promise((resolve) => {
            srv.close(() => resolve());
          })
      )
    );
    db.close();
  }

  return { app, db, memory, heartbeat, notifications, httpServer, httpsServer, printBanner, stop };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  let termLang = 'en';
  let instance = null;
  let shuttingDown = false;
  let inMenu = false;

  const startFresh = async () => {
    const freshCfg = loadConfig({ reloadEnv: true });
    instance = await startApp({ ...freshCfg, lang: termLang });
  };

  const restartServer = async () => {
    if (instance) {
      await instance.stop();
      instance = null;
    }
    await startFresh();
  };

  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(termLang === 'ru' ? '\nОстановка сервера...' : '\nShutting down server...');
    if (instance) {
      await instance.stop();
      instance = null;
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  startFresh()
    .then(async () => {
      if (!process.stdin.isTTY) return;
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      while (!shuttingDown) {
        if (inMenu) continue;
        let line;
        try {
          line = await rl.question('');
        } catch {
          break;
        }
        const cmd = String(line || '').trim().toLowerCase();
        if (!cmd) continue;
        if (cmd === 's' || cmd === 'settings' || cmd === 'config') {
          inMenu = true;
          try {
            const res = await runInteractiveConfigMenu({
              lang: termLang,
              onLangChange: (next) => { termLang = next; },
              onRestart: restartServer,
              rl,
            });
            termLang = res.lang;
            if (res.changed && !res.restarted) {
              console.log(
                termLang === 'ru'
                  ? 'Введите [r] чтобы перезапустить сервер и применить изменения.'
                  : 'Type [r] to restart the server and apply changes.'
              );
            }
          } finally {
            inMenu = false;
          }
        } else if (cmd === 'r' || cmd === 'restart') {
          console.log(termLang === 'ru' ? 'Перезапуск сервера...' : 'Restarting server...');
          await restartServer();
        } else if (cmd === 'h' || cmd === 'help') {
          instance?.printBanner(termLang);
        } else if (cmd === 'l' || cmd === 'lang') {
          termLang = termLang === 'en' ? 'ru' : 'en';
          console.log(termLang === 'ru' ? 'Язык терминала: RU' : 'Terminal language: EN');
          instance?.printBanner(termLang);
        } else if (cmd === 'q' || cmd === 'quit' || cmd === 'exit') {
          rl.close();
          await shutdown();
          break;
        }
      }
    })
    .catch((err) => {
      console.error('Server startup error:', err);
      process.exit(1);
    });
}
