// Plain executable test (XCTest needs full Xcode). Run: ./scripts/test.sh
import Foundation

var failures = 0
func check(_ ok: Bool, _ what: String) {
    if !ok { failures += 1; print("FAIL: \(what)") } else { print("ok: \(what)") }
}

// Quick Look HTML: links and quotes
let evil = HTMLRenderer.markdown(["[x](a\"onmouseover=\"alert(1))", "[js](javascript:alert(1))", "[ok](https://example.com)"])
check(!evil.contains("\"onmouseover"), "quote in link target cannot open an attribute")
check(!evil.contains("javascript:alert(1)\">"), "javascript: link is not an anchor")
check(evil.contains("<a href=\"https://example.com\">ok</a>"), "https link stays clickable")
let syntaxHTML = HTMLRenderer.markdown(["`<u>text</u> *literal*` [name](https://example.com/*path*) and **[bold](https://example.com)**"])
check(syntaxHTML.contains("<code>&lt;u&gt;text&lt;/u&gt; *literal*</code>"), "HTML code spans preserve tags and markup verbatim")
check(syntaxHTML.contains("<a href=\"https://example.com/*path*\">name</a>"), "HTML link destination preserves Markdown punctuation")
check(syntaxHTML.contains("<strong><a href=\"https://example.com\">bold</a></strong>"), "HTML supports formatting around a link")
check(HTMLRenderer.page(title: "Test", body: syntaxHTML).contains("default-src 'none'"), "HTML blocks remote resources by default")
check(HTMLRenderer.escape("<a href=\"x\">&'") == "&lt;a href=&quot;x&quot;&gt;&amp;&#39;", "escape covers < > & quotes")

// Encodings
let dir = FileManager.default.temporaryDirectory.appendingPathComponent("grizzly-test-\(getpid())")
try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
for (enc, text) in [("UTF-8", "Привет"), ("UTF-16", "Привет"), ("Windows-1251", "Привет")] {
    let url = dir.appendingPathComponent("t.txt")
    try FileLoader.write(text, to: url, encoding: enc)
    let back = try FileLoader.read(url)
    check(back.text == text && back.encoding == enc, "\(enc) round trip")
}
do { try FileLoader.write("日本", to: dir.appendingPathComponent("x.txt"), encoding: "Windows-1251"); check(false, "unmappable text throws") }
catch { check(true, "unmappable text throws") }

// File types and CSV
check(FileType(url: URL(fileURLWithPath: "/a/B.MD")) == .markdown, "md type")
check(FileType(url: URL(fileURLWithPath: "/a/b.xyz")) == .text, "unknown ext is text")
let table = CSVTable(lines: ["a;b", "1;\"x;y\""], delimiter: CSVTable.detectDelimiter(url: URL(fileURLWithPath: "/a.csv"), lines: ["a;b", "1;\"x;y\""]))
check(table.rows.count == 2 && table.rows[1].cells.contains("x;y"), "csv quoted cell with delimiter")
check(!MarkdownParser.parse(["# T", "", "- a", "- b"]).isEmpty, "markdown parses")

// History survives removing the file from the library
let histFile = dir.appendingPathComponent("h.md")
try "# hi".write(to: histFile, atomically: true, encoding: .utf8)
let lib = LibraryStore(storeURL: dir.appendingPathComponent("lib.json"))
let entry = lib.add(url: histFile)
lib.recordOpened(histFile)
check(lib.recents.count == 1, "opened file is in history")
lib.remove(entry.id)
check(lib.recents.count == 1 && lib.file(atPath: histFile.standardizedFileURL.path) == nil, "history keeps a file removed from the library")
lib.recordOpened(histFile)
check(lib.recents.count == 1, "history has no duplicates")
lib.flush()
check(LibraryStore(storeURL: dir.appendingPathComponent("lib.json")).recents.count == 1, "history is saved to disk")
lib.clearRecents()
check(lib.recents.isEmpty, "clear empties history")

// Syntax highlighting of programming languages
func roles(_ line: String, _ type: FileType, state: Int = 0) -> [(String, SyntaxRole)] {
    let ns = line as NSString
    return SyntaxEngine.spans(line, type: type, state: state).spans.map { (ns.substring(with: $0.range), $0.role) }
}
func has(_ list: [(String, SyntaxRole)], _ text: String, _ role: SyntaxRole) -> Bool { list.contains { $0.0.trimmingCharacters(in: .whitespaces) == text && $0.1 == role } }

check(FileType(url: URL(fileURLWithPath: "/a/x.py")) == .python && FileType(url: URL(fileURLWithPath: "/a/x.hpp")) == .cpp
      && FileType(url: URL(fileURLWithPath: "/a/x.tsx")) == .typescript && FileType(url: URL(fileURLWithPath: "/a/x.cs")) == .csharp, "code extensions map to types")
let py = roles("def run(x): # go", .python)
check(has(py, "def", .keyword) && has(py, "# go", .comment), "python keyword and comment")
check(SyntaxEngine.states(["x = \"\"\"doc", "more", "end\"\"\"", "y = 1"], type: .python) == [0, 1, 1, 0], "python triple-quoted string spans lines")
check(SyntaxEngine.states(["a /* b", "c */ d", "e"], type: .cpp) == [0, 1, 0], "C block comment spans lines")
check(has(roles("c */ d", .cpp, state: 1), "c */", .comment), "closing line of a block comment is colored")
check(has(roles("#include <vector>", .cpp), "#include", .keyword) && has(roles("int x = 0x1F;", .cpp), "0x1F", .number), "C++ preprocessor and hex number")
check(has(roles("let s = \"a // b\" // c", .swift), "\"a // b\"", .string) && has(roles("let s = \"a // b\" // c", .swift), "// c", .comment), "comment marker inside a string is not a comment")
check(has(roles("public class Foo : Bar", .csharp), "class", .keyword) && has(roles("public class Foo : Bar", .csharp), "Foo", .key), "C# keyword and type")
check(SyntaxEngine.states(["const a = `x", "y`;", "z"], type: .javascript) == [0, 1, 0], "JS template literal spans lines")
check(has(roles("const n = null;", .typescript), "null", .number) && has(roles("interface A {}", .typescript), "interface", .keyword), "TypeScript literals and keywords")
check(has(roles("  color: #fff;", .css), "color", .key) && has(roles("  color: #fff;", .css), "#fff", .number), "CSS property and color")
check(!has(roles("a:hover {", .css), "a", .key), "CSS selector with pseudo-class is not a property")
check(has(roles("$x = 1; // c", .php), "$x", .key) && has(roles("$x = 1; // c", .php), "// c", .comment), "PHP variable and comment")
let longCodeLine = String(repeating: " ", count: SyntaxEngine.maxLength + 1) + "/*"
let longStyle = SyntaxEngine.spans(longCodeLine, type: .cpp)
check(longStyle.spans.isEmpty && longStyle.next == 1, "long source lines carry syntax state without highlighting")
check(SyntaxEngine.states(["a", "b"], type: .json).isEmpty, "stateless formats carry no state")
check(FileType.fromFenceTag("Python title=x") == .python && FileType.fromFenceTag("c++") == .cpp && FileType.fromFenceTag("nope") == nil, "fenced code language tags")
check(FileType.template(forExtension: "json") == "{\n  \n}\n" && FileType.template(forExtension: "xyz") == "", "new file templates")

