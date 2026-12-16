import SwiftUI
import UniformTypeIdentifiers
import AmrDailyCore

let expenseCategories = ["Food", "Groceries", "Transport", "Bills", "Health", "Shopping", "Fun", "Work", "Travel", "Other"]
let currencies = ["AED", "USD", "EUR", "EGP", "SAR", "GBP"]

/// Personal ledger: month totals, budgets, bills (marked paid only by me), savings and CSV import.
struct MoneyView: View {
    @Environment(AppModel.self) private var model
    @State private var showImport = false
    @State private var editing: Expense?

    var body: some View {
        let s = model.snapshot
        let ctx = model.ctx
        let span = ctx.monthInterval(containing: model.now)
        let totals = Ledger.totals(s, in: span)
        let budgets = Ledger.budgetStatus(s, now: model.now)
        List {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Eyebrow(text: "This month")
                    if totals.isEmpty { Text(Money.zero().formatted).font(.largeTitle.weight(.bold)).monospacedDigit() }
                    ForEach(totals.keys.sorted(), id: \.self) { cur in
                        Text(model.privateDisplay ? "•••" : totals[cur]!.formatted).font(.largeTitle.weight(.bold)).monospacedDigit()
                    }
                    Text("Posted expenses minus refunds. Drafts are not counted.").font(.footnote).foregroundStyle(Palette.secondary)
                }
                .padding(.vertical, 6)
                HStack {
                    Button { model.sheet = .logExpense } label: { Label("Log expense", systemImage: "plus") }.buttonStyle(.borderedProminent).tint(Palette.primary)
                    Button { showImport = true } label: { Label("Import CSV", systemImage: "square.and.arrow.down") }.buttonStyle(.bordered)
                }
            }
            if !budgets.isEmpty {
                Section("Budgets") {
                    ForEach(budgets, id: \.budget.id) { b in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack { Text(b.budget.category).font(.body.weight(.semibold)); Spacer(); Text("\(b.spent.formatted) of \(b.budget.limit.formatted)").monospacedDigit().foregroundStyle(Palette.secondary) }
                            ProgressView(value: min(1, Double(b.percent) / 100)).tint(b.crossed ? Palette.warning : Palette.primary)
                            if b.crossed { Text("\(b.percent)% used").font(.caption).foregroundStyle(Palette.warning) }
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            let drafts = s.expenses.filter { $0.status == .draft }
            if !drafts.isEmpty {
                Section("Drafts to confirm") {
                    ForEach(drafts) { e in LedgerDraftRow(expense: e) }
                }
            }
            Section("Bills and renewals") {
                let bills = s.bills.sorted { $0.nextDue < $1.nextDue }
                if bills.isEmpty { EmptyHint(text: "No bills yet.") }
                ForEach(bills) { b in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(b.name).font(.body.weight(.semibold))
                            Text("Due \(Fmt.localDate(b.nextDue, ctx: ctx))\(b.amount.map { " · \($0.formatted)" } ?? "")").font(.subheadline).foregroundStyle(Palette.secondary)
                            if let p = b.lastMarkedPaid { Text("Paid \(Fmt.localDate(p, ctx: ctx))").font(.caption).foregroundStyle(Palette.primary) }
                        }
                        Spacer()
                        Button("Mark paid") {
                            model.perform("Mark \(b.name) paid", toast: "Marked paid") { s, env in s.markBillPaid(b.id, on: env.ctx.localDate(of: env.now), env: env) }
                        }.buttonStyle(.bordered).accessibilityLabel("Mark \(b.name) paid")
                    }
                }
            }
            if !s.savingsGoals.isEmpty {
                Section("Savings") {
                    ForEach(s.savingsGoals) { g in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack { Text(g.name).font(.body.weight(.semibold)); Spacer(); Text("\(g.saved.formatted) / \(g.target.formatted)").monospacedDigit().foregroundStyle(Palette.secondary) }
                            ProgressView(value: g.target.minorUnits == 0 ? 0 : min(1, Double(g.saved.minorUnits) / Double(g.target.minorUnits))).tint(Palette.primary)
                        }
                    }
                }
            }
            Section("Recent") {
                let recent = s.expenses.filter { $0.status != .draft }.sorted { $0.at > $1.at }.prefix(40)
                if recent.isEmpty { EmptyHint(text: "Nothing logged yet.") }
                ForEach(Array(recent)) { e in
                    HStack {
                        VStack(alignment: .leading) {
                            Text(e.merchant ?? e.category).font(.body.weight(.semibold)).strikethrough(e.status == .voided)
                            Text("\(e.category) · \(Fmt.day(e.at, ctx: ctx))\(e.isRefund ? " · Refund" : "")").font(.subheadline).foregroundStyle(Palette.secondary)
                        }
                        Spacer()
                        Text(model.privateDisplay ? "•••" : (e.amount.map { (e.isRefund ? "−" : "") + $0.formatted } ?? "—")).monospacedDigit()
                    }
                    .swipeActions {
                        if e.status != .voided && !e.isRefund {
                            Button("Void", role: .destructive) { model.perform("Void expense", toast: "Expense voided") { s, _ in s.voidExpense(e.id) } }
                            Button("Refund") { model.perform("Refund", toast: "Refund recorded") { s, env in _ = s.refundExpense(e.id, env: env) } }.tint(Palette.primary)
                        }
                    }
                    .contextMenu {
                        Menu("Category") {
                            ForEach(expenseCategories, id: \.self) { c in Button(c) { model.perform("Change category") { s, _ in s.correctExpense(e.id, amount: nil, category: c) } } }
                        }
                    }
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Palette.canvas)
        .navigationTitle("Money")
        .sheet(isPresented: $showImport) { CSVImportView() }
    }
}

