import type { UpdateStatus } from "@blinkdisk/electron/updater";
import {
  setUpdateStatus,
  useUpdateDialog,
} from "@desktop/hooks/state/use-update-dialog";
import { useUpdateListener } from "@desktop/hooks/use-update-listener";

const mocks = vi.hoisted(() => ({
  cleanup: [] as (() => void)[],
  get: vi.fn(),
  set: vi.fn(),
  status: vi.fn(),
  change: vi.fn<(listen: (status: UpdateStatus) => void) => () => void>(),
  unsubscribe: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useCallback: (callback: unknown) => callback,
  useEffect: (run: () => undefined | (() => void)) => {
    const cleanup = run();
    if (cleanup) mocks.cleanup.push(cleanup);
  },
}));
vi.mock("@tanstack/react-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-store")>()),
  useStore: (store: { state: unknown }) => store.state,
}));

const downloading = {
  available: true,
  version: "v1.2.3",
  phase: "downloading",
  progress: null,
} as const;
const ready = {
  available: true,
  version: downloading.version,
  phase: "ready",
} as const;
const newer = { ...downloading, version: "v1.3.0" };
const hidden = { available: false } as const;

function unmount() {
  for (const cleanup of mocks.cleanup.splice(0)) cleanup();
}

function push(status: UpdateStatus) {
  const receive = mocks.change.mock.calls.at(-1)?.[0];
  if (!receive) throw new Error("Missing update listener");
  receive(status);
}

describe("update reminders", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("window", {
      electron: {
        store: { get: mocks.get, set: mocks.set },
        update: { status: mocks.status, change: mocks.change },
      },
    });
    mocks.change.mockReturnValue(mocks.unsubscribe);
    mocks.status.mockResolvedValue(hidden);
    mocks.set.mockResolvedValue(undefined);
    setUpdateStatus(hidden);
  });

  afterEach(() => {
    unmount();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("restores a dismissed update silently and keeps a manual reopen through progress and completion", async () => {
    mocks.get.mockReturnValue(ready.version);
    mocks.status.mockResolvedValue(downloading);
    useUpdateListener();
    await Promise.resolve();
    expect(useUpdateDialog()).toMatchObject({
      isOpen: false,
      status: downloading,
    });
    useUpdateDialog().setIsOpen(true);
    push(downloading);
    push(ready);
    expect(useUpdateDialog()).toMatchObject({ isOpen: true, status: ready });
    unmount();
    mocks.status.mockResolvedValue(ready);
    useUpdateListener();
    await Promise.resolve();
    expect(useUpdateDialog().isOpen).toBe(true);
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("dismisses a version through retries, then opens the next release", async () => {
    setUpdateStatus(downloading);
    expect(useUpdateDialog().isOpen).toBe(true);
    await useUpdateDialog().dismiss(downloading.version);
    expect(mocks.set).toHaveBeenCalledWith(
      "dismissedUpdateVersion",
      downloading.version,
    );
    for (const phase of ["error", "checking", "ready"] as const) {
      setUpdateStatus({ ...ready, phase });
      expect(useUpdateDialog().isOpen).toBe(false);
    }
    expect(mocks.get).toHaveBeenCalledTimes(1);
    setUpdateStatus(newer);
    expect(useUpdateDialog().isOpen).toBe(true);
  });

  it("does not apply pending or stale dismissals to a newer release", async () => {
    setUpdateStatus(ready);
    const saving = useUpdateDialog().dismiss(ready.version);
    setUpdateStatus(newer);
    await saving;
    await useUpdateDialog().dismiss(ready.version);
    expect(mocks.set).toHaveBeenCalledTimes(1);
    expect(useUpdateDialog()).toMatchObject({ isOpen: true, status: newer });
  });

  it("allows another dismissal attempt if saving the preference fails", async () => {
    mocks.set.mockRejectedValueOnce(new Error("Disk full"));
    setUpdateStatus(ready);
    await expect(useUpdateDialog().dismiss(ready.version)).rejects.toThrow(
      "Disk full",
    );
    expect(useUpdateDialog().isOpen).toBe(true);
    await useUpdateDialog().dismiss(ready.version);
    expect(useUpdateDialog().isOpen).toBe(false);
  });

  it("keeps the release accessible when reading the preference fails", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.get.mockImplementationOnce(() => {
      throw new Error("Unavailable");
    });
    setUpdateStatus(ready);
    expect(error).toHaveBeenCalledOnce();
    expect(useUpdateDialog()).toMatchObject({ status: ready, isOpen: true });
    setUpdateStatus(hidden);
    useUpdateDialog().setIsOpen(true);
    expect(useUpdateDialog().isOpen).toBe(false);
  });

  it("prefers an update pushed during startup over the older IPC snapshot", async () => {
    mocks.status.mockResolvedValue(downloading);
    useUpdateListener();
    push(ready);
    await Promise.resolve();
    expect(useUpdateDialog().status).toEqual(ready);
    push(hidden);
    expect(useUpdateDialog()).toMatchObject({ status: hidden, isOpen: false });
  });

  it("ignores a snapshot and queued events from a disposed listener", async () => {
    mocks.status.mockResolvedValue(ready);
    useUpdateListener();
    unmount();
    push(newer);
    await Promise.resolve();
    expect(mocks.unsubscribe).toHaveBeenCalledOnce();
    expect(useUpdateDialog().status).toEqual(hidden);
  });

  it("continues receiving events after a failed startup request", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.status.mockRejectedValueOnce(new Error("IPC unavailable"));
    useUpdateListener();
    await Promise.resolve();
    expect(error).toHaveBeenCalledOnce();
    push(ready);
    expect(useUpdateDialog()).toMatchObject({ status: ready, isOpen: true });
  });
});
