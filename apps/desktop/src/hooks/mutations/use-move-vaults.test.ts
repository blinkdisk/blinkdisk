import { vaultCoreId } from "@blinkdisk/utils/vault-core-id";
import { useMoveVaults } from "@desktop/hooks/mutations/use-move-vaults";

type MoveOptions = {
  mutationFn: (values: {
    vaultIds: string[];
    toAccountId: string;
  }) => Promise<void>;
};

const store = vi.hoisted(() => ({
  useMutation: vi.fn((_options: MoveOptions) => undefined),
  local: vi.fn(),
  remote: vi.fn(),
  insert: vi.fn(),
  insertConfigs: vi.fn(),
  remove: vi.fn(),
  removeConfigs: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({ useMutation: store.useMutation }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: (accountId: string) => ({
    isReady: async () => {},
    find: (query: unknown) =>
      accountId === "destination"
        ? { fetch: () => store.remote(query) }
        : { fetch: store.local },
    insertMany: store.insert,
    removeMany: store.remove,
  }),
  getConfigCollection: () => ({
    isReady: async () => {},
    find: () => ({ fetch: () => [{ vaultId: "source0" }] }),
    insertMany: store.insertConfigs,
    removeMany: store.removeConfigs,
  }),
}));

const legacy = "bin\0\xff";
const encoded = vaultCoreId(btoa(legacy));

function move(sourceIds: string[], destinationIds: string[]) {
  const sources = sourceIds.map((coreId, i) => ({ id: `source${i}`, coreId }));
  store.local.mockReturnValue(sources);
  store.remote.mockReturnValue(destinationIds.map((coreId) => ({ coreId })));
  useMoveVaults();
  const options = store.useMutation.mock.calls[0]?.[0];
  if (!options) throw new Error("Missing move mutation");
  return options.mutationFn({
    vaultIds: sources.map((item) => item.id),
    toAccountId: "destination",
  });
}

afterEach(() => vi.resetAllMocks());

it("keeps local configs if a source disappeared before the move", async () => {
  store.local.mockReturnValueOnce([]);
  await expect(move([legacy], [])).rejects.toMatchObject({
    code: "VAULT_NOT_FOUND",
  });
  expect(store.insert).not.toHaveBeenCalled();
  expect(store.insertConfigs).not.toHaveBeenCalled();
  expect(store.removeConfigs).not.toHaveBeenCalled();
});

it.each([
  [[legacy], [encoded]],
  [[encoded], [legacy]],
  [["vlt_other", encoded], [legacy]],
  [[legacy, encoded], []],
])("preflights the entire selection for duplicate repositories", async (local, remote) => {
  await expect(move(local, remote)).rejects.toMatchObject({
    code: "VAULT_ALREADY_EXISTS",
  });
  expect(store.remote).toHaveBeenCalledWith({ status: "ACTIVE" });
  expect(store.insert).not.toHaveBeenCalled();
  expect(store.insertConfigs).not.toHaveBeenCalled();
  expect(store.remove).not.toHaveBeenCalled();
  expect(store.removeConfigs).not.toHaveBeenCalled();
});

it("preserves the vault ID while moving an older binary repository ID into the account", async () => {
  await move([legacy], ["vlt_other"]);
  expect(store.insert).toHaveBeenCalledWith([
    { id: "source0", coreId: encoded },
  ]);
  expect(store.insertConfigs).toHaveBeenCalledWith([{ vaultId: "source0" }]);
  expect(store.insertConfigs).toHaveBeenCalledBefore(store.remove);
  expect(store.removeConfigs).toHaveBeenCalledOnce();
});
