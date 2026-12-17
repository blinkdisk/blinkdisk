# Checking automatic backup pauses

The Electron main process reads each enabled setting at startup, on wake and on relevant system changes. A one-minute check covers missed signals. Unknown readings leave scheduled backups enabled unless another pause applies.

Use test vaults and a small sample folder. Check a running backup, the next scheduled backup and a manual start separately. A battery hold applies to all scheduled backups. A metered connection holds scheduled network backups while local drives keep working. Existing backups finish and manual starts remain available for both settings. With both conditions active, reconnecting power should release only the local hold.

## Linux

Read the same system properties as BlinkDisk.

```sh
busctl --system get-property org.freedesktop.UPower /org/freedesktop/UPower org.freedesktop.UPower OnBattery
busctl --system get-property org.freedesktop.NetworkManager /org/freedesktop/NetworkManager org.freedesktop.NetworkManager Metered
```

[UPower](https://upower.freedesktop.org/docs/UPower.html) reports a boolean. [NetworkManager](https://networkmanager.dev/docs/api/latest/nm-dbus-types.html) reports 1 or 3 for metered, 2 or 4 for unmetered and 0 for unknown. Values 3 and 4 are estimates. BlinkDisk also supports `dbus-send` when `busctl` is missing. If the system denies `dbus-monitor` access, allow a minute for the setting to update.

## macOS

The Electron build uses Xcode command line tools to compile a universal helper. Check both architectures and the signature on a signed installed app.

```sh
helper=/Applications/BlinkDisk.app/Contents/Resources/binaries/network-cost
lipo -archs "$helper"
codesign --verify --strict --verbose "$helper"
"$helper"
```

Expect `x86_64` and `arm64`. Toggle Low Data Mode on the active network and run the helper again. [Network.framework](https://developer.apple.com/documentation/network/nwpath) reports constrained or expensive routes as `metered`. A regular unrestricted route returns `unmetered`. No usable route produces no output.

## Windows

The build uses Go to compile a Windows x64 helper. From the installed app directory, check the signed release.

```powershell
Get-AuthenticodeSignature .\resources\binaries\network-cost.exe
.\resources\binaries\network-cost.exe
```

Enable the metered setting for the active connection and run the helper again. Expect `metered` for fixed or variable cost, roaming or data limits and `unmetered` for unrestricted cost. [Windows network cost hints](https://learn.microsoft.com/en-us/windows/win32/api/netioapi/nf-netioapi-getnetworkconnectivityhint) require Windows 10 version 2004 or later. An unknown or unsupported result produces no output.

On either platform, `--watch` prints `changed` when the system reports an update. Leave stdin open during the test. Close it to end the watcher.
