# 3. Handoff для Codex, Claude Code и Google Antigravity

Этот документ позволяет любому автономному агенту (Codex, Claude Code, Antigravity) или разработчику за пару минут войти в контекст **Grizzly** и продолжить работу без нарушения скрытых инвариантов.

---

## 3.1. Текущее состояние проекта

- **Версия:** `3.0.1` ([VERSION](../VERSION)), кодовое имя линейки — `Forest` ([CODENAME](../CODENAME)).
- **Ветка:** `main` (синхронизирована с `origin/main`, тег `v3.0.1`).
- **Что сделано в релизе `3.0.1 Forest` (01.12.2026, см. [CHANGELOG.md](../CHANGELOG.md)):**
  1. Проведён и полностью закрыт аудит безопасности и отказоустойчивости (macOS + Quick Look + Electron):
     - Защита внешних правок при сохранении (`FileLoader.hasExternalChange`, `fileio.replaceFileIfUnchanged` / `ECONFLICT`, диалог *Сравнить… / Сохранить копию…*).
     - Защита черновиков crash recovery при недоступном исходнике (`DraftStore.triage`, `triageRecovery` — больше не удаляют черновик при `ENOENT`).
     - Удалён опасный in-place fallback в `FileLoader.replaceFile` и `electron/fileio.js:replaceFile`.
     - Исправлена гонка и дублирование вкладок в `electron/renderer/state.js:reload` (`reloadSeq` + повторный поиск индекса после `await`).
     - Исправлен сдвиг индексов при регистронезависимом поиске/замене с Unicode (`İxy`) в `electron/renderer/core.js:TextSearch.matches`.
     - Усилен IPC в `electron/main.js` и `electron/preload.js` (точный `INDEX_URL` + `mainFrame` в `trusted(e)`, раздельные `approvedRead` / `approvedWrite` / `approvedDirs`, одобрение реального drag-and-drop через `webUtils.getPathForFile`).
     - В `Sources/Grizzly/App/UpdateManager.swift` добавлены `codesign --verify --deep --strict` и сверка `TeamIdentifier` перед снятием `com.apple.quarantine`.
     - В `QuickLook/PreviewProvider.swift` и `FileLoader.swift` добавлено префиксное чтение `readPrefix(_:maxBytes:)` через `FileHandle`.
     - В `.github/workflows/ci.yml` убран `--omit=dev` из `npm audit --audit-level=high`.
  2. Проект очищен от устаревшей документации (`docs/`, `electron/README.md`), артефактов сборок (`build/`, `.build/`, `electron/dist/`), кэшей и `.DS_Store`. Баннеры для `README` перенесены в `resources/assets/`.
  3. Собрана единая документация в папке `Документация/`.

---

## 3.2. Карта репозитория

```text
Grizzly/
├── VERSION, CODENAME                # Единый источник версии (3.0.1) и имени линейки (Forest)
├── Package.swift                    # Вспомогательный SwiftPM-манифест для IDE (релиз собирает build-app.sh)
├── Sources/Grizzly/                 # Нативное macOS-приложение (SwiftUI / AppKit, ~10.4k строк)
│   ├── App/                         # GrizzlyApp, AppState, Settings, Theme, Export, UpdateManager, FileAssociation
│   ├── Core/                        # Ядро без UI: FileLoader, FileType, Document, LineEndings, MarkdownParser,
│   │                                # InlineMarkup, RichFormat, CSVTable, SyntaxEngine, Syntax, SearchEngine, Search,
│   │                                # Outline, LineDiff, DraftStore, Attachments, ContentsLister, FontLibrary, Updater, Localization
│   ├── Features/                    # UI: ContentView, PaneView, TabBar, SidebarView, SmartFolderEditor, EditorView,
│   │                                # LiveTextView, LiveStyler, MarkdownStyler, FormatBar, FindBar, CommandPalette,
│   │                                # MergeView, SettingsView, GlassWindow, ContentsPreview, AttachmentSupport, TagViews
│   ├── Library/                     # LibraryStore.swift (виртуальная библиотека, теги, смарт-папки, история)
│   └── Render/                      # CSVTableView.swift
├── QuickLook/                       # Расширение Finder (.appex): PreviewProvider.swift, HTMLRenderer.swift, Info.plist, entitlements
├── electron/                        # Порт для Windows и Linux (Electron 45, vanilla JS/CSS)
│   ├── main.js                      # Главный процесс: окно, меню, async IPC, fs.watch, поиск по файлам, права доступа
│   ├── preload.js                   # Узкий contextBridge (`window.api`) + одобрение OS drag-and-drop
│   ├── fileio.js                    # Кодировки, isModifiedOnDisk(Async), replaceFile(Async), RecoveryStore (без Electron)
│   ├── updater.js                   # GitHub Releases API (Windows .exe / Linux .AppImage), Range-загрузка, SHA-256
│   ├── renderer/                    # index.html, styles.css, base.js, core.js, state.js, ui-helpers.js, ui-sidebar.js, ui.js, ui-dialogs.js, boot.js, strings-en.js
│   ├── scripts/                     # gen-strings.js (генерация таблиц перевода), smoke.js (e2e-проверка)
│   └── package.json, strings-en.json
├── resources/                       # AppIcon.icns, assets/ (баннеры README), fonts/ (16 семейств SIL OFL), {ru,en}.lproj/Localizable.strings
├── scripts/                         # build-app.sh, make-dmg.sh, test.sh
├── tests/                           # tests/swift/main.swift + tests/{core,fileio,i18n,main,updater,version}.test.cjs + tests/fixtures/core-vectors.json
├── samples/                         # Примеры файлов всех поддерживаемых форматов для ручной проверки
├── Документация/                    # Единая документация проекта (01-Описание, 02-Промпт-и-ТЗ, 03-Handoff)
└── website/                         # ИГНОРИРУЕТСЯ В GIT (.gitignore): отдельный локальный репозиторий Slipcast-dev/grizzly-website
```

