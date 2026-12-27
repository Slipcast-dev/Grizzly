import AppKit
import Foundation

extension AppState {
    /// Дисковые копии записываются в одной очереди, чтобы сохранение не обогнало удаление черновика.
    func syncRecovery() {
        let live = Set(documents.compactMap { drafts[$0.id] == nil ? nil : $0.url.path })
        for path in Array(recoveryWritten.keys) where !live.contains(path) {
            removeRecovery(path: path)
            recoveryWritten[path] = nil
        }
        recoveryWork?.cancel()
        recoveryWork = nil
        guard !live.isEmpty else { return }
        let work = DispatchWorkItem { [weak self] in
            guard let self else { return }
            for doc in self.documents {
                guard let text = self.drafts[doc.id] else { continue }
                let path = doc.url.path
                guard self.recoveryWritten[path] != text.hashValue else { continue }
                self.writeRecovery(path: path, text: text)
            }
        }
        recoveryWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 2, execute: work)
    }

    func writeRecovery(path: String, text: String, immediately: Bool = false) {
        let store = recovery
        let fingerprint = text.hashValue
        if immediately {
            recoveryWritten[path] = recoveryQueue.sync { store.save(path: path, text: text) } ? fingerprint : nil
        } else {
            recoveryWritten[path] = fingerprint
            recoveryQueue.async { [weak self] in
                guard !store.save(path: path, text: text) else { return }
                DispatchQueue.main.async { [weak self] in
                    if self?.recoveryWritten[path] == fingerprint { self?.recoveryWritten[path] = nil }
                }
            }
        }
    }

    private func removeRecovery(path: String) {
        let store = recovery
        recoveryQueue.async { store.remove(path: path) }
    }

    func flushRecovery() {
        recoveryQueue.sync {}
    }

    /// Сканирование больших исходных файлов при запуске выполняется вне главной очереди.
    func offerRecovery() {
        let store = recovery
        recoveryQueue.async { [weak self] in
            let triage = store.triage()
            triage.matching.forEach { store.remove(path: $0.path) }
            DispatchQueue.main.async { [weak self] in self?.presentRecovery(triage) }
        }
    }

    private func presentRecovery(_ triage: DraftStore.Triage) {
        let active = Set(documents.compactMap { drafts[$0.id] == nil ? nil : $0.url.path })
        let recoverable = triage.recoverable.filter { !active.contains($0.path) }
        if !recoverable.isEmpty {
            let alert = NSAlert()
            alert.alertStyle = .informational
            alert.messageText = L("Найдены несохранённые правки (файлов: %d).", recoverable.count)
            alert.informativeText = L("Приложение закрылось, не сохранив их. Восстановить?") + "\n\n"
                + recoverable.map { "• " + URL(fileURLWithPath: $0.path).lastPathComponent }.joined(separator: "\n")
            alert.addButton(withTitle: L("Восстановить"))
            alert.addButton(withTitle: L("Удалить"))
            if alert.runModal() == .alertFirstButtonReturn {
                for entry in recoverable {
                    let url = URL(fileURLWithPath: entry.path)
                    open(urls: [url])
                    if let doc = documents.first(where: { $0.url.standardizedFileURL == url.standardizedFileURL }) {
                        setDraft(entry.text, for: doc)
                    }
                }
            } else {
                recoverable.forEach { removeRecovery(path: $0.path) }
            }
        }

        // Source files that are missing or temporarily unavailable (e.g. a disconnected external drive):
        // never delete their drafts automatically; let the user save a copy, keep the draft, or delete it.
        for entry in triage.unavailable where !active.contains(entry.path) {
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
                        removeRecovery(path: entry.path)
                        open(urls: [dest])
                        notify(L("Копия сохранена: %@", dest.lastPathComponent), symbol: "square.and.arrow.down")
                    } catch {
                        errorMessage = L("Не удалось сохранить «%@».", dest.lastPathComponent)
                    }
                }
            case .alertThirdButtonReturn:
                removeRecovery(path: entry.path)
            default:
                break
            }
        }
    }
}
