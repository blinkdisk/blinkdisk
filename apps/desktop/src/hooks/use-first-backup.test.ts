import { useFirstBackup } from "@desktop/hooks/use-first-backup";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { setFirstBackup, get, post, capture, invalidateQueries } = vi.hoisted(
  () => ({
    setFirstBackup: vi.fn(),
    get: vi.fn(),
    post: vi.fn(),
    capture: vi.fn(),
    invalidateQueries: vi.fn(),
  }),
);

vi.mock("react", () => ({
  useCallback: (callback: unknown) => callback,
  useMemo: (callback: () => unknown) => callback(),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture }),
}));
vi.mock("@desktop/hooks/state/use-onboarding", () => ({ setFirstBackup }));
vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => ({ get, post }) }));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "local" }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries, cancelQueries: vi.fn() }),
}));

const selected = [
  { path: "/documents", name: "Documents", emoji: "🌻", selected: true },
  { path: "/photos", name: "Photos", selected: true },
];
const status = vi.fn();
const retry = vi.fn();
const set = vi.fn();

describe("first backup startup", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("window", {
      electron: {
        store: { set, get: () => ({ startedAt: "2026-01-01" }) },
        os: { hostName: () => "host", userName: () => "user" },
        vault: { status, retry },
      },
    });
    status.mockResolvedValue({ status: "RUNNING" });
    get.mockResolvedValue({ data: { sources: [] } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("saves inaccessible paths and starts the remaining folders", async () => {
    post.mockRejectedValueOnce(new Error("Cannot read folder"));
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(set).toHaveBeenCalledWith("onboarding.failedPaths", ["/documents"]);
    expect(post).toHaveBeenLastCalledWith(
      "/api/v1/sources/upload",
      {},
      {
        params: { host: "host", userName: "user" },
      },
    );
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["local", "source", "list", "vault"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["local", "source", "health", "vault"],
    });
    expect(capture.mock.calls).toEqual([
      ["onboarding_backup_start", { vaultId: "vault", folders: 1, failed: 1 }],
    ]);
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "STARTED",
      stage: "UPLOAD",
    });
  });

  it("records every missing folder and stops before upload when all additions fail", async () => {
    post.mockRejectedValue(new Error("Cannot read /private/medical-records"));
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(set).toHaveBeenCalledWith("onboarding.failedPaths", [
      "/documents",
      "/photos",
    ]);
    expect(post).toHaveBeenCalledTimes(2);
    expect(capture.mock.calls).toEqual([
      ["onboarding_backup_failed", { vaultId: "vault", reason: "FOLDERS" }],
    ]);
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "ERROR",
      stage: "FOLDERS",
    });
  });

  it("checkpoints folders against the new vault before registration starts", async () => {
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(set).toHaveBeenNthCalledWith(1, "onboarding", {
      startedAt: "2026-01-01",
      vaultId: "vault",
      failedPaths: ["/documents", "/photos"],
    });
    expect(set).toHaveBeenCalledBefore(post);
    expect(set).toHaveBeenLastCalledWith("onboarding.failedPaths", []);
  });

  it("coalesces overlapping starts and ignores repeated or unselected folders", async () => {
    const folders = [
      ...selected,
      ...selected,
      { path: "/unchecked", name: "Unchecked", selected: false },
    ];
    await Promise.all([
      useFirstBackup().startFirstBackup("vault", folders),
      useFirstBackup().startFirstBackup("vault", folders),
    ]);
    expect(post).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(post.mock.calls)).not.toContain("/unchecked");
  });

  it("respects existing policies, active uploads, and unrelated folders on a connected vault", async () => {
    get.mockResolvedValue({
      data: {
        sources: [
          { source: { path: "/documents" }, status: "IDLE" },
          { source: { path: "/photos" }, status: "UPLOADING" },
          { source: { path: "/private" }, status: "IDLE" },
        ],
      },
    });
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(post).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/sources/upload",
      {},
      { params: { host: "host", userName: "user", path: "/documents" } },
    );
  });

  it("retries vault startup only on an explicit retry and releases the previous attempt", async () => {
    vi.useFakeTimers();
    status
      .mockResolvedValueOnce({ status: "FAILED" })
      .mockResolvedValueOnce({ status: "FAILED" });
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(retry).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    const next = useFirstBackup().startFirstBackup("vault", selected, true);
    await vi.advanceTimersByTimeAsync(500);
    await next;
    expect(retry).toHaveBeenCalledExactlyOnceWith("vault");
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "STARTED",
      stage: "UPLOAD",
    });
  });

  it("identifies a failure after the folders were already added", async () => {
    post
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error("Cannot start backup"));
    await useFirstBackup().startFirstBackup("vault", selected);
    expect(set).toHaveBeenCalledWith("onboarding.failedPaths", []);
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["local", "source", "list", "vault"],
    });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["local", "source", "health", "vault"],
    });
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "ERROR",
      stage: "UPLOAD",
    });
  });

  it("allows a slow vault to become ready before starting", async () => {
    vi.useFakeTimers();
    status.mockResolvedValueOnce({ status: "STARTING" });
    const starting = useFirstBackup().startFirstBackup("vault", selected);
    await vi.advanceTimersByTimeAsync(400);
    expect(post).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    await starting;
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "STARTED",
      stage: "UPLOAD",
    });
  });

  it("leaves a timed-out vault retryable without posting any folders", async () => {
    vi.useFakeTimers();
    status.mockResolvedValue({ status: "STARTING" });
    const starting = useFirstBackup().startFirstBackup("vault", selected);
    await vi.advanceTimersByTimeAsync(120_000);
    await starting;
    expect(post).not.toHaveBeenCalled();
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "ERROR",
      stage: "VAULT",
    });
  });

  it("times out even if a single status request never resolves", async () => {
    vi.useFakeTimers();
    status.mockReturnValueOnce(new Promise(() => {}));
    const starting = useFirstBackup().startFirstBackup("vault", selected);
    await vi.advanceTimersByTimeAsync(120_000);
    await starting;
    expect(post).not.toHaveBeenCalled();
    expect(setFirstBackup).toHaveBeenLastCalledWith({
      status: "ERROR",
      stage: "VAULT",
    });
  });
});
