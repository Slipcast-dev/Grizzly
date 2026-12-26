import SwiftUI

/// Detailed, categorized FAQ and user guide in Russian and English.
struct FAQView: View {
    @EnvironmentObject private var prefs: Preferences
    @Environment(\.dismiss) private var dismiss
    @State private var selectedCategory: String = FAQData.categories.first?.id ?? "overview"
    @State private var query = ""

    private var isRussian: Bool {
        if prefs.language == .ru { return true }
        if prefs.language == .en { return false }
        return Bundle.main.preferredLocalizations.first?.hasPrefix("ru") ?? true
    }

    private var categories: [FAQCategory] { FAQData.categories }

    private var currentCategory: FAQCategory {
        categories.first(where: { $0.id == selectedCategory }) ?? categories[0]
    }

    private var filteredMatches: [(category: FAQCategory, item: FAQItem)] {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return [] }
        var out: [(FAQCategory, FAQItem)] = []
        for cat in categories {
            for item in cat.items {
                let title = isRussian ? item.questionRu : item.questionEn
                let body = isRussian ? item.answerRu : item.answerEn
                let catTitle = isRussian ? cat.titleRu : cat.titleEn
                if title.lowercased().contains(q) || body.lowercased().contains(q) || catTitle.lowercased().contains(q) {
                    out.append((cat, item))
                }
            }
        }
        return out
    }

    var body: some View {
        let theme = prefs.theme
        let ru = isRussian

        VStack(spacing: 0) {
            // Header with title, search bar, and close button
            HStack(spacing: 12) {
                Image(systemName: "questionmark.circle.fill")
                    .font(.system(size: 18))
                    .foregroundColor(theme.accent)
                Text(ru ? "Справка и FAQ" : "Help & FAQ")
                    .font(AppFont.title3.weight(.semibold))
                Spacer()
                HStack(spacing: 6) {
                    Image(systemName: "magnifyingglass").foregroundColor(.secondary)
                    TextField(ru ? "Поиск по FAQ" : "Search FAQ", text: $query)
                        .textFieldStyle(.plain)
                    if !query.isEmpty {
                        Button { query = "" } label: { Image(systemName: "xmark.circle.fill") }
                            .buttonStyle(.plain)
                            .foregroundColor(.secondary)
                    }
                }
                .padding(.horizontal, 10)
                .frame(width: 220, height: 28)
                .background(RoundedRectangle(cornerRadius: 7).fill(Color.primary.opacity(0.07)))

                Button { dismiss() } label: { Image(systemName: "xmark") }
                    .buttonStyle(HoverButtonStyle(size: .compact))
                    .help(ru ? "Закрыть" : "Close")
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 12)

            Divider()

            HStack(spacing: 0) {
                // Category list on the left
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(categories) { cat in
                        Button {
                            selectedCategory = cat.id
                            query = ""
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: cat.symbol).frame(width: 18)
                                Text(ru ? cat.titleRu : cat.titleEn).lineLimit(1)
                                Spacer(minLength: 0)
                            }
                            .padding(.horizontal, 10)
                        }
                        .buttonStyle(HoverButtonStyle(size: .row, selected: query.isEmpty && selectedCategory == cat.id))
                    }
                    Spacer()
                }
                .padding(12)
                .frame(width: 232)
                .background(Color.primary.opacity(0.04))

                Divider()

                // Right scrollable content
                ScrollView(.vertical) {
                    VStack(alignment: .leading, spacing: 14) {
                        if !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            let hits = filteredMatches
                            Text(ru ? "Результаты поиска (\(hits.count))" : "Search results (\(hits.count))")
                                .font(AppFont.title2.weight(.semibold))
                            if hits.isEmpty {
                                Text(ru ? "Ничего не найдено. Попробуйте другой запрос." : "Nothing found. Try another search term.")
                                    .foregroundColor(.secondary)
                            } else {
                                ForEach(hits.indices, id: \.self) { idx in
                                    let entry = hits[idx]
                                    faqCard(
                                        title: ru ? entry.item.questionRu : entry.item.questionEn,
                                        subtitle: ru ? entry.category.titleRu : entry.category.titleEn,
                                        body: ru ? entry.item.answerRu : entry.item.answerEn
                                    )
                                }
                            }
                        } else {
                            let cat = currentCategory
                            Text(ru ? cat.titleRu : cat.titleEn)
                                .font(AppFont.title2.weight(.semibold))
                            Text(ru ? cat.summaryRu : cat.summaryEn)
                                .font(AppFont.callout)
                                .foregroundColor(.secondary)
                            ForEach(cat.items) { item in
                                faqCard(
                                    title: ru ? item.questionRu : item.questionEn,
                                    subtitle: nil,
                                    body: ru ? item.answerRu : item.answerEn
                                )
                            }
                        }
                    }
                    .padding(22)
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .scrollIndicators(.visible)
            }
        }
        .environment(\.theme, theme)
        .environment(\.font, AppFont.body)
        .frame(width: 780, height: 560)
    }

    private func faqCard(title: String, subtitle: String?, body: String) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let subtitle {
                Text(subtitle)
                    .font(AppFont.caption.weight(.semibold))
                    .foregroundColor(.secondary)
            }
            Text(title)
                .font(AppFont.headline)
            Text(body)
                .font(AppFont.callout)
                .foregroundColor(.primary.opacity(0.9))
                .fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color.primary.opacity(0.04)))
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.primary.opacity(0.10)))
    }
}

