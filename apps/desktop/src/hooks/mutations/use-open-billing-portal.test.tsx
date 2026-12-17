import { useOpenBillingPortal } from "@desktop/hooks/mutations/use-open-billing-portal";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  browser: vi.fn(),
  promise: vi.fn(),
  createClient: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@desktop/hooks/use-account-id", () => ({
  useAccountId: () => ({ accountId: "personal", isOnlineAccount: true }),
}));
vi.mock("@desktop/lib/trpc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@desktop/lib/trpc")>()),
  createTrpcClient: mocks.createClient,
}));
vi.mock("sonner", () => ({
  toast: { promise: mocks.promise, success: mocks.success, error: mocks.error },
}));

let client: QueryClient;

function renderPortal() {
  let portal!: ReturnType<typeof useOpenBillingPortal>;
  function Button() {
    portal = useOpenBillingPortal();
    return null;
  }
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <Button />
    </QueryClientProvider>,
  );
  return portal;
}

describe("billing portal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    client = new QueryClient();
    mocks.createClient.mockReturnValue({
      payment: { portal: { query: mocks.query } },
    });
    mocks.query.mockResolvedValue({ url: "https://example.test/portal" });
    vi.stubGlobal("window", {
      location: { hash: "#/personal/cloudblink" },
      electron: { shell: { open: { browser: mocks.browser } } },
    });
  });

  afterEach(() => {
    client.clear();
    vi.unstubAllGlobals();
  });

  it("resolves only after the external browser opens", async () => {
    let finish!: () => void;
    mocks.browser.mockReturnValue(
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
    );
    const done = vi.fn();
    const result = renderPortal().mutateAsync().then(done);
    expect(renderPortal().isPending).toBe(true);
    await renderPortal().mutateAsync();
    await vi.waitFor(() => {
      expect(mocks.browser).toHaveBeenCalledWith("https://example.test/portal");
    });
    expect(done).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledOnce();
    finish();
    await result;
    expect(done).toHaveBeenCalledOnce();
    expect(mocks.success).toHaveBeenCalledOnce();
  });

  it("does not open a previous account’s portal after a switch", async () => {
    let finish!: () => void;
    mocks.query.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ url: "https://example.test/portal" });
      }),
    );
    const result = renderPortal().mutateAsync();
    await vi.waitFor(() => expect(mocks.query).toHaveBeenCalledOnce());
    expect(mocks.createClient).toHaveBeenCalledExactlyOnceWith("personal");
    window.location.hash = "#/work/cloudblink";
    finish();
    await result;
    expect(mocks.browser).not.toHaveBeenCalled();
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.error).not.toHaveBeenCalled();
  });

  it.each([
    "query",
    "browser",
  ] as const)("propagates %s failures to the mutation and toast", async (source) => {
    const error = new Error("Failed to open portal");
    mocks[source].mockRejectedValueOnce(error);
    await expect(renderPortal().mutateAsync()).rejects.toBe(error);
    await expect(mocks.promise.mock.calls[0]?.[0]).rejects.toBe(error);
    expect(mocks.error).toHaveBeenCalledOnce();
    if (source === "query") expect(mocks.browser).not.toHaveBeenCalled();
  });
});
