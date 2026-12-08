/* Detailed, categorized bilingual (Russian & English) FAQ and user guide modal. */

const FAQ_CATEGORIES = [
  {
    id: 'overview',
    icon: 'info',
    title: { ru: 'Обзор и старт', en: 'Overview & Start' },
    summary: {
      ru: 'Что такое Grizzly, какие форматы поддерживаются и как быстро начать работу.',
      en: 'What Grizzly is, supported formats, and how to get started quickly.',
    },
    items: [
      {
        q: { ru: 'Что умеет Grizzly?', en: 'What can Grizzly do?' },
        a: {
          ru: 'Grizzly — быстрая и спокойная читалка и редактор для Markdown, обычного текста, таблиц CSV/TSV, логов, конфигураций и исходного кода. Приложение работает полностью локально, без аккаунтов и телеметрии.',
          en: 'Grizzly is a fast, distraction-free reader and editor for Markdown, plain text, CSV/TSV tables, logs, config files, and source code. Everything runs locally with no accounts and no telemetry.',
        },
      },
      {
        q: { ru: 'Какие форматы файлов поддерживаются?', en: 'Which file formats are supported?' },
        a: {
          ru: 'Документы и данные: Markdown (.md, .markdown, .mdown), текст (.txt, .text), логи (.log), RTF (.rtf), TeX (.tex), таблицы (.csv, .tsv), JSON, YAML (.yaml, .yml), конфиги (.ini, .conf, .toml), XML и HTML.\n\nИсходный код с подсветкой синтаксиса: Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS/SCSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell (sh/bash/zsh) и Ruby.',
          en: 'Documents & data: Markdown (.md, .markdown, .mdown), plain text (.txt, .text), logs (.log), RTF (.rtf), TeX (.tex), tables (.csv, .tsv), JSON, YAML (.yaml, .yml), configs (.ini, .conf, .toml), XML, and HTML.\n\nSource code with syntax highlighting: Python, Swift, C/C++, C#, JavaScript, TypeScript, CSS/SCSS, PHP, Go, Rust, Java, Kotlin, SQL, Shell (sh/bash/zsh), and Ruby.',
        },
      },
      {
        q: { ru: 'Как открыть или создать файл?', en: 'How do I open or create a file?' },
        a: {
          ru: '• Открыть файл или папку: нажмите Ctrl+O, кнопку «+» в боковой панели или перетащите файл/папку в окно.\n• Создать новый файл: Ctrl+N или «+» → «Новый файл».\n• Шаблоны и Ежедневная заметка: в палитре команд (Ctrl+Shift+P) и меню «Файл» доступны готовые шаблоны заметок и создание ежедневной заметки с текущей датой (YYYY-MM-DD.md).',
          en: '• Open a file or folder: press Ctrl+O, click “+” in the sidebar, or drag and drop files/folders into the window.\n• Create a new file: press Ctrl+N or choose “+” → “New File”.\n• Templates & Daily Note: use the Command Palette (Ctrl+Shift+P) or File menu to create notes from built-in templates or start a dated Daily Note (YYYY-MM-DD.md).',
        },
      },
      {
        q: { ru: 'Приватность и обновления', en: 'Privacy and updates' },
        a: {
          ru: 'В Grizzly нет трекеров, рекламы и облачной синхронизации. Единственное обращение к сети — проверка обновлений через GitHub Releases (при запуске и в Настройки → Обновления). Новые версии скачиваются по HTTPS и проверяются по контрольной сумме SHA-256.',
          en: 'Grizzly has no trackers, ads, or cloud accounts. The only network request is checking GitHub Releases for updates (at launch and in Settings → Updates). Updates download over HTTPS and are verified against their SHA-256 checksum.',
        },
      },
    ],
  },
  {
    id: 'modes',
    icon: 'docRich',
    title: { ru: 'Режимы и правка', en: 'Modes & Editing' },
    summary: {
      ru: 'Чтение, Исходник и Правка, режим фокуса, «печатная машинка», кодировки и сохранение.',
      en: 'Reading, Source, and Edit modes, Focus mode, Typewriter mode, encodings, and safe saving.',
    },
    items: [
      {
        q: { ru: 'Три режима работы: Чтение, Исходник и Правка', en: 'Three modes: Reading, Source, and Edit' },
        a: {
          ru: '• Чтение (Ctrl+Alt+1): показывает оформленный Markdown с заголовками, списками, кликабельными задачами, цитатами, выносками, таблицами и блоками кода.\n• Исходник (Ctrl+Alt+2): показывает исходный текст файла с номерами строк, подсветкой синтаксиса и закладками по клику на номер строки.\n• Правка (Ctrl+Alt+3): редактирование с панелью форматирования Markdown, проверкой орфографии, автоподсказкой #тегов и [[вики-ссылок]].',
          en: '• Reading (Ctrl+Alt+1): renders formatted Markdown with headings, lists, clickable task checkboxes, quotes, callouts, tables, and code blocks.\n• Source (Ctrl+Alt+2): shows raw file text with line numbers, syntax highlighting, and clickable line bookmarks.\n• Edit (Ctrl+Alt+3): edit with the Markdown formatting bar, spellcheck, and #tag / [[wikilink]] autocomplete.',
        },
      },
      {
        q: { ru: 'Режим фокуса, «Печатная машинка» и синхронная прокрутка', en: 'Focus mode, Typewriter mode, and Sync scroll' },
        a: {
          ru: 'Через палитру команд (Ctrl+Shift+P) или меню «Вид» можно включить:\n• Режим фокуса — скрывает боковую панель и лишние элементы, оставляя только текст.\n• Печатная машинка — удерживает редактируемую строку по центру экрана.\n• Синхронная прокрутка — синхронизирует прокрутку двух панелей в режиме «Два файла рядом».',
          en: 'Available from the Command Palette (Ctrl+Shift+P) or View menu:\n• Focus mode — hides the sidebar and distractions so only your text stays on screen.\n• Typewriter mode — keeps the active editing line vertically centered.\n• Sync scroll — keeps both panes scrolled together in Split View.',
        },
      },
      {
        q: { ru: 'Безопасное сохранение, кодировки и восстановление', en: 'Safe saving, encodings, and crash recovery' },
        a: {
          ru: 'При сохранении (Ctrl+S) Grizzly сохраняет исходную кодировку (UTF-8 с BOM и без, UTF-16, Windows-1251, KOI8-R, CP866, ISO-8859-1) и окончания строк (LF / CRLF / CR). Запись атомарная, «Сохранить как…» (Ctrl+Shift+S) создаёт копию, а черновики несохранённых правок автоматически сохраняются для восстановления после сбоя.',
          en: 'Saving (Ctrl+S) preserves the original encoding (UTF-8 with/without BOM, UTF-16, Windows-1251, KOI8-R, CP866, ISO-8859-1) and line endings (LF / CRLF / CR). Writes are atomic, “Save As…” (Ctrl+Shift+S) saves a copy, and unsaved drafts are backed up for crash recovery.',
        },
      },
      {
        q: { ru: 'Списки задач и проверка орфографии', en: 'Task lists and spellcheck' },
        a: {
          ru: '• В режиме чтения галочки списков задач (- [ ] / - [x]) кликабельны и сохраняются прямо в файл. Выполненные задачи могут автоматически переноситься в конец списка (Настройки → Текст).\n• Проверка орфографии (русский и английский) работает в режиме правки с подсказками в контекстном меню.',
          en: '• In Reading mode, task checkboxes (- [ ] / - [x]) are clickable and write directly back to the file. Completed tasks can automatically move to the bottom of the list (Settings → Text).\n• Spellcheck (Russian and English) highlights mistakes in Edit mode with suggestions in the context menu.',
        },
      },
    ],
  },
  {
    id: 'markdown',
    icon: 'code',
    title: { ru: 'Markdown, таблицы и логи', en: 'Markdown, Tables & Logs' },
    summary: {
      ru: 'Выноски, YAML frontmatter, вики-ссылки, сноски, CSV/TSV и режим Tail для логов.',
      en: 'Callouts, YAML frontmatter, wikilinks, footnotes, CSV/TSV tables, and Log Tail mode.',
    },
    items: [
      {
        q: { ru: 'Расширения Markdown: выноски, frontmatter, сноски и код', en: 'Markdown extensions: callouts, frontmatter, footnotes & code' },
        a: {
          ru: '• Выноски (Callouts): > [!NOTE], > [!TIP], > [!WARNING], > [!IMPORTANT], > [!CAUTION].\n• YAML frontmatter: блок --- в начале документа отображается аккуратной карточкой, а tags: индексируются автоматически.\n• Сноски: кликабельные ссылки [^1] для перехода к тексту сноски.\n• Блоки кода: подсветка синтаксиса по языку и кнопка «Копировать».',
          en: '• Callouts: > [!NOTE], > [!TIP], > [!WARNING], > [!IMPORTANT], > [!CAUTION].\n• YAML frontmatter: a leading --- block renders as a clean metadata card, and its tags: field is indexed automatically.\n• Footnotes: clickable [^1] footnote references.\n• Code blocks: language-aware syntax highlighting with a Copy button.',
        },
      },
      {
        q: { ru: 'Вики-ссылки [[Заметка]] и обратные ссылки (Backlinks)', en: 'Wikilinks [[Note]] and Backlinks' },
        a: {
          ru: 'Связывайте заметки с помощью [[Название заметки]] или [[Название|Подпись]]. При вводе [[ появляется автодополнение по файлам библиотеки. Обратные ссылки (Backlinks) показывают все документы, которые ссылаются на текущий файл.',
          en: 'Connect notes using [[Note Name]] or [[Note Name|Display Text]]. Typing [[ triggers autocomplete across your library. Backlinks show every document that links to the current file.',
        },
      },
      {
        q: { ru: 'Таблицы CSV / TSV: сортировка и фильтр', en: 'CSV / TSV tables: sorting and filtering' },
        a: {
          ru: 'Разделитель (запятая, точка с запятой, табуляция) определяется автоматически. Клик по заголовку столбца сортирует строки, а поле фильтра позволяет быстро отбирать нужные записи — исходный файл на диске не изменяется.',
          en: 'Delimiters (comma, semicolon, tab) are detected automatically. Click any column header to sort rows, or use the filter input to narrow down entries without altering the file on disk.',
        },
      },
      {
        q: { ru: 'Режим «Хвост лога» (Tail)', en: 'Log Tail mode' },
        a: {
          ru: 'Для файлов .log в строке состояния доступен переключатель Tail. Когда он включён, при поступлении новых строк в файл окно автоматически прокручивается вниз.',
          en: 'For .log files, a Tail toggle appears in the status bar. When enabled, the view automatically scrolls to the bottom whenever new lines are appended to the file.',
        },
      },
    ],
  },
  {
    id: 'library',
    icon: 'folder',
    title: { ru: 'Библиотека, папки и теги', en: 'Library, Folders & Tags' },
    summary: {
      ru: 'Виртуальная библиотека, смарт-папки, система #тегов и быстрый просмотр.',
      en: 'Virtual library, smart folders, #tags system, and Quick Look.',
    },
    items: [
      {
        q: { ru: 'Боковая панель и виртуальная библиотека', en: 'Sidebar and virtual library' },
        a: {
          ru: 'Три раздела сверху: «Файлы», «Недавние» и «Избранное». Вы можете создавать вложенные папки, перетаскивать файлы мышью и добавлять часто нужные документы в избранное. Структура виртуальная — удаление из библиотеки не удаляет файлы с диска.',
          en: 'Three top tabs: Files, Recent, and Favorites. Create nested folders, drag and drop files between them, and star frequently used documents. The organization is virtual — removing items from the library never deletes files on disk.',
        },
      },
      {
        q: { ru: 'Смарт-папки', en: 'Smart Folders' },
        a: {
          ru: 'Нажмите «+» → «Новая смарт-папка…», чтобы задать правила по #тегам (все теги или любой из них), типам файлов и сортировке. Подходящие файлы появляются в смарт-папке автоматически.',
          en: 'Click “+” → “New Smart Folder…” to configure rules by #tags (all or any), file types, and sort order. Matching files appear automatically inside the smart folder.',
        },
      },
      {
        q: { ru: 'Теги (#хештеги)', en: 'Tags (#hashtags)' },
        a: {
          ru: 'Напишите #тег в тексте документа или в frontmatter tags:, и он сразу появится в блоке «Теги» в левом нижнем углу. Клик по тегам фильтрует список файлов (можно выбрать несколько сразу). Правый клик по тегу позволяет переименовать или удалить его сразу во всех файлах.',
          en: 'Write #tag in any document or in frontmatter tags: and it appears in the Tags panel at the bottom-left. Click tags to filter the file list (combine multiple tags at once). Right-click a tag to rename or delete it across all files.',
        },
      },
      {
        q: { ru: 'Быстрый просмотр по Пробелу', en: 'Quick Look with Spacebar' },
        a: {
          ru: 'Выделите файл в боковой панели и нажмите Пробел — откроется окно быстрого просмотра без открытия файла во вкладке. Повторное нажатие Пробела или Escape закрывает просмотр.',
          en: 'Select a file in the sidebar and press Space to preview it immediately without opening a tab. Press Space again or Escape to close the preview.',
        },
      },
    ],
  },
  {
    id: 'tabs',
    icon: 'split',
    title: { ru: 'Вкладки и сравнение', en: 'Tabs, Split & Compare' },
    summary: {
      ru: 'Закрепление вкладок, два файла рядом, сравнение файлов и конфликты с диском.',
      en: 'Pinned tabs, side-by-side panes, comparing files, and disk conflicts.',
    },
    items: [
      {
        q: { ru: 'Вкладки и закрепление (Pin)', en: 'Tabs and Pinning' },
        a: {
          ru: 'Правый клик по вкладке позволяет закрепить её (закреплённые вкладки держатся слева и не закрываются по Ctrl+W), открыть файл в правой панели или закрыть остальные вкладки.',
          en: 'Right-click any tab to pin it (pinned tabs stay on the left and won’t close with Ctrl+W), open it in the right pane, or close other tabs.',
        },
      },
      {
        q: { ru: 'Два файла рядом (Split View)', en: 'Two Files Side by Side (Split View)' },
        a: {
          ru: 'Нажмите Ctrl+\\ или кнопку разделения на верхней панели. Можно открыть два разных файла или один и тот же файл в разных режимах. Alt-клик по файлу в боковой панели или по вкладке открывает его сразу в правой панели.',
          en: 'Press Ctrl+\\ or click the split button in the toolbar. View two different files or the same file side by side. Alt-click a sidebar file or tab to open it directly in the right pane.',
        },
      },
      {
        q: { ru: 'Сравнение двух файлов и конфликты с диском', en: 'Comparing two files and disk conflicts' },
        a: {
          ru: '• Сравнение открытых файлов: откройте минимум два файла и выберите «Сравнить с другим файлом…» в палитре команд (Ctrl+Shift+P).\n• Конфликт с диском: если открытый файл изменён внешней программой, Grizzly покажет баннер с вариантами «Взять с диска», «Оставить мой текст» или «Сравнить…» для трёхстороннего слияния (алгоритм Майерса).',
          en: '• Compare two open files: with at least two tabs open, run “Compare with Another File…” from the Command Palette (Ctrl+Shift+P).\n• Disk conflict: if an open file changes externally, Grizzly offers to reload from disk, keep your edits, or open a visual three-way merge using Myers diff.',
        },
      },
    ],
  },
  {
    id: 'search',
    icon: 'search',
    title: { ru: 'Поиск, навигация и экспорт', en: 'Search, Navigation & Export' },
    summary: {
      ru: 'Поиск и замена, поиск по всей библиотеке, оглавление, закладки, палитра команд и экспорт.',
      en: 'Find & replace, library search, outline, bookmarks, command palette, and export.',
    },
    items: [
      {
        q: { ru: 'Поиск, замена и полнотекстовый поиск по библиотеке', en: 'Find, replace, and full-text library search' },
        a: {
          ru: '• Поиск в файле: Ctrl+F (следующее совпадение — Ctrl+G, предыдущее — Ctrl+Shift+G). Поддерживаются регистр, целые слова, регулярные выражения (Regex) и замена.\n• Найти во всех файлах: Ctrl+Shift+F — поиск по содержимому всех файлов библиотеки с переходом прямо к нужной строке.\n• Фильтр боковой панели: ищет по началу имени или слова; #слово фильтрует по тегам.',
          en: '• Find in file: Ctrl+F (next: Ctrl+G, previous: Ctrl+Shift+G). Supports case sensitivity, whole words, regex, and replace.\n• Search all files: Ctrl+Shift+F searches text across your entire library and jumps straight to the matching line.\n• Sidebar filter: matches the start of names or words; #word filters by tags.',
        },
      },
      {
        q: { ru: 'Оглавление, закладки, переход к строке и палитра команд', en: 'Outline, Bookmarks, Go to Line, and Command Palette' },
        a: {
          ru: '• Оглавление: кнопка списка на верхней панели показывает заголовки Markdown или объявления в коде.\n• Закладки: в режиме «Исходник» кликните по номеру строки, чтобы поставить закладку; список закладок открывается кнопкой закладки сверху.\n• Перейти к строке: Ctrl+L.\n• Палитра команд: Ctrl+Shift+P — быстрый доступ ко всем командам, вкладкам, заголовкам и файлам.',
          en: '• Outline: the outline button in the toolbar lists Markdown headings or code declarations.\n• Bookmarks: in Source mode, click a line number to bookmark it; open the Bookmarks button in the toolbar to jump between them.\n• Go to Line: Ctrl+L.\n• Command Palette: Ctrl+Shift+P gives instant access to all commands, tabs, headings, and library files.',
        },
      },
      {
        q: { ru: 'Экспорт в HTML/PDF, печать и копирование как HTML', en: 'Export to HTML/PDF, Print, and Copy as HTML' },
        a: {
          ru: 'В меню «Файл» и палитре команд доступны экспорт в автономный HTML, экспорт в PDF, печать (Ctrl+P) и «Копировать как HTML» для вставки оформленного текста в другие программы.',
          en: 'From the File menu or Command Palette you can export to standalone HTML, export to PDF, print (Ctrl+P), or “Copy as HTML” to paste rich formatted content into other apps.',
        },
      },
    ],
  },
  {
    id: 'settings',
    icon: 'gear',
    title: { ru: 'Настройки и оформление', en: 'Settings & Appearance' },
    summary: {
      ru: 'Темы, шрифты, подсветка синтаксиса, автообновление файлов и язык интерфейса.',
      en: 'Themes, fonts, syntax highlighting, auto-reload, and interface language.',
    },
    items: [
      {
        q: { ru: 'Темы и шрифты', en: 'Themes and fonts' },
        a: {
          ru: 'Доступно 7 тем (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark) со светлым, тёмным или системным режимом. В разделе «Текст» настраиваются шрифт чтения, размер текста (также Ctrl++ / Ctrl+-), отступы заголовков и номера строк.',
          en: 'Choose from 7 color themes (Xcode, GitHub, Solarized, Dracula, Monokai, Nord, One Dark) with Light, Dark, or System mode. In Settings → Text, customize reading font, font size (or Ctrl++ / Ctrl+-), heading spacing, and line numbers.',
        },
      },
      {
        q: { ru: 'Подсветка синтаксиса, файлы и язык', en: 'Syntax highlighting, files, and language' },
        a: {
          ru: '• Подсветка синтаксиса: включается и выключается целиком или отдельно для каждого языка программирования и формата данных.\n• Файлы: опция автоматического обновления файла при его изменении на диске.\n• Язык интерфейса: Русский, English или «Как в системе» — переключается мгновенно без перезапуска.',
          en: '• Syntax highlighting: toggle globally or individually per programming language and data format.\n• Files: optionally auto-reload files when they change on disk.\n• Interface language: Russian, English, or System default — switches immediately without restarting.',
        },
      },
    ],
  },
  {
    id: 'shortcuts',
    icon: 'list',
    title: { ru: 'Горячие клавиши', en: 'Keyboard Shortcuts' },
    summary: {
      ru: 'Основные сочетания клавиш для Windows и Linux.',
      en: 'Essential keyboard shortcuts for Windows and Linux.',
    },
    items: [
      {
        q: { ru: 'Файлы и вкладки', en: 'Files & Tabs' },
        a: {
          ru: 'Ctrl+N — Новый файл\nCtrl+O — Открыть файл или папку\nCtrl+S — Сохранить\nCtrl+Shift+S — Сохранить как…\nCtrl+P — Печать\nCtrl+W — Закрыть вкладку\nCtrl+Shift+] / Ctrl+Shift+[ — Следующая / предыдущая вкладка\nCtrl+\\ — Два файла рядом (Split View)\nCtrl+R — Обновить файл с диска',
          en: 'Ctrl+N — New file\nCtrl+O — Open file or folder\nCtrl+S — Save\nCtrl+Shift+S — Save As…\nCtrl+P — Print\nCtrl+W — Close tab\nCtrl+Shift+] / Ctrl+Shift+[ — Next / previous tab\nCtrl+\\ — Two files side by side (Split View)\nCtrl+R — Reload file from disk',
        },
      },
      {
        q: { ru: 'Поиск, режимы и масштаб', en: 'Search, Modes & Zoom' },
        a: {
          ru: 'Ctrl+F — Найти в файле\nCtrl+G / Ctrl+Shift+G — Найти далее / ранее\nCtrl+Shift+F — Найти во всех файлах\nCtrl+L — Перейти к строке\nCtrl+Shift+P — Палитра команд\nCtrl+Alt+1 / 2 / 3 — Чтение / Исходник / Правка\nCtrl++ / Ctrl+- — Увеличить / уменьшить шрифт\nCtrl+, — Настройки\nSpace — Быстрый просмотр файла в боковой панели',
          en: 'Ctrl+F — Find in file\nCtrl+G / Ctrl+Shift+G — Find next / previous\nCtrl+Shift+F — Search in all files\nCtrl+L — Go to line\nCtrl+Shift+P — Command Palette\nCtrl+Alt+1 / 2 / 3 — Reading / Source / Edit\nCtrl++ / Ctrl+- — Increase / decrease font size\nCtrl+, — Settings\nSpace — Quick Look selected file in sidebar',
        },
      },
    ],
  },
];

