import SwiftUI
import WidgetKit
import AppIntents
import AmrDailyCore

@main
struct AmrDailyWidgetBundle: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        NextEventWidget()
        FocusLiveActivity()
        if #available(iOSApplicationExtension 18.0, *) {
            CaptureControl()
            StartFiveControl()
        }
    }
}

// MARK: - Timeline

struct DayEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
    let isPlaceholder: Bool
}

struct DayProvider: TimelineProvider {
    func placeholder(in context: Context) -> DayEntry { DayEntry(date: Date(), snapshot: .placeholder(now: Date()), isPlaceholder: true) }

    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
        completion(DayEntry(date: Date(), snapshot: WidgetStore.read() ?? .placeholder(now: Date()), isPlaceholder: false))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        let now = Date()
        let snap = WidgetStore.read() ?? .placeholder(now: now)
        // Refresh when the next commitment starts or a timer ends, otherwise every 15 minutes.
        let candidates = [snap.nextCommitmentTime, snap.timerEnd, snap.leaveAt].compactMap { $0 }.filter { $0 > now }
        let next = min(candidates.min() ?? now.addingTimeInterval(900), now.addingTimeInterval(900))
        completion(Timeline(entries: [DayEntry(date: now, snapshot: snap, isPlaceholder: false)], policy: .after(next)))
    }
}

// MARK: - Shared pieces

/// Clock times in the app's home time zone (falls back to the device zone).
private func hhmm(_ d: Date, _ s: WidgetSnapshot) -> String {
    let f = DateFormatter()
    f.timeZone = s.timeZoneID.flatMap(TimeZone.init(identifier:)) ?? .current
    f.dateStyle = .none
    f.timeStyle = .short
    return f.string(from: d)
}

struct StartFiveButton: View {
    let snapshot: WidgetSnapshot
    var compact = false
    var body: some View {
        Button(intent: StartFiveMinutesIntent(taskID: snapshot.pinnedTaskID)) {
            Label(compact ? "5 min" : "Start 5 min", systemImage: "play.fill")
                .font(.caption.weight(.bold))
                .frame(maxWidth: .infinity)
        }
        .buttonStyle(.plain)
        .padding(.vertical, 8)
        .background(Palette.mint, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .foregroundStyle(Palette.onMint)
        .accessibilityLabel("Start five minutes")
    }
}

struct CaptureLink: View {
    var body: some View {
        Link(destination: URL(string: "amrdaily://capture")!) {
            Label("Capture", systemImage: "plus")
                .font(.caption.weight(.bold))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(Palette.nowPanelRaised, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                .foregroundStyle(Palette.nowText)
        }
    }
}

struct NowBlock: View {
    let snapshot: WidgetSnapshot
    var lines = 2
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 5) {
                Circle().fill(Palette.mint).frame(width: 6, height: 6)
                Text("NOW").font(.caption2.weight(.bold)).tracking(1.4).foregroundStyle(Palette.mint)
            }
            Text(snapshot.nowTitle).font(.headline).foregroundStyle(Palette.nowText).lineLimit(lines)
            if let end = snapshot.timerEnd, !snapshot.timerPaused {
                Text(timerInterval: Date()...max(end, Date()), countsDown: true)
                    .font(.title3.weight(.bold)).monospacedDigit().foregroundStyle(Palette.nowText)
            } else if snapshot.timerPaused, let r = snapshot.timerRemainingSeconds {
                Text("Paused · \(r / 60):\(String(format: "%02d", r % 60))").font(.subheadline).monospacedDigit().foregroundStyle(Palette.nowSecondary)
            } else {
                Text(snapshot.nowSubtitle).font(.subheadline).foregroundStyle(Palette.nowSecondary).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Home Screen widget

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AmrDailyToday", provider: DayProvider()) { entry in
            TodayWidgetView(entry: entry)
        }
        .configurationDisplayName("Today")
        .description("What to do now, with Start 5 min and Capture.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct TodayWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry
    var body: some View {
        let s = entry.snapshot
        Group {
            switch family {
            case .systemSmall:
                VStack(alignment: .leading, spacing: 8) {
                    NowBlock(snapshot: s, lines: 3)
                    Spacer(minLength: 0)
                    StartFiveButton(snapshot: s)
                }
            case .systemMedium:
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 8) {
                        NowBlock(snapshot: s)
                        Spacer(minLength: 0)
                        HStack(spacing: 6) { StartFiveButton(snapshot: s, compact: true); CaptureLink() }
                    }
                    VStack(alignment: .leading, spacing: 8) {
                        if let t = s.nextCommitmentTitle, let at = s.nextCommitmentTime {
                            InfoLine(caption: "NEXT · \(hhmm(at, s))", text: t)
                            if let leave = s.leaveAt { Text("Leave \(hhmm(leave, s))").font(.caption2).foregroundStyle(Palette.nowSecondary) }
                        } else {
                            InfoLine(caption: "NEXT", text: "Nothing else today")
                        }
                        if let w = s.nextWorkoutTitle, let at = s.nextWorkoutTime { InfoLine(caption: "TRAINING · \(hhmm(at, s))", text: w) }
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            default:
                VStack(alignment: .leading, spacing: 10) {
                    NowBlock(snapshot: s)
                    HStack(spacing: 8) { StartFiveButton(snapshot: s); CaptureLink() }
                    Divider().overlay(Palette.nowSecondary.opacity(0.4))
                    Text("TODAY").font(.caption2.weight(.bold)).tracking(1.4).foregroundStyle(Palette.mint)
                    if s.timeline.isEmpty { Text("Nothing else scheduled").font(.subheadline).foregroundStyle(Palette.nowSecondary) }
                    ForEach(Array(s.timeline.prefix(6).enumerated()), id: \.offset) { _, row in
                        HStack(spacing: 10) {
                            Text(row.time).font(.subheadline.weight(.semibold)).monospacedDigit().foregroundStyle(Palette.nowText).frame(width: 48, alignment: .leading)
                            Text(row.title).font(.subheadline).foregroundStyle(Palette.nowText).lineLimit(1)
                            Spacer(minLength: 0)
                        }
                    }
                    Spacer(minLength: 0)
                    if let iOwe = s.counts["iOwe"], let waiting = s.counts["waiting"] {
                        Text("\(iOwe) I owe · \(waiting) waiting").font(.caption).foregroundStyle(Palette.nowSecondary)
                    }
                }
            }
        }
        .containerBackground(for: .widget) { Palette.nowPanel }
        .widgetURL(URL(string: "amrdaily://today"))
        .redacted(reason: entry.isPlaceholder ? .placeholder : [])
    }
}

struct InfoLine: View {
    let caption: String
    let text: String
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(caption).font(.caption2.weight(.bold)).tracking(1.0).foregroundStyle(Palette.mint)
            Text(text).font(.subheadline.weight(.semibold)).foregroundStyle(Palette.nowText).lineLimit(2)
        }
    }
}

