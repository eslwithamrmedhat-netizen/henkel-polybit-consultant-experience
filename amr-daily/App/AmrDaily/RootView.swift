import SwiftUI
import AmrDailyCore

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        ZStack(alignment: .bottom) {
            Palette.canvas.ignoresSafeArea()
            ZStack {
                ForEach(Tab.allCases) { tab in
                    TabRoot(tab: tab)
                        .opacity(model.tab == tab ? 1 : 0)
                        .allowsHitTesting(model.tab == tab)
                        .accessibilityHidden(model.tab != tab)
                }
            }
            .safeAreaInset(edge: .bottom) { Color.clear.frame(height: 64) }
            BottomBar()
            if let toast = model.toast {
                ToastView(toast: toast)
                    .padding(.horizontal, Metrics.margin)
                    .padding(.bottom, 96)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .tint(Palette.primary)
        .sheet(item: $model.sheet) { sheet in
            SheetHost(sheet: sheet).environment(model)
        }
        .overlay(alignment: .top) {
            if let notice = model.storeNotice {
                StoreNoticeBanner(text: notice) { model.storeNotice = nil }
            }
        }
    }
}

private struct TabRoot: View {
    @Environment(AppModel.self) private var model
    let tab: Tab
    var body: some View {
        NavigationStack(path: model.path(for: tab)) {
            Group {
                switch tab {
                case .today: TodayView()
                case .ideas: IdeasView()
                case .training: TrainingView()
                case .review: ReviewView()
                }
            }
            // Keeps scrolled content from running under the status bar on the tab roots.
            .safeAreaInset(edge: .top, spacing: 0) {
                Color.clear.frame(height: 0).background(Palette.canvas)
            }
            .navigationDestination(for: Push.self) { PushDestination(push: $0) }
        }
    }
}

struct PushDestination: View {
    let push: Push
    var body: some View {
        switch push {
        case .task(let id): TaskDetailView(taskID: id)
        case .meeting(let id): MeetingView(meetingID: id)
        case .idea(let id): IdeaDetailView(ideaID: id)
        case .experiment(let id): ExperimentDetailView(experimentID: id)
        case .week: WeekView()
        case .money: MoneyView()
        case .career: CareerView()
        case .weeklyReport: WeeklyReportView()
        case .settings: SettingsView()
        case .automationCenter: AutomationCenterView()
        case .automation(let id): AutomationDetailView(ruleID: id)
        case .connections: ConnectionsView()
        case .layout: LayoutSettingsView()
        case .notifications: NotificationSettingsView()
        case .privacy: PrivacySettingsView()
        case .profiles: ProfilesView()
        case .dataExport: DataView()
        case .timePlaces: TimePlacesView()
        case .lifeItem(let id): LifeItemView(itemID: id)
        case .search: SearchView()
        case .carPlay: CarPlaySetupView()
        }
    }
}

struct SheetHost: View {
    let sheet: Sheet
    var body: some View {
        switch sheet {
        case .capture: CaptureSheet()
        case .reviewCapture(let id): ReviewCaptureView(captureID: id)
        case .schedulePreview(let p): SchedulePreviewView(initial: p)
        case .closeDay: CloseDayView()
        case .askMyDay: AskMyDayView()
        case .replan: ReplanView()
        case .logger(let id): WorkoutLoggerView(logID: id)
        case .adjustWorkout(let id): AdjustWorkoutView(sessionID: id)
        case .offer(let box): OfferView(box: box)
        case .logExpense: LogExpenseView()
        case .debrief(let id): DebriefView(meetingID: id)
        case .newExperiment(let ids): ExperimentBuilderView(ideaIDs: ids)
        }
    }
}

private struct BottomBar: View {
    @Environment(AppModel.self) private var model
    var body: some View {
        HStack(alignment: .center, spacing: 0) {
            item(.today); item(.ideas)
            Button { model.sheet = .capture } label: {
                Image(systemName: "plus").font(.system(size: 28, weight: .semibold)).foregroundStyle(Palette.onPrimary)
                    .frame(width: 64, height: 64).background(Palette.primary, in: Circle())
                    .shadow(color: Palette.primary.opacity(0.25), radius: 8, y: 4)
            }
            .buttonStyle(.plain)
            .frame(maxWidth: .infinity)
            .accessibilityLabel("Capture")
            .accessibilityIdentifier("captureButton")
            item(.training); item(.review)
        }
        .padding(.horizontal, 8)
        .padding(.top, 8)
        .background { Rectangle().fill(Palette.canvas).shadow(color: .black.opacity(0.06), radius: 6, y: -2).ignoresSafeArea(edges: .bottom) }
        .overlay(alignment: .top) { Rectangle().fill(Palette.separator).frame(height: 0.5) }
    }

    private func item(_ tab: Tab) -> some View {
        let selected = model.tab == tab
        return Button {
            if model.tab == tab { model.paths[tab] = NavigationPath() }
            model.tab = tab
        } label: {
            VStack(spacing: 4) {
                Image(systemName: tab.symbol).font(.system(size: 20, weight: selected ? .semibold : .regular))
                Text(tab.title).font(.caption.weight(selected ? .semibold : .regular))
            }
            .foregroundStyle(selected ? Palette.primary : Palette.secondary)
            .frame(maxWidth: .infinity, minHeight: 52)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("tab-\(tab.rawValue)")
    }
}

private struct ToastView: View {
    @Environment(AppModel.self) private var model
    let toast: Toast
    var body: some View {
        HStack(spacing: 12) {
            Text(toast.message).font(.subheadline.weight(.medium)).foregroundStyle(Palette.nowText).lineLimit(2)
            Spacer(minLength: 0)
            if let id = toast.undoBatchID {
                Button("Undo") { model.undo(id); model.toast = nil }
                    .font(.subheadline.weight(.bold)).foregroundStyle(Palette.mint).frame(minHeight: 44)
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 6)
        .background(Palette.nowPanel, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .accessibilityElement(children: .contain)
    }
}

private struct StoreNoticeBanner: View {
    let text: String
    let dismiss: () -> Void
    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "externaldrive.badge.exclamationmark").foregroundStyle(Palette.onCreative)
            Text(text).font(.footnote).foregroundStyle(Palette.onCreative)
            Spacer()
            Button(action: dismiss) { Image(systemName: "xmark").foregroundStyle(Palette.onCreative).frame(width: 44, height: 44) }
                .accessibilityLabel("Dismiss")
        }
        .padding(12)
        .background(Palette.creative, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(.horizontal, Metrics.margin)
    }
}
