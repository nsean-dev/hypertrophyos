import ActivityKit
import Capacitor
import Foundation

/// Starts, updates, and ends the rest-timer Live Activity. Called from `lib/nativeRestActivity.ts`
/// wherever the rest alert is scheduled or cancelled. Best-effort: when Live Activities are
/// unavailable (older iOS, or turned off in Settings) every call resolves without throwing, so the
/// in-app countdown and the rest notification keep working.
@objc(RestTimerActivityPlugin)
public class RestTimerActivityPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RestTimerActivityPlugin"
    public let jsName = "RestTimerActivity"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "active", returnType: CAPPluginReturnPromise),
    ]

    @objc func isAvailable(_ call: CAPPluginCall) {
        if #available(iOS 16.2, *) {
            call.resolve(["available": ActivityAuthorizationInfo().areActivitiesEnabled])
        } else {
            call.resolve(["available": false])
        }
    }

    /// Show or update the rest countdown. Expects `startedAt` and `endsAt` in epoch milliseconds,
    /// a `workoutId`, and an optional `detail` line.
    @objc func start(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve(["started": false])
            return
        }
        guard let startedAtMs = call.getDouble("startedAt"), let endsAtMs = call.getDouble("endsAt"),
              startedAtMs.isFinite, endsAtMs.isFinite, endsAtMs > startedAtMs else {
            call.reject("startedAt and endsAt must be epoch milliseconds with endsAt after startedAt")
            return
        }
        let workoutId = call.getString("workoutId") ?? ""
        let state = RestTimerAttributes.ContentState(
            startedAt: Date(timeIntervalSince1970: startedAtMs / 1000),
            endsAt: Date(timeIntervalSince1970: endsAtMs / 1000),
            detail: call.getString("detail") ?? ""
        )
        Task {
            let started = await Self.show(state: state, workoutId: workoutId)
            call.resolve(["started": started])
        }
    }

    /// End the rest countdown. With a `workoutId`, only that workout's activity ends.
    @objc func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve()
            return
        }
        let workoutId = call.getString("workoutId")
        Task {
            for activity in Activity<RestTimerAttributes>.activities
            where workoutId == nil || activity.attributes.workoutId == workoutId {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            call.resolve()
        }
    }

    /// The rest countdowns currently on screen (active or past their deadline but not ended).
    /// Used by the simulator verification to observe the lifecycle from the web layer.
    @objc func active(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else {
            call.resolve(["activities": []])
            return
        }
        let activities = Activity<RestTimerAttributes>.activities
            .filter { $0.activityState == .active || $0.activityState == .stale }
            .map { activity -> [String: Any] in
                [
                    "workoutId": activity.attributes.workoutId,
                    "endsAt": activity.content.state.endsAt.timeIntervalSince1970 * 1000,
                ]
            }
        call.resolve(["activities": activities])
    }

    @available(iOS 16.2, *)
    private static func show(state: RestTimerAttributes.ContentState, workoutId: String) async -> Bool {
        // Past the deadline the activity goes stale, and the widget shows "Rest complete".
        let content = ActivityContent(state: state, staleDate: state.endsAt)
        var reused = false
        for activity in Activity<RestTimerAttributes>.activities {
            if !reused && activity.attributes.workoutId == workoutId {
                await activity.update(content)
                reused = true
            } else {
                // One rest period at a time, matching the single rest notification.
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
        if reused { return true }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return false }
        do {
            _ = try Activity.request(
                attributes: RestTimerAttributes(workoutId: workoutId),
                content: content,
                pushType: nil
            )
            return true
        } catch {
            return false
        }
    }
}