// Tags
let tagFile = lib.add(url: histFile)
check(lib.createTag("#Работа") == "Работа" && lib.createTag("работа") == "Работа" && lib.createTag("  ") == nil, "tags are cleaned and not duplicated")
lib.toggleTag(tagFile.id, "Работа")
check(lib.files(withTag: "работа").count == 1 && lib.hasTag(tagFile.id, "РАБОТА"), "files are found by tag, case-insensitively")
lib.flush()
check(LibraryStore(storeURL: dir.appendingPathComponent("lib.json")).files(withTag: "Работа").count == 1, "tags are saved to disk")
lib.renameTag("Работа", to: "Дом")
check(lib.files(withTag: "Дом").count == 1 && lib.files(withTag: "Работа").isEmpty, "renaming a tag moves its files")
lib.deleteTag("Дом")
check(lib.allTags.isEmpty && lib.files(withTag: "Дом").isEmpty, "deleting a tag removes it from files")

check(LibraryStore.extractTags(from: "# Title\n#12 and #работа, #Work-1 and #work. See a#b, http://x.y/#frag, &#39; #")
      == ["12", "работа", "Work-1", "work"], "hashtags are read from text, headings and fragments are not tags")
let textTagFile = lib.add(url: histFile)
lib.setInlineTags(textTagFile.id, ["идея"])
check(lib.files(withTag: "Идея").count == 1 && lib.allTags.contains("идея") && lib.hasTag(textTagFile.id, "идея"), "tags written in the text are tags of the file")

check(LibraryStore.replaceTag("work", with: "дом", in: "#Work and #workshop, a#work, #work.\n#WORK") == "#дом and #workshop, a#work, #дом.\n#дом", "renaming a tag changes only whole #tags")
check(LibraryStore.replaceTag("work", with: nil, in: "x #work y, #work") == "x y, ", "deleting a tag removes it with the following space")
check(LibraryStore.countTag("work", in: "#work #Work #works") == 2, "tag occurrences are counted")
let tm = LibraryStore.tagMatches(in: "a #one-, #два")
check(tm.map(\.tag) == ["one", "два"] && (("a #one-, #два" as NSString).substring(with: tm[0].range) == "#one"), "tag ranges exclude trailing dashes")
let f2 = lib.add(url: dir.appendingPathComponent("second.md"))
lib.setInlineTags(f2.id, ["идея", "план"]); lib.setInlineTags(textTagFile.id, ["идея"])
check(lib.files(withAllTags: ["идея"]).count == 2 && lib.files(withAllTags: ["идея", "план"]).map(\.id) == [f2.id] && lib.files(withAllTags: []).isEmpty, "several tags narrow the list down")

check(LibraryStore.extractTags(from: "#🍕 и #идея💡 и #a_b, 😀#x") == ["🍕", "идея💡", "a_b", "x"], "emoji can be part of a tag name")
check(LibraryStore.replaceTag("🍕", with: "пицца", in: "ем #🍕 и #🍕х") == "ем #пицца и #🍕х", "renaming an emoji tag")

// Updates
check(UpdateCheck.isNewer("1.2.0", than: "1.1.0") && UpdateCheck.isNewer("v1.10.0", than: "1.9.9") && UpdateCheck.isNewer("2.0", than: "1.99.9"), "newer versions are detected")
check(!UpdateCheck.isNewer("1.1.0", than: "1.1.0") && !UpdateCheck.isNewer("1.1", than: "1.1.0") && !UpdateCheck.isNewer("1.0.9", than: "1.1.0"), "same or older versions are not updates")
let notes = "## SHA-256\n`\(String(repeating: "A", count: 64))`  Grizzly-1.2.0-arm64.dmg\n\(String(repeating: "b", count: 64)) Grizzly-1.2.0-x64.dmg"
check(UpdateCheck.checksum(in: notes, for: "Grizzly-1.2.0-arm64.dmg") == String(repeating: "a", count: 64)
      && UpdateCheck.checksum(in: notes, for: "Grizzly-1.2.0-x64.dmg") == String(repeating: "b", count: 64)
      && UpdateCheck.checksum(in: notes, for: "other.dmg") == nil, "checksum is read from the release notes")
let base = "https://github.com/Slipcast-dev/Grizzly/releases/download/v1.2.0/"
let release = "{\"tag_name\":\"v1.2.0\",\"body\":\"notes\",\"assets\":[{\"name\":\"Grizzly-1.2.0-x64.dmg\",\"browser_download_url\":\"\(base)Grizzly-1.2.0-x64.dmg\"},{\"name\":\"Grizzly-1.2.0-arm64.dmg\",\"browser_download_url\":\"\(base)Grizzly-1.2.0-arm64.dmg\"}]}"
let parsed = try UpdateCheck.parse(Data(release.utf8), assetSuffix: "-arm64.dmg")
check(parsed?.version == "1.2.0" && parsed?.assetName == "Grizzly-1.2.0-arm64.dmg", "release JSON: version and the asset for this architecture")
check(try UpdateCheck.parse(Data(release.utf8), assetSuffix: "-win.exe") == nil, "release without a matching asset is ignored")
check(!UpdateCheck.isTrustedDownload(URL(string: "https://evil.example/a.dmg")!) && !UpdateCheck.isTrustedDownload(URL(string: "http://github.com/a.dmg")!)
      && UpdateCheck.isTrustedDownload(URL(string: "https://objects.githubusercontent.com/a.dmg")!), "downloads are limited to GitHub over HTTPS")


// Rich text: parser
let rich = MarkdownParser.parse([
    "# Title", "<div align=\"center\">Centered</div>", "", "* dot", "* dot 2", "- dash", "- [ ] todo", "- [x] done", "", "> quote",
])
func kinds(_ blocks: [MDBlock]) -> [String] {
    blocks.map { b -> String in
        switch b {
        case .heading: return "heading"
        case .paragraph: return "paragraph"
        case .bullets: return "bullets"
        case .dashes: return "dashes"
        case .numbered: return "numbered"
        case .tasks: return "tasks"
        case .code: return "code"
        case .quote: return "quote"
        case .callout: return "callout"
        case .rule: return "rule"
        case .table: return "table"
        case .frontmatter: return "frontmatter"
        case .aligned(let a, _): return "aligned-\(a.rawValue)"
        }
    }
}
check(kinds(rich) == ["heading", "aligned-center", "bullets", "dashes", "tasks", "quote"], "blocks: headings, alignment, dot / dash / check lists, quote")
if case .tasks(let items) = rich[4] { check(items.count == 2 && !items[0].done && items[1].done && items[1].line == 7, "check list items know their line") }
check(MarkdownParser.splitAlignment("<div align=\"right\">x</div>").0 == .right && MarkdownParser.splitAlignment("plain").0 == nil, "alignment wrapper is read")
check(MarkdownParser.sectionKeys(MarkdownParser.parse(["# A", "## B", "### C", "# A"])).count == 3, "only Title and Heading lines fold, equal ones get their own key")
check(InlineMarkup.stripped(InlineMarkup.prepare("a <u>b</u> <mark class=\"pink\">c</mark> `<u>`")) == "a b c `<u>`", "underline and highlight tags are placeholders, code is left alone")

