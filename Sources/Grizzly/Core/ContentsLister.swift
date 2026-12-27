import Foundation
import Darwin

/// One line of a contents listing: a file or a folder, with everything below a folder in `children`.
struct ContentEntry: Identifiable, Hashable {
    /// Path inside the listed container; unique within a listing.
    var id: String
    var name: String
    var isDirectory: Bool
    /// Bytes; for a folder the sum of what is below it. Nil when unknown (a package, a virtual entry).
    var size: Int64?
    /// Nil for a file (what `List(_:children:)` expects), the entries below for a folder.
    var children: [ContentEntry]?
}

struct ContentsListing {
    var entries: [ContentEntry] = []
    var files = 0
    var folders = 0
    var size: Int64 = 0
    /// The container holds more than was read; only the first part is listed.
    var truncated = false
}

struct ContentsError: LocalizedError {
    var errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

/// Lists what is inside a folder, an archive (zip, tar, 7z, rar ...) or a disk image (dmg, iso) without opening it:
/// nothing is extracted and nothing is shown in Finder. Archives are read with the system's `bsdtar` in list mode;
/// a disk image is attached read-only and hidden, listed, and detached again.
enum ContentsLister {
    enum Kind { case folder, archive, diskImage }

    static let archiveExtensions: Set<String> = [
        "zip", "jar", "war", "apk", "epub", "tar", "tgz", "tbz", "tbz2", "txz", "7z", "rar", "cpio", "xar", "pkg", "lha", "lzh", "cab",
    ]
    static let imageExtensions: Set<String> = ["dmg", "iso", "cdr"]

    static let archiveLimit = 20_000
    static let folderLimit = 10_000
    /// Deeper paths are not listed: a hostile archive can nest folders far enough to overflow the stack of the recursive walk.
    static let depthLimit = 64
    /// Names longer than this are shortened for display.
    static let nameLimit = 255

    /// What a path is, judged by its name: nil for an ordinary file.
    static func kind(of url: URL) -> Kind? {
        let name = url.lastPathComponent.lowercased()
        let ext = url.pathExtension.lowercased()
        if imageExtensions.contains(ext) { return .diskImage }
        if archiveExtensions.contains(ext) || name.contains(".tar.") { return .archive }
        return nil
    }

    static func isContainer(_ url: URL) -> Bool { kind(of: url) != nil }

    /// Reads the contents. Blocks (a disk image can take seconds): call it off the main thread.
    static func list(_ url: URL) throws -> ContentsListing {
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &isDir) else { throw ContentsError("The file was not found.") }
        if isDir.boolValue { return listFolder(url) }
        switch kind(of: url) {
        case .diskImage:
            // An ISO is plain data that bsdtar reads without mounting; anything else (or an ISO it cannot read) is attached.
            if url.pathExtension.lowercased() != "dmg", let listing = try? listArchive(url), listing.files + listing.folders > 0 { return listing }
            return try listImage(url)
        case .archive, .folder, nil:
            return try listArchive(url)
        }
    }

    /// В расширении App Sandbox допустимы только встроенные парсеры.
    static func quickLookListing(_ url: URL, isDirectory: Bool) -> ContentsListing? {
        if isDirectory { return listFolder(url) }
        let ext = url.pathExtension.lowercased()
        if zipExtensions.contains(ext) { return listZip(url) }
        if ext == "tar" { return listTar(url) }
        return nil
    }

    // MARK: Folders

