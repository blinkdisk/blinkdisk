import { useStartRestore } from "@desktop/hooks/mutations/core/use-start-restore";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({
    accountId: "local",
    vaultId: "drive",
    sourceId: "folder",
  }),
}));

const restore = vi.fn();
const onSuccess = vi.fn();
const key = ["local", "restores"];

describe("restore progress lookup after a native destination dialog", () => {
  let client: QueryClient;
  let mutation: ReturnType<typeof useStartRestore>;
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("window", {
      electron: { vault: { restore: { multiple: restore } } },
    });
    client = new QueryClient();
    client.setQueryData(key, []);
    function Probe() {
      mutation = useStartRestore({ onSuccess });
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
    vi.unstubAllGlobals();
  });

  it("discards a stale request before refreshing account activity after the restore starts", async () => {
    restore.mockResolvedValue(true);
    const cancel = vi.spyOn(client, "cancelQueries");
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await mutation.mutateAsync({ variant: "multiple", items: [] });
    expect(restore).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: "local",
        vaultId: "drive",
      }),
    );
    expect(cancel).toHaveBeenCalledExactlyOnceWith({ queryKey: key });
    expect(cancel).toHaveBeenCalledBefore(invalidate);
    expect(invalidate).toHaveBeenCalledExactlyOnceWith({ queryKey: key });
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it("leaves account activity alone when the user cancels", async () => {
    restore.mockResolvedValue(false);
    await mutation.mutateAsync({ variant: "multiple", items: [] });
    expect(client.getQueryState(key)?.isInvalidated).toBe(false);
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
