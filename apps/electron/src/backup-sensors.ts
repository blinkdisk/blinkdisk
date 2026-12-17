import {
  execFile,
  type SpawnOptionsWithStdioTuple,
  spawn,
} from "node:child_process";
import { join } from "node:path";
import { platform } from "@electron/path";
import { app, powerMonitor } from "electron";

type Enabled = { battery: boolean; metered: boolean };

function networkHelper() {
  return join(
    app.isPackaged ? process.resourcesPath : join(import.meta.dirname, ".."),
    "binaries",
    platform === "win" ? "network-cost.exe" : "network-cost",
  );
}

// Missing services and older OSes must not block startup or imply "unmetered".
function probe(file: string, args: string[]) {
  return new Promise<string | null>((resolve) => {
    execFile(
      file,
      args,
      { timeout: 1_500, maxBuffer: 1024, windowsHide: true },
      (error, output) => resolve(error ? null : output.trim()),
    );
  }).catch(() => null);
}

async function linuxProperty(name: string, property: string) {
  const service = `org.freedesktop.${name}`;
  const path = `/org/freedesktop/${name}`;
  const reply = await probe("busctl", [
    "--system",
    "get-property",
    service,
    path,
    service,
    property,
  ]);
  if (reply !== null) return reply;

  // dbus-send is also available on distributions without systemd.
  const fallback = await probe("dbus-send", [
    "--system",
    "--print-reply",
    `--dest=${service}`,
    path,
    "org.freedesktop.DBus.Properties.Get",
    `string:${service}`,
    `string:${property}`,
  ]);
  const result = fallback?.match(/\bvariant\s+(boolean|uint32)\s+(\w+)$/);
  return result ? `${result[1]?.[0]} ${result[2]}` : null;
}

async function batteryPower() {
  if (platform === "linux") {
    const power = await linuxProperty("UPower", "OnBattery");
    if (power === "b true") return true;
    if (power === "b false") return false;
  }
  try {
    const battery = powerMonitor.isOnBatteryPower();
    // On Linux the default false can mean the power service is missing.
    return platform === "linux" && !battery ? null : battery;
  } catch {
    return null;
  }
}

async function meteredNetwork() {
  if (platform === "linux") {
    // NetworkManager's runtime values include guesses, e.g. Android hotspots.
    const cost = await linuxProperty("NetworkManager", "Metered");
    if (cost === "u 1" || cost === "u 3") return true;
    if (cost === "u 2" || cost === "u 4") return false;
    return null;
  }

  const cost = await probe(networkHelper(), []);
  if (cost === "metered") return true;
  if (cost === "unmetered") return false;
  return null;
}

export async function readBackupSensors(enabled: Enabled) {
  const [onBattery, metered] = await Promise.all([
    enabled.battery ? batteryPower() : null,
    enabled.metered ? meteredNetwork() : null,
  ]);
  return { onBattery, metered };
}

function startWatcher(file: string, args: string[]) {
  const options: SpawnOptionsWithStdioTuple<"pipe", "pipe", "ignore"> = {
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  };
  try {
    const watcher = spawn(file, args, options);
    watcher.on("error", () => {});
    watcher.stdout.on("error", () => {});
    return watcher;
  } catch {
    return undefined;
  }
}

function watchChanges(enabled: Enabled) {
  if (platform !== "linux") {
    if (!enabled.metered) return;
    return startWatcher(networkHelper(), ["--watch"]);
  }

  const services = [];
  if (enabled.battery) services.push("UPower");
  if (enabled.metered) services.push("NetworkManager");
  if (!services.length) return;

  // --profile emits signal metadata only, never the changed property values.
  const filters = services.map(
    (service) =>
      `type='signal',sender='org.freedesktop.${service}',path='/org/freedesktop/${service}',interface='org.freedesktop.DBus.Properties',member='PropertiesChanged'`,
  );
  return startWatcher("dbus-monitor", ["--system", "--profile", ...filters]);
}

export function watchBackupSensors(refresh: () => void, enabled: Enabled) {
  powerMonitor.on("resume", refresh);
  if (enabled.battery) {
    powerMonitor.on("on-ac", refresh);
    powerMonitor.on("on-battery", refresh);
  }

  // Events are hints. The caller also polls in case the listener isn't available.
  const watcher = watchChanges(enabled);
  let pending: ReturnType<typeof setTimeout> | undefined;
  const changed = () => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = undefined;
      refresh();
    }, 250);
  };
  watcher?.stdout.on("data", changed);

  return () => {
    powerMonitor.off("resume", refresh);
    powerMonitor.off("on-ac", refresh);
    powerMonitor.off("on-battery", refresh);
    clearTimeout(pending);
    watcher?.stdout.off("data", changed);
    watcher?.kill();
  };
}
