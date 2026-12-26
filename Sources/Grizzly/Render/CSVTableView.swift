import SwiftUI

/// Reading view for CSV/TSV: a grid whose first row is the header. Row `i` is line `i` of the file.
struct CSVTableView: View {
    let table: CSVTable
    let size: CGFloat
    let highlight: SearchHighlight?
    let isScrollTarget: Bool

    @EnvironmentObject private var state: AppState
    @Environment(\.theme) private var theme
    @State private var sortCol: Int?
    @State private var sortAsc = true
    @State private var filterText = ""

    private var charWidth: CGFloat { size * 0.62 }

    private var bodyIndices: [Int] {
        guard table.rows.count > 1 else { return [] }
        let q = filterText.trimmingCharacters(in: .whitespaces).lowercased()
        var ids = (1..<table.rows.count).filter { i in
            q.isEmpty || table.rows[i].line.lowercased().contains(q)
        }
        if let col = sortCol {
            ids.sort { ia, ib in
                let a = col < table.rows[ia].cells.count ? table.rows[ia].cells[col].trimmingCharacters(in: .whitespaces) : ""
                let b = col < table.rows[ib].cells.count ? table.rows[ib].cells[col].trimmingCharacters(in: .whitespaces) : ""
                if let na = Double(a), let nb = Double(b), !a.isEmpty, !b.isEmpty {
                    return sortAsc ? na < nb : na > nb
                }
                let cmp = a.localizedStandardCompare(b)
                return sortAsc ? cmp == .orderedAscending : cmp == .orderedDescending
            }
        }
        return ids
    }

    var body: some View {
        VStack(spacing: 0) {
            if table.rows.count > 1 {
                HStack(spacing: 8) {
                    TextField(L("Фильтр строк CSV…"), text: $filterText)
                        .textFieldStyle(.roundedBorder)
                        .frame(maxWidth: 240)
                    Text("\(bodyIndices.count) / \(table.rows.count - 1)")
                        .font(AppFont.caption)
                        .foregroundColor(theme.secondary)
                    if !filterText.isEmpty || sortCol != nil {
                        Button(L("Сбросить")) {
                            filterText = ""
                            sortCol = nil
                            sortAsc = true
                        }
                        .buttonStyle(.plain)
                        .font(AppFont.caption)
                        .foregroundColor(theme.accent)
                    }
                    Spacer()
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                Divider()
            }
            ScrollViewReader { proxy in
                ScrollView([.vertical, .horizontal]) {
                    LazyVStack(alignment: .leading, spacing: 0) {
                        if let header = table.rows.first {
                            rowView(header, index: 0, isHeader: true).id(0)
                        }
                        ForEach(bodyIndices, id: \.self) { index in
                            rowView(table.rows[index], index: index, isHeader: false)
                                .id(index)
                        }
                    }
                    .padding(16)
                    .textSelection(.enabled)
                }
                .onChange(of: state.scrollTarget) { target in
                    guard isScrollTarget, let target else { return }
                    withAnimation(.easeOut(duration: 0.15)) { proxy.scrollTo(target.unit, anchor: .center) }
                }
            }
        }
    }

    private func rowView(_ row: CSVTable.Row, index: Int, isHeader: Bool) -> some View {
        let hits = lineHits(row)
        return HStack(alignment: .top, spacing: 0) {
            ForEach(Array(table.widths.enumerated()), id: \.offset) { col, width in
                let text = col < row.cells.count ? row.cells[col] : ""
                let offset = col < row.starts.count ? hits.filter { $0 <= row.starts[col] }.count : 0
                let arrow = isHeader && sortCol == col ? (sortAsc ? " ▲" : " ▼") : ""
                Text(AttributedString((text.isEmpty ? " " : text) + arrow)
                        .highlighted(isHeader ? nil : highlight, unit: index, offset: offset, theme: theme))
                    .font(.system(size: size, weight: isHeader ? .semibold : .regular))
                    .foregroundColor(isHeader ? theme.heading : theme.text)
                    .lineLimit(2)
                    .frame(width: CGFloat(width) * charWidth + 8, alignment: .leading)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 5)
                    .contentShape(Rectangle())
                    .onTapGesture {
                        guard isHeader else { return }
                        if sortCol == col {
                            if sortAsc { sortAsc = false } else { sortCol = nil; sortAsc = true }
                        } else {
                            sortCol = col; sortAsc = true
                        }
                    }
            }
        }
        .background(isHeader ? theme.codeBackground : (index % 2 == 0 ? theme.codeBackground.opacity(0.35) : Color.clear))
        .overlay(alignment: .bottom) {
            if isHeader { Rectangle().fill(theme.rule).frame(height: 1) }
        }
    }

    /// Character offsets (in the original line) where each hit ends; used to number hits per cell.
    private func lineHits(_ row: CSVTable.Row) -> [Int] {
        guard let q = highlight?.query, !q.isEmpty else { return [] }
        return Searcher.ranges(of: q, in: row.line).map { row.line.distance(from: row.line.startIndex, to: $0.upperBound) }
    }
}
