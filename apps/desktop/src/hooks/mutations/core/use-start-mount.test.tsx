import { useStartMount } from "@desktop/hooks/mutations/core/use-start-mount";
import type { CoreMountItem } from "@desktop/hooks/queries/core/use-mount";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  path: [] as string[],
  folder: vi.fn(),
  platform: vi.fn(),
  post: vi.fn(),
  showErrorToast: vi.fn(),
}));

vi.mock("@blinkdisk/hooks/use-app-translation", () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@blinkdisk/utils/error-toast", () => ({
  showErrorToast: mocks.showErrorToast,
}));
vi.mock("@desktop/lib/vault", () => ({
  vaultApi: () => ({ post: mocks.post }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local", vaultId: "drive" }),
  useSearch: () => ({ path: mocks.path.map((name) => ({ name })) }),
}));

describe("opening a read-only mount", () => {
  let client: QueryClient;
  let invalidate: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.resetAllMocks();
    client = new QueryClient();
    invalidate = vi.spyOn(client, "invalidateQueries");
    mocks.path = ["Documents", "Notes"];
    mocks.platform.mockReturnValue("linux");
    mocks.folder.mockResolvedValue("");
    vi.stubGlobal("window", {
      electron: {
        os: { platform: mocks.platform },
        shell: { open: { folder: mocks.folder } },
      },
    });
  });
  afterEach(() => {
    client.clear();
    vi.unstubAllGlobals();
  });

  function open(mount?: CoreMountItem) {
    let mutation!: ReturnType<typeof useStartMount>;
    function Probe() {
      mutation = useStartMount("root", mount);
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
    return mutation.mutateAsync();
  }

  it("uses native separators when opening a nested folder on an existing Windows drive", async () => {
    mocks.platform.mockReturnValue("win32");
    await open({ root: "root", path: "R:\\" });
    expect(mocks.folder).toHaveBeenCalledWith("R:\\Documents\\Notes");
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it("mounts the backup root before opening its subfolder", async () => {
    mocks.post.mockResolvedValue({ data: { path: "/mounted" } });
    await open();
    expect(mocks.post).toHaveBeenCalledWith("/api/v1/mounts", { root: "root" });
    expect(mocks.folder).toHaveBeenCalledWith("/mounted/Documents/Notes");
  });

  it.each([
    ".",
    "..",
    "../Documents",
    "folder\\file",
    ".. ",
    "Z:drive",
    "",
  ])("rejects an invalid Windows path component %j before mounting", async (name) => {
    mocks.platform.mockReturnValue("win32");
    mocks.path = [name];
    await expect(open()).rejects.toThrow("open.invalidPath");
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.folder).not.toHaveBeenCalled();
  });

  it.each([
    "message",
    "rejection",
  ])("reports a shell %s without exposing private paths and refreshes the new mount", async (mode) => {
    mocks.post.mockResolvedValue({ data: { path: "/private/location" } });
    if (mode === "message")
      mocks.folder.mockResolvedValue("error at /private/location");
    else mocks.folder.mockRejectedValue(new Error("/private/location"));
    await expect(open()).rejects.toThrow("open.error");
    expect(mocks.showErrorToast.mock.calls[0]?.[0].message).toBe("open.error");
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: ["local", "directory", "mount", "drive", "root"],
    });
  });
});