// Rich text: editor commands
func run(_ command: FormatCommand, _ text: String, _ sel: NSRange) -> (String, NSRange)? {
    guard let e = RichFormat.apply(command, text: text, selection: sel) else { return nil }
    return ((text as NSString).replacingCharacters(in: e.range, with: e.text), e.selection)
}
check(run(.paragraph(.title), "Hello", NSRange(location: 2, length: 0))?.0 == "# Hello", "Title")
check(run(.paragraph(.subheading), "## Hello", NSRange(location: 0, length: 0))?.0 == "### Hello", "Subheading replaces Heading")
check(run(.paragraph(.body), "## Hello", NSRange(location: 0, length: 0))?.0 == "Hello", "Body removes the heading")
check(run(.paragraph(.monospaced), "code", NSRange(location: 0, length: 4))?.0 == "```\ncode\n```", "Monospaced fences the lines")
check(run(.paragraph(.monospaced), "```\ncode\n```", NSRange(location: 4, length: 4))?.0 == "code", "Monospaced again takes the fence off")
check(run(.inline(.bold), "a word b", NSRange(location: 2, length: 4))?.0 == "a **word** b", "bold")
check(run(.inline(.bold), "a **word** b", NSRange(location: 4, length: 4))?.0 == "a word b", "bold off")
check(run(.inline(.italic), "a **word** b", NSRange(location: 4, length: 4))?.0 == "a ***word*** b", "italic inside bold")
check(run(.inline(.italic), "a ***word*** b", NSRange(location: 5, length: 4))?.0 == "a **word** b", "italic off inside bold")
check(run(.inline(.bold), "a word b", NSRange(location: 4, length: 0))?.0 == "a **word** b", "no selection: the word under the caret")
check(run(.inline(.underline), "x", NSRange(location: 0, length: 1))?.0 == "<u>x</u>" && run(.inline(.underline), "<u>x</u>", NSRange(location: 3, length: 1))?.0 == "x", "underline on and off")
check(run(.inline(.strike), "x", NSRange(location: 0, length: 1))?.0 == "~~x~~", "strikethrough")
check(run(.highlight("mint"), "a b", NSRange(location: 2, length: 1))?.0 == "a <mark class=\"mint\">b</mark>", "highlight")
check(run(.highlight("blue"), "<mark class=\"mint\">b</mark>", NSRange(location: 19, length: 1))?.0 == "<mark class=\"blue\">b</mark>", "highlight color changes")
check(run(.highlight(nil), "<mark class=\"mint\">b</mark>", NSRange(location: 19, length: 1))?.0 == "b", "highlight removed")
check(run(.align(.center), "## Hi", NSRange(location: 0, length: 0))?.0 == "## <div align=\"center\">Hi</div>", "alignment keeps the heading marker")
check(run(.align(.left), "<div align=\"right\">Hi</div>", NSRange(location: 0, length: 0))?.0 == "Hi", "left alignment removes the wrapper")
check(run(.list(.bullet), "a\nb", NSRange(location: 0, length: 3))?.0 == "* a\n* b", "bullets")
check(run(.list(.numbered), "a\nb", NSRange(location: 0, length: 3))?.0 == "1. a\n2. b", "numbered list")
check(run(.list(.checklist), "- a", NSRange(location: 0, length: 3))?.0 == "- [ ] a", "check list replaces a dash list")
check(run(.list(.dash), "- a\n- b", NSRange(location: 0, length: 7))?.0 == "a\nb", "dash list off")
check(run(.quote, "a\nb", NSRange(location: 0, length: 3))?.0 == "> a\n> b" && run(.quote, "> a", NSRange(location: 0, length: 3))?.0 == "a", "quote on and off")
check(run(.rule, "text", NSRange(location: 4, length: 0))?.0 == "text\n\n---\n", "rule goes after a blank line")
check(RichFormat.returnEdit(text: "- a", caret: 3)?.text == "\n- " && RichFormat.returnEdit(text: "1. a", caret: 4)?.text == "\n2. " && RichFormat.returnEdit(text: "- [x] a", caret: 7)?.text == "\n- [ ] ", "Return continues a list")
check(RichFormat.returnEdit(text: "- ", caret: 2)?.text == "" && RichFormat.returnEdit(text: "plain", caret: 5) == nil, "Return on an empty item ends the list")
let tableText = "| A | B |\n| --- | --- |\n| 1 | 2 |"
check(RichFormat.isInTable(text: tableText, caret: 14) && !RichFormat.isInTable(text: "no table", caret: 2), "the caret in a table is found")
check(run(.table(.addRow), tableText, NSRange(location: 25, length: 0))?.0.components(separatedBy: "\n").count == 4, "table: add a row")
check(run(.table(.addColumn), tableText, NSRange(location: 25, length: 0))?.0.components(separatedBy: "\n")[0].filter { $0 == "|" }.count == 4, "table: add a column")
check(run(.table(.moveColumnRight), tableText, NSRange(location: 2, length: 0))?.0.hasPrefix("| B   | A   |") == true, "table: move a column")
check(run(.table(.toText), tableText, NSRange(location: 2, length: 0))?.0 == "A\tB\n1\t2", "table back to plain text")
check(run(.table(.insert), "", NSRange(location: 0, length: 0))?.0.hasPrefix("| Колонка 1") == true, "table: insert")
check(RichFormat.movingTaskToEnd(of: ["- [x] a", "- [ ] b", "- [ ] c"], at: 0) == ["- [ ] b", "- [ ] c", "- [x] a"], "a ticked item moves to the end of its list")
check(RichFormat.toggledTask("- [ ] a")?.text == "- [x] a" && RichFormat.toggledTask("  * [x] b")?.done == false && RichFormat.toggledTask("- a") == nil, "check list line is ticked and unticked")

let tasks = "- [ ] a\n- [ ] b\n- [ ] c"
let tick = RichFormat.toggleTaskEdit(text: tasks, boxIndex: 3, moveDone: true)
check(tick.map { (tasks as NSString).replacingCharacters(in: $0.range, with: $0.text) } == "- [ ] b\n- [ ] c\n- [x] a", "ticking a box moves the item down")
let tickStay = RichFormat.toggleTaskEdit(text: tasks, boxIndex: 11, moveDone: false)
check(tickStay.map { (tasks as NSString).replacingCharacters(in: $0.range, with: $0.text) } == "- [ ] a\n- [x] b\n- [ ] c", "ticking a box in place")
check(RichFormat.emptyMarks(in: "a **** b").count == 1 && RichFormat.emptyMarks(in: "****").isEmpty && RichFormat.emptyMarks(in: "x <u></u>").count == 1, "empty formatting marks are found")

