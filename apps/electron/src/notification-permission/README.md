# Checking notification permission on macOS

Use the signed BlinkDisk app in a fresh macOS test account. The unpackaged development app deliberately skips permission requests because its bundle belongs to Electron. The production build uses the Node headers next to the build host's Node executable and the Xcode command line tools.

Check the installed add-on on both Intel and Apple Silicon.

```sh
addon=/Applications/BlinkDisk.app/Contents/Resources/binaries/notification-permission.node
lipo -verify_arch x86_64 arm64 "$addon"
codesign --verify --strict --verbose "$addon"
codesign --verify --strict --deep --verbose /Applications/BlinkDisk.app
```

1. Launch BlinkDisk and open Account. Expect no system prompt or test notification.
2. Explicitly enable notifications. The system prompt should name BlinkDisk. Deny access, return to Account and check that BlinkDisk offers to open System Settings.
3. With failure alerts enabled in BlinkDisk, run a failing backup of a disposable test source. Expect no system alert and no new entry in the local backup alert history.
4. Open notification settings from BlinkDisk, allow notifications and return to Account. The state should refresh. Repeat the failure. Expect a single alert without any file, folder or vault names. Click it and check that BlinkDisk comes to the foreground.
5. After a successful backup, revoke access in System Settings while BlinkDisk stays open. Repeat the failure and confirm it stays silent. Allow notifications again and retry the failure to confirm the blocked attempt did not start a cooldown.
