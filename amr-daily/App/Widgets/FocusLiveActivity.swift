import SwiftUI
import WidgetKit
import ActivityKit
import AppIntents

/// Lock Screen and Dynamic Island countdown for a focus session, workout or rest, with Pause/Resume.
struct FocusLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: FocusActivityAttributes.self) { context in
            LockScreenActivityView(state: context.state, timerID: context.attributes.timerID)
                .activityBackgroundTint(Palette.nowPanel)
                .activitySystemActionForegroundColor(Palette.mint)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.state.title, systemImage: symbol(context.state.kind)).font(.headline).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.trailing) { CountdownText(state: context.state).font(.title3.weight(.bold)) }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack {
                        Text(context.state.detail).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                        Spacer()
                        PauseResumeButton(state: context.state, timerID: context.attributes.timerID)
                    }
                }
            } compactLeading: {
                Image(systemName: symbol(context.state.kind)).foregroundStyle(Palette.mint)
            } compactTrailing: {
                CountdownText(state: context.state).frame(maxWidth: 52).font(.caption.weight(.semibold))
            } minimal: {
                Image(systemName: "timer").foregroundStyle(Palette.mint)
            }
            .widgetURL(URL(string: "amrdaily://today"))
        }
    }
}

private func symbol(_ kind: String) -> String {
    switch kind { case "workout": return "dumbbell"; case "rest": return "pause.circle"; default: return "timer" }
}

struct CountdownText: View {
    let state: FocusActivityAttributes.ContentState
    var body: some View {
        if let r = state.pausedRemainingSeconds {
            Text("\(r / 60):\(String(format: "%02d", r % 60))").monospacedDigit()
        } else if let end = state.endDate {
            Text(timerInterval: Date()...max(end, Date()), countsDown: true).monospacedDigit()
        } else {
            Text(timerInterval: state.startedAt...Date.distantFuture, countsDown: false).monospacedDigit()
        }
    }
}

struct PauseResumeButton: View {
    let state: FocusActivityAttributes.ContentState
    let timerID: UUID
    var body: some View {
        if state.pausedRemainingSeconds != nil {
            Button(intent: ResumeTimerIntent(timerID: timerID)) { Label("Resume", systemImage: "play.fill") }
                .tint(Palette.mint)
        } else {
            Button(intent: PauseTimerIntent(timerID: timerID)) { Label("Pause", systemImage: "pause.fill") }
                .tint(Palette.mint)
        }
    }
}

struct LockScreenActivityView: View {
    let state: FocusActivityAttributes.ContentState
    let timerID: UUID
    var body: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(state.title).font(.headline).foregroundStyle(Palette.nowText).lineLimit(1)
                Text(state.detail).font(.subheadline).foregroundStyle(Palette.nowSecondary).lineLimit(1)
                ProgressView(value: min(1, max(0, state.progress))).tint(Palette.mint)
            }
            VStack(alignment: .trailing, spacing: 6) {
                CountdownText(state: state).font(.title2.weight(.bold)).foregroundStyle(Palette.nowText)
                PauseResumeButton(state: state, timerID: timerID).font(.caption.weight(.semibold))
            }
        }
        .padding(16)
    }
}