    static func listFolder(_ root: URL, limit: Int = folderLimit) -> ContentsListing {
        let base = root.standardizedFileURL.path
        var items: [Item] = []
        var truncated = false
        let keys: [URLResourceKey] = [.isDirectoryKey, .isPackageKey, .fileSizeKey]
        if let walker = FileManager.default.enumerator(at: root, includingPropertiesForKeys: keys,
                                                       options: [.skipsHiddenFiles, .skipsPackageDescendants]) {
            for case let url as URL in walker {
                if items.count >= limit { truncated = true; break }
                let values = try? url.resourceValues(forKeys: Set(keys))
                let full = url.standardizedFileURL.path
                guard full.hasPrefix(base + "/") else { continue }
                let relative = String(full.dropFirst(base.count + 1))
                let isPackage = values?.isPackage == true
                let isDir = values?.isDirectory == true && !isPackage
                items.append(Item(path: relative, isDirectory: isDir, size: isDir ? nil : values?.fileSize.map(Int64.init)))
            }
        }
        var listing = tree(from: items)
        listing.truncated = listing.truncated || truncated
        return listing
    }

    // MARK: Archives

    static let zipExtensions: Set<String> = ["zip", "jar", "war", "apk", "epub"]

    static func listArchive(_ url: URL, limit: Int = archiveLimit) throws -> ContentsListing {
        let ext = url.pathExtension.lowercased()
        if zipExtensions.contains(ext), let listing = listZip(url, limit: limit) {
            return listing
        }
        if ext == "tar", let listing = listTar(url, limit: limit) {
            return listing
        }
        let result = try run("/usr/bin/bsdtar", ["-tvf", url.path], timeout: 30, lineLimit: limit + 1)
        let items = parseTarListing(String(decoding: result.out, as: UTF8.self))
        if items.isEmpty {
            if result.status != 0 { throw ContentsError(result.err.isEmpty ? "The archive could not be read." : result.err) }
        }
        var listing = tree(from: Array(items.prefix(limit)))
        listing.truncated = listing.truncated || result.cut || items.count > limit
        return listing
    }

    /// Reads a ZIP file's Central Directory directly in pure Swift (no subprocess, works inside App Sandbox).
    /// Returns nil for ZIP64 or non-standard archives so the caller can fall back to `bsdtar`.
    static func listZip(_ url: URL, limit: Int = archiveLimit) -> ContentsListing? {
        guard let fh = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? fh.close() }
        guard let fileSize = try? fh.seekToEnd(), fileSize >= 22 else { return nil }

        let tailSize = min(fileSize, UInt64(65535 + 22))
        let tailOffset = fileSize - tailSize
        guard (try? fh.seek(toOffset: tailOffset)) != nil,
              let tail = try? fh.read(upToCount: Int(tailSize)),
              tail.count >= 22 else { return nil }

        func u16(_ d: Data, _ i: Int) -> UInt16 {
            UInt16(d[d.startIndex + i]) | (UInt16(d[d.startIndex + i + 1]) << 8)
        }
        func u32(_ d: Data, _ i: Int) -> UInt32 {
            UInt32(d[d.startIndex + i])
                | (UInt32(d[d.startIndex + i + 1]) << 8)
                | (UInt32(d[d.startIndex + i + 2]) << 16)
                | (UInt32(d[d.startIndex + i + 3]) << 24)
        }

        // Locate End of Central Directory (EOCD) signature: PK\x05\x06 (0x06054b50)
        var eocdPos: Int?
        var i = tail.count - 22
        while i >= 0 {
            if u32(tail, i) == 0x06054b50 {
                let commentLen = Int(u16(tail, i + 20))
                if i + 22 + commentLen == tail.count {
                    eocdPos = i
                    break
                }
            }
            i -= 1
        }
        guard let eocd = eocdPos else { return nil }

        let totalEntries = u16(tail, eocd + 10)
        let cdSize = u32(tail, eocd + 12)
        let cdOffset = u32(tail, eocd + 16)
        // ZIP64 sentinel values: let bsdtar handle it.
        if totalEntries == 0xFFFF || cdSize == 0xFFFFFFFF || cdOffset == 0xFFFFFFFF { return nil }
        guard UInt64(cdOffset) + UInt64(cdSize) <= fileSize else { return nil }
        // Guard against huge central directories in memory.
        guard cdSize <= 32_000_000 else { return nil }

        guard (try? fh.seek(toOffset: UInt64(cdOffset))) != nil,
              let cd = try? fh.read(upToCount: Int(cdSize)),
              cd.count == Int(cdSize) else { return nil }

