import { log } from "@electron/log";
import { platform } from "@electron/path";
import { linuxStartup } from "@electron/startup-linux";
import { store } from "@electron/store";
import AutoLaunch from "auto-launch";
import { app } from "electron";

function startup() {
  if (!app.isPackaged) {
    const key = "preferences.developmentStartAtLogin";
    return {
      isEnabled: () => store.get(key) !== false,
      enable: () => store.set(key, true),
      disable: () => store.set(key, false),
    };
  }

  if (platform === "linux") return linuxStartup();

  if (platform === "win") {
    // Match the existing Run entry and respect Task Manager's disabled state.
    const options = { name: "BlinkDisk", args: ["--hidden"] };
    return {
      isEnabled: () =>
        app.getLoginItemSettings(options).executableWillLaunchAtLogin,
      enable: () =>
        app.setLoginItemSettings({
          ...options,
          openAtLogin: true,
          enabled: true,
        }),
      disable: () =>
        app.setLoginItemSettings({ ...options, openAtLogin: false }),
    };
  }

  return new AutoLaunch({
    name: "BlinkDisk",
    isHidden: true,
    mac: { useLaunchAgent: true },
  });
}

export async function getStartAtLogin() {
  try {
    return await startup().isEnabled();
  } catch {
    throw new Error("Could not read the startup setting");
  }
}

export async function setStartAtLogin(enabled: unknown) {
  if (typeof enabled !== "boolean") throw new TypeError("Expected a boolean");

  try {
    const entry = startup();
    if (enabled) await entry.enable();
    else await entry.disable();
    if ((await entry.isEnabled()) === enabled) return enabled;
  } catch {
    // Native errors may include private paths. Do not send them over IPC.
  }
  throw new Error("Could not change the startup setting");
}

export async function initializeStartup() {
  // Run before migrations populate a new profile. Existing choices belong to the OS.
  if (!app.isPackaged || store.size !== 0) return;
  try {
    await setStartAtLogin(true);
  } catch {
    log.warn("Could not enable start at login on first launch");
  }
}
