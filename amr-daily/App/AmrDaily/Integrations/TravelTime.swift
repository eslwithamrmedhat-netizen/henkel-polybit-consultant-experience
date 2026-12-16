import Foundation
import CoreLocation
import MapKit
import AmrDailyCore

/// Estimates driving time to the next place with MapKit. Location is used only while estimating.
@MainActor
final class TravelEstimator: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var authContinuation: CheckedContinuation<ConnectionStatus, Never>?
    private var locationContinuation: CheckedContinuation<CLLocation?, Never>?

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
    }

    nonisolated static func map(_ s: CLAuthorizationStatus) -> ConnectionStatus {
        switch s {
        case .authorizedWhenInUse, .authorizedAlways: return .connected
        case .denied: return .denied
        case .restricted: return .restricted
        default: return .notConnected
        }
    }

    func requestAuthorization() async -> ConnectionStatus {
        if manager.authorizationStatus != .notDetermined { return Self.map(manager.authorizationStatus) }
        return await withCheckedContinuation { c in
            authContinuation = c
            manager.requestWhenInUseAuthorization()
        }
    }

    func minutes(to place: String) async -> Int? {
        guard Self.map(manager.authorizationStatus) == .connected else { return nil }
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = place
        guard let destination = try? await MKLocalSearch(request: request).start().mapItems.first else { return nil }
        let directions = MKDirections.Request()
        directions.source = MKMapItem.forCurrentLocation()
        directions.destination = destination
        directions.transportType = .automobile
        guard let eta = try? await MKDirections(request: directions).calculateETA() else { return nil }
        return Int((eta.expectedTravelTime / 60).rounded(.up))
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = Self.map(manager.authorizationStatus)
        Task { @MainActor in
            if manager.authorizationStatus != .notDetermined { self.authContinuation?.resume(returning: status); self.authContinuation = nil }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {}
    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}
