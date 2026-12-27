import Foundation

/// Turns parsed documents into self-contained HTML for the Quick Look preview.
enum HTMLRenderer {
    static func page(title: String, body: String) -> String {
        """
        <!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>\(escape(title))</title><style>
        :root { color-scheme: light dark; }
        body { font: 15px/1.55 -apple-system, "Helvetica Neue", sans-serif; margin: 22px 28px; }
        h1, h2, h3, h4, h5, h6 { line-height: 1.25; margin: 1.2em 0 .4em; }
        h1 { font-size: 1.8em; } h2 { font-size: 1.45em; } h3 { font-size: 1.2em; }
        pre, code { font: 13px/1.5 ui-monospace, Menlo, monospace; }
        pre { background: rgba(127,127,127,.14); padding: 12px 14px; border-radius: 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
        code { background: rgba(127,127,127,.18); padding: 1px 4px; border-radius: 4px; }
        pre code { background: none; padding: 0; }
        blockquote { margin: .8em 0; padding: 0 1em; border-left: 3px solid rgba(127,127,127,.5); opacity: .85; }
        hr { border: 0; border-top: 1px solid rgba(127,127,127,.4); }
        table { border-collapse: collapse; margin: .8em 0; }
        th, td { border: 1px solid rgba(127,127,127,.35); padding: 4px 10px; text-align: left; vertical-align: top; }
        th { background: rgba(127,127,127,.15); }
        .plain { margin: 0; padding: 0; background: none; }
        mark { color: inherit; border-radius: 3px; padding: 0 2px; }
        mark.violet { background: rgba(179,157,255,.45); } mark.pink { background: rgba(255,158,196,.45); }
        mark.orange { background: rgba(255,176,112,.45); } mark.mint { background: rgba(143,227,192,.45); }
        mark.blue { background: rgba(142,197,255,.45); }
        .note { opacity: .6; font-size: 12px; margin-top: 18px; }
        .ct-head { margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid rgba(127,127,127,.25); }
        .ct-title { font-size: 1.25em; font-weight: 600; margin: 0 0 4px; word-break: break-word; }
        .ct-meta { opacity: .65; font-size: 13px; }
        .ct-tree { list-style: none; margin: 0; padding: 0; }
        .ct-tree ul { list-style: none; margin: 0; padding-left: 18px; }
        .ct-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 3px 6px; border-radius: 5px; }
        .ct-row:hover { background: rgba(127,127,127,.10); }
        .ct-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .ct-size { opacity: .6; font-size: 12px; font-variant-numeric: tabular-nums; flex: none; }
        details > summary { cursor: pointer; list-style: none; }
        details > summary::-webkit-details-marker { display: none; }
        details > summary .ct-twist::before { content: "▸ "; opacity: .55; }
        details[open] > summary .ct-twist::before { content: "▾ "; opacity: .55; }
        .ct-empty { opacity: .65; padding: 18px 0; }
        </style></head><body>\(body)</body></html>
        """
    }

