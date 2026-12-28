import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const APP_VERSION = 'BETA 0.1';
export const DEFAULT_ENV_PATH = path.join(ROOT_DIR, '.env');
export const DEFAULT_ENV_EXAMPLE_PATH = path.join(ROOT_DIR, '.env.example');
export const DEFAULT_LLM_ENV_PATH = path.join(ROOT_DIR, 'llm-config.env');

const DEFAULT_LLM_ENV_TEMPLATE = [
  '# KoboldCpp launcher settings (used by start-llm.bat)',
  'LLM_HOST=127.0.0.1',
  'LLM_PORT=5001',
  'LLM_CONTEXT=12288',
  'LLM_GPULAYERS=99',
  'LLM_MODEL_PATH=',
  'LLM_EXTRA_FLAGS=--quantkv q8_0',
  '',
].join('\n');

export function ensureEnvFile(envPath = DEFAULT_ENV_PATH, examplePath = DEFAULT_ENV_EXAMPLE_PATH) {
  if (fs.existsSync(envPath)) return false;
  fs.mkdirSync(path.dirname(envPath), { recursive: true });
  if (examplePath && fs.existsSync(examplePath)) {
    fs.copyFileSync(examplePath, envPath);
  } else {
    fs.writeFileSync(envPath, '', 'utf8');
  }
  return true;
}

export function ensureLlmEnvFile(llmEnvPath = DEFAULT_LLM_ENV_PATH) {
  if (fs.existsSync(llmEnvPath)) return false;
  fs.mkdirSync(path.dirname(llmEnvPath), { recursive: true });
  fs.writeFileSync(llmEnvPath, DEFAULT_LLM_ENV_TEMPLATE, 'utf8');
  return true;
}

export function parseEnvText(text) {
  const out = {};
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

export function readEnvFile(envPath = DEFAULT_ENV_PATH) {
  if (!fs.existsSync(envPath)) return {};
  return parseEnvText(fs.readFileSync(envPath, 'utf8'));
}

export function writeEnvKey(envPath, key, value) {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return;
  const strVal = String(value ?? '').replace(/[\r\n]/g, ' ');
  fs.mkdirSync(path.dirname(envPath), { recursive: true });

  const exists = fs.existsSync(envPath);
  const original = exists ? fs.readFileSync(envPath, 'utf8') : '';
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const lines = original ? original.split(/\r?\n/) : [];
  const keyRe = new RegExp(`^\\s*${cleanKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=`);

  let updated = false;
  for (let i = 0; i < lines.length; i++) {
    if (keyRe.test(lines[i])) {
      lines[i] = `${cleanKey}=${strVal}`;
      updated = true;
      break;
    }
  }
  if (!updated) {
    if (lines.length > 0 && lines[lines.length - 1] !== '') {
      // Keep clean formatting
    }
    lines.push(`${cleanKey}=${strVal}`);
  }
  const finalText = lines.join(eol).replace(/\r?\n?$/, eol);
  fs.writeFileSync(envPath, finalText, 'utf8');
}

export function reloadProcessEnv(envPath = DEFAULT_ENV_PATH) {
  const values = readEnvFile(envPath);
  for (const [k, v] of Object.entries(values)) {
    process.env[k] = v;
  }
  return values;
}

function isTruthy(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(val).trim().toLowerCase());
}

function maskSecret(val) {
  const s = String(val || '');
  if (!s) return '(empty)';
  return `*** (len=${s.length})`;
}

