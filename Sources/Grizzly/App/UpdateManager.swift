import AppKit
import CryptoKit
import SwiftUI

/// Checks GitHub for a newer release, downloads its disk image inside the app and replaces the installed copy.
@MainActor
final class UpdateManager: ObservableObject {
    static let shared = UpdateManager()

    enum Phase: Equatable {
        case idle, checking, upToDate
        case available(ReleaseInfo)
        case downloading(Double)
        case installing
        case manual(URL)
        case failed(String)
    }

    @Published private(set) var phase: Phase = .idle
    /// The sheet over the main window; opened by the check at launch when a new version is out.
    @Published var sheetVisible = false
    private var task: Task<Void, Never>?

    var currentVersion: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    }

    /// Кодовое имя, которое интерфейс показывает рядом с версией.
    var codename: String {
        Bundle.main.object(forInfoDictionaryKey: "GrizzlyCodename") as? String ?? ""
    }

    private var archTag: String {
        #if arch(arm64)
        return "arm64"
        #else
        return "x64"
        #endif
    }

    private var assetSuffix: String { "-\(archTag).dmg" }

    /// `silent`: the check at launch. It says nothing when there is nothing new or the network is down.
    func check(silent: Bool) async {
        switch phase {
        case .checking, .downloading, .installing: return
        default: break
        }
        phase = .checking
        var request = URLRequest(url: UpdateCheck.latestReleaseURL, timeoutInterval: 15)
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        request.setValue("Grizzly/\(currentVersion)", forHTTPHeaderField: "User-Agent")
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
            if let release = try UpdateCheck.parse(data, assetSuffix: assetSuffix),
               UpdateCheck.isNewer(release.version, than: currentVersion) {
                phase = .available(release)
                if silent { sheetVisible = true }
            } else {
                phase = .upToDate
            }
        } catch {
            phase = silent ? .idle : .failed(L("Не удалось проверить обновления. Проверьте подключение к интернету."))
        }
    }

    func cancel() {
        task?.cancel()
        task = nil
        phase = .idle
    }

    func install(_ release: ReleaseInfo) {
        guard case .available = phase else { return }
        phase = .downloading(0)
        let version = currentVersion
        task = Task { [weak self] in
            guard let self else { return }
            var work: URL?
            defer { if let work { try? FileManager.default.removeItem(at: work) } }
            do {
                let dmg = try await Self.download(release.assetURL, name: release.assetName, sha256: release.sha256,
                                                  version: version) { [weak self] progress in
                    guard !Task.isCancelled else { return }
                    self?.phase = .downloading(progress)
                }
                work = dmg.deletingLastPathComponent()
                try Task.checkCancellation()
                self.phase = .installing
                let app = Bundle.main.bundleURL
                let signer = await Task.detached { Self.publisher(of: app) }.value
                guard let signer, FileManager.default.isWritableFile(atPath: app.deletingLastPathComponent().path) else {
                    NSWorkspace.shared.activateFileViewerSelecting([dmg])
                    self.phase = .manual(dmg)
                    work = nil // Файл остаётся доступен для ручной установки.
                    return
                }
                let staged = try await Task.detached {
                    try Self.stage(dmg: dmg, expected: release.version, publisher: signer)
                }.value
                if try self.replaceAndRelaunch(with: staged) { work = nil }
            } catch is CancellationError {
                // При отмене уже показан .idle. Старая задача не должна менять состояние новой загрузки.
            } catch let error as UpdateError {
                if !Task.isCancelled { self.phase = .failed(error.message) }
            } catch {
                if !Task.isCancelled { self.phase = .failed(L("Не удалось установить обновление.") + " (\(error.localizedDescription))") }
            }
        }
    }

    // MARK: Download

    private struct UpdateError: Error { let message: String }

    nonisolated private static let maxDownload: Int64 = 500 * 1024 * 1024

    /// Downloads a release file (the disk image). A dropped connection is retried and continues where it stopped
    /// (HTTP Range); the SHA-256 from the release notes is checked over the finished file.
    nonisolated private static func download(_ assetURL: URL, name: String, sha256 expectedHash: String?,
                                            version: String, progress: @MainActor (Double) -> Void) async throws -> URL {
        // A release without a published SHA-256 is never installed.
        guard let expected = expectedHash else { throw UpdateError(message: L("Не удалось скачать обновление.")) }
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("grizzly-update-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false,
                                                attributes: [.posixPermissions: 0o700])
        var verified = false
        defer { if !verified { try? FileManager.default.removeItem(at: dir) } }
        let file = dir.appendingPathComponent((name as NSString).lastPathComponent)
        guard FileManager.default.createFile(atPath: file.path, contents: nil) else {
            throw UpdateError(message: L("Не удалось скачать обновление."))
        }

        var received: Int64 = 0
        var total: Int64 = 0
        var lastShown = 0.0
        var lastError: Error?
        var finished = false

        for attempt in 0..<5 where !finished {
            if attempt > 0 { try await Task.sleep(nanoseconds: UInt64(attempt) * 1_500_000_000) }
            do {
                var request = URLRequest(url: assetURL, timeoutInterval: 30)
                request.setValue("Grizzly/\(version)", forHTTPHeaderField: "User-Agent")
                if received > 0 { request.setValue("bytes=\(received)-", forHTTPHeaderField: "Range") }
                let (bytes, response) = try await URLSession.shared.bytes(for: request)
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                // Redirects must still end on a trusted GitHub host.
                guard status == 200 || status == 206, let finalURL = response.url, UpdateCheck.isTrustedDownload(finalURL) else {
                    throw UpdateError(message: L("Не удалось скачать обновление."))
                }
                let out = try FileHandle(forWritingTo: file)
                defer { try? out.close() }
                if status == 206 {
                    let range = (response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Range")
                    guard received > 0, range?.hasPrefix("bytes \(received)-") == true else {
                        received = 0
                        throw URLError(.badServerResponse)
                    }
                    try out.seekToEnd()
                } else {
                    // The server sent the whole file again.
                    try out.truncate(atOffset: 0)
                    received = 0
                }
                let length = max(response.expectedContentLength, 0)
                guard length <= maxDownload - received else {
                    throw UpdateError(message: L("Не удалось скачать обновление."))
                }
                total = received + length

                var chunk = Data()
                for try await byte in bytes {
                    chunk.append(byte)
                    if chunk.count >= 1 << 16 {
                        guard Int64(chunk.count) <= maxDownload - received else {
                            throw UpdateError(message: L("Не удалось скачать обновление."))
                        }
                        try out.write(contentsOf: chunk)
                        received += Int64(chunk.count)
                        chunk.removeAll(keepingCapacity: true)
                        try Task.checkCancellation()
                        if total > 0, Double(received) / Double(total) - lastShown > 0.01 {
                            lastShown = Double(received) / Double(total)
                            await progress(min(lastShown, 1))
                        }
                    }
                }
                if !chunk.isEmpty {
                    guard Int64(chunk.count) <= maxDownload - received else {
                        throw UpdateError(message: L("Не удалось скачать обновление."))
                    }
                    try out.write(contentsOf: chunk)
                    received += Int64(chunk.count)
                }
                if length > 0 && received != total { throw URLError(.networkConnectionLost) }
                finished = true
            } catch is CancellationError {
                throw CancellationError()
            } catch let error as UpdateError {
                throw error
            } catch {
                lastError = error
            }
        }
        guard finished else {
            let why = lastError?.localizedDescription ?? ""
            throw UpdateError(message: L("Не удалось скачать обновление. Проверьте подключение к интернету.") + (why.isEmpty ? "" : " (\(why))"))
        }

        try Task.checkCancellation()
        let actual = try Self.sha256(of: file)
        guard actual == expected else {
            throw UpdateError(message: L("Контрольная сумма файла не совпала. Обновление не установлено."))
        }
        verified = true
        return file
    }

    nonisolated private static func sha256(of file: URL) throws -> String {
        let handle = try FileHandle(forReadingFrom: file)
        defer { try? handle.close() }
        var hasher = SHA256()
        while let data = try handle.read(upToCount: 1 << 20), !data.isEmpty {
            try Task.checkCancellation()
            hasher.update(data: data)
        }
        return hasher.finalize().map { String(format: "%02x", $0) }.joined()
    }

    // MARK: Install

    /// Opens the disk image, copies Grizzly.app out of it and checks that it is the app and version announced.
    nonisolated private static func stage(dmg: URL, expected: String, publisher: String) throws -> URL {
        let work = dmg.deletingLastPathComponent()
        let mount = work.appendingPathComponent("mount")
        try FileManager.default.createDirectory(at: mount, withIntermediateDirectories: true)
        defer { _ = run("/usr/bin/hdiutil", ["detach", "-force", mount.path], timeout: 15) }
        guard run("/usr/bin/hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount.path, dmg.path]) else {
            throw UpdateError(message: L("Не удалось открыть образ диска с обновлением."))
        }

        let source = mount.appendingPathComponent("Grizzly.app")
        let staged = work.appendingPathComponent("Grizzly.app")
        guard FileManager.default.fileExists(atPath: source.path),
              run("/usr/bin/ditto", [source.path, staged.path]) else {
            throw UpdateError(message: L("В образе диска нет Grizzly.app."))
        }
        let info = NSDictionary(contentsOf: staged.appendingPathComponent("Contents/Info.plist"))
        guard info?["CFBundleIdentifier"] as? String == "app.grizzly.Grizzly",
              UpdateCheck.normalized(info?["CFBundleShortVersionString"] as? String ?? "") == expected else {
            throw UpdateError(message: L("Скачанное приложение не совпало с анонсированной версией."))
        }
        guard verify(staged, publisher: publisher) else {
            throw UpdateError(message: L("Издатель скачанного приложения не совпал. Обновление не установлено."))
        }
        return staged
    }

    /// Team ID принимается только из действительной подписи, основанной на сертификате Apple.
    nonisolated private static func publisher(of app: URL) -> String? {
        guard let result = try? ContentsLister.run("/usr/bin/codesign", ["-dvv", app.path], timeout: 15),
              result.status == 0 else { return nil }
        let prefix = "TeamIdentifier="
        let team = result.err.split(separator: "\n").first { $0.hasPrefix(prefix) }.map { String($0.dropFirst(prefix.count)) }
        guard let team, team.utf8.count == 10,
              team.utf8.allSatisfy({ (65...90).contains($0) || (48...57).contains($0) }),
              verify(app, publisher: team) else { return nil }
        return team
    }

    nonisolated private static func verify(_ app: URL, publisher: String) -> Bool {
        let requirement = "anchor apple generic and certificate leaf[subject.OU] = \"\(publisher)\" and identifier \"app.grizzly.Grizzly\""
        return run("/usr/bin/codesign", ["--verify", "--deep", "--strict", "-R", requirement, app.path], timeout: 30)
    }

    nonisolated private static func run(_ path: String, _ args: [String], timeout: TimeInterval = 120) -> Bool {
        (try? ContentsLister.run(path, args, timeout: timeout))?.status == 0
    }

    /// Quits Grizzly (asking about unsaved edits first); a helper script swaps the bundle once the app has exited and opens it again.
    private func replaceAndRelaunch(with staged: URL) throws -> Bool {
        let destination = Bundle.main.bundleURL
        let state = AppState.shared
        guard FileManager.default.isWritableFile(atPath: destination.deletingLastPathComponent().path) else {
            throw UpdateError(message: L("Не удалось установить обновление."))
        }
        guard state.confirmDiscard(state.documents.map(\.id)) else {
            phase = .idle
            return false
        }
        state.saveSessionForRestart()
        let script = """
        PATH=/usr/bin:/bin:/usr/sbin:/sbin
        export PATH
        umask 077
        work="$(dirname "$2")"
        exec >>"$work/install.log" 2>&1
        for i in $(seq 1 300); do kill -0 "$1" 2>/dev/null || break; sleep 0.2; done
        kill -0 "$1" 2>/dev/null && exit 1
        swap="$(mktemp -d "$(dirname "$3")/.grizzly-update.XXXXXXXX")" || exit 1
        ditto "$2" "$swap/new.app" || { rm -rf "$swap"; exit 1; }
        mv "$3" "$swap/old.app" || { rm -rf "$swap"; exit 1; }
        if mv "$swap/new.app" "$3"; then
            rm -rf "$swap" "$work"
        else
            mv "$swap/old.app" "$3" && rm -rf "$swap"
        fi
        open "$3"
        """
        let helper = Process()
        helper.executableURL = URL(fileURLWithPath: "/bin/sh")
        helper.arguments = ["-c", script, "sh", String(ProcessInfo.processInfo.processIdentifier), staged.path, destination.path]
        try helper.run()
        // AppDelegate завершает процесс штатно. Черновики уже подтверждены до запуска помощника.
        Array(state.drafts.keys).forEach { state.discardDraft($0) }
        sheetVisible = false
        state.library.flush()
        DispatchQueue.main.async { NSApp.terminate(nil) }
        return true
    }
}