---

## 3.3. Команды проверки, запуска и сборки

### Тесты и статические проверки
```bash
# Полный прогон Swift-тестов и JS-тестов (Node --test):
./scripts/test.sh

# В изолированных песочницах агентов (Codex / Antigravity / Claude Code), если clang не может писать в /var/folders:
TMPDIR=/tmp CLANG_MODULE_CACHE_PATH=/tmp/grizzly-modcache ./scripts/test.sh

# Только JS-тесты (50 тестов, включая i18n и общие фикстуры core-vectors.json):
node --test tests/*.test.cjs

# Проверка синтаксиса всех JS-файлов Electron:
for f in electron/main.js electron/preload.js electron/fileio.js electron/updater.js electron/renderer/*.js electron/scripts/*.js; do node --check "$f"; done

# Проверка чистоты diff:
git diff --check
```

### Сборка и запуск
```bash
# Сборка macOS-приложения + Quick Look во временный каталог (без засорения workspace):
OUT=/tmp/grizzly-verify ./scripts/build-app.sh && rm -rf /tmp/grizzly-verify

# Полная сборка macOS + DMG:
./scripts/build-app.sh && ./scripts/make-dmg.sh

# Пересборка таблиц локализации Electron после правки resources/*.lproj/Localizable.strings:
cd electron && npm run strings

# Запуск Electron-порта из исходников и сборка под Windows (portable.exe) и Linux (AppImage + .deb):
cd electron && npm start
cd electron && npm run dist
cd electron && npm run dist:linux
```

> **Важно для агентов в песочнице (macOS):**
> 1. `./scripts/test.sh` отлично работает внутри песочницы с `TMPDIR=/tmp CLANG_MODULE_CACHE_PATH=/tmp/grizzly-modcache`.
> 2. `./scripts/build-app.sh` компилирует SwiftUI-макросы (`@State`), для чего `swiftc` запускает `swift-plugin-server`, который внутри вызывает `sandbox-exec`. Во вложенной песочнице это даст `sandbox_apply: Operation not permitted` — для полной сборки приложения нужен запуск вне песочницы (`BypassSandbox: true`).

---

## 3.4. Критические инварианты («Не сломай!»)

1. **Ручной список файлов компиляции `swiftc` (Quick Look и тесты):**
   - `scripts/build-app.sh` компилирует Quick Look ровно из: `QuickLook/*.swift`, `FileLoader.swift`, `FileType.swift`, `CSVTable.swift`, `MarkdownParser.swift`.
   - `scripts/test.sh` также передаёт явный список `.swift`-файлов.
   - **Правило:** не добавляйте в `FileLoader.swift`, `FileType.swift`, `CSVTable.swift`, `MarkdownParser.swift` зависимости на другие файлы (`LineEndings`, `AppState`, `SwiftUI` и т. д.), иначе сборка `GrizzlyQuickLook.appex` упадёт! Если добавляете новый файл в `Core/`, добавьте его в `scripts/test.sh` (а при необходимости — и в `scripts/build-app.sh`).

