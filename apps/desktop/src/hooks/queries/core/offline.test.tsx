import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { useCancelBackup } from "@desktop/hooks/mutations/core/use-cancel-backup";
import { useStartBackup } from "@desktop/hooks/mutations/core/use-start-backup";
import { useSourceList } from "@desktop/hooks/queries/core/use-source-list";
import { useBackupHealth } from "@desktop/hooks/queries/use-backup-health";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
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

function useLocalBackup() {
  const profile = { deviceName: "laptop", userName: "alex" };
  return {
    status: useVaultStatus(),
    health: useBackupHealth([{ id: "drive" } as ZVaultType]),
    sources: useSourceList({ profile }),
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

  it("sends start and cancel requests directly to the local engine", async () => {
    await backup.start.mutateAsync({ path: "/documents" });
    await backup.cancel.mutateAsync({ taskId: "task" });

    expect(core.post.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/sources/upload",
      "/api/v1/tasks/task/cancel",
    ]);
  });
});