/// The update status with its buttons: used in Settings and in the sheet shown after the check at launch.
struct UpdateView: View {
    @ObservedObject var updater: UpdateManager
    @Environment(\.theme) private var theme

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            switch updater.phase {
            case .idle:
                EmptyView()
            case .checking:
                HStack(spacing: 8) { ProgressView().controlSize(.small); Text("Проверяем обновления…") }
            case .upToDate:
                Label("У вас установлена последняя версия.", systemImage: "checkmark.circle.fill")
                    .foregroundColor(.green)
            case .available(let release):
                Label("Вышла новая версия \(release.version)", systemImage: "arrow.down.circle.fill")
                    .font(AppFont.headline)
                    .foregroundColor(theme.accent)
                Text("Установлена версия \(updater.currentVersion).").font(AppFont.callout).foregroundColor(.secondary)
                if !release.notes.isEmpty {
                    ScrollView {
                        Text(release.notes).font(AppFont.callout).frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled)
                    }
                    .frame(maxHeight: 160)
                    .padding(8)
                    .background(RoundedRectangle(cornerRadius: 8).fill(Color.primary.opacity(0.05)))
                }
                HStack {
                    Button("Скачать и установить") { updater.install(release) }.buttonStyle(.hoverFilled)
                    Button("Позже") { updater.sheetVisible = false }.buttonStyle(.hoverText)
                }
            case .downloading(let progress):
                Text("Загрузка обновления… \(Int(progress * 100))%")
                ProgressView(value: progress)
                Button("Отмена") { updater.cancel() }.buttonStyle(.hoverText)
            case .installing:
                HStack(spacing: 8) { ProgressView().controlSize(.small); Text("Устанавливаем… Grizzly перезапустится.") }
            case .manual(let file):
                Button("Показать загруженный образ в Finder") {
                    NSWorkspace.shared.activateFileViewerSelecting([file])
                }.buttonStyle(.hoverText)
            case .failed(let message):
                Label(message, systemImage: "exclamationmark.triangle.fill").foregroundColor(.orange)
            }
        }
    }
}

/// Shown over the main window when the check at launch finds a newer version.
struct UpdateSheet: View {
    @ObservedObject var updater: UpdateManager

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            UpdateView(updater: updater)
            HStack {
                Spacer()
                Button("Закрыть") { updater.sheetVisible = false }.keyboardShortcut(.cancelAction)
            }
        }
        .padding(20)
        .frame(width: 440)
    }
}
