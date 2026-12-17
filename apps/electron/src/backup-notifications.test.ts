import { EventEmitter } from "node:events";
import type { BackupEvent } from "@electron/backup-notifications";

const mocks = vi.hoisted(() => ({
  store: { get: vi.fn(), set: vi.fn() },
  history: {} as Record<string, unknown>,
  platform: "linux",
  permission: vi.fn(),
  isSupported: vi.fn(),
  supported: true,
  show: vi.fn(),
  focus: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@electron/store", () => ({ store: mocks.store }));
vi.mock("@electron/path", () => ({
  get platform() {
    return mocks.platform;
  },
  globalConfigDirectory: () => "/mock",
}));
vi.mock("@electron/notification-permission", () => ({
  getBackupNotificationPermission: mocks.permission,
}));
vi.mock("@electron/window", () => ({ focusWindow: mocks.focus }));
vi.mock("@electron/log", () => ({ log: { warn: mocks.warn } }));
vi.mock("electron-store", () => ({
  default: class {
    get store() {
      return structuredClone(mocks.history);
    }
    set store(value: Record<string, unknown>) {
      mocks.history = structuredClone(value);
    }
  },
}));
vi.mock("electron", () => ({
  Notification: class extends EventEmitter {
    static isSupported = mocks.isSupported;
    constructor(public options: object) {
      super();
    }
    show() {
      mocks.show(this.options, this);
    }
  },
}));

const day = 86_400_000;
const source = "2".repeat(64);
const other = "a".repeat(64);
const failed: BackupEvent = { source, id: "run1", status: "FAILED" };
const partial: BackupEvent = { source, id: "run2", status: "PARTIAL" };
const success: BackupEvent = { source, id: "run3", status: "SUCCESS" };

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  mocks.history = {};
  mocks.platform = "linux";
  mocks.supported = true;
  mocks.isSupported.mockImplementation(() => mocks.supported);
  mocks.store.set.mockImplementation((_key, value) =>
    mocks.store.get.mockReturnValue(value),
  );
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

it("alerts on the first failure, never leaks source data, and focuses the app on click", async () => {
  const {
    enableBackupNotificationClicks,
    handleBackupEvent,
    getBackupNotifications,
  } = await import("@electron/backup-notifications");
  enableBackupNotificationClicks();
  expect(getBackupNotifications()).toEqual({
    failed: true,
    partial: false,
    reminders: true,
  });
  handleBackupEvent(partial);
  vi.runAllTimers();
  expect(mocks.show).not.toHaveBeenCalled();
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  expect(mocks.permission).not.toHaveBeenCalled();
  expect(mocks.show).toHaveBeenCalledExactlyOnceWith(
    {
      title: "A backup failed",
      body: "Open BlinkDisk to see what happened.",
    },
    expect.anything(),
  );
  expect(mocks.focus).not.toHaveBeenCalled();
  mocks.show.mock.calls[0]?.[1].emit("click");
  expect(mocks.focus).toHaveBeenCalledOnce();
  expect(Object.keys(mocks.history)).toEqual([source]);
});

it.each([
  "denied",
  "notDetermined",
  "unavailable",
])("never prompts or consumes a cooldown on macOS with permission %s", async (state) => {
  mocks.platform = "mac";
  mocks.permission
    .mockResolvedValueOnce(state)
    .mockResolvedValueOnce("authorized");
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  await vi.runAllTimersAsync();
  expect(mocks.isSupported).not.toHaveBeenCalled();
  expect(mocks.show).not.toHaveBeenCalled();
  expect(mocks.history).toEqual({});
  handleBackupEvent(failed);
  await vi.runAllTimersAsync();
  expect(mocks.permission).toHaveBeenCalledTimes(2);
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(mocks.history[source]).toMatchObject({ id: failed.id });
});

it("rechecks authorization for each macOS reminder without shifting the cooldown if revoked", async () => {
  mocks.platform = "mac";
  mocks.permission
    .mockResolvedValueOnce("authorized")
    .mockResolvedValueOnce("denied")
    .mockResolvedValueOnce("authorized");
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  await vi.runAllTimersAsync();
  vi.advanceTimersByTime(3 * day);
  handleBackupEvent({ ...failed, id: "revoked" });
  await vi.runAllTimersAsync();
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(mocks.history[source]).toMatchObject({ id: failed.id });
  handleBackupEvent({ ...failed, id: "granted" });
  await vi.runAllTimersAsync();
  expect(mocks.show).toHaveBeenCalledTimes(2);
  expect(mocks.history[source]).toMatchObject({ id: "granted" });
});

it.each([
  "authorized",
  "denied",
])("preserves recoveries and new alerts while awaiting macOS permission (%s)", async (state) => {
  mocks.platform = "mac";
  let resolve!: (state: string) => void;
  mocks.permission
    .mockReturnValueOnce(
      new Promise<string>((done) => {
        resolve = done;
      }),
    )
    .mockResolvedValue("authorized");
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  expect(mocks.permission).toHaveBeenCalledOnce();
  handleBackupEvent(success);
  handleBackupEvent({ ...failed, source: other, id: "other" });
  expect(mocks.history).toEqual({});
  resolve(state);
  await vi.runAllTimersAsync();
  expect(mocks.permission).toHaveBeenCalledTimes(
    state === "authorized" ? 1 : 2,
  );
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(mocks.show.mock.calls[0]?.[0].title).toBe("A backup failed");
  expect(Object.keys(mocks.history)).toEqual([other]);
});

it("checks preferences again when permission arrives", async () => {
  mocks.platform = "mac";
  mocks.permission.mockResolvedValue("authorized");
  const { handleBackupEvent, setBackupNotifications } = await import(
    "@electron/backup-notifications"
  );
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  setBackupNotifications("failed", false);
  await vi.runAllTimersAsync();
  expect(mocks.show).not.toHaveBeenCalled();
  expect(mocks.history).toEqual({});
});

it("defers early clicks until startup finishes and opens the window only once", async () => {
  const { enableBackupNotificationClicks, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  handleBackupEvent(failed);
  vi.runAllTimers();
  mocks.show.mock.calls[0]?.[1].emit("click");
  handleBackupEvent({ ...failed, source: other });
  vi.runAllTimers();
  mocks.show.mock.calls[1]?.[1].emit("click");
  expect(mocks.focus).not.toHaveBeenCalled();
  enableBackupNotificationClicks();
  expect(mocks.focus).toHaveBeenCalledOnce();
});

it("leaves a hidden launch alone when an early notification was not clicked", async () => {
  const { enableBackupNotificationClicks, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  handleBackupEvent(failed);
  vi.runAllTimers();
  enableBackupNotificationClicks();
  expect(mocks.focus).not.toHaveBeenCalled();
  mocks.show.mock.calls[0]?.[1].emit("click");
  expect(mocks.focus).toHaveBeenCalledOnce();
});

it("only reminds on a new failure after three days, then at most once a week, across restarts", async () => {
  const firstFailure = Date.UTC(2026, 0, 1, 9);
  vi.setSystemTime(firstFailure);
  let notifications = await import("@electron/backup-notifications");
  notifications.handleBackupEvent(failed);
  expect(mocks.history).toEqual({});
  vi.advanceTimersByTime(2_000);
  vi.resetModules();
  notifications = await import("@electron/backup-notifications");
  vi.setSystemTime(firstFailure + 3 * day - 1);
  notifications.handleBackupEvent({ ...failed, id: "before" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1);
  notifications.handleBackupEvent(failed);
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  notifications.handleBackupEvent({ ...failed, id: "first-reminder" });
  vi.advanceTimersByTime(2_000);
  expect(mocks.show).toHaveBeenCalledTimes(2);
  vi.setSystemTime(firstFailure + (3 + 7) * day - 1);
  notifications.handleBackupEvent({ ...failed, id: "later" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(1);
  notifications.handleBackupEvent({ ...failed, id: "second-reminder" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(30 * day);
  expect(mocks.show).toHaveBeenCalledTimes(3);
});

it("preserves the first trigger time through a full minute of batching", async () => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent({ ...failed, source: other });
  vi.advanceTimersByTime(2_000);
  const firstFailure = Date.now();
  handleBackupEvent(failed);
  vi.advanceTimersByTime(30_000);
  handleBackupEvent({ ...failed, id: "same-batch" });
  expect(mocks.history[source]).toBeUndefined();
  vi.advanceTimersByTime(30_000);
  expect(mocks.show).toHaveBeenCalledTimes(2);
  vi.setSystemTime(firstFailure + 3 * day);
  handleBackupEvent({ ...failed, id: "next-on-time" });
  vi.advanceTimersByTime(2_000);
  expect(mocks.show).toHaveBeenCalledTimes(3);
});

it.each([
  "SUCCESS",
  "REMOVED",
] as const)("deduplicates until %s with reminders off", async (status) => {
  const { setBackupNotifications, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  setBackupNotifications("reminders", false);
  handleBackupEvent(failed);
  vi.runAllTimers();
  vi.advanceTimersByTime(365 * day);
  handleBackupEvent({ ...failed, id: "later" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  handleBackupEvent({ ...success, status });
  expect(mocks.history).toEqual({});
  handleBackupEvent({ ...failed, id: "new-failure" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledTimes(2);
});

it("deduplicates partial backups but surfaces an escalation to full failure", async () => {
  const { setBackupNotifications, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  setBackupNotifications("partial", true);
  handleBackupEvent(partial);
  vi.runAllTimers();
  expect(mocks.show.mock.calls[0]?.[0].title).toBe(
    "Some files couldn’t be backed up",
  );
  vi.advanceTimersByTime(30 * day);
  handleBackupEvent({ ...partial, id: "repeat" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  handleBackupEvent(failed);
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledTimes(2);
  expect(mocks.show.mock.calls[1]?.[0].title).toBe("A backup failed");
});

it("keeps the original cooldown through partial recoveries and never reminds for a partial", async () => {
  const { setBackupNotifications, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  setBackupNotifications("partial", true);
  handleBackupEvent(failed);
  vi.runAllTimers();
  vi.advanceTimersByTime(day);
  handleBackupEvent(partial);
  vi.advanceTimersByTime(day);
  handleBackupEvent({ ...failed, id: "another" });
  vi.advanceTimersByTime(day);
  handleBackupEvent({ ...partial, id: "partial-recovery" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  handleBackupEvent({ ...failed, id: "full-reminder" });
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledTimes(2);
  expect(mocks.show.mock.calls[1]?.[0].title).toBe("A backup failed");
});

it("batches simultaneous issues, throttles bursts, and drops resolved incidents", async () => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  handleBackupEvent({ ...failed, source: other });
  vi.advanceTimersByTime(2_000);
  expect(mocks.show.mock.calls[0]?.[0].title).toBe(
    "Several backups need attention",
  );
  expect(Object.keys(mocks.history)).toHaveLength(2);
  handleBackupEvent(success);
  handleBackupEvent({ ...failed, id: "retry" });
  vi.advanceTimersByTime(59_999);
  expect(mocks.show).toHaveBeenCalledOnce();
  handleBackupEvent(success);
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(Object.keys(mocks.history)).toEqual([other]);
});

it("respects switching off while a batch is pending and keeps the alert settings independent", async () => {
  const { setBackupNotifications, handleBackupEvent } = await import(
    "@electron/backup-notifications"
  );
  handleBackupEvent(failed);
  setBackupNotifications("failed", false);
  vi.runAllTimers();
  handleBackupEvent({ ...failed, id: "retry" });
  vi.runAllTimers();
  expect(mocks.show).not.toHaveBeenCalled();
  expect(setBackupNotifications("partial", true)).toEqual({
    failed: false,
    partial: true,
    reminders: true,
  });
  handleBackupEvent(partial);
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
});

it.each([
  true,
  false,
])("preserves a queued full failure when a partial event arrives (partial enabled: %s)", async (enabled) => {
  const { handleBackupEvent, setBackupNotifications } = await import(
    "@electron/backup-notifications"
  );
  setBackupNotifications("partial", enabled);
  handleBackupEvent(failed);
  handleBackupEvent(partial);
  vi.advanceTimersByTime(2_000);
  expect(mocks.show).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ title: "A backup failed" }),
    expect.anything(),
  );
  expect(mocks.history[source]).toMatchObject({
    status: "FAILED",
    id: failed.id,
  });
});

it.each([
  "unsupported",
  "throw",
  "failed",
])("retries a transient delivery problem (%s) without waiting for another backup", async (failure) => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  if (failure === "unsupported") mocks.isSupported.mockReturnValueOnce(false);
  if (failure === "throw")
    mocks.show.mockImplementationOnce(() => {
      throw new Error("/private/path");
    });
  const triggeredAt = Date.now();
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  if (failure === "failed")
    mocks.show.mock.calls[0]?.[1].emit("failed", {}, "/private/path");
  mocks.show.mockClear();
  expect(mocks.history).toEqual({});
  vi.advanceTimersByTime(59_999);
  expect(mocks.show).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(mocks.history[source]).toMatchObject({ id: failed.id, triggeredAt });
  handleBackupEvent(failed);
  vi.runAllTimers();
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(JSON.stringify(mocks.warn.mock.calls)).not.toContain("/private/path");
});

it("defers an already queued batch until a minute after a late delivery failure", async () => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  handleBackupEvent({ ...failed, source: other });
  vi.advanceTimersByTime(30_000);
  mocks.show.mock.calls[0]?.[1].emit("failed");
  vi.advanceTimersByTime(59_999);
  expect(mocks.show).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1);
  expect(mocks.show).toHaveBeenCalledTimes(2);
  expect(Object.keys(mocks.history).sort()).toEqual([source, other]);
});

it("cancels retries for recovered, removed or disabled sources", async () => {
  const { handleBackupEvent, setBackupNotifications } = await import(
    "@electron/backup-notifications"
  );
  mocks.supported = false;
  handleBackupEvent(failed);
  handleBackupEvent({ ...failed, source: other });
  vi.advanceTimersByTime(2_000);
  mocks.supported = true;
  handleBackupEvent(success);
  handleBackupEvent({ ...success, source: other, status: "REMOVED" });
  vi.advanceTimersByTime(60_000);
  expect(mocks.show).not.toHaveBeenCalled();
  mocks.supported = false;
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  mocks.supported = true;
  setBackupNotifications("failed", false);
  vi.advanceTimersByTime(60_000);
  expect(mocks.show).not.toHaveBeenCalled();
  expect(mocks.history).toEqual({});
});

it("ignores a delayed failure from an incident that has already recovered", async () => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  handleBackupEvent(failed);
  vi.advanceTimersByTime(2_000);
  handleBackupEvent(success);
  mocks.show.mock.calls[0]?.[1].emit("failed");
  vi.advanceTimersByTime(60_000);
  expect(mocks.show).toHaveBeenCalledOnce();
  expect(mocks.history).toEqual({});
});

it("bounds delivery attempts when the OS remains unsupported", async () => {
  const { handleBackupEvent } = await import("@electron/backup-notifications");
  mocks.supported = false;
  handleBackupEvent(failed);
  vi.advanceTimersByTime(day);
  expect(mocks.isSupported).toHaveBeenCalledTimes(3);
  expect(mocks.history).toEqual({});
  mocks.supported = true;
  handleBackupEvent({ ...failed, id: "another" });
  vi.advanceTimersByTime(2_000);
  expect(mocks.show).toHaveBeenCalledOnce();
});

it("rejects unexpected preference values and masks storage errors", async () => {
  const { setBackupNotifications, getBackupNotifications } = await import(
    "@electron/backup-notifications"
  );
  expect(() => setBackupNotifications("bad-key", true)).toThrow(TypeError);
  expect(() => setBackupNotifications("failed", "false")).toThrow(TypeError);
  expect(mocks.store.set).not.toHaveBeenCalled();
  mocks.store.get.mockImplementationOnce(() => {
    throw new Error("/private/path");
  });
  expect(getBackupNotifications).toThrow(
    /^Could not read notification preferences$/,
  );
  mocks.store.set.mockImplementationOnce(() => {
    throw new Error("/private/path");
  });
  expect(() => setBackupNotifications("failed", false)).toThrow(
    /^Could not save notification preferences$/,
  );
});
