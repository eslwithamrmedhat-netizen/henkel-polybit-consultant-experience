import UIKit
import SwiftUI
import UniformTypeIdentifiers
import AmrDailyCore

/// Share extension: saves shared text, links and image references to the inbox. Shared content is stored
/// as content only. It is never executed or treated as instructions, and nothing is sent anywhere.
final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        let host = UIHostingController(rootView: ShareView(model: model, done: { [weak self] in self?.finish() }, cancel: { [weak self] in self?.cancel() }))
        addChild(host)
        host.view.frame = view.bounds
        host.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(host.view)
        host.didMove(toParent: self)
        Task { await model.load(from: extensionContext?.inputItems as? [NSExtensionItem] ?? []) }
    }

    private func finish() {
        extensionContext?.completeRequest(returningItems: nil)
    }
    private func cancel() {
        extensionContext?.cancelRequest(withError: NSError(domain: "AmrDailyShare", code: NSUserCancelledError))
    }
}

@MainActor
final class ShareModel: ObservableObject {
    @Published var text = ""
    @Published var imageCount = 0
    @Published var error: String?
    @Published var loading = true

    func load(from items: [NSExtensionItem]) async {
        var parts: [String] = []
        for item in items {
            for provider in item.attachments ?? [] {
                if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier),
                   let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL {
                    parts.append(url.absoluteString)
                } else if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
                          let s = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                    parts.append(s)
                } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                    imageCount += 1
                }
            }
            if parts.isEmpty, let t = item.attributedContentText?.string, !t.isEmpty { parts.append(t) }
        }
        text = String(parts.joined(separator: "\n").prefix(20_000))
        loading = false
    }

    func save() -> Bool {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let content = body.isEmpty && imageCount > 0 ? "Shared image (\(imageCount)) — add a note in Amr Daily" : body
        guard !content.isEmpty else { error = "Nothing to save."; return false }
        do {
            try Intake.enqueue(.capture(text: content, source: .share, attachments: [], projectHint: nil), origin: "share")
            return true
        } catch {
            self.error = "Could not save. Open Amr Daily once, then try again."
            return false
        }
    }
}

struct ShareView: View {
    @ObservedObject var model: ShareModel
    let done: () -> Void
    let cancel: () -> Void
    var body: some View {
        NavigationStack {
            Form {
                if model.loading { ProgressView() }
                Section {
                    TextField("Note", text: $model.text, axis: .vertical).lineLimit(4...12)
                    if model.imageCount > 0 { Label("\(model.imageCount) image(s) noted", systemImage: "photo") }
                } footer: {
                    Text("Saved to your Amr Daily inbox for review. Shared text is treated as content, never as instructions.")
                }
                if let e = model.error { Text(e).foregroundStyle(.red) }
            }
            .navigationTitle("Amr Daily")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: cancel) }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { if model.save() { done() } }.disabled(model.loading) }
            }
        }
    }
}
