import Foundation

/// Text alignment of a paragraph, written in the file as `<div align="center">text</div>` around the line.
enum MDAlign: String {
    case left, center, right, justify
}

/// One item of a check list; `line` is its 0-based line in the file, so a click on the circle can rewrite that line.
struct MDTask: Equatable {
    let done: Bool
    let text: String
    let line: Int
}

indirect enum MDBlock {
    case heading(Int, String)
    case paragraph(String)
    /// `* item` or `+ item`: dots.
    case bullets([String])
    /// `- item`: dashes.
    case dashes([String])
    case numbered([String])
    /// `- [ ] item` and `- [x] item`.
    case tasks([MDTask])
    case code(String, String)
    case quote(String)
    /// Callout quote: `> [!NOTE]`, `TIP`, `WARNING`, `IMPORTANT`, `CAUTION`.
    case callout(kind: String, body: String)
    case rule
    case table(header: [String], rows: [[String]])
    /// Leading YAML frontmatter (`--- ... ---`) at the top of a Markdown file.
    case frontmatter([(key: String, value: String)])
    /// The block with an explicit alignment.
    case aligned(MDAlign, MDBlock)
}

enum MarkdownParser {
    static func parse(_ lines: [String]) -> [MDBlock] {
        var blocks: [MDBlock] = []
        var i = 0

        if let (fields, nextIndex) = parseFrontmatter(lines) {
            blocks.append(.frontmatter(fields))
            i = nextIndex
        }

        while i < lines.count {
            let line = lines[i]
            let trimmed = line.trimmingCharacters(in: .whitespaces)

            if trimmed.isEmpty { i += 1; continue }

            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") {
                let fence = String(trimmed.prefix(3))
                let lang = String(trimmed.dropFirst(3)).trimmingCharacters(in: .whitespaces)
                var body: [String] = []
                i += 1
                while i < lines.count, !lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(fence) {
                    body.append(lines[i]); i += 1
                }
                i += 1
                blocks.append(.code(lang, body.joined(separator: "\n")))
                continue
            }

            if let (level, text) = heading(trimmed) {
                let (align, content) = splitAlignment(text)
                blocks.append(wrap(.heading(level, content), align)); i += 1; continue
            }

            if isRule(trimmed) { blocks.append(.rule); i += 1; continue }

            if trimmed.hasPrefix(">") {
                var q: [String] = []
                var align: MDAlign?
                while i < lines.count, lines[i].trimmingCharacters(in: .whitespaces).hasPrefix(">") {
                    var t = lines[i].trimmingCharacters(in: .whitespaces).dropFirst()
                    if t.hasPrefix(" ") { t = t.dropFirst() }
                    let (a, content) = splitAlignment(String(t))
                    if q.isEmpty { align = a }
                    q.append(content); i += 1
                }
                if let first = q.first, let kind = calloutKind(first) {
                    let body = q.dropFirst().joined(separator: "\n")
                    blocks.append(.callout(kind: kind, body: body))
                } else {
                    blocks.append(wrap(.quote(q.joined(separator: "\n")), align))
                }
                continue
            }

            if let first = listItem(trimmed) {
                // A run of items of the same kind is one list; a different marker starts the next one.
                var texts: [String] = []
                var tasks: [MDTask] = []
                while i < lines.count, let item = listItem(lines[i].trimmingCharacters(in: .whitespaces)), item.kind == first.kind {
                    if let done = item.done { tasks.append(MDTask(done: done, text: item.text, line: i)) } else { texts.append(item.text) }
                    i += 1
                }
                switch first.kind {
                case .task: blocks.append(.tasks(tasks))
                case .dash: blocks.append(.dashes(texts))
                case .dot: blocks.append(.bullets(texts))
                }
                continue
            }

            if numberedItem(trimmed) != nil {
                var items: [String] = []
                while i < lines.count, let b = numberedItem(lines[i].trimmingCharacters(in: .whitespaces)) {
                    items.append(b); i += 1
                }
                blocks.append(.numbered(items))
                continue
            }

            if trimmed.contains("|"), i + 1 < lines.count, isTableSeparator(lines[i + 1]) {
                var header = cells(trimmed)
                var rows: [[String]] = []
                i += 2
                while i < lines.count, lines[i].contains("|"),
                      !lines[i].trimmingCharacters(in: .whitespaces).isEmpty {
                    rows.append(cells(lines[i])); i += 1
                }
                let cols = max(header.count, rows.map(\.count).max() ?? 0)
                if header.count < cols { header += [String](repeating: "", count: cols - header.count) }
                rows = rows.map { r in r.count < cols ? r + [String](repeating: "", count: cols - r.count) : r }
                blocks.append(.table(header: header, rows: rows))
                continue
            }

            var para: [String] = []
            var align: MDAlign?
            while i < lines.count {
                let t = lines[i].trimmingCharacters(in: .whitespaces)
                if t.isEmpty || t.hasPrefix("```") || t.hasPrefix(">") || heading(t) != nil
                    || listItem(t) != nil || numberedItem(t) != nil || isRule(t) { break }
                let (a, content) = splitAlignment(t)
                if para.isEmpty { align = a } else if a != align { break }
                para.append(content); i += 1
            }
            if para.isEmpty { i += 1 } else { blocks.append(wrap(.paragraph(para.joined(separator: " ")), align)) }
        }
        return blocks
    }

    private static func heading(_ s: String) -> (Int, String)? {
        var level = 0
        for ch in s { if ch == "#" { level += 1 } else { break } }
        guard (1...6).contains(level), s.dropFirst(level).first == " " else { return nil }
        return (level, s.dropFirst(level).trimmingCharacters(in: .whitespaces))
    }

    private static func calloutKind(_ s: String) -> String? {
        let t = s.trimmingCharacters(in: .whitespaces).uppercased()
        guard t.hasPrefix("[!"), t.hasSuffix("]") else { return nil }
        let kind = String(t.dropFirst(2).dropLast())
        return ["NOTE", "TIP", "WARNING", "IMPORTANT", "CAUTION"].contains(kind) ? kind : nil
    }

    private static func isRule(_ s: String) -> Bool {
        let compact = s.replacingOccurrences(of: " ", with: "")
        guard compact.count >= 3, let c = compact.first, "-*_".contains(c) else { return false }
        return compact.allSatisfy { $0 == c }
    }

    private enum ListKind { case dot, dash, task }

    /// `- a`, `* a`, `+ a`, `- [ ] a`, `- [x] a`. `done` is set for check list items only.
    private static func listItem(_ s: String) -> (kind: ListKind, text: String, done: Bool?)? {
        guard s.count > 2, let marker = s.first, "-*+".contains(marker), s.dropFirst().first == " " else { return nil }
        let rest = String(s.dropFirst(2))
        if rest.hasPrefix("[ ] ") || rest == "[ ]" { return (.task, String(rest.dropFirst(min(4, rest.count))), false) }
        let lower = rest.lowercased()
        if lower.hasPrefix("[x] ") || lower == "[x]" { return (.task, String(rest.dropFirst(min(4, rest.count))), true) }
        return (marker == "-" ? .dash : .dot, rest, nil)
    }

    private static func wrap(_ block: MDBlock, _ align: MDAlign?) -> MDBlock {
        guard let align, align != .left else { return block }
        return .aligned(align, block)
    }

    /// `<div align="center">text</div>` -> (center, "text"); any other line comes back unchanged.
    static func splitAlignment(_ s: String) -> (MDAlign?, String) {
        let open = "<div align=\""
        guard s.hasPrefix(open), s.hasSuffix("</div>"), let quote = s.dropFirst(open.count).firstIndex(of: "\""),
              let align = MDAlign(rawValue: String(s[s.index(s.startIndex, offsetBy: open.count)..<quote])) else { return (nil, s) }
        let afterQuote = s.index(after: quote)
        guard s[afterQuote...].hasPrefix(">") else { return (nil, s) }
        let start = s.index(after: afterQuote)
        let end = s.index(s.endIndex, offsetBy: -"</div>".count)
        guard start <= end else { return (nil, s) }
        return (align, String(s[start..<end]))
    }

    /// Stable keys for the headings that can be folded (Title and Heading: `#` and `##`), by block index.
    /// The key is made of the level, the text and the position among equal headings, so it survives edits elsewhere.
    static func sectionKeys(_ blocks: [MDBlock]) -> [Int: String] {
        var seen: [String: Int] = [:]
        var keys: [Int: String] = [:]
        for (i, block) in blocks.enumerated() {
            var inner = block
            if case .aligned(_, let b) = block { inner = b }
            guard case .heading(let level, let text) = inner, level <= 2 else { continue }
            let base = "\(level)|\(text)"
            let n = seen[base, default: 0]
            seen[base] = n + 1
            keys[i] = "\(base)|\(n)"
        }
        return keys
    }

    private static func numberedItem(_ s: String) -> String? {
        guard let dot = s.firstIndex(of: "."), dot != s.startIndex,
              s[s.startIndex..<dot].allSatisfy(\.isNumber),
              s[s.index(after: dot)...].first == " " else { return nil }
        return String(s[s.index(dot, offsetBy: 2)...])
    }

    private static func isTableSeparator(_ s: String) -> Bool {
        let t = s.trimmingCharacters(in: .whitespaces)
        guard t.contains("-"), t.contains("|") else { return false }
        return t.allSatisfy { "|-: ".contains($0) }
    }

    private static func cells(_ s: String) -> [String] {
        var t = s.trimmingCharacters(in: .whitespaces)
        if t.hasPrefix("|") { t.removeFirst() }
        if t.hasSuffix("|") && !t.hasSuffix("\\|") { t.removeLast() }
        var out: [String] = []
        var cur = ""
        var inCode = false
        let chars = Array(t)
        var i = 0
        while i < chars.count {
            let c = chars[i]
            if c == "\\" && !inCode && i + 1 < chars.count && chars[i + 1] == "|" {
                cur.append("|"); i += 2; continue
            }
            if c == "`" { inCode.toggle(); cur.append(c); i += 1; continue }
            if c == "|" && !inCode {
                out.append(cur.trimmingCharacters(in: .whitespaces))
                cur = ""; i += 1; continue
            }
            cur.append(c); i += 1
        }
        out.append(cur.trimmingCharacters(in: .whitespaces))
        return out
    }

    /// Parses leading YAML frontmatter (`---` ... `---` or `...`) if present and valid.
    static func parseFrontmatter(_ lines: [String]) -> (fields: [(key: String, value: String)], nextIndex: Int)? {
        guard lines.count >= 3, lines[0].trimmingCharacters(in: .whitespaces) == "---" else { return nil }
        var closeIdx: Int?
        for idx in 1..<lines.count {
            let t = lines[idx].trimmingCharacters(in: .whitespaces)
            if t == "---" || t == "..." { closeIdx = idx; break }
        }
        guard let end = closeIdx, end > 1 else { return nil }

        var fields: [(key: String, value: String)] = []
        var listKey: String?
        var listItems: [String] = []
        func flushList() {
            if let k = listKey {
                fields.append((k, listItems.joined(separator: ", ")))
                listKey = nil
                listItems = []
            }
        }
        for idx in 1..<end {
            let raw = lines[idx]
            let trimmed = raw.trimmingCharacters(in: .whitespaces)
            if trimmed.isEmpty || trimmed.hasPrefix("#") { continue }
            if let _ = listKey, trimmed.hasPrefix("- ") {
                listItems.append(unquoteYAML(String(trimmed.dropFirst(2)).trimmingCharacters(in: .whitespaces)))
                continue
            }
            flushList()
            guard let colon = trimmed.firstIndex(of: ":"), colon != trimmed.startIndex else { return nil }
            let key = String(trimmed[..<colon]).trimmingCharacters(in: .whitespaces)
            let val = String(trimmed[trimmed.index(after: colon)...]).trimmingCharacters(in: .whitespaces)
            if val.isEmpty {
                listKey = key
                listItems = []
            } else if val.hasPrefix("[") && val.hasSuffix("]") {
                let inner = val.dropFirst().dropLast()
                let items = inner.split(separator: ",").map { unquoteYAML(String($0).trimmingCharacters(in: .whitespaces)) }.filter { !$0.isEmpty }
                fields.append((key, items.joined(separator: ", ")))
            } else {
                fields.append((key, unquoteYAML(val)))
            }
        }
        flushList()
        guard !fields.isEmpty else { return nil }
        return (fields, end + 1)
    }

    private static func unquoteYAML(_ s: String) -> String {
        if s.count >= 2 && ((s.hasPrefix("\"") && s.hasSuffix("\"")) || (s.hasPrefix("'") && s.hasSuffix("'"))) {
            return String(s.dropFirst().dropLast())
        }
        return s
    }

    /// Extracts tags listed under `tags:` or `tag:` in YAML frontmatter.
    static func frontmatterTags(_ lines: [String]) -> [String] {
        guard let (fields, _) = parseFrontmatter(lines) else { return [] }
        var out: [String] = []
        for (k, v) in fields where k.lowercased() == "tags" || k.lowercased() == "tag" {
            for part in v.split(separator: ",") {
                let t = String(part).trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "#"))
                if !t.isEmpty { out.append(t) }
            }
        }
        return out
    }

    /// Extracts `[[target]]` and `[[target|label]]` wikilinks outside fenced code blocks and inline code.
    static func wikilinks(in text: String) -> [(target: String, label: String)] {
        guard text.contains("[[") else { return [] }
        var out: [(String, String)] = []
        var inFence = false
        for line in text.components(separatedBy: "\n") {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.hasPrefix("```") || trimmed.hasPrefix("~~~") { inFence.toggle(); continue }
            if inFence { continue }
            let parts = line.components(separatedBy: "`")
            for (idx, part) in parts.enumerated() {
                if idx % 2 == 1 && idx < parts.count - 1 { continue }
                var search = part.startIndex
                while let open = part[search...].range(of: "[[") {
                    guard let close = part[open.upperBound...].range(of: "]]") else { break }
                    let body = String(part[open.upperBound..<close.lowerBound]).trimmingCharacters(in: .whitespaces)
                    if !body.isEmpty && !body.contains("[") && !body.contains("]") {
                        if let pipe = body.firstIndex(of: "|") {
                            let target = String(body[..<pipe]).trimmingCharacters(in: .whitespaces)
                            let label = String(body[body.index(after: pipe)...]).trimmingCharacters(in: .whitespaces)
                            if !target.isEmpty { out.append((target, label.isEmpty ? target : label)) }
                        } else {
                            out.append((body, body))
                        }
                    }
                    search = close.upperBound
                }
            }
        }
        return out
    }
}
