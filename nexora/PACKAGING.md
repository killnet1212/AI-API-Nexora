# Сборка Nexora AI для Windows (.exe)

Архитектура: Electron-оболочка + вмонтированный Node/Express-сервер
(`desktop-app/srv/server.bundle.mjs`) + React-фронтенд (`desktop-app/dist/`).

## Почему .exe НЕ собирается в Linux-песочнице

Electron binaries распространяются только через GitHub release assets, которые
заблокированы этим окружением (npm postinstall падает на certificate error,
API-стрим — EOF). Данных-exe из локального места не нашлось. Поэтому настоящий
`NexoraAI.exe` собирается на Windows-машине (или в Windows GitHub Actions runner).

## Собирать на Windows (PowerShell)

Всё из папки `nexora/`:

```powershell
# 1) зависимости (скачает Electron ~100 МБ с GitHub)
npm install

# 2) проверка + production-сборка фронтенда
npx tsc --noEmit
npx vite build

# 3) пересобрать server bundle (37 провайдеров, включены EF-правки)
npx esbuild server/index.ts --bundle --platform=node --format=esm `
  --outfile=desktop-app/srv/server.bundle.mjs `
  --banner:js="import { createRequire as __nexoraCR } from 'node:module'; const require = __nexoraCR(import.meta.url);"

# 4) копируем frontend в desktop-app/dist (там main.cjs ищет dist)
Copy-Item -Recurse -Force dist desktop-app\dist

# 5) упаковать Electron-приложение (win32 x64)
npx @electron/packager desktop-app NexoraAI --overwrite --win --arch=x64 `
  --out=./release --prune=true --asar=false

# 6) (необязательно) NSIS-установщик NexoraAI-Setup.exe
#    - скачай NSIS (nsis.sourceforge.io) и установи,
#    - в папке installer/ есть setup.nsi,
#    - тогда:  makensis installer/setup.nsi
#    → release/NexoraAI-Setup-1.0.0-current.exe
```

Что получится после шага 5 (т.е. уже считается exe-файлом):

```
release/NexoraAI-win32-x64/NexoraAI.exe      <-- запускается двойным кликом
```

## Готовое без сборки — запуск в браузере (ПК, в любом месте)

```powershell
npm install
npm run dev   # фронтенд :5173, API :3001 — открой в браузере http://localhost:5173
```

или production-режим:

```powershell
npx vite build
npx tsx server/index.ts --prod    # далее открой http://localhost:3001
```

## Важные заметки

- Electron-бинарник нужен для `.exe` — без интернета на машине сборщика его нет.
- `.exe` из репозитория не коммитится — его собирают на машине с Windows.
- NSIS-установщик можно пропустить: само Electron-приложение работает без него.

## Сборка .exe через GitHub Actions (без локального Windows)

Релизный workflow уже добавлен в репозиторий (`.github/workflows/windows-exe.yml`).
Как получить `.exe`:

1. Запушьте ветку (ветка с содержимым workflow должна быть в репозитории).
2. Откройте вкладку **Actions → Build Windows .exe → Run workflow**.
3. Дождитесь завершения (~10–15 минут) и скачайте артефакт `NexoraAI-Windows`
   (внутрь: `NexoraAI-Setup-1.0.0-current.exe`, `NexoraAI-Portable-1.0.0.zip`
   и распакованная desktop-сборка `NexoraAI-win32-x64/`).

Весь .exe-файл будет собран `windows-latest`-runner'ом GitHub (Electron
download и NSIS штатно работают там, чего не хватает Linux-песочнице).
