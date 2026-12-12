vi.mock("@blinkdisk/schemas/directory", () => ({}));
vi.mock("node:fs/promises", () => ({
  chmod: vi.fn(),
  readdir: vi.fn(),
  symlink: vi.fn(),
}));
vi.mock("node:os", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:os")>()),
  platform: vi.fn(),
}));
vi.mock("@electron/fs", () => ({ fileExists: vi.fn() }));
vi.mock("@electron/vault/fetch", () => ({ fetchVault: vi.fn() }));
vi.mock("@electron/vault/manage", () => ({ getVault: vi.fn() }));
vi.mock("@electron/window", () => ({ window: {} }));
vi.mock("electron", () => ({
  app: { getPath: vi.fn() },
  dialog: { showOpenDialog: vi.fn() },
}));

import { chmod, readdir, symlink } from "node:fs/promises";
import { platform } from "node:os";
import { join } from "node:path";
import { fileExists } from "@electron/fs";
import {
  generateDuplicateName,
  listRestores,
  restoreDirectory,
  restoreMultiple,
  restoreSingle,
  splitFileName,
} from "@electron/restore";
import { fetchVault } from "@electron/vault/fetch";
import { getVault } from "@electron/vault/manage";
import type { VaultInstance } from "@electron/vault/types";
import { dialog } from "electron";