/// Quick manual expense; a possible duplicate is shown before saving and saving it anyway is my choice.
struct LogExpenseView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var amount = ""
    @State private var currency = "AED"
    @State private var category = "Food"
    @State private var merchant = ""
    @State private var note = ""
    @State private var date = Date()

    var body: some View {
        let money = Money(parsing: amount, currency: currency)
        let duplicate = Ledger.findDuplicate(amount: money, merchant: merchant.nilIfEmpty, at: date, in: model.snapshot)
        NavigationStack {
            Form {
                Section {
                    HStack {
                        TextField("Amount", text: $amount).keyboardType(.decimalPad).font(.title.weight(.bold)).monospacedDigit()
                            .accessibilityIdentifier("expenseAmount")
                        Picker("Currency", selection: $currency) { ForEach(currencies, id: \.self) { Text($0) } }.labelsHidden()
                    }
                    if !amount.isEmpty && money == nil { Text("Enter a number like 42 or 42.50").font(.footnote).foregroundStyle(Palette.warning) }
                }
                Section("Category") {
                    FlowChips(options: expenseCategories, selected: category) { category = $0 }
                }
                Section {
                    TextField("Merchant", text: $merchant)
                    TextField("Note", text: $note)
                    DatePicker("When", selection: $date)
                }
                if let d = duplicate {
                    Section { Label("Looks like \(d.merchant ?? d.category) \(d.amount?.formatted ?? "") on \(Fmt.day(d.at, ctx: model.ctx)). Saving adds a second entry.", systemImage: "exclamationmark.triangle").foregroundStyle(Palette.warning) }
                }
                if model.isDemo { Section { Text("Demo profile: this stays in the demo ledger.").font(.footnote).foregroundStyle(Palette.secondary) } }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle("Log expense")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(money == nil ? "Save draft" : "Save") {
                        model.perform("Log expense", toast: money == nil ? "Draft saved: add the amount" : "Expense logged") { s, env in
                            _ = s.postExpense(amount: money, category: category, merchant: merchant.nilIfEmpty, note: note.nilIfEmpty, at: date, env: env)
                        }
                        dismiss()
                    }
                    .disabled(money == nil && merchant.nilIfEmpty == nil)
                    .accessibilityIdentifier("saveExpense")
                }
            }
            .onAppear { date = model.now; currency = model.snapshot.preferences.currency }
        }
    }
}

