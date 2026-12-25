# Nexora AI 1.0.0 — разбор исходников из `nexora-current.zip`

Источник: `nexora-current.zip` (1 674 277 байт) из ветки `main` репозитория
`killnet1212/AI-API-Nexora`. Внутри — **не `app.asar`**, а полный исходный проект
папкой `nexora/` (106 файлов, ~3.8 МБ). Скопирован в `./nexora/` для просмотра.
`node_modules/` в архиве нет (и не нужен для чтения).

## Что это за приложение

**Nexora AI — Ultimate AI Platform 1.0.0** (сборка 25.12.2026): десктопный
AI-хаб для Windows x64 на **Electron**, внутри — React-фронтенд + локальный
Node/Express-сервер. Не «корректор текста», а полноценная платформа:
чат с 24 провайдерами, API-менеджер ключей, Code Studio с редактором и
терминалом, универсальный агент с инструментами, каталог внешних API,
мониторинг, безопасность с PIN-блокировкой.

## Стек

| Слой | Технологии |
|---|---|
| Фронтенд | React 18 + TypeScript, Vite 6, Tailwind CSS v4, React Router 6, Zustand 5, CodeMirror 6, Lucide, Inter Variable |
| Сервер | Node + Express 4, `tsx`, SSE-стриминг, JSON-файлы в `data/` |
| Десктоп | Electron 41 (`desktop-app/main.cjs`), NSIS-установщик (`installer/setup.nsi`) |
| Сборка сервера для десктопа | esbuild-бандл `desktop-app/srv/server.bundle.mjs` (~956 КБ) |

## Структура

```text
nexora/
  package.json / vite.config.ts / tsconfig.json   # корневой проект
  src/            # React: App.tsx, main.tsx, pages/, components/, lib/
  server/         # index.ts (API), ai.ts (провайдеры), tools.ts, toolCatalog.ts, store.ts
  desktop-app/    # main.cjs (Electron), dist/ (production frontend), srv/server.bundle.mjs
  installer/      # setup.nsi + nexora.ico
  public/         # логотипы/аватары
  README.md       # отчёт о сборке и проверках
  DESIGN-REFS.md  # визуальные референсы интерфейса
```

## Electron-оболочка (`desktop-app/main.cjs`)

- Single-instance lock, окно 1600×900 (мин. 1180×720), `contextIsolation`,
  `nodeIntegration: false`, `sandbox: true`, тёмный фон `#0a0a0c`.
- При старте выбирает свободный порт, форкает `srv/server.bundle.mjs --prod`
  с `PORT`, `NEXORA_ROOT`, `NEXORA_DATA_DIR` и `NEXORA_WORKSPACE` внутри
  `userData`, ждёт `/api/health`, затем открывает `http://127.0.0.1:<port>/`.
- Внешние ссылки открывает в браузере, навигацию вне локального сервера блокирует.

## Сервер (`server/index.ts`, Express, dev-порт 3001)

Группы эндпоинтов:

- **Провайдеры и ключи:** `GET/POST/PATCH/DELETE /api/providers`,
  `GET/POST/PATCH/DELETE /api/keys`, `POST /api/keys/:id/check`,
  `POST /api/providers/check-all`. Секреты наружу отдаются только маской
  (`abcd…wxyz`), проверка ключа — реальным `GET /models`.
- **Чат:** `POST /api/chat` (SSE: `{delta} | {usage} | {error} | [DONE]`,
  поддержка tools), `GET /api/models`, ручные модели.
- **Инструменты:** `GET /api/tools`, `/api/tools/ai`, `/api/tools/history`,
  `/api/tools/monitoring`, `POST /api/tools/:id/run|test`, ключи инструментов.
- **Файлы и выполнение:** `/api/fs/tree|recent|file`, `PUT /api/fs/file`,
  `mkdir/mv/rm`, `POST /api/exec` (spawn shell, таймаут 25 с, лимит 60 КБ вывода),
  Live Server: `/api/live/start|stop|status` (статика из `workspace/`).
- **Прочее:** `/api/stats`, `/api/logs`, `/api/news` (реальные RSS),
  `/api/mcp` (+ test), `/api/benchmark`, `/api/permissions`,
  `/api/export`, `/api/import`, `/api/clear`, `/api/health`.
  В `--prod` раздаёт `dist/` и SPA-fallback.

