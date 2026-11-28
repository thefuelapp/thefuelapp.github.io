import UIKit
import Capacitor

// The app's web view (Main.storyboard). Subclassed only to register FU£L's own native plugin, which lives in this target rather
// than in an npm package: FuelDevicePlugin (the Keychain note behind the once-per-phone free trial).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FuelDevicePlugin())
    }
}