2. **Пайплайн локализации (RU — ключ, EN — перевод):**
   - Русские строки в коде (`L("...")` в Swift, `t('...')` / `T('...')` в Electron) являются ключами.
   - Новые строки нужно добавлять **в оба файла**: `resources/ru.lproj/Localizable.strings` и `resources/en.lproj/Localizable.strings`.
   - После правки обязательно выполнить `cd electron && npm run strings` — это обновит `electron/strings-en.json` и `electron/renderer/strings-en.js`.

3. **Контроль версий (`tests/version.test.cjs`):**
   - Тест автоматически падает, если расходятся `VERSION`, поле `"version"` в `electron/package.json` или заголовок `## [<VERSION>]` в `CHANGELOG.md`.
   - При выпуске новой версии обновляйте все три места одновременно.

4. **Тесты Electron работают через `node:vm`:**
   - В `tests/core.test.cjs` массивы, возвращённые из VM-контекста, имеют другой прототип `Array`. Перед `assert.deepStrictEqual` оборачивайте их в `Array.from(...)`.
   - В `tests/main.test.cjs` действует белый список `sandboxRequire` (`fs`, `path`, `crypto`, `url`, `./fileio`, `./strings-en.json`). Если добавляете новый встроенный модуль Node в `electron/main.js`, добавьте его в `sandboxRequire`.

5. **Безопасность и сохранность данных:**
   - Никогда не возвращайте in-place fallback в `FileLoader.replaceFile` / `fileio.replaceFile`.
   - Никогда не разрешайте `file:read` в `electron/main.js` выдавать права на запись (`approvedWrite`).
   - Никогда не удаляйте черновики `DraftStore` / `RecoveryStore`, если исходный файл недоступен (`ENOENT` / ошибка чтения).
   - Не добавляйте сетевые вызовы, телеметрию и новые runtime-зависимости без явного запроса владельца.

6. **Вложенная папка `website/`:**
   - Это отдельный git-репозиторий (`Slipcast-dev/grizzly-website`), добавленный в `.gitignore` основного проекта. Не путайте его коммиты и файлы с основным репозиторием `Grizzly`.

---

## 3.5. Приоритетный бэклог (куда развивать проект дальше)

1. **Фоновая подготовка модели для крупных файлов (P2 из аудита):**
   - Сейчас чтение файла и создание модели (`Document(url:)` в `AppState.swift`, синхронный `readText`/`fs:scanDir` в `electron/main.js` и `makeDocument` в `electron/renderer/core.js`) выполняются синхронно в UI/main-потоке. Для файлов 5–200 МБ стоит вынести декодирование, разбиение на строки и подсчёт слов в фоновый поток / `fs.promises` + Web Worker.
2. **Подпись релизов (Developer ID + Authenticode):**
   - Код проверки `TeamIdentifier` на macOS уже встроен в `UpdateManager.swift` и автоматически активируется, как только релизы начнут подписываться сертификатом с Team ID. Аналогичную проверку подписи Authenticode стоит добавить в `electron/updater.js` при появлении Windows-сертификата.
3. **Развитие паритета Windows-порта с macOS:**
   - При необходимости — перенос режима «Пользователь» (редактирование со скрытой разметкой), панели форматирования, вложений `.assets` и смарт-папок в Electron.
4. **Зависимости Electron:**
   - На remote появилась ветка Dependabot `origin/dependabot/npm_and_yarn/electron/electron-45.4.1` — можно проверить и обновить Electron в отдельном PR.

---

## 3.6. Чек-лист перед каждым коммитом

- [ ] Изменения синхронизированы между `Sources/` (macOS) и `electron/` (Windows), где применимо.
- [ ] Новые строки UI добавлены в `resources/{ru,en}.lproj/Localizable.strings`, выполнен `cd electron && npm run strings`.
- [ ] Добавлены юнит-тесты в `tests/swift/main.swift` и/или `tests/*.test.cjs`.
- [ ] Прошли `./scripts/test.sh`, `node --check`, `git diff --check` и тестовая сборка `./scripts/build-app.sh`.
- [ ] В `git status` нет артефактов (`build/`, `.build/`, `electron/dist/`, `.DS_Store`, `*.tmp`) и случайных правок в `website/`.
