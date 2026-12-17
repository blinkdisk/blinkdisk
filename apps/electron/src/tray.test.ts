import { createTray, refreshTray } from "@electron/tray";
import type { MenuItemConstructorOptions } from "electron";

const mocks = vi.hoisted(() => ({
  platform: "linux",
  get: vi.fn(),
  set: vi.fn(),
  store: vi.fn(),
  menu: vi.fn<(options: MenuItemConstructorOptions[]) => void>(),
  error: vi.fn(),
}));
vi.mock("@electron/backup-pause", () => ({
  getBackupPause: mocks.get,
  setBackupPause: mocks.set,
}));
vi.mock("@electron/store", () => ({
  store: { get: mocks.store, onDidChange: vi.fn() },
}));
vi.mock("@electron/vault/manage", () => ({ vaults: {} }));
vi.mock("@electron/path", () => ({
  get platform() {
    return mocks.platform;
  },
}));
vi.mock("@electron/window", () => ({ focusWindow: vi.fn() }));
vi.mock("electron", () => ({
  app: { isPackaged: false },
  nativeImage: { createFromPath: vi.fn() },
  dialog: { showErrorBox: mocks.error },
  Menu: { buildFromTemplate: mocks.menu },
  Tray: class {
    on = vi.fn();
    isDestroyed = () => false;
    setToolTip = vi.fn();
    setContextMenu = vi.fn();
  },
}));

function menu() {
  return mocks.menu.mock.lastCall?.[0] ?? [];
}

function durations() {
  const options = menu().find((item) => item.label === "Pause all backups");
  if (!Array.isArray(options?.submenu))
    throw new Error("Missing pause submenu");
  return options.submenu;
}

async function click(label: string, items = menu()) {
  const action = items.find((item) => item.label === label);
  expect(action?.click).toBeDefined();
  await (action?.click as () => Promise<void>)();
}

describe("tray backup pause", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    mocks.platform = "linux";
    mocks.get.mockReturnValue({ until: null });
    mocks.set.mockResolvedValue({ error: false });
    mocks.store.mockImplementation((key) => key === "onboarding.completedAt");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    "linux",
    "mac",
    "win",
  ])("offers every duration in a single native submenu on %s", (platform) => {
    mocks.platform = platform;
    createTray();
    expect(menu().map((item) => item.label)).toEqual([
      "Open",
      "Pause all backups",
      "Quit",
    ]);
    expect(durations().map((item) => item.label ?? item.type)).toEqual([
      "For 15 minutes",
      "For 1 hour",
      "For 4 hours",
      "separator",
      "Until I resume",
    ]);
  });

  it.each([
    ["For 15 minutes", 15],
    ["For 1 hour", 60],
    ["For 4 hours", 240],
  ] as const)("starts %s at click time and resumes without clearing other holds", async (label, minutes) => {
    createTray();
    vi.advanceTimersByTime(65_000);
    const until = Date.now() + minutes * 60_000;
    await click(label, durations());
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith({ until });
    mocks.get.mockReturnValue({ until, metered: true });
    refreshTray();
    await click("End timed pause");
    expect(mocks.set).toHaveBeenLastCalledWith({ until: null });
  });

  it("offers an indefinite pause and the correct resume action with or without automatic holds", async () => {
    createTray();
    await click("Until I resume", durations());
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith({ until: "indefinite" });
    mocks.get.mockReturnValue({ until: "indefinite" });
    refreshTray();
    expect(menu().map((item) => item.label)).toEqual([
      "Open",
      "Backups paused until you resume",
      "Resume backups",
      "Quit",
    ]);
    mocks.get.mockReturnValue({ until: "indefinite", onBattery: true });
    refreshTray();
    await click("End manual pause");
    expect(mocks.set).toHaveBeenLastCalledWith({ until: null });
  });

  it("keeps all manual durations available during a scheduled hold", async () => {
    mocks.get.mockReturnValue({ until: null, onBattery: true });
    createTray();
    expect(menu().map((item) => item.label)).toEqual([
      "Open",
      "Scheduled backups paused on battery",
      "Pause all backups",
      "Quit",
    ]);
    await click("For 4 hours", durations());
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith({
      until: Date.now() + 4 * 3_600_000,
    });
  });

  it("does not interrupt onboarding but allows ending an existing pause", async () => {
    mocks.store.mockImplementation((key) => key === "onboarding.startedAt");
    createTray();
    expect(menu().map((item) => item.label)).toEqual(["Open", "Quit"]);
    mocks.get.mockReturnValue({ until: Date.now() + 10_000 });
    refreshTray();
    await click("Resume backups");
    expect(mocks.set).toHaveBeenCalledExactlyOnceWith({ until: null });
  });

  it("shows a private error when a tray change fails", async () => {
    createTray();
    mocks.set.mockRejectedValue(new Error("/some/private/path"));
    await click("For 1 hour", durations());
    expect(mocks.error).toHaveBeenCalledOnce();
    expect(JSON.stringify(mocks.error.mock.calls)).not.toContain("private");
  });
});