// Attachments
check(Attachments.parse(line: "![Фото](a.assets/p%201.png)") == .init(kind: .image, title: "Фото", target: "a.assets/p%201.png"), "image line")
check(Attachments.parse(line: "![v](a.assets/v.MOV)")?.kind == .video && Attachments.parse(line: "[doc](a.assets/x.pdf)")?.kind == .pdf && Attachments.parse(line: "[z](a.assets/x.zip)")?.kind == .file, "video, pdf and other files")
check(Attachments.parse(line: "[site](https://example.com)") == nil && Attachments.parse(line: "text [a](b.pdf)") == nil && Attachments.parse(line: "[p](a.png)")?.kind == .file, "web links and inline links are not attachments")
check(Attachments.markdown(title: "My photo", path: "Notes.assets/my photo (1).png", kind: .image) == "![My photo](Notes.assets/my%20photo%20%281%29.png)", "path is percent-encoded")
check(Attachments.decode("Notes.assets/my%20photo%20%281%29.png") == "Notes.assets/my photo (1).png", "path is decoded")
check(Attachments.resolve(target: "n.assets/a%20b.png", relativeTo: URL(fileURLWithPath: "/tmp/docs/n.md"))?.path == "/tmp/docs/n.assets/a b.png", "relative target is resolved next to the document")
check(Attachments.assetsFolderName(for: URL(fileURLWithPath: "/x/Notes.md")) == "Notes.assets", "assets folder name")
check(Attachments.webLink(title: "", address: "example.com/page") == "[example.com](https://example.com/page)" && Attachments.webLink(title: "Site", address: "ftp://x.y") == nil && Attachments.webLink(title: "x", address: "not a url") == nil, "web link")
let linkEdit = RichFormat.linkEdit(("", "https://example.com"), text: "see docs here", selection: NSRange(location: 4, length: 4))
check(linkEdit.map { ("see docs here" as NSString).replacingCharacters(in: $0.range, with: $0.text) } == "see [docs](https://example.com) here", "selected text becomes a link")
check(RichFormat.insertBlock("![a](b.png)", text: "text", selection: NSRange(location: 2, length: 0)).text == "\n\n![a](b.png)\n", "attachment goes after a blank line")

// Big folders: one import step, counts and tags stay right
let bigLib = LibraryStore(storeURL: dir.appendingPathComponent("big.json"))
let bigRoot = dir.appendingPathComponent("big")
var bigFiles: [URL] = []
for d in 0..<30 { for f in 0..<100 { bigFiles.append(bigRoot.appendingPathComponent("d\(d)/sub/f\(f).md")) } }
let started = Date()
let imported = bigLib.importTree(root: bigRoot, files: bigFiles)
check(imported.added == 3000 && bigLib.fileCount(in: imported.folderID) == 3000, "3000 files are imported in one step")
check(bigLib.folders(in: imported.folderID).count == 30 && bigLib.files(in: imported.folderID).isEmpty, "the directory tree becomes folders inside folders")
check(bigLib.importTree(root: bigRoot, files: bigFiles).added == 0, "importing the same folder again adds nothing")
check(bigLib.folder(bigLib.folders(in: imported.folderID)[0].id)?.isExpanded == false && bigLib.folder(imported.folderID)?.isExpanded == true, "only the top folder starts open")
check(Date().timeIntervalSince(started) < 3, "importing and counting 3000 files is quick")
check(LibraryStore.extractTags(from: "#14b1f2 #a1b #123 #idea") == ["123", "idea"], "color codes are not tags")

// Nested folders
let nestLib = LibraryStore(storeURL: dir.appendingPathComponent("nest.json"))
let top = nestLib.createFolder("Work")
let child = nestLib.createFolder("2026", parent: top.id)
let grand = nestLib.createFolder("Reports", parent: child.id)
check(nestLib.folders(in: nil).map(\.id) == [top.id] && nestLib.folders(in: top.id).map(\.id) == [child.id], "folders nest")
check(nestLib.folderPath(grand.id) == "Work / 2026 / Reports", "folder path")
let nestedFile = nestLib.add(url: dir.appendingPathComponent("n.md"))
nestLib.move(nestedFile.id, to: grand.id)
check(nestLib.fileCount(in: top.id) == 1 && nestLib.fileCount(in: child.id) == 1, "files are counted through subfolders")
check(!nestLib.moveFolder(top.id, to: grand.id) && !nestLib.moveFolder(child.id, to: child.id), "a folder cannot go into itself or its own subfolder")
check(nestLib.moveFolder(grand.id, to: nil) && nestLib.folders(in: nil).count == 2, "a folder can move to the top level")
nestLib.move(nestedFile.id, to: nil)
let removed = nestLib.deleteFolder(child.id)
check(nestLib.folders(in: top.id).isEmpty && nestLib.folder(child.id) == nil && nestLib.folder(grand.id) != nil && removed.isEmpty, "deleting a folder leaves folders that live elsewhere alone")
let top2 = nestLib.createFolder("Inbox")
let sub2 = nestLib.createFolder("Old", parent: top2.id)
let doomedFile = nestLib.add(url: dir.appendingPathComponent("doomed.md"))
nestLib.move(doomedFile.id, to: sub2.id)
check(nestLib.deleteFolder(top2.id) == [doomedFile.id] && nestLib.file(doomedFile.id) == nil && nestLib.folder(sub2.id) == nil, "deleting a folder removes the files inside it from the library")
nestLib.flush()
check(LibraryStore(storeURL: dir.appendingPathComponent("nest.json")).folders(in: nil).count == 2, "nesting is saved to disk")

// Smart folders collect files by tag and type
let smartLib = LibraryStore(storeURL: dir.appendingPathComponent("smart.json"))
let sNote = smartLib.add(url: dir.appendingPathComponent("note.md"))
let sPlain = smartLib.add(url: dir.appendingPathComponent("plain.txt"))
let sCode = smartLib.add(url: dir.appendingPathComponent("tool.py"))
let sHome = smartLib.createFolder("Home")
smartLib.move(sNote.id, to: sHome.id)
smartLib.setInlineTags([(sNote.id, ["проект"]), (sPlain.id, ["Проект", "идея"])])
let byTag = smartLib.createSmartFolder("Проекты", rule: SmartRule(tags: ["ПРОЕКТ"]))
check(smartLib.files(in: byTag.id).map(\.id).sorted { $0.uuidString < $1.uuidString } == [sNote.id, sPlain.id].sorted { $0.uuidString < $1.uuidString },
      "a smart folder collects the files that carry its tag, whatever their case and folder")
