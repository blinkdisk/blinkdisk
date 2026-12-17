// @vitest-environment jsdom

import { VaultThrottleSettings } from "@desktop/components/vaults/settings/throttle";
import { useUpdateThrottleForm } from "@desktop/hooks/forms/use-update-throttle-form";
import { useUpdateVaultForm } from "@desktop/hooks/forms/use-update-vault-form";
import type { CoreThrottle } from "@desktop/lib/throttle";
import { Route } from "@desktop/routes/$accountId/$vaultId/settings/route";
import { mount } from "@desktop/test/mount";
import { FieldApi } from "@tanstack/react-form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  accountId: "personal",
  vaultId: "travel",
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  updateOne: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: mocks.error,
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: mocks.accountId }),
}));
vi.mock("@desktop/hooks/use-vault-id", () => ({
  useVaultId: () => ({ vaultId: mocks.vaultId }),
}));
vi.mock("@desktop/hooks/queries/use-vault-status", () => ({
  useVaultStatus: () => ({ running: true }),
}));
vi.mock("@desktop/hooks/queries/use-vault", () => ({
  useVault: () => ({}),
}));
vi.mock("@desktop/components/icons/providers", () => ({ providerIcons: {} }));
vi.mock("@desktop/components/vaults/settings/general", () => ({
  VaultGeneralSettings: () => <VaultThrottleSettings />,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useParams: () => ({ accountId: mocks.accountId, vaultId: mocks.vaultId }),
  }),
}));
vi.mock("@desktop/lib/db", () => ({
  getVaultCollection: (accountId: string) => ({
    updateOne: (selector: unknown, values: unknown) =>
      mocks.updateOne(accountId, selector, values),
  }),
}));
vi.mock("@desktop/lib/vault", () => ({
  vaultApi: (vaultId: string) => ({
    get: (url: string) => mocks.get(vaultId, url),
    post: (url: string, value: unknown) => mocks.post(vaultId, url, value),
    put: (url: string, value: unknown) => mocks.put(vaultId, url, value),
  }),
}));

const throttleKey = ["personal", "vault", "travel", "throttle"];
const initial = { maxUploadSpeedBytesPerSecond: 1_000_000 };

function deferredRequest() {
  let finish!: () => void;
  let start!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const result = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return {
    started,
    finish,
    request: () => {
      start();
      return result;
    },
  };
}

let client: QueryClient;

function renderHook<T>(useHook: () => T) {
  let result!: T;
  function Editor() {
    result = useHook();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Editor />
    </QueryClientProvider>,
  );
  return result;
}

function nameEditor(name = "Original") {
  const { form, save } = renderHook(() => useUpdateVaultForm(name));
  const field = new FieldApi({ form, name: "name" });
  onTestFinished(form.mount());
  onTestFinished(field.mount());
  return { form, save, field };
}

function throttleEditor(data: CoreThrottle = initial) {
  const { form, save } = renderHook(() =>
    useUpdateThrottleForm(data, "upload"),
  );
  const upload = new FieldApi({ form, name: "upload.limit" });
  const enabled = new FieldApi({ form, name: "upload.enabled" });
  onTestFinished(form.mount());
  onTestFinished(upload.mount());
  onTestFinished(enabled.mount());
  return { form, save, upload, enabled };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.accountId = "personal";
  mocks.vaultId = "travel";
  mocks.get.mockResolvedValue({ data: initial });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  });
});

afterEach(() => {
  client.clear();
});

