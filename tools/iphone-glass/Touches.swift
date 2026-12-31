import XCTest

final class Touches: XCTestCase {
  let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
  let base = "http://127.0.0.1:4173"

  func open(_ path: String, _ wait: UInt32) {
    XCUIDevice.shared.system.open(URL(string: base + path)!)
    _ = safari.wait(for: .runningForeground, timeout: 30)
    sleep(wait)
  }
  func turn(_ way: UIDeviceOrientation) { XCUIDevice.shared.orientation = way; sleep(3) }
  func look(_ name: String) {
    let at = safari.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0)).withOffset(CGVector(dx: 400, dy: 250))
    at.tap()
    sleep(2)
    print("SCREEN \(name) \(safari.frame) touched 400,250")
    let picture = XCUIScreen.main.screenshot().pngRepresentation
    try? picture.write(to: URL(fileURLWithPath: "/tmp/glass/\(name).png"))
  }
  func testAll() {
    continueAfterFailure = true
    turn(.portrait)
    open("/", 12)
    for way in ["now", "early", "contain"] {
      turn(.landscapeLeft)
      open("/?phone=1&way=\(way)&run=opened-sideways", 11)
      look("\(way)-1-opened-sideways")
      turn(.portrait)
      turn(.landscapeLeft)
      look("\(way)-2-turned-twice")
      turn(.portrait)
      open("/?phone=1&way=\(way)&run=opened-upright", 11)
      turn(.landscapeRight)
      look("\(way)-3-turned-after")
      turn(.landscapeLeft)
      look("\(way)-4-other-side")
    }
  }
}