check(smartLib.fileCount(in: byTag.id) == 2 && smartLib.files(in: sHome.id).map(\.id) == [sNote.id], "files stay in their own folders")
smartLib.setInlineTags(sCode.id, ["проект"])
check(smartLib.files(in: byTag.id).count == 3, "a tag that appears in a text brings the file into the folder")
smartLib.setInlineTags(sCode.id, [])
check(smartLib.files(in: byTag.id).count == 2, "and takes it out again when the tag is gone")
let both = smartLib.createSmartFolder("Обе", rule: SmartRule(tags: ["проект", "идея"], matchAllTags: true))
let either = smartLib.createSmartFolder("Любая", rule: SmartRule(tags: ["идея", "нет такого"], matchAllTags: false))
check(smartLib.files(in: both.id).map(\.id) == [sPlain.id] && smartLib.files(in: either.id).map(\.id) == [sPlain.id], "match all / match any tags")
let byType = smartLib.createSmartFolder("Заметки", rule: SmartRule(types: ["markdown"]))
check(smartLib.files(in: byType.id).map(\.id) == [sNote.id], "a smart folder with no tag collects files of the chosen type")
let typeAndTag = smartLib.createSmartFolder("Текст с тегом", rule: SmartRule(tags: ["идея"], types: ["text", "markdown"]))
check(smartLib.files(in: typeAndTag.id).map(\.id) == [sPlain.id], "tag and type conditions are combined")
let anyType = smartLib.createSmartFolder("Всё", rule: SmartRule())
check(smartLib.files(in: anyType.id).isEmpty, "a rule with no condition collects nothing")
let sortedByType = smartLib.createSmartFolder("По типу", rule: SmartRule(types: ["python", "markdown", "text"], sort: .type))
check(smartLib.files(in: sortedByType.id).map(\.id) == [sNote.id, sCode.id, sPlain.id], "sorting by file type")
smartLib.move(sPlain.id, to: byTag.id)
check(smartLib.file(sPlain.id)?.folderID == nil, "files cannot be moved into a smart folder")
check(!smartLib.moveFolder(sHome.id, to: byTag.id) && !smartLib.folderChoices.contains { $0.folder.isSmart }, "folders cannot go into a smart folder and it is not a move target")
smartLib.renameTag("проект", to: "work")
check(smartLib.folder(byTag.id)?.smart?.tags == ["work"] && smartLib.files(in: byTag.id).count == 2, "renaming a tag updates smart folders")
smartLib.deleteTag("идея")
check(smartLib.folder(both.id)?.smart?.tags == ["work"], "deleting a tag removes it from smart folders")
smartLib.updateSmartFolder(byTag.id, name: "Work", rule: SmartRule(types: ["python"]))
check(smartLib.folder(byTag.id)?.name == "Work" && smartLib.files(in: byTag.id).map(\.id) == [sCode.id], "editing a smart folder changes its rule")
check(smartLib.deleteFolder(byTag.id).isEmpty && smartLib.file(sCode.id) != nil, "deleting a smart folder keeps the files")
smartLib.flush()
let reloaded = LibraryStore(storeURL: dir.appendingPathComponent("smart.json"))
check(reloaded.folder(typeAndTag.id)?.smart?.types == ["text", "markdown"] && reloaded.folder(typeAndTag.id)?.isSmart == true, "smart folders are saved to disk")

// Contents of folders, archives and disk images, read without opening them
let peek = dir.appendingPathComponent("peek", isDirectory: true)
try FileManager.default.createDirectory(at: peek.appendingPathComponent("src/deep"), withIntermediateDirectories: true)
try "hello".write(to: peek.appendingPathComponent("a.txt"), atomically: true, encoding: .utf8)
try String(repeating: "x", count: 2000).write(to: peek.appendingPathComponent("src/deep/Привет мир.md"), atomically: true, encoding: .utf8)
try "hidden".write(to: peek.appendingPathComponent(".secret"), atomically: true, encoding: .utf8)
let folderListing = ContentsLister.listFolder(peek)
check(folderListing.files == 2 && folderListing.folders == 2 && folderListing.size == 2005, "folder listing counts files, folders and bytes (hidden files skipped)")
check(folderListing.entries.first?.name == "src" && folderListing.entries.first?.children?.first?.children?.first?.name == "Привет мир.md", "folders come first and nest")
check(folderListing.entries.first?.size == 2000, "a folder's size is the sum of what is inside")
func shell(_ path: String, _ args: [String], in directory: URL? = nil) -> Bool {
    let p = Process(); p.executableURL = URL(fileURLWithPath: path); p.arguments = args; p.currentDirectoryURL = directory
    p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
    do { try p.run() } catch { return false }
    p.waitUntilExit(); return p.terminationStatus == 0
}
let zipURL = dir.appendingPathComponent("sample.zip")
check(shell("/usr/bin/zip", ["-qr", zipURL.path, "a.txt", "src"], in: peek), "test zip is created")
if let listing = try? ContentsLister.list(zipURL) {
    check(listing.files == 2 && listing.folders == 2 && listing.entries.contains { $0.name == "a.txt" && $0.size == 5 }, "zip contents are listed")
    check(listing.entries.first?.children?.first?.children?.first?.name == "Привет мир.md", "non-ASCII names with spaces survive in a zip listing")
} else { check(false, "zip contents are listed") }
let tarURL = dir.appendingPathComponent("sample.tar")
check(shell("/usr/bin/tar", ["-cf", tarURL.path, "a.txt", "src"], in: peek), "test TAR is created")
check(ContentsLister.quickLookListing(tarURL, isDirectory: false)?.files == 2, "Quick Look reads plain TAR in its sandbox")
let dotFile = peek.appendingPathComponent("._user.txt")
try Data("plain text".utf8).write(to: dotFile)
let dotTar = dir.appendingPathComponent("dot.tar")
check(shell("/usr/bin/tar", ["--no-mac-metadata", "-cf", dotTar.path, "._user.txt"], in: peek), "test TAR keeps a normal dot-underscore file")
check(ContentsLister.quickLookListing(dotTar, isDirectory: false)?.entries.first?.name == "._user.txt",
      "TAR hides AppleDouble metadata without hiding ordinary files")

let brokenTar = dir.appendingPathComponent("truncated.tar")
var shortTarHeader = Data(repeating: 0, count: 512)
shortTarHeader[0] = 120
shortTarHeader.replaceSubrange(124..<136, with: "777777777777".utf8)
try shortTarHeader.write(to: brokenTar)
check(ContentsLister.listTar(brokenTar) == nil, "TAR entry size cannot point outside the file")
let tgzURL = dir.appendingPathComponent("sample.tar.gz")
check(shell("/usr/bin/tar", ["-czf", tgzURL.path, "a.txt", "src"], in: peek), "test tar.gz is created")
check((try? ContentsLister.list(tgzURL))?.files == 2, "tar.gz contents are listed")
check(ContentsLister.quickLookListing(tgzURL, isDirectory: false) == nil, "Quick Look does not launch tools for compressed TAR")
let timeoutBegan = ProcessInfo.processInfo.systemUptime
let timedOutTool = try? ContentsLister.run("/bin/sh", ["-c", "trap '' TERM; while :; do :; done"], timeout: 0.1)
check(timedOutTool == nil && ProcessInfo.processInfo.systemUptime - timeoutBegan < 3,
      "contents tool timeout escalates when SIGTERM is ignored")
let notArchive = dir.appendingPathComponent("broken.zip")
try "not a zip".write(to: notArchive, atomically: true, encoding: .utf8)
check((try? ContentsLister.list(notArchive)) == nil, "a broken archive is an error, not an empty listing")
check(ContentsLister.kind(of: URL(fileURLWithPath: "/a/b.DMG")) == .diskImage && ContentsLister.kind(of: URL(fileURLWithPath: "/a/b.tar.xz")) == .archive
      && ContentsLister.kind(of: URL(fileURLWithPath: "/a/b.md")) == nil, "containers are recognised by name")
