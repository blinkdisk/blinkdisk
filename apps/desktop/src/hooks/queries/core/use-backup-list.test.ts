import { useDeleteBackup } from "@desktop/hooks/mutations/core/use-delete-backup";
import { useEditBackup } from "@desktop/hooks/mutations/core/use-edit-backup";
import {
  fetchBackupList,
  useBackupList,
} from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";
import { useQueryKey } from "@desktop/hooks/use-query-key";

const mocks = vi.hoisted(() => ({
  accountId: "account-a",
  vaultId: "vault-a",
  get: vi.fn(),
  vaultApi: vi.fn(),
  useQuery: vi.fn(),
  useMutation: vi.fn(),
  cancelQueries: vi.fn(),
  invalidateQueries: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useMemo: (run: () => unknown) => run(),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: mocks.accountId, vaultId: mocks.vaultId }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: mocks.useQuery,
  useMutation: mocks.useMutation,
  useQueryClient: () => ({
    cancelQueries: mocks.cancelQueries,
    invalidateQueries: mocks.invalidateQueries,
  }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("@desktop/hooks/use-source", () => ({
  useSource: () => ({ data: source }),
}));
vi.mock("@desktop/lib/vault", () => ({ vaultApi: mocks.vaultApi }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));

const source: CoreSourceItem = {
  id: "shared-source",
  type: "file",
  source: { host: "laptop", userName: "alex", path: "/notes" },
  status: "IDLE",
  schedule: { runMissed: false },
  currentTask: "",
  currentTaskStatus: "SUCCESS",
};

describe("backup history requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.vaultApi.mockReturnValue({ get: mocks.get });
    mocks.accountId = "account-a";
    mocks.vaultId = "vault-a";
  });

  it("queries the exact source, preserving prior types and using the source type only for older entries", async () => {
    mocks.get.mockResolvedValue({
      data: {
        snapshots: [
          { id: "folder", rootEntryType: "d", summary: { size: 12, files: 2 } },
          { id: "link", rootEntryType: "s", summary: null },
          { id: "legacy" },
        ],
      },
    });

    const entries = await fetchBackupList("vault-b", source);
    expect(mocks.vaultApi).toHaveBeenCalledWith("vault-b");
    expect(mocks.get).toHaveBeenCalledWith("/api/v1/snapshots", {
      params: { ...source.source, all: "1" },
    });
    expect(entries).toMatchObject([
      {
        id: "legacy",
        rootEntryType: "f",
        summaryMissing: true,
        summary: { files: 1, symlinks: 0 },
      },
      {
        id: "link",
        rootEntryType: "s",
        summaryMissing: true,
        summary: { files: 0, symlinks: 1 },
      },
      {
        id: "folder",
        rootEntryType: "d",
        summaryMissing: false,
        summary: { size: 12, files: 2 },
      },
    ]);
  });

  it("isolates history, directories, mounts, tasks and logs by vault and restore activity by account", () => {
    const first = useQueryKey().queryKeys;
    mocks.accountId = "account-b";
    const second = useQueryKey().queryKeys;
    expect(first.restores).not.toEqual(second.restores);
    for (const keys of [
      [first.backup.list, second.backup.list],
      [first.directory.detail, second.directory.detail],
      [first.directory.mount, second.directory.mount],
      [first.task.single, second.task.single],
      [first.task.logs, second.task.logs],
    ] as const) {
      const [inFirstAccount, inSecondAccount] = keys;
      const original = inFirstAccount("vault-a", "id");
      expect(original).not.toEqual(inFirstAccount("vault-b", "id"));
      expect(original).not.toEqual(inSecondAccount("vault-a", "id"));
      expect(original).not.toEqual(inFirstAccount("vault-a", "other-id"));
    }
  });

  it("invalidates only the current vault’s history after an edit or deletion", async () => {
    useBackupList();
    const first = mocks.useQuery.mock.calls[0]?.[0].queryKey;
    mocks.vaultId = "vault-b";
    useBackupList();
    const second = mocks.useQuery.mock.calls[1]?.[0].queryKey;
    expect(second).not.toEqual(first);
    expect(second).toEqual(
      useQueryKey().queryKeys.backup.list("vault-b", source.id),
    );

    useEditBackup({});
    useDeleteBackup({});
    for (const [options] of mocks.useMutation.mock.calls) {
      await options.onSuccess();
    }
    const keys = useQueryKey().queryKeys;
    const sources = [
      [{ queryKey: keys.source.lists("vault-b") }],
      [{ queryKey: keys.source.health("vault-b") }],
    ];
    expect(mocks.cancelQueries.mock.calls).toEqual([...sources, ...sources]);
    const expected = [[{ queryKey: second }], ...sources];
    expect(mocks.invalidateQueries.mock.calls).toEqual([
      ...expected,
      ...expected,
    ]);
  });
});
