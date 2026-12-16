import Foundation

// MARK: - Expenses, budgets, bills and CSV import (A25, A26)

public enum Ledger {
    public static func fingerprint(amount: Money?, merchant: String?, at: Date, ctx: TimeContext) -> String {
        let m = TextNormalizer.normalize(merchant ?? "")
        let a = amount.map { "\($0.minorUnits)\($0.currency)" } ?? "?"
        return TextNormalizer.fingerprint("\(ctx.localDate(of: at).iso)|\(a)|\(m)")
    }

    /// A posted, non-refund expense with the same amount on the same day (and merchant when known).
    public static func findDuplicate(amount: Money?, merchant: String?, at: Date, in snapshot: Snapshot, excluding: UUID? = nil) -> Expense? {
        guard let amount else { return nil }
        let ctx = snapshot.home
        let day = ctx.localDate(of: at)
        let m = merchant.map(TextNormalizer.normalize)
        return snapshot.expenses.first { e in
            e.id != excluding && e.status != .voided && !e.isRefund && e.amount == amount && ctx.localDate(of: e.at) == day
                && (m == nil || e.merchant == nil || TextNormalizer.normalize(e.merchant!) == m || TextNormalizer.normalize(e.note ?? "") == m)
        }
    }

    /// Totals by currency for posted entries inside the span; refunds subtract. Drafts never count.
    public static func totals(_ snapshot: Snapshot, in span: TimeSpan, area: Area? = nil, category: String? = nil) -> [String: Money] {
        var result: [String: Money] = [:]
        for e in snapshot.expenses where e.status == .posted && span.contains(e.at) {
            guard let amount = e.amount, area == nil || e.area == area, category == nil || e.category == category else { continue }
            let signed = e.isRefund ? Money(minorUnits: -abs(amount.minorUnits), currency: amount.currency) : amount
            result[amount.currency] = (result[amount.currency] ?? .zero(amount.currency)) + signed
        }
        return result
    }

    public static func categoryTotals(_ snapshot: Snapshot, in span: TimeSpan, currency: String) -> [(category: String, total: Money)] {
        let cats = Set(snapshot.expenses.filter { span.contains($0.at) && $0.amount?.currency == currency }.map(\.category))
        return cats.map { c in (c, totals(snapshot, in: span, category: c)[currency] ?? .zero(currency)) }
            .sorted { $0.total.minorUnits > $1.total.minorUnits }
    }

    public struct BudgetStatus: Hashable, Sendable {
        public var budget: Budget
        public var spent: Money
        public var percent: Int
        public var crossed: Bool
        public var alertKey: String
    }

    /// Budget use for the month containing `now`. The alert key is unique per budget period, so a
    /// threshold produces one alert per month.
    public static func budgetStatus(_ snapshot: Snapshot, now: Date) -> [BudgetStatus] {
        let ctx = snapshot.home
        let month = ctx.monthInterval(containing: now)
        let period = ctx.localDate(of: month.start).iso.prefix(7)
        return snapshot.budgets.map { b in
            let spent = totals(snapshot, in: month, category: b.category)[b.limit.currency] ?? .zero(b.limit.currency)
            let pct = b.limit.minorUnits == 0 ? 0 : Int((Double(spent.minorUnits) / Double(b.limit.minorUnits) * 100).rounded(.down))
            return BudgetStatus(budget: b, spent: spent, percent: pct, crossed: pct >= b.alertThresholdPercent,
                                alertKey: "budget:\(b.id.uuidString):\(period):\(b.alertThresholdPercent)")
        }
    }

    // MARK: CSV

