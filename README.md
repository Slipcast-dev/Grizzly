<p align="center">
  <img src="resources/assets/banner.svg" alt="Grizzly — a fast, calm reader and editor for Markdown and text" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Slipcast-dev/Grizzly/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/Slipcast-dev/Grizzly?style=for-the-badge&color=ff9f0a"></a>
  <a href="https://github.com/Slipcast-dev/Grizzly/releases"><img alt="Total downloads" src="https://img.shields.io/github/downloads/Slipcast-dev/Grizzly/total?style=for-the-badge&color=34c759&label=downloads"></a>
  <a href="LICENSE"><img alt="License: Proprietary" src="https://img.shields.io/badge/license-Proprietary-7fd4c1?style=for-the-badge"></a>
  <a href="https://github.com/Slipcast-dev/Grizzly/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Slipcast-dev/Grizzly/ci.yml?branch=main&style=for-the-badge&label=CI"></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-4a9eff?style=for-the-badge">
  <img alt="Languages" src="https://img.shields.io/badge/UI-EN%20%7C%20RU-c9b6f5?style=for-the-badge">
</p>

<p align="center">
  <b>English</b> · <a href="README.ru.md">Русский</a> · <a href="Документация/README.md">Documentation</a> · <a href="CHANGELOG.md">Changelog</a>
</p>

---

