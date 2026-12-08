# 3. Handoff для Codex, Claude Code и Google Antigravity

Этот документ позволяет любому автономному агенту (Codex, Claude Code, Antigravity) или разработчику за пару минут войти в контекст **Grizzly** и продолжить работу без нарушения скрытых инвариантов.

---

## 3.1. Текущее состояние проекта

- **Версии:** macOS и Windows — `4.0.0` ([VERSION](../VERSION)), кодовое имя линейки — `Forest` ([CODENAME](../CODENAME)); **Linux** — `1.0.0` (отдельный тег `linux-v1.0.0`, сборка `npm run dist:linux`).
- **Ветка:** `main`.
- **Что сделано в релизе `4.0.0 Forest` и `Linux 1.0.0` (08.12.2026, см. [CHANGELOG.md](../CHANGELOG.md)):**
  1. **Релиз Grizzly Linux `1.0.0`:** настроен `electron/package.json` (`homepage`, `desktopName`, `linux.maintainer`, `syncDesktopName`, `dist:linux` с версией `1.0.0`), собраны и опубликованы `Grizzly-1.0.0-x86_64.AppImage` и `Grizzly-1.0.0-amd64.deb`, добавлена поддержка `.AppImage` в `electron/updater.js`.
  2. **Производительность и архитектура:** асинхронный файловый I/O (`fs.promises`) в Electron, событийный file watcher (`FileWatcher.swift` / `DispatchSource` на macOS, `fs.watch` в Electron), оконная виртуализация (> 2000 строк) в `ui.js`, кэшируемый `wordCount` на macOS, алгоритм Майерса `O((N+M)D)` в `LineDiff.swift` и `core.js`, декомпозиция `ui.js` (`ui-helpers.js`, `ui-sidebar.js`, `ui.js`, `ui-dialogs.js`) и `AppState+Recovery.swift`.
  3. **Новые возможности (macOS + Windows/Linux):** полнотекстовый поиск по библиотеке (`⌘⇧F`/`Ctrl+Shift+F`), YAML frontmatter + индексация `tags:`, `[[wikilinks]]` с автодополнением и Backlinks, выноски (`> [!NOTE/TIP/WARNING/IMPORTANT/CAUTION]`), сноски (`[^1]`), кнопка копирования кода, Go to Line (`⌘L`/`Ctrl+L`), Focus Mode, Typewriter scrolling, Sync Scroll, закрепление вкладок (`Pin`), шаблоны и Daily Note, сравнение двух открытых файлов, сортировка и фильтрация CSV/TSV, Log Tail (`Tail`), печать (`⌘P`/`Ctrl+P`), Copy as HTML, панель форматирования и смарт-папки в Electron.
  4. **Исправления и качество:** выравнивание Markdown-таблиц (`LiveStyler.swift`, `MarkdownParser.swift`, `RichFormat.swift`, `core.js`, `styles.css`), исправление CSS-переменных и доступности модалок, общие тестовые векторы (`tests/fixtures/core-vectors.json`), проверка локализаций (`tests/i18n.test.cjs`), `xvfb-run` smoke-тест в CI.

---

## 3.2. Карта репозитория

