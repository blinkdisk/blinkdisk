import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getStartAtLogin,
  initializeStartup,
  setStartAtLogin,
} from "@electron/startup";

const mocks = vi.hoisted(() => ({
  platform: "linux",
  app: {
    isPackaged: true,
    getPath: vi.fn(),
    getLoginItemSettings: vi.fn(),
    setLoginItemSettings: vi.fn(),
  },
  store: { size: 0, get: vi.fn(), set: vi.fn() },
  warn: vi.fn(),
  agent: { isEnabled: vi.fn(), enable: vi.fn(), disable: vi.fn() },
}));

vi.mock("electron", () => ({ app: mocks.app }));
vi.mock("@electron/path", () => ({
  get platform() {
    return mocks.platform;
  },
}));
vi.mock("@electron/store", () => ({ store: mocks.store }));
vi.mock("@electron/log", () => ({ log: { warn: mocks.warn } }));
vi.mock("auto-launch", () => ({
  default: class {
    isEnabled = mocks.agent.isEnabled;
    enable = mocks.agent.enable;
    disable = mocks.agent.disable;
  },
}));

let directory: string;
beforeEach(async () => {
  vi.resetAllMocks();
  vi.stubEnv("APPIMAGE", undefined);
  mocks.app.isPackaged = true;
  mocks.store.size = 0;
  mocks.platform = "linux";
  directory = await mkdtemp(join(tmpdir(), "blinkdisk-startup-"));
  mocks.app.getPath.mockReturnValue(directory);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

it("enables hidden startup for fresh installs and leaves an opt-out alone on subsequent launches", async () => {
  const file = join(directory, "autostart", "blinkdisk.desktop");
  expect(await getStartAtLogin()).toBe(false);
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(true);
  expect(await readFile(file, "utf8")).toContain('" --hidden');
  expect(await setStartAtLogin(false)).toBe(false);
  mocks.store.size = 1;
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(false);
  expect(await setStartAtLogin(true)).toBe(true);
});

it.each([
  "Hidden=true",
  "X-GNOME-Autostart-enabled=false",
])("respects %s in an existing Linux installation", async (flag) => {
  const original = `[Desktop Entry]\nExec=/usr/bin/blinkdisk --hidden\n${flag}\n`;
  await mkdir(join(directory, "autostart"));
  const file = join(directory, "autostart", "blinkdisk.desktop");
  await writeFile(file, original);
  mocks.store.size = 2;
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(false);
  expect(await readFile(file, "utf8")).toBe(original);
});

it("quotes persistent AppImage paths and escapes desktop field codes", async () => {
  vi.stubEnv("APPIMAGE", "/opt/Backup Tools/BlinkDisk 100%.AppImage");
  await setStartAtLogin(true);
  const entry = await readFile(
    join(directory, "autostart", "blinkdisk.desktop"),
    "utf8",
  );
  expect(entry).toContain(
    'Exec="/opt/Backup Tools/BlinkDisk 100%%.AppImage" --hidden',
  );
});

it.each([
  "=",
  "\n",
  "\r",
])("rejects %j in a Linux startup executable before creating an entry", async (character) => {
  vi.stubEnv("APPIMAGE", `/opt/BlinkDisk${character}beta.AppImage`);
  await expect(setStartAtLogin(true)).rejects.toThrow(
    /^Could not change the startup setting$/,
  );
  expect(await getStartAtLogin()).toBe(false);
  await expect(
    readFile(join(directory, "autostart", "blinkdisk.desktop")),
  ).rejects.toMatchObject({ code: "ENOENT" });
});

it("does not register an executable in development, even after toggling", async () => {
  mocks.app.isPackaged = false;
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(true);
  mocks.store.set.mockImplementation((_key, value) =>
    mocks.store.get.mockReturnValue(value),
  );
  expect(await setStartAtLogin(false)).toBe(false);
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(false);
  expect(await setStartAtLogin(true)).toBe(true);
  expect(mocks.app.getPath).not.toHaveBeenCalled();
  expect(mocks.app.setLoginItemSettings).not.toHaveBeenCalled();
  expect(mocks.agent.enable).not.toHaveBeenCalled();
});

it("uses the existing Windows startup name, hidden flag and Task Manager state", async () => {
  mocks.platform = "win";
  mocks.store.size = 1;
  mocks.app.getLoginItemSettings.mockReturnValue({
    openAtLogin: true,
    executableWillLaunchAtLogin: false,
  });
  await initializeStartup();
  expect(await getStartAtLogin()).toBe(false);
  expect(mocks.app.setLoginItemSettings).not.toHaveBeenCalled();
  mocks.app.getLoginItemSettings.mockReturnValue({
    executableWillLaunchAtLogin: true,
  });
  await setStartAtLogin(true);
  expect(mocks.app.setLoginItemSettings).toHaveBeenCalledWith({
    name: "BlinkDisk",
    args: ["--hidden"],
    openAtLogin: true,
    enabled: true,
  });
  mocks.app.getLoginItemSettings.mockReturnValue({
    executableWillLaunchAtLogin: false,
  });
  await setStartAtLogin(false);
  expect(mocks.app.setLoginItemSettings).toHaveBeenLastCalledWith({
    name: "BlinkDisk",
    args: ["--hidden"],
    openAtLogin: false,
  });
});

it("checks the result of changing a macOS launch agent and rejects non-boolean IPC input", async () => {
  mocks.platform = "mac";
  await expect(setStartAtLogin("false")).rejects.toThrow("Expected a boolean");
  expect(mocks.agent.disable).not.toHaveBeenCalled();
  mocks.agent.isEnabled.mockResolvedValue(true);
  await expect(setStartAtLogin(false)).rejects.toThrow("Could not change");
  expect(mocks.agent.disable).toHaveBeenCalledOnce();
  mocks.agent.isEnabled.mockResolvedValue(false);
  expect(await setStartAtLogin(false)).toBe(false);
});

it("does not block the rest of startup or leak private paths if registration fails", async () => {
  mocks.platform = "mac";
  mocks.agent.enable.mockRejectedValue(new Error("/private/path"));
  mocks.agent.isEnabled.mockRejectedValue(new Error("/private/path"));
  await expect(initializeStartup()).resolves.toBeUndefined();
  expect(mocks.warn).toHaveBeenCalledOnce();
  expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain("/private/path");
  await expect(getStartAtLogin()).rejects.toThrow(
    /^Could not read the startup setting$/,
  );
  await expect(setStartAtLogin(true)).rejects.toThrow(
    /^Could not change the startup setting$/,
  );
});
