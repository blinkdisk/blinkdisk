import { EventEmitter } from "node:events";
import type { StorageProviderType } from "@blinkdisk/constants/providers";
import {
  getBackupPause,
  initializeBackupPause,
  setBackupPause,
  stopBackupPause,
} from "@electron/backup-pause";
import {
  getVaultPauseMode,
  trackVaultPause,
} from "@electron/vault/backup-pause";
import type { VaultInstance } from "@electron/vault/types";

type Reading = { onBattery: boolean | null; metered: boolean | null };
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  read: vi.fn<() => Promise<Reading>>(),
  dispose: vi.fn(),
  watch: vi.fn(),
  send: vi.fn(),
  post: vi.fn(),
}));
vi.mock("@electron/store", () => ({
  store: { get: mocks.get, set: mocks.set },
}));
vi.mock("@electron/window", () => ({ sendWindow: mocks.send }));
vi.mock("@electron/backup-sensors", () => ({
  readBackupSensors: mocks.read,
  watchBackupSensors: mocks.watch,
}));
vi.mock("@electron/vault/fetch", () => ({ fetchVault: mocks.post }));

const children: EventEmitter[] = [];
const tray = vi.fn();

function track(
  provider: StorageProviderType,
  mode = getVaultPauseMode(provider),
) {
  const child = new EventEmitter();
  children.push(child);
  const vault = {
    id: provider,
    server: { process: child },
  } as unknown as VaultInstance;
  trackVaultPause(vault, provider, mode);
  return child;
}

function refresh() {
  return mocks.watch.mock.lastCall?.[0]() as Promise<void>;
}

function requests() {
  return mocks.post.mock.calls.map(([vault, options]) => [
    vault.id,
    options.data.mode,
  ]);
}

