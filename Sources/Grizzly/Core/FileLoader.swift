import AppKit
import Foundation

enum FileLoader {
    /// Reads a file and decodes it, trying UTF-8, UTF-16 (BOM) and then legacy 8-bit encodings.
    static func read(_ url: URL) throws -> (text: String, encoding: String) {
        if url.pathExtension.lowercased() == "rtf",
           let attributed = try? NSAttributedString(url: url, options: [:], documentAttributes: nil) {
            return (attributed.string, "RTF")
        }
        let size = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? Int ?? 0
        if size > maxFileSize { throw CocoaError(.fileReadTooLarge) }
        let data = try Data(contentsOf: url)
        return try decode(data)
    }

    /// Reads at most `maxBytes` bytes from a file (used by Quick Look so huge logs are never loaded in full).
    static func readPrefix(_ url: URL, maxBytes: Int) throws -> (text: String, encoding: String, truncated: Bool) {
        if url.pathExtension.lowercased() == "rtf" {
            let (text, enc) = try read(url)
            if text.utf8.count > maxBytes { return (String(text.prefix(maxBytes)), enc, true) }
            return (text, enc, false)
        }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        let raw = try handle.read(upToCount: maxBytes + 1) ?? Data()
        let truncated = raw.count > maxBytes
        var data = truncated ? raw.prefix(maxBytes) : raw
        // Avoid splitting a multi-byte UTF-8 sequence at the cut boundary.
        if truncated && !(data.starts(with: [0xFF, 0xFE]) || data.starts(with: [0xFE, 0xFF])) {
            var trim = 0
            while trim < 4 && !data.isEmpty {
                let last = data[data.index(before: data.endIndex)]
                if last & 0x80 == 0 { break }
                data = data.dropLast()
                trim += 1
                if last & 0xC0 == 0xC0 { break }
            }
        }
        let (text, enc) = try decode(Data(data))
        return (text, enc, truncated)
    }

    private static func decode(_ data: Data) throws -> (text: String, encoding: String) {
        if data.starts(with: [0xEF, 0xBB, 0xBF]), let s = String(data: data.dropFirst(3), encoding: .utf8) {
            return (s, "UTF-8")
        }
        if data.starts(with: [0xFF, 0xFE]) || data.starts(with: [0xFE, 0xFF]),
           let s = String(data: data, encoding: .utf16) {
            return (s, "UTF-16")
        }
        if let s = String(data: data, encoding: .utf8) { return (s, "UTF-8") }
        if let best = detectCyrillic(data) { return best }
        if let s = String(data: data, encoding: .isoLatin1) { return (s, "ISO-8859-1") }
        throw CocoaError(.fileReadInapplicableStringEncoding)
    }

