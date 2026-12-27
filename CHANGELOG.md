# Changelog

All notable changes are documented here. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

## [4.2.0] - 2026-12-27 — Forest

One release for macOS, Windows and Linux. Assets include two macOS disk images, a portable Windows executable, an AppImage and a Debian package.

### Fixed

- Corrected Electron wikilink and backlink navigation, line-ending labels, library file icons, inline tag filters and favorites notifications.
- Restored authorized tabs and history after restart. Existing library entries and recovery drafts are retained when a file needs to be opened again to grant access.
- Made Markdown task markers interactive in Electron and retained supported image references.
- Bounded library search work in Electron, released editor history on tab close and reduced repeated parsing in Markdown previews.
- Hardened TAR parsing and file replacement detection on macOS. Finder Quick Look handles folders, ZIP and uncompressed TAR, with other supported archives and disk images available in the app.
- Fixed SwiftPM compilation and isolated PDF rendering. Inline code and link targets retain their text in exported HTML.

### Security and release

- The Electron main process owns separate read and write grants and checks canonical paths. PDF rendering does not access external resources.
- Update installation requires a verifiable publisher. Unverified builds use manual installation.
- The release workflow runs CI, verifies the macOS bundles, builds all five release assets and includes their SHA-256 checksums. The Developer ID build path signs Quick Look before the enclosing app.

## [4.1.0] - 2026-12-08 — Forest

> Release **4.1.0 Forest** for macOS and Windows, accompanied by **Grizzly Linux 2.0.0** (`AppImage` and `.deb` for x64).

### Added
- **Built-in bilingual FAQ** (macOS, Windows & Linux): new **FAQ** button in the bottom-left sidebar right below **Settings**, with 8 categorized sections and live search in both Russian and English.
- **Finder Quick Look for folders & archives** (macOS): `GrizzlyQuickLook.appex` now registers folders (`public.folder`), archives (`zip`, `tar`, `tar.gz`, `7z`, `rar`, `xar`, `pkg`), and disk images (`dmg`, `iso`), with pure-Swift sandbox-safe ZIP/TAR readers and collapsible HTML tree rendering.

### Changed
- **Compact centered Settings**: Settings now opens sized to its content and centered on screen (never fullscreen) on both macOS and Windows/Linux.
- **Sidebar layout**: moved the **Settings** button from the top toolbar to the bottom-left corner of the sidebar right below **Tags**, followed by **FAQ**.
- **Electron 45.6.1**: updated Electron from `45.3.3` to `45.6.1` for Windows and Linux builds.

### Removed
- **Glass effect** (macOS): completely removed the translucent window / glass effect option from code, settings, localization, and documentation.

## [4.0.0] - 2026-12-08 — Forest

> Major release **4.0.0 Forest** for macOS and Windows, accompanied by the inaugural **Grizzly Linux 1.0.0** release (`AppImage` and `.deb` for x64).

### Added
- **Linux 1.0.0 release (`linux-v1.0.0`)**: official x64 `AppImage` (`Grizzly-1.0.0-x86_64.AppImage`) and Debian/Ubuntu `.deb` (`Grizzly-1.0.0-amd64.deb`) packages, desktop entry integration, and Linux `.AppImage` update discovery.
- **Full-text library search** (`⌘⇧F` / `Ctrl+Shift+F`, macOS & Windows/Linux): search across all files in the virtual library with match snippets and jump-to-line (`SearchEngine.swift`, `LibrarySearchView.swift`, `file:searchInFiles`).
- **Markdown extras**: callouts (`> [!NOTE/TIP/WARNING/IMPORTANT/CAUTION]`), YAML frontmatter metadata card & `tags:` indexing, `[[wikilinks]]` with autocomplete and **Backlinks**, clickable footnotes (`[^1]`), and one-click **Copy** buttons with language badges on code blocks.
- **Productivity & writing modes**: **Go to Line** (`⌘L` / `Ctrl+L`), **Focus Mode**, **Typewriter scrolling**, **Sync Scroll** in split view, **Pinned tabs** (`Pin`), **Templates & Daily Note**, **Print** (`⌘P` / `Ctrl+P`), and **Copy as HTML / Rich Text**.
- **Compare two open files**: side-by-side line diff between any two open tabs using the new Myers `O((N+M)D)` diff engine.
- **CSV / TSV sorting & filtering**: non-destructive column sorting and live row filtering in both macOS (`CSVTableView.swift`) and Electron.
- **Log Tail mode**: `Tail` toggle in the status bar for `.log` files that auto-scrolls to the newest line on updates.
- **Electron feature parity**: Markdown formatting toolbar in Edit mode and dynamic **Smart Folders** by `#tag` and file type.

