import Flutter
import UIKit

// UIScene lifecycle (mandatory from the iOS 27 SDK/runtime; without it UIKit
// traps at launch in UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption).
//
// The engine is created explicitly here rather than implicitly from
// Main.storyboard (FlutterImplicitEngineDelegate): an implicit engine only exists
// once the scene connects, i.e. after UIApplication.didFinishLaunchingNotification
// has been posted. awesome_notifications 0.12 hooks that notification to become
// the UNUserNotificationCenter delegate and to answer getInitialAction, so with
// deferred registration notification taps were dropped and getInitialAction
// never completed. Registering plugins before super's didFinishLaunching keeps
// the pre-scene ordering for every app-delegate based plugin.
@main
@objc class AppDelegate: FlutterAppDelegate {
  lazy var flutterEngine = FlutterEngine(name: "hddhistory")

  private var tikTokPlugin: TikTokPlugin?
  private var liveActivityChannel: LiveActivityChannel?
  private var storyShareChannel: StoryShareChannel?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    flutterEngine.run()
    GeneratedPluginRegistrant.register(with: flutterEngine)

    let messenger = flutterEngine.binaryMessenger
    tikTokPlugin = TikTokPlugin(messenger: messenger)
    liveActivityChannel = LiveActivityChannel(messenger: messenger)
    storyShareChannel = StoryShareChannel(messenger: messenger)

    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

/// Hosts the app's pre-warmed engine in the scene's window. Registering the
/// engine before calling super lets plugins (app_links, firebase_messaging,
/// google_sign_in, ...) receive the connection options of a cold start
/// (deep link / universal link / notification).
/// Exposed as plain `SceneDelegate` to Objective-C so Info.plist does not depend
/// on the flavor-specific Swift module name.
@objc(SceneDelegate)
class SceneDelegate: FlutterSceneDelegate {
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    if let windowScene = scene as? UIWindowScene,
      let appDelegate = UIApplication.shared.delegate as? AppDelegate
    {
      let engine = appDelegate.flutterEngine
      let window = UIWindow(windowScene: windowScene)
      window.rootViewController = FlutterViewController(engine: engine, nibName: nil, bundle: nil)
      self.window = window
      registerSceneLifeCycle(with: engine)
      window.makeKeyAndVisible()
    }
    super.scene(scene, willConnectTo: session, options: connectionOptions)
  }
}
