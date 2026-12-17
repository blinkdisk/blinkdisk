import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const paths: Record<string, string> = {};

vi.mock("electron", () => ({
  app: {
    getPath: vi.fn((name: string) => {
      const path = paths[name];
      if (!path) throw new Error(`Failed to get '${name}' path`);
      return path;
    }),
  },
}));

import { folderSize, sourceSize, suggestedFolders } from "@electron/fs";
import { app } from "electron";

describe("folderSize", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "blinkdisk-size-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("counts no bytes for directory metadata, even in a nested tree", async () => {
    expect(await folderSize(root)).toBe(0);
    mkdirSync(join(root, "Photos", "2024"), { recursive: true });
    writeFileSync(join(root, "blank.txt"), "");
    expect(await folderSize(root)).toBe(0);
  });

  it("sums regular file bytes across directory and batch boundaries", async () => {
    const sub = join(root, "Photos");
    mkdirSync(sub);
    writeFileSync(join(root, ".hidden"), "🙌");
    writeFileSync(join(sub, "archive.asar"), Buffer.alloc(4097));
    for (let i = 0; i < 80; i++) writeFileSync(join(sub, String(i)), "abc");

    expect(await folderSize(root)).toBe(4 + 4097 + 80 * 3);
    writeFileSync(join(root, ".hidden"), "abc");
    expect(await sourceSize(root)).toBe(3 + 4097 + 80 * 3);
    expect(await sourceSize(join(root, ".hidden"))).toBe(3);
  });

  it("does not follow links to other files, directories or itself", async () => {
    const selected = join(root, "Movies");
    const outside = join(root, "Other");
    mkdirSync(selected);
    mkdirSync(outside);
    writeFileSync(join(selected, "film"), "hello");
    writeFileSync(join(outside, "book"), "other data");
    const link = join(selected, "link");
    symlinkSync(outside, link, "junction");
    symlinkSync(selected, join(selected, "loop"), "junction");
    if (process.platform !== "win32") {
      symlinkSync(join(outside, "book"), join(selected, "book"));
      const broken = join(selected, "broken");
      symlinkSync(join(root, "missing"), broken);
      expect(await sourceSize(broken)).toBe(lstatSync(broken).size);
    }

    expect(await folderSize(selected)).toBe(5);
    await expect(folderSize(link)).rejects.toThrow("Unable to measure folder");
  });

  it("rejects unavailable folders without leaking private paths", async () => {
    const missing = join(root, "Private");
    await expect(folderSize(missing)).rejects.toThrow(
      /^Unable to measure folder$/,
    );
    await expect(folderSize("relative")).rejects.toThrow("absolute");
    mkdirSync(missing);
    expect(await folderSize(missing)).toBe(0);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
    "does not report a partial size when a subfolder is inaccessible",
    async () => {
      const locked = join(root, "Private");
      mkdirSync(locked);
      writeFileSync(join(locked, "secret"), "abc");
      writeFileSync(join(root, "visible"), "a");
      chmodSync(locked, 0);
      try {
        await expect(folderSize(locked)).rejects.toThrow(
          "Unable to measure folder",
        );
        await expect(folderSize(root)).rejects.toThrow(
          "Unable to measure folder",
        );
      } finally {
        chmodSync(locked, 0o700);
      }
      expect(await folderSize(root)).toBe(4);
    },
  );
});

describe("suggestedFolders", () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), "blinkdisk-home-"));
    for (const key of Object.keys(paths)) delete paths[key];
    paths.home = home;
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
  });

  function addFolder(kind: string, name: string) {
    paths[kind] = join(home, name);
    mkdirSync(paths[kind], { recursive: true });
  }

  it("returns the user folders that exist, most important first", async () => {
    addFolder("downloads", "Downloads");
    addFolder("pictures", "Pictures");
    addFolder("documents", "Documents");

    expect(await suggestedFolders()).toEqual([
      { kind: "documents", path: join(home, "Documents") },
      { kind: "pictures", path: join(home, "Pictures") },
      { kind: "downloads", path: join(home, "Downloads") },
    ]);
  });

  it("skips folders the system doesn't define", async () => {
    addFolder("documents", "Documents");

    expect(() => app.getPath("music")).toThrow();
    expect(await suggestedFolders()).toEqual([
      { kind: "documents", path: join(home, "Documents") },
    ]);
  });

  it("skips folders that don't exist on disk", async () => {
    addFolder("documents", "Documents");
    paths.music = join(home, "Music");

    expect(await suggestedFolders()).toEqual([
      { kind: "documents", path: join(home, "Documents") },
    ]);
  });

  it("does not suggest a link as if its target were backed up", async () => {
    paths.documents = join(home, "Documents");
    symlinkSync(home, paths.documents, "junction");

    expect(await suggestedFolders()).toEqual([]);
  });

  it("never suggests the whole home directory or the same folder twice", async () => {
    addFolder("documents", "Documents");
    paths.desktop = home;
    paths.pictures = join(home, "Documents");

    expect(await suggestedFolders()).toEqual([
      { kind: "documents", path: join(home, "Documents") },
    ]);
  });
});
