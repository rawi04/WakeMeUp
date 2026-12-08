import ExpoModulesCore
import SwiftUI
import AlarmKit

/// Minimal AlarmKit bridge for Rise.
///
/// AlarmKit alarms are owned by the system: they ring through silent mode and
/// Focus, show on the Lock Screen and fire even if Rise is not running.
/// Only one-off ("fixed date") alarms are used. Countdown/snooze presentations
/// would need a widget extension, so snooze stays in the app.
public class RiseAlarmKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RiseAlarmKit")

    Function("isAvailable") { () -> Bool in
      if #available(iOS 26.0, *) { return true }
      return false
    }

    AsyncFunction("getAuthorizationState") { () -> String in
      guard #available(iOS 26.0, *) else { return "unavailable" }
      return Self.describe(AlarmManager.shared.authorizationState)
    }

    AsyncFunction("requestAuthorization") { () async throws -> String in
      guard #available(iOS 26.0, *) else { return "unavailable" }
      return Self.describe(try await AlarmManager.shared.requestAuthorization())
    }

    /// Schedules a one-off alarm and returns its AlarmKit id (a UUID string).
    AsyncFunction("schedule") { (fireAtMs: Double, title: String) async throws -> String in
      guard #available(iOS 26.0, *) else { throw AlarmKitUnavailableException() }
      let fireAt = Date(timeIntervalSince1970: fireAtMs / 1000)
      guard fireAt > Date() else { throw AlarmInPastException() }

      let id = UUID()
      let configuration = AlarmManager.AlarmConfiguration<RiseAlarmMetadata>(
        schedule: .fixed(fireAt),
        attributes: Self.attributes(title: title)
      )
      do {
        _ = try await AlarmManager.shared.schedule(id: id, configuration: configuration)
      } catch AlarmManager.AlarmError.maximumLimitReached {
        throw AlarmLimitException()
      }
      return id.uuidString
    }

    /// Cancels an alarm. Succeeds if the alarm no longer exists (already rang or was removed).
    AsyncFunction("cancel") { (id: String) throws in
      guard #available(iOS 26.0, *) else { return }
      guard let uuid = UUID(uuidString: id) else { return }
      let manager = AlarmManager.shared
      guard try manager.alarms.contains(where: { $0.id == uuid }) else { return }
      try manager.cancel(id: uuid)
    }

    /// Ids of alarms AlarmKit currently holds for Rise.
    AsyncFunction("scheduledIds") { () throws -> [String] in
      guard #available(iOS 26.0, *) else { return [] }
      return try AlarmManager.shared.alarms.map { $0.id.uuidString }
    }
  }

  @available(iOS 26.0, *)
  private static func describe(_ state: AlarmManager.AuthorizationState) -> String {
    switch state {
    case .authorized: return "authorized"
    case .denied: return "denied"
    case .notDetermined: return "notDetermined"
    @unknown default: return "denied"
    }
  }

  @available(iOS 26.0, *)
  private static func attributes(title: String) -> AlarmAttributes<RiseAlarmMetadata> {
    let text = LocalizedStringResource(stringLiteral: title)
    let alert: AlarmPresentation.Alert
    if #available(iOS 26.1, *) {
      alert = AlarmPresentation.Alert(title: text)
    } else {
      alert = AlarmPresentation.Alert(
        title: text,
        stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle")
      )
    }
    // Sage, the Rise accent colour (#91A995).
    let sage = Color(red: 0x91 / 255.0, green: 0xA9 / 255.0, blue: 0x95 / 255.0)
    return AlarmAttributes(presentation: AlarmPresentation(alert: alert), metadata: RiseAlarmMetadata(), tintColor: sage)
  }
}

@available(iOS 26.0, *)
struct RiseAlarmMetadata: AlarmMetadata {}

final class AlarmKitUnavailableException: Exception, @unchecked Sendable {
  override var reason: String { "System alarms need iOS 26 or later." }
}

final class AlarmInPastException: Exception, @unchecked Sendable {
  override var reason: String { "The alarm time has already passed." }
}

final class AlarmLimitException: Exception, @unchecked Sendable {
  override var reason: String { "iOS won’t allow more alarms for Rise. Delete some old alarms and try again." }
}
