import Foundation

// MARK: - F05 Turn related ideas into an experiment

public struct IdeaCluster: Hashable, Sendable, Identifiable {
    public var id: String { ideaIDs.map(\.uuidString).sorted().joined(separator: "|") }
    public var ideaIDs: [UUID]
    public var sharedTags: [String]
    public var sharedTerms: [String]
    public var contexts: [String]
    public var reasons: [String]
    public var score: Double
}

public enum ExperimentBuilder {
    /// Groups related ideas from different contexts using shared tags, projects and text.
    /// On demand only; nothing is created from a suggestion.
    public static func clusters(in snapshot: Snapshot, minimumScore: Double = 0.18) -> [IdeaCluster] {
        let ideas = snapshot.ideas.filter { $0.stage != .archived }
        guard ideas.count >= 2 else { return [] }
        let terms = Dictionary(uniqueKeysWithValues: ideas.map { ($0.id, TextNormalizer.keywords($0.title + " " + $0.body)) })
        func tags(_ i: Idea) -> Set<String> {
            var t = Set(i.tags.map(TextNormalizer.normalize))
            if let p = snapshot.project(i.projectID) { t.insert(TextNormalizer.normalize(p.name)) }
            return t
        }
        // Pairwise affinity.
        var edges: [UUID: Set<UUID>] = [:]
        for (ai, a) in ideas.enumerated() {
            for b in ideas[(ai + 1)...] {
                let tagScore = Similarity.jaccard(tags(a), tags(b))
                let textScore = Similarity.jaccard(terms[a.id] ?? [], terms[b.id] ?? [])
                let sameProject = a.projectID != nil && a.projectID == b.projectID
                let linked = a.linkedIdeaIDs.contains(b.id) || b.linkedIdeaIDs.contains(a.id)
                let score = max(tagScore, textScore) + (sameProject ? 0.3 : 0) + (linked ? 0.5 : 0)
                if score >= minimumScore {
                    edges[a.id, default: []].insert(b.id)
                    edges[b.id, default: []].insert(a.id)
                }
            }
        }
        // Connected components.
        var seen: Set<UUID> = []
        var result: [IdeaCluster] = []
        for idea in ideas where !seen.contains(idea.id) && edges[idea.id] != nil {
            var stack = [idea.id], component: [UUID] = []
            while let next = stack.popLast() {
                guard seen.insert(next).inserted else { continue }
                component.append(next)
                stack.append(contentsOf: edges[next] ?? [])
            }
            guard component.count >= 2 else { continue }
            let members = component.compactMap { snapshot.idea($0) }.sorted { $0.createdAt < $1.createdAt }
            let tagSets = members.map(tags)
            let shared = tagSets.dropFirst().reduce(tagSets.first ?? []) { $0.intersection($1) }
            var termCounts: [String: Int] = [:]
            for m in members { for t in terms[m.id] ?? [] { termCounts[t, default: 0] += 1 } }
            let sharedTerms = termCounts.filter { $0.value >= 2 }.sorted { ($0.value, $1.key) > ($1.value, $0.key) }.prefix(5).map(\.key)
            let contexts = Array(Set(members.map { $0.sourceLabel ?? snapshot.capture($0.captureID)?.context.label ?? "Inbox" })).sorted()
            var reasons: [String] = []
            if !shared.isEmpty { reasons.append("Shared tag: \(shared.sorted().joined(separator: ", "))") }
            if !sharedTerms.isEmpty { reasons.append("Common words: \(sharedTerms.joined(separator: ", "))") }
            if contexts.count > 1 { reasons.append("Captured in \(contexts.count) different contexts") }
            result.append(IdeaCluster(ideaIDs: members.map(\.id), sharedTags: shared.sorted(), sharedTerms: sharedTerms,
                                      contexts: contexts, reasons: reasons, score: Double(component.count) + Double(shared.count)))
        }
        return result.sorted { $0.score > $1.score }
    }

    /// Prefilled one-page draft. Every field stays editable.
    public static func draft(for ideaIDs: [UUID], in snapshot: Snapshot) -> (title: String, audience: String, problem: String, output: String, firstTest: String, signal: String) {
        let members = ideaIDs.compactMap { snapshot.idea($0) }
        let project = members.compactMap(\.projectID).first.flatMap { snapshot.project($0) }
        let title = project.map { "\($0.name) pilot" } ?? (members.first.map { "\($0.title) experiment" } ?? "Experiment")
        let all = TextNormalizer.normalize(members.map { $0.title + " " + $0.body }.joined(separator: " "))
        let audience = all.contains("consultant") || all.contains("استشاري") ? "Consultants" : "Target audience"
        let problem = "What should this test prove? Combine: " + members.map(\.title).joined(separator: " · ")
        let output = members.count > 1 ? "One combined prototype using \(members.count) ideas" : "One prototype"
        var firstTest = "Run one small test with a real person"
        if all.contains("qr") && all.contains("calculator") || all.contains("حاسبه") {
            firstTest = "Can a consultant find the intended calculator from a sample?"
        }
        return (title, audience, problem, output, firstTest, "A clear yes from at least one person in the audience")
    }
}

