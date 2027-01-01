import UIKit
import Capacitor
import WebKit

// The app's web view (Main.storyboard). Subclassed only to register FU£L's own native plugin, which lives in this target rather
// than in an npm package: FuelDevicePlugin (the Keychain note behind the once-per-phone free trial).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FuelDevicePlugin())
        // The pretend shop (app/iap.js mockAllowed), so the paywall can be tried with no RevenueCat key. Simulator debug builds only:
        // this block is not compiled into a TestFlight or App Store build, so there is nothing there to switch on.
        #if DEBUG && targetEnvironment(simulator)
        let mark = WKUserScript(source: "window.FUEL_SIM_DEBUG = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true)
        bridge?.webView?.configuration.userContentController.addUserScript(mark)
        #endif
    }
}