    public struct CSVMapping: Hashable, Sendable {
        public var dateColumn: Int
        public var amountColumn: Int
        public var descriptionColumn: Int?
        public var categoryColumn: Int?
        public var currencyColumn: Int?
        public var dateFormat: String
        public var hasHeader: Bool
        public var defaultCurrency: String
        public init(dateColumn: Int, amountColumn: Int, descriptionColumn: Int? = nil, categoryColumn: Int? = nil,
                    currencyColumn: Int? = nil, dateFormat: String = "yyyy-MM-dd", hasHeader: Bool = true, defaultCurrency: String = "AED") {
            self.dateColumn = dateColumn; self.amountColumn = amountColumn; self.descriptionColumn = descriptionColumn
            self.categoryColumn = categoryColumn; self.currencyColumn = currencyColumn; self.dateFormat = dateFormat
            self.hasHeader = hasHeader; self.defaultCurrency = defaultCurrency
        }
    }

    public struct CSVCandidate: Hashable, Sendable, Identifiable {
        public var id: Int { line }
        public var line: Int
        public var date: LocalDate?
        public var amount: Money?
        public var description: String
        public var category: String
        public var isRefund: Bool
        public var duplicateOf: UUID?
        public var error: String?
        public var fingerprint: String
    }

    /// Parses quoted CSV fields (RFC 4180 subset).
    public static func parseCSV(_ text: String) -> [[String]] {
        var rows: [[String]] = [], row: [String] = [], field = "", inQuotes = false
        var it = Array(text.replacingOccurrences(of: "\r\n", with: "\n")).makeIterator()
        var pending: Character? = nil
        while let c = pending ?? it.next() {
            pending = nil
            if inQuotes {
                if c == "\"" {
                    if let n = it.next() { if n == "\"" { field.append("\"") } else { inQuotes = false; pending = n } } else { inQuotes = false }
                } else { field.append(c) }
            } else {
                switch c {
                case "\"": inQuotes = true
                case ",": row.append(field); field = ""
                case "\n": row.append(field); rows.append(row); row = []; field = ""
                default: field.append(c)
                }
            }
        }
        if !field.isEmpty || !row.isEmpty { row.append(field); rows.append(row) }
        return rows.filter { !($0.count == 1 && $0[0].trimmingCharacters(in: .whitespaces).isEmpty) }
    }

    /// Preview only: nothing is written until I confirm the selected candidates.
    public static func previewCSV(_ text: String, mapping: CSVMapping, snapshot: Snapshot) -> [CSVCandidate] {
        let rows = parseCSV(text)
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = snapshot.home.timeZone
        formatter.dateFormat = mapping.dateFormat
        var seenInFile: Set<String> = []
        var result: [CSVCandidate] = []
        for (i, r) in rows.enumerated() where !(mapping.hasHeader && i == 0) {
            func col(_ c: Int?) -> String? { c.flatMap { r.indices.contains($0) ? r[$0].trimmingCharacters(in: .whitespaces) : nil } }
            let desc = col(mapping.descriptionColumn) ?? ""
            let currency = col(mapping.currencyColumn)?.uppercased().nilIfEmpty ?? mapping.defaultCurrency
            let rawAmount = (col(mapping.amountColumn) ?? "").replacingOccurrences(of: ",", with: "")
            let negative = rawAmount.hasPrefix("-") || rawAmount.hasPrefix("(")
            let cleaned = rawAmount.trimmingCharacters(in: CharacterSet(charactersIn: "-()+ "))
            let amount = Money(parsing: TextNormalizer.westernDigits(cleaned), currency: currency)
            let date = col(mapping.dateColumn).flatMap { formatter.date(from: $0) }.map { snapshot.home.localDate(of: $0) }
            var error: String?
            if date == nil { error = "Unreadable date" } else if amount == nil { error = "Unreadable amount" }
            let at = date.map { snapshot.home.instant(on: $0, at: LocalTime(hour: 12)) } ?? Date(timeIntervalSince1970: 0)
            let fp = fingerprint(amount: amount, merchant: desc, at: at, ctx: snapshot.home)
            var dup = snapshot.expenses.first { $0.fingerprint == fp && $0.status != .voided }?.id
            if dup == nil, !negative { dup = findDuplicate(amount: amount, merchant: desc.nilIfEmpty, at: at, in: snapshot)?.id }
            if !seenInFile.insert(fp).inserted && error == nil { error = "Repeated row in file" }
            let category = col(mapping.categoryColumn)?.nilIfEmpty ?? BilingualParser.category(for: desc)
            result.append(CSVCandidate(line: i + 1, date: date, amount: amount, description: desc, category: category,
                                       isRefund: negative, duplicateOf: dup, error: error, fingerprint: fp))
        }
        return result
    }
}

extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}

public extension Snapshot {
    /// Posts an expense after my confirmation. Fingerprints prevent a repeated import.
    @discardableResult
    mutating func postExpense(amount: Money?, category: String, merchant: String?, note: String? = nil, at: Date, source: LogSource = .manual,
                              status: ExpenseStatus = .posted, area: Area = .personal, refundOf: UUID? = nil, captureID: UUID? = nil,
                              fingerprint fp: String? = nil, env: ActionEnv) -> Expense {
        var e = Expense(id: env.ids.next(), amount: amount, category: category, at: at, timeZoneID: env.ctx.timeZoneID,
                        merchant: merchant, note: note, status: amount == nil ? .draft : status, source: source)
        e.refundOfID = refundOf
        e.captureID = captureID
        e.area = area
        e.fingerprint = fp ?? Ledger.fingerprint(amount: amount, merchant: merchant ?? note, at: at, ctx: home)
        e.isDemo = profileKind == .demo
        expenses.append(e)
        return e
    }

    /// Imports only the selected, valid, non-duplicate candidates. Returns the created IDs.
    @discardableResult
    mutating func importCSV(_ candidates: [Ledger.CSVCandidate], selected: Set<Int>, env: ActionEnv) -> [UUID] {
        var created: [UUID] = []
        for c in candidates where selected.contains(c.line) && c.error == nil {
            guard let date = c.date, let amount = c.amount else { continue }
            if expenses.contains(where: { $0.fingerprint == c.fingerprint && $0.status != .voided }) { continue }
            let at = home.instant(on: date, at: LocalTime(hour: 12))
            let e = postExpense(amount: amount, category: c.category, merchant: c.description.nilIfEmpty, at: at, source: .csv,
                                refundOf: nil, fingerprint: c.fingerprint, env: env)
            if c.isRefund { update(\.expenses, id: e.id) { $0.refundOfID = $0.id; $0.note = "Refund" } }
            created.append(e.id)
        }
        return created
    }

    /// Completes a draft (for example a Wallet tap) once I supply the missing amount.
    mutating func confirmDraftExpense(_ id: UUID, amount: Money, env: ActionEnv) {
        update(\.expenses, id: id) {
            $0.amount = amount; $0.status = .posted
            $0.fingerprint = Ledger.fingerprint(amount: amount, merchant: $0.merchant, at: $0.at, ctx: env.ctx)
        }
    }

    mutating func correctExpense(_ id: UUID, amount: Money?, category: String?) {
        update(\.expenses, id: id) { if let amount { $0.amount = amount }; if let category { $0.category = category } }
    }

    @discardableResult
    mutating func refundExpense(_ id: UUID, amount: Money? = nil, env: ActionEnv) -> Expense? {
        guard let original = expenses.first(where: { $0.id == id }), let value = amount ?? original.amount else { return nil }
        return postExpense(amount: value, category: original.category, merchant: original.merchant, note: "Refund", at: env.now,
                           refundOf: id, fingerprint: "refund:\(id.uuidString):\(env.now.timeIntervalSince1970)", env: env)
    }

    mutating func voidExpense(_ id: UUID) { update(\.expenses, id: id) { $0.status = .voided } }

    /// Only I mark a bill paid; the due date never does it.
    mutating func markBillPaid(_ id: UUID, on date: LocalDate, env: ActionEnv) {
        update(\.bills, id: id) { b in
            b.lastMarkedPaid = date
            if let r = b.recurrence, let next = r.next(after: b.nextDue, in: env.ctx) { b.nextDue = next }
        }
    }

    mutating func addSavings(_ goalID: UUID, amount: Money, on date: LocalDate) {
        update(\.savingsGoals, id: goalID) { $0.contributions.append(SavingsContribution(date: date, amount: amount)) }
    }
}