Хранилище (`server/store.ts`) — JSON-файлы в `data/` (атомарная запись через
tmp+rename), workspace сидируется двумя стартовыми проектами:
`AI-Website/index.html` и `Telegram-Bot/bot.py`.

## AI-провайдеры (`src/lib/providers.ts` + `server/ai.ts`)

- **24 провайдера** в каталоге: Pollinations (бесплатно, без ключа),
  OpenAI, Anthropic, Gemini, DeepSeek, xAI, Mistral, Qwen, Cohere, Perplexity,
  Groq, Together, Fireworks, Cerebras, Hugging Face, OpenRouter, NVIDIA NIM,
  Azure OpenAI, Bedrock, Moonshot, Z.ai, Yandex, локальный Ollama и др.
- Три стиля API: `openai` / `anthropic` / `gemini`; адаптеры в `server/ai.ts`
  (`fetchModelIds`, `checkKey`, `chatStream`, `chatOnce`).
- Резолв модели в провайдер: явный `providerId` → эвристика по имени модели
  (`guessProviderByModel`) → бесплатный keyless → поиск по ключам.
- Без ключей работает бесплатный fallback **Pollinations** (`openai-fast`),
  у него внешний лимит — ошибки показываются по-русски.
- Кастомные провайдеры (свой `baseUrl`) добавляются через API Manager.

## Фронтенд (`src/`)

Маршруты (`App.tsx`): `/` Главная, `/chat`, `/api-manager`, `/tools` (+ 9 вкладок:
Models, Services, News, Guides, Monitoring, Benchmark, Memory, Prompts, Debug, MCP),
`/code` Code Studio, `/agent`, `/security`, `/files`, `/settings`, `/about`.

- `lib/api.ts` — клиент API + SSE-стример чата; `lib/store.ts` — Zustand-сторы
  (профиль, чаты, библиотека, UI) с persist в localStorage;
  `lib/providers.ts` — каталог провайдеров; `lib/md.ts` — Markdown.
- Дизайн: тёмный графит + оранжевый акцент `#ff8500`, Inter Variable,
  логотип «металлический N с орбитой», слоган «Think. Create. Innovate.».

## Каталог инструментов (`server/toolCatalog.ts`)

Фиксированный каталог официальных API (пользовательский URL не принимается):
погода (Open-Meteo, OpenWeather), финансы (CoinGecko и др.), география, время,
информация, разработка, медиа, языки, дополнительно. У каждого инструмента —
JSON-схема параметров, тестовые аргументы, кэш, история и мониторинг запусков.
Часть записей — `pending` (требуют ключ, не реализованы).

## Безопасность — что важно знать

- Ключи провайдеров хранятся **в открытом виде** в JSON внутри `data/` на диске
  (сервер их не отдаёт наружу, только маски). Для десктопа это `userData/data`.
- `POST /api/exec` выполняет произвольную shell-команду (ограничения: 500 символов,
  25 с, можно запретить в Центре безопасности через `permissions.exec = deny`).
- Есть PIN-блокировка, журнал действий, экспорт/импорт данных, очистка.
- Сервер слушает localhost (в десктопе — случайный порт), CORS/аутентификации
  нет — это локальное одно-пользовательское приложение.

## Установщик (`installer/setup.nsi`)

NSIS, user-level установка в `%LOCALAPPDATA%\Programs\NexoraAI`, ярлыки на рабочий
стол и в «Пуск», запись в HKCU, при удалении спрашивает про сохранение данных.
В ZIP папки `release/` и `data/` нет — только исходники, production `dist/`,
desktop-оболочка и серверный бандл.

## Как запустить из исходников

```bash
cd nexora
npm install
npx tsx server/index.ts   # API: http://localhost:3001
npx vite                  # фронтенд: http://localhost:5173
# production: npx tsc --noEmit && npx vite build && npx tsx server/index.ts --prod
```

## Проверки из README (заявлены автором)

`tsc --noEmit` — 0 ошибок; `npm run build` — успешно (1672 модуля);
Playwright E2E 34/34 PASS; smoke-тест бандла: `/api/health` 200,
`/api/providers` — 24 провайдера. Установка на реальном Windows не проверялась.

## Известные ограничения (из README)

- Реальных API-ключей в поставке нет; без них — только Pollinations.
- Часть иконок провайдеров — упрощённые локальные SVG, не официальные логотипы.
- Git-интерфейс Code Studio без встроенного git-бинаря (действия отключаются).
