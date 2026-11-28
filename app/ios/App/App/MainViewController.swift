import Capacitor
import UIKit

/// Capacitor's bridge view controller plus the app's own native plugins, which are not npm
/// packages and so must be registered by hand.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(RestTimerActivityPlugin())
        bridge?.registerPluginInstance(AppleHealthPlugin())
    }
}
