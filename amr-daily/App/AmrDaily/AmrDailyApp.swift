import SwiftUI
import UserNotifications
import BackgroundTasks
import AmrDailyCore

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Self.refreshID, using: nil) { task in
            Task { @MainActor in
                let model = AppModel.shared
                model.processIntake()
                await model.integrations.refreshAll(model: model)
                model.afterChange()
                AppDelegate.scheduleRefresh()
                task.setTaskCompleted(success: true)
            }
        }
        return true
    }

    static var refreshID: String { (Bundle.main.bundleIdentifier ?? "amrdaily") + ".refresh" }

    static func scheduleRefresh() {
        let request = BGAppRefreshTaskRequest(identifier: refreshID)
        request.earliestBeginDate = Date().addingTimeInterval(30 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let link = response.notification.request.content.userInfo["link"] as? String, let url = URL(string: link) else { return }
        await MainActor.run { AppModel.shared.handle(url: url) }
    }
}

@main
struct AmrDailyApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @Environment(\.scenePhase) private var scenePhase
    @State private var model = AppModel.shared

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .environment(\.timeZone, model.homeTimeZone)
                .preferredColorScheme(ProcessInfo.processInfo.arguments.contains("-uiTestDark") ? .dark : nil)
                .onOpenURL { model.handle(url: $0) }
                .task { model.startTicking() }
        }
        .onChange(of: scenePhase) { _, phase in
            switch phase {
            case .active:
                model.processIntake()
                model.openPendingRoute()
                model.reconcileScheduled()
                model.afterChange()
                Task {
                    await model.integrations.refreshPermissionStatus(into: model)
                    await model.integrations.refreshAll(model: model)
                }
            case .background:
                model.perform("Background", undoable: false) { s, env in s.markUnattendedTimers(env: env) }
                AppDelegate.scheduleRefresh()
            default: break
            }
        }
    }
}
