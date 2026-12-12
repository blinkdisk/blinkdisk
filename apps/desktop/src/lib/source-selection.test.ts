import { pickSinglePath } from "@blinkdisk/forms/pick-single-path";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { getDraftPolicyUserName } from "@desktop/lib/policy-target";
import { inspectDrop, inspectSource } from "@desktop/lib/source-selection";

const core = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@desktop/lib/vault", () => ({ vaultApi: () => core }));
vi.mock("@blinkdisk/utils/error-toast", () => ({ showErrorToast: vi.fn() }));

describe("native path picker", () => {
  beforeEach(() => vi.clearAllMocks());

  it("keeps the previous selection when the user cancels", async () => {
    const result = await pickSinglePath(async () => ({
      canceled: true,
      filePaths: ["/not-selected"],
    }));
    expect(result).toBeUndefined();
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it("accepts exactly one path", async () => {
    const result = await pickSinglePath(async () => ({
      canceled: false,
      filePaths: ["/work"],
    }));
    expect(result).toBe("/work");
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it.each(
    [[], [""], ["/work", "/notes"]].map((filePaths) => ({ filePaths })),
  )("rejects unexpected native selections $filePaths", async ({
    filePaths,
  }) => {
    expect(
      await pickSinglePath(async () => ({ canceled: false, filePaths })),
    ).toBeUndefined();
    expect(showErrorToast).toHaveBeenCalledWith({
      code: "FILE_PICKER_UNAVAILABLE",
    });
  });

  it("replaces a native failure with a message that contains no private path", async () => {
    const result = await pickSinglePath(async () => {
      throw new Error("Cannot open /private/file");
    });
    expect(result).toBeUndefined();
    expect(showErrorToast).toHaveBeenCalledWith({
      code: "FILE_PICKER_UNAVAILABLE",
    });
  });
});

describe("source selection", () => {
  const getPathFromFile = vi.fn();
  const sourceType = vi.fn();
  const basename = vi.fn();
  const platform = vi.fn();
  const source = { userName: "alex", host: "laptop", path: "/work" };
  function sources(...items: (typeof source)[]) {
    core.get.mockResolvedValue({
      data: {
        localHost: source.host,
        localUsername: source.userName,
        sources: items.map((source) => ({ source })),
      },
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("window", {
      electron: {
        os: { platform },
        fs: { sourceType, getPathFromFile },
        path: { basename },
      },
    });
    getPathFromFile.mockReturnValue("/work");
    sourceType.mockResolvedValue("directory");
    basename.mockResolvedValue("work");
    platform.mockReturnValue("linux");
    sources();
  });

  afterEach(() => vi.unstubAllGlobals());

  it("never inspects the first item of a multi-item drop", async () => {
    const files = [new File([], "work"), new File([], "notes")];
    expect(await inspectDrop("vault", files)).toEqual({ error: "multiple" });
    expect(getPathFromFile).not.toHaveBeenCalled();
    expect(sourceType).not.toHaveBeenCalled();
  });

  it("rejects empty and virtual drops without querying the vault", async () => {
    const files = [new File([], "work")];
    getPathFromFile.mockReturnValueOnce("").mockImplementationOnce(() => {
      throw new Error("Invalid file");
    });
    expect(await inspectDrop("vault")).toEqual({ error: "unreadable" });
    expect(await inspectDrop("vault", files)).toEqual({ error: "unreadable" });
    expect(await inspectDrop("vault", files)).toEqual({ error: "unreadable" });
    expect(core.get).not.toHaveBeenCalled();
  });

  it("preserves a symlink type and proposes a reviewable name", async () => {
    sourceType.mockResolvedValue("symlink");
    const files = [new File([], "work")];
    expect(await inspectDrop("vault", files)).toEqual({
      path: "/work",
      type: "symlink",
      name: "work",
    });
  });

  it("keeps a drive root usable even when it has no basename", async () => {
    basename.mockResolvedValue("");
    expect(await inspectSource("vault", "/")).toMatchObject({ name: "/" });
  });

  it("protects the current profile's existing source or policy draft", async () => {
    sources(source);
    expect(await inspectSource("vault", "/work/")).toEqual({
      error: "duplicate",
    });
    sources({ ...source, userName: getDraftPolicyUserName(source.userName) });
    expect(await inspectSource("vault", "/work")).toEqual({ error: "draft" });
  });

  it("allows unrelated profiles and distinct POSIX paths", async () => {
    sources(
      { ...source, host: "desktop" },
      { ...source, userName: "sam" },
      { ...source, path: "/WORK" },
      { ...source, path: "/work/notes" },
    );
    expect(await inspectSource("vault", "/work")).toMatchObject({
      path: "/work",
    });
  });

  it("recognizes Windows case, slash and drive spelling variants", async () => {
    platform.mockReturnValue("win32");
    sources({ ...source, path: "C:\\Work" });
    expect(await inspectSource("vault", "c:/work/")).toEqual({
      error: "duplicate",
    });
  });

  it("distinguishes a missing source from an unavailable vault", async () => {
    sourceType.mockRejectedValueOnce(new Error("Missing file"));
    expect(await inspectSource("vault", "/work")).toEqual({
      error: "unreadable",
    });
    expect(core.get).not.toHaveBeenCalled();
    core.get.mockRejectedValueOnce(new Error("Offline"));
    expect(await inspectSource("vault", "/work")).toEqual({
      error: "unavailable",
    });
    expect(await inspectSource(undefined, "/work")).toEqual({
      error: "unavailable",
    });
  });
});