const LABELS = {
  en: {
    title: `Server Configurator — Private AI Messenger (${APP_VERSION})`,
    envFile: 'App config:',
    llmFile: 'KoboldCpp config:',
    secServer: 'Server & Security',
    secHttps: 'Local HTTPS',
    secLlm: 'LLM Connection & KoboldCpp Launcher',
    saved: 'Saved!',
    cancelled: 'Cancelled.',
    invalidPort: 'Invalid port (1–65535).',
    choose: 'Enter number (or L=Lang, R=Save & Restart, 0=Exit): ',
    enterVal: 'New value (blank = keep, "-" = clear): ',
    enterPin: 'New AUTH_PIN (blank = keep, "-" = disable PIN): ',
    hostPrompt: 'Select HOST: 1 = 127.0.0.1 (localhost only, recommended), 2 = 0.0.0.0 (network): ',
    providerPrompt: 'Provider: 1 = koboldcpp, 2 = lmstudio, 3 = custom: ',
    restarting: 'Applying settings & restarting server...',
    exitMsg: 'Configuration menu closed.',
    llmSubTitle: 'KoboldCpp Launcher (llm-config.env)',
    llmSubChoose: 'Select field to edit (0=Back): ',
    httpsSubTitle: 'Local HTTPS Settings',
    back: 'Back',
    on: 'ON',
    off: 'OFF',
    langBtn: 'Switch language to RU',
    restartBtn: 'Save & restart server now',
    exitBtn: 'Back / Exit',
  },
  ru: {
    title: `Настройка сервера — Private AI Messenger (${APP_VERSION})`,
    envFile: 'Файл сервера:',
    llmFile: 'Файл KoboldCpp:',
    secServer: 'Сервер и безопасность',
    secHttps: 'Локальный HTTPS',
    secLlm: 'Подключение LLM и запуск KoboldCpp',
    saved: 'Сохранено!',
    cancelled: 'Отменено.',
    invalidPort: 'Некорректный порт (1–65535).',
    choose: 'Номер пункта (L=Язык, R=Применить и перезапустить, 0=Выход): ',
    enterVal: 'Новое значение (пусто = оставить, "-" = очистить): ',
    enterPin: 'Новый AUTH_PIN (пусто = оставить, "-" = отключить PIN): ',
    hostPrompt: 'Выберите HOST: 1 = 127.0.0.1 (только этот ПК, рекомендуется), 2 = 0.0.0.0 (сеть): ',
    providerPrompt: 'Провайдер: 1 = koboldcpp, 2 = lmstudio, 3 = custom: ',
    restarting: 'Применение настроек и перезапуск сервера...',
    exitMsg: 'Меню настроек закрыто.',
    llmSubTitle: 'Запуск KoboldCpp (llm-config.env)',
    llmSubChoose: 'Номер пункта (0=Назад): ',
    httpsSubTitle: 'Настройки локального HTTPS',
    back: 'Назад',
    on: 'ВКЛ',
    off: 'ВЫКЛ',
    langBtn: 'Переключить язык на EN',
    restartBtn: 'Применить и перезапустить сервер',
    exitBtn: 'Назад / Выход',
  },
};

