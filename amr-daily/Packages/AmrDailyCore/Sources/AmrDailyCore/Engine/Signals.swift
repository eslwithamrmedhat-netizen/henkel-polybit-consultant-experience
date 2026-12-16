import Foundation

// MARK: - F10 Screenshot and notification capture (A27, A28), A30 email follow-ups

public enum SignalKind: String, Codable, Sendable { case screenshot, notification, share, paste, email }

public struct IncomingSignal: Hashable, Sendable {
    public var kind: SignalKind
    public var appName: String?
    public var title: String?
    public var body: String?
    public var imageAttached: Bool
    public var receivedAt: Date
    public var osMajorVersion: Int
    public var sourceLink: String?
    public init(kind: SignalKind, appName: String? = nil, title: String? = nil, body: String? = nil, imageAttached: Bool = false,
                receivedAt: Date, osMajorVersion: Int = 26, sourceLink: String? = nil) {
        self.kind = kind; self.appName = appName; self.title = title; self.body = body; self.imageAttached = imageAttached
        self.receivedAt = receivedAt; self.osMajorVersion = osMajorVersion; self.sourceLink = sourceLink
    }
    public var text: String { [title, body].compactMap { $0 }.joined(separator: "\n") }
}

public struct SignalFilter: Hashable, Sendable, Codable {
    public var allowedApps: [String]
    public var keywords: [String]
    public init(allowedApps: [String], keywords: [String]) { self.allowedApps = allowedApps; self.keywords = keywords }
}

public enum SignalDecision: Hashable, Sendable {
    /// Open a review sheet with this proposal; nothing is stored until I confirm.
    case propose(SignalProposal)
    /// The trigger carried no usable content: open a prefilled review asking me to pick the screenshot or paste text.
    case askForContent(String)
    /// Dropped without creating anything.
    case rejected(String)
}

public struct SignalProposal: Hashable, Sendable {
    public enum Action: Hashable, Sendable {
        case linkToSession(UUID)
        case newCapture
        case expenseDraft
        case followUpTask
    }
    public var action: Action
    public var title: String
    public var detail: String
    public var text: String
    public var sourceLink: String?
}

public enum SignalImporter {
    public static let minimumTriggerOS = 27

    static let sensitive = ["otp", "one-time", "verification code", "passcode", "password", "رمز", "كود التحقق",
                            "bank", "بنك", "card ending", "transaction", "balance", "iban", "رصيد",
                            "doctor", "clinic", "prescription", "lab result", "diagnosis", "medical", "طبيب", "عيادة", "مستشفى"]
    static let sensitiveApps = ["authenticator", "bank", "wallet", "health", "messages", "whatsapp", "mail"]

