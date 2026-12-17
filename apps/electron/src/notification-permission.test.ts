import { join } from "node:path";
import {
  getBackupNotificationPermission,
  openBackupNotificationSettings,
  requestBackupNotificationPermission,
} from "@electron/notification-permission";

const mocks = vi.hoisted(() => ({
  app: { isPackaged: true },
  platform: "mac",
  load: vi.fn(),
  native: vi.fn(),
  open: vi.fn(),
  release: vi.fn(),
}));
vi.mock("@electron/path", () => ({
  get platform() {
    return mocks.platform;
  },
}));
vi.mock("node:module", () => ({ createRequire: () => mocks.load }));
vi.mock("node:os", () => ({ release: mocks.release }));
vi.mock("electron", () => ({
  app: mocks.app,
  shell: { openExternal: mocks.open },
}));

const resources = Object.getOwnPropertyDescriptor(process, "resourcesPath");
beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  mocks.load.mockReturnValue(mocks.native);
  mocks.app.isPackaged = true;
  mocks.platform = "mac";
  mocks.release.mockReturnValue("24.6.0");
  Object.defineProperty(process, "resourcesPath", {
    configurable: true,
    value: "/resources",
  });
});
afterEach(() => {
  vi.useRealTimers();
  if (resources) Object.defineProperty(process, "resourcesPath", resources);
  else Reflect.deleteProperty(process, "resourcesPath");
});

it.each([
  "win",
  "linux",
])("never loads native macOS code or opens settings on %s", async (platform) => {
  mocks.platform = platform;
  expect(await getBackupNotificationPermission()).toBe("unavailable");
  expect(await requestBackupNotificationPermission()).toBe("unavailable");
  await openBackupNotificationSettings();
  expect(mocks.open).not.toHaveBeenCalled();
  expect(mocks.load).not.toHaveBeenCalled();
});

it("doesn't request permission under Electron's development identity", async () => {
  mocks.app.isPackaged = false;
  expect(await getBackupNotificationPermission()).toBe("unavailable");
  expect(await requestBackupNotificationPermission()).toBe("unavailable");
  expect(mocks.load).not.toHaveBeenCalled();
});

it("reads macOS status without a prompt or cached decision", async () => {
  mocks.native
    .mockResolvedValueOnce("notDetermined")
    .mockResolvedValueOnce("authorized")
    .mockResolvedValueOnce("denied");
  expect(await getBackupNotificationPermission()).toBe("notDetermined");
  expect(await getBackupNotificationPermission()).toBe("authorized");
  expect(await getBackupNotificationPermission()).toBe("denied");
  expect(mocks.load).toHaveBeenCalledWith(
    join("/resources", "binaries", "notification-permission.node"),
  );
  expect(mocks.native.mock.calls).toEqual([[false], [false], [false]]);
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  "denied",
  "authorized",
  "unavailable",
])("skips a redundant prompt when %s", async (state) => {
  mocks.native.mockResolvedValue(state);
  expect(await requestBackupNotificationPermission()).toBe(state);
  expect(mocks.native).toHaveBeenCalledExactlyOnceWith(false);
});

it("combines concurrent permission requests into one explicit prompt", async () => {
  mocks.native
    .mockResolvedValueOnce("notDetermined")
    .mockResolvedValueOnce("authorized");
  expect(
    await Promise.all([
      requestBackupNotificationPermission(),
      requestBackupNotificationPermission(),
    ]),
  ).toEqual(["authorized", "authorized"]);
  expect(mocks.native.mock.calls).toEqual([[false], [true]]);
  mocks.native.mockResolvedValueOnce("denied");
  expect(await requestBackupNotificationPermission()).toBe("denied");
});

it("fails closed for missing, stalled, failed or unexpected native responses", async () => {
  mocks.load.mockImplementationOnce(() => {
    throw new Error("/private/path");
  });
  mocks.native
    .mockReturnValueOnce(new Promise(() => {}))
    .mockRejectedValueOnce(new Error("/private/path"))
    .mockResolvedValueOnce("unknown");
  expect(await getBackupNotificationPermission()).toBe("unavailable");
  const pending = getBackupNotificationPermission();
  await vi.advanceTimersByTimeAsync(5000);
  expect(await pending).toBe("unavailable");
  expect(await getBackupNotificationPermission()).toBe("unavailable");
  expect(await getBackupNotificationPermission()).toBe("unavailable");
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  ["21.6.0", "com.apple.preference.notifications"],
  ["22.0.0", "com.apple.Notifications-Settings.extension"],
  ["25.1.0", "com.apple.Notifications-Settings.extension"],
])("targets only BlinkDisk's notification settings on Darwin %s", async (version, pane) => {
  mocks.release.mockReturnValue(version);
  await openBackupNotificationSettings();
  expect(mocks.open).toHaveBeenCalledExactlyOnceWith(
    `x-apple.systempreferences:${pane}?id=com.blinkdisk.app`,
  );
});

it("sanitizes System Settings launch errors", async () => {
  mocks.open.mockRejectedValue(new Error("/private/path"));
  await expect(openBackupNotificationSettings()).rejects.toThrow(
    /^Could not open notification settings$/,
  );
});