### Changed
- **Performance & architecture**:
  - Async file I/O (`fs.promises`) in Electron main process and `fileio.js`.
  - Event-driven OS file watching (`DispatchSource` in `FileWatcher.swift` on macOS, `fs.watch` in Electron) replacing aggressive disk polling.
  - Windowed virtual scrolling (`>2000` rows) in Electron source/CSV views and cached `wordCount` on macOS.
  - Myers `O((N+M)D)` diff algorithm in `LineDiff.swift` and `core.js`.
  - Modularized Electron UI (`ui-helpers.js`, `ui-sidebar.js`, `ui.js`, `ui-dialogs.js`) and extracted `AppState+Recovery.swift`.
- **UI & accessibility polish**: keyboard navigation (`↑/↓/Enter/Esc`) and ARIA attributes in dialogs, click-away backdrops on macOS overlays, richer status bar (`LF`/`CRLF`, reading time, live `Ln/Col`), wheel horizontal scrolling on the tab bar, and recent files in the empty state.

### Fixed
- **Markdown table alignment** (macOS & Windows/Linux): fixed column skewing in `LiveStyler.swift` (uniform regular pipe font, empty cells `||`, trailing hidden marks, subpixel threshold), `MarkdownParser.swift`, `RichFormat.swift`, `core.js`, and CSS table layout.
- **Electron CSS variables**: fixed undefined theme variables (`--line`, `--secondary`, `--text`, `--codebg`, `--mono-font`) across modals and panels.
- **CI & test coverage**: added shared cross-platform test vectors (`tests/fixtures/core-vectors.json`), localization sync checks (`tests/i18n.test.cjs`), hardened Electron smoke test (`xvfb-run` in CI).

## [3.0.1] - 2026-12-01 — Forest

> Security, data-safety and reliability update in the **3.x «Forest»** line for both macOS and Windows, plus consolidated project documentation.

### Fixed
- **Save conflict protection** (macOS & Windows): saving checks whether the file on disk changed since it was loaded; on conflict the draft is persisted to crash recovery and the user is offered *Compare…* or *Save a Copy…* instead of overwriting external edits.
- **Crash recovery with unavailable sources** (macOS & Windows): drafts whose original file is missing or temporarily unreachable (e.g. a disconnected external drive) are no longer auto-deleted; the user is offered to save a copy, keep the draft, or delete it explicitly.
- **Atomic file replacement safety** (macOS & Windows): removed the destructive in-place write fallback when atomic replacement fails; the original file and draft stay intact and the user is offered to save a copy.
- **Tab reload race** (Windows/Electron): `reload()` re-resolves the tab index by ID after async reading and discards stale reloads, preventing tab duplication or overwriting adjacent tabs.
- **Unicode case-insensitive search/replace** (Windows/Electron): match offsets are computed in the original string via Unicode `RegExp`, fixing index drift on characters whose lowercase length expands (e.g. `İxy`).

### Security
- **Electron IPC hardening**: `trusted(e)` checks the exact `index.html` URL and live main window frame; read and write file permissions are tracked separately (`file:read` no longer grants write access).
- **macOS update signature check**: `UpdateManager` verifies `codesign --verify --deep --strict` and checks `TeamIdentifier` continuity (when the installed app is signed with a Team ID) before removing quarantine.
- **CI dependency audit**: removed `--omit=dev` from `npm audit --audit-level=high` so Electron and build dependencies are audited.

### Changed
- **Quick Look bounded read** (macOS): `FileLoader.readPrefix(_:maxBytes:)` reads only the preview prefix via `FileHandle` without loading entire huge files into memory.
- **Documentation**: consolidated project documentation into `Документация/` (project overview, prompt & specification, and agent handoff guide) and removed legacy `docs/` and `electron/README.md`.

## [3.0.0] - 2026-11-24 — Forest

> The first release of the **3.x «Forest»** line, in both apps: macOS and Windows. Every 3.x version carries the name *Forest*.