struct FAQItem: Identifiable {
    let id: String
    let questionRu: String
    let answerRu: String
    let questionEn: String
    let answerEn: String
}

struct FAQCategory: Identifiable {
    let id: String
    let symbol: String
    let titleRu: String
    let summaryRu: String
    let titleEn: String
    let summaryEn: String
    let items: [FAQItem]
}

enum FAQData {
    static let categories: [FAQCategory] = [
        FAQCategory(
            id: "overview",
            symbol: "sparkles",
            titleRu: "Обзор и старт",
            summaryRu: "Что такое Grizzly, какие форматы поддерживаются и как быстро начать работу.",
            titleEn: "Overview & Start",
            summaryEn: "What Grizzly is, supported formats, and how to get started quickly.",
            items: [
                FAQItem(
                    id: "what-is-grizzly",
                    questionRu: "Что умеет Grizzly?",
                    answerRu: "Grizzly — это быстрая и спокойная читалка и редактор для Markdown, обычного текста, таблиц CSV/TSV, логов, конфигураций и исходного кода. Приложение работает полностью локально, не требует аккаунтов и не собирает телеметрию.",
                    questionEn: "What can Grizzly do?",
                    answerEn: "Grizzly is a fast, distraction-free reader and editor for Markdown, plain text, CSV/TSV tables, logs, config files, and source code. Everything runs locally with no accounts and no telemetry."
                ),
                FAQItem(
                    id: "formats",
                    questionRu: "Какие форматы файлов поддерживаются?",
                    answerRu: "Документы и данные: Markdown (.md, .markdown, .mdown), текст (.txt, .text), логи (.log), RTF (.rtf), TeX (.tex), таблицы (.csv, .tsv), JSON, YAML (.yaml, .yml), конфиги (.ini, .conf, .toml), XML и HTML.\n\nИсходный код с подсветкой синтаксиса: Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS/SCSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell (sh/bash/zsh) и Ruby.",
                    questionEn: "Which file formats are supported?",
                    answerEn: "Documents & data: Markdown (.md, .markdown, .mdown), plain text (.txt, .text), logs (.log), RTF (.rtf), TeX (.tex), tables (.csv, .tsv), JSON, YAML (.yaml, .yml), configs (.ini, .conf, .toml), XML, and HTML.\n\nSource code with syntax highlighting: Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS/SCSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell (sh/bash/zsh), and Ruby."
                ),
                FAQItem(
                    id: "open-create",
                    questionRu: "Как открыть или создать файл?",
                    answerRu: "• Открыть файл или папку: нажмите ⌘O, кнопку «+» в боковой панели или просто перетащите файл/папку в окно.\n• Создать новый файл: ⌘N или меню «+» → «Новый файл».\n• Ежедневная заметка: меню «Файл» → «Ежедневная заметка…» создаёт файл YYYY-MM-DD.md с готовым шаблоном задач и заметок.",
                    questionEn: "How do I open or create a file?",
                    answerEn: "• Open a file or folder: press ⌘O, click the “+” button in the sidebar, or drag and drop files/folders into the window.\n• Create a new file: press ⌘N or choose “+” → “New File”.\n• Daily Note: File → “Daily Note…” creates a dated YYYY-MM-DD.md file with a ready-to-use tasks and notes template."
                ),
                FAQItem(
                    id: "privacy-updates",
                    questionRu: "Приватность и обновления",
                    answerRu: "В Grizzly нет трекеров, рекламы и облачной синхронизации. Единственное обращение к сети — проверка обновлений через GitHub Releases (при запуске и в Настройки → Обновления). Новые версии скачиваются по HTTPS и проверяются по контрольной сумме SHA-256.",
                    questionEn: "Privacy and updates",
                    answerEn: "Grizzly has no trackers, ads, or cloud accounts. The only network request is checking GitHub Releases for updates (at launch and in Settings → Updates). Updates download over HTTPS and are verified against their SHA-256 checksum."
                ),
            ]
        ),
        FAQCategory(
            id: "modes",
            symbol: "doc.richtext",
            titleRu: "Режимы и правка",
            summaryRu: "Режимы «Пользователь» и «Разработчик», безопасное сохранение, кодировки и восстановление.",
            titleEn: "Modes & Editing",
            summaryEn: "User and Developer modes, safe saving, encodings, and crash recovery.",
            items: [
                FAQItem(
                    id: "user-mode",
                    questionRu: "Режим «Пользователь» (⌥⌘1)",
                    answerRu: "Показывает Markdown сразу в оформленном виде без видимых символов разметки: заголовки, жирный и курсив, списки с маркерами, кликабельные галочки задач, цитаты, выноски, разделители, таблицы с рамками и сворачиваемые разделы. Правка происходит прямо в этом виде, а панель форматирования сверху позволяет менять стиль текста, вставлять таблицы, списки, ссылки и вложения.",
                    questionEn: "User Mode (⌥⌘1)",
                    answerEn: "Displays Markdown cleanly without raw syntax characters: headings, bold/italic, bullet/numbered lists, clickable task checkboxes, quotes, callouts, dividers, bordered tables, and collapsible sections. You edit directly in this view using the formatting bar for styles, lists, tables, links, and attachments."
                ),
                FAQItem(
                    id: "dev-mode",
                    questionRu: "Режим «Разработчик» (⌥⌘2)",
                    answerRu: "Показывает исходный текст файла таким, какой он есть на диске: с полной разметкой, моноширинным шрифтом, подсветкой синтаксиса для 15 языков и форматов данных, номерами строк и закладками по клику на номер строки.",
                    questionEn: "Developer Mode (⌥⌘2)",
                    answerEn: "Shows the exact raw file text as stored on disk with full markup, monospace typography, syntax highlighting for 15 programming languages and data formats, line numbers, and clickable line bookmarks."
                ),
                FAQItem(
                    id: "safe-save",
                    questionRu: "Кодировки, окончания строк и безопасное сохранение",
                    answerRu: "При сохранении (⌘S) Grizzly сохраняет исходную кодировку файла (UTF-8 с BOM и без, UTF-16, Windows-1251, KOI8-R, CP866, ISO-8859-1) и тип окончаний строк (LF / CRLF / CR). Запись выполняется атомарно, а команда «Сохранить как…» (⇧⌘S) позволяет сохранить копию в другом формате или месте.",
                    questionEn: "Encodings, line endings, and safe saving",
                    answerEn: "Saving (⌘S) preserves the original encoding (UTF-8 with/without BOM, UTF-16, Windows-1251, KOI8-R, CP866, ISO-8859-1) and line endings (LF / CRLF / CR). Writes are atomic, and “Save As…” (⇧⌘S) lets you save a copy in another location or format."
                ),
                FAQItem(
                    id: "spell-recovery",
                    questionRu: "Орфография, отмена и восстановление после сбоя",
                    answerRu: "• Проверка орфографии и грамматики (русский и английский) работает в Markdown, TXT, RTF и TeX и автоматически отключается в исходном коде.\n• Черновики несохранённых правок автоматически сохраняются для восстановления после внезапного закрытия.\n• Выполненные пункты списков задач могут автоматически переноситься в конец списка (настраивается в разделе «Текст»).",
                    questionEn: "Spellcheck, undo, and crash recovery",
                    answerEn: "• Russian and English spelling and grammar checking works in Markdown, TXT, RTF, and TeX and stays off in source code.\n• Unsaved edits are automatically backed up as recovery drafts in case of an unexpected quit.\n• Checked task items can automatically move to the bottom of their list (configurable in Settings → Text)."
                ),
            ]
        ),
        FAQCategory(
            id: "markdown",
            symbol: "text.badge.checkmark",
            titleRu: "Markdown, таблицы и логи",
            summaryRu: "Выноски, YAML frontmatter, вики-ссылки, вложения, CSV/TSV и режим Tail для логов.",
            titleEn: "Markdown, Tables & Logs",
            summaryEn: "Callouts, YAML frontmatter, wikilinks, attachments, CSV/TSV, and Log Tail mode.",
            items: [
                FAQItem(
                    id: "md-extensions",
                    questionRu: "Расширения Markdown: выноски, frontmatter, сноски и код",
                    answerRu: "• Выноски (Callouts): используйте > [!NOTE], > [!TIP], > [!WARNING], > [!IMPORTANT] или > [!CAUTION].\n• YAML frontmatter: блок --- в начале файла отображается аккуратной карточкой, а поле tags: автоматически индексируется в систему тегов.\n• Сноски: кликабельные сноски [^1] для быстрого перехода.\n• Блоки кода: подсветка синтаксиса по языку и кнопка «Копировать».",
                    questionEn: "Markdown extensions: callouts, frontmatter, footnotes & code",
                    answerEn: "• Callouts: use > [!NOTE], > [!TIP], > [!WARNING], > [!IMPORTANT], or > [!CAUTION].\n• YAML frontmatter: a leading --- block renders as a neat metadata card, and its tags: field is indexed automatically.\n• Footnotes: clickable [^1] footnote references.\n• Code blocks: language-aware syntax highlighting with a Copy button."
                ),
                FAQItem(
                    id: "wikilinks",
                    questionRu: "Вики-ссылки [[Заметка]] и обратные ссылки (Backlinks)",
                    answerRu: "Связывайте заметки между собой с помощью [[Название заметки]] или [[Название|Подпись]]. При вводе [[ работает автодополнение по файлам библиотеки. Для каждого файла доступны обратные ссылки (Backlinks) — список всех документов, которые ссылаются на текущий.",
                    questionEn: "Wikilinks [[Note]] and Backlinks",
                    answerEn: "Link notes together using [[Note Name]] or [[Note Name|Display Text]]. Typing [[ triggers autocomplete across your library. Backlinks show all other documents that reference the current note."
                ),
                FAQItem(
                    id: "attachments",
                    questionRu: "Вложения (фото, видео, PDF, файлы)",
                    answerRu: "Вставляйте изображения, видео, PDF и любые файлы через кнопку скрепки на панели форматирования, перетаскиванием в документ или вставкой картинки из буфера обмена. Вложения сохраняются рядом с документом в папке <имя_файла>.assets.",
                    questionEn: "Attachments (images, video, PDF, files)",
                    answerEn: "Insert photos, videos, PDFs, or any file via the formatting bar paperclip, drag & drop, or pasting an image from the clipboard. Attachments are stored neatly beside the document in a <filename>.assets folder."
                ),
                FAQItem(
                    id: "csv-logs",
                    questionRu: "Таблицы CSV / TSV и режим «Хвост лога» (Tail)",
                    answerRu: "• CSV / TSV: разделитель (запятая, точка с запятой, табуляция) определяется автоматически. Нажмите на заголовок столбца для сортировки или используйте строку фильтра — исходный файл при этом не изменяется.\n• Логи (.log): в строке состояния доступен переключатель Tail — при обновлении файла окно автоматически прокручивается к новым записям внизу.",
                    questionEn: "CSV / TSV tables and Log Tail mode",
                    answerEn: "• CSV / TSV: delimiters (comma, semicolon, tab) are detected automatically. Click any column header to sort or type in the filter box to filter rows without modifying the file.\n• Logs (.log): toggle Tail in the status bar to automatically scroll to the bottom as new lines arrive."
                ),
            ]
        ),
        FAQCategory(
            id: "library",
            symbol: "folder",
            titleRu: "Библиотека, папки и теги",
            summaryRu: "Виртуальная библиотека, смарт-папки, #теги и быстрый просмотр.",
            titleEn: "Library, Folders & Tags",
            summaryEn: "Virtual library, smart folders, #tags, and Quick Look previews.",
            items: [
                FAQItem(
                    id: "virtual-library",
                    questionRu: "Как устроена боковая панель и виртуальная библиотека?",
                    answerRu: "Боковая панель имеет три вкладки: «Файлы», «Недавние» и «Избранное». Вы можете создавать вложенные папки, перетаскивать в них файлы и выделять сразу несколько строк (⌘-клик, ⇧-клик). Организация виртуальная — удаление из библиотеки не удаляет файлы с диска.",
                    questionEn: "How do the sidebar and virtual library work?",
                    answerEn: "The sidebar has three tabs: Files, Recent, and Favorites. You can create nested folders, drag files between them, and multi-select rows (⌘-click, ⇧-click). Organization is virtual — removing items from the library never deletes files from disk."
                ),
                FAQItem(
                    id: "smart-folders",
                    questionRu: "Смарт-папки",
                    answerRu: "Создайте смарт-папку через кнопку «+» → «Смарт-папка…». Задайте условия по #тегам (все теги или любой из них) и/или по типам файлов, а также сортировку. Подходящие файлы автоматически собираются внутри смарт-папки, оставаясь на своих местах.",
                    questionEn: "Smart Folders",
                    answerEn: "Create a smart folder via “+” → “Smart Folder…”. Set rules by #tags (match all or any) and/or file types, plus sorting order. Matching files appear automatically inside the smart folder while staying in their original locations."
                ),
                FAQItem(
                    id: "tags",
                    questionRu: "Теги (#хештеги)",
                    answerRu: "Напишите #тег (поддерживаются и эмодзи) в тексте файла или в YAML frontmatter — он сразу появится в панели «Теги» внизу слева. Клик по тегу фильтрует список файлов (можно выбрать несколько тегов одновременно). В контекстном меню тега его можно переименовать или удалить сразу во всех файлах.",
                    questionEn: "Tags (#hashtags)",
                    answerEn: "Write #tag (emoji supported) in any file or in YAML frontmatter and it appears in the Tags panel at the bottom-left. Click tags to filter the file list (multiple tags can be combined). Right-click a tag to rename or delete it across all files."
                ),
                FAQItem(
                    id: "quicklook",
                    questionRu: "Быстрый просмотр (Quick Look) и «Заглянуть внутрь»",
                    answerRu: "• Внутри Grizzly: нажмите Пробел на файле в боковой панели для быстрого просмотра, на папке — чтобы заглянуть внутрь без открытия всех файлов, или откройте/перетащите архив (zip, tar, tar.gz, 7z, rar, pkg…) или образ диска (dmg, iso), чтобы увидеть дерево содержимого с размерами без распаковки.\n• В Finder (macOS Quick Look): пробел показывает оформленный просмотр Markdown, YAML, CSV, логов, а также дерево содержимого папок и архивов ZIP/TAR. Форматы, требующие монтирования или внешних утилит (dmg, 7z, rar), ограничены песочницей Quick Look — откройте их в Grizzly для полного просмотра.\n• Если расширение не срабатывает после обновления, включите «Grizzly Quick Look» в Системные настройки → Объекты входа и расширения → Просмотр и выполните в терминале qlmanage -r.",
                    questionEn: "Quick Look and Peek Inside",
                    answerEn: "• Inside Grizzly: press Space on a sidebar file for Quick Look, on a folder to inspect its contents without opening every file, or open/drop an archive (zip, tar, tar.gz, 7z, rar, pkg…) or disk image (dmg, iso) to browse its file tree and sizes without extracting.\n• In Finder (macOS Quick Look): pressing Space previews formatted Markdown, YAML, CSV, logs, plus folder trees and ZIP/TAR archive contents. Formats that require mounting or external tools (dmg, 7z, rar) are restricted by the macOS Quick Look sandbox — open them in Grizzly for full inspection.\n• If Finder doesn’t pick up the extension after an update, enable “Grizzly Quick Look” in System Settings → Login Items & Extensions → Quick Look and run qlmanage -r in Terminal."
                ),
            ]
        ),
        FAQCategory(
            id: "tabs",
            symbol: "rectangle.split.2x1",
            titleRu: "Вкладки и сравнение",
            summaryRu: "Закрепление вкладок, два файла рядом и разрешение конфликтов с диском.",
            titleEn: "Tabs, Split & Compare",
            summaryEn: "Pinned tabs, side-by-side panes, and resolving disk conflicts.",
            items: [
                FAQItem(
                    id: "tabs-pin",
                    questionRu: "Вкладки и закрепление (Pin)",
                    answerRu: "Каждый открытый файл открывается во вкладке. Через контекстное меню вкладки её можно закрепить (закреплённые вкладки не закрываются по ⌘W и держатся слева), открыть в правой панели или закрыть все остальные вкладки.",
                    questionEn: "Tabs and Pinning",
                    answerEn: "Each open file appears as a tab. Right-click a tab to pin it (pinned tabs stay on the left and won’t close with ⌘W), open it in the right pane, or close other tabs."
                ),
                FAQItem(
                    id: "split-view",
                    questionRu: "Два файла рядом (Split View)",
                    answerRu: "Нажмите ⌘\\ или кнопку разделения на верхней панели, чтобы открыть две панели рядом. У каждой панели свой режим просмотра (например, «Разработчик» слева и «Пользователь» справа), разделитель можно перетаскивать мышью (двойной клик возвращает 50/50). ⌥-клик по файлу или вкладке открывает его сразу в правой панели.",
                    questionEn: "Two Files Side by Side (Split View)",
                    answerEn: "Press ⌘\\ or click the split toolbar button to view two panes side by side. Each pane has its own view mode (e.g., Developer on the left, User on the right), and the divider is draggable (double-click to reset 50/50). Option-click a file or tab to open it directly in the right pane."
                ),
                FAQItem(
                    id: "watch-merge",
                    questionRu: "Отслеживание изменений и слияние конфликтов",
                    answerRu: "Grizzly мгновенно отслеживает изменения открытых файлов на диске. Если файл изменился внешней программой, появится баннер с выбором: обновить с диска, оставить ваш текст или нажать «Сравнить…» для наглядного трёхстороннего слияния (алгоритм Майерса).",
                    questionEn: "File watching and conflict merging",
                    answerEn: "Grizzly watches open files for external disk changes in real time. If another app modifies an open file, a banner lets you reload from disk, keep your text, or click “Compare…” for a visual three-way merge using Myers diff."
                ),
            ]
        ),
        FAQCategory(
            id: "search",
            symbol: "magnifyingglass",
            titleRu: "Поиск, навигация и экспорт",
            summaryRu: "Поиск и замена, поиск по всей библиотеке, оглавление, закладки, палитра команд и экспорт.",
            titleEn: "Search, Navigation & Export",
            summaryEn: "Find & replace, library search, outline, bookmarks, command palette, and export.",
            items: [
                FAQItem(
                    id: "find-replace",
                    questionRu: "Поиск и замена в документе и по библиотеке",
                    answerRu: "• Поиск в файле: ⌘F (следующее совпадение — ⌘G, предыдущее — ⇧⌘G). Поддерживаются учёт регистра, поиск целых слов, регулярные выражения (Regex) и замена.\n• Поиск во всех файлах библиотеки: ⇧⌘F — мгновенный полнотекстовый поиск с переходом к нужной строке.\n• Фильтр боковой панели: ищет по началу имени или любого слова в названии; введите #слово для фильтра по тегам.",
                    questionEn: "Find & Replace in document and across library",
                    answerEn: "• Find in file: ⌘F (next: ⌘G, previous: ⇧⌘G). Supports case sensitivity, whole words, regular expressions, and replace.\n• Search all library files: ⇧⌘F for fast full-text search with direct jump to the matching line.\n• Sidebar filter: matches the start of names or any word; type #word to filter by tags."
                ),
                FAQItem(
                    id: "navigation",
                    questionRu: "Оглавление, закладки, переход к строке и палитра команд",
                    answerRu: "• Оглавление: кнопка списка на верхней панели показывает заголовки Markdown или объявления в коде для быстрого перехода.\n• Закладки: в режиме «Разработчик» нажмите на номер строки, чтобы поставить закладку; список всех закладок файла открывается кнопкой закладки на панели инструментов.\n• Перейти к строке: ⌘L.\n• Палитра команд: ⇧⌘P — единый быстрый поиск по всем командам, открытым вкладкам, заголовкам и файлам библиотеки.",
                    questionEn: "Outline, Bookmarks, Go to Line, and Command Palette",
                    answerEn: "• Outline: the outline button in the toolbar lists Markdown headings or code declarations for quick jumping.\n• Bookmarks: in Developer mode, click any line number to toggle a bookmark; open the Bookmarks button in the toolbar to jump between them.\n• Go to Line: ⌘L.\n• Command Palette: ⇧⌘P gives instant keyboard access to all commands, open tabs, headings, and library files."
                ),
                FAQItem(
                    id: "export-print",
                    questionRu: "Экспорт в HTML/PDF, печать и копирование как HTML",
                    answerRu: "В меню «Файл» и в палитре команд доступны:\n• Экспорт в HTML — сохраняет автономную HTML-страницу.\n• Экспорт в PDF — сохраняет аккуратный PDF-документ.\n• Копировать как HTML — копирует оформленный текст для вставки в письма, заметки или редакторы.\n• Печать — ⌘P.",
                    questionEn: "Export to HTML/PDF, Print, and Copy as HTML",
                    answerEn: "Available in the File menu and Command Palette:\n• Export to HTML — saves a self-contained HTML page.\n• Export to PDF — saves a cleanly formatted PDF document.\n• Copy as HTML — copies rich formatted content ready to paste into email or other editors.\n• Print — ⌘P."
                ),
            ]
        ),
        FAQCategory(
            id: "settings",
            symbol: "gearshape",
            titleRu: "Настройки и оформление",
            summaryRu: "Темы, шрифты, подсветка синтаксиса, язык интерфейса и ассоциации файлов.",
            titleEn: "Settings & Appearance",
            summaryEn: "Themes, fonts, syntax highlighting, interface language, and file associations.",
            items: [
                FAQItem(
                    id: "themes-fonts",
                    questionRu: "Темы и шрифты",
                    answerRu: "Доступно 7 цветовых тем (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark) с переключением светлого, тёмного или системного режима. Встроено 16 шрифтов с поддержкой кириллицы; шрифт и размер текста документа и шрифт самого интерфейса настраиваются независимо.",
                    questionEn: "Themes and fonts",
                    answerEn: "Choose from 7 color themes (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark) with Light, Dark, or System mode. 16 Cyrillic-ready fonts are bundled; document typography and UI font/size can be customized independently."
                ),
                FAQItem(
                    id: "syntax-lang-types",
                    questionRu: "Подсветка, язык и приложение по умолчанию",
                    answerRu: "• Подсветка синтаксиса: можно включать или отключать целиком и отдельно для каждого языка.\n• Язык интерфейса: Русский, English или «Как в системе» (Настройки → Язык).\n• Типы файлов: в разделе Настройки → Типы файлов можно назначить Grizzly программой по умолчанию для нужных расширений.",
                    questionEn: "Syntax highlighting, language, and default app",
                    answerEn: "• Syntax highlighting: toggle globally or individually per language.\n• Interface language: Russian, English, or System default (Settings → Language).\n• File types: in Settings → File Types, set Grizzly as the default app for chosen file extensions."
                ),
            ]
        ),
        FAQCategory(
            id: "shortcuts",
            symbol: "keyboard",
            titleRu: "Горячие клавиши",
            summaryRu: "Основные сочетания клавиш для быстрой работы в Grizzly на macOS.",
            titleEn: "Keyboard Shortcuts",
            summaryEn: "Essential keyboard shortcuts for working fast in Grizzly on macOS.",
            items: [
                FAQItem(
                    id: "keys-files",
                    questionRu: "Файлы и вкладки",
                    answerRu: "⌘N — Новый файл\n⌘O — Открыть файл или папку\n⇧⌘O — Добавить папку с диска\n⌘S — Сохранить\n⇧⌘S — Сохранить как…\n⌘P — Печать\n⌘W — Закрыть вкладку\n⇧⌘] / ⇧⌘[ — Следующая / предыдущая вкладка\n⌘\\ — Два файла рядом (Split View)\n⌘R — Обновить файл с диска",
                    questionEn: "Files & Tabs",
                    answerEn: "⌘N — New file\n⌘O — Open file or folder\n⇧⌘O — Add folder from disk\n⌘S — Save\n⇧⌘S — Save As…\n⌘P — Print\n⌘W — Close tab\n⇧⌘] / ⇧⌘[ — Next / previous tab\n⌘\\ — Two files side by side (Split View)\n⌘R — Reload file from disk"
                ),
                FAQItem(
                    id: "keys-search-view",
                    questionRu: "Поиск, режимы и масштаб",
                    answerRu: "⌘F — Найти в файле\n⌘G / ⇧⌘G — Найти далее / ранее\n⇧⌘F — Найти во всех файлах\n⌘L — Перейти к строке\n⇧⌘P — Палитра команд\n⌥⌘1 — Режим «Пользователь»\n⌥⌘2 — Режим «Разработчик»\n⌘+ / ⌘- — Увеличить / уменьшить шрифт\n⌘, — Настройки",
                    questionEn: "Search, Modes & Zoom",
                    answerEn: "⌘F — Find in file\n⌘G / ⇧⌘G — Find next / previous\n⇧⌘F — Search in all files\n⌘L — Go to line\n⇧⌘P — Command Palette\n⌥⌘1 — User mode\n⌥⌘2 — Developer mode\n⌘+ / ⌘- — Increase / decrease font size\n⌘, — Settings"
                ),
                FAQItem(
                    id: "keys-format",
                    questionRu: "Форматирование Markdown",
                    answerRu: "⌘B — Жирный\n⌘I — Курсив\n⌘U — Подчёркнутый\n⇧⌘X — Зачёркнутый\n⇧⌘T / ⇧⌘H / ⇧⌘J — Название / Заголовок / Подзаголовок\n⇧⌘7 / ⇧⌘8 / ⇧⌘9 — Маркированный / штриховой / нумерованный список\n⇧⌘L — Список задач\n⌘' — Цитата\n⌥⌘T — Вставить таблицу",
                    questionEn: "Markdown Formatting",
                    answerEn: "⌘B — Bold\n⌘I — Italic\n⌘U — Underline\n⇧⌘X — Strikethrough\n⇧⌘T / ⇧⌘H / ⇧⌘J — Title / Heading / Subheading\n⇧⌘7 / ⇧⌘8 / ⇧⌘9 — Bullet / dash / numbered list\n⇧⌘L — Checklist\n⌘' — Blockquote\n⌥⌘T — Insert table"
                ),
            ]
        ),
    ]
}