let dmgURL = dir.appendingPathComponent("sample.dmg")
if shell("/usr/bin/hdiutil", ["create", "-quiet", "-srcfolder", peek.path, "-format", "UDZO", "-volname", "PeekTest", dmgURL.path]) {
    if let listing = try? ContentsLister.list(dmgURL) {
        check(listing.files == 2 && listing.entries.contains { $0.name == "a.txt" }, "dmg contents are listed")
    } else { check(false, "dmg contents are listed") }
    let info = (try? ContentsLister.run("/usr/bin/hdiutil", ["info"], timeout: 30))?.out ?? Data()
    check(!String(decoding: info, as: UTF8.self).contains("sample.dmg"), "the dmg is detached again")
} else { print("skip: hdiutil cannot create an image here") }

// Encodings: detection of 8-bit Cyrillic and byte-for-byte round trips
let russian = "Привет, мир! Это обычный русский текст для проверки кодировки."
for enc in ["Windows-1251", "KOI8-R", "CP866"] {
    let url = dir.appendingPathComponent("enc.txt")
    try FileLoader.write(russian, to: url, encoding: enc)
    let back = try FileLoader.read(url)
    check(back.text == russian && back.encoding == enc, "\(enc) is detected and round-trips")
}
for (name, bytes) in [("utf8", Array("a\r\nб\n".utf8)), ("utf8-bom", [0xEF, 0xBB, 0xBF] + Array("x\r\ny".utf8)),
                      ("utf16", [0xFF, 0xFE, 0x61, 0x00, 0x0D, 0x00, 0x0A, 0x00])] {
    let url = dir.appendingPathComponent("golden.txt")
    try Data(bytes).write(to: url)
    let loaded = try FileLoader.read(url)
    try FileLoader.write(loaded.text, to: url, encoding: loaded.encoding)
    check(Array(try Data(contentsOf: url)) == bytes, "\(name): open and save without changes keeps every byte")
}

// Saving keeps the file's identity: symbolic link and permissions
let real = dir.appendingPathComponent("real.txt")
let link = dir.appendingPathComponent("link.txt")
try "one".write(to: real, atomically: true, encoding: .utf8)
try? FileManager.default.removeItem(at: link)
try FileManager.default.createSymbolicLink(at: link, withDestinationURL: real)
try FileManager.default.setAttributes([.posixPermissions: 0o640], ofItemAtPath: real.path)
try FileLoader.write("two", to: link, encoding: "UTF-8")
check((try? FileManager.default.destinationOfSymbolicLink(atPath: link.path)) != nil, "saving through a symlink keeps the link")
let watchedFile = dir.appendingPathComponent("watch-test.txt")
let watchedMoved = dir.appendingPathComponent("watch-test-moved.txt")
try Data("first".utf8).write(to: watchedFile)
var watchChanges = 0
let sampleWatcher = FileWatcher { watchChanges += 1 }
sampleWatcher.watch(urls: [watchedFile])
try FileManager.default.moveItem(at: watchedFile, to: watchedMoved)
RunLoop.current.run(until: Date().addingTimeInterval(0.45))
try Data("second".utf8).write(to: watchedFile)
let firstDeadline = Date().addingTimeInterval(3)
while watchChanges < 2 && firstDeadline > Date() { RunLoop.current.run(until: Date().addingTimeInterval(0.05)) }
check(watchChanges >= 2, "watcher reattaches to a file recreated after the first retry")
let changesBeforeWrite = watchChanges
try Data("third".utf8).write(to: watchedFile, options: .atomic)
let writeDeadline = Date().addingTimeInterval(3)
while watchChanges == changesBeforeWrite && writeDeadline > Date() { RunLoop.current.run(until: Date().addingTimeInterval(0.05)) }
check(watchChanges > changesBeforeWrite, "watcher detects subsequent atomic saves")
sampleWatcher.stopAll()
check((try? String(contentsOf: real, encoding: .utf8)) == "two", "the link target got the new text")
let perms = (try? FileManager.default.attributesOfItem(atPath: real.path))?[.posixPermissions] as? Int
check(perms == 0o640, "saving keeps file permissions")

// Crash recovery store
let drafts = DraftStore(directory: dir.appendingPathComponent("recovery"))
drafts.save(path: "/a/b.md", text: "draft")
check(drafts.entries().map(\.text) == ["draft"], "draft is stored")
drafts.remove(path: "/a/b.md")
check(drafts.entries().isEmpty, "draft is removed")

// Search options, regular expressions and replace
let hello = "Hello hello HELLO world"
check(TextSearch.ranges(of: "hello", in: hello).count == 3, "default search ignores case")
check(TextSearch.ranges(of: "hello", in: hello, options: SearchOptions(caseSensitive: true)).count == 1, "match case")
check(TextSearch.ranges(of: "wor", in: hello, options: SearchOptions(wholeWord: true)).isEmpty, "whole word rejects a part of a word")
check(TextSearch.ranges(of: "world", in: hello, options: SearchOptions(wholeWord: true)).count == 1, "whole word finds a word")
check(TextSearch.ranges(of: "h.llo", in: hello, options: SearchOptions(regex: true)).count == 3, "regular expression")
check(!TextSearch.isValid("(", SearchOptions(regex: true)) && TextSearch.isValid("(", SearchOptions()), "invalid pattern is detected only in regex mode")
check(TextSearch.ranges(of: "x*", in: "abc", options: SearchOptions(regex: true)).isEmpty, "empty matches are ignored")
check(TextSearch.replaceAll("hello", with: "bye", in: hello).text == "bye bye bye world", "replace all")
check(TextSearch.replaceAll("(\\w+) (\\w+)", with: "$2 $1", in: "ab cd", options: SearchOptions(regex: true)).text == "cd ab", "regex replace with groups")
check(TextSearch.replaceOne("hello", with: "X", in: hello, index: 1) == "Hello X HELLO world", "replace one")

// Line endings: mixed endings survive an open and save
for raw in ["a\r\nb\nc\rd", "a\r\nb\r\n", "a\nb\n", "a\rb\r", "\r\n\r\n", "no break", "a\n\rb"] {
    let parsed = LineEndings.parse(raw)
    check(!parsed.normalized.contains("\r") && parsed.endings.apply(to: parsed.normalized) == raw, "line endings round trip: \(raw.debugDescription)")
}
check(LineEndings.parse("a\r\nb\r\nc\n").endings.apply(to: "a\nb\nc\nNEW\n") == "a\r\nb\r\nc\nNEW\r\n", "added lines take the dominant ending after the recorded ones")

// Multi-line search and replace
let multi = "one\ntwo\nthree\ntwo"
let hits = TextSearch.locate("two", in: multi)
check(hits.map(\.unit) == [1, 3] && hits.allSatisfy { $0.occurrence == 0 }, "hits know their line")
check(TextSearch.locate("one\\ntwo", in: multi, options: SearchOptions(regex: true)).count == 1, "a regular expression can match across lines")
check(TextSearch.replaceAll("one\\ntwo", with: "X", in: multi, options: SearchOptions(regex: true)).text == "X\nthree\ntwo", "multi-line replace")
check(TextSearch.locate("^t", in: multi, options: SearchOptions(regex: true)).count == 3, "^ matches at every line start")
check(TextSearch.apply(TextSearch.edits("two", with: "2", in: multi), to: multi) == "one\n2\nthree\n2", "edits apply back to front")

