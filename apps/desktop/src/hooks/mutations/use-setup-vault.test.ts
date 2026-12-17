import { vaultCoreId } from "@blinkdisk/utils/vault-core-id";
import { useSetupVault } from "@desktop/hooks/mutations/use-setup-vault";

type SetupOptions = {
  mutationFn: (values: {
    vault: { id: string; coreId: string; provider: string; version: number };
    password: string;
    config: { path: string };
  }) => Promise<void>;
};

const client = vi.hoisted(() => ({
  useMutation: vi.fn((_options: SetupOptions) => undefined),
  validate: vi.fn(),
  connect: vi.fn(),
  savePassword: vi.fn(),
  saveConfig: vi.fn(),
  setStep: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useMutation: client.useMutation,
  useQueryClient: () => ({}),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("@desktop/hooks/use-query-key", () => ({
  useQueryKey: () => ({ queryKeys: {} }),
}));
vi.mock("@desktop/lib/trpc", () => ({ trpc: {} }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@desktop/lib/db", () => ({
  getConfigCollection: () => ({ findOne: vi.fn(), insert: client.saveConfig }),
}));

function setup(coreId: string, uniqueID?: string) {
  client.validate.mockResolvedValue({ uniqueID });
  client.connect.mockResolvedValue({});
  vi.stubGlobal("window", {
    electron: {
      os: { userName: () => "alex", hostName: () => "new-device" },
      vault: {
        validate: client.validate,
        connect: client.connect,
        password: { set: client.savePassword },
        config: { encrypt: vi.fn().mockResolvedValue({ cipher: "encrypted" }) },
      },
    },
  });
  useSetupVault({ setStep: client.setStep, setInitialConfig: vi.fn() });
  const options = client.useMutation.mock.calls[0]?.[0];
  if (!options) throw new Error("Missing setup mutation");
  return options.mutationFn({
    vault: { id: "vlt_1", coreId, provider: "EXTERNAL_DRIVE", version: 2 },
    password: "example",
    config: { path: "/drive" },
  });
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const bytes = "a\0\xffb";
const uniqueID = btoa(bytes);

it.each([
  ["native", "vlt_1", btoa("vlt_1")],
  ["legacy", bytes, uniqueID],
  ["account-safe", vaultCoreId(uniqueID), uniqueID],
])("connects the original repository using a %s ID", async (_, id, encoded) => {
  await setup(id, encoded);
  expect(client.connect).toHaveBeenCalledOnce();
  expect(client.savePassword).toHaveBeenCalledOnce();
  expect(client.saveConfig).toHaveBeenCalledOnce();
});

it.each([
  btoa("a\0\xfeb"),
  "",
  undefined,
  "%invalid",
])("stops before connecting if the repository ID is different or missing", async (id) => {
  await expect(setup(vaultCoreId(uniqueID), id)).rejects.toMatchObject({
    code: "INCORRECT_VAULT",
  });
  expect(client.setStep).toHaveBeenCalledWith("CONFIG");
  expect(client.connect).not.toHaveBeenCalled();
  expect(client.savePassword).not.toHaveBeenCalled();
  expect(client.saveConfig).not.toHaveBeenCalled();
});
