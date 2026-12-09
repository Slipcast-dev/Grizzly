<p align="center">
  <img src="resources/assets/banner.svg" alt="Grizzly — быстрая спокойная читалка Markdown и текста" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Slipcast-dev/Grizzly/releases/latest"><img alt="Последний релиз" src="https://img.shields.io/github/v/release/Slipcast-dev/Grizzly?style=for-the-badge&color=ff9f0a"></a>
  <a href="https://github.com/Slipcast-dev/Grizzly/releases"><img alt="Скачиваний" src="https://img.shields.io/github/downloads/Slipcast-dev/Grizzly/total?style=for-the-badge&color=34c759&label=скачиваний"></a>
  <a href="LICENSE"><img alt="Лицензия: Proprietary" src="https://img.shields.io/badge/license-Proprietary-7fd4c1?style=for-the-badge"></a>
  <a href="https://github.com/Slipcast-dev/Grizzly/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Slipcast-dev/Grizzly/ci.yml?branch=main&style=for-the-badge&label=CI"></a>
  <img alt="Платформы" src="https://img.shields.io/badge/платформы-macOS%20%7C%20Windows%20%7C%20Linux-4a9eff?style=for-the-badge">
  <img alt="Языки" src="https://img.shields.io/badge/UI-EN%20%7C%20RU-c9b6f5?style=for-the-badge">
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Русский</b> · <a href="Документация/README.md">Документация</a> · <a href="CHANGELOG.md">Список изменений</a>
</p>

---