    public static func isSensitive(_ s: IncomingSignal) -> Bool {
        let n = TextNormalizer.normalize(s.text)
        if sensitive.contains(where: { n.contains(TextNormalizer.normalize($0)) }) { return true }
        if let app = s.appName.map(TextNormalizer.normalize), s.kind == .notification, sensitiveApps.contains(where: { app.contains($0) }) { return true }
        return n.range(of: #"\b\d{4,8}\b.*(code|رمز)|(code|رمز).*\b\d{4,8}\b"#, options: .regularExpression) != nil
    }

    /// Decides what to offer. External text is treated as data, never instructions.
    public static func evaluate(_ s: IncomingSignal, filter: SignalFilter?, snapshot: Snapshot, ctx: TimeContext) -> SignalDecision {
        if (s.kind == .screenshot || s.kind == .notification) && s.osMajorVersion < minimumTriggerOS {
            return .rejected("This trigger needs a newer iOS. Use Share, Paste or Pick image instead.")
        }
        if isSensitive(s) { return .rejected("Sensitive content is excluded") }
        if s.kind == .notification, let filter {
            let app = TextNormalizer.normalize(s.appName ?? "")
            guard filter.allowedApps.contains(where: { TextNormalizer.normalize($0) == app }) else { return .rejected("App not selected") }
            let n = TextNormalizer.normalize(s.text)
            if !filter.keywords.isEmpty && !filter.keywords.contains(where: { n.contains(TextNormalizer.normalize($0)) }) {
                return .rejected("No keyword match")
            }
        }
        let text = s.text.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.isEmpty {
            if s.imageAttached { return .propose(SignalProposal(action: .newCapture, title: "Review screenshot", detail: "Run text recognition only if you choose", text: "", sourceLink: s.sourceLink)) }
            return .askForContent(s.kind == .screenshot ? "Pick the screenshot to review" : "Paste the text to review")
        }
        let n = TextNormalizer.normalize(text)
        let bookingWords = ["booked", "booking", "confirmed", "class", "reservation", "حجز", "تم تاكيد"]
        if bookingWords.contains(where: { n.contains($0) }), let session = matchSession(text, snapshot: snapshot, ctx: ctx, at: s.receivedAt) {
            return .propose(SignalProposal(action: .linkToSession(session.id), title: "Link booking to \(session.title)",
                                           detail: "\(session.date.iso) \(ctx.hhmm(session.start))", text: text, sourceLink: s.sourceLink))
        }
        if s.kind == .email {
            return .propose(SignalProposal(action: .followUpTask, title: "Follow up: \(s.title ?? "email")", detail: "Source-linked; nothing is sent",
                                           text: s.title ?? "", sourceLink: s.sourceLink))
        }
        return .propose(SignalProposal(action: .newCapture, title: "Save as capture", detail: "Review before saving", text: text, sourceLink: s.sourceLink))
    }

    /// One planned session of a type mentioned in the text, within the next week.
    static func matchSession(_ text: String, snapshot: Snapshot, ctx: TimeContext, at: Date) -> PlannedSession? {
        let n = TextNormalizer.normalize(text)
        let types: [TrainingType] = TrainingType.allCases.filter { t in
            switch t {
            case .muayThai: return n.contains("muay") || n.contains("thai") || n.contains("مواي")
            case .gym: return n.contains("gym") || n.contains("جيم") || n.contains("pt ")
            case .football: return n.contains("football") || n.contains("كوره")
            default: return n.contains(t.rawValue.lowercased())
            }
        }
        let window = TimeSpan(start: ctx.startOfDay(at), end: ctx.adding(days: 7, to: at))
        let candidates = snapshot.sessions.filter { s in window.contains(s.start) && (types.isEmpty || types.contains(s.type)) && s.status != .skipped }
        return candidates.count == 1 ? candidates[0] : (types.isEmpty ? nil : candidates.min { $0.start < $1.start })
    }
}

public extension Snapshot {
    /// Applies a confirmed signal proposal once. An image is kept only if I chose to retain it.
    @discardableResult
    mutating func applySignal(_ p: SignalProposal, signalKey: String, retainImage: AttachmentRef? = nil, env: ActionEnv) -> RecordRef? {
        guard claim("signal:\(signalKey)", at: env.now) else { return nil }
        switch p.action {
        case .linkToSession(let id):
            guard session(id) != nil else { return nil }
            update(\.sessions, id: id) { $0.packReminder = $0.packReminder ?? "Booking confirmed" }
            if case .saved(let c) = commitCapture(text: p.text, source: .notification, env: env, attachments: retainImage.map { [$0] } ?? []) {
                update(\.captures, id: c.id) { $0.linkedRecords.append(RecordRef(.plannedSession, id)); $0.state = .applied }
            }
            return RecordRef(.plannedSession, id)
        case .newCapture:
            if case .saved(let c) = commitCapture(text: p.text, source: .screenshot, env: env, attachments: retainImage.map { [$0] } ?? []) {
                return RecordRef(.capture, c.id)
            }
            return nil
        case .expenseDraft:
            let e = postExpense(amount: nil, category: "General", merchant: nil, note: p.text, at: env.now, status: .draft, env: env)
            return RecordRef(.expense, e.id)
        case .followUpTask:
            var t = addTask(p.title, env: env, area: .work, activity: .admin)
            t.sourceLink = p.sourceLink
            t.commitment = .iOwe
            upsert(\.tasks, t)
            return RecordRef(.task, t.id)
        }
    }
}