### Changed
- **One sidebar header.** The three icon tabs and the row of four action buttons are gone. The filter field has a **+** menu (new file, open, new folder, smart folder on macOS, save as), and a text switch *Files · Recent · Favorites* sits under it. The tag section starts folded (macOS); everything else is in the command palette.
- **Tables in User mode stay on one line** (macOS): cells use the text font, a table wider than the pane is shrunk to fit and anything that still does not fit is cut off with “…” (Developer mode shows the full text). Rows no longer wrap and fall apart, which was most visible on macOS 13.
- The installed version is shown with the line name: *3.0.0 Forest*.

### Security
- A ⌘-click on a link opens only `http`, `https` and `mailto` addresses; a click on an attachment never launches an application or a script, it only shows it in Finder.

### Removed
- **Update patches** (`AppPatch`, `BinaryDelta`, `make-patch`): the app is a few megabytes, so the updater always downloads the full image and verifies its SHA-256. Less code in the most sensitive part of the app.
- Unused code: the old Markdown renderer view, `Syntax.highlight`, `highlightBlock`, `isStateful`, `showTag`, `tagExists`.

## [2.1.1] - 2026-11-19

> A fix for the **macOS** app. The Windows build is version-aligned and unchanged.

### Fixed
- **Recently opened → Clear** (macOS 13): the button no longer closes the app. The section with the button stays on screen, the clearing runs after the click ends, and it now asks for a confirmation like the *Files* list does.

## [2.1.0] - 2026-11-19

> Everything below is in both apps: macOS and Windows.