export async function runInteractiveConfigMenu({
  envPath = DEFAULT_ENV_PATH,
  llmEnvPath = DEFAULT_LLM_ENV_PATH,
  lang = 'en',
  onLangChange = null,
  onRestart = null,
  rl: externalRl = null,
} = {}) {
  ensureEnvFile(envPath);
  ensureLlmEnvFile(llmEnvPath);

  const ownsRl = !externalRl;
  const rl = externalRl || readline.createInterface({ input: process.stdin, output: process.stdout });
  let curLang = lang === 'ru' ? 'ru' : 'en';
  let changed = false;

  const t = () => LABELS[curLang] || LABELS.en;

  async function ask(prompt) {
    const ans = await rl.question(prompt);
    return String(ans ?? '').trim();
  }

  async function editBool(targetPath, key, currentBool) {
    const next = !currentBool;
    writeEnvKey(targetPath, key, next ? 'true' : 'false');
    changed = true;
    console.log(`  ${key} -> ${next ? t().on : t().off} (${t().saved})`);
  }

  async function editPort(targetPath, key, current) {
    const ans = await ask(`  ${key} [${current}]. ${t().enterVal}`);
    if (!ans) return;
    const p = Number.parseInt(ans, 10);
    if (!Number.isInteger(p) || p < 1 || p > 65535) {
      console.log(`  ${t().invalidPort}`);
      return;
    }
    writeEnvKey(targetPath, key, String(p));
    changed = true;
    console.log(`  ${key} -> ${p} (${t().saved})`);
  }

  async function editText(targetPath, key, current, { isSecret = false } = {}) {
    const shown = isSecret ? maskSecret(current) : (current || '(empty)');
    const ans = await ask(`  ${key} [${shown}]. ${isSecret ? t().enterPin : t().enterVal}`);
    if (!ans) return;
    const next = ans === '-' ? '' : ans;
    writeEnvKey(targetPath, key, next);
    changed = true;
    console.log(`  ${key} -> ${isSecret ? maskSecret(next) : (next || '(empty)')} (${t().saved})`);
  }

  try {
    while (true) {
      const env = readEnvFile(envPath);
      const llmEnv = readEnvFile(llmEnvPath);
      const l = t();

      console.log('\n======================================================');
      console.log(`  ${l.title}`);
      console.log(`  ${l.envFile} ${envPath}`);
      console.log(`  ${l.llmFile} ${llmEnvPath}`);
      console.log('------------------------------------------------------');
      console.log(`  [${l.secServer}]`);
      console.log(`   1. HOST:                    ${env.HOST || '127.0.0.1'}`);
      console.log(`   2. PORT:                    ${env.PORT || '3000'}`);
      console.log(`   3. AUTH_PIN:                ${maskSecret(env.AUTH_PIN)}`);
      console.log(`   4. ALLOWED_SUBNETS_ENABLED: ${isTruthy(env.ALLOWED_SUBNETS_ENABLED, true) ? l.on : l.off}`);
      console.log(`   5. ALLOW_LAN:               ${isTruthy(env.ALLOW_LAN, false) ? l.on : l.off}`);
      console.log(`   6. ALLOW_TAILSCALE:         ${isTruthy(env.ALLOW_TAILSCALE, true) ? l.on : l.off}`);
      console.log(`   7. EXTRA_ALLOWED_CIDRS:     ${env.EXTRA_ALLOWED_CIDRS || '(empty)'}`);
      console.log(`  [${l.secHttps}]`);
      console.log(`   8. HTTPS settings:          enabled=${isTruthy(env.HTTPS_ENABLED, false) ? l.on : l.off}, port=${env.HTTPS_PORT || '3443'}, only=${isTruthy(env.HTTPS_ONLY, false) ? l.on : l.off}`);
      console.log(`  [${l.secLlm}]`);
      console.log(`   9. LLM_PROVIDER / URL / KEY / MODEL: ${env.LLM_PROVIDER || 'koboldcpp'} | ${env.LLM_BASE_URL || 'http://127.0.0.1:5001/v1'}`);
      console.log(`  10. KoboldCpp launcher:      ${llmEnv.LLM_HOST || '127.0.0.1'}:${llmEnv.LLM_PORT || '5001'} ctx=${llmEnv.LLM_CONTEXT || '12288'} layers=${llmEnv.LLM_GPULAYERS || '99'}`);
      console.log(`  11. DB_PATH:                 ${env.DB_PATH || './data/chat.db'}`);
      console.log('------------------------------------------------------');
      console.log(`   L. ${l.langBtn}`);
      if (onRestart) console.log(`   R. ${l.restartBtn}`);
      console.log(`   0. ${l.exitBtn}`);
      console.log('======================================================');

      const choice = (await ask(l.choose)).toLowerCase();
      if (choice === '0' || choice === 'q' || choice === 'exit') {
        console.log(l.exitMsg);
        return { changed, restarted: false, lang: curLang };
      }
      if (choice === 'l') {
        curLang = curLang === 'en' ? 'ru' : 'en';
        if (typeof onLangChange === 'function') onLangChange(curLang);
        continue;
      }
      if (choice === 'r' && onRestart) {
        console.log(l.restarting);
        reloadProcessEnv(envPath);
        await onRestart();
        return { changed: true, restarted: true, lang: curLang };
      }

      switch (choice) {
        case '1': {
          const h = await ask(`  ${l.hostPrompt}`);
          if (h === '1' || h === '127.0.0.1') {
            writeEnvKey(envPath, 'HOST', '127.0.0.1');
            changed = true;
            console.log(`  HOST -> 127.0.0.1 (${l.saved})`);
          } else if (h === '2' || h === '0.0.0.0') {
            writeEnvKey(envPath, 'HOST', '0.0.0.0');
            changed = true;
            console.log(`  HOST -> 0.0.0.0 (${l.saved})`);
          } else if (h) {
            writeEnvKey(envPath, 'HOST', h);
            changed = true;
            console.log(`  HOST -> ${h} (${l.saved})`);
          }
          break;
        }
        case '2':
          await editPort(envPath, 'PORT', env.PORT || '3000');
          break;
        case '3':
          await editText(envPath, 'AUTH_PIN', env.AUTH_PIN || '', { isSecret: true });
          break;
        case '4':
          await editBool(envPath, 'ALLOWED_SUBNETS_ENABLED', isTruthy(env.ALLOWED_SUBNETS_ENABLED, true));
          break;
        case '5':
          await editBool(envPath, 'ALLOW_LAN', isTruthy(env.ALLOW_LAN, false));
          break;
        case '6':
          await editBool(envPath, 'ALLOW_TAILSCALE', isTruthy(env.ALLOW_TAILSCALE, true));
          break;
        case '7':
          await editText(envPath, 'EXTRA_ALLOWED_CIDRS', env.EXTRA_ALLOWED_CIDRS || '');
          break;
        case '8': {
          while (true) {
            const e2 = readEnvFile(envPath);
            console.log(`\n  --- ${l.httpsSubTitle} ---`);
            console.log(`  1. HTTPS_ENABLED:   ${isTruthy(e2.HTTPS_ENABLED, false) ? l.on : l.off}`);
            console.log(`  2. HTTPS_PORT:      ${e2.HTTPS_PORT || '3443'}`);
            console.log(`  3. HTTPS_ONLY:      ${isTruthy(e2.HTTPS_ONLY, false) ? l.on : l.off}`);
            console.log(`  4. HTTPS_CERT_PATH: ${e2.HTTPS_CERT_PATH || '(auto self-signed)'}`);
            console.log(`  5. HTTPS_KEY_PATH:  ${e2.HTTPS_KEY_PATH || '(auto self-signed)'}`);
            console.log(`  0. ${l.back}`);
            const sub = await ask(`  ${l.llmSubChoose}`);
            if (sub === '0' || !sub) break;
            if (sub === '1') await editBool(envPath, 'HTTPS_ENABLED', isTruthy(e2.HTTPS_ENABLED, false));
            if (sub === '2') await editPort(envPath, 'HTTPS_PORT', e2.HTTPS_PORT || '3443');
            if (sub === '3') await editBool(envPath, 'HTTPS_ONLY', isTruthy(e2.HTTPS_ONLY, false));
            if (sub === '4') await editText(envPath, 'HTTPS_CERT_PATH', e2.HTTPS_CERT_PATH || '');
            if (sub === '5') await editText(envPath, 'HTTPS_KEY_PATH', e2.HTTPS_KEY_PATH || '');
          }
          break;
        }
        case '9': {
          while (true) {
            const e2 = readEnvFile(envPath);
            console.log('\n  --- LLM API ---');
            console.log(`  1. LLM_PROVIDER: ${e2.LLM_PROVIDER || 'koboldcpp'}`);
            console.log(`  2. LLM_BASE_URL: ${e2.LLM_BASE_URL || 'http://127.0.0.1:5001/v1'}`);
            console.log(`  3. LLM_API_KEY:  ${maskSecret(e2.LLM_API_KEY)}`);
            console.log(`  4. LLM_MODEL:    ${e2.LLM_MODEL || '(auto)'}`);
            console.log(`  0. ${l.back}`);
            const sub = await ask(`  ${l.llmSubChoose}`);
            if (sub === '0' || !sub) break;
            if (sub === '1') {
              const p = await ask(`  ${l.providerPrompt}`);
              const mapped = p === '1' ? 'koboldcpp' : p === '2' ? 'lmstudio' : p === '3' ? 'custom' : p;
              if (['koboldcpp', 'lmstudio', 'custom'].includes(mapped)) {
                writeEnvKey(envPath, 'LLM_PROVIDER', mapped);
                if (mapped === 'koboldcpp') writeEnvKey(envPath, 'LLM_BASE_URL', 'http://127.0.0.1:5001/v1');
                if (mapped === 'lmstudio') writeEnvKey(envPath, 'LLM_BASE_URL', 'http://127.0.0.1:1234/v1');
                changed = true;
                console.log(`  LLM_PROVIDER -> ${mapped} (${l.saved})`);
              }
            }
            if (sub === '2') await editText(envPath, 'LLM_BASE_URL', e2.LLM_BASE_URL || 'http://127.0.0.1:5001/v1');
            if (sub === '3') await editText(envPath, 'LLM_API_KEY', e2.LLM_API_KEY || '', { isSecret: true });
            if (sub === '4') await editText(envPath, 'LLM_MODEL', e2.LLM_MODEL || '');
          }
          break;
        }
        case '10': {
          while (true) {
            const le = readEnvFile(llmEnvPath);
            console.log(`\n  --- ${l.llmSubTitle} ---`);
            console.log(`  1. LLM_HOST:        ${le.LLM_HOST || '127.0.0.1'}`);
            console.log(`  2. LLM_PORT:        ${le.LLM_PORT || '5001'}`);
            console.log(`  3. LLM_CONTEXT:     ${le.LLM_CONTEXT || '12288'}`);
            console.log(`  4. LLM_GPULAYERS:   ${le.LLM_GPULAYERS || '99'}`);
            console.log(`  5. LLM_MODEL_PATH:  ${le.LLM_MODEL_PATH || '(auto scan models/)'}`);
            console.log(`  6. LLM_EXTRA_FLAGS: ${le.LLM_EXTRA_FLAGS || '(empty)'}`);
            console.log(`  0. ${l.back}`);
            const sub = await ask(`  ${l.llmSubChoose}`);
            if (sub === '0' || !sub) break;
            if (sub === '1') await editText(llmEnvPath, 'LLM_HOST', le.LLM_HOST || '127.0.0.1');
            if (sub === '2') await editPort(llmEnvPath, 'LLM_PORT', le.LLM_PORT || '5001');
            if (sub === '3') await editText(llmEnvPath, 'LLM_CONTEXT', le.LLM_CONTEXT || '12288');
            if (sub === '4') await editText(llmEnvPath, 'LLM_GPULAYERS', le.LLM_GPULAYERS || '99');
            if (sub === '5') await editText(llmEnvPath, 'LLM_MODEL_PATH', le.LLM_MODEL_PATH || '');
            if (sub === '6') await editText(llmEnvPath, 'LLM_EXTRA_FLAGS', le.LLM_EXTRA_FLAGS || '');
          }
          break;
        }
        case '11':
          await editText(envPath, 'DB_PATH', env.DB_PATH || './data/chat.db');
          break;
        default:
          break;
      }
    }
  } finally {
    if (ownsRl) rl.close();
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  runInteractiveConfigMenu({ lang: 'en' })
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Configurator error:', err);
      process.exit(1);
    });
}
