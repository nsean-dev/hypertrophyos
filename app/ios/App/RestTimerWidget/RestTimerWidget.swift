import ActivityKit
import SwiftUI
import WidgetKit

@main
struct RestTimerWidgetBundle: WidgetBundle {
    var body: some Widget {
        RestTimerLiveActivity()
    }
}

/// The app's accent (#93B4FF) on its near-black surface, matching the in-app timer.
private let accent = Color(red: 0.576, green: 0.706, blue: 1.0)
private let surface = Color(red: 0.075, green: 0.067, blue: 0.059)

struct RestTimerLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RestTimerAttributes.self) { context in
            LockScreenRestView(state: context.state, isStale: context.isStale)
                .activityBackgroundTint(surface)
                .activitySystemActionForegroundColor(accent)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label("Rest", systemImage: "timer")
                        .font(.headline)
                        .foregroundStyle(accent)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    RestCountdownText(state: context.state, isStale: context.isStale)
                        .font(.title2.monospacedDigit().weight(.semibold))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        RestProgress(state: context.state, isStale: context.isStale)
                        if !context.state.detail.isEmpty {
                            Text(context.state.detail)
                                .font(.caption)
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                    }
                }
            } compactLeading: {
                Image(systemName: "timer").foregroundStyle(accent)
            } compactTrailing: {
                RestCountdownText(state: context.state, isStale: context.isStale)
                    .font(.caption.monospacedDigit())
                    .frame(maxWidth: 44)
            } minimal: {
                Image(systemName: "timer").foregroundStyle(accent)
            }
            .keylineTint(accent)
        }
    }
}

/// The rest window, never inverted even if the dates arrive out of order.
private func restInterval(_ state: RestTimerAttributes.ContentState) -> ClosedRange<Date> {
    state.startedAt...max(state.startedAt, state.endsAt)
}

private struct RestCountdownText: View {
    let state: RestTimerAttributes.ContentState
    let isStale: Bool

    var body: some View {
        if isStale || state.endsAt <= Date() {
            Text("Done")
        } else {
            // System-rendered countdown: keeps ticking while the app is suspended.
            Text(timerInterval: restInterval(state), countsDown: true)
                .multilineTextAlignment(.trailing)
        }
    }
}

private struct RestProgress: View {
    let state: RestTimerAttributes.ContentState
    let isStale: Bool

    var body: some View {
        if isStale || state.endsAt <= Date() {
            ProgressView(value: 1).tint(accent)
        } else {
            ProgressView(timerInterval: restInterval(state), countsDown: true) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .tint(accent)
        }
    }
}

private struct LockScreenRestView: View {
    let state: RestTimerAttributes.ContentState
    let isStale: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                Label(isStale ? "Rest complete" : "Resting", systemImage: "timer")
                    .font(.headline)
                    .foregroundStyle(accent)
                Spacer()
                RestCountdownText(state: state, isStale: isStale)
                    .font(.title.monospacedDigit().weight(.semibold))
                    .foregroundStyle(.white)
            }
            RestProgress(state: state, isStale: isStale)
            Text(isStale ? "Start your next set when ready." : (state.detail.isEmpty ? "HypertrophyOS" : state.detail))
                .font(.caption)
                .foregroundStyle(.white.opacity(0.7))
                .lineLimit(1)
        }
        .padding(16)
    }
}