// Outline
func titles(_ text: String, _ type: FileType) -> [String] { Outline.items(text, type: type).map(\.title) }
check(titles("# A\n```\n# no\n```\n## B", .markdown) == ["A", "B"], "markdown outline skips code fences")
check(titles("class A:\n    def f(self):\n        pass\ndef g(): pass", .python) == ["class A", "def f", "def g"], "python outline")
check(titles("struct S {\n  func go() {}\n}", .swift) == ["struct S", "func go"], "swift outline")
check(titles("function a() {}\nconst b = (x) => 1", .javascript) == ["function a", "b()"], "javascript outline")
check(titles("[main]\nk=v\n[other]", .config) == ["main", "other"], "ini outline")
check(titles("\\section{Intro}\n\\subsection{More}", .tex) == ["Intro", "More"], "tex outline")
check(titles("func main() {}\ntype T struct{}", .go) == ["func main", "type T"], "go outline")
check(titles("a: 1\nb:\n  c: 2", .yaml) == ["a", "b"], "yaml outline lists top-level keys")
check(titles("int main(int argc) {\n  if (x) {}\n}", .cpp) == ["main()"], "c outline ignores control flow")

// Diff and three-way merge
let mergeBase = ["a", "b", "c", "d"]
check(LineDiff.merge(base: mergeBase, mine: ["a", "B", "c", "d"], theirs: ["a", "b", "c", "D"]).lines == ["a", "B", "c", "D"], "merge combines changes in different places")
let clash = LineDiff.merge(base: mergeBase, mine: ["a", "mine", "c", "d"], theirs: ["a", "disk", "c", "d"])
check(clash.conflicts == 1 && clash.lines.contains("<<<<<<< mine") && clash.lines.contains(">>>>>>> disk"), "merge marks a real conflict")
check(LineDiff.merge(base: mergeBase, mine: ["a", "x", "c", "d"], theirs: ["a", "x", "c", "d"]).conflicts == 0, "identical changes are not a conflict")
check(LineDiff.merge(base: mergeBase, mine: mergeBase, theirs: ["z"]).lines == ["z"], "no local edits: the disk wins")
check(LineDiff.diff(["a", "b"], ["a", "c", "b"]).map(\.op) == [.equal, .insert, .equal], "diff finds an inserted line")
check(LineDiff.diff([], []).isEmpty, "diff of nothing")

// New languages
check(FileType(url: URL(fileURLWithPath: "/x/main.go")) == .go && FileType(url: URL(fileURLWithPath: "/x/a.rs")) == .rust
      && FileType(url: URL(fileURLWithPath: "/x/a.sh")) == .shell && FileType(url: URL(fileURLWithPath: "/x/a.kts")) == .kotlin, "new language extensions")
func hasRole(_ line: String, _ type: FileType, _ word: String, _ role: SyntaxRole) -> Bool {
    SyntaxEngine.spans(line, type: type).spans.contains { span in
        (line as NSString).substring(with: span.range) == word && span.role == role
    }
}
check(hasRole("func main() {}", .go, "func", .keyword), "go keyword")
check(hasRole("let x = 1; // c", .rust, "// c", .comment) && hasRole("println!(\"a\");", .rust, "println!", .key), "rust comment and macro")
check(hasRole("select * from t", .sql, "select", .keyword) && hasRole("SELECT 1 -- c", .sql, "-- c", .comment), "sql is case-insensitive")
check(hasRole("echo $HOME # c", .shell, "$HOME", .key) && hasRole("echo $HOME # c", .shell, "# c", .comment), "shell variable and comment")
check(hasRole("def f; end", .ruby, "def", .keyword) && hasRole("@a = :b", .ruby, "@a", .key), "ruby")
check(hasRole("public class A {}", .java, "class", .keyword) && hasRole("fun f() = null", .kotlin, "fun", .keyword), "java and kotlin")

// Fuzzing: random and hostile input must neither crash nor stall the parsers
var rng = SystemRandomNumberGenerator()
let alphabet = Array("#*_`[]()<>!|-+=~\\/\"' \n\t\r0123456789abcXYZ{};:.,$@%&?áю😀")
func randomText(_ n: Int) -> String { String((0..<n).map { _ in alphabet.randomElement(using: &rng)! }) }
let fuzzStart = Date()
var fuzzRuns = 0
for _ in 0..<400 {
    let text = randomText(Int.random(in: 0...600, using: &rng))
    let lines = text.components(separatedBy: "\n")
    _ = MarkdownParser.parse(lines)
    _ = HTMLRenderer.markdown(lines)
    _ = CSVTable(lines: lines, delimiter: [",", ";", "\t"].randomElement(using: &rng)!)
    _ = Outline.items(text, type: FileType.allCases.randomElement(using: &rng)!)
    for t in FileType.allCases { _ = SyntaxEngine.states(lines, type: t); for l in lines.prefix(3) { _ = SyntaxEngine.spans(l, type: t) } }
    let parsed = LineEndings.parse(text)
    if parsed.endings.apply(to: parsed.normalized) != text { check(false, "fuzz: line endings lost data in \(text.debugDescription)") }
    fuzzRuns += 1
}
check(fuzzRuns == 400, "fuzz: parsers survive random input")
// Patterns that make a careless regex take exponential time
let evilLines = [String(repeating: "*", count: 5000), String(repeating: "[", count: 3000), String(repeating: "`a", count: 3000),
                 String(repeating: "a", count: 100_000), String(repeating: "<!--", count: 2000), "| " + String(repeating: "x | ", count: 2000)]
for line in evilLines {
    _ = MarkdownParser.parse([line]); _ = HTMLRenderer.markdown([line])
    for t in FileType.allCases { _ = SyntaxEngine.spans(line, type: t) }
}
check(Date().timeIntervalSince(fuzzStart) < 60, "fuzz: hostile lines are handled in bounded time")

// Archive listings: hostile paths and absurd depth
let deepPath = (0..<500).map { "d\($0)" }.joined(separator: "/") + "/f"
let hostile = ContentsLister.tree(from: [
    ContentsLister.Item(path: "../../etc/passwd", isDirectory: false, size: 5),
    ContentsLister.Item(path: "/abs/./x", isDirectory: false, size: Int64.max),
    ContentsLister.Item(path: "big", isDirectory: false, size: Int64.max),
    ContentsLister.Item(path: deepPath, isDirectory: false, size: 1),
    ContentsLister.Item(path: String(repeating: "n", count: 5000), isDirectory: false, size: 1),
])
check(hostile.truncated, "too-deep paths mark the listing as truncated")
check(!hostile.entries.contains { $0.name == ".." } && hostile.entries.contains { $0.name == "etc" }, "'..' never becomes a folder")
check(hostile.entries.allSatisfy { $0.name.count <= ContentsLister.nameLimit }, "long names are shortened")