describe("device backup pause", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
    mocks.watch.mockReturnValue(mocks.dispose);
    mocks.read.mockResolvedValue({ onBattery: false, metered: false });
    mocks.post.mockImplementation(async (_, { data }) => data);
  });

  afterEach(() => {
    for (const child of children.splice(0)) child.emit("exit");
    stopBackupPause();
    vi.useRealTimers();
  });

  it("keeps all controls off without polling or posting by default", async () => {
    await initializeBackupPause(tray);
    track("INTERNAL_DRIVE");
    track("CLOUDBLINK");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.post).not.toHaveBeenCalled();
    expect(getBackupPause()).toMatchObject({
      pauseOnBattery: false,
      pauseOnMetered: false,
      until: null,
      error: false,
    });
  });

  it("loads the current state before launching any vault and covers network drives", async () => {
    mocks.get.mockReturnValue({ pauseOnMetered: true, until: Date.now() - 10 });
    mocks.read.mockResolvedValue({ onBattery: null, metered: true });
    await initializeBackupPause(tray);
    for (const provider of [
      "CLOUDBLINK",
      "NETWORK_DRIVE",
      "NETWORK_ATTACHED_STORAGE",
      "RCLONE",
      "SFTP",
    ] as const) {
      expect(getVaultPauseMode(provider)).toBe("scheduled");
    }
    for (const provider of [
      "INTERNAL_DRIVE",
      "EXTERNAL_DRIVE",
      "FILESYSTEM",
    ] as const) {
      expect(getVaultPauseMode(provider)).toBe("off");
    }
    track("INTERNAL_DRIVE");
    track("CLOUDBLINK");
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "CLOUDBLINK" }),
      {
        method: "POST",
        path: "/api/v1/control/backup-pause",
        variant: "main",
        data: { mode: "scheduled", sequence: 1 },
      },
    );
    expect(getBackupPause().until).toBeNull();
  });

  it("never briefly resumes scheduled work when a timed pause expires on battery or metered Wi-Fi", async () => {
    await initializeBackupPause(tray);
    track("EXTERNAL_DRIVE");
    track("CLOUDBLINK");
    mocks.read.mockResolvedValue({ onBattery: true, metered: true });
    await setBackupPause({ pauseOnBattery: true, pauseOnMetered: true });
    const until = Date.now() + 30_000;
    await setBackupPause({ until });
    expect(mocks.set).toHaveBeenLastCalledWith("preferences.backupPause", {
      pauseOnBattery: true,
      pauseOnMetered: true,
      until,
    });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(getBackupPause().until).toBeNull();
    mocks.read.mockResolvedValue({ onBattery: false, metered: true });
    await refresh();
    expect(getVaultPauseMode("CLOUDBLINK")).toBe("scheduled");
    mocks.read.mockResolvedValue({ onBattery: false, metered: false });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests()).toEqual([
      ["EXTERNAL_DRIVE", "scheduled"],
      ["CLOUDBLINK", "scheduled"],
      ["EXTERNAL_DRIVE", "all"],
      ["CLOUDBLINK", "all"],
      ["EXTERNAL_DRIVE", "scheduled"],
      ["CLOUDBLINK", "scheduled"],
      ["EXTERNAL_DRIVE", "off"],
      ["CLOUDBLINK", "off"],
    ]);
    expect(mocks.send).toHaveBeenLastCalledWith(
      "backupPause.change",
      getBackupPause(),
    );
    expect(tray).toHaveBeenCalled();
  });

  it("restores a timed pause and respects wall time on wake even if saving the expiry fails", async () => {
    const until = Date.now() + 3_600_000;
    mocks.get.mockReturnValue({ until });
    await initializeBackupPause(tray);
    track("CLOUDBLINK");
    await vi.advanceTimersByTimeAsync(0);
    vi.setSystemTime(until + 100);
    mocks.set.mockImplementation(() => {
      throw new Error("read only");
    });
    await refresh();
    expect(requests()).toEqual([
      ["CLOUDBLINK", "all"],
      ["CLOUDBLINK", "off"],
    ]);
    expect(getBackupPause().until).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps a manual pause across restarts and clock changes without an expiry timer", async () => {
    await initializeBackupPause(tray);
    await setBackupPause({ until: Date.now() + 60_000 });
    await setBackupPause({ until: "indefinite" });
    expect(vi.getTimerCount()).toBe(0);
    const saved = mocks.set.mock.lastCall?.[1];
    expect(saved).toMatchObject({ until: "indefinite" });
    stopBackupPause();
    mocks.get.mockReturnValue(saved);
    vi.setSystemTime(Date.now() + 7 * 86_400_000);
    await initializeBackupPause(tray);
    expect(getVaultPauseMode("INTERNAL_DRIVE")).toBe("all");
    expect(getVaultPauseMode("CLOUDBLINK")).toBe("all");
    track("INTERNAL_DRIVE");
    track("CLOUDBLINK");
    await refresh();
    expect(getBackupPause().until).toBe("indefinite");
    expect(vi.getTimerCount()).toBe(0);
    await setBackupPause({ until: null });
    expect(mocks.set.mock.lastCall?.[1].until).toBeNull();
    expect(requests()).toEqual([
      ["INTERNAL_DRIVE", "all"],
      ["CLOUDBLINK", "all"],
      ["INTERNAL_DRIVE", "off"],
      ["CLOUDBLINK", "off"],
    ]);
  });

  it("rechecks automatic holds when ending a manual pause without briefly restarting blocked vaults", async () => {
    mocks.get.mockReturnValue({
      until: "indefinite",
      pauseOnBattery: true,
      pauseOnMetered: true,
    });
    await initializeBackupPause(tray);
    track("INTERNAL_DRIVE");
    track("CLOUDBLINK");
    await vi.advanceTimersByTimeAsync(0);
    mocks.read.mockResolvedValue({ onBattery: true, metered: true });
    await setBackupPause({ until: null });
    mocks.read.mockResolvedValue({ onBattery: false, metered: true });
    await refresh();
    expect(requests()).toEqual([
      ["INTERNAL_DRIVE", "all"],
      ["CLOUDBLINK", "all"],
      ["INTERNAL_DRIVE", "scheduled"],
      ["CLOUDBLINK", "scheduled"],
      ["INTERNAL_DRIVE", "off"],
    ]);
  });

  it("reconciles an engine that started during a change and serializes conflicting updates", async () => {
    await initializeBackupPause(tray);
    let acknowledge!: (value: object) => void;
    mocks.post.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          acknowledge = resolve;
        }),
    );
    track("CLOUDBLINK", "scheduled");
    await vi.advanceTimersByTimeAsync(0);
    const pause = setBackupPause({ until: Date.now() + 60_000 });
    expect(requests()).toEqual([["CLOUDBLINK", "off"]]);
    acknowledge({ mode: "off", sequence: 1 });
    await pause;
    expect(requests()).toEqual([
      ["CLOUDBLINK", "off"],
      ["CLOUDBLINK", "all"],
    ]);
  });

  it("supersedes a timed-out pause on resume and requires the new sequence in the response", async () => {
    await initializeBackupPause(tray);
    track("INTERNAL_DRIVE");
    mocks.post.mockRejectedValueOnce(new Error("timeout"));
    const pause = await setBackupPause({ until: Date.now() + 60_000 });
    expect(pause.error).toBe(true);

    mocks.post.mockResolvedValueOnce({ mode: "off", sequence: 1 });
    const resume = await setBackupPause({ until: null });
    expect(resume.error).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(getBackupPause().error).toBe(false);
    expect(mocks.post.mock.calls.map(([, request]) => request.data)).toEqual([
      { mode: "all", sequence: 1 },
      { mode: "off", sequence: 2 },
      { mode: "off", sequence: 3 },
    ]);
  });

  it("retries unknown engine state, reports failures and stops retrying after worker exit", async () => {
    await initializeBackupPause(tray);
    const first = track("INTERNAL_DRIVE");
    const second = track("CLOUDBLINK");
    await vi.advanceTimersByTimeAsync(0);
    mocks.post
      .mockRejectedValueOnce(new Error("unreachable"))
      .mockResolvedValueOnce({ error: "bad response" });
    const state = await setBackupPause({ until: Date.now() + 60_000 });
    expect(state.error).toBe(true);
    first.emit("exit");
    expect(getBackupPause().error).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(getBackupPause().error).toBe(false);
    expect(requests()).toEqual([
      ["INTERNAL_DRIVE", "all"],
      ["CLOUDBLINK", "all"],
      ["CLOUDBLINK", "all"],
    ]);
    mocks.post.mockRejectedValueOnce(new Error("unreachable"));
    await setBackupPause({ until: null });
    expect(getBackupPause().error).toBe(true);
    second.emit("exit");
    expect(getBackupPause().error).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("shows a clear error for a legacy engine without retrying an unsupported endpoint", async () => {
    await initializeBackupPause(tray);
    track("CLOUDBLINK");
    mocks.post.mockRejectedValue(new Error("UNSUPPORTED_VAULT_CONTROL"));
    const result = await setBackupPause({ until: Date.now() + 3_600_000 });
    expect(result.error).toBe(true);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(mocks.post).toHaveBeenCalledOnce();
    expect((await setBackupPause({ until: null })).error).toBe(false);
  });

  it("ignores a stale sensor reading after preferences change and disables polling", async () => {
    await initializeBackupPause(tray);
    let finish!: (value: Reading) => void;
    mocks.read.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = setBackupPause({ pauseOnBattery: true });
    await setBackupPause({ pauseOnBattery: false });
    finish({ onBattery: true, metered: false });
    await pending;
    expect(getVaultPauseMode("CLOUDBLINK")).toBe("off");
    expect(getBackupPause().onBattery).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails open when a system service disappears", async () => {
    await initializeBackupPause(tray);
    mocks.read.mockResolvedValueOnce({ onBattery: true, metered: null });
    await setBackupPause({ pauseOnBattery: true });
    expect(getVaultPauseMode("EXTERNAL_DRIVE")).toBe("scheduled");
    mocks.read.mockRejectedValueOnce(new Error("unavailable"));
    await refresh();
    expect(getVaultPauseMode("EXTERNAL_DRIVE")).toBe("off");
    expect(getBackupPause().onBattery).toBeNull();
  });

  it("rejects malformed or out-of-range IPC requests and does not apply settings it cannot save", async () => {
    await initializeBackupPause(tray);
    for (const patch of [
      null,
      [],
      {},
      { unknown: true },
      { until: Infinity },
      { until: "forever" },
      { pauseOnBattery: 1 },
      { until: Date.now() - 1 },
      { until: Date.now() + 86_400_001 },
    ]) {
      await expect(setBackupPause(patch as never)).rejects.toThrow(
        "Invalid backup pause setting",
      );
    }
    expect(mocks.set).not.toHaveBeenCalled();
    mocks.set.mockImplementation(() => {
      throw new Error("private path");
    });
    await expect(
      setBackupPause({ until: Date.now() + 60_000 }),
    ).rejects.toThrow("Could not save backup pause settings");
    expect(getBackupPause().until).toBeNull();
  });
});