describe("vault name autosave", () => {
  it("keeps a failed name editable and allows retrying the same name", async () => {
    const { form, field, save } = nameEditor();
    mocks.post.mockRejectedValueOnce(new Error("Unavailable"));
    field.handleChange("Archive");
    await save();
    expect(field.state.value).toBe("Archive");
    expect(form.state.isSubmitSuccessful).toBe(false);
    expect(mocks.error).toHaveBeenCalledOnce();
    expect(mocks.updateOne).not.toHaveBeenCalled();
    await save();
    expect(mocks.updateOne).toHaveBeenCalledWith(
      "personal",
      { id: "travel" },
      { $set: { name: "Archive" } },
    );
    expect(form.state.isDefaultValue).toBe(true);
    await save();
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it("preserves typing during a save without submitting a partial name", async () => {
    const request = deferredRequest();
    mocks.post.mockImplementationOnce(request.request);
    const { field, save } = nameEditor();
    field.handleChange("Archive");
    const result = save();
    await request.started;
    field.handleChange("In progress");
    request.finish();
    await result;
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(field.state.value).toBe("In progress");
  });

  it("only sends the latest blurred draft, never subsequent unblurred typing", async () => {
    const request = deferredRequest();
    mocks.post.mockImplementationOnce(request.request);
    const { field, save } = nameEditor();
    field.handleChange("Archive");
    const result = save();
    await request.started;
    field.handleChange("Work");
    await save();
    field.handleChange("Work in progress");
    request.finish();
    await result;
    expect(mocks.post).toHaveBeenCalledOnce();
    expect(field.state.value).toBe("Work in progress");
    await save();
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it("queues a second blur even when changing back to the original name", async () => {
    const request = deferredRequest();
    mocks.post.mockImplementationOnce(request.request);
    const { field, save } = nameEditor();
    field.handleChange("Archive");
    const result = save();
    await request.started;
    field.handleChange("Original");
    await save();
    await save();
    request.finish();
    await result;
    expect(mocks.post).toHaveBeenCalledTimes(2);
    expect(mocks.post).toHaveBeenLastCalledWith(
      "travel",
      "/api/v1/repo/description",
      { description: "Original" },
    );
    expect(field.state.value).toBe("Original");
  });

  it("keeps late completions in the originating account and vault", async () => {
    const request = deferredRequest();
    mocks.post.mockImplementationOnce(request.request);
    const first = nameEditor();
    first.field.handleChange("Archive");
    const result = first.save();
    await request.started;
    mocks.accountId = "work";
    mocks.vaultId = "other";
    const second = nameEditor("Office");
    request.finish();
    await result;
    expect(second.field.state.value).toBe("Office");
    expect(mocks.updateOne).toHaveBeenCalledWith(
      "personal",
      { id: "travel" },
      { $set: { name: "Archive" } },
    );
  });

  it("does not submit empty or unchanged names", async () => {
    const { field, save } = nameEditor();
    await save();
    field.handleChange("");
    await save();
    expect(field.state.meta.errors.length).toBeGreaterThan(0);
    expect(mocks.post).not.toHaveBeenCalled();
  });
});

describe("vault transfer settings", () => {
  it.each([
    false,
    true,
  ])("isolates pending writes when switching to a cached vault (queued change: %s)", async (queueChange) => {
    const request = deferredRequest();
    const otherKey = ["personal", "vault", "work", "throttle"];
    const other = { maxUploadSpeedBytesPerSecond: 2_500_000 };
    client.setQueryData(throttleKey, {});
    client.setQueryData(otherKey, other);
    mocks.get.mockImplementation(async (id) => ({
      data: id === "travel" ? {} : other,
    }));
    mocks.put.mockImplementationOnce(request.request);
    const Settings = Route.options.component;
    if (!Settings) throw new Error("Missing settings route");
    const screen = () => (
      <QueryClientProvider client={client}>
        <Settings />
      </QueryClientProvider>
    );
    const { container, rerender } = await mount(screen());
    const toggle = container.querySelector<HTMLElement>('[role="switch"]');
    if (!toggle) throw new Error("Missing upload switch");
    await act(async () => toggle.click());
    await request.started;
    if (queueChange) await act(async () => toggle.click());

    mocks.vaultId = "work";
    await rerender(screen());
    const upload = () =>
      container.querySelector<HTMLInputElement>('input[type="number"]')?.value;
    expect(upload()).toBe("20");
    await act(async () => {
      request.finish();
      await vi.waitFor(() => expect(client.isMutating()).toBe(0));
    });
    expect(upload()).toBe("20");
    expect(client.getQueryData(otherKey)).toEqual(other);
    expect(mocks.put.mock.calls.map(([id]) => id)).toEqual(
      queueChange ? ["travel", "travel"] : ["travel"],
    );
    expect(client.getQueryData(throttleKey)).toEqual(
      queueChange ? {} : { maxUploadSpeedBytesPerSecond: 1_250_000 },
    );
  });

  it("does not offer fake unlimited values during a late or failed load", async () => {
    const render = () =>
      renderToStaticMarkup(
        <QueryClientProvider client={client}>
          <VaultThrottleSettings />
        </QueryClientProvider>,
      );
    expect(render()).toContain("loading");
    expect(render()).not.toContain("unlimited");
    await expect(
      client.fetchQuery({
        queryKey: throttleKey,
        queryFn: async () => {
          throw new Error("Offline");
        },
      }),
    ).rejects.toThrow("Offline");
    expect(render()).toContain("loadFailed");
    expect(render()).toContain("retry");
    client.setQueryData(throttleKey, initial);
    expect(render()).toContain('value="8"');
    expect(render()).toContain('step="any"');
  });

  it("preserves the latest settings, writes actual bytes/s and scopes the cache to the submitted vault", async () => {
    const request = deferredRequest();
    mocks.put.mockImplementationOnce(request.request);
    mocks.get.mockResolvedValue({
      data: {
        ...initial,
        readsPerSecond: 10,
        maxDownloadSpeedBytesPerSecond: 9067,
      },
    });
    const { upload, save, form } = throttleEditor();
    upload.handleChange({ unit: "Mbps", value: 10 });
    const result = save();
    await request.started;
    const saved = {
      maxUploadSpeedBytesPerSecond: 1_250_000,
      readsPerSecond: 10,
      maxDownloadSpeedBytesPerSecond: 9067,
    };
    expect(mocks.put).toHaveBeenCalledWith(
      "travel",
      "/api/v1/repo/throttle",
      saved,
    );
    expect(client.isMutating({ mutationKey: throttleKey })).toBe(1);
    expect(
      client.isMutating({ mutationKey: ["core", "vault", "travel", "policy"] }),
    ).toBe(0);
    mocks.accountId = "work";
    mocks.vaultId = "other";
    request.finish();
    await result;
    expect(client.getQueryData(throttleKey)).toEqual(saved);
    expect(
      client.getQueryData(["work", "vault", "other", "throttle"]),
    ).toBeUndefined();
    expect(form.state.isDirty).toBe(false);
    expect(form.state.values.download.enabled).toBe(true);
  });

  it("does not submit a queued blur after typing continues during a save", async () => {
    const request = deferredRequest();
    mocks.put.mockImplementationOnce(request.request);
    mocks.get.mockResolvedValue({
      data: { ...initial, maxDownloadSpeedBytesPerSecond: 500_000 },
    });
    const { upload, save, form } = throttleEditor();
    upload.handleChange({ unit: "Mbps", value: 10 });
    const result = save();
    await request.started;
    upload.handleChange({ unit: "Mbps", value: 30 });
    upload.handleBlur();
    upload.handleChange({ unit: "Mbps", value: 25 });
    request.finish();
    await result;
    expect(mocks.put).toHaveBeenCalledOnce();
    expect(upload.state.value.value).toBe(25);
    expect(form.state.values.download).toEqual({
      enabled: true,
      limit: { value: 4, unit: "Mbps" },
    });
    expect(client.getQueryData(throttleKey)).toMatchObject({
      maxUploadSpeedBytesPerSecond: 1_250_000,
    });
  });

  it("saves only the latest committed edit while the first write is pending", async () => {
    const request = deferredRequest();
    mocks.put.mockImplementationOnce(request.request);
    const { upload, save } = throttleEditor();
    upload.handleChange({ unit: "Mbps", value: 10 });
    const complete = save();
    await request.started;
    upload.handleChange({ unit: "Mbps", value: 30 });
    upload.handleBlur();
    upload.handleChange({ unit: "Mbps", value: 8 });
    upload.handleBlur();
    expect(mocks.put).toHaveBeenCalledOnce();
    request.finish();
    await complete;
    expect(mocks.put).toHaveBeenCalledTimes(2);
    expect(mocks.put).toHaveBeenLastCalledWith(
      "travel",
      "/api/v1/repo/throttle",
      expect.objectContaining({ maxUploadSpeedBytesPerSecond: 1_000_000 }),
    );
    expect(upload.state.value).toEqual({ unit: "Mbps", value: 8 });
    expect(client.getQueryData(throttleKey)).toMatchObject(initial);
    await save();
    expect(mocks.put).toHaveBeenCalledTimes(2);
  });

  it("saves valid numbers on blur and ignores unchanged values", async () => {
    const { upload } = throttleEditor();
    upload.handleChange({ unit: "Kbps", value: 64 });
    expect(mocks.put).not.toHaveBeenCalled();
    upload.handleBlur();
    await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledOnce());
    upload.handleBlur();
    await Promise.resolve();
    expect(mocks.get).toHaveBeenCalledOnce();
  });

  it("serializes the two rows without overwriting the first change", async () => {
    let server: CoreThrottle = { ...initial, listsPerSecond: 7 };
    mocks.get.mockImplementation(async () => ({ data: server }));
    mocks.put.mockImplementation(async (_, __, next) => {
      server = next;
    });
    const { upload, save } = throttleEditor();
    const download = renderHook(() =>
      useUpdateThrottleForm(initial, "download"),
    );
    const enabled = new FieldApi({
      form: download.form,
      name: "download.enabled",
    });
    onTestFinished(download.form.mount());
    onTestFinished(enabled.mount());
    upload.handleChange({ unit: "Kbps", value: 80 });
    const first = save();
    enabled.handleChange(true);
    await first;
    await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(2));
    expect(server).toEqual({
      listsPerSecond: 7,
      maxUploadSpeedBytesPerSecond: 10_000,
      maxDownloadSpeedBytesPerSecond: 1_250_000,
    });
  });

  it("does not reformat the chosen unit after a successful save", async () => {
    const { upload, save } = throttleEditor();
    upload.handleChange({ unit: "Kbps", value: 1250 });
    await save();
    expect(upload.state.value).toEqual({ unit: "Kbps", value: 1250 });
    expect(client.getQueryData(throttleKey)).toMatchObject({
      maxUploadSpeedBytesPerSecond: 156_250,
    });
  });

  it("does not let an older query overwrite the saved limits", async () => {
    const request = deferredRequest();
    const query = client
      .fetchQuery({
        queryKey: throttleKey,
        queryFn: async () => {
          await request.request();
          return initial;
        },
      })
      .catch(() => undefined);
    await request.started;
    const { upload, save } = throttleEditor();
    upload.handleChange({ unit: "Kbps", value: 64 });
    await save();
    request.finish();
    await query;
    expect(client.getQueryData(throttleKey)).toMatchObject({
      maxUploadSpeedBytesPerSecond: 8_000,
    });
  });

  it("does not overwrite unknown settings when a refresh or save fails", async () => {
    client.setQueryData(throttleKey, initial);
    mocks.get.mockResolvedValueOnce({ data: null });
    mocks.put.mockRejectedValueOnce(new Error("Write failed"));
    const { upload, save, form } = throttleEditor();
    upload.handleChange({ unit: "Kbps", value: 500 });
    await save();
    expect(mocks.put).not.toHaveBeenCalled();
    await save();
    expect(mocks.error).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(throttleKey)).toEqual(initial);
    expect(form.state.isSubmitSuccessful).toBe(false);
    expect(upload.state.value).toEqual({ value: 500, unit: "Kbps" });
    await save();
    expect(client.getQueryData(throttleKey)).toMatchObject({
      maxUploadSpeedBytesPerSecond: 62_500,
    });
  });

  it("shows a missing enabled rate on the visible field and allows disabling it", async () => {
    const { upload, enabled, save } = throttleEditor();
    upload.handleChange({ unit: "Mbps", value: undefined });
    await save();
    expect(upload.state.meta.errors).toMatchObject([
      { message: "invalid_transfer_limit" },
    ]);
    expect(mocks.put).not.toHaveBeenCalled();
    enabled.handleChange(false);
    await vi.waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith(
        "travel",
        "/api/v1/repo/throttle",
        expect.objectContaining({ maxUploadSpeedBytesPerSecond: undefined }),
      ),
    );
  });
});
