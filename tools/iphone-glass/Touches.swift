// Real fingers on Apple's iPhone simulator, which Safari's own driver can't give: opens the page of serve.mjs in Safari and touches it.
import XCTest

final class Touches: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let base = "http://127.0.0.1:4173"

  /// Opens a page and waits until serve.mjs says that the grid of this run lies on it. Asking Safari itself what it shows hangs while the phone is still busy starting.
  func open(_ path: String, _ run: String? = nil) {
    XCUIDevice.shared.system.open(URL(string: base + path)!)
    _ = safari.wait(for: .runningForeground, timeout: 60)
    if let run {
      let end = Date().addingTimeInterval(240)
      while !FileManager.default.fileExists(atPath: "/tmp/glass/laid-\(run)") && Date() < end { usleep(300_000) }
    }
    sleep(3)
  }
  func turn(_ way: UIDeviceOrientation) { XCUIDevice.shared.orientation = way; sleep(3) }
  func look(_ name: String) {
    let at = safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: 420, dy: 255))
    at.tap()
    sleep(2)
    let picture = XCUIScreen.main.screenshot().pngRepresentation
    try? picture.write(to: URL(fileURLWithPath: "/tmp/glass/\(name).png"))
  }
  /// The page opened sideways, turned round and back, and opened upright and then turned; then the fault itself, and the page putting it right.
  func testTouches() {
    turn(.portrait)
    open("/")
    turn(.landscapeLeft)
    open("/?phone=1&run=sideways", "sideways")
    look("1-sideways")
    turn(.landscapeRight)
    look("2-turned-round")
    turn(.portrait)
    open("/?phone=1&run=upright", "upright")
    turn(.landscapeRight)
    look("3-upright-then-sideways")
    turn(.landscapeLeft)
    for way in ["late", "mended"] {
      open("/?phone=1&way=\(way)&run=\(way)", way)
      look("4-\(way)")
    }
  }
}
