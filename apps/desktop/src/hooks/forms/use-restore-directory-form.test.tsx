import { useRestoreDirectoryForm } from "@desktop/hooks/forms/use-restore-directory-form";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

const checkEmpty = vi.fn();
const startRestore = vi.hoisted(() => vi.fn());

vi.mock("@desktop/hooks/mutations/core/use-start-restore", () => ({
  useStartRestore: () => ({ mutateAsync: startRestore }),
}));
vi.mock("@tanstack/react-router", () => ({
  useParams: () => ({ accountId: "local" }),
}));

const destination = "/sample";
const key = ["local", "directory", "empty", destination];

describe("final destination check", () => {
  let client: QueryClient;
  let form: ReturnType<typeof useRestoreDirectoryForm>;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("window", {
      electron: { vault: { restore: { checkEmpty } } },
    });
    client = new QueryClient();
    function Probe() {
      form = useRestoreDirectoryForm({
        objectId: "folder",
        label: "Documents",
      });
      return null;
    }
    renderToStaticMarkup(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
    form.setFieldValue("directoryPath", destination);
  });

  afterEach(() => {
    client.clear();
    vi.unstubAllGlobals();
  });

  it("updates the cached warning and blocks submission if the folder filled up after selection", async () => {
    client.setQueryData(key, true);
    checkEmpty.mockResolvedValue(false);
    await form.handleSubmit();
    expect(checkEmpty).toHaveBeenCalledWith({ directoryPath: destination });
    expect(client.getQueryData(key)).toBe(false);
    expect(form.state.errorMap.onSubmit).toEqual({
      code: "CONFIRMATION_REQUIRED",
    });
    expect(startRestore).not.toHaveBeenCalled();
  });

  it("does not allow a restore when the folder becomes unreadable, even if it was confirmed", async () => {
    client.setQueryData(key, false);
    form.setFieldValue("confirmed", true);
    checkEmpty.mockRejectedValue(new Error("not readable"));
    await form.handleSubmit();
    expect(client.getQueryState(key)?.status).toBe("error");
    expect(form.state.errorMap.onSubmit).toEqual({
      code: "DIRECTORY_CHECK_FAILED",
    });
    expect(startRestore).not.toHaveBeenCalled();
  });

  it.each([
    [true, false],
    [false, true],
  ])("submits a valid unpacked request for empty=%s confirmed=%s", async (isEmpty, confirmed) => {
    form.setFieldValue("confirmed", confirmed);
    checkEmpty.mockResolvedValue(isEmpty);
    startRestore.mockResolvedValue(true);
    await form.handleSubmit();
    expect(startRestore).toHaveBeenCalledExactlyOnceWith({
      variant: "directory",
      label: "Documents",
      objectId: "folder",
      values: expect.objectContaining({
        directoryPath: destination,
        confirmed,
        type: "UNPACKED",
      }),
    });
  });
});
