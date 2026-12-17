const mocks = vi.hoisted(() => ({
  app: { isPackaged: true },
  installOnQuit: true,
  on: vi.fn<(name: string, handler: (payload: unknown) => void) => void>(),
  checkForUpdates: vi.fn(),
  quitAndInstall: vi.fn(),
  sendWindow: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("electron", () => ({ app: mocks.app }));
vi.mock("electron-updater", () => ({
  default: {
    autoUpdater: {
      get autoInstallOnAppQuit() {
        return mocks.installOnQuit;
      },
      set autoInstallOnAppQuit(enabled: boolean) {
        mocks.installOnQuit = enabled;
      },
      on: mocks.on,
      checkForUpdates: mocks.checkForUpdates,
      quitAndInstall: mocks.quitAndInstall,
    },
  },
}));
vi.mock("@electron/log", () => ({
  log: { info: vi.fn(), error: mocks.logError },
}));
vi.mock("@electron/window", () => ({ sendWindow: mocks.sendWindow }));

const hour = 60 * 60 * 1000;
const originalPlatform = process.platform;
const release = { version: "1.2.3" };
const newer = { version: "1.3.0" };
const progress = {
  percent: 40,
  transferred: 4_000,
  total: 10_000,
  bytesPerSecond: 100,
  delta: 100,
};
const ready = { available: true, ...release, phase: "ready" };
const failed = { available: true, ...release, phase: "error" };
const downloading = {
  available: true,
  ...release,
  phase: "downloading",
  progress: null,
};

function emit(name: string, payload: unknown) {
  const handler = mocks.on.mock.calls.find(([event]) => event === name)?.[1];
  if (!handler) throw new Error(`Missing update listener for ${name}`);
  handler(payload);
}

function completeDownload() {
  emit("update-available", release);
  emit("update-downloaded", { ...release, downloadedFile: "/private/path" });
}

function platform(value: string) {
  Object.defineProperty(process, "platform", { configurable: true, value });
}

describe("desktop updater", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();
    platform("linux");
    mocks.app.isPackaged = true;
    mocks.installOnQuit = true;
    mocks.checkForUpdates.mockResolvedValue(null);
    mocks.sendWindow.mockReturnValue(false);
  });

  afterEach(() => {
    platform(originalPlatform);
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("keeps development builds out of update checks and installs", async () => {
    mocks.app.isPackaged = false;
    const updater = await import("@electron/updater");
    await vi.advanceTimersByTimeAsync(hour);
    completeDownload();
    expect(() => updater.installUpdate(release.version)).toThrow();
    emit("error", new Error("Offline"));
    expect(() => updater.retryUpdate(release.version)).toThrow();
    expect(mocks.checkForUpdates).not.toHaveBeenCalled();
    expect(mocks.quitAndInstall).not.toHaveBeenCalled();
  });

  it("handles check errors once without inventing an available update", async () => {
    const error = new Error("Offline");
    mocks.checkForUpdates.mockImplementationOnce(async () => {
      emit("error", error);
      throw error;
    });
    const { getUpdateStatus } = await import("@electron/updater");
    expect(getUpdateStatus()).toEqual({ available: false });
    expect(mocks.logError).toHaveBeenCalledTimes(1);
    expect(mocks.sendWindow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(hour);
    expect(mocks.checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it("recovers from a rejected download and keeps only the current release and progress", async () => {
    mocks.checkForUpdates.mockImplementationOnce(async () => {
      emit("update-available", release);
      emit("download-progress", progress);
      return { downloadPromise: Promise.reject(new Error("Connection lost")) };
    });
    const { getUpdateStatus, retryUpdate, installUpdate } = await import(
      "@electron/updater"
    );
    expect(getUpdateStatus()).toEqual(failed);
    expect(mocks.sendWindow).toHaveBeenCalledWith("update.available", {
      ...downloading,
      progress,
    });
    expect(() => installUpdate(release.version)).toThrow();
    expect(() => retryUpdate(newer.version)).toThrow();
    emit("update-downloaded", release);
    expect(getUpdateStatus()).toEqual(failed);

    mocks.checkForUpdates.mockImplementationOnce(async () => {
      await Promise.resolve();
      emit("update-available", release);
      return { downloadPromise: Promise.resolve([]) };
    });
    retryUpdate(release.version);
    expect(getUpdateStatus()).toEqual({ ...failed, phase: "checking" });
    expect(() => retryUpdate(release.version)).toThrow();
    await vi.advanceTimersByTimeAsync(0);
    expect(getUpdateStatus()).toEqual(downloading);
    emit("download-progress", progress);
    emit("update-downloaded", { ...release, downloadedFile: "/private/path" });
    expect(getUpdateStatus()).toEqual(ready);
    expect(mocks.sendWindow).toHaveBeenLastCalledWith(
      "update.available",
      ready,
    );
    expect(mocks.checkForUpdates).toHaveBeenCalledTimes(2);
    expect(mocks.quitAndInstall).not.toHaveBeenCalled();
  });

  it("keeps the hourly check from overlapping a download and handles cancellation", async () => {
    let cancel!: (error: Error) => void;
    mocks.checkForUpdates.mockImplementationOnce(async () => {
      emit("update-available", release);
      return {
        downloadPromise: new Promise((_, reject) => {
          cancel = reject;
        }),
      };
    });
    const { getUpdateStatus } = await import("@electron/updater");
    await vi.advanceTimersByTimeAsync(hour);
    expect(mocks.checkForUpdates).toHaveBeenCalledTimes(1);
    emit("update-cancelled", release);
    cancel(new Error("Cancelled"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getUpdateStatus()).toEqual({ available: false });
    expect(mocks.logError).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(hour);
    expect(mocks.checkForUpdates).toHaveBeenCalledTimes(2);
  });

  it("drops stale completion, cancellation and progress events when releases change", async () => {
    const { getUpdateStatus, installUpdate } = await import(
      "@electron/updater"
    );
    completeDownload();
    emit("download-progress", progress);
    expect(getUpdateStatus()).toEqual(ready);
    emit("update-available", newer);
    emit("update-downloaded", release);
    emit("update-cancelled", release);
    expect(getUpdateStatus()).toEqual({ ...downloading, ...newer });
    expect(() => installUpdate(release.version)).toThrow();
    expect(() => installUpdate(newer.version)).toThrow();
    emit("update-not-available", newer);
    emit("update-downloaded", newer);
    expect(getUpdateStatus()).toEqual({ available: false });
    expect(() => installUpdate(newer.version)).toThrow();
    expect(mocks.quitAndInstall).not.toHaveBeenCalled();
  });

  it("preserves a complete download if a later check fails", async () => {
    const { getUpdateStatus } = await import("@electron/updater");
    completeDownload();
    mocks.checkForUpdates.mockRejectedValueOnce(new Error("Network timeout"));
    await vi.advanceTimersByTimeAsync(hour);
    expect(getUpdateStatus()).toEqual(ready);
    expect(mocks.installOnQuit).toBe(true);
    expect(mocks.logError).toHaveBeenCalledTimes(1);
  });

  it.each([
    "linux",
    "win32",
  ])("disarms a withdrawn package on %s until a matching download completes", async (os) => {
    platform(os);
    const { getUpdateStatus, installUpdate } = await import(
      "@electron/updater"
    );
    completeDownload();
    expect(mocks.installOnQuit).toBe(true);
    mocks.checkForUpdates.mockImplementationOnce(async () => {
      emit("update-not-available", { version: "1.0.0" });
      return { isUpdateAvailable: false };
    });
    await vi.advanceTimersByTimeAsync(hour);
    expect(getUpdateStatus()).toEqual({ available: false });
    expect(mocks.installOnQuit).toBe(false);
    expect(() => installUpdate(release.version)).toThrow();
    emit("update-downloaded", release);
    emit("update-available", newer);
    emit("update-downloaded", release);
    expect(mocks.installOnQuit).toBe(false);
    emit("update-downloaded", newer);
    expect(mocks.installOnQuit).toBe(true);
    expect(getUpdateStatus()).toEqual({ ...ready, ...newer });
    expect(mocks.quitAndInstall).not.toHaveBeenCalled();
  });

  it("keeps a superseded installer disarmed if its replacement fails", async () => {
    const { getUpdateStatus } = await import("@electron/updater");
    completeDownload();
    emit("update-available", newer);
    expect(mocks.installOnQuit).toBe(false);
    emit("error", new Error("Download failed"));
    emit("update-not-available", release);
    expect(getUpdateStatus()).toEqual({ available: false });
    expect(mocks.installOnQuit).toBe(false);
    completeDownload();
    expect(mocks.installOnQuit).toBe(true);
  });

  it.each([
    "linux",
    "win32",
    "darwin",
  ])("respects disabled automatic installation on %s", async (os) => {
    platform(os);
    mocks.installOnQuit = false;
    const { getUpdateStatus } = await import("@electron/updater");
    completeDownload();
    emit("update-not-available", release);
    expect(getUpdateStatus()).toEqual({ available: false });
    completeDownload();
    expect(getUpdateStatus()).toEqual(ready);
    expect(mocks.installOnQuit).toBe(false);
  });

  it("keeps the release already queued by native macOS visible", async () => {
    platform("darwin");
    const { getUpdateStatus, installUpdate } = await import(
      "@electron/updater"
    );
    completeDownload();
    emit("update-not-available", release);
    expect(mocks.installOnQuit).toBe(true);
    expect(getUpdateStatus()).toEqual(ready);
    emit("update-available", newer);
    emit("update-cancelled", newer);
    expect(getUpdateStatus()).toEqual(ready);
    expect(() => installUpdate(newer.version)).toThrow();
    installUpdate(release.version);
    expect(mocks.quitAndInstall).toHaveBeenCalledOnce();
  });

  it.each([
    true,
    false,
  ])("distinguishes an installer error (%s) from a concurrent failed background check", async (installerFails) => {
    const { getUpdateStatus, installUpdate } = await import(
      "@electron/updater"
    );
    completeDownload();
    let rejectCheck!: (error: Error) => void;
    mocks.checkForUpdates.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectCheck = reject;
        }),
    );
    await vi.advanceTimersByTimeAsync(hour);
    installUpdate(release.version);
    const checkError = new Error("Network timeout");
    const installerError = new Error("Installer unavailable");
    if (installerFails) emit("error", installerError);
    emit("error", checkError);
    rejectCheck(checkError);
    await vi.advanceTimersByTimeAsync(1);
    expect(getUpdateStatus()).toEqual({
      ...ready,
      phase: installerFails ? "error" : "installing",
    });
    expect(mocks.logError).toHaveBeenCalledWith(
      "Failed to check for updates",
      checkError,
    );
    if (installerFails) {
      expect(mocks.logError).toHaveBeenCalledWith(
        "Failed to update",
        installerError,
      );
    }
    expect(mocks.logError).toHaveBeenCalledTimes(installerFails ? 2 : 1);
    expect(mocks.quitAndInstall).toHaveBeenCalledOnce();
  });

  it("handles repeat failures, then clears a withdrawn release on retry", async () => {
    const { getUpdateStatus, retryUpdate } = await import("@electron/updater");
    emit("update-available", release);
    emit("error", new Error("Download failed"));
    mocks.checkForUpdates.mockRejectedValueOnce(new Error("Network timeout"));
    retryUpdate(release.version);
    await vi.advanceTimersByTimeAsync(0);
    expect(getUpdateStatus()).toEqual(failed);
    mocks.checkForUpdates.mockImplementationOnce(async () => {
      emit("update-not-available", release);
      return { isUpdateAvailable: false };
    });
    retryUpdate(release.version);
    await vi.advanceTimersByTimeAsync(0);
    expect(getUpdateStatus()).toEqual({ available: false });
  });

  it("installs the confirmed, downloaded release once and skips checks during restart", async () => {
    const { getUpdateStatus, installUpdate } = await import(
      "@electron/updater"
    );
    expect(() => installUpdate(release.version)).toThrow();
    completeDownload();
    expect(() => installUpdate(newer.version)).toThrow();
    installUpdate(release.version);
    expect(getUpdateStatus()).toEqual({ ...ready, phase: "installing" });
    expect(() => installUpdate(release.version)).toThrow();
    await vi.advanceTimersByTimeAsync(hour);
    expect(mocks.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(mocks.checkForUpdates).toHaveBeenCalledTimes(1);
  });

  it.each([
    "throw",
    "emit",
  ])("allows recovery if the installer fails via %s", async (mode) => {
    const { getUpdateStatus, installUpdate, retryUpdate } = await import(
      "@electron/updater"
    );
    completeDownload();
    const error = new Error("/private/path");
    mocks.quitAndInstall.mockImplementationOnce(() => {
      if (mode === "throw") throw error;
      emit("error", error);
    });
    if (mode === "throw") {
      expect(() => installUpdate(release.version)).toThrow(
        "Could not start the update",
      );
    } else installUpdate(release.version);
    expect(getUpdateStatus()).toEqual(failed);
    expect(() => installUpdate(release.version)).toThrow();
    expect(() => retryUpdate(release.version)).not.toThrow();
    expect(mocks.quitAndInstall).toHaveBeenCalledTimes(1);
  });
});