    /// True when the file on disk has changed since `expectedModified` and its normalized text differs from `baseNormalized`.
    static func hasExternalChange(at url: URL, since expectedModified: Date?, baseNormalized: String) -> Bool {
        guard let expectedModified else { return false }
        let current = (try? FileManager.default.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date
        guard let current, current != expectedModified else { return false }
        guard let loaded = try? read(url) else { return true }
        let normalized = loaded.text
            .replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
        return normalized != baseNormalized
    }

    /// Files above this size are refused: the editor keeps several copies of the text in memory.
    static let maxFileSize = 200 * 1024 * 1024
    /// Above this size syntax colors are not computed (they would freeze the editor).
    static let highlightLimit = 2 * 1024 * 1024

    private static let eightBit: [(name: String, encoding: String.Encoding)] = [
        ("Windows-1251", .windowsCP1251),
        ("KOI8-R", cfEncoding(.KOI8_R)),
        ("CP866", cfEncoding(.dosRussian)),
    ]

    private static func cfEncoding(_ e: CFStringEncodings) -> String.Encoding {
        String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(e.rawValue)))
    }

    /// Windows-1251, KOI8-R and CP866 decode almost any bytes, so the right one is the reading that looks most like
    /// Russian: many lowercase letters, few capitals inside words and no box-drawing characters.
    /// Returns nil when no reading has Cyrillic letters (the caller then falls back to ISO-8859-1).
    static func detectCyrillic(_ data: Data) -> (text: String, encoding: String)? {
        var best: (text: String, encoding: String, score: Int)?
        for (name, encoding) in eightBit {
            guard let s = String(data: data, encoding: encoding) else { continue }
            var score = 0
            for u in s.unicodeScalars {
                switch u.value {
                case 0x0430...0x044F, 0x0451: score += 2
                case 0x0410...0x042F, 0x0401: score -= 1
                case 0x2500...0x259F: score -= 6
                default: break
                }
            }
            if best == nil || score > best!.score { best = (s, name, score) }
        }
        guard let best, best.score > 0 else { return nil }
        return (best.text, best.encoding)
    }

    /// Inverse of `read`: writes the text back in the encoding the file was read with (a UTF-8 BOM is kept).
    /// Throws `.fileWriteInapplicableStringEncoding` when the text has characters the encoding cannot hold.
    static func write(_ text: String, to url: URL, encoding: String) throws {
        let data: Data
        switch encoding {
        case "UTF-8":
            let hadBOM: Bool
            if let existing = try? FileHandle(forReadingFrom: url) {
                defer { try? existing.close() }
                hadBOM = (try? existing.read(upToCount: 3)) == Data([0xEF, 0xBB, 0xBF])
            } else {
                hadBOM = false
            }
            data = (hadBOM ? Data([0xEF, 0xBB, 0xBF]) : Data()) + Data(text.utf8)
        case "UTF-16":
            guard let body = text.data(using: .utf16LittleEndian) else { throw CocoaError(.fileWriteInapplicableStringEncoding) }
            data = Data([0xFF, 0xFE]) + body
        case "Windows-1251":
            guard let body = text.data(using: .windowsCP1251) else { throw CocoaError(.fileWriteInapplicableStringEncoding) }
            data = body
        case "KOI8-R", "CP866":
            let encoding = eightBit.first { $0.name == encoding }!.encoding
            guard let body = text.data(using: encoding) else { throw CocoaError(.fileWriteInapplicableStringEncoding) }
            data = body
        case "ISO-8859-1":
            guard let body = text.data(using: .isoLatin1) else { throw CocoaError(.fileWriteInapplicableStringEncoding) }
            data = body
        case "RTF":
            // Plain text is written back as a plain RTF document: the original formatting is not kept.
            let attributed = NSAttributedString(string: text)
            guard let body = try? attributed.data(
                from: NSRange(location: 0, length: attributed.length),
                documentAttributes: [.documentType: NSAttributedString.DocumentType.rtf]) else {
                throw CocoaError(.fileWriteUnknown)
            }
            data = body
        default:
            throw CocoaError(.fileWriteInapplicableStringEncoding)
        }
        try replaceFile(at: url, with: data)
    }

    /// Writes the data so that a crash never leaves half a file, and the file keeps what makes it the same file:
    /// a symbolic link still points where it did, and permissions, Finder tags and other attributes stay.
    static func replaceFile(at url: URL, with data: Data) throws {
        let fm = FileManager.default
        let target = url.resolvingSymlinksInPath()
        guard fm.fileExists(atPath: target.path) else {
            try data.write(to: target, options: .atomic)
            return
        }
        let temp = target.deletingLastPathComponent().appendingPathComponent(".grizzly-\(UUID().uuidString).tmp")
        do {
            try data.write(to: temp)
            _ = try fm.replaceItemAt(target, withItemAt: temp)
        } catch {
            try? fm.removeItem(at: temp)
            // Never fall back to writing in place: if the disk is full or the write fails mid-way,
            // the original file would be truncated. Keep the original intact and let the caller offer a copy.
            throw error
        }
    }
}
