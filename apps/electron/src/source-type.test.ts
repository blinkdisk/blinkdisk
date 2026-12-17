import { resolve } from "node:path";
import { folderSize, sourceType } from "@electron/fs";

const fs = vi.hoisted(() => ({
  access: vi.fn(),
  lstat: vi.fn(),
  opendir: vi.fn(),
}));
vi.mock("node:fs/promises", () => ({ ...fs, constants: { R_OK: 4 } }));
vi.mock("electron", () => ({ app: {} }));

describe("local backup sources", () => {
  const path = resolve("sample");

  beforeEach(() => vi.clearAllMocks());
  function mockType(kind: string) {
    fs.lstat.mockResolvedValue({
      isFile: () => kind === "file",
      isDirectory: () => kind === "directory",
      isSymbolicLink: () => kind === "symlink",
    });
  }

  it.each(["directory", "file"])("accepts a readable %s", async (kind) => {
    mockType(kind);
    expect(await sourceType(path)).toBe(kind);
    expect(fs.access).toHaveBeenCalledWith(path, 4);
  });

  it("checks a symlink without requiring access to its target", async () => {
    mockType("symlink");
    expect(await sourceType(path)).toBe("symlink");
    expect(fs.access).not.toHaveBeenCalled();
  });

  it("rejects a relative path before touching the filesystem", async () => {
    await expect(sourceType("relative")).rejects.toThrow("absolute");
    expect(fs.lstat).not.toHaveBeenCalled();
  });

  it("rejects sockets, devices and other special files", async () => {
    mockType("socket");
    await expect(sourceType(path)).rejects.toThrow("Unsupported");
    expect(fs.access).not.toHaveBeenCalled();
  });

  it("surfaces unreadable items even if metadata is available", async () => {
    mockType("file");
    fs.access.mockRejectedValueOnce(new Error("Permission denied"));
    await expect(sourceType(path)).rejects.toThrow("Permission denied");
  });

  it("shares a pending scan of the same directory across callers", async () => {
    mockType("directory");
    fs.opendir.mockResolvedValue([]);

    await expect(
      Promise.all([folderSize(path), folderSize(`${path}/`)]),
    ).resolves.toEqual([0, 0]);
    expect(fs.opendir).toHaveBeenCalledTimes(1);
  });
});