describe("restore history", () => {
  const scope = { vaultId: "vault-a", sourceId: "shared" };
  const zip = {
    ...scope,
    objectId: "contents",
    options: { type: "ZIP", filePath: "/sample/notes.zip", compress: false },
  } as const;
  const selection = { ...scope, dialogTitle: "Choose folder" };
  const file = { type: "FILE", objectId: "entry", name: "notes.txt" } as const;
  const task = { id: "task", status: "RUNNING" };
  const summary = { summary: { files: 2 } };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(platform).mockReturnValue("linux");
    vi.mocked(getVault).mockReturnValue({ id: "vault-a" } as VaultInstance);
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({
      canceled: false,
      filePaths: ["/sample"],
    });
  });

  afterEach(async () => {
    await vi.advanceTimersByTimeAsync(20000);
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("isolates restore destinations for the same source in different vaults", async () => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({ status: "SUCCESS" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "COMPLETE", progress: 1 },
    ]);
    expect(await listRestores({ ...scope, vaultId: "vault-b" })).toEqual([]);
    expect(await listRestores({ ...scope, sourceId: "other" })).toEqual([]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await listRestores(scope)).toEqual([]);
  });

  it.each([
    [{ status: "FAILED" }, "FAILED"],
    [{ status: "CANCELED" }, "CANCELED"],
    [
      { status: "SUCCESS", counters: { "Ignored Errors": { value: 2 } } },
      "PARTIAL",
    ],
    [
      { status: "SUCCESS", counters: { "Skipped Files": { value: 1 } } },
      "PARTIAL",
    ],
    [{ error: "task not found" }, "UNKNOWN"],
  ] as const)("never reports %j as a full success", async (terminal, status) => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce(terminal);
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status, progress: 0 }]);
    expect(chmod).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(15000);
    expect(await listRestores(scope)).toEqual([]);
  });

  it("keeps polling while cancellation is pending and never marks it complete", async () => {
    const counters = { "Restored Files": { value: 1 } };
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({ ...task, counters })
      .mockResolvedValueOnce({ status: "CANCELING", counters })
      .mockResolvedValueOnce({ status: "CANCELED" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0.5 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "CANCELING", progress: 0.5 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "CANCELED", progress: 0.5 },
    ]);
  });

  it("reserves 100% for confirmed completion even when the reported count exceeds the estimate", async () => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(summary)
      .mockResolvedValueOnce({
        ...task,
        counters: { "Restored Files": { value: 3 } },
      })
      .mockResolvedValueOnce({ status: "SUCCESS" });
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0.99 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "COMPLETE", progress: 1 },
    ]);
  });

  it("keeps an unknown total indeterminate and reports a lost status separately from failure", async () => {
    vi.mocked(fetchVault)
      .mockResolvedValueOnce(task)
      .mockRejectedValueOnce(new Error("Cannot read summary"))
      .mockResolvedValueOnce({
        ...task,
        counters: { "Restored Files": { value: 1 } },
      })
      .mockRejectedValueOnce(new Error("Connection lost"));
    await restoreDirectory(zip);
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0 },
    ]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await listRestores(scope)).toMatchObject([
      { status: "UNKNOWN", progress: 0 },
    ]);
  });

  it("preserves folder options and flags a permission error after a successful copy", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce({ ...task, status: "SUCCESS" });
    vi.mocked(readdir).mockRejectedValueOnce(new Error("No access"));
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await restoreDirectory({
        ...scope,
        objectId: "contents",
        options: {
          type: "UNPACKED",
          directoryPath: "/destination",
          confirmed: true,
        },
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchVault).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({
            fsOutput: expect.objectContaining({
              targetPath: "/destination",
              overwriteFiles: true,
              overwriteDirectories: true,
              overwriteSymlinks: true,
            }),
          }),
        }),
      );
      expect(chmod).toHaveBeenCalledWith("/destination", 0o755);
      expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
    } finally {
      log.mockRestore();
    }
  });

  it("keeps selected folders non-overwriting and surfaces nested restore errors", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce({
      ...task,
      status: "SUCCESS",
      counters: { "Ignored Errors": { value: 1 } },
    });
    await restoreSingle({
      ...selection,
      item: { ...file, type: "DIRECTORY", name: "work" },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          fsOutput: expect.objectContaining({
            targetPath: join("/sample", "work"),
            overwriteFiles: false,
            overwriteDirectories: false,
            overwriteSymlinks: false,
          }),
        }),
      }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("treats a rejected file write as a terminal failure", async () => {
    vi.mocked(fetchVault).mockRejectedValueOnce(new Error("Write failed"));
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
  });

  it("reports a published file with cleanup trouble separately from a failed restore", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce("CLEANUP_NEEDED");
    await restoreSingle({ ...selection, item: file });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "CLEANUP_NEEDED" },
    ]);
  });

  it.each([
    [false, "CLEANUP_NEEDED"],
    [true, "PARTIAL"],
  ] as const)("keeps a cleanup warning unless another selected item failed (failed=%s)", async (failed, status) => {
    vi.mocked(fetchVault).mockResolvedValueOnce("CLEANUP_NEEDED");
    if (failed)
      vi.mocked(fetchVault).mockRejectedValueOnce(new Error("Write failed"));
    else vi.mocked(fetchVault).mockResolvedValueOnce(null);
    await restoreMultiple({
      ...selection,
      items: [file, { ...file, name: "second.txt" }],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status }]);
  });

  it.each([
    "",
    ".",
    "..",
    "../notes",
    "sub/file",
    "/photo",
    "a\0b",
  ])("rejects a non-component name %j before any file operation", async (name) => {
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
    expect(fileExists).not.toHaveBeenCalled();
    expect(fetchVault).not.toHaveBeenCalled();
    expect(symlink).not.toHaveBeenCalled();
  });

  it.each([
    "..\\file",
    "C:\\file",
    "C:drive",
    "\\\\server\\share",
    "file:stream",
    "CON",
    "nUl.tar.gz",
    "AUX .txt",
    "COM1",
    "LPT³.txt",
    "CONOUT$",
    "report.",
    "report ",
    "name?",
    "name*",
    "name|",
    "name<>",
    'name"',
    "a\tb",
  ])("rejects the unusable Windows name %j before checking any paths", async (name) => {
    vi.mocked(platform).mockReturnValue("win32");
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
    expect(fileExists).not.toHaveBeenCalled();
    expect(fetchVault).not.toHaveBeenCalled();
  });

  it.each([
    ".gitignore",
    "auxiliary",
    "COM10",
    "report 2026 🌿.txt",
  ])("keeps a valid Windows filename %j", async (name) => {
    vi.mocked(platform).mockReturnValue("win32");
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", name) }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "COMPLETE" }]);
  });

  it.each([
    "unusual\\name",
    "CON",
    "LPT¹.txt",
    "trailing ",
    "report.",
    "notes:a?b",
    "a\tb",
  ])("preserves the valid Unix filename %j", async (name) => {
    await restoreSingle({ ...selection, item: { ...file, name } });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchVault).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", name) }),
    );
    expect(await listRestores(scope)).toMatchObject([{ status: "COMPLETE" }]);
  });

  it("skips unusable folder and link names in a batch while keeping duplicate handling for valid files", async () => {
    vi.mocked(platform).mockReturnValue("win32");
    vi.mocked(fileExists)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    await restoreMultiple({
      ...selection,
      items: [
        { ...file, name: "..\\folder", type: "DIRECTORY" },
        { ...file, name: "..\\link", type: "SYMLINK" },
        file,
      ],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fileExists).toHaveBeenCalledTimes(2);
    expect(fetchVault).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining({ filePath: join("/sample", "notes (1).txt") }),
    );
    expect(symlink).not.toHaveBeenCalled();
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("does not claim to have restored a link without a target", async () => {
    vi.mocked(fetchVault).mockResolvedValueOnce("");
    await restoreSingle({ ...selection, item: { ...file, type: "SYMLINK" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(symlink).not.toHaveBeenCalled();
    expect(await listRestores(scope)).toMatchObject([{ status: "FAILED" }]);
  });

  it("waits for all selected items and counts settled items instead of queued requests", async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.mocked(fetchVault)
      .mockRejectedValueOnce(new Error("Write failed"))
      .mockReturnValueOnce(pending);
    await restoreMultiple({
      ...selection,
      items: [file, { ...file, name: "second.txt" }],
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([
      { status: "RUNNING", progress: 0.5 },
    ]);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(await listRestores(scope)).toMatchObject([{ status: "PARTIAL" }]);
  });

  it("does not create a restore when the destination picker is canceled", async () => {
    vi.mocked(dialog.showOpenDialog).mockResolvedValueOnce({
      canceled: true,
      filePaths: [],
    });
    expect(await restoreSingle({ ...selection, item: file })).toBe(false);
    expect(await listRestores(scope)).toEqual([]);
    expect(fetchVault).not.toHaveBeenCalled();
  });
});

describe("splitFileName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('splits "photo.jpg" into baseName and extension', () => {
    expect(splitFileName("photo.jpg")).toEqual({
      baseName: "photo",
      extension: "jpg",
    });
  });

  it('splits "archive.tar.gz" keeping compound base name', () => {
    expect(splitFileName("archive.tar.gz")).toEqual({
      baseName: "archive.tar",
      extension: "gz",
    });
  });

  it('handles "README" with no extension', () => {
    expect(splitFileName("README")).toEqual({
      baseName: "README",
      extension: "",
    });
  });

  it('handles ".gitignore" as empty baseName with extension', () => {
    expect(splitFileName(".gitignore")).toEqual({
      baseName: "",
      extension: "gitignore",
    });
  });

  it('splits "file.name.with.dots.txt" correctly', () => {
    expect(splitFileName("file.name.with.dots.txt")).toEqual({
      baseName: "file.name.with.dots",
      extension: "txt",
    });
  });
});

describe("generateDuplicateName", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates duplicate name with extension", () => {
    expect(generateDuplicateName("photo", "jpg", 1)).toBe("photo (1).jpg");
  });

  it("generates duplicate name with higher counter", () => {
    expect(generateDuplicateName("photo", "jpg", 2)).toBe("photo (2).jpg");
  });

  it("generates duplicate name without extension", () => {
    expect(generateDuplicateName("README", "", 1)).toBe("README (1)");
  });

  it("generates duplicate name with compound base name", () => {
    expect(generateDuplicateName("archive.tar", "gz", 3)).toBe(
      "archive.tar (3).gz",
    );
  });
});
