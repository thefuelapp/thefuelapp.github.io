import Foundation
import Capacitor
import Security

// A note that stays on this iPhone even if FU£L is deleted and installed again: an item in the iOS Keychain.
// Used for "this phone has had its free trial" (app/iap.js through app/native.js deviceFlag), so a new email or account on the
// same phone is not offered a second trial. Kept on this device only (…ThisDeviceOnly): never synced through iCloud Keychain and
// never restored onto another phone. Erasing the phone clears it. JS: Capacitor.Plugins.FuelDevice.get / set / remove({ key, value }).
@objc(FuelDevicePlugin)
public class FuelDevicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FuelDevicePlugin"
    public let jsName = "FuelDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]
    private let service = "com.thefuelapp.fuel.device"

    private func item(_ key: String) -> [String: Any] {
        return [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
    }

    @objc func get(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty else { call.reject("key is required"); return }
        var query = item(key)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &out)
        if status == errSecSuccess, let data = out as? Data, let value = String(data: data, encoding: .utf8) {
            call.resolve(["value": value])
        } else if status == errSecItemNotFound {
            call.resolve([:])
        } else {
            call.reject("Keychain read failed (\(status))")
        }
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty, let value = call.getString("value") else { call.reject("key and value are required"); return }
        SecItemDelete(item(key) as CFDictionary)
        var add = item(key)
        add[kSecValueData as String] = Data(value.utf8)
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        if status == errSecSuccess { call.resolve() } else { call.reject("Keychain write failed (\(status))") }
    }

    @objc func remove(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), !key.isEmpty else { call.reject("key is required"); return }
        let status = SecItemDelete(item(key) as CFDictionary)
        if status == errSecSuccess || status == errSecItemNotFound { call.resolve() } else { call.reject("Keychain delete failed (\(status))") }
    }
}
