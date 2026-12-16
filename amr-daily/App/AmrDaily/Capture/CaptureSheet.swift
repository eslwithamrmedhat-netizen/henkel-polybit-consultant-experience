import SwiftUI
import PhotosUI
import UIKit
import AmrDailyCore

/// Quick capture. Saving never waits for voice, OCR or parsing. The draft survives dismissal, and
/// closing returns to the exact screen, scroll position and timer you came from.
struct CaptureSheet: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var dictation = SpeechDictation()
    @State private var projectID: UUID?
    @State private var bringToMeeting = false
    @State private var photo: PhotosPickerItem?
    @State private var attachments: [AttachmentRef] = []
    @State private var ocrBusy = false
    @State private var source: CaptureSource = .typed
    @FocusState private var focused: Bool

    var body: some View {
        @Bindable var model = model
        let s = model.snapshot
        let timer = s.activeFocusTimer
        let contextTask = s.task(timer?.taskID) ?? s.pinnedTask
        let meeting = projectID.flatMap { RelatedIdeas.nextMeeting(for: $0, in: s, after: model.now) }
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 8) {
                        ForEach([ProposalKind.idea, .note, .task, .reminder], id: \.self) { k in
                            Button { model.captureKind = k } label: {
                                Label(k.title, systemImage: k == .idea ? "lightbulb" : (k == .note ? "note.text" : (k == .task ? "checkmark.circle" : "bell")))
                                    .labelStyle(.titleOnly)
                            }
                            .buttonStyle(ChipButtonStyle(selected: model.captureKind == k))
                        }
                    }
                    VStack(alignment: .leading, spacing: 12) {
                        TextField("Type, paste or dictate. English or Arabic.", text: $model.captureDraft, axis: .vertical)
                            .font(.title3)
                            .lineLimit(4...12)
                            .focused($focused)
                            .accessibilityIdentifier("captureText")
                        if case .unavailable(let why) = dictation.state { Text(why).font(.footnote).foregroundStyle(Palette.secondary) }
                        if ocrBusy { ProgressView("Reading text on this iPhone…").font(.footnote) }
                        ForEach(attachments) { a in Label(a.title ?? a.location, systemImage: "paperclip").font(.footnote).foregroundStyle(Palette.secondary) }
                        Divider().overlay(Palette.separator)
                        HStack(spacing: 18) {
                            Button { toggleDictation() } label: {
                                Image(systemName: dictation.state == .listening ? "stop.circle.fill" : "mic").font(.title2)
                                    .foregroundStyle(dictation.state == .listening ? Palette.warning : Palette.secondary).frame(width: 44, height: 44)
                            }
                            .accessibilityLabel(dictation.state == .listening ? "Stop dictation" : "Dictate")
                            Menu {
                                Button("English") { dictation.useArabic = false }
                                Button("العربية") { dictation.useArabic = true }
                            } label: { Text(dictation.useArabic ? "ع" : "EN").font(.subheadline.weight(.semibold)).foregroundStyle(Palette.secondary).frame(width: 36, height: 44) }
                            PhotosPicker(selection: $photo, matching: .images) {
                                Image(systemName: "paperclip").font(.title2).foregroundStyle(Palette.secondary).frame(width: 44, height: 44)
                            }
                            .accessibilityLabel("Attach a screenshot or photo")
                            Spacer()
                            Menu {
                                Button("No project") { projectID = nil }
                                ForEach(s.projects.filter { !$0.archived }) { p in Button(p.name) { projectID = p.id } }
                            } label: {
                                HStack(spacing: 4) {
                                    Image(systemName: "tag")
                                    Text(s.project(projectID)?.name ?? "Project")
                                    Image(systemName: "chevron.down").font(.caption)
                                }
                                .font(.subheadline.weight(.semibold)).foregroundStyle(Palette.primary).frame(minHeight: 44)
                            }
                        }
                    }
                    .padding(16)
                    .background(Palette.surfaceMuted, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))

                    HStack(spacing: 6) {
                        Image(systemName: "timer").foregroundStyle(Palette.secondary)
                        Text(model.ctx.hhmm(model.now)).font(.subheadline.weight(.semibold)).monospacedDigit()
                        if let contextTask { Text("· During \(contextTask.title)").font(.subheadline).foregroundStyle(Palette.secondary).lineLimit(1) }
                    }

                    if let meeting {
                        Button { bringToMeeting.toggle() } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "lightbulb").foregroundStyle(Palette.onCreative)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Bring this to the \(model.ctx.hhmm(meeting.start)) call?").font(.headline).foregroundStyle(Palette.onCreative)
                                    Text("Keep it with the meeting notes.").font(.subheadline).foregroundStyle(Palette.onCreative.opacity(0.85))
                                }
                                Spacer()
                                Image(systemName: bringToMeeting ? "checkmark.circle.fill" : "plus.circle").font(.title2).foregroundStyle(Palette.onCreative)
                            }
                            .padding(16).background(Palette.creative, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(bringToMeeting ? .isSelected : [])
                    }

                    HStack(spacing: 12) {
                        Button("Save + another") { save(meeting: meeting, contextTask: contextTask, close: false) }
                            .buttonStyle(SoftButtonStyle())
                        Button("Save + return") { save(meeting: meeting, contextTask: contextTask, close: true) }
                            .buttonStyle(PrimaryButtonStyle())
                            .accessibilityIdentifier("saveReturn")
                    }
                    .disabled(model.captureDraft.nilIfEmpty == nil && attachments.isEmpty)
                    if timer != nil {
                        Label("Your \(Int((timer?.targetSeconds ?? 300) / 60))-minute timer keeps running", systemImage: "arrow.uturn.backward")
                            .font(.subheadline).foregroundStyle(Palette.primary).frame(maxWidth: .infinity)
                    }
                }
                .padding(Metrics.margin)
            }
            .background(Palette.canvas)
            .navigationTitle("Quick capture")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button { dismiss() } label: { Image(systemName: "xmark") }.accessibilityLabel("Close") } }
            .onAppear {
                if projectID == nil, let t = contextTask { projectID = t.projectID }
                if model.captureStartsDictation {
                    model.captureStartsDictation = false
                    // Demo and UI tests never touch the microphone.
                    if model.isDemo || model.uiTesting { focused = true } else { toggleDictation() }
                } else {
                    focused = true
                }
            }
            .onChange(of: dictation.transcript) { _, t in if !t.isEmpty { model.captureDraft = t; source = .dictation } }
            .onChange(of: photo) { _, item in Task { await attach(item) } }
            .onDisappear { dictation.stop() }
        }
        .presentationDragIndicator(.visible)
    }

    private func toggleDictation() {
        if dictation.state == .listening { dictation.stop() }
        else { dictation.transcript = model.captureDraft; Task { await dictation.start() } }
    }

    private func attach(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self), let image = UIImage(data: data) else { return }
        let name = "capture-\(UUID().uuidString).jpg"
        let dir = AppGroup.containerURL.appendingPathComponent("Attachments", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try? image.jpegData(compressionQuality: 0.8)?.write(to: dir.appendingPathComponent(name), options: [.atomic, .completeFileProtection])
        attachments.append(AttachmentRef(id: UUID(), kind: .image, location: name, title: "Image"))
        source = .screenshot
        ocrBusy = true
        let text = await TextRecognition.recognize(image)
        ocrBusy = false
        if !text.isEmpty { model.captureDraft += (model.captureDraft.isEmpty ? "" : "\n") + text }
    }

    private func save(meeting: Meeting?, contextTask: TaskItem?, close: Bool) {
        dictation.stop()
        let text = model.captureDraft
        let kind = model.captureKind
        let timer = model.snapshot.activeFocusTimer
        let context = CaptureContext(activeTaskID: contextTask?.id, timerID: timer?.id, route: model.tab.rawValue, label: contextTask.map { "During \($0.title)" })
        let attach = attachments
        let src = source
        let project = projectID
        let bring = bringToMeeting
        let result = model.perform("Capture", toast: close ? "Saved to inbox" : nil) { s, env -> UUID? in
            guard case .saved(let c) = s.commitCapture(text: text, source: src, env: env, projectID: project, context: context, attachments: attach) else { return nil }
            s.update(\.captures, id: c.id) { $0.tags.append("kind:\(kind.rawValue)") }
            if bring, let meeting {
                let firstLine = text.split(separator: "\n").first.map(String.init) ?? text
                var idea = Idea(id: env.ids.next(), title: String(firstLine.prefix(80)), body: text, createdAt: env.now, captureID: c.id,
                                sourceLabel: context.label.map { "Captured \($0.lowercased()) · \(env.ctx.hhmm(env.now))" }, projectID: project, area: .work)
                idea.meetingIDs = [meeting.id]
                s.ideas.append(idea)
                s.attachIdea(idea.id, toMeeting: meeting.id)
                s.update(\.captures, id: c.id) { $0.linkedRecords.append(RecordRef(.idea, idea.id)) }
            }
            return c.id
        }
        guard let id = result else { return }
        // A15 prepares the review in the background; the capture is already safe.
        if model.snapshot.rule("A15").enabled {
            model.runAutomation("A15", origin: .schedule, occurrence: "A15:\(id)", fields: ["captureID": id.uuidString], present: false)
        }
        model.captureDraft = ""
        attachments = []; bringToMeeting = false; source = .typed; dictation.transcript = ""
        if close { dismiss() } else { model.show("Saved. Ready for the next one."); focused = true }
    }
}
