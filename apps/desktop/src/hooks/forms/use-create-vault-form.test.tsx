import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { useCreateVaultForm } from "@desktop/hooks/forms/use-create-vault-form";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  accountId: "local",
  insert: vi.fn(),
  saveConfig: vi.fn(),
  create: vi.fn(),
  validate: vi.fn(),
  saved: vi.fn(),
  openCloudVault: vi.fn(),
  reportError: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: () => "Backup" }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: mocks.accountId }),
}));
vi.mock("@desktop/hooks/state/use-upgrade-dialog", () => ({
  useUpgradeDialog: () => ({}),
}));
vi.mock("@desktop/hooks/use-logsnag", () => ({
  useLogsnag: () => ({ logsnag: vi.fn() }),
}));
vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture: vi.fn() }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: mocks.reportError,
}));
vi.mock("@desktop/lib/trpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@desktop/lib/trpc")>()),
  createTrpcClient: (accountId: string) => ({
    cloudblink: {
      initVault: { mutate: () => mocks.openCloudVault(accountId) },
    },
  }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: (accountId: string) => ({
    insert: () => mocks.insert(accountId),
  }),
  getConfigCollection: (accountId: string) => ({
    insert: () => mocks.saveConfig(accountId),
  }),
}));

const initiallyOnline = onlineManager.isOnline();
let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
  vi.resetAllMocks();
  mocks.accountId = "local";
  mocks.validate.mockResolvedValue({ code: "NOT_INITIALIZED" });
  mocks.create.mockResolvedValue({});
  vi.stubGlobal("window", {
    location: { hash: "#/local" },
    electron: {
      os: { userName: () => "sam", hostName: () => "laptop" },
      vault: {
        validate: mocks.validate,
        create: mocks.create,
        password: { set: vi.fn() },
        config: {
          encrypt: async () => ({ cipher: "cipher", salt: "salt", iv: "iv" }),
        },
      },
    },
  });
});

afterEach(() => {
  client.clear();
  onlineManager.setOnline(initiallyOnline);
  vi.unstubAllGlobals();
});

function vaultForm(providerType: StorageProviderType) {
  let form!: ReturnType<typeof useCreateVaultForm>;
  function Probe() {
    form = useCreateVaultForm({ providerType, onSuccess: mocks.saved });
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>,
  );
  form.setFieldValue("password", "example");
  form.setFieldValue("confirmPassword", "example");
  return form;
}

it("creates a local drive vault with the network offline", async () => {
  onlineManager.setOnline(false);
  await vaultForm("EXTERNAL_DRIVE").handleSubmit();
  expect(mocks.saved).toHaveBeenCalledOnce();
  expect(mocks.create).toHaveBeenCalledOnce();
  expect(mocks.openCloudVault).not.toHaveBeenCalled();
});

it("doesn't queue a cloud vault to be created after leaving offline setup", async () => {
  onlineManager.setOnline(false);
  await vaultForm("CLOUDBLINK").handleSubmit();
  expect(mocks.reportError).toHaveBeenCalledWith(
    expect.objectContaining({ code: "STORAGE_UNREACHABLE" }),
  );
  expect(mocks.openCloudVault).not.toHaveBeenCalled();
  expect(mocks.saved).not.toHaveBeenCalled();
});

it("creates only one vault if submitted twice before a delayed response", async () => {
  let finish!: () => void;
  mocks.create.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve({});
    }),
  );
  const form = vaultForm("INTERNAL_DRIVE");
  const first = form.handleSubmit();
  await vi.waitFor(() => expect(mocks.create).toHaveBeenCalledOnce());
  const second = form.handleSubmit();
  await second;
  finish();
  await first;
  expect(mocks.create).toHaveBeenCalledOnce();
  expect(mocks.saved).toHaveBeenCalledOnce();
});

it.each([
  "#/accountA",
  "#/onboarding/accountA",
])("never refetches an inactive trial under the next account after leaving %s", async (hash) => {
  mocks.accountId = "accountA";
  window.location.hash = hash;
  const key = ["accountA", "space"];
  const lookup = vi.fn(async () => ({ owner: mocks.accountId }));
  client.setQueryData(key, null);
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn: lookup,
    refetchOnMount: false,
  });
  const unsubscribe = observer.subscribe(() => {});
  let provision!: () => void;
  mocks.openCloudVault.mockReturnValueOnce(
    new Promise((resolve) => {
      provision = () =>
        resolve({ vaultId: "vault", token: "token", spaceId: "space" });
    }),
  );

  const submission = vaultForm("CLOUDBLINK").handleSubmit();
  await vi.waitFor(() =>
    expect(mocks.openCloudVault).toHaveBeenCalledWith("accountA"),
  );
  expect(
    client.isMutating({ mutationKey: ["vault", "create", "accountA"] }),
  ).toBe(1);
  unsubscribe();
  mocks.accountId = "accountB";
  window.location.hash = "#/accountB";
  client.setQueryData(["accountB", "space"], { owner: "accountB" });
  provision();
  await submission;

  expect(lookup).not.toHaveBeenCalled();
  expect(client.getQueryData(key)).toBeNull();
  expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  expect(client.getQueryData(["accountB", "space"])).toEqual({
    owner: "accountB",
  });
  expect(mocks.insert).toHaveBeenCalledExactlyOnceWith("accountA");
  expect(mocks.saveConfig).toHaveBeenCalledExactlyOnceWith("accountA");
  expect(mocks.saved).not.toHaveBeenCalled();
  expect(mocks.reportError).not.toHaveBeenCalled();
});
