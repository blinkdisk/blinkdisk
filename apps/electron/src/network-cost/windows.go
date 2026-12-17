//go:build windows

// BlinkDisk's Windows helper only reports the system-wide network cost.
package main

import (
	"io"
	"os"
	"syscall"
	"unsafe"
)

// NL_NETWORK_CONNECTIVITY_HINT from nldef.h. Windows BOOLEAN is one byte.
type connectivityHint struct {
	level, cost                    uint32
	approaching, exceeded, roaming byte
}

func main() {
	ip := syscall.NewLazyDLL("iphlpapi.dll")
	if len(os.Args) > 1 && os.Args[1] == "--watch" {
		watch(ip)
		return
	}

	get := ip.NewProc("GetNetworkConnectivityHint")
	if get.Find() != nil {
		return // Before Windows 10 version 2004.
	}
	var hint connectivityHint
	if status, _, _ := get.Call(uintptr(unsafe.Pointer(&hint))); status != 0 {
		return
	}

	const unrestricted, fixed, variable = 1, 2, 3
	switch {
	case hint.cost == fixed || hint.cost == variable ||
		hint.approaching != 0 || hint.exceeded != 0 || hint.roaming != 0:
		os.Stdout.WriteString("metered\n")
	case hint.cost == unrestricted:
		os.Stdout.WriteString("unmetered\n")
	}
}

func watch(ip *syscall.LazyDLL) {
	notify := ip.NewProc("NotifyNetworkConnectivityHintChange")
	if notify.Find() != nil {
		return
	}

	// On Windows x64 the 12-byte hint is passed indirectly. Request a
	// fresh read from Electron instead of interpreting any callback payload.
	changed := syscall.NewCallback(func(_, _ uintptr) uintptr {
		os.Stdout.WriteString("changed\n")
		return 0
	})
	var handle syscall.Handle
	if status, _, _ := notify.Call(changed, 0, 1, uintptr(unsafe.Pointer(&handle))); status != 0 {
		return
	}
	io.Copy(io.Discard, os.Stdin) // Also exit if the parent crashes.
	ip.NewProc("CancelMibChangeNotify2").Call(uintptr(handle))
}
