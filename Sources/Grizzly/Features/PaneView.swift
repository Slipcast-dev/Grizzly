import SwiftUI

/// One reading pane. In split view there are two, each with its own document.
struct PaneView: View {
    let pane: Pane
    let fontSize: CGFloat
    @EnvironmentObject private var state: AppState
    @EnvironmentObject private var prefs: Preferences
    @Environment(\.theme) private var theme
    @Environment(\.surfaceOpacity) private var surface

    var body: some View {
        let doc = state.doc(in: pane)

        VStack(spacing: 0) {
            if state.isSplit { header(doc) }
            if let doc {
                if state.changedOnDisk.contains(doc.id) { changedBanner(doc) }
                content(for: doc)
                StatusBar(document: doc)
            } else {
                placeholder
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(theme.background.opacity(surface))
        .simultaneousGesture(TapGesture().onEnded { state.focus(pane) })
    }

    // MARK: Header (split view only)

    private func header(_ doc: Document?) -> some View {
        HStack(spacing: 6) {
            Menu {
                ForEach(state.documents) { d in
                    Button { state.assign(d.id, to: pane) } label: {
                        Label(d.name, systemImage: d.type.symbol)
                    }
                }
                Divider()
                Button("Открыть файл…") {
                    state.focus(pane)
                    state.presentOpenPanel()
                }
            } label: {
                Label(doc?.name ?? L("Выберите файл"), systemImage: doc?.type.symbol ?? "doc")
                    .lineLimit(1)
            }
            .menuStyle(.borderlessButton)
            .fixedSize()

            Spacer()

            // Each pane has its own mode: code on one side, the result on the other.
            Picker("Режим", selection: Binding(
                get: { state.mode(of: pane) },
                set: { state.paneModes[pane] = $0 })) {
                Text("Пользователь").tag(ReadMode.user)
                Text("Разработчик").tag(ReadMode.developer)
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .controlSize(.small)
            .frame(width: 210)

            if pane == .right {
                Button { state.toggleSplit() } label: { Image(systemName: "xmark") }
                    .buttonStyle(.plain)
                    .foregroundColor(theme.secondary)
                    .help("Закрыть правую панель")
            }
        }
        .font(AppFont.callout)
        .padding(.horizontal, 10)
        .padding(.vertical, 5)
        .background(theme.codeBackground.opacity(0.5))
        .overlay(alignment: .bottom) {
            Rectangle()
                .fill(state.focusedPane == pane ? theme.accent : theme.rule.opacity(0.5))
                .frame(height: state.focusedPane == pane ? 2 : 0.5)
        }
    }

    private func changedBanner(_ doc: Document) -> some View {
        HStack(spacing: 10) {
            Image(systemName: "arrow.triangle.2.circlepath").foregroundColor(theme.warning)
            Text("Файл изменён на диске.")
            Spacer()
            if state.isDirty(doc.id) {
                Button("Сравнить…") { state.compareWithDisk(doc.id) }
                    .buttonStyle(.hoverFilled)
            }
            Button("Обновить  ⌘R") { state.refresh(doc.id) }
                .buttonStyle(.hoverFilled)
            Button("Не сейчас") { state.ignoreChange(doc.id) }
                .buttonStyle(.hoverText)
        }
        .font(AppFont.callout)
        .buttonStyle(.hoverText)
        .padding(.horizontal, 12)
        .padding(.vertical, 6)
        .background(theme.warning.opacity(0.18))
        .overlay(alignment: .bottom) { Divider() }
    }

    private var placeholder: some View {
        VStack(spacing: 10) {
            Image(systemName: "rectangle.righthalf.inset.filled")
                .font(.system(size: 32, weight: .light))
                .foregroundColor(theme.secondary)
            Text("Выберите файл для этой панели")
                .foregroundColor(theme.secondary)
            Text("Откройте его из списка слева с зажатым ⌥ или выберите во вкладках.")
                .font(AppFont.caption)
                .foregroundColor(theme.secondary)
                .multilineTextAlignment(.center)
            Button("Открыть файл…") {
                state.focus(pane)
                state.presentOpenPanel()
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // MARK: Content

    /// Every pane paints the query; only the focused one marks the current hit and scrolls to it.
    private var isTargetPane: Bool { !state.isSplit || state.focusedPane == pane }

    private var highlight: SearchHighlight? {
        guard state.isFindVisible, !state.findQuery.isEmpty else { return nil }
        return SearchHighlight(query: state.findQuery, current: isTargetPane ? state.currentMatch : nil)
    }

    @ViewBuilder
    private func content(for doc: Document) -> some View {
        let mode = state.mode(of: pane)
        if mode == .user, let table = doc.csv {
            CSVTableView(table: table, size: fontSize - 1, highlight: highlight, isScrollTarget: isTargetPane)
        } else {
            EditorView(document: doc, size: fontSize, mode: mode, highlight: highlight, isScrollTarget: isTargetPane,
                       onFocus: { state.focus(pane) })
        }
    }
}

struct StatusBar: View {
    let document: Document
    @EnvironmentObject private var state: AppState
    @Environment(\.theme) private var theme

    private var lineEndingLabel: String {
        switch document.lineEndings.dominant {
        case "\r\n": return "CRLF"
        case "\r": return "CR"
        default: return "LF"
        }
    }

    private var readingMinutes: Int {
        let isProse = document.type == .markdown || document.type == .text || document.type == .rtf || document.type == .tex
        guard isProse, document.wordCount >= 100 else { return 0 }
        return max(1, Int((Double(document.wordCount) / 200.0).rounded()))
    }

    var body: some View {
        HStack(spacing: 8) {
            Text("\(document.type.title) · \(document.encoding) · \(lineEndingLabel)")
            if document.type == .log {
                let on = state.tailDocs.contains(document.id)
                Button("Tail") { state.toggleTail(document.id) }
                    .buttonStyle(.plain)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 1)
                    .background(Capsule().fill(on ? theme.accent : Color.clear))
                    .overlay(Capsule().stroke(on ? theme.accent : theme.rule))
                    .foregroundColor(on ? .white : theme.secondary)
                    .help(L("Автопрокрутка вниз при обновлении лога"))
            }
            Spacer()
            if readingMinutes > 0 {
                Text("\(document.lines.count) строк · \(document.wordCount) слов · \(L("~%d мин", readingMinutes))")
            } else {
                Text("\(document.lines.count) строк · \(document.wordCount) слов")
            }
        }
        .font(AppFont.caption)
        .foregroundColor(theme.secondary)
        .padding(.horizontal, 12)
        .padding(.vertical, 4)
        .overlay(alignment: .top) { Divider() }
    }
}
