import { CreateVaultAlerts } from "@desktop/components/dialogs/create-vault/alerts";
import { CreateVaultConfig } from "@desktop/components/dialogs/create-vault/config";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useLocalFilesystemForm } from "@desktop/hooks/forms/providers/use-local-filesystem-form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { capture, validate, onSubmit, onOpenExisting } = vi.hoisted(() => ({
  capture: vi.fn(),
  validate: vi.fn(),
  onSubmit: vi.fn(),
  onOpenExisting: vi.fn(),
}));
let openVault: (() => void) | undefined;

vi.mock("posthog-js/react", () => ({
  usePostHog: () => ({ capture }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "account" }),
}));
vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({
    t: (key: string, values?: { name?: string }) =>
      values?.name ? `${key} ${values.name}` : key,
  }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: () => ({ find: () => ({ fetch: () => [] }) }),
}));
vi.mock("@desktop/components/errors/vault-exists", async (original) => {
  const { VaultExistsError } =
    await original<typeof import("@desktop/components/errors/vault-exists")>();
  return {
    VaultExistsError: (props: ComponentProps<typeof VaultExistsError>) => {
      openVault = props.onOpen;
      return <VaultExistsError {...props} />;
    },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { electron: { vault: { validate } } });
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  "INTERNAL_DRIVE",
  "EXTERNAL_DRIVE",
  "NETWORK_DRIVE",
  "AMAZON_S3",
  "AZURE_BLOB_STORAGE",
  "BACKBLAZE",
  "GOOGLE_CLOUD_STORAGE",
  "RCLONE",
  "S3_COMPATIBLE",
  "SFTP",
  "WEBDAV",
] as const)("keeps %s form controls visible without probing on mount", (provider) => {
  const client = new QueryClient();
  const markup = renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <CreateVaultConfig
        provider={provider}
        onSubmit={onSubmit}
        onOpenExisting={onOpenExisting}
        importOnly
      />
    </QueryClientProvider>,
  );
  expect(markup).not.toMatch(
    /<(?:form|label|button)[^>]*ph-(?:no-capture|mask)/,
  );
  expect(markup).toContain("createDialog.config.import.submit");
  if (provider.endsWith("_DRIVE")) {
    expect(markup).toContain("vault:createDialog.config.import.label");
    const label = markup.match(
      /<label[^>]*for="path"[^>]*>(.*?)<\/label>/,
    )?.[1];
    expect(label).toContain('aria-hidden="true">*</span>');
    expect(label).toMatch(/class="sr-only">\s*requiredLabel/);
    expect(markup).toContain("vault:createDialog.config.import.placeholder");
    expect(markup).not.toContain("vault:createDialog.config.folder");
  }
  expect(validate).not.toHaveBeenCalled();
  client.clear();
});

it("defaults to the ordinary create flow", () => {
  const markup = renderToStaticMarkup(
    <CreateVaultConfig
      provider="INTERNAL_DRIVE"
      onSubmit={onSubmit}
      onOpenExisting={onOpenExisting}
    />,
  );
  expect(markup).toContain("createDialog.config.submit");
  expect(markup).toContain("vault:createDialog.config.folder");
  expect(markup).toContain("requiredLabel");
  expect(markup).not.toContain("config.import");
});

it("renders an inline empty-location explanation without a create action", () => {
  const markup = renderToStaticMarkup(
    <CreateVaultAlerts issue={{ code: "VAULT_NOT_FOUND" }} />,
  );
  expect(markup).toContain('role="alert"');
  expect(markup).toContain("emptyTitle");
  expect(markup).toContain("emptyDescription");
  expect(markup).not.toContain("<button");
});

it("masks private validation details and keeps the alert title visible", () => {
  const markup = renderToStaticMarkup(
    <CreateVaultAlerts
      issue={{ code: "VAULT_VALIDATION_FAILED", message: "/private/backups" }}
    />,
  );
  expect(markup).not.toContain("ph-no-capture");
  expect(markup.match(/ph-mask/g)).toHaveLength(1);
  expect(markup).toMatch(/<div[^>]*ph-mask[^>]*>\/private\/backups<\/div>/);
  expect(markup).toContain(">title<");
});

it("opens only the matched vault without submitting the storage form again", () => {
  const markup = renderToStaticMarkup(
    <StorageForm
      action="IMPORT"
      form={driveForm("/test")}
      issue={{
        code: "VAULT_ALREADY_EXISTS",
        id: "vlt_example",
        name: "Archive",
      }}
      onOpenExisting={onOpenExisting}
    >
      <span>Storage</span>
    </StorageForm>,
  );
  expect(markup).toContain('type="button"');
  expect(markup).not.toContain('type="submit"');
  expect(markup).not.toContain("ph-no-capture");
  expect(markup.match(/ph-mask/g)).toHaveLength(1);
  expect(markup).toContain('<span class="ph-mask">description Archive</span>');
  openVault?.();
  expect(onOpenExisting).toHaveBeenCalledExactlyOnceWith("vlt_example");
  expect(validate).not.toHaveBeenCalled();
});

function driveForm(path: string) {
  let form!: ReturnType<typeof useLocalFilesystemForm>["form"];
  function Form() {
    form = useLocalFilesystemForm({
      providerType: "INTERNAL_DRIVE",
      action: "IMPORT",
      config: { path },
      onSubmit,
    }).form;
    return null;
  }
  renderToStaticMarkup(<Form />);
  const unmount = form.mount();
  onTestFinished(() => unmount());
  return form;
}

it("runs schema validation before probing", async () => {
  const form = driveForm("");
  await form.handleSubmit();
  expect(validate).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
});

it("allows retrying the same location after a transient failure", async () => {
  const form = driveForm("/test");
  const uniqueID = btoa("vlt_example");
  validate
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ uniqueID });
  await form.handleSubmit();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(form.state.canSubmit).toBe(true);
  await form.handleSubmit();
  expect(validate).toHaveBeenCalledTimes(2);
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ path: "/test" }, uniqueID);
});

it("does not submit edited values with the previous location's identity", async () => {
  const form = driveForm("/first");
  let finish = () => {};
  validate.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ uniqueID: btoa("first") });
      }),
  );
  const first = form.handleSubmit();
  await vi.waitFor(() => expect(validate).toHaveBeenCalledOnce());
  form.setFieldValue("path", "/next");
  finish();
  await first;
  expect(onSubmit).not.toHaveBeenCalled();
  validate.mockResolvedValueOnce({ uniqueID: btoa("next") });
  await form.handleSubmit();
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
    { path: "/next" },
    btoa("next"),
  );
});