```text
Grizzly/
├── VERSION, CODENAME                # Единый источник версии macOS/Windows (4.0.0) и имени линейки (Forest)
├── Package.swift                    # Вспомогательный SwiftPM-манифест для IDE (релиз собирает build-app.sh)
├── Sources/Grizzly/                 # Нативное macOS-приложение (SwiftUI / AppKit)
│   ├── App/                         # GrizzlyApp, AppState, AppState+Recovery, FileWatcher, Settings, Theme, Export, UpdateManager, FileAssociation
│   ├── Core/                        # Ядро без UI: FileLoader, FileType, Document, LineEndings, MarkdownParser,
│   │                                # InlineMarkup, RichFormat, CSVTable, SyntaxEngine, Syntax, SearchEngine, Search,
│   │                                # Outline, LineDiff, DraftStore, Attachments, ContentsLister, FontLibrary, Updater, Localization
│   ├── Features/                    # UI: ContentView, PaneView, TabBar, SidebarView, SmartFolderEditor, EditorView,
│   │                                # LiveTextView, LiveStyler, MarkdownStyler, FormatBar, FindBar, LibrarySearchView,
│   │                                # CommandPalette, MergeView, SettingsView, FAQView, ContentsPreview, AttachmentSupport, TagViews
│   ├── Library/                     # LibraryStore.swift (виртуальная библиотека, теги, смарт-папки, история)
│   └── Render/                      # CSVTableView.swift (сортировка + фильтрация)
├── QuickLook/                       # Расширение Finder (.appex): PreviewProvider.swift, HTMLRenderer.swift, Info.plist, entitlements
├── electron/                        # Порт для Windows (4.0.0) и Linux (1.0.0) (Electron 45, vanilla JS/CSS)
│   ├── main.js                      # Главный процесс: окно, меню, async IPC, fs.watch, поиск по файлам, права доступа
│   ├── preload.js                   # Узкий contextBridge (`window.api`) + одобрение OS drag-and-drop
│   ├── fileio.js                    # Кодировки, isModifiedOnDisk(Async), replaceFile(Async), RecoveryStore (без Electron)
│   ├── updater.js                   # GitHub Releases API (Windows .exe / Linux .AppImage), Range-загрузка, SHA-256
│   ├── renderer/                    # index.html, styles.css, base.js, core.js, state.js, ui-helpers.js, ui-sidebar.js, ui.js, ui-dialogs.js, ui-faq.js, boot.js, strings-en.js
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

# Полная сборка macOS + DMG (4.0.0):
./scripts/build-app.sh && ./scripts/make-dmg.sh

# Пересборка таблиц локализации Electron после правки resources/*.lproj/Localizable.strings:
cd electron && npm run strings

# Запуск Electron-порта из исходников и сборка под Windows (4.0.0 portable.exe) и Linux (1.0.0 AppImage + .deb):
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
   - `scripts/build-app.sh` компилирует Quick Look ровно из: `QuickLook/*.swift`, `FileLoader.swift`, `FileType.swift`, `CSVTable.swift`, `MarkdownParser.swift`, `ContentsLister.swift`.
   - `scripts/test.sh` также передаёт явный список `.swift`-файлов.
   - **Правило:** не добавляйте в `FileLoader.swift`, `FileType.swift`, `CSVTable.swift`, `MarkdownParser.swift` зависимости на другие файлы (`LineEndings`, `AppState`, `SwiftUI` и т. д.), иначе сборка `GrizzlyQuickLook.appex` упадёт! Если добавляете новый файл в `Core/`, добавьте его в `scripts/test.sh` (а при необходимости — и в `scripts/build-app.sh`).

2. **Пайплайн локализации (RU — ключ, EN — перевод):**
   - Русские строки в коде (`L("...")` в Swift, `t('...')` / `T('...')` в Electron) являются ключами.
   - Новые строки нужно добавлять **в оба файла**: `resources/ru.lproj/Localizable.strings` и `resources/en.lproj/Localizable.strings`.
   - После правки обязательно выполнить `cd electron && npm run strings` — это обновит `electron/strings-en.json` и `electron/renderer/strings-en.js`.

3. **Контроль версий (`tests/version.test.cjs`):**
   - Тест автоматически падает, если расходятся `VERSION`, поле `"version"` в `electron/package.json` или заголовок `## [<VERSION>]` в `CHANGELOG.md`.
   - При выпуске новой версии macOS/Windows обновляйте все три места одновременно. Версия Linux (`1.0.0`) задаётся флагами `electron-builder` в скрипте `dist:linux`.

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

1. **Фоновая подготовка модели на macOS для файлов 5–200 МБ:**
   - Перенести декодирование и парсинг крупных документов (`Document(url:)`) на фоновый поток Swift Concurrency (`Task.detached`), чтобы UI не подвисал при открытии огромных логов.
2. **Подпись релизов (Developer ID + Authenticode):**
   - Код проверки `TeamIdentifier` на macOS уже встроен в `UpdateManager.swift` и автоматически активируется, как только релизы начнут подписываться сертификатом с Team ID. Аналогичную проверку подписи Authenticode стоит добавить в `electron/updater.js` при появлении Windows-сертификата.
3. **Focus Mode / Typewriter / Sync Scroll на macOS и вложения `.assets` в Electron:**
   - Довести оставшиеся платформенные функции до полного 100% паритета.
4. **Автоматический релиз-воркфлоу (GitHub Actions):**
   - Настроить workflow сборки macOS `.dmg`, Windows `portable.exe` и Linux `AppImage`/`.deb` по тегу с автоматическим расчётом SHA-256.

---

## 3.6. Чек-лист перед каждым коммитом

- [ ] Изменения синхронизированы между `Sources/` (macOS) и `electron/` (Windows и Linux), где применимо.
- [ ] Новые строки UI добавлены в `resources/{ru,en}.lproj/Localizable.strings`, выполнен `cd electron && npm run strings`.
- [ ] Добавлены юнит-тесты в `tests/swift/main.swift` и/или `tests/*.test.cjs`.
- [ ] Прошли `./scripts/test.sh` (или `node --test tests/*.test.cjs` на Linux), `node --check`, `git diff --check` и сборка целевой платформы.
- [ ] В `git status` нет артефактов (`build/`, `.build/`, `electron/dist/`, `*.AppImage`, `*.deb`, `.DS_Store`, `*.tmp`) и случайных правок в `website/`.
