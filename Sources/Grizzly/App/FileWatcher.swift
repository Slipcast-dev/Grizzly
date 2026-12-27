import Foundation

/// Все обращения выполняются в главной очереди, где доставляются события DispatchSource.
final class FileWatcher {
    private struct Observation {
        let id = UUID()
        var source: DispatchSourceFileSystemObject?
        var retry: DispatchWorkItem?

        func cancel() {
            source?.cancel()
            retry?.cancel()
        }
    }

    private static let retryDelays: [TimeInterval] = [0.2, 0.4, 0.8, 1.6, 3.2]
    private var observations: [String: Observation] = [:]
    private var debounce: DispatchWorkItem?
    private let onChange: () -> Void

    init(onChange: @escaping () -> Void) {
        self.onChange = onChange
    }

    deinit {
        stopAll()
    }

    func watch(urls: [URL]) {
        let wanted = Set(urls.map { $0.standardizedFileURL.path })
        for path in Array(observations.keys) where !wanted.contains(path) {
            observations.removeValue(forKey: path)?.cancel()
        }
        for path in wanted where observations[path] == nil {
            let observation = Observation()
            observations[path] = observation
            attach(path: path, id: observation.id, attempt: 0, notify: false)
        }
    }

    func stopAll() {
        debounce?.cancel()
        debounce = nil
        for observation in observations.values { observation.cancel() }
        observations.removeAll()
    }

    private func attach(path: String, id: UUID, attempt: Int, notify: Bool) {
        guard observations[path]?.id == id else { return }
        observations[path]?.retry = nil
        let fd = open(path, O_EVTONLY)
        guard fd >= 0 else {
            retry(path: path, id: id, attempt: attempt)
            return
        }
        let source = DispatchSource.makeFileSystemObjectSource(
            fileDescriptor: fd,
            eventMask: [.write, .extend, .attrib, .rename, .delete],
            queue: .main
        )
        source.setEventHandler { [weak self] in
            guard let self, let observation = self.observations[path], observation.id == id,
                  let flags = observation.source?.data else { return }
            if !flags.intersection([.delete, .rename]).isEmpty {
                observation.source?.cancel()
                // Меняем идентификатор, чтобы запоздалое событие старого дескриптора не затронуло новый.
                let replacement = Observation()
                self.observations[path] = replacement
                self.retry(path: path, id: replacement.id, attempt: 0)
            }
            self.scheduleNotify()
        }
        source.setCancelHandler { close(fd) }
        observations[path]?.source = source
        source.resume()
        if notify { scheduleNotify() }
    }

    private func retry(path: String, id: UUID, attempt: Int) {
        guard Self.retryDelays.indices.contains(attempt) else {
            observations.removeValue(forKey: path)
            return
        }
        let work = DispatchWorkItem { [weak self] in
            self?.attach(path: path, id: id, attempt: attempt + 1, notify: true)
        }
        observations[path]?.retry = work
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.retryDelays[attempt], execute: work)
    }

    private func scheduleNotify() {
        debounce?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.onChange() }
        debounce = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15, execute: work)
    }
}