### Added
- **Find and replace**: *Replace* and *Replace All*, *Match case*, *Whole word* and *Regular expression* (with `$1` groups in the replacement; a pattern may match across lines). An invalid pattern is shown in red. *Replace All* is a single step of Undo.
- **Outline**: a button with the headings of the open file: Markdown, TeX, INI, YAML and HTML headings, and the classes and functions of source code. A click scrolls to the line.
- **Compare with the file on disk**: when a file changes on disk while it has unsaved edits, the banner offers *Compare…* with a line diff and a three-way merge (your edits and the disk's changes are combined; real conflicts are marked `<<<<<<<` / `=======` / `>>>>>>>`), or keep your text, or take the disk version.
- **Export to HTML and PDF** (*File* menu): the open document as a self-contained page, or as a paginated PDF.
- **Command palette** (`⌘⇧P` / `Ctrl+Shift+P`): commands, open tabs, the headings of the open file and the files of the sidebar in one list.
- **Crash recovery**: unsaved text is copied to the app's data folder and offered back at the next launch.
- **New highlighted languages**: Go, Rust, Java, Kotlin, SQL, Shell and Ruby (also inside fenced Markdown blocks).
- **Encodings**: KOI8-R and CP866 are detected next to Windows-1251 (the reading that looks most like Russian wins) and written back unchanged.

### Changed
- **Line endings are kept as they are**: a file with mixed `\r\n`, `\n` and `\r` endings is saved with them again; lines added by editing use the file's usual ending.
- Saving keeps symbolic links and permissions (macOS: also Finder tags): the file is replaced safely instead of re-created.
- Files over 2 MB open without syntax colors; files over 200 MB are refused with a message instead of freezing the app.
- Listing archives and disk images (macOS) is limited in depth and name length, ignores `..` in paths and caps the amount of output read.

## [2.0.0] - 2026-11-09

> Major release: Grizzly is distributed under its own proprietary license (since 1.4.2), and the sidebar can be emptied in one step. The Windows build is version-aligned and gets the same *Clear* button.

### Added
- **Clear the sidebar list**: the *Files* section of the sidebar has a *Clear* button that removes every file and folder from the list in one step, after a confirmation. The files on disk are not touched; open library files are closed.

## [1.4.2] - 2026-11-03

### Changed
- **License**: Grizzly is now under the proprietary Grizzly Proprietary License instead of MIT. Modifying and redistributing the app without the author's written consent is prohibited. The license is shown in *Settings → Updates*, in the README, in the app bundle and in the repository.

## [1.4.1] - 2026-11-02

> The fixes are in the **macOS** app. The Windows build is version-aligned and unchanged.

### Fixed
- **Themes** (macOS): Light, Dark and *Same as system* now change the whole app (sidebar, toolbar, Settings and panels), not only the document area, so nothing stays in the previous scheme; *Same as system* follows the system switch, also the automatic one.
- **Window shrinking into the Dock** (macOS): a file opened from Finder while another is already open no longer minimizes the window; the window comes back to the front.

## [1.4.0] - 2026-11-01

> Both new features are in the **macOS** app. The Windows build is version-aligned and keeps the feature set of 1.3.0.

### Added
- **Smart folders** (macOS): the *New folder* button of the sidebar opens a menu with *New Folder* and *Smart Folder…*. A smart folder (folder-and-gear icon, as in Apple Notes) has a settings sheet with a name, tags (all or any of them), file types and a sort order (name, file type, date opened). Files come into the folder by themselves as soon as a chosen `#tag` appears in their text, or by type alone when no tag is set; the sheet shows how many files fit. Files stay where they are, deleting the folder never removes them, tags renamed or deleted are updated in the rules.
- **Look inside folders, archives and disk images** (macOS): Space on a folder of the sidebar (or *Quick Look* in its menu) lists its contents with sizes. Opening or dropping a `.zip`, `.tar(.gz/.bz2/.xz)`, `.7z`, `.rar`, `.jar`, `.pkg`, `.iso` or `.dmg` shows the same list instead of opening a tab. Nothing is unpacked; a `.dmg` is attached read-only, hidden from Finder and detached again at once.

## [1.3.0] - 2026-10-31

> **Updating from 1.2.2 or older:** those versions can get stuck on "Installing…" (fixed in this release). If that happens, quit Grizzly
> and install this version from the `.dmg` by hand once; updates from 1.3.0 onward do not have the problem.
>
> The new editing, formatting, attachment and sidebar features are in the **macOS** app. The Windows build is version-aligned
> and keeps the feature set of 1.2.2.

### Added
- **Update patches** (macOS): a release can carry `Grizzly-patch-<from>-to-<to>-<arch>.zip` with only the files that changed (binaries as deltas). An app on exactly that version downloads the patch instead of the whole `.dmg`; every file of the result is checked against the manifest, and any mismatch falls back to the full image. `scripts/make-patch.sh` builds the patch.
- **Two modes instead of three**: *User* and *Developer* replace Reading / Source / Edit. *User* edits the text with the formatting code hidden: headings, bold, italic, highlights, lists with real markers, check boxes you can click (the ticked item moves to the end of its list, see *Settings → Text*), quotes with a bar, dividers, bordered tables, and an arrow next to Title and Heading lines that folds the section. *Developer* shows the file exactly as it is: all the markup, syntax colors, line numbers and bookmarks. The file is plain Markdown in both.
- **Formatting** (Markdown): a bar above the editor, a *Format* menu and the right-click menu (also modes, font, size and settings) with Title / Heading / Subheading / Body / Monospaced, bold, italic, underline, strikethrough, five soft highlight colors (violet, pink, orange, mint, blue), alignment, bulleted, dashed and numbered lists, check lists, quotes, a divider and tables (insert, add or delete rows and columns, move them, convert back to text). Return continues a list.
- **Attachments** (Markdown): photos, videos, PDF files, any files and links to web pages from the paperclip button, the *Format → Insert* menu, the right-click menu, by dragging files onto the text, or by pasting (a copied picture or screenshot too; a web address pasted over selected text makes it a link). Files are copied next to the document into `<name>.assets` (very large ones are referenced in place) and written as ordinary Markdown. User mode shows the picture, a video preview with a play button, a PDF card with its first page, a file card; a click opens a video, PDF or file (a photo opens on a double click), ⌘-click opens a web link. Right-click an attachment to open, reveal or delete it.
- **Each pane has its own mode** in split view (User on one side, Developer on the other, so the code and the result are side by side) and **the divider between the panes can be dragged** (double-click makes the panes equal; the width is remembered).
- **Folders inside folders** in the sidebar (create inside a folder, move by drag and drop or *Move to…*); *Add folder* mirrors the whole directory tree.
- **Open a folder**: the *Open* dialog accepts folders; the folder appears in the sidebar with its supported files.
- **Fonts**: 16 popular families with Cyrillic come with the app (PT Sans, PT Serif, Inter, Roboto, Open Sans, Lato, Montserrat, Source Sans 3, Fira Sans, IBM Plex Sans / Serif, Lora, Playfair Display, JetBrains Mono, Fira Code, Source Code Pro; SIL Open Font License) and appear in *Settings → Text*.
- **Several folders and files at once** in the sidebar: ⌘-click and ⇧-click pick rows, and the right-click menu, drag and drop and the Delete key then act on all of them (move into a folder, update from disk, open, expand or collapse, remove). Removing asks once for the whole selection.
- **Interface font**: *Settings → Appearance* sets the font and the size (10–20 pt) of the sidebar, tabs, panels and settings. Menus of macOS and the window title stay in the system font.
- The **Tags** section of the sidebar can be folded and its height changed by dragging its upper edge.
- A **Settings button** (gear) at the right end of the toolbar.

### Changed
- In Markdown, `- item` is a dashed list and `* item` / `+ item` a bulleted one (both used to look the same).

### Fixed
- **Deleting a folder** in the sidebar removes it together with its subfolders and the files inside (after a question when it is not empty). The files on disk are never touched. Before, what was inside moved up a level.
- **Speed with big libraries**: the app no longer freezes when a folder with thousands of files is added or the library holds many files. Adding a folder is one step done in the background (it used to rewrite the whole library for every file), the sidebar keeps its folder lists and counts ready instead of recounting them on each redraw, the *Tags* and *Move to…* menus of the rows are built when clicked (they were built for every row at once), the library is saved a moment after the last change instead of on every one, subfolders of an added folder start collapsed, and the editor repaints the text only when it or a setting really changed (it did on every update of the window). Folders named `node_modules`, `Pods` and the like are skipped (at most 5000 files per folder); `#14b1f2`-like color codes are not taken for tags.
- **Open a folder**: the *Open* dialog no longer greys folders out; a folder is added to the sidebar with its supported files (other files in it are ignored).
- **The Settings button** in the toolbar opens the Settings window.
- **Update stuck on "Installing…"**: the app now quits for the restart even when AppKit declines to (a sheet or panel is open), and the helper tools run with a time limit.

## [1.2.2] - 2026-10-30

### Fixed
- **Updating from inside the app**: a dropped or slow connection no longer ends with "couldn't install". The download is retried up to five times and continues where it stopped; the message now says what went wrong. The macOS helper that swaps the app keeps the old copy until the new one is in place and writes a log (`grizzly-update.log` in the temporary folder).

### Added
- **The app comes back where you left it after an update**: open tabs, the active tab, split view, the Reading / Source / Edit mode and the scroll position are restored after the automatic restart (macOS and Windows).

## [1.2.1] - 2026-10-30

### Security
- **Updates**: a release without a published SHA-256 is no longer installed (macOS and Windows). Every redirect must stay on GitHub, download size is capped at 500 MB, and the Windows helper script is written to a private temporary folder.
- **Windows**: saving is limited to files you opened, created or picked in a dialog; all IPC handlers verify the calling page; files over 100 MB are not read; the library file is size-checked; DevTools are disabled in the packaged app; the page can no longer request device permissions; the Content-Security-Policy also forbids `object`, `base` and form submission.
- CodeQL workflow uses the same `checkout` version as CI.

## [1.2.0] - 2026-10-30

### Added
- **Check for updates** (*Settings → Updates*): asks GitHub for the latest release, says whether a newer version is out and, if so, downloads and installs it from inside the app (macOS: replaces the app from the `.dmg`; Windows: replaces the portable `.exe`). The SHA-256 from the release notes is verified when present, downloads are limited to GitHub over HTTPS. The check also runs silently on every launch and only speaks up when there is something new.
- **Spelling and grammar check** (Russian and English) in Edit mode for Markdown, TXT, RTF and TeX, with underlined mistakes (macOS: system checker with grammar; Windows: spelling with suggestions in the context menu). Switch in *Settings → Text*.
- **Tags**: create, rename and delete tags, assign them from a file's context menu, see all tags as chips at the bottom of the sidebar, click a tag to list its files. `#tag` in the search field searches tags.
- **Emoji**: an emoji button in Edit mode; saving a file in an 8-bit encoding (Windows-1251, ISO-8859-1) that cannot hold emoji offers UTF-8 instead of failing.

### Changed
- The sidebar filter is now **Search files**: it matches the beginning of a file or folder name, or of any word in it.
- Closing the window with unsaved edits asks about every changed file: save, don't save or cancel (macOS and Windows).

### Fixed
- **Tags appear while you type** (after a short pause), no save needed; discarding the edits takes them back. Tag names may contain **emoji** (`#🍕`, `#идея💡`).
- **Edit mode buttons**: *Undo* (reverts one step at a time: a word, a deletion, a paste) and *Save* share the look of the other buttons, with icons; the status line is gone.
- **Notifications**: short pop-ups for saving, copying, creating a file, reloading, tags, bookmarks and favorites.
- **Reading and Source are real text views**: drag across lines and paragraphs, `⌘A` / `Ctrl+A` selects everything, `⌘C` copies it (macOS; replaces the earlier overlay). Source keeps its line numbers and bookmarks.
- **Tags work like in Apple Notes**: a `#hashtag` written in a Markdown / text file is a tag of that file. Tags are colored in the text (Reading, Source, Edit) and a click on one lists the files that carry it. Typing `#` in Edit mode suggests the known tags. The sidebar tag browser has *All Tags* and chips you can combine (several tags show files that have all of them). *Rename Tag* and *Delete Tag* change the tag in the text of every file that uses it (after a confirmation; RTF files and files with unsaved edits are skipped). The library is scanned at launch.
- The emoji button moved to the rightmost spot of the toolbar.
- **Find** works in Edit mode too (hits are highlighted in the text being edited).
- macOS: after saving in Edit mode the text no longer disappears until the mode is switched.
- macOS: ⌘A in Reading and Source selects the whole document, ⌘C copies all of it (also *View → Select All Text*).

## [1.1.0] - 2026-10-30

### Added
- **Syntax highlighting for programming languages**: Python, Swift, C / C++, C#, JavaScript (JSX), TypeScript (TSX), CSS / SCSS and PHP, next to the existing JSON, YAML, INI/TOML, XML/HTML, TeX and log coloring. Keywords, types, literals, numbers, strings, comments, decorators / attributes, preprocessor lines and CSS properties follow the current theme. Multi-line block comments, triple-quoted strings and template literals are tracked across lines. Fenced code blocks in Markdown (```` ```python ````, `cpp`, `cs`, `js`, ...) use the same colors, and macOS colors the text live in Edit mode.
- **Syntax highlighting settings** (*Settings → Syntax highlighting*): one switch for everything and a switch per language, with *Turn On All* / *Turn Off All*.
- **New file** (`⌘N` / `Ctrl+N`, also a sidebar button): choose name, folder and format; the file is created from a small template and opens in Edit mode.
- Source-code extensions are supported: `py pyw swift c h cpp cc cxx hpp hh hxx cs js mjs cjs jsx ts tsx css scss php`. On macOS Grizzly is offered under *Open With* for them without claiming them as the default app. Sample files for every language are in `samples/`.
- **Hover and press effects on every button**: a soft tint of the theme's accent color on hover, a stronger tint and a small shrink while pressed.

### Changed
- **Settings are split into sections** (Appearance, Text, Syntax highlighting, Files, Language, and File types on macOS): a list on the left, cards on the right. The window can be resized in width and height, long sections scroll, scrollbars are always visible on Windows.
- **File actions live in the sidebar**: one row of equal buttons — New File, Open File, New Folder, Save As…. *Add Folder from Disk…* is in the File menu (`⇧⌘O` / `Ctrl+Shift+O`). The Reading / Source / Edit switch is centered at the top of the window.
- Sidebar and toolbar controls share one set of sizes and corner radii.

### Fixed
- **Select all**: the whole text of an open file can be selected at once (rows are lazily built only for files over 4000 lines). *View → Copy All Text* (`⌥⌘C`) copies the document; `Ctrl+A` on Windows.
- **Window size is remembered** between launches (macOS).
- The *Format* row of the Save As / New File dialog is centered like the other rows.

## [0.4.0] - 2026-10-30

### Added
- **Language setting**: *Settings → Language* — *Follow System*, Русский or English. On first launch (and until you choose) the interface follows the system language: Russian on a Russian system, English otherwise. macOS offers a restart after a change; Windows switches instantly, including the menu.

### Changed
- macOS: the app now has a single window (`LSMultipleInstancesProhibited`, no automatic window tabbing); a file opened while Grizzly is running always becomes a tab in that window. Windows already behaved this way (single-instance lock).
- macOS: the fallback language is now English for any system language other than Russian (development region `en`).

## [0.3.3] - 2026-10-29

### Fixed
- **History is kept**: files you opened stay in *Recent* after they are removed from the sidebar. The history is now stored separately from the library; opening an entry shows the file in a tab without adding it back to the sidebar. Entries can be removed one by one from the context menu, and *Clear* empties the list. Existing recents are migrated.
- **Save As…**: the name field no longer comes pre-filled with the extension. It holds just the name and the format chosen in the list is added on save, so saving as another format no longer means erasing the old extension first (an extension typed by hand still wins).
- macOS (Intel / x64): a file opened from Finder (double click, *Open With*) now opens in the app on launch. Files are accepted through every route the system may use (app delegate, scene `onOpenURL`) and queued until the app has started.

### Changed
- **Windows portable build is updated to 0.3.3** (was 0.2.1) and now has everything from 0.3.x: Save As…, the hardened file IPC, and the history fix above.

## [0.3.2] - 2026-10-29

### Added
- **Save As…** (toolbar button, `⇧⌘S` / `Ctrl+Shift+S`): saves a copy of the current file, including unsaved edits, in any supported format (Markdown, Text, JSON, YAML, CSV/TSV, Log, XML, HTML, INI/TOML, TeX, RTF) and in a place you choose. The open document is not changed.
- macOS: files opened from Finder (double click, Open With) or the Dock open as tabs in the existing window, and launch the app with the file when it is not running. The built-in extensions are now declared with the default handler rank.
- Unit tests and CI (`scripts/test.sh`, `.github/workflows/ci.yml`); `VERSION` is the single source of the version number.

### Security
- Quick Look: quotes are escaped in rendered Markdown and only `http`, `https` and `mailto` links are clickable.
- Windows: the main process now accepts file IPC only from the app's own page and only for absolute paths with supported extensions.

## [0.3.1] - 2026-10-28

### Fixed
- macOS: the Quick Look preview no longer spins forever; the extension is now declared as a data-based preview.
- Docs: troubleshooting for the Quick Look extension (listed twice in System Settings, preview not showing).

## [0.3.0] - 2026-10-28

### Added
- macOS: **Quick Look extension** — press Space on Markdown, YAML, CSV/TSV and log files in Finder to see them formatted, without opening Grizzly. Enable it in System Settings → Login Items & Extensions → Quick Look.
- macOS: **Settings → File types** — make Grizzly the default app for any supported extension with one click (or for all of them), and add your own extensions.
- macOS: Grizzly declares generic text and source-code types, so it can be chosen as the default app for extensions beyond the built-in list.

### Notes
- Use 0.3.1 or later: the Quick Look preview in 0.3.0 never finished loading.
- This release is macOS-only. The Windows portable build is unchanged and stays at 0.2.1.

## [0.2.1] - 2026-10-27

### Fixed
- A new sidebar folder is now created when the name field loses focus (not only on Return); previously an unconfirmed name vanished when switching sections, and the folder could not be opened, renamed, deleted or receive files.
- Clicking a folder row anywhere expands or collapses it.

## [0.2.0] - 2026-10-27

### Added
- Toolbar **Open** button (menu: open file, add folder from disk).
- Folders from disk: files of a directory and its subdirectories are added to the sidebar; "Refresh from folder" and "Show in Finder" in the folder menu; folders can be dropped into the window.
- Quick Look: Space or the context menu previews a sidebar file without opening it (system Quick Look on macOS, a text preview on Windows).

### Fixed
- Sidebar rows now react to clicks on the file name, not only at the row edges.
- Folder context menu (rename, delete) works on the whole folder row.

## [0.1.0] - 2026-10-27

First public release.

### Added
- Reading, source and edit modes for Markdown and text; CSV/TSV tables; syntax colors for JSON, YAML, INI/TOML, XML/HTML, TeX and logs.
- Line bookmarks, find with live highlighting, tabs, two files side by side.
- Virtual library with folders, recents and favorites.
- Live reload when files change on disk.
- Seven themes, light / dark / system appearance, font and size settings.
- Russian and English interface.
- Builds: macOS Apple Silicon (`.dmg`), macOS Intel (`.dmg`), Windows x64 portable (`.exe`).

[0.3.2]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.3.2
[0.3.1]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.3.1
[0.3.0]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.3.0
[0.2.1]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.2.1
[0.2.0]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.2.0
[0.1.0]: https://github.com/Slipcast-dev/Grizzly/releases/tag/v0.1.0