/// Bank CSV import with column mapping and a preview; duplicates and invalid rows are never selected.
struct CSVImportView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var picking = false
    @State private var text: String?
    @State private var dateCol = 0
    @State private var amountCol = 1
    @State private var descCol = 2
    @State private var categoryCol = -1
    @State private var dateFormat = "yyyy-MM-dd"
    @State private var hasHeader = true
    @State private var currency = "AED"
    @State private var selected: Set<Int> = []
    @State private var error: String?

    private var columns: [String] {
        guard let text, let first = Ledger.parseCSV(text).first else { return [] }
        return first.enumerated().map { hasHeader ? $0.element : "Column \($0.offset + 1)" }
    }
    private var mapping: Ledger.CSVMapping {
        Ledger.CSVMapping(dateColumn: dateCol, amountColumn: amountCol, descriptionColumn: descCol >= 0 ? descCol : nil,
                          categoryColumn: categoryCol >= 0 ? categoryCol : nil, dateFormat: dateFormat, hasHeader: hasHeader, defaultCurrency: currency)
    }

    var body: some View {
        NavigationStack {
            Form {
                if let text {
                    let candidates = Ledger.previewCSV(text, mapping: mapping, snapshot: model.snapshot)
                    Section("Columns") {
                        Toggle("First row is a header", isOn: $hasHeader)
                        columnPicker("Date", $dateCol, optional: false)
                        columnPicker("Amount", $amountCol, optional: false)
                        columnPicker("Description", $descCol, optional: true)
                        columnPicker("Category", $categoryCol, optional: true)
                        TextField("Date format", text: $dateFormat).autocorrectionDisabled().textInputAutocapitalization(.never)
                        Picker("Currency", selection: $currency) { ForEach(currencies, id: \.self) { Text($0) } }
                    }
                    Section("Preview · \(selected.count) selected") {
                        ForEach(candidates) { c in
                            Button {
                                guard c.error == nil, c.duplicateOf == nil else { return }
                                if selected.contains(c.line) { selected.remove(c.line) } else { selected.insert(c.line) }
                            } label: {
                                HStack {
                                    Image(systemName: selected.contains(c.line) ? "checkmark.circle.fill" : "circle").foregroundStyle(Palette.primary)
                                    VStack(alignment: .leading) {
                                        Text(c.description.isEmpty ? "Line \(c.line)" : c.description).foregroundStyle(Palette.text)
                                        Text([c.date.map { Fmt.localDate($0, ctx: model.ctx) }, c.category, c.isRefund ? "Refund" : nil].compactMap { $0 }.joined(separator: " · ")).font(.caption).foregroundStyle(Palette.secondary)
                                        if let e = c.error { Text(e).font(.caption).foregroundStyle(Palette.warning) }
                                        if c.duplicateOf != nil { Text("Already in the ledger").font(.caption).foregroundStyle(Palette.secondary) }
                                    }
                                    Spacer()
                                    Text(c.amount?.formatted ?? "—").monospacedDigit().foregroundStyle(Palette.text)
                                }
                            }
                        }
                    }
                    .onAppear { selected = Set(candidates.filter { $0.error == nil && $0.duplicateOf == nil }.map(\.line)) }
                } else {
                    Section {
                        Text("Choose a CSV exported from your bank. Nothing is posted until you confirm the preview.").foregroundStyle(Palette.secondary)
                        Button("Choose file") { picking = true }
                    }
                }
                if let error { Section { Text(error).foregroundStyle(Palette.warning) } }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle("Import CSV")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Import \(selected.count)") {
                        guard let text else { return }
                        let candidates = Ledger.previewCSV(text, mapping: mapping, snapshot: model.snapshot)
                        model.perform("Import CSV", toast: "Imported \(selected.count) expenses") { s, env in _ = s.importCSV(candidates, selected: selected, env: env) }
                        dismiss()
                    }.disabled(selected.isEmpty)
                }
            }
            .fileImporter(isPresented: $picking, allowedContentTypes: [.commaSeparatedText, .plainText]) { result in
                switch result {
                case .success(let url):
                    let scoped = url.startAccessingSecurityScopedResource()
                    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
                    if let data = try? Data(contentsOf: url), data.count < 5_000_000, let t = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .isoLatin1) {
                        text = t; error = nil
                    } else { error = "That file could not be read as text." }
                case .failure(let e): error = e.localizedDescription
                }
            }
        }
    }

    private func columnPicker(_ title: String, _ binding: Binding<Int>, optional: Bool) -> some View {
        Picker(title, selection: binding) {
            if optional { Text("None").tag(-1) }
            ForEach(Array(columns.enumerated()), id: \.offset) { Text($0.element).tag($0.offset) }
        }
    }
}

/// A posted draft (Wallet tap, shortcut without an amount) waiting for me to fill in the amount.
struct LedgerDraftRow: View {
    @Environment(AppModel.self) private var model
    let expense: Expense
    @State private var amount = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(expense.merchant ?? expense.category).font(.body.weight(.semibold))
            Text("\(expense.category) · \(Fmt.day(expense.at, ctx: model.ctx))").font(.subheadline).foregroundStyle(Palette.secondary)
            HStack {
                TextField("Amount", text: $amount).keyboardType(.decimalPad).textFieldStyle(.roundedBorder)
                Button("Confirm") {
                    guard let m = Money(parsing: amount, currency: expense.amount?.currency ?? "AED") else { return }
                    model.perform("Confirm expense", toast: "Expense posted") { s, env in s.confirmDraftExpense(expense.id, amount: m, env: env) }
                }
                .buttonStyle(.borderedProminent).tint(Palette.primary)
                .disabled(Money(parsing: amount) == nil)
                Button("Discard", role: .destructive) { model.perform("Discard draft", toast: "Draft discarded") { s, _ in s.voidExpense(expense.id) } }
                    .buttonStyle(.bordered)
            }
        }
    }
}