let faqCategory = FAQ_CATEGORIES[0].id;

function closeFaq() {
  document.querySelectorAll('.modal-faq').forEach((n) => n.remove());
}

function openFaq() {
  const root = $('overlay-root');
  if (root.querySelector('.modal-faq')) return;
  const prevFocus = document.activeElement;
  const close = () => {
    closeFaq();
    if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus();
  };

  let query = '';
  const nav = h('div', { class: 'snav' });
  const body = h('div', { class: 'dialog-scroll' });
  const lang = () => (LANG === 'ru' ? 'ru' : 'en');

  const card = (title, text, subtitle) => h('div', { class: 'card faq-card' },
    subtitle ? h('div', { class: 'small muted faq-cat-badge' }, subtitle) : null,
    h('div', { class: 'card-title' }, title),
    h('div', { class: 'faq-answer pre' }, text));

  const paintNav = () => {
    const l = lang();
    nav.replaceChildren(...FAQ_CATEGORIES.map((cat) => h('button', {
      class: 'snav-item' + (!query.trim() && faqCategory === cat.id ? ' on' : ''),
      onclick: () => {
        faqCategory = cat.id;
        query = '';
        searchInput.value = '';
        clearBtn.hidden = true;
        paint();
      },
    }, icon(cat.icon, 17), h('span', { class: 'ellipsis' }, cat.title[l]))));
  };

  const paintBody = () => {
    const l = lang();
    const q = query.trim().toLowerCase();
    if (q) {
      const hits = [];
      for (const cat of FAQ_CATEGORIES) {
        for (const item of cat.items) {
          const hay = (cat.title[l] + ' ' + item.q[l] + ' ' + item.a[l]).toLowerCase();
          if (hay.includes(q)) hits.push({ cat, item });
        }
      }
      body.replaceChildren(
        h('div', { class: 'pane-title' }, l === 'ru' ? `Результаты поиска (${hits.length})` : `Search results (${hits.length})`),
        hits.length
          ? hits.map(({ cat, item }) => card(item.q[l], item.a[l], cat.title[l]))
          : h('div', { class: 'muted' }, l === 'ru' ? 'Ничего не найдено. Попробуйте другой запрос.' : 'Nothing found. Try another search term.'),
      );
      body.scrollTop = 0;
      return;
    }
    const current = FAQ_CATEGORIES.find((c) => c.id === faqCategory) || FAQ_CATEGORIES[0];
    body.replaceChildren(
      h('div', { class: 'pane-title' }, current.title[l]),
      h('div', { class: 'muted small' }, current.summary[l]),
      ...current.items.map((item) => card(item.q[l], item.a[l], null)),
    );
    body.scrollTop = 0;
  };

  const paint = () => { paintNav(); paintBody(); };

  const clearBtn = h('button', {
    class: 'plain', hidden: true,
    onclick: () => { query = ''; searchInput.value = ''; clearBtn.hidden = true; paint(); searchInput.focus(); },
  }, icon('xCircle', 14));

  const searchInput = h('input', {
    type: 'text',
    spellcheck: false,
    placeholder: lang() === 'ru' ? 'Поиск по FAQ' : 'Search FAQ',
    oninput: (e) => {
      query = e.target.value;
      clearBtn.hidden = !query;
      paint();
    },
    onkeydown: (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
    },
  });

  paint();

  root.append(h('div', { class: 'modal-back modal-faq', onmousedown: (e) => { if (e.target === e.currentTarget) close(); } },
    h('div', { class: 'dialog faq', role: 'dialog', 'aria-modal': 'true' },
      h('div', { class: 'dialog-head faq-head' },
        h('div', { class: 'dialog-title faq-title' }, icon('help', 18), h('span', null, t('Справка и FAQ'))),
        h('div', { class: 'faq-head-right' },
          h('div', { class: 'filter faq-search' }, icon('search', 14), searchInput, clearBtn),
          h('button', { class: 'plain', title: t('Закрыть'), onclick: close }, icon('x', 16)))),
      h('div', { class: 'settings-layout' }, nav, body))));
}
