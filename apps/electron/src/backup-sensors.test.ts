import { EventEmitter } from "node:events";
import { join } from "node:path";
import {
  readBackupSensors,
  watchBackupSensors,
} from "@electron/backup-sensors";
import { powerMonitor } from "electron";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: false },
  platform: "linux",
  isOnBatteryPower: vi.fn(),
  execFile: vi.fn(),
  spawn: vi.fn(),
}));
vi.mock("electron", async () => ({
  app: mocks.app,
  powerMonitor: Object.assign(
    new (await import("node:events")).EventEmitter(),
    {
      isOnBatteryPower: mocks.isOnBatteryPower,
    },
  ),
}));
vi.mock("@electron/path", () => ({
  get platform() {
    return mocks.platform;
  },
}));
vi.mock("node:child_process", () => ({
  execFile: mocks.execFile,
  spawn: mocks.spawn,
}));

const none = { battery: false, metered: false };
const both = { battery: true, metered: true };
const unknown = { onBattery: null, metered: null };
const output = (...responses: (string | null)[]) => {
  for (const response of responses) {
    mocks.execFile.mockImplementationOnce((_file, _args, _options, callback) =>
      callback(response === null ? new Error("unavailable") : null, response),
    );
  }
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  mocks.platform = "linux";
  mocks.app.isPackaged = false;
  mocks.isOnBatteryPower.mockReturnValue(false);
});
afterEach(() => {
  vi.useRealTimers();
  powerMonitor.removeAllListeners();
});

it("keeps resume active for timed pauses without probing disabled sensors", async () => {
  const refresh = vi.fn();
  const dispose = watchBackupSensors(refresh, none);
  expect(await readBackupSensors(none)).toEqual(unknown);
  expect(mocks.spawn).not.toHaveBeenCalled();
  expect(mocks.execFile).not.toHaveBeenCalled();
  expect(mocks.isOnBatteryPower).not.toHaveBeenCalled();
  powerMonitor.emit("on-battery");
  expect(refresh).not.toHaveBeenCalled();
  powerMonitor.emit("resume");
  expect(refresh).toHaveBeenCalledOnce();
  dispose();
  powerMonitor.emit("resume");
  expect(refresh).toHaveBeenCalledOnce();
});

it.each([
  [0, null],
  [1, true],
  [2, false],
  [3, true],
  [4, false],
  [99, null],
])("interprets NetworkManager's global metered state %i", async (value, metered) => {
  output("b true\n", `u ${value}\n`);
  expect(await readBackupSensors(both)).toEqual({ onBattery: true, metered });
  expect(mocks.execFile.mock.calls.map(([, args]) => args.at(-1))).toEqual([
    "OnBattery",
    "Metered",
  ]);
  expect(mocks.isOnBatteryPower).not.toHaveBeenCalled();
});

it("recognizes dbus-send replies on non-systemd distributions", async () => {
  output(
    null,
    null,
    "method return\n   variant   boolean false\n",
    "variant       uint32 3\n",
  );
  expect(await readBackupSensors(both)).toEqual({
    onBattery: false,
    metered: true,
  });
  expect(mocks.execFile.mock.calls.map(([name]) => name)).toEqual([
    "busctl",
    "busctl",
    "dbus-send",
    "dbus-send",
  ]);
});

it("preserves uncertainty if the Linux system bus is unavailable", async () => {
  output(null, null, null, null);
  expect(await readBackupSensors(both)).toEqual(unknown);
  output(null, null);
  mocks.isOnBatteryPower.mockReturnValueOnce(true);
  expect(await readBackupSensors({ ...none, battery: true })).toEqual({
    onBattery: true,
    metered: null,
  });
});

it.each([
  "mac",
  "win",
])("reads %s system cost independently of the power source", async (platform) => {
  mocks.platform = platform;
  mocks.isOnBatteryPower.mockReturnValueOnce(true).mockReturnValueOnce(false);
  output("unmetered\n", "metered\r\n", "", null);
  expect(await readBackupSensors(both)).toEqual({
    onBattery: true,
    metered: false,
  });
  expect(await readBackupSensors(both)).toEqual({
    onBattery: false,
    metered: true,
  });
  expect(await readBackupSensors({ ...none, metered: true })).toEqual(unknown);
  mocks.isOnBatteryPower.mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  expect(await readBackupSensors(both)).toEqual(unknown);
  const name = platform === "mac" ? "network-cost" : "network-cost.exe";
  expect(mocks.execFile).toHaveBeenCalledWith(
    join(import.meta.dirname, "..", "binaries", name),
    [],
    { timeout: 1_500, maxBuffer: 1024, windowsHide: true },
    expect.any(Function),
  );
});

it("subscribes only to enabled Linux service signals and coalesces bursts", () => {
  const watcher = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    kill: vi.fn(),
  });
  mocks.spawn.mockReturnValue(watcher);
  const refresh = vi.fn();
  const dispose = watchBackupSensors(refresh, { ...none, metered: true });
  expect(mocks.spawn).toHaveBeenCalledWith(
    "dbus-monitor",
    ["--system", "--profile", expect.stringContaining("NetworkManager")],
    expect.anything(),
  );
  watcher.stdout.emit("data");
  watcher.stdout.emit("data");
  vi.advanceTimersByTime(250);
  expect(refresh).toHaveBeenCalledOnce();
  watcher.stdout.emit("data");
  dispose();
  vi.advanceTimersByTime(250);
  expect(refresh).toHaveBeenCalledOnce();
  expect(watcher.kill).toHaveBeenCalledOnce();
});

it("continues handling AC and resume if the packaged watcher cannot start", () => {
  mocks.platform = "win";
  mocks.app.isPackaged = true;
  const watcher = Object.assign(new EventEmitter(), {
    stdout: new EventEmitter(),
    kill: vi.fn(),
  });
  mocks.spawn.mockReturnValue(watcher);
  const refresh = vi.fn();
  const original = Object.getOwnPropertyDescriptor(process, "resourcesPath");
  Object.defineProperty(process, "resourcesPath", {
    configurable: true,
    value: "/resources",
  });
  try {
    const dispose = watchBackupSensors(refresh, both);
    expect(mocks.spawn).toHaveBeenCalledWith(
      join("/resources", "binaries", "network-cost.exe"),
      ["--watch"],
      expect.objectContaining({ windowsHide: true }),
    );
    watcher.emit("error", new Error("ENOENT"));
    powerMonitor.emit("on-ac");
    powerMonitor.emit("on-battery");
    powerMonitor.emit("resume");
    expect(refresh).toHaveBeenCalledTimes(3);
    dispose();
    powerMonitor.emit("on-ac");
    powerMonitor.emit("on-battery");
    expect(refresh).toHaveBeenCalledTimes(3);
  } finally {
    if (original) Object.defineProperty(process, "resourcesPath", original);
    else Reflect.deleteProperty(process, "resourcesPath");
  }
});
