import { pickSinglePath } from "@blinkdisk/forms/pick-single-path";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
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
  function sources(
    items: (typeof source)[] = [],
    drafts: (typeof source)[] = [],
  ) {
    core.get.mockResolvedValue({
      data: {
        localHost: source.host,
        localUsername: source.userName,
        sources: items.map((source) => ({ source })),
        drafts,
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

  it("captures paths synchronously, preserves mixed drop order and queries the vault once", async () => {
    const files = [new File([], "work"), new File([], "notes")];
    getPathFromFile.mockReturnValueOnce("/work").mockReturnValueOnce("/notes");
    basename.mockResolvedValueOnce("work").mockResolvedValueOnce("notes");
    sourceType.mockResolvedValueOnce("directory").mockResolvedValueOnce("file");
    const result = inspectDrop("vault", files);
    files.length = 0;
    expect(await result).toEqual({
      items: [
        { path: "/work", name: "work", type: "directory" },
        { path: "/notes", name: "notes", type: "file" },
      ],
      skipped: 0,
    });
    expect(core.get).toHaveBeenCalledExactlyOnceWith("/api/v1/sources", {
      params: { includeDrafts: true },
    });
    expect(platform).toHaveBeenCalledTimes(1);
  });

  it("filters unreadable, virtual, repeated, already configured and draft paths", async () => {
    platform.mockReturnValue("win32");
    sources(
      [{ ...source, path: "C:\\Work" }],
      [{ ...source, path: "C:\\Draft" }],
    );
    const paths = [
      "",
      "c:/work",
      "C:/draft/",
      "C:/denied",
      "C:\\Docs",
      "c:/DOCS/",
    ];
    for (const path of paths) getPathFromFile.mockReturnValueOnce(path);
    sourceType.mockRejectedValueOnce(new Error("Cannot read C:/denied"));
    const files = paths.map(() => new File([], "item"));

    expect(await inspectDrop("vault", files)).toEqual({
      items: [expect.objectContaining({ path: "C:\\Docs" })],
      skipped: 5,
    });
    expect(sourceType).toHaveBeenCalledTimes(2);
  });

  it("never opens a batch if everything is already present or the vault cannot be checked", async () => {
    const files = [new File([], "work"), new File([], "work")];
    sources([source]);
    expect(await inspectDrop("vault", files)).toEqual({ error: "duplicate" });
    core.get.mockRejectedValueOnce(new Error("Unavailable"));
    expect(await inspectDrop("vault", files)).toEqual({ error: "unavailable" });
    expect(sourceType).not.toHaveBeenCalled();
  });

  it("stops inspecting a cancelled drop", async () => {
    const files = [new File([], "work"), new File([], "notes")];
    const controller = new AbortController();
    const pending = inspectDrop("vault", files, controller.signal);
    controller.abort();
    await pending;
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
    sources([source]);
    expect(await inspectSource("vault", "/work/")).toEqual({
      error: "duplicate",
    });
    sources([], [source]);
    expect(await inspectSource("vault", "/work")).toEqual({ error: "draft" });
    sources([source], [source]);
    expect(await inspectSource("vault", "/work")).toEqual({
      error: "duplicate",
    });
  });

  it("allows unrelated profiles and distinct POSIX paths", async () => {
    const other = [
      { ...source, host: "desktop" },
      { ...source, userName: "sam" },
      { ...source, path: "/WORK" },
      { ...source, path: "/work/notes" },
    ];
    sources(other, other);
    expect(await inspectSource("vault", "/work")).toMatchObject({
      path: "/work",
    });
  });

  it("recognizes Windows case, slash and drive spelling variants", async () => {
    platform.mockReturnValue("win32");
    sources([{ ...source, path: "C:\\Work" }]);
    expect(await inspectSource("vault", "c:/work/")).toEqual({
      error: "duplicate",
    });
  });

  it.each([
    ["linux", "/work", "/work/../work/./"],
    ["linux", "/tmp/../work", "/../work"],
    ["win32", "C:\\Work", "c:/../WORK/./notes/.."],
    ["win32", "\\\\Nas\\Work\\Photos", "//nas/work/../photos"],
  ])("recognizes equivalent %s source and draft paths %s and %s", async (os, stored, path) => {
    platform.mockReturnValue(os);
    const item = { ...source, path: stored };
    sources([item]);
    expect(await inspectSource("vault", path)).toEqual({ error: "duplicate" });
    sources([], [item]);
    expect(await inspectSource("vault", path)).toEqual({ error: "draft" });
  });

  it("keeps literal backslashes on POSIX and separate Windows volumes", async () => {
    sources([{ ...source, path: "/work\\photos" }]);
    expect(await inspectSource("vault", "/work/photos")).toMatchObject({
      path: "/work/photos",
    });
    platform.mockReturnValue("win32");
    sources([{ ...source, path: "C:\\Work" }]);
    expect(await inspectSource("vault", "D:\\Work")).toMatchObject({
      path: "D:\\Work",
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