**Grizzly** is a small reader and editor for Markdown, plain-text and source-code files (with syntax highlighting for Python, Swift,
C/C++, C#, JavaScript, TypeScript, CSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell and Ruby). It opens a document, shows it the way you
would like to read it, lets you format it without seeing a line of markup, and gets out of the way. The macOS app is native
(SwiftUI); the Windows and Linux apps are an Electron port (see the [changelog](CHANGELOG.md) for what is macOS-only).

<p align="center">
  <img src="resources/assets/features.svg" alt="Features: format and read Markdown, User and Developer modes, tabs and split view, themes and languages" width="100%">
</p>

## Download

<p align="center">
  <img src="resources/assets/downloads.svg" alt="Downloads: macOS Apple Silicon, macOS Intel, Windows x64, Linux x64" width="100%">
</p>

Get macOS and Windows builds from the **[latest release](https://github.com/Slipcast-dev/Grizzly/releases/latest)**, and Linux builds from the **[Linux 2.0.0 release](https://github.com/Slipcast-dev/Grizzly/releases/tag/linux-v2.0.0)** (all builds on [Releases](https://github.com/Slipcast-dev/Grizzly/releases)).

| Platform | File | Notes |
|---|---|---|
| macOS 13+, Apple Silicon | `Grizzly-4.1.0-arm64.dmg` | Drag *Grizzly* to *Applications* |
| macOS 13+, Intel | `Grizzly-4.1.0-x64.dmg` | Drag *Grizzly* to *Applications* |
| Windows 10/11, x64 | `Grizzly-4.1.0-portable.exe` | Portable, no installer |
| Linux, x64 (AppImage) | `Grizzly-2.0.0-x86_64.AppImage` | `chmod +x` and run (portable) |
| Linux, Debian / Ubuntu x64 | `Grizzly-2.0.0-amd64.deb` | `sudo apt install ./Grizzly-2.0.0-amd64.deb` |

> [!IMPORTANT]
> The builds are **not code-signed or notarized**. macOS Gatekeeper and Windows SmartScreen will warn on first
> launch. See [Documentation](Документация/01-Описание-проекта.md) for the exact steps, and verify the SHA-256 checksums
> published in the release notes before running anything you downloaded.

## Features

- **User and Developer modes** (macOS) — *User* edits the text with the formatting code hidden: it looks the way it reads (headings, bold, lists with real markers, clickable check boxes, quotes, callouts, dividers, bordered tables, folding sections). *Developer* shows the file exactly as it is: all the markup, line numbers, clickable line **bookmarks** (kept between sessions) and syntax colors for **Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell and Ruby** (also inside fenced Markdown blocks) as well as JSON, YAML, INI/TOML, XML/HTML, TeX and logs. In split view each pane has its own mode, and the divider between the panes can be dragged. (Windows & Linux: Reading / Source / Edit, with a Markdown formatting toolbar, Focus mode, Typewriter scrolling, and Sync Scroll.)
- **Formatting & Markdown extras** — callouts (`> [!NOTE/TIP/WARNING/IMPORTANT/CAUTION]`), YAML frontmatter metadata & tag indexing, `[[wikilinks]]` with autocomplete and **Backlinks**, clickable footnotes (`[^1]`), and one-click **Copy** buttons on code blocks. The file stays plain Markdown.
- **Attachments** (macOS) — photos, videos, PDF files, any files and links to web pages: from the paperclip, by drag and drop or by pasting a picture. Files are copied next to the document into `<name>.assets`.
- **New file, Templates & Daily Note** — `⌘N` / `Ctrl+N`, plus dated Daily Notes and starter templates.
- **Saving keeps the file as it was** — the original encoding (UTF-8 with/without BOM, UTF-16, Windows-1251,
  KOI8-R, CP866, ISO-8859-1) and line endings (`LF` / `CRLF` / `CR`) are preserved (a file that cannot hold emoji is offered UTF-8). *Undo* steps back one word at a time; spelling and grammar are checked in Russian and English (Markdown, TXT, RTF, TeX).
- **CSV / TSV tables** with automatic delimiter detection, non-destructive column sorting and live row filtering.
- **Log Tail mode** — toggle `Tail` in the status bar of `.log` files to auto-scroll to the latest line on updates.
- **Save As…** — save a copy in any supported format and location, without touching the original.
- **Find, replace & library-wide search** — in-file search with live highlighting, match case, whole word and regex; full-text **Search in All Files** (`⌘⇧F` / `Ctrl+Shift+F`); **Go to Line** (`⌘L` / `Ctrl+L`); **outline**; **command palette** (`⌘⇧P` / `Ctrl+Shift+P`).
- **Export, Print & Copy as HTML** — export to HTML and PDF, print (`⌘P` / `Ctrl+P`), copy rendered HTML/Rich Text, and **crash recovery** of unsaved text.
- **Diff & disk conflicts** — Myers `O((N+M)D)` diff and three-way merge when a file changes under your unsaved edits, plus comparing any two open files.
- **Search files** by the beginning of a name or of any word in it (files and folders).
- **Tags like in Apple Notes** — `#hashtags` (emoji allowed) and frontmatter `tags:` are indexed automatically: colored in the text, suggested while typing, listed in the sidebar; click one or several to filter; rename or delete a tag everywhere.
- **Notifications** for saving, copying, tags and other actions; an emoji picker button.
- **Updates** — *Settings → Updates* checks GitHub (also at every launch) and installs a new version from inside the app.
- **Tabs (with Pin tab)** and **two files side by side**.
- **Virtual library & Smart folders** — folders, favorites, and dynamic smart folders by `#tag` and file type on macOS, Windows, and Linux; history of recent files survives removing a file from the sidebar.
- **Live reload** — kernel file-system watching (`DispatchSource` / `fs.watch`) detects external edits immediately.
- **7 themes** (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark), light / dark / follow system, 16 built-in fonts (Cyrillic included) and a font and size of its own for the interface.
- **Look inside** (macOS) — a quick listing of the contents of folders, archives (zip, tar, 7z, rar …) and disk images (dmg, iso) without opening or unpacking them.
- **Quick Look in Finder** (macOS) — press Space on Markdown, YAML, CSV, log files, folders, or ZIP/TAR archives to preview them without opening Grizzly (for `.dmg`, `.7z`, and `.rar`, open/drop the file in Grizzly due to the Quick Look sandbox).
- **Default app picker** (macOS) — Settings → File types makes Grizzly the default app for chosen extensions.
- **Built-in FAQ & guide** — categorized, searchable reference in the bottom-left sidebar (below **Settings**) in **English and Russian**.

Supported extensions: `md markdown mdown txt text log json yaml yml csv tsv xml html htm ini conf toml tex rtf` and source code: `py pyw swift c h cpp cc cxx hpp hh hxx cs js mjs cjs jsx ts tsx css scss php go rs java kt kts sql sh bash zsh rb`.

## Quick start

1. Download the file for your platform from the [release page](https://github.com/Slipcast-dev/Grizzly/releases/latest).
2. Follow the installation steps in [Documentation](Документация/01-Описание-проекта.md).
3. Open a file (`⌘O` / `Ctrl+O`) or drag it onto the window. Try the files in [`samples/`](samples).

## Keyboard shortcuts

| Action | macOS | Windows / Linux |
|---|---|---|
| Open | `⌘O` | `Ctrl+O` |
| Save | `⌘S` | `Ctrl+S` |
| Close tab | `⌘W` | `Ctrl+W` |
| Find / next / previous | `⌘F` / `⌘G` / `⇧⌘G` | `Ctrl+F` / `Ctrl+G` / `Ctrl+Shift+G` |
| Find in all files | `⇧⌘F` | `Ctrl+Shift+F` |
| Go to line | `⌘L` | `Ctrl+L` |
| Print | `⌘P` | `Ctrl+P` |
| Next / previous tab | `⇧⌘]` / `⇧⌘[` | `Ctrl+Shift+]` / `Ctrl+Shift+[` |
| Two files side by side | `⌘\` | `Ctrl+\` |
| User / Developer (Win/Linux: Reading / Source / Edit) | `⌥⌘1` / `⌥⌘2` | `Ctrl+Alt+1` / `2` / `3` |
| Save As… | `⇧⌘S` | `Ctrl+Shift+S` |
| Reload file | `⌘R` | `Ctrl+R` |
| Select all / copy | `⌘A` / `⌘C` | `Ctrl+A` / `Ctrl+C` |
| Undo / redo | `⌘Z` / `⇧⌘Z` | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Larger / smaller text | `⌘+` / `⌘-` | `Ctrl++` / `Ctrl+-` |
| Bold / italic / underline (macOS) | `⌘B` / `⌘I` / `⌘U` | — |

More in [Documentation](Документация/01-Описание-проекта.md).

## Privacy and security

Grizzly has no telemetry and no accounts. Its only network access is the update check against the public GitHub Releases API (at launch and from *Settings → Updates*); a download is installed only from GitHub over HTTPS and is verified against the SHA-256 in the release notes (a release without one is refused). The Windows and Linux apps run their UI in a
sandboxed renderer with context isolation and a strict Content-Security-Policy. Report vulnerabilities
privately — see [SECURITY.md](SECURITY.md).

## Build from source

```bash
# macOS (Command Line Tools are enough)
./scripts/build-app.sh && ./scripts/make-dmg.sh

# Windows port (Electron, portable .exe)
cd electron && npm ci && npm run dist

# Linux port (Electron, AppImage + .deb)
cd electron && npm ci && npm run dist:linux
```

Details: [Documentation](Документация/README.md) · [Developer & Agent Handoff](Документация/03-Handoff-для-агентов.md).

## Contributing

Issues and pull requests are welcome — read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md) first.

## License

[Grizzly Proprietary License](LICENSE) © 2026 Slipcast-dev. Modifying or redistributing the app without the author's written consent is prohibited.
