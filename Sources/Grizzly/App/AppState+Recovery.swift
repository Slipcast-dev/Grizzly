import AppKit
import Foundation

extension AppState {
    /// Copies unsaved text to the recovery folder two seconds after the last change; a saved or discarded
    /// draft is removed at once, so a clean quit leaves nothing behind.
    func syncRecovery() {
        let live = Set(documents.compactMap { drafts[$0.id] == nil ? nil : $0.url.path })
        for path in recoveryWritten.keys where !live.contains(path) {
            recovery.remove(path: path)
            recoveryWritten[path] = nil
        }
        recoveryWork?.cancel()
        guard !live.isEmpty else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            for doc in self.documents {
                guard let text = self.drafts[doc.id] else { continue }
                let path = doc.url.path
                guard self.recoveryWritten[path] != text.hashValue else { continue }
                self.recovery.save(path: path, text: text)
                self.recoveryWritten[path] = text.hashValue
            }
        }
        recoveryWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: work)
    }

    /// At launch: offers the text that was being edited when the app ended without saving.
    func offerRecovery() {
        let triage = recovery.triage()
        triage.matching.forEach { recovery.remove(path: $0.path) }

        if !triage.recoverable.isEmpty {
            let alert = NSAlert()
            alert.alertStyle = .informational
            alert.messageText = L("Найдены несохранённые правки (файлов: %d).", triage.recoverable.count)
            alert.informativeText = L("Приложение закрылось, не сохранив их. Восстановить?") + "\n\n"
                + triage.recoverable.map { "• " + URL(fileURLWithPath: $0.path).lastPathComponent }.joined(separator: "\n")
            alert.addButton(withTitle: L("Восстановить"))
            alert.addButton(withTitle: L("Удалить"))
            if alert.runModal() == .alertFirstButtonReturn {
                for entry in triage.recoverable {
                    let url = URL(fileURLWithPath: entry.path)
                    open(urls: [url])
                    if let doc = documents.first(where: { $0.url.standardizedFileURL == url.standardizedFileURL }) {
                        setDraft(entry.text, for: doc)
                    }
                }
            } else {
                triage.recoverable.forEach { recovery.remove(path: $0.path) }
            }
        }

        // Source files that are missing or temporarily unavailable (e.g. a disconnected external drive):
        // never delete their drafts automatically; let the user save a copy, keep the draft, or delete it.
        for entry in triage.unavailable {
            let url = URL(fileURLWithPath: entry.path)
            let alert = NSAlert()
            alert.alertStyle = .warning
            alert.messageText = L("Исходный файл «%@» недоступен.", url.lastPathComponent)
            alert.informativeText = L("Черновик с несохранёнными правками сохранён. Сохранить его в новый файл или оставить до следующего запуска?")
            alert.addButton(withTitle: L("Сохранить копию…"))
            alert.addButton(withTitle: L("Оставить черновик"))
            alert.addButton(withTitle: L("Удалить"))
            switch alert.runModal() {
            case .alertFirstButtonReturn:
                let ext = FileType.extensions[url.pathExtension.lowercased()] != nil ? url.pathExtension.lowercased() : "md"
                if let dest = runFormatPanel(
                    title: L("Сохранить копию…"),
                    directory: nil,
                    base: url.deletingPathExtension().lastPathComponent,
                    selecting: ext) {
                    let enc = dest.pathExtension.lowercased() == "rtf" ? "RTF" : "UTF-8"
                    do {
                        try FileLoader.write(entry.text, to: dest, encoding: enc)
                        recovery.remove(path: entry.path)
                        open(urls: [dest])
                        notify(L("Копия сохранена: %@", dest.lastPathComponent), symbol: "square.and.arrow.down")
                    } catch {
                        errorMessage = L("Не удалось сохранить «%@».", dest.lastPathComponent)
                    }
                }
            case .alertThirdButtonReturn:
                recovery.remove(path: entry.path)
            default:
                break
            }
        }
    }
}
