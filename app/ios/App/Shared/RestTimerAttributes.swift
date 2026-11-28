import ActivityKit
import Foundation

/// The rest timer's Live Activity, shared by the app (which starts and ends it) and the widget
/// extension (which draws it on the Lock Screen and in the Dynamic Island).
@available(iOS 16.1, *)
struct RestTimerAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        /// When this rest period started; with `endsAt` it drives the system-rendered countdown.
        var startedAt: Date
        /// The rest deadline. The countdown and progress ring are rendered by the system from these
        /// dates, so they stay accurate while the app is suspended.
        var endsAt: Date
        /// Short context such as the next exercise; empty when unknown.
        var detail: String
    }

    /// The workout this rest belongs to, so finishing one workout never ends another's timer.
    var workoutId: String
}
