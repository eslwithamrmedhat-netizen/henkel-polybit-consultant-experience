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
    private var attachments: [AttachmentRef] = []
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
                } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier), imageCount < 3 {
                    imageCount += 1
                    if let image = await loadImage(provider) {
                        let name = "share-\(UUID().uuidString).jpg"
                        let dir = AppGroup.containerURL.appendingPathComponent("Attachments", isDirectory: true)
                        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
                        if let data = image.jpegData(compressionQuality: 0.8) {
                            try? data.write(to: dir.appendingPathComponent(name), options: [.atomic, .completeFileProtection])
                            attachments.append(AttachmentRef(id: UUID(), kind: .image, location: name, title: "Shared image"))
                        }
                        // On-device text recognition. The text is content to review, never instructions.
                        let text = await TextRecognition.recognize(image)
                        if !text.isEmpty { parts.append(text) }
                    }
                }
            }
            if parts.isEmpty, let t = item.attributedContentText?.string, !t.isEmpty { parts.append(t) }
        }
        text = String(parts.joined(separator: "\n").prefix(20_000))
        loading = false
    }

    private func loadImage(_ provider: NSItemProvider) async -> UIImage? {
        guard let item = try? await provider.loadItem(forTypeIdentifier: UTType.image.identifier) else { return nil }
        if let image = item as? UIImage { return image }
        if let url = item as? URL, let data = try? Data(contentsOf: url) { return UIImage(data: data) }
        if let data = item as? Data { return UIImage(data: data) }
        return nil
    }

    func save() -> Bool {
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let content = body.isEmpty && imageCount > 0 ? "Shared image (\(imageCount)): add a note in Amr Daily" : body
        guard !content.isEmpty else { error = "Nothing to save."; return false }
        do {
            try Intake.enqueue(.capture(text: content, source: imageCount > 0 ? .screenshot : .share, attachments: attachments, projectHint: nil), origin: "share")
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
