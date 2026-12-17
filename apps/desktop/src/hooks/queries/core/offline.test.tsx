import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { useCancelBackup } from "@desktop/hooks/mutations/core/use-cancel-backup";
import { useStartBackup } from "@desktop/hooks/mutations/core/use-start-backup";
import { usePolicy } from "@desktop/hooks/queries/core/use-policy";
import { usePolicyTree } from "@desktop/hooks/queries/core/use-policy-tree";
import { useSourceList } from "@desktop/hooks/queries/core/use-source-list";
import { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { convertPolicyToCore, emptyPolicy } from "@desktop/lib/policy";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const core = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => core }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local", vaultId: "drive" }),
}));
vi.mock("posthog-js/react", () => ({ usePostHog: () => undefined }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));

const params = { host: "laptop", userName: "alex", path: "/documents" };

function useLocalBackup() {
  const profile = { deviceName: "laptop", userName: "alex" };
  return {
    status: useVaultStatus(),
    health: useBackupHealth([{ id: "drive" } as ZVaultType]),
    sources: useSourceList({ profile }),
    tree: usePolicyTree(),
    draft: usePolicy({
      kind: "DRAFT_SOURCE",
      hostName: profile.deviceName,
      userName: profile.userName,
      path: params.path,
    }),
    start: useStartBackup({ profile }),
    cancel: useCancelBackup(),
  };
}

describe("local backups without an internet connection", () => {
  let client: QueryClient;
  let backup: ReturnType<typeof useLocalBackup>;
  const originallyOnline = onlineManager.isOnline();

  beforeEach(() => {
    onlineManager.setOnline(false);
    vi.stubGlobal("window", {
      electron: { vault: { status: async () => ({ status: "RUNNING" }) } },
    });
    vi.clearAllMocks();
    core.get.mockResolvedValue({ data: { sources: [] } });
    client = new QueryClient();
    function Probe() {
      backup = useLocalBackup();
      return null;
    }

    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });

  afterEach(() => {
    client.clear();
    onlineManager.setOnline(originallyOnline);
    vi.unstubAllGlobals();
  });

  it("can read the vault status, Home health and sources offline", async () => {
    expect((await backup.status.refetch()).data?.status).toBe("RUNNING");
    const health = await backup.health.queries[0]?.refetch();
    expect(health?.data?.isUnavailable).toBe(false);
    expect((await backup.sources.refetch()).data).toEqual([]);
    expect(core.get).toHaveBeenCalledTimes(2);
  });

  it("requests drafts only for the policy tree and never treats them as sources", async () => {
    const draft = { target: params, draft: true };
    core.get.mockResolvedValueOnce({ data: { policies: [draft] } });
    expect((await backup.tree.refetch()).data).toEqual([draft]);
    expect(core.get).toHaveBeenCalledWith("/api/v1/policies", {
      params: { includeDrafts: true },
    });

    core.get.mockResolvedValueOnce({ data: { sources: [], drafts: [params] } });
    expect((await backup.sources.refetch()).data).toEqual([]);
    expect(core.get).toHaveBeenLastCalledWith("/api/v1/sources", {
      params: { host: params.host, userName: params.userName },
    });
  });

  it("previews a draft using its real profile and inherited pause", async () => {
    const policy = convertPolicyToCore({ ...emptyPolicy, name: "Documents" });
    const profile = { host: params.host, userName: params.userName };
    core.get.mockResolvedValueOnce({ data: policy });
    core.post.mockResolvedValueOnce({
      data: {
        defined: policy,
        effective: { ...policy, paused: true },
        definition: { paused: profile },
      },
    });
    expect((await backup.draft.refetch()).data).toMatchObject({
      target: { kind: "DRAFT_SOURCE" },
      defined: { name: "Documents" },
      pauseOrigin: { kind: "USER", hostName: "laptop", userName: "alex" },
    });
    expect(core.get).toHaveBeenCalledExactlyOnceWith("/api/v1/policy/draft", {
      params,
    });
    expect(core.post).toHaveBeenCalledExactlyOnceWith(
      "/api/v1/policy/resolve",
      { updates: policy, numUpcomingSnapshotTimes: 0 },
      { params },
    );
  });

  it("does not substitute a normal policy for a missing draft", async () => {
    core.get.mockRejectedValueOnce({ code: "NOT_FOUND" });
    expect((await backup.draft.refetch()).data).toBeNull();
    expect(core.get).toHaveBeenCalledTimes(1);
    expect(core.post).not.toHaveBeenCalled();
  });

  it("sends start and cancel requests directly to the local engine", async () => {
    await backup.start.mutateAsync({ path: "/documents" });
    await backup.cancel.mutateAsync({ taskId: "task" });

    expect(core.post.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/sources/upload",
      "/api/v1/tasks/task/cancel",
    ]);
  });
});
