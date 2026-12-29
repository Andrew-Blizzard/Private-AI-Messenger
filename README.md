# Private AI Messenger — BETA 0.2

[English](#english) | [Русский](#русский)

---

## English

A self-hosted, privacy-first AI companion messenger (PWA) for desktop and mobile. Everything — chats, long-term memory, uploaded room assets, and local LLM inference — stays strictly on your own computer.

> [!TIP]
> **Why Private AI Messenger instead of SillyTavern?**
> Built to feel like a real private messenger (not a heavy RPG workbench): your AI **can message you first** on its own schedule, remembers conversations out of the box with **zero-setup SQLite + FTS5 long-term memory**, lives inside an **interactive 1280×720 HD room**, and **physically wipes deleted data from disk** — while keeping SillyTavern-style sampling sliders neatly tucked away in an optional modal.

### Why Private AI Messenger vs SillyTavern?

| Feature | Private AI Messenger | SillyTavern |
|---|---|---|
| **Proactive AI ("Heartbeat")** | Initiates chats on its own with quiet hours + private Web Push / `ntfy` / Telegram alerts (hidden preview by default) | Reply-only — stays silent until you message first |
| **Long-Term Memory** | Built-in **SQLite + FTS5** out of the box: auto-summaries, permanent facts, mobile multiline editor & semantic duplicate cleaner | Requires external extensions, plugins, or separate vector DB setup |
| **Mobile Experience** | Lightweight Telegram-like **PWA** designed for phones & Tailscale HTTPS; advanced sliders stay hidden in an optional modal | Heavy desktop-first RPG workbench interface |
| **Interactive HD Room (1280×720)** | Built-in browser studio for outfits, accessories, draggable furniture & backgrounds — and the AI reacts to room changes | Static backgrounds & expression sprites |
| **Privacy & Disk Wiping** | `PRAGMA secure_delete = ON`, FTS5 rebuild, `VACUUM`, WAL truncation, `127.0.0.1` binding & server-side PIN session revocation | Standard file storage |
| **Isolated Chat Branches** | Fork from any message with completely isolated history, memory, and per-chat settings | Chat branching shares character/global setup |
| **Setup & Live Config** | 1-click `.bat` launch + interactive terminal configurator (`[s]` settings, `[r]` live restart) | Manual YAML/config editing and restarts |

### What's New in BETA 0.2

- **First-run language selection:** Fresh installations open a clean `EN / RU` picker before creating your starter character (or jumping straight to creating your own).
- **Gender-neutral default speech rules:** Removed gendered phrasing from built-in default rules so any character fits naturally.
- **100% English-safe prompts & memory:** All system rules, heartbeat decisions, room context/reactions, memory summarization, bootstrap memory, and duplicate detection automatically adapt to English or Russian — no English-word ban for English characters.
- **Clean empty-first room studio:** Removed all hardcoded preset character assets; new rooms start completely empty with a prominent **`+ Create Room`** button leading directly to the **Customize** studio with pixel-size guides (`512×768`, `256×256`, `1280×720`).

### Features

- **100% Local & Private:** Runs on Node.js + built-in `node:sqlite` with any OpenAI-compatible local LLM backend (KoboldCpp, LM Studio, llama.cpp, etc.). No cloud AI required.
- **Secure Physical Deletion:** `PRAGMA secure_delete = ON`, automatic FTS5 rebuild, `VACUUM`, and WAL truncation zero out and reclaim deleted bytes from disk whenever you delete a chat, message, or memory entry.
- **Bilingual UI (EN / RU):** Instant `EN | RU` language toggle right in the chat list header.
- **SillyTavern-Style Advanced Settings:** Open **Settings → API → Advanced settings (SillyTavern)** to tune samplers (`top_p`, `top_k`, `min_p`, `typical_p`, `tfs_z`, `repeat_penalty`, `repeat_last_n`, `presence_penalty`, `frequency_penalty`, `DRY`, `Mirostat`, `seed`, stop strings), speech & anti-staccato filters, token limits, and prompt/context overrides — without cluttering the basic API tab.
- **Long-Term Memory (SQLite + FTS5):** Automatic periodic summarization, permanent core facts, full-text search, multiline mobile-friendly editor, and semantic duplicate cleaner.
- **Isolated Chat Branches:** Fork/clone any chat from any message with completely isolated history, memory, and per-chat settings.
- **Interactive Customizable Room (1280×720 HD):** Built-in room customization studio right in the browser — upload custom outfits, hair accessories, furniture/props (with drag-and-drop placement & layer order), background images, colors, and character scale.
- **Background Heartbeat & Private Push:** Proactive scheduled check-ins with quiet hours and Web Push / `ntfy` / Telegram support (`hidePreview` enabled by default so message content stays private).
- **Interactive Terminal Server Configurator:** Edit `.env` and KoboldCpp settings (`llm-config.env`) directly inside the running server terminal (`[s]`) or standalone via `configure.bat`, with live server restart (`[r]`).
- **Hardened Networking:** Localhost-only binding by default (`127.0.0.1`), subnet allowlist (`ALLOW_LAN=false`, `ALLOW_TAILSCALE=true`), Tailscale HTTPS helper (`setup-tailscale-https.bat`), PIN auth with `timingSafeEqual`, rate limiting, token expiration (TTL), and persistent server-side revocation on logout.

### Requirements

- **Node.js `>= 22.13.0`** (uses built-in `node:sqlite`)
- Optional: **KoboldCpp** or **LM Studio** (or any OpenAI-compatible API)
- Optional: **Tailscale** for secure encrypted HTTPS access from your phone (`tailscale serve`)

### Tested Setup & Recommended Model

- **GPU:** AMD Radeon RX 6900 XT (16 GB VRAM)
- **Backend:** KoboldCpp (Vulkan) with `--usevulkan --gpulayers 99 --contextsize 12288 --quantkv q8_0` (full GPU offload, ~30 tok/s)
- **Model:** **`TheDrummer/Cydonia-24B-v4.3` (`IQ4_XS` GGUF, ~11.9 GB)** — fits comfortably into 16 GB VRAM alongside a 12K context window

After setup, everything runs smoothly and reliably: long-term memory works great, and replies, dialogue flow, and overall quality are top-notch.

### Quick Start

1. **Install & Run Server:**
   - Double-click **`start.bat`** (Windows), or run:
     ```bash
     npm install
     cp .env.example .env
     npm start
     ```
2. **Start a Local LLM (optional):**
   - Place `koboldcpp.exe` / `koboldcpp-nocuda.exe` in `./llm/` or the root folder.
   - Put a `.gguf` model inside `./models/`.
   - Run **`start-llm.bat`**.
3. **Configure Server in Terminal:**
   - While `start.bat` is running, press **`s`** + Enter to open the interactive settings menu (edit host, port, PIN, subnets, HTTPS, LLM URL, KoboldCpp flags).
   - Or run **`configure.bat`** (`npm run config`) anytime.
   - Inside the running server terminal:
     - `[s]` Settings menu
     - `[r]` Restart server with new config
     - `[h]` Show connection URLs
     - `[l]` Switch terminal language (EN / RU)
     - `[q]` Quit cleanly
4. **Access from Phone securely (Tailscale HTTPS):**
   - Run **`setup-tailscale-https.bat`** (uses `tailscale serve` — never `funnel`).
   - Open the `https://...ts.net` URL on your phone and add it to your Home Screen as a PWA.

### Room Customization Asset Sizes

Open any chat → click the **Room (house icon)** → **Customize** tab. All uploads are stored locally under `./data/uploads/room/<characterId>/` (max **5 MB** per image) and automatically deleted when you delete the character.

| Asset Type | Recommended Resolution | Format | Notes |
|---|---|---|---|
| **Custom Outfit** | **`512 × 768 px`** (2:3 vertical) | Transparent **PNG / WebP** | Full-body sprite; adjust `Scale` and `Y Offset` if needed |
| **Custom Accessory** | **`256 × 256 px`** | Transparent **PNG / WebP** | Anchored near head; tune `X / Y Offset` and `Scale` |
| **Custom Furniture / Prop** | **`256 × 256 px`** (`128–512 px`) | Transparent **PNG / WebP** | Choose `Width`, `Height`, `Base Y` (wall `180–380`, floor `520–680`), and layer (`behind` / `front`) |
| **Custom Background** | **`1280 × 720 px`** (16:9 HD) | **PNG / JPG / WebP** | Replaces default walls/floor; toggle *Hide default window* if your image already has one |

### Security Notes

- Default `.env.example` binds the server to **`127.0.0.1:3000`**, and `start-llm.bat` binds KoboldCpp to **`127.0.0.1:5001`**, so neither port is exposed to your local Wi-Fi/LAN.
- If connecting directly via `http://<tailscale-ip>:3000` instead of `https://...ts.net`, set `HOST=0.0.0.0` (keep `ALLOW_LAN=false`).
- Always set a strong `AUTH_PIN` (8+ characters recommended).
- Never commit `.env`, `llm-config.env`, `data/`, or `models/` (all excluded in `.gitignore`).
- For encryption at rest, store the project folder on a BitLocker- or VeraCrypt-encrypted volume.

### Feedback & Bug Reports

If you have any questions or run into any bugs, feel free to reach out (or open an issue on GitHub) — I'll do my best to help and fix everything!

### Development Note

AI coding assistants were used during development of this project.

---

## Русский

Приватный локальный ИИ-мессенджер (PWA) для ПК и телефона. Всё — переписки, долговременная память, загруженные картинки комнаты и инференс модели — хранится и работает строго на твоём компьютере.

> [!TIP]
> **Почему Private AI Messenger, а не SillyTavern?**
> Создан как настоящий приватный мессенджер (а не перегруженный RPG-комбайн): модель **сама может написать тебе первой** по расписанию, запоминает переписки из коробки благодаря **встроенной памяти SQLite + FTS5 без плагинов**, живёт в **интерактивной 1280×720 HD-комнате** и **физически затирает удалённые данные с диска** — при этом все тонкие ползунки сэмплинга как в SillyTavern аккуратно спрятаны в отдельном окне.

### Чем Private AI Messenger отличается от SillyTavern?

| Возможность | Private AI Messenger | SillyTavern |
|---|---|---|
| **Инициативный ИИ («Пульс»)** | Сам пишет первым по расписанию с тихими часами и приватными уведомлениями Web Push / `ntfy` / Telegram (со скрытым текстом по умолчанию) | Только отвечает — молчит, пока не напишешь первым |
| **Долговременная память** | Встроенный **SQLite + FTS5** из коробки: автовыжимки, постоянные факты, многострочный редактор для телефона и очиститель дубликатов | Требует отдельных расширений, плагинов или векторных БД |
| **Удобство на телефоне** | Лёгкий **PWA-мессенджер** в духе Telegram (под Tailscale HTTPS), а продвинутые ползунки спрятаны в опциональном окне | Тяжёлый десктопный интерфейс RPG-студии |
| **Интерактивная HD-комната (1280×720)** | Встроенная мастерская в браузере: наряды, аксессуары, перетаскиваемая мебель и фоны — персонаж видит изменения и реагирует на них | Статичные фоны и спрайты эмоций |
| **Приватность и затирание с диска** | `PRAGMA secure_delete = ON`, пересборка FTS5, `VACUUM`, усечение WAL, привязка к `127.0.0.1` и серверный отзыв PIN-сессий | Обычное хранение файлов |
| **Изолированные копии чатов** | Копия с любого сообщения с полностью изолированной историей, памятью и настройками чата | Ветки делят общую конфигурацию персонажа |
| **Простой запуск и живой конфиг** | Запуск через `.bat` + меню настроек прямо в терминале (`[s]` настройки, `[r]` перезапуск на лету) | Ручная правка YAML/конфигов и перезапуски |

### Что нового в BETA 0.2

- **Выбор языка при первом запуске:** чистая установка открывает экран выбора `EN / RU` до создания стартового персонажа (или сразу переходит к созданию своего).
- **Нейтральные по полу правила речи:** из стандартного системного промпта убраны привязки к полу, чтобы он подходил для любого персонажа.
- **Полная поддержка английских промптов и памяти:** системные правила, пульс, контекст/реакции комнаты, выжимки памяти, стартовая память и поиск дубликатов автоматически работают на английском или русском — никакого запрета английских слов для англоязычных персонажей.
- **Чистая пустая комната по умолчанию:** убраны все встроенные пресет-ассеты; комната открывается пустой с кнопкой **`+ Создать комнату`**, ведущей прямо в **Мастерскую** с подсказками размеров (`512×768`, `256×256`, `1280×720`).

### Возможности

- **100% локально и приватно:** работает на Node.js + встроенном `node:sqlite` с любым OpenAI-совместимым локальным бэкендом (KoboldCpp, LM Studio, llama.cpp и др.). Облачные сервисы ИИ не нужны.
- **Физическое затирание удалённых данных:** `PRAGMA secure_delete = ON`, пересборка FTS5-индекса, `VACUUM` и усечение WAL-журнала обнуляют и освобождают байты на диске при любом удалении чата, сообщения или записи памяти.
- **Полный двуязычный интерфейс (EN / RU):** мгновенное переключение **`EN | RU`** прямо в шапке списка чатов.
- **Продвинутые настройки как в SillyTavern:** в разделе **Настройки → API → Продвинутые настройки (SillyTavern)** можно тонко настроить сэмплинг (`top_p`, `top_k`, `min_p`, `typical_p`, `tfs_z`, `repeat_penalty`, `repeat_last_n`, `presence_penalty`, `frequency_penalty`, `DRY`, `Mirostat`, `seed`, стоп-строки), фильтры речи и анти-рубленые фразы, лимиты токенов и переопределения промптов/контекста — не захламляя основную вкладку API.
- **Долговременная память (SQLite + FTS5):** автоматические периодические выжимки, постоянные факты, полнотекстовый поиск, удобный многострочный редактор (для телефона) и анализатор/очистка дубликатов.
- **Изолированные копии (ветки) чатов:** можно начать копию чата с любого сообщения — история, память и настройки у копии полностью изолированы от оригинала.
- **Интерактивная кастомизируемая комната (1280×720 HD):** встроенная вкладка **Мастерская** прямо в веб-интерфейсе — загрузка своих нарядов, аксессуаров, мебели/декора (с перетаскиванием по комнате и выбором слоя), фонов, цветов и масштаба персонажа.
- **Фоновый «пульс» и приватные Push-уведомления:** инициативные сообщения по расписанию с тихими часами, поддержкой Web Push / `ntfy` / Telegram и скрытием текста/имени по умолчанию (`hidePreview: true`).
- **Интерактивный конфигуратор сервера в терминале:** редактируй `.env` и параметры запуска KoboldCpp (`llm-config.env`) прямо в окне запущенного сервера (`[s]`) или отдельно через `configure.bat`, с перезапуском на лету (`[r]`).
- **Усиленная сетевая защита:** по умолчанию привязка только к `127.0.0.1`, белый список подсетей (`ALLOW_LAN=false`, `ALLOW_TAILSCALE=true`), помощник для шифрованного доступа через Tailscale HTTPS (`setup-tailscale-https.bat`), вход по PIN с `timingSafeEqual`, защита от перебора (rate-limit), срок жизни токенов (TTL) и серверный отзыв сессий при выходе.

### Требования

- **Node.js `>= 22.13.0`** (используется встроенный `node:sqlite`)
- Опционально: **KoboldCpp** или **LM Studio** (любой OpenAI-совместимый API)
- Опционально: **Tailscale** для безопасного HTTPS-доступа с телефона (`tailscale serve`)

### Проверенный сетап и рекомендуемая модель

- **Видеокарта:** AMD Radeon RX 6900 XT (16 ГБ VRAM)
- **Бэкенд:** KoboldCpp (Vulkan) с флагами `--usevulkan --gpulayers 99 --contextsize 12288 --quantkv q8_0` (полная выгрузка слоёв на GPU, ~30 tok/s)
- **Модель:** **`TheDrummer/Cydonia-24B-v4.3` (`IQ4_XS` GGUF, ~11.9 ГБ)** — отлично помещается в 16 ГБ VRAM вместе с контекстом 12K

После настройки всё работает шикарно и стабильно: долговременная память отличная, ответы живые и качественные, всё остальное тоже на высоте.

### Быстрый старт

1. **Установка и запуск сервера:**
   - Запусти **`start.bat`** (Windows), или вручную:
     ```bash
     npm install
     cp .env.example .env
     npm start
     ```
2. **Запуск локальной модели (опционально):**
   - Положи `koboldcpp.exe` / `koboldcpp-nocuda.exe` в `./llm/` или в корень проекта.
   - Помести любую `.gguf` модель в папку `./models/`.
   - Запусти **`start-llm.bat`**.
3. **Настройка сервера прямо в терминале:**
   - Во время работы `start.bat` введи **`s`** + Enter, чтобы открыть меню настроек (хост, порт, PIN, подсети, HTTPS, адрес LLM и флаги KoboldCpp).
   - Либо запускай **`configure.bat`** (`npm run config`) отдельно в любое время.
   - Команды в работающем окне терминала:
     - `[s]` Меню настроек сервера
     - `[r]` Перезапустить сервер с новыми настройками
     - `[h]` Показать адреса подключения
     - `[l]` Переключить язык терминала (EN / RU)
     - `[q]` Корректный выход
4. **Безопасный доступ с телефона (Tailscale HTTPS):**
   - Запусти **`setup-tailscale-https.bat`** (используется только `tailscale serve`, не `funnel`).
   - Открой полученную ссылку `https://...ts.net` на телефоне и добавь чат на главный экран как PWA.

### Размеры картинок для мастерской комнаты

Открой любой чат → нажми на **значок домика (Комната)** → вкладка **Мастерская**. Все файлы сохраняются локально в `./data/uploads/room/<characterId>/` (макс. **5 МБ** на картинку) и автоматически удаляются с диска при удалении персонажа.

| Тип ресурса | Рекомендуемый размер | Формат | Примечания |
|---|---|---|---|
| **Свой наряд** | **`512 × 768 px`** (2:3 вертикально) | Прозрачный **PNG / WebP** | Спрайт в полный рост; ступни снизу по центру, можно подправить `Масштаб` и `Сдвиг Y` |
| **Свой аксессуар** | **`256 × 256 px`** | Прозрачный **PNG / WebP** | Крепится в районе головы; настраиваются `Сдвиг X / Y` и `Масштаб` |
| **Своя мебель / предмет** | **`256 × 256 px`** (`128–512 px`) | Прозрачный **PNG / WebP** | Задаются `Ширина`, `Высота`, `База Y` (стена `180–380`, пол `520–680`) и слой (`за` / `перед` персонажем) |
| **Свой фон комнаты** | **`1280 × 720 px`** (16:9 HD) | **PNG / JPG / WebP** | Заменяет стандартные стены/пол; включи *Скрыть стандартное окно*, если окно уже нарисовано на фоне |

### Безопасность и приватность

- По умолчанию `.env.example` привязывает веб-сервер к **`127.0.0.1:3000`**, а `start-llm.bat` привязывает KoboldCpp к **`127.0.0.1:5001`** — ни один порт не открыт в домашнюю Wi-Fi/LAN-сеть.
- Если нужно заходить с телефона напрямую по `http://<tailscale-ip>:3000` вместо `https://...ts.net`, выставь `HOST=0.0.0.0` (при этом оставь `ALLOW_LAN=false`).
- Обязательно задай надёжный `AUTH_PIN` (лучше 8+ символов).
- Никогда не коммить `.env`, `llm-config.env`, `data/` и `models/` (все они уже добавлены в `.gitignore`).
- Для шифрования базы на диске (at rest) храни папку проекта на диске/контейнере с **BitLocker** или **VeraCrypt**.

### Вопросы и баги

Если есть какие-то вопросы или нашлись баги — пишите мне (или создавайте Issue на GitHub), я постараюсь всё исправить!

### Примечание о разработке

При разработке этого проекта использовались ИИ-инструменты (AI coding assistants).
