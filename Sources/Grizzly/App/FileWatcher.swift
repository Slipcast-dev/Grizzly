import Foundation

/// Event-driven file watcher backed by GCD `DispatchSourceFileSystemObject`.
/// Replaces 1-second polling with kernel-level notifications on write/rename/delete/attrib,
/// re-arming automatically when an atomic save replaces the file's inode.
final class FileWatcher {
    private var sources: [String: DispatchSourceFileSystemObject] = [:]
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
        for path in Array(sources.keys) where !wanted.contains(path) {
            sources.removeValue(forKey: path)?.cancel()
        }
        for path in wanted where sources[path] == nil {
            attach(path: path)
        }
    }

    func stopAll() {
        debounce?.cancel()
        debounce = nil
        for source in sources.values { source.cancel() }
        sources.removeAll()
    }

    private func attach(path: String) {
        let fd = open(path, O_EVTONLY)
        guard fd >= 0 else { return }
        let source = DispatchSource.makeFileSystemObjectSource(
            fileDescriptor: fd,
            eventMask: [.write, .extend, .attrib, .rename, .delete],
            queue: .main
        )
        source.setEventHandler { [weak self] in
            guard let self else { return }
            let flags = source.data
            if flags.contains(.delete) || flags.contains(.rename) {
                self.sources.removeValue(forKey: path)?.cancel()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self] in
                    self?.attach(path: path)
                }
            }
            self.scheduleNotify()
        }
        source.setCancelHandler {
            close(fd)
        }
        sources[path] = source
        source.resume()
    }

    private func scheduleNotify() {
        debounce?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.onChange() }
        debounce = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15, execute: work)
    }
}
