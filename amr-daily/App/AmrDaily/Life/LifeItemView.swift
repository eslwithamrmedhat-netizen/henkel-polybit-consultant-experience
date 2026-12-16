import SwiftUI
import AmrDailyCore

/// One generic tracker: counters, durations, amounts, checklists, habits, courses, renewals and lists.
struct LifeItemView: View {
    @Environment(AppModel.self) private var model
    let itemID: UUID
    @State private var value = ""
    @State private var note = ""
    @State private var newItem = ""

    var body: some View {
        if let item = model.snapshot.lifeItems.first(where: { $0.id == itemID }) {
            let ctx = model.ctx
            let today = ctx.dayInterval(ctx.localDate(of: model.now))
            let todayTotal = item.entries.filter { today.contains($0.at) }.map(\.value).reduce(0, +)
            let latest = item.entries.max { $0.at < $1.at }
            List {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        Eyebrow(text: item.kind.rawValue)
                        Text(item.title).font(.system(size: 30, weight: .bold))
                        if usesTotals(item.kind) {
                            Text("\(format(todayTotal)) \(item.unit ?? "") today").font(.title3).monospacedDigit().foregroundStyle(Palette.secondary)
                        } else if let latest {
                            Text("\(format(latest.value))\(item.unit ?? "")").font(.title3).monospacedDigit().foregroundStyle(Palette.secondary)
                        }
                        if let t = item.targetValue { ProgressView(value: min(1, (usesTotals(item.kind) ? todayTotal : latest?.value ?? 0) / max(t, 1))).tint(Palette.primary) }
                        if let m = item.milestone { Text("Next: \(m)").font(.subheadline) }
                        if let d = item.dueDate { Text("Due \(Fmt.localDate(d, ctx: ctx))").font(.subheadline).foregroundStyle(Palette.secondary) }
                    }
                    .padding(.vertical, 4)
                }
                if hasChecklist(item.kind) {
                    Section("List") {
                        ForEach(item.checklist) { c in
                            Button {
                                model.perform("Toggle item", undoable: true) { s, _ in
                                    s.update(\.lifeItems, id: item.id) { li in
                                        if let i = li.checklist.firstIndex(where: { $0.id == c.id }) { li.checklist[i].done.toggle() }
                                    }
                                }
                            } label: {
                                Label { Text(c.title).strikethrough(c.done).foregroundStyle(Palette.text) } icon: {
                                    Image(systemName: c.done ? "checkmark.circle.fill" : "circle").foregroundStyle(Palette.primary)
                                }
                            }
                        }
                        .onDelete { idx in
                            let ids = idx.map { item.checklist[$0].id }
                            model.perform("Remove items") { s, _ in s.update(\.lifeItems, id: item.id) { $0.checklist.removeAll { ids.contains($0.id) } } }
                        }
                        HStack {
                            TextField("Add item", text: $newItem).onSubmit(addItem)
                            Button("Add", action: addItem).disabled(newItem.nilIfEmpty == nil)
                        }
                    }
                } else {
                    Section("Log") {
                        if item.kind == .counter || item.kind == .habit {
                            HStack {
                                ForEach([1.0, 2.0, 5.0], id: \.self) { n in
                                    Button("+\(Int(n))") { log(item, n, note: nil) }.buttonStyle(.bordered).tint(Palette.primary)
                                }
                            }
                        }
                        HStack {
                            TextField(item.unit.map { "Value (\($0))" } ?? "Value", text: $value).keyboardType(.decimalPad)
                            TextField("Note", text: $note)
                            Button("Log") {
                                guard let v = Double(value.replacingOccurrences(of: ",", with: ".")) else { return }
                                log(item, v, note: note.nilIfEmpty); value = ""; note = ""
                            }.disabled(Double(value.replacingOccurrences(of: ",", with: ".")) == nil)
                        }
                    }
                }
                if !item.entries.isEmpty {
                    Section("History") {
                        ForEach(item.entries.sorted { $0.at > $1.at }.prefix(30)) { e in
                            HStack {
                                VStack(alignment: .leading) {
                                    Text("\(format(e.value)) \(item.unit ?? "")").monospacedDigit()
                                    if let n = e.note { Text(n).font(.caption).foregroundStyle(Palette.secondary) }
                                }
                                Spacer()
                                Text("\(Fmt.day(e.at, ctx: ctx)) \(ctx.hhmm(e.at))").font(.caption).foregroundStyle(Palette.secondary)
                            }
                        }
                        .onDelete { idx in
                            let sorted = item.entries.sorted { $0.at > $1.at }
                            let ids = idx.map { sorted[$0].id }
                            model.perform("Delete entry") { s, _ in s.update(\.lifeItems, id: item.id) { $0.entries.removeAll { ids.contains($0.id) } } }
                        }
                    }
                }
                Section {
                    Button(item.archived ? "Restore" : "Archive") {
                        model.perform(item.archived ? "Restore" : "Archive", toast: item.archived ? "Restored" : "Archived") { s, _ in s.update(\.lifeItems, id: item.id) { $0.archived.toggle() } }
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle(item.title)
            .navigationBarTitleDisplayMode(.inline)
        } else {
            EmptyHint(text: "This item was removed.").padding()
        }
    }

    private func usesTotals(_ k: LifeItemKind) -> Bool { [.counter, .duration, .amount, .habit, .studyLog].contains(k) }
    private func hasChecklist(_ k: LifeItemKind) -> Bool { [.checklist, .packingList, .groceries, .errand].contains(k) }
    private func format(_ v: Double) -> String { v.rounded() == v ? String(Int(v)) : String(format: "%.1f", v) }

    private func log(_ item: LifeItem, _ v: Double, note: String?) {
        model.perform("Log \(item.title)", toast: "Logged") { s, env in
            s.update(\.lifeItems, id: item.id) { $0.entries.append(LifeEntry(id: env.ids.next(), at: env.now, value: v, note: note)) }
        }
    }

    private func addItem() {
        guard let t = newItem.nilIfEmpty else { return }
        model.perform("Add item") { s, env in s.update(\.lifeItems, id: itemID) { $0.checklist.append(ChecklistItem(id: env.ids.next(), title: t)) } }
        newItem = ""
    }
}

/// Starts a new tracker from a template.
struct NewLifeItemView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var title = ""
    @State private var kind: LifeItemKind = .counter
    @State private var unit = ""
    @State private var target = ""
    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $title)
                Picker("Type", selection: $kind) { ForEach(LifeItemKind.allCases, id: \.self) { Text($0.rawValue).tag($0) } }
                TextField("Unit (optional)", text: $unit)
                TextField("Daily target (optional)", text: $target).keyboardType(.decimalPad)
            }
            .scrollContentBackground(.hidden)
            .background(Palette.canvas)
            .navigationTitle("New tracker")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") {
                        model.perform("Add tracker", toast: "Tracker added") { s, env in
                            var li = LifeItem(id: env.ids.next(), kind: kind, title: title, unit: unit.nilIfEmpty)
                            li.targetValue = Double(target)
                            li.isDemo = s.profileKind == .demo
                            s.lifeItems.append(li)
                        }
                        dismiss()
                    }.disabled(title.nilIfEmpty == nil)
                }
            }
        }
    }
}
