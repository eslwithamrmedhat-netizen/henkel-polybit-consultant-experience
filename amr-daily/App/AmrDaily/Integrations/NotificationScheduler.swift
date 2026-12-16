import Foundation
import UserNotifications
import AmrDailyCore

/// Rebuilds the local notification plan from NotificationPlanner. Text is already generic when private display is on.
@MainActor
final class NotificationScheduler {
    private let center = UNUserNotificationCenter.current()
    private var lastPlan: [PlannedNotice] = []

    func isAuthorized() async -> Bool {
        let settings = await center.notificationSettings()
        return settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
    }

    func requestAuthorization() async -> Bool {
        (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    func reschedule(snapshot: Snapshot, ctx: TimeContext, now: Date) {
        let plan = NotificationPlanner.plan(snapshot, ctx: ctx, now: now)
        guard plan != lastPlan else { return }
        lastPlan = plan
        center.removeAllPendingNotificationRequests()
        for notice in plan.prefix(60) {
            let content = UNMutableNotificationContent()
            content.title = notice.title
            content.body = notice.body
            content.threadIdentifier = notice.thread
            content.sound = .default
            content.userInfo = ["link": notice.deepLink, "rule": notice.ruleID]
            content.interruptionLevel = notice.isHardDeadline ? .timeSensitive : .active
            let interval = max(1, notice.fireAt.timeIntervalSince(now))
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
            center.add(UNNotificationRequest(identifier: "amr.\(notice.id)", content: content, trigger: trigger))
        }
    }

    func clearAll() {
        lastPlan = []
        center.removeAllPendingNotificationRequests()
    }
}
