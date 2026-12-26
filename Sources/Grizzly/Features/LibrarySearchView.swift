import SwiftUI

/// ⌘⇧F: full-text search across all files in the library, executed off the main thread.
struct LibrarySearchView: View {
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var library: LibraryStore
    @Environment(\.theme) private var theme
    @State private var query = ""
    @State private var caseSensitive = false
    @State private var hits: [TextSearch.FileHit] = []
    @State private var selected = 0
    @State private var monitor: Any?
    @State private var isSearching = false
    @State private var searchSeq = 0
    @FocusState private var focused: Bool

    var body: some View {
        VStack(spacing: 0) {
            TextField(L("Найти во всех файлах…"), text: $query)
                .textFieldStyle(.plain)
                .font(.title3)
                .padding(12)
                .focused($focused)
                .onSubmit {
                    if !hits.isEmpty { open(hits[min(selected, hits.count - 1)]) }
                }
                .onExitCommand { state.librarySearchVisible = false }
            Divider()
            HStack(spacing: 12) {
                Toggle(L("Учитывать регистр"), isOn: $caseSensitive)
                    .toggleStyle(.checkbox)
                    .font(AppFont.caption)
                Spacer()
                if isSearching {
                    Text(L("Поиск…")).font(AppFont.caption).foregroundColor(theme.secondary)
                } else if !query.trimmingCharacters(in: .whitespaces).isEmpty {
                    Text(hits.isEmpty ? L("Нет совпадений") : L("Найдено совпадений: %d", hits.count))
                        .font(AppFont.caption)
                        .foregroundColor(theme.secondary)
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 6)
            Divider()
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(Array(hits.enumerated()), id: \.element.id) { index, hit in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 6) {
                                Text(hit.url.lastPathComponent).fontWeight(.medium).lineLimit(1)
                                Text(":\(hit.line + 1)").font(AppFont.caption).foregroundColor(theme.secondary)
                                Spacer()
                            }
                            Text(hit.preview)
                                .font(.system(.caption, design: .monospaced))
                                .foregroundColor(theme.secondary)
                                .lineLimit(1)
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(index == min(selected, max(0, hits.count - 1)) ? theme.match.opacity(0.5) : .clear)
                        .contentShape(Rectangle())
                        .onTapGesture { selected = index; open(hit) }
                        Divider().opacity(0.4)
                    }
                }
            }
            .frame(maxHeight: 360)
        }
        .frame(width: 600)
        .background(.regularMaterial)
        .cornerRadius(12)
        .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.primary.opacity(0.15)))
        .shadow(radius: 24)
        .onAppear {
            focused = true
            monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { event in
                switch event.keyCode {
                case 125: selected = min(selected + 1, max(0, hits.count - 1)); return nil
                case 126: selected = max(selected - 1, 0); return nil
                default: return event
                }
            }
        }
        .onDisappear { if let monitor { NSEvent.removeMonitor(monitor) } }
        .onChange(of: query) { _ in selected = 0; scheduleSearch() }
        .onChange(of: caseSensitive) { _ in selected = 0; scheduleSearch() }
    }

    private func scheduleSearch() {
        searchSeq += 1
        let seq = searchSeq
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else {
            hits = []
            isSearching = false
            return
        }
        let urls = library.allFiles.map { URL(fileURLWithPath: $0.path) }
        let opts = SearchOptions(caseSensitive: caseSensitive, wholeWord: false, regex: false)
        isSearching = true
        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + 0.15) {
            let found = TextSearch.searchFiles(urls, query: q, options: opts)
            DispatchQueue.main.async {
                guard seq == searchSeq else { return }
                hits = found
                selected = 0
                isSearching = false
            }
        }
    }

    private func open(_ hit: TextSearch.FileHit) {
        state.librarySearchVisible = false
        state.open(urls: [hit.url])
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) {
            state.scrollTarget = ScrollTarget(unit: hit.line)
        }
    }
}