public extension Snapshot {
    /// Creates an experiment linked to each idea; the originals stay separate and unchanged except for a back-link.
    @discardableResult
    mutating func createExperiment(title: String, ideaIDs: [UUID], audience: String, problem: String, output: String,
                                   firstTest: String, signal: String, env: ActionEnv) -> Experiment {
        let projectID = ideaIDs.compactMap { idea($0)?.projectID }.first
        var e = Experiment(id: env.ids.next(), title: title, ideaIDs: ideaIDs, createdAt: env.now, projectID: projectID,
                           audience: audience, problem: problem, proposedOutput: output, firstTest: firstTest, successSignal: signal)
        e.isDemo = profileKind == .demo
        experiments.append(e)
        for id in ideaIDs {
            update(\.ideas, id: id) {
                if !$0.experimentIDs.contains(e.id) { $0.experimentIDs.append(e.id) }
                if $0.stage == .inbox || $0.stage == .explore { $0.stage = .test }
                $0.history.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .linked, note: "Experiment \(title)"))
            }
        }
        return e
    }

    /// Deleting an experiment removes only the back-links; ideas remain.
    mutating func deleteExperiment(_ id: UUID, env: ActionEnv) {
        guard let e = experiments.first(where: { $0.id == id }) else { return }
        for ideaID in e.ideaIDs {
            update(\.ideas, id: ideaID) {
                $0.experimentIDs.removeAll { $0 == id }
                $0.history.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .unlinked, note: "Experiment removed"))
            }
        }
        if let blockID = e.scheduledBlockID { blocks.removeAll { $0.id == blockID && $0.kind == .flexible } }
        experiments.removeAll { $0.id == id }
    }

    /// Schedules one creative session only when I choose a slot.
    @discardableResult
    mutating func scheduleExperimentSession(_ id: UUID, span: TimeSpan, env: ActionEnv) -> TimeBlock? {
        guard let e = experiments.first(where: { $0.id == id }) else { return nil }
        var b = TimeBlock(id: env.ids.next(), title: "Creative session · \(e.title)", kind: .flexible, category: .focus,
                          start: span.start, end: span.end, timeZoneID: env.ctx.timeZoneID, area: .work)
        b.isDemo = profileKind == .demo
        blocks.append(b)
        update(\.experiments, id: id) { $0.scheduledBlockID = b.id; $0.status = .scheduled }
        return b
    }

    // MARK: Idea lifecycle

    mutating func setIdeaStage(_ id: UUID, _ stage: IdeaStage, env: ActionEnv) {
        update(\.ideas, id: id) { $0.stage = stage; $0.history.append(ChangeEvent(id: env.ids.next(), at: env.now, kind: .edited, note: "Stage \(stage.rawValue)")) }
    }

    mutating func toggleStar(_ id: UUID) { update(\.ideas, id: id) { $0.starred.toggle() } }

    mutating func addFollowUp(_ id: UUID, text: String, captureID: UUID? = nil, env: ActionEnv) {
        update(\.ideas, id: id) { $0.followUps.append(IdeaFollowUp(id: env.ids.next(), at: env.now, text: text, captureID: captureID)) }
    }

    /// Promotes an idea into a task while keeping the idea.
    @discardableResult
    mutating func promoteIdea(_ id: UUID, env: ActionEnv) -> TaskItem? {
        guard let i = idea(id) else { return nil }
        var t = addTask(i.title, env: env, area: i.area, activity: .creative, captureID: i.captureID)
        t.projectID = i.projectID
        upsert(\.tasks, t)
        update(\.ideas, id: id) { $0.promotedTaskIDs.append(t.id); if $0.stage == .inbox { $0.stage = .use } }
        t = task(t.id)!
        return t
    }

    mutating func linkIdeas(_ a: UUID, _ b: UUID) {
        update(\.ideas, id: a) { if !$0.linkedIdeaIDs.contains(b) { $0.linkedIdeaIDs.append(b) } }
        update(\.ideas, id: b) { if !$0.linkedIdeaIDs.contains(a) { $0.linkedIdeaIDs.append(a) } }
    }

    mutating func attachIdea(_ ideaID: UUID, toMeeting meetingID: UUID) {
        update(\.meetings, id: meetingID) { if !$0.attachedIdeaIDs.contains(ideaID) { $0.attachedIdeaIDs.append(ideaID) } }
        update(\.ideas, id: ideaID) { if !$0.meetingIDs.contains(meetingID) { $0.meetingIDs.append(meetingID) } }
    }
}

// MARK: - A16 Related ideas when a capture is tagged or a meeting is opened

public enum RelatedIdeas {
    /// Ideas linked to the meeting's confirmed project (or attached directly). Never creates a commitment.
    public static func forMeeting(_ meeting: Meeting, in snapshot: Snapshot) -> [Idea] {
        snapshot.ideas.filter { i in
            i.stage != .archived && (meeting.attachedIdeaIDs.contains(i.id) || i.meetingIDs.contains(meeting.id)
                || (meeting.projectID != nil && i.projectID == meeting.projectID))
        }.sorted { ($0.starred ? 0 : 1, $1.createdAt) < ($1.starred ? 0 : 1, $0.createdAt) }
    }

    /// Next meeting of the project, used to surface a linked idea (acceptance 3).
    public static func nextMeeting(for projectID: UUID, in snapshot: Snapshot, after now: Date) -> Meeting? {
        snapshot.meetings.filter { $0.projectID == projectID && $0.end > now }.min { $0.start < $1.start }
    }

    /// Candidate ideas for a newly tagged capture, by confirmed project only.
    public static func forCapture(_ capture: Capture, in snapshot: Snapshot) -> [Idea] {
        guard let p = capture.projectID else { return [] }
        return snapshot.ideas.filter { $0.projectID == p && $0.captureID != capture.id && $0.stage != .archived }
    }

    /// Ideas due for resurfacing in the weekly review: starred, or not reviewed for 14 days.
    public static func resurfaced(in snapshot: Snapshot, now: Date, staleDays: Int = 14) -> [Idea] {
        snapshot.ideas.filter { i in
            guard i.stage != .archived else { return false }
            let last = i.lastReviewedAt ?? i.createdAt
            return i.starred || now.timeIntervalSince(last) >= Double(staleDays) * 86400
        }
    }
}
