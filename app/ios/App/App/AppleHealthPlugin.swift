import Capacitor
import Foundation
import HealthKit

/// Optional, write-only Apple Health integration: saves a finished workout as Traditional
/// Strength Training with its start/end time and estimated active energy. Called from
/// `lib/appleHealth.ts` only after the lifter turns it on in Settings. Never reads Health data.
@objc(AppleHealthPlugin)
public class AppleHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppleHealthPlugin"
    public let jsName = "AppleHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
    ]

    /// Our own metadata key; HKMetadataKeyExternalUUID expects a UUID, and workout ids are not.
    static let workoutIdMetadataKey = "HypertrophyOSWorkoutId"

    private lazy var store = HKHealthStore()

    private static var energyType: HKQuantityType? {
        HKObjectType.quantityType(forIdentifier: .activeEnergyBurned)
    }

    private static var shareTypes: Set<HKSampleType> {
        var types: Set<HKSampleType> = [HKObjectType.workoutType()]
        if let energy = energyType { types.insert(energy) }
        return types
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": HKHealthStore.isHealthDataAvailable()])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["granted": false])
            return
        }
        store.requestAuthorization(toShare: Self.shareTypes, read: nil) { [weak self] success, _ in
            guard let self = self else { return }
            let granted = success && self.store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized
            call.resolve(["granted": granted])
        }
    }

    /// Expects `workoutId`, `startedAt` and `endedAt` (epoch milliseconds), and `kcal` (>= 0).
    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable(),
              store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            call.resolve(["saved": false])
            return
        }
        guard let workoutId = call.getString("workoutId"), !workoutId.isEmpty,
              let startMs = call.getDouble("startedAt"), let endMs = call.getDouble("endedAt"),
              startMs.isFinite, endMs.isFinite, endMs > startMs else {
            call.reject("workoutId, startedAt, and endedAt (after startedAt) are required")
            return
        }
        let start = Date(timeIntervalSince1970: startMs / 1000)
        let end = Date(timeIntervalSince1970: endMs / 1000)
        let kcal = max(0, call.getDouble("kcal") ?? 0)

        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .traditionalStrengthTraining
        configuration.locationType = .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: configuration, device: .local())

        builder.beginCollection(withStart: start) { began, _ in
            guard began else {
                call.resolve(["saved": false])
                return
            }
            let finish = {
                builder.addMetadata([Self.workoutIdMetadataKey: workoutId]) { _, _ in
                    builder.endCollection(withEnd: end) { ended, _ in
                        guard ended else {
                            call.resolve(["saved": false])
                            return
                        }
                        builder.finishWorkout { workout, _ in
                            call.resolve(["saved": workout != nil])
                        }
                    }
                }
            }
            guard kcal > 0, let energyType = Self.energyType,
                  self.store.authorizationStatus(for: energyType) == .sharingAuthorized else {
                finish()
                return
            }
            let energy = HKQuantitySample(
                type: energyType,
                quantity: HKQuantity(unit: .kilocalorie(), doubleValue: kcal),
                start: start,
                end: end
            )
            builder.add([energy]) { _, _ in finish() }
        }
    }
}
