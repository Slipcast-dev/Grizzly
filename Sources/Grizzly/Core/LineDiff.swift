import Foundation

/// Line diff and three-way merge, used when a file changes on disk while it has unsaved edits.
enum LineDiff {
    enum Op { case equal, insert, delete }
    struct Row: Equatable {
        let op: Op
        let text: String
    }

    /// Myers O((N+M)D) diff. The common beginning and end are cut off first; when the edit distance
    /// exceeds `maxD` it falls back to one block of deletions followed by one of insertions.
    static func diff(_ a: [String], _ b: [String]) -> [Row] {
        var lo = 0
        while lo < a.count, lo < b.count, a[lo] == b[lo] { lo += 1 }
        var ea = a.count, eb = b.count
        while ea > lo, eb > lo, a[ea - 1] == b[eb - 1] { ea -= 1; eb -= 1 }
        var rows = a[..<lo].map { Row(op: .equal, text: $0) }
        let x = Array(a[lo..<ea]), y = Array(b[lo..<eb])
        if x.isEmpty || y.isEmpty {
            rows += x.map { Row(op: .delete, text: $0) } + y.map { Row(op: .insert, text: $0) }
        } else if let middle = myers(x, y) {
            rows += middle
        } else {
            rows += x.map { Row(op: .delete, text: $0) } + y.map { Row(op: .insert, text: $0) }
        }
        rows += a[ea...].map { Row(op: .equal, text: $0) }
        return rows
    }

    private static func myers(_ x: [String], _ y: [String], maxD: Int = 4096) -> [Row]? {
        let n = x.count, m = y.count
        let limit = min(n + m, maxD)
        let offset = limit
        var v = [Int](repeating: 0, count: 2 * limit + 1)
        var trace: [[Int]] = []
        trace.reserveCapacity(min(limit, 256))

        for d in 0...limit {
            for k in stride(from: -d, through: d, by: 2) {
                var cx: Int
                if k == -d || (k != d && v[offset + k - 1] < v[offset + k + 1]) {
                    cx = v[offset + k + 1]
                } else {
                    cx = v[offset + k - 1] + 1
                }
                var cy = cx - k
                while cx < n, cy < m, x[cx] == y[cy] { cx += 1; cy += 1 }
                v[offset + k] = cx
                if cx >= n && cy >= m {
                    var rev: [Row] = []
                    var bx = n, by = m
                    for step in stride(from: d, through: 1, by: -1) {
                        let prev = trace[step - 1]
                        let shift = step - 1
                        let bk = bx - by
                        let prevK = (bk == -step || (bk != step && prev[bk - 1 + shift] < prev[bk + 1 + shift])) ? bk + 1 : bk - 1
                        let prevX = prev[prevK + shift]
                        let prevY = prevX - prevK
                        while bx > prevX && by > prevY {
                            bx -= 1; by -= 1
                            rev.append(Row(op: .equal, text: x[bx]))
                        }
                        if bx == prevX {
                            by -= 1
                            rev.append(Row(op: .insert, text: y[by]))
                        } else {
                            bx -= 1
                            rev.append(Row(op: .delete, text: x[bx]))
                        }
                    }
                    while bx > 0 && by > 0 {
                        bx -= 1; by -= 1
                        rev.append(Row(op: .equal, text: x[bx]))
                    }
                    return rev.reversed()
                }
            }
            trace.append(Array(v[(offset - d)...(offset + d)]))
        }
        return nil
    }

    /// One changed stretch of the base: lines `start..<end` of the base became `lines`.
    private struct Hunk { var start: Int; var end: Int; var lines: [String] }

    private static func hunks(base: [String], other: [String]) -> [Hunk] {
        var result: [Hunk] = []
        var pos = 0
        var current: Hunk?
        for row in diff(base, other) {
            switch row.op {
            case .equal:
                if let h = current { result.append(h); current = nil }
                pos += 1
            case .delete:
                if current == nil { current = Hunk(start: pos, end: pos, lines: []) }
                current!.end += 1; pos += 1
            case .insert:
                if current == nil { current = Hunk(start: pos, end: pos, lines: []) }
                current!.lines.append(row.text)
            }
        }
        if let h = current { result.append(h) }
        return result
    }

    private static func apply(_ hs: [Hunk], to base: [String], from s: Int, to e: Int) -> [String] {
        var out: [String] = []
        var pos = s
        for h in hs {
            out += base[pos..<h.start]
            out += h.lines
            pos = h.end
        }
        out += base[pos..<e]
        return out
    }

    struct Merge {
        let lines: [String]
        /// Stretches changed differently on both sides; each is written with conflict markers.
        let conflicts: Int
        var text: String { lines.joined(separator: "\n") }
    }

    /// `base` is the text the edits started from, `mine` the unsaved text, `theirs` what is on disk now.
    /// Changes that do not touch the same lines are combined; the rest is marked like git does
    /// (`<<<<<<<`, `=======`, `>>>>>>>`).
    static func merge(base: [String], mine: [String], theirs: [String]) -> Merge {
        let mh = hunks(base: base, other: mine), th = hunks(base: base, other: theirs)
        var out: [String] = []
        var conflicts = 0
        var i = 0, j = 0, pos = 0

        func overlaps(_ a: Hunk, _ b: Hunk) -> Bool {
            a.start < b.end && b.start < a.end || a.start == b.start
        }

        while i < mh.count || j < th.count {
            let useMine = j >= th.count || (i < mh.count && mh[i].start <= th[j].start)
            let a = useMine ? mh[i] : th[j]
            let conflictsWithOther = useMine ? (j < th.count && overlaps(a, th[j])) : (i < mh.count && overlaps(a, mh[i]))
            out += base[pos..<a.start]
            if !conflictsWithOther {
                out += a.lines
                pos = a.end
                if useMine { i += 1 } else { j += 1 }
                continue
            }
            // Grow the region while hunks from either side touch it.
            var s = a.start, e = a.end
            var mi = i, ti = j
            var grew = true
            while grew {
                grew = false
                while mi < mh.count, mh[mi].start < e || mh[mi].start == s { e = max(e, mh[mi].end); mi += 1; grew = true }
                while ti < th.count, th[ti].start < e || th[ti].start == s { e = max(e, th[ti].end); ti += 1; grew = true }
            }
            s = min(s, a.start)
            let m = apply(Array(mh[i..<mi]), to: base, from: s, to: e)
            let t = apply(Array(th[j..<ti]), to: base, from: s, to: e)
            if m == t { out += m }
            else {
                conflicts += 1
                out += ["<<<<<<< " + "mine"] + m + ["======="] + t + [">>>>>>> " + "disk"]
            }
            pos = e
            i = mi; j = ti
        }
        out += base[pos...]
        return Merge(lines: out, conflicts: conflicts)
    }
}