// Audit regressions: external change detection, atomic replace failure safety, bounded prefix read, recovery triage
do {
    let extFile = dir.appendingPathComponent("external.md")
    try "v1\n".write(to: extFile, atomically: true, encoding: .utf8)
    let m1 = (try? FileManager.default.attributesOfItem(atPath: extFile.path))?[.modificationDate] as? Date
    check(!FileLoader.hasExternalChange(at: extFile, since: m1, baseNormalized: "v1\n"), "unchanged file has no external change")
    try "v2\n".write(to: extFile, atomically: true, encoding: .utf8)
    try FileManager.default.setAttributes([.modificationDate: Date(timeIntervalSinceNow: 5)], ofItemAtPath: extFile.path)
    check(FileLoader.hasExternalChange(at: extFile, since: m1, baseNormalized: "v1\n"), "modified file is detected as external change")

    // Atomic replacement failure must preserve original file rather than truncating in place
    let roDir = dir.appendingPathComponent("ro-dir")
    try FileManager.default.createDirectory(at: roDir, withIntermediateDirectories: true)
    let roFile = roDir.appendingPathComponent("keep.txt")
    try "original".write(to: roFile, atomically: true, encoding: .utf8)
    try FileManager.default.setAttributes([.posixPermissions: 0o555], ofItemAtPath: roDir.path)
    var threw = false
    do { try FileLoader.replaceFile(at: roFile, with: Data("overwritten".utf8)) } catch { threw = true }
    try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: roDir.path)
    check(threw, "replaceFile throws when atomic replacement fails")
    check((try? String(contentsOf: roFile, encoding: .utf8)) == "original", "original file stays intact on atomic replace failure")

    // Bounded prefix read for Quick Look
    let bigFile = dir.appendingPathComponent("prefix.txt")
    try String(repeating: "Привет ", count: 200).write(to: bigFile, atomically: true, encoding: .utf8)
    let pref = try FileLoader.readPrefix(bigFile, maxBytes: 50)
    check(pref.truncated && pref.text.utf8.count <= 50 && !pref.text.isEmpty, "readPrefix truncates cleanly without splitting UTF-8")
    let smallPref = try FileLoader.readPrefix(extFile, maxBytes: 1024)
    check(!smallPref.truncated && smallPref.text == "v2\n", "readPrefix returns full small file without truncation")

    // Recovery triage: missing source file must never be auto-deleted
    let triageStore = DraftStore(directory: dir.appendingPathComponent("triage-rec"))
    let avail = dir.appendingPathComponent("avail.md")
    try "disk".write(to: avail, atomically: true, encoding: .utf8)
    let sameFile = dir.appendingPathComponent("same.md")
    try "same".write(to: sameFile, atomically: true, encoding: .utf8)
    let missing = dir.appendingPathComponent("missing-drive/note.md")
    triageStore.save(path: avail.path, text: "edited")
    triageStore.save(path: sameFile.path, text: "same")
    triageStore.save(path: missing.path, text: "precious draft")
    let tr = triageStore.triage()
    check(tr.matching.map(\.path) == [sameFile.path], "triage marks identical draft as matching")
    check(tr.recoverable.map(\.path) == [avail.path], "triage marks differing draft as recoverable")
    check(tr.unavailable.map(\.path) == [missing.path], "triage keeps missing-source draft in unavailable")
    check(triageStore.entries().contains { $0.path == missing.path }, "unavailable draft is never auto-deleted")

    // Shared golden fixtures (tests/fixtures/core-vectors.json)
    let fixtureURL = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
        .appendingPathComponent("tests/fixtures/core-vectors.json")
    if let data = try? Data(contentsOf: fixtureURL),
       let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
        if let fms = json["frontmatter"] as? [[String: Any]] {
            for v in fms {
                let lines = v["lines"] as? [String] ?? []
                let expectedTags = v["expectedTags"] as? [String] ?? []
                let expectedFirst = v["expectedFirstBlock"] as? String ?? ""
                let blocks = MarkdownParser.parse(lines)
                check(kinds(blocks).first == expectedFirst, "fixture frontmatter block: \(v["name"] ?? "")")
                check(MarkdownParser.frontmatterTags(lines) == expectedTags, "fixture frontmatter tags: \(v["name"] ?? "")")
            }
        }
        if let wls = json["wikilinks"] as? [[String: Any]] {
            for v in wls {
                let text = v["text"] as? String ?? ""
                let expected = v["expected"] as? [[String: String]] ?? []
                let got = MarkdownParser.wikilinks(in: text)
                check(got.count == expected.count && zip(got, expected).allSatisfy { $0.0.target == $0.1["target"] && $0.0.label == $0.1["label"] },
                      "fixture wikilinks: \(v["name"] ?? "")")
            }
        }
        if let merges = json["merge"] as? [[String: Any]] {
            for v in merges {
                let base = v["base"] as? [String] ?? []
                let mine = v["mine"] as? [String] ?? []
                let theirs = v["theirs"] as? [String] ?? []
                let expLines = v["expectedLines"] as? [String] ?? []
                let expConf = v["expectedConflicts"] as? Int ?? 0
                let merged = LineDiff.merge(base: base, mine: mine, theirs: theirs)
                check(merged.conflicts == expConf && merged.lines == expLines, "fixture merge: \(v["name"] ?? "")")
            }
        }
        if let tables = json["tables"] as? [[String: Any]] {
            for v in tables {
                let lines = v["lines"] as? [String] ?? []
                let expHeader = v["expectedHeader"] as? [String] ?? []
                let expRows = v["expectedRows"] as? [[String]] ?? []
                let blocks = MarkdownParser.parse(lines)
                if case .table(let h, let r) = blocks.first {
                    check(h == expHeader && r == expRows, "fixture table: \(v["name"] ?? "")")
                } else {
                    check(false, "fixture table did not parse: \(v["name"] ?? "")")
                }
            }
        }
    } else {
        check(false, "could not load tests/fixtures/core-vectors.json")
    }

    // Myers diff on large 5000-line file with small edits
    let bigBase = (0..<5000).map { "line-\($0)" }
    var bigMine = bigBase; bigMine[10] = "line-10-mine"
    var bigTheirs = bigBase; bigTheirs[4990] = "line-4990-theirs"
    let bigMerged = LineDiff.merge(base: bigBase, mine: bigMine, theirs: bigTheirs)
    check(bigMerged.conflicts == 0 && bigMerged.lines.count == 5000
          && bigMerged.lines[10] == "line-10-mine" && bigMerged.lines[4990] == "line-4990-theirs",
          "Myers diff merges large 5000-line files cleanly")

    // Multi-file full-text search
    let f1 = dir.appendingPathComponent("search1.md")
    let f2 = dir.appendingPathComponent("search2.md")
    try "alpha\nNeedle here\nomega\n".write(to: f1, atomically: true, encoding: .utf8)
    try "nothing here\n".write(to: f2, atomically: true, encoding: .utf8)
    let fileHits = TextSearch.searchFiles([f1, f2], query: "needle")
    check(fileHits.count == 1 && fileHits[0].url == f1 && fileHits[0].line == 1, "TextSearch.searchFiles finds matches across files")

    // Frontmatter tags indexed by LibraryStore.extractTags
    let fmDoc = "---\ntags: [swift, release]\n---\nBody with #notes\n"
    check(LibraryStore.extractTags(from: fmDoc) == ["swift", "release", "notes"], "extractTags indexes YAML frontmatter tags alongside #hashtags")
} catch {
    check(false, "audit regression tests threw: \(error)")
}

try? FileManager.default.removeItem(at: dir)
exit(failures == 0 ? 0 : 1)
