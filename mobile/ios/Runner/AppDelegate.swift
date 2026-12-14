import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private var localStorageChannel: FlutterMethodChannel?
  private var profileContactChannel: FlutterMethodChannel?
  private var settingsChannel: FlutterMethodChannel?
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    if let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "AsConnectSettings") {
      let settings = FlutterMethodChannel(name: "as_connect/settings", binaryMessenger: registrar.messenger())
      settingsChannel = settings
      settings.setMethodCallHandler { call, result in
        switch call.method {
        case "version":
          let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "—"
          let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "—"
          result("\(version) (\(build))")
        case "permissions":
          guard let url = URL(string: UIApplication.openSettingsURLString) else { result(false); return }
          UIApplication.shared.open(url, options: [:]) { opened in result(opened) }
        default: result(FlutterMethodNotImplemented)
        }
      }
    }
    if let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "AsConnectProfileContact") {
      let contact = FlutterMethodChannel(name: "as_connect/profile_contact", binaryMessenger: registrar.messenger())
      profileContactChannel = contact
      contact.setMethodCallHandler { call, result in
        guard call.method == "email" else { result(FlutterMethodNotImplemented); return }
        guard let email = call.arguments as? String, email.count <= 254,
              !email.lowercased().hasSuffix("@accounts.azia.local"),
              email.range(of: #"^[a-zA-Z0-9._+\-]+@[a-zA-Z0-9\-]+(?:\.[a-zA-Z0-9\-]+)+$"#, options: .regularExpression) != nil else {
          result(false); return
        }
        var components = URLComponents()
        components.scheme = "mailto"
        components.path = email
        guard let url = components.url else { result(false); return }
        UIApplication.shared.open(url, options: [:]) { opened in result(opened) }
      }
    }
    guard let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "AsConnectLocalStorage") else {
      return
    }
    let channel = FlutterMethodChannel(name: "as_connect/local_storage", binaryMessenger: registrar.messenger())
    localStorageChannel = channel
    channel.setMethodCallHandler { call, result in
      guard call.method == "excludeFromBackup" else {
        result(FlutterMethodNotImplemented)
        return
      }
      guard let args = call.arguments as? [String: Any],
            let path = args["path"] as? String,
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
        result(FlutterError(code: "invalid_path", message: "Storage path unavailable", details: nil))
        return
      }
      var target = URL(fileURLWithPath: path, isDirectory: true).resolvingSymlinksInPath()
      let allowed = support.resolvingSymlinksInPath().appendingPathComponent("a07-v1", isDirectory: true)
      guard target.path == allowed.path else {
        result(FlutterError(code: "invalid_path", message: "Storage path unavailable", details: nil))
        return
      }
      do {
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try target.setResourceValues(values)
        result(nil)
      } catch {
        result(FlutterError(code: "backup_exclusion", message: "Protected storage unavailable", details: nil))
      }
    }
  }
}