    static func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&#39;")
    }

    /// Only web and mail links stay clickable; `javascript:`, `file:` and relative targets become plain text.
    static func isSafeLink(_ target: String) -> Bool {
        let lower = target.lowercased()
        return lower.hasPrefix("http://") || lower.hasPrefix("https://") || lower.hasPrefix("mailto:")
    }

    static func code(_ lines: [String]) -> String {
        "<pre class=\"plain\">\(escape(lines.joined(separator: "\n")))</pre>"
    }

    static func csv(url: URL, lines: [String]) -> String {
        let table = CSVTable(lines: lines, delimiter: CSVTable.detectDelimiter(url: url, lines: lines))
        var out = "<table>"
        for (i, row) in table.rows.prefix(2000).enumerated() {
            let tag = i == 0 ? "th" : "td"
            out += "<tr>" + row.cells.map { "<\(tag)>\(escape($0))</\(tag)>" }.joined() + "</tr>"
        }
        return out + "</table>"
    }

    static func markdown(_ lines: [String]) -> String {
        var out = ""
        for block in MarkdownParser.parse(lines) { out += render(block) }
        return out
    }

    private static func render(_ block: MDBlock) -> String {
        var out = ""
        switch block {
        case .aligned(let align, let inner):
            out += "<div style=\"text-align:\(align.rawValue)\">" + render(inner) + "</div>"
        case .heading(let level, let text):
            let n = min(max(level, 1), 6)
            out += "<h\(n)>\(inline(text))</h\(n)>"
        case .paragraph(let text): out += "<p>\(inline(text))</p>"
        case .bullets(let items): out += "<ul>" + items.map { "<li>\(inline($0))</li>" }.joined() + "</ul>"
        case .dashes(let items): out += "<ul style=\"list-style-type:'– '\">" + items.map { "<li>\(inline($0))</li>" }.joined() + "</ul>"
        case .tasks(let items):
            out += "<ul style=\"list-style:none;padding-left:4px\">" + items.map {
                "<li>\($0.done ? "&#9679;" : "&#9675;") \($0.done ? "<s>\(inline($0.text))</s>" : inline($0.text))</li>"
            }.joined() + "</ul>"
        case .numbered(let items): out += "<ol>" + items.map { "<li>\(inline($0))</li>" }.joined() + "</ol>"
        case .code(_, let body): out += "<pre><code>\(escape(body))</code></pre>"
        case .quote(let text): out += "<blockquote>\(inline(text))</blockquote>"
        case .callout(let kind, let body):
            let color: String
            switch kind {
            case "TIP": color = "#1a7f37"
            case "WARNING": color = "#9a6700"
            case "IMPORTANT": color = "#8250df"
            case "CAUTION": color = "#cf222e"
            default: color = "#0969da"
            }
            out += "<div style=\"border-left:4px solid \(color);padding:8px 12px;margin:10px 0;background:rgba(128,128,128,.07);border-radius:0 6px 6px 0\"><div style=\"font-weight:600;color:\(color);margin-bottom:4px\">\(escape(kind))</div><div>\(inline(body))</div></div>"
        case .rule: out += "<hr>"
        case .table(let header, let rows):
            out += "<table><tr>" + header.map { "<th>\(inline($0))</th>" }.joined() + "</tr>"
            for r in rows { out += "<tr>" + r.map { "<td>\(inline($0))</td>" }.joined() + "</tr>" }
            out += "</table>"
        case .frontmatter(let fields):
            out += "<div style=\"border:1px solid rgba(128,128,128,.25);border-radius:8px;padding:8px 12px;margin:0 0 14px;font-size:.88em;opacity:.85\">"
            for (k, v) in fields {
                out += "<div><strong>\(escape(k)):</strong> \(escape(v))</div>"
            }
            out += "</div>"
        }
        return out
    }

    private static let inlineRules: [(NSRegularExpression, String)] = [
            ("\\*\\*([^*]+)\\*\\*", "<strong>$1</strong>"),
            ("(?<![*\\w])\\*([^*\\n]+)\\*(?!\\w)", "<em>$1</em>"),
            ("~~([^~]+)~~", "<s>$1</s>"),
            ("\\[\\^([^\\]\\s]+)\\]", "<sup>[$1]</sup>"),
            ("\\[\\[([^\\[\\]|]+)\\|([^\\[\\]]+)\\]\\]", "<span style=\"text-decoration:underline;opacity:.85\">$2</span>"),
            ("\\[\\[([^\\[\\]|]+)\\]\\]", "<span style=\"text-decoration:underline;opacity:.85\">$1</span>"),
            // The tags were escaped above; the few Grizzly writes itself are turned back.
            ("&lt;u&gt;(.*?)&lt;/u&gt;", "<u>$1</u>"),
            ("&lt;mark class=&quot;(violet|pink|orange|mint|blue)&quot;&gt;(.*?)&lt;/mark&gt;", "<mark class=\"$1\">$2</mark>"),
    ].map { (try! NSRegularExpression(pattern: $0.0), $0.1) }


    private static let codeOrLink = try! NSRegularExpression(pattern: "`([^`]+)`|\\[([^\\]]+)\\]\\(([^)\\s]+)\\)")
    private static let codeSpan = try! NSRegularExpression(pattern: "`([^`]+)`")

    /// Выделяем код и ссылки до применения форматирования. Подстановки создаются из экранированных частей.
    private static func inline(_ text: String, allowLinks: Bool = true) -> String {
        let source = text as NSString
        let pattern = allowLinks ? codeOrLink : codeSpan
        let marker = "\u{E000}\u{E001}\u{E002}"
        func literal(_ part: String) -> String {
            escape(part).replacingOccurrences(of: marker, with: "&#57344;&#57345;&#57346;")
        }
        var html: [String] = []
        var decorated = ""
        var offset = 0
        for match in pattern.matches(in: text, range: NSRange(location: 0, length: source.length)) {
            decorated += literal(source.substring(with: NSRange(location: offset, length: match.range.location - offset)))
            decorated += marker + String(html.count) + marker
            if match.range(at: 1).location != NSNotFound {
                html.append("<code>\(escape(source.substring(with: match.range(at: 1))))</code>")
            } else {
                let label = inline(source.substring(with: match.range(at: 2)), allowLinks: false)
                let target = source.substring(with: match.range(at: 3))
                html.append(isSafeLink(target) ? "<a href=\"\(escape(target))\">\(label)</a>" : label)
            }
            offset = NSMaxRange(match.range)
        }
        decorated += literal(source.substring(from: offset))
        for (regex, template) in inlineRules {
            let range = NSRange(location: 0, length: (decorated as NSString).length)
            decorated = regex.stringByReplacingMatches(in: decorated, range: range, withTemplate: template)
        }
        guard !html.isEmpty else { return decorated }
        return decorated.components(separatedBy: marker).enumerated().map { index, part in
            guard index % 2 == 1, let slot = Int(part), html.indices.contains(slot) else { return part }
            return html[slot]
        }.joined()
    }

    static func contents(name: String, listing: ContentsListing) -> String {
        var meta: [String] = ["Файлов / Files: \(listing.files)", "Папок / Folders: \(listing.folders)"]
        if listing.size > 0 {
            meta.append(ByteCountFormatter.string(fromByteCount: listing.size, countStyle: .file))
        }
        if listing.truncated {
            meta.append("показано не всё / truncated")
        }
        var out = "<div class=\"ct-head\"><div class=\"ct-title\">\(escape(name))</div><div class=\"ct-meta\">\(escape(meta.joined(separator: " · ")))</div></div>"
        if listing.entries.isEmpty {
            return out + "<div class=\"ct-empty\">Пусто / Empty</div>"
        }
        func renderNodes(_ entries: [ContentEntry], depth: Int) -> String {
            var html = depth == 0 ? "<ul class=\"ct-tree\">" : "<ul>"
            for entry in entries {
                let sizeText = (entry.size.map { $0 > 0 || !entry.isDirectory ? ByteCountFormatter.string(fromByteCount: $0, countStyle: .file) : "" }) ?? ""
                let sizeSpan = sizeText.isEmpty ? "" : "<span class=\"ct-size\">\(escape(sizeText))</span>"
                if entry.isDirectory {
                    let kids = entry.children ?? []
                    if kids.isEmpty {
                        html += "<li><div class=\"ct-row\"><span class=\"ct-name\">📁 \(escape(entry.name))</span>\(sizeSpan)</div></li>"
                    } else {
                        let openAttr = depth == 0 ? " open" : ""
                        html += "<li><details\(openAttr)><summary><div class=\"ct-row\"><span class=\"ct-name\"><span class=\"ct-twist\"></span>📁 \(escape(entry.name))</span>\(sizeSpan)</div></summary>"
                        html += renderNodes(kids, depth: depth + 1)
                        html += "</details></li>"
                    }
                } else {
                    html += "<li><div class=\"ct-row\"><span class=\"ct-name\">📄 \(escape(entry.name))</span>\(sizeSpan)</div></li>"
                }
            }
            return html + "</ul>"
        }
        out += renderNodes(listing.entries, depth: 0)
        return out
    }

    static func contentsUnavailable(name: String, size: Int64?) -> String {
        let sizeLine = size.map { "<div class=\"ct-meta\">\(escape(ByteCountFormatter.string(fromByteCount: $0, countStyle: .file)))</div>" } ?? ""
        return "<div class=\"ct-head\"><div class=\"ct-title\">\(escape(name))</div>\(sizeLine)</div>"
            + "<p class=\"note\">Содержимое этого формата недоступно в песочнице Quick Look. Откройте файл в Grizzly, чтобы посмотреть список файлов внутри.</p>"
            + "<p class=\"note\">Contents of this format cannot be read inside the Quick Look sandbox. Open the file in Grizzly to inspect its contents.</p>"
    }
}