// MARK: - Lock Screen widget

struct NextEventWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "AmrDailyNext", provider: DayProvider()) { entry in
            NextEventView(entry: entry)
        }
        .configurationDisplayName("Next and Capture")
        .description("Your next event on the Lock Screen, or a one-tap capture.")
        .supportedFamilies([.accessoryRectangular, .accessoryInline, .accessoryCircular])
    }
}

struct NextEventView: View {
    @Environment(\.widgetFamily) private var family
    let entry: DayEntry
    var body: some View {
        let s = entry.snapshot
        Group {
            switch family {
            case .accessoryCircular:
                ZStack {
                    AccessoryWidgetBackground()
                    Image(systemName: "plus").font(.title2.weight(.semibold))
                }
                .widgetURL(URL(string: "amrdaily://capture"))
                .accessibilityLabel("Capture")
            case .accessoryInline:
                if let t = s.nextCommitmentTitle, let at = s.nextCommitmentTime { Text("\(hhmm(at, s)) \(t)") } else { Text("Nothing next") }
            default:
                VStack(alignment: .leading, spacing: 1) {
                    if let t = s.nextCommitmentTitle, let at = s.nextCommitmentTime {
                        Text(hhmm(at, s)).font(.headline).monospacedDigit()
                        Text(t).font(.subheadline).lineLimit(1)
                        if let leave = s.leaveAt { Text("Leave \(hhmm(leave, s))").font(.caption) }
                    } else {
                        Text("Nothing next").font(.headline)
                        Text(s.nowTitle).font(.subheadline).lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .widgetURL(URL(string: "amrdaily://today"))
            }
        }
        .containerBackground(for: .widget) { Color.clear }
    }
}

// MARK: - Controls (iOS 18)

@available(iOSApplicationExtension 18.0, *)
struct CaptureControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "AmrDailyCaptureControl") {
            ControlWidgetButton(action: OpenCaptureIntent()) { Label("Capture", systemImage: "plus.circle") }
        }
        .displayName("Capture idea")
        .description("Opens Amr Daily straight to capture.")
    }
}

@available(iOSApplicationExtension 18.0, *)
struct StartFiveControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "AmrDailyStartFiveControl") {
            ControlWidgetButton(action: StartFiveMinutesIntent()) { Label("Start 5 min", systemImage: "timer") }
        }
        .displayName("Start five minutes")
        .description("Starts five minutes on your pinned task.")
    }
}