**Grizzly** — небольшая читалка и редактор для файлов Markdown, обычного текста и исходного кода (с подсветкой синтаксиса Python, Swift,
C/C++, C#, JavaScript, TypeScript, CSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell и Ruby). Открывает документ, показывает его так,
как удобно читать, позволяет форматировать текст, не показывая ни строчки разметки, и не мешает. Версия для macOS нативная (SwiftUI);
версии для Windows и Linux — порт на Electron (что есть только в macOS — в [журнале изменений](CHANGELOG.md)).

<p align="center">
  <img src="resources/assets/features.svg" alt="Возможности: форматирование и чтение Markdown, режимы Пользователь и Разработчик, вкладки и два файла рядом, темы и языки" width="100%">
</p>

## Скачать

<p align="center">
  <img src="resources/assets/downloads.svg" alt="Загрузки: macOS Apple Silicon, macOS Intel, Windows x64, Linux x64" width="100%">
</p>

Сборки для macOS и Windows лежат на странице **[последнего релиза](https://github.com/Slipcast-dev/Grizzly/releases/latest)**, а сборки для Linux — в релизе **[Grizzly Linux 1.0.0](https://github.com/Slipcast-dev/Grizzly/releases/tag/linux-v1.0.0)** (все релизы на странице [Releases](https://github.com/Slipcast-dev/Grizzly/releases)).

| Платформа | Файл | Примечание |
|---|---|---|
| macOS 13+, Apple Silicon | `Grizzly-4.0.0-arm64.dmg` | Перетащите *Grizzly* в *Программы* |
| macOS 13+, Intel | `Grizzly-4.0.0-x64.dmg` | Перетащите *Grizzly* в *Программы* |
| Windows 10/11, x64 | `Grizzly-4.0.0-portable.exe` | Без установки |
| Linux, x64 (AppImage) | `Grizzly-1.0.0-x86_64.AppImage` | `chmod +x` и запуск (портативно) |
| Linux, Debian / Ubuntu x64 | `Grizzly-1.0.0-amd64.deb` | `sudo apt install ./Grizzly-1.0.0-amd64.deb` |

> [!IMPORTANT]
> Сборки **не подписаны и не нотаризованы**. macOS (Gatekeeper) и Windows (SmartScreen) покажут предупреждение
> при первом запуске. Точные шаги — в [описании проекта и инструкции по установке](Документация/01-Описание-проекта.md). Перед запуском сверьте
> контрольные суммы SHA-256 из описания релиза.

## Возможности

- **Режимы «Пользователь» и «Разработчик»** (macOS) — «Пользователь» правит текст без кода форматирования: он выглядит так, как читается (заголовки, жирный шрифт, списки с настоящими маркерами, галочки задач по клику, цитаты, выноски, разделители, таблицы с рамками, сворачиваемые разделы). «Разработчик» показывает файл таким, какой он есть: вся разметка, номера строк, **закладки** по клику на номер (сохраняются между запусками), подсветка **Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell и Ruby** (в том числе в блоках кода Markdown), а также JSON, YAML, INI/TOML, XML/HTML, TeX и логов. В режиме двух файлов у каждой панели свой режим, а границу между панелями можно двигать. (Windows и Linux: Чтение / Исходник / Правка с панелью форматирования Markdown, режимом фокуса, «печатной машинкой» и синхронной прокруткой.)
- **Markdown-расширения без привязки к формату** — выноски (`> [!NOTE/TIP/WARNING/IMPORTANT/CAUTION]`), карточка YAML frontmatter с индексацией `tags:`, вики-ссылки `[[Заметка|Подпись]]` с автодополнением и **обратными ссылками (Backlinks)**, кликабельные сноски (`[^1]`) и кнопка **«Копировать»** у блоков кода. Файл остаётся обычным Markdown.
- **Вложения** (macOS) — фото, видео, PDF, любые файлы и ссылки на сайты: скрепкой, перетаскиванием или вставкой картинки из буфера. Файлы копируются рядом с документом в `<имя>.assets`.
- **Новый файл, шаблоны и «Ежедневная заметка»** — `⌘N` / `Ctrl+N`, готовые шаблоны заметок и создание заметки с текущей датой.
- **Сохранение не меняет файл** — исходная кодировка (UTF-8 с BOM и без, UTF-16,
  Windows-1251, KOI8-R, CP866, ISO-8859-1) и окончания строк (`LF` / `CRLF` / `CR`) сохраняются (если в файл не помещаются эмодзи, предложим UTF-8). «Отменить» откатывает по одному слову; орфография и грамматика проверяются на русском и английском (Markdown, TXT, RTF, TeX).
- **Таблицы CSV / TSV** с автоопределением разделителя, сортировкой по клику на столбец и фильтром строк (без изменения файла).
- **Режим «Хвост лога» (`Tail`)** — переключатель в статус-баре `.log`-файлов для автопрокрутки вниз при обновлении файла.
- **Сохранить как…** — копия файла в любом поддерживаемом формате и в выбранном месте, оригинал не меняется.
- **Поиск, замена и полнотекстовый поиск по библиотеке** — поиск по файлу с регулярными выражениями, **Найти во всех файлах…** (`⌘⇧F` / `Ctrl+Shift+F`), **Перейти к строке…** (`⌘L` / `Ctrl+L`), **оглавление** и **палитра команд** (`⌘⇧P` / `Ctrl+Shift+P`).
- **Экспорт, печать и копирование как HTML** — экспорт в HTML и PDF, печать (`⌘P` / `Ctrl+P`), копирование оформленного HTML/Rich Text и **восстановление** несохранённого текста после сбоя.
- **Сравнение и конфликт с диском** — алгоритм Майерса (`O((N+M)D)`) для трёхстороннего слияния и сравнения двух открытых файлов.
- **Поиск файлов** по началу названия или любого слова в нём (файлы и папки).
- **Теги как в Apple Notes** — `#хештеги` (можно с эмодзи) и `tags:` из frontmatter индексируются автоматически: подсвечиваются в тексте, подсказываются при вводе, собраны в боковой панели; тег можно переименовать или удалить везде.
- **Уведомления** о сохранении, копировании, тегах и других действиях; кнопка панели эмодзи.
- **Обновления** — *Настройки → Обновления* проверяет GitHub (и при каждом запуске) и ставит новую версию прямо из приложения.
- **Вкладки (с закреплением Pin)** и **два файла рядом**.
- **Виртуальная библиотека и смарт-папки** — папки, избранное и смарт-папки по `#тегам` и типам файлов на macOS, Windows и Linux; история открытых файлов сохраняется.
- **Мгновенное отслеживание изменений** — системные события ОС (`DispatchSource` / `fs.watch`) вместо частого опроса диска.
- **7 тем** (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark), светлая / тёмная / как в системе, 16 встроенных шрифтов (с кириллицей), свой шрифт и размер для интерфейса.
- **Заглянуть внутрь** (macOS) — быстрый просмотр содержимого папок, архивов (zip, tar, 7z, rar …) и образов дисков (dmg, iso) без открытия и распаковки.
- **Быстрый просмотр в Finder** (macOS) — пробел на файле Markdown, YAML, CSV, лога, папке или архиве ZIP/TAR показывает содержимое без открытия Grizzly (для `.dmg`, `.7z` и `.rar` из-за песочницы Quick Look просмотр доступен внутри самого Grizzly).
- **Выбор программы по умолчанию** (macOS) — Настройки → Типы файлов назначают Grizzly для нужных расширений.
- **Встроенный FAQ и справка** — подробное руководство по разделам и категориям с поиском в левом нижнем углу боковой панели (под кнопкой **Настройки**), интерфейс на **русском и английском**.

Поддерживаемые расширения: `md markdown mdown txt text log json yaml yml csv tsv xml html htm ini conf toml tex rtf` и исходный код: `py pyw swift c h cpp cc cxx hpp hh hxx cs js mjs cjs jsx ts tsx css scss php go rs java kt kts sql sh bash zsh rb`.

## Быстрый старт

1. Скачайте файл для своей платформы со [страницы релиза](https://github.com/Slipcast-dev/Grizzly/releases/latest).
2. Следуйте инструкции по установке в [Документации](Документация/01-Описание-проекта.md).
3. Откройте файл (`⌘O` / `Ctrl+O`) или перетащите его в окно. Для пробы есть файлы в [`samples/`](samples).

## Горячие клавиши

| Действие | macOS | Windows / Linux |
|---|---|---|
| Открыть | `⌘O` | `Ctrl+O` |
| Сохранить | `⌘S` | `Ctrl+S` |
| Закрыть вкладку | `⌘W` | `Ctrl+W` |
| Выделить всё / копировать | `⌘A` / `⌘C` | `Ctrl+A` / `Ctrl+C` |
| Отменить / повторить | `⌘Z` / `⇧⌘Z` | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Поиск / далее / ранее | `⌘F` / `⌘G` / `⇧⌘G` | `Ctrl+F` / `Ctrl+G` / `Ctrl+Shift+G` |
| Найти во всех файлах | `⇧⌘F` | `Ctrl+Shift+F` |
| Перейти к строке | `⌘L` | `Ctrl+L` |
| Печать | `⌘P` | `Ctrl+P` |
| Следующая / предыдущая вкладка | `⇧⌘]` / `⇧⌘[` | `Ctrl+Shift+]` / `Ctrl+Shift+[` |
| Два файла рядом | `⌘\` | `Ctrl+\` |
| Пользователь / Разработчик (Win/Linux: Чтение / Исходник / Правка) | `⌥⌘1` / `⌥⌘2` | `Ctrl+Alt+1` / `2` / `3` |
| Сохранить как… | `⇧⌘S` | `Ctrl+Shift+S` |
| Обновить файл | `⌘R` | `Ctrl+R` |
| Крупнее / мельче | `⌘+` / `⌘-` | `Ctrl++` / `Ctrl+-` |

Подробнее — в [описании проекта](Документация/01-Описание-проекта.md).

## Приватность и безопасность

В Grizzly нет телеметрии и аккаунтов. Единственное обращение к сети — проверка обновлений через публичный API GitHub Releases (при запуске и в *Настройки → Обновления*); обновление устанавливается только с GitHub по HTTPS и сверяется с SHA-256 из описания релиза (релиз без суммы не устанавливается). Интерфейс версий для Windows и Linux
выполняется в изолированном (sandbox) процессе с context isolation и строгим Content-Security-Policy. О
уязвимостях сообщайте приватно — см. [SECURITY.md](SECURITY.md).

## Сборка из исходников

```bash
# macOS (достаточно Command Line Tools)
./scripts/build-app.sh && ./scripts/make-dmg.sh

# Windows-порт (Electron, portable .exe)
cd electron && npm ci && npm run dist

# Linux-порт (Electron, AppImage + .deb)
cd electron && npm ci && npm run dist:linux
```

Подробности по сборке, тестам и архитектуре: [Документация](Документация/README.md) · [Handoff для разработчиков и агентов](Документация/03-Handoff-для-агентов.md).

## Участие в проекте

Issues и pull request’ы приветствуются — сначала прочитайте [CONTRIBUTING.md](CONTRIBUTING.md) и
[Кодекс поведения](CODE_OF_CONDUCT.md).

## Лицензия

[Проприетарная лицензия Grizzly](LICENSE) © 2026 Slipcast-dev. Изменять и распространять приложение без письменного согласия автора запрещено.