        var items: [Item] = []
        var truncated = false
        var pos = 0
        while pos + 46 <= cd.count {
            guard u32(cd, pos) == 0x02014b50 else { break }
            let uncompSize = u32(cd, pos + 24)
            let nameLen = Int(u16(cd, pos + 28))
            let extraLen = Int(u16(cd, pos + 30))
            let commentLen = Int(u16(cd, pos + 32))
            let nextPos = pos + 46 + nameLen + extraLen + commentLen
            guard nextPos <= cd.count else { break }

            if items.count >= limit { truncated = true; break }

            let nameData = cd.subdata(in: (pos + 46)..<(pos + 46 + nameLen))
            var path = String(data: nameData, encoding: .utf8)
                ?? String(data: nameData, encoding: .isoLatin1)
                ?? ""
            while path.hasPrefix("./") { path.removeFirst(2) }
            let isDir = path.hasSuffix("/")
            while path.hasSuffix("/") { path.removeLast() }
            if !path.isEmpty && path != "." && !path.hasPrefix("__MACOSX/") && path != "__MACOSX" {
                items.append(Item(path: path, isDirectory: isDir, size: isDir ? nil : Int64(uncompSize)))
            }
            pos = nextPos
        }

        var listing = tree(from: items)
        listing.truncated = listing.truncated || truncated
        return listing
    }

    /// Reads an uncompressed TAR archive incrementally in pure Swift (no subprocess, works inside App Sandbox).
    static func listTar(_ url: URL, limit: Int = archiveLimit) -> ContentsListing? {
        guard let fh = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? fh.close() }
        guard let fileSize = try? fh.seekToEnd(), fileSize >= 512 else { return nil }
        guard (try? fh.seek(toOffset: 0)) != nil else { return nil }

        func cString(_ d: Data, _ start: Int, _ len: Int) -> String {
            let slice = d.subdata(in: start..<(start + len))
            let trimmed = slice.prefix(while: { $0 != 0 })
            return String(data: trimmed, encoding: .utf8) ?? String(data: trimmed, encoding: .isoLatin1) ?? ""
        }

        var items: [Item] = []
        var truncated = false
        var offset: UInt64 = 0
        var nextLongName: String?

        while offset <= fileSize - 512 {
            guard (try? fh.seek(toOffset: offset)) != nil,
                  let header = try? fh.read(upToCount: 512),
                  header.count == 512 else { break }
            // Two zero blocks mark the end of a TAR archive.
            if header.allSatisfy({ $0 == 0 }) { break }

            let sizeStr = cString(header, 124, 12).trimmingCharacters(in: .whitespacesAndNewlines)
            guard let size = UInt64(sizeStr.isEmpty ? "0" : sizeStr, radix: 8) else { return nil }
            let typeFlag = header[156]
            // Сначала ограничиваем размер остатком файла, затем проверяем границу выровненных данных.
            let dataOffset = offset + 512
            let available = fileSize - dataOffset
            guard size <= available, size <= UInt64(Int64.max) else { return nil }
            let padding = (512 - size % 512) % 512
            guard padding <= available - size else { return nil }
            let nextOffset = dataOffset + size + padding

            // GNU LongName ('L'): data block holds the full path for the next entry.
            if typeFlag == 76, size > 0, size < 65536 {
                if let nameData = try? fh.read(upToCount: Int(size)) {
                    nextLongName = cString(nameData, 0, nameData.count)
                }
                offset = nextOffset
                continue
            }
            // Skip PAX extended headers ('x', 'g').
            if typeFlag == 120 || typeFlag == 103 {
                offset = nextOffset
                continue
            }

            var path: String
            if let long = nextLongName {
                path = long
                nextLongName = nil
            } else {
                let name = cString(header, 0, 100)
                let magic = cString(header, 257, 6)
                let prefix = magic.hasPrefix("ustar") ? cString(header, 345, 155) : ""
                path = prefix.isEmpty ? name : "\(prefix)/\(name)"
            }
            while path.hasPrefix("./") { path.removeFirst(2) }
            let isDir = typeFlag == 53 || path.hasSuffix("/") // '5' == 53
            while path.hasSuffix("/") { path.removeLast() }
            if !path.isEmpty && path != "." {
                // AppleDouble хранит метаданные. Префикс ._ сам по себе допустим в имени обычного файла.
                if !isDir, size >= 4, path.split(separator: "/").last?.hasPrefix("._") == true,
                   let signature = try? fh.read(upToCount: 4), signature.elementsEqual([0, 5, 22, 7]) {
                    offset = nextOffset
                    continue
                }
                if items.count >= limit { truncated = true; break }
                items.append(Item(path: path, isDirectory: isDir, size: isDir ? nil : Int64(size)))
            }
            offset = nextOffset
        }

        var listing = tree(from: items)
        listing.truncated = listing.truncated || truncated
        return listing
    }

    /// Lines of `bsdtar -tv`: `-rw-r--r--  0 user group  1234 Oct 31 12:00 path/to/file`. The size is the number right before
    /// the date, so owner names with spaces do not matter; a symlink's ` -> target` is dropped.
    private static let tarListingRegex = try! NSRegularExpression(
            pattern: "^([-dlhcbps])[rwxsStT-]{9}[+@.]?\\s+\\d+\\s+.*?\\s(\\d+)\\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\s+\\d{1,2}\\s+(?:\\d{1,2}:\\d{2}|\\d{4})\\s(.*)$")

    static func parseTarListing(_ text: String) -> [Item] {
        var items: [Item] = []
        for line in text.split(separator: "\n", omittingEmptySubsequences: true) {
            let s = String(line)
            let ns = s as NSString
            guard let m = tarListingRegex.firstMatch(in: s, range: NSRange(location: 0, length: ns.length)) else { continue }
            let type = ns.substring(with: m.range(at: 1))
            var path = ns.substring(with: m.range(at: 3))
            if type == "l", let arrow = path.range(of: " -> ") { path = String(path[..<arrow.lowerBound]) }
            while path.hasPrefix("./") { path.removeFirst(2) }
            let isDir = type == "d" || path.hasSuffix("/")
            while path.hasSuffix("/") { path.removeLast() }
            if path.isEmpty || path == "." { continue }
            let size = Int64(ns.substring(with: m.range(at: 2)))
            items.append(Item(path: path, isDirectory: isDir, size: isDir ? nil : size))
        }
        return items
    }

    // MARK: Disk images

    static func listImage(_ url: URL) throws -> ContentsListing {
        let fm = FileManager.default
        let mountRoot = fm.temporaryDirectory.appendingPathComponent("grizzly-peek-\(UUID().uuidString)", isDirectory: true)
        try fm.createDirectory(at: mountRoot, withIntermediateDirectories: true)
        defer {
            // При таймауте вывод attach может быть неполным. Ищем тома только в каталоге этой операции.
            let prefix = mountRoot.resolvingSymlinksInPath().path + "/"
            for mounted in fm.mountedVolumeURLs(includingResourceValuesForKeys: nil, options: []) ?? []
                where mounted.resolvingSymlinksInPath().path.hasPrefix(prefix) {
                _ = try? run("/usr/bin/hdiutil", ["detach", mounted.path, "-force"], timeout: 15)
            }
            try? fm.removeItem(at: mountRoot)
        }

        // Read-only, not shown in Finder, no checksum pass, no auto-open. Input is closed, so an image that asks for a
        // password or for acceptance of a license fails at once instead of waiting for an answer.
        let attach = try run("/usr/bin/hdiutil",
                             ["attach", "-readonly", "-nobrowse", "-noverify", "-noautoopen", "-plist", "-mountroot", mountRoot.path, url.path],
                             timeout: 90)
        let entities = ((try? PropertyListSerialization.propertyList(from: attach.out, options: [], format: nil)) as? [String: Any])?["system-entities"] as? [[String: Any]] ?? []
        let devices = Set(entities.compactMap { ($0["dev-entry"] as? String).flatMap(wholeDisk) })
        defer { for device in devices { _ = try? run("/usr/bin/hdiutil", ["detach", device, "-force"], timeout: 60) } }

        let mounts = entities.compactMap { $0["mount-point"] as? String }
        guard attach.status == 0, !mounts.isEmpty else {
            throw ContentsError(attach.err.isEmpty ? "The image could not be read (it may need a password)." : attach.err)
        }
        if mounts.count == 1 { return listFolder(URL(fileURLWithPath: mounts[0])) }
        var combined = ContentsListing()
        for mount in mounts {
            let part = listFolder(URL(fileURLWithPath: mount))
            let name = (mount as NSString).lastPathComponent
            combined.entries.append(ContentEntry(id: name, name: name, isDirectory: true, size: part.size, children: part.entries))
            combined.files += part.files
            combined.folders += part.folders + 1
            combined.size += part.size
            combined.truncated = combined.truncated || part.truncated
        }
        return combined
    }

    /// `/dev/disk4s1` → `/dev/disk4`.
    private static func wholeDisk(_ entry: String) -> String? {
        guard let r = entry.range(of: "^/dev/disk\\d+", options: .regularExpression) else { return nil }
        return String(entry[r])
    }

    // MARK: Tree

    struct Item { var path: String; var isDirectory: Bool; var size: Int64? }

    private final class Node {
        var name: String
        var isDirectory: Bool
        var size: Int64?
        var children: [String: Node] = [:]
        init(name: String, isDirectory: Bool, size: Int64? = nil) { self.name = name; self.isDirectory = isDirectory; self.size = size }
    }

    /// Builds nested entries from flat paths. A folder that only appears as part of a path (zip files often have no entries
    /// for their folders) is created on the way.
    static func tree(from items: [Item]) -> ContentsListing {
        let root = Node(name: "", isDirectory: true)
        var skipped = false
        for item in items {
            // "." and ".." never name a place inside the container, and names are only labels: cut absurd ones.
            let parts = item.path.split(separator: "/", omittingEmptySubsequences: true)
                .filter { $0 != "." && $0 != ".." }
                .map { String($0.prefix(nameLimit)) }
            guard !parts.isEmpty else { continue }
            if parts.count > depthLimit { skipped = true; continue }
            var node = root
            for (i, part) in parts.enumerated() {
                let last = i == parts.count - 1
                if let next = node.children[part] {
                    if last { next.isDirectory = item.isDirectory || next.isDirectory; if !item.isDirectory { next.size = item.size } }
                    node = next
                } else {
                    let next = Node(name: part, isDirectory: last ? item.isDirectory : true, size: last && !item.isDirectory ? item.size : nil)
                    node.children[part] = next
                    node = next
                }
            }
        }
        var listing = ContentsListing()
        listing.truncated = skipped
        func convert(_ node: Node, path: String) -> ContentEntry {
            if !node.isDirectory {
                listing.files += 1
                listing.size = listing.size &+ max(0, node.size ?? 0)
                return ContentEntry(id: path, name: node.name, isDirectory: false, size: node.size, children: nil)
            }
            listing.folders += 1
            let kids = sorted(node.children.values.map { convert($0, path: path + "/" + $0.name) })
            let total = kids.reduce(Int64(0)) { $0 &+ max(0, $1.size ?? 0) }
            return ContentEntry(id: path, name: node.name, isDirectory: true, size: total, children: kids)
        }
        listing.entries = sorted(root.children.values.map { convert($0, path: $0.name) })
        return listing
    }

    /// Folders first, then by name the way Finder sorts (numbers by value).
    private static func sorted(_ entries: [ContentEntry]) -> [ContentEntry] {
        entries.sorted { a, b in
            if a.isDirectory != b.isDirectory { return a.isDirectory }
            return a.name.localizedStandardCompare(b.name) == .orderedAscending
        }
    }

    // MARK: Running tools

    struct RunResult { var out: Data; var err: String; var status: Int32; var cut: Bool }

    /// Runs a system tool with its input closed and a time limit. Output is read as it comes; with `lineLimit` the tool
    /// is stopped once that many lines arrived (a huge archive is listed in part rather than waited for).
    static func run(_ path: String, _ args: [String], timeout: TimeInterval, lineLimit: Int? = nil, byteLimit: Int = 16_000_000) throws -> RunResult {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: path)
        p.arguments = args
        // UTF-8 keeps non-ASCII names readable (the C locale prints them as octal escapes); the month names stay English.
        var env = ProcessInfo.processInfo.environment
        env["LC_ALL"] = "en_US.UTF-8"
        env["LANG"] = "en_US.UTF-8"
        p.environment = env
        p.standardInput = FileHandle.nullDevice
        let out = Pipe(), err = Pipe()
        p.standardOutput = out
        p.standardError = err
        do { try p.run() } catch { throw ContentsError("Could not start \((path as NSString).lastPathComponent).") }

        let outputs = [out.fileHandleForReading.fileDescriptor, err.fileHandleForReading.fileDescriptor]
        for fd in outputs {
            guard fcntl(fd, F_SETFL, O_NONBLOCK) != -1 else {
                kill(p.processIdentifier, SIGKILL)
                p.waitUntilExit()
                throw ContentsError("Could not read tool output.")
            }
        }
        var polling = outputs.map { pollfd(fd: $0, events: Int16(POLLIN), revents: 0) }
        var outData = Data()
        var errData = Data()
        var lines = 0
        var cut = false
        var timedOut = false
        var terminatedAt: TimeInterval?
        let deadline = ProcessInfo.processInfo.systemUptime + timeout
        var buffer = [UInt8](repeating: 0, count: 16_384)

        // Читаем оба потока без блокировки. Процесс с переполненным stderr или stdout не может сорвать таймаут.
        while p.isRunning || polling.contains(where: { $0.fd >= 0 }) {
            let now = ProcessInfo.processInfo.systemUptime
            if let stopped = terminatedAt {
                if now - stopped >= 0.5 {
                    if p.isRunning { kill(p.processIdentifier, SIGKILL) }
                    break
                }
            } else if now >= deadline || cut {
                timedOut = !cut
                terminatedAt = now
                if p.isRunning { p.terminate() }
            }
            let ready = polling.withUnsafeMutableBufferPointer { poll($0.baseAddress, nfds_t($0.count), 50) }
            if ready < 0 {
                if errno == EINTR { continue }
                if p.isRunning { kill(p.processIdentifier, SIGKILL) }
                p.waitUntilExit()
                throw ContentsError("Could not read tool output.")
            }
            for index in polling.indices where polling[index].fd >= 0 && polling[index].revents != 0 {
                let fd = polling[index].fd
                let count = buffer.withUnsafeMutableBytes { Darwin.read(fd, $0.baseAddress, $0.count) }
                if count == 0 || (count < 0 && errno != EAGAIN && errno != EINTR) {
                    polling[index].fd = -1
                } else if count > 0 && index == 0 && !cut {
                    let size = min(count, max(0, byteLimit - outData.count))
                    outData.append(contentsOf: buffer.prefix(size))
                    if lineLimit != nil { lines += buffer.prefix(size).reduce(0) { $0 + ($1 == 10 ? 1 : 0) } }
                    cut = size < count || lineLimit.map { lines >= $0 } == true
                } else if count > 0 && index == 1 {
                    errData.append(contentsOf: buffer.prefix(min(count, 4000 - errData.count)))
                }
            }
        }
        p.waitUntilExit()
        if timedOut { throw ContentsError("Reading took too long and was stopped.") }
        let message = String(decoding: errData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
        return RunResult(out: outData, err: message, status: cut ? 0 : p.terminationStatus, cut: cut)
    }
}
