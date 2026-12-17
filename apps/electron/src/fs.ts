import * as fsPromises from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import type { SourceType } from "@blinkdisk/schemas/source";
import { app } from "electron";
import pLimit from "p-limit";

// Count .asar archives as files, just like the backup engine does.
const originalFs = process.getBuiltinModule("original-fs") as
  | typeof import("node:fs")
  | undefined;
const fs = originalFs?.promises ?? fsPromises;
const limitScans = pLimit(2);
const scans = new Map<string, Promise<number>>();
const FILE_BATCH_SIZE = 32;

const SUGGESTED_FOLDER_KINDS = [
  "documents",
  "pictures",
  "desktop",
  "videos",
  "music",
  "downloads",
] as const;

export type SuggestedFolderKind = (typeof SUGGESTED_FOLDER_KINDS)[number];

export type SuggestedFolder = {
  kind: SuggestedFolderKind;
  path: string;
};

export async function fileExists(path: string) {
  try {
    await fs.access(path, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function measureFolder(root: string) {
  let bytes = 0;
  const directories: string[] = [];
  const files: string[] = [];

  async function countFiles() {
    const stats = await Promise.all(files.map((file) => fs.lstat(file)));
    for (const file of stats) {
      if (file.isFile()) bytes += file.size;
    }
    files.length = 0;
  }

  let directory: string | undefined = root;
  while (directory) {
    if (!(await fs.lstat(directory)).isDirectory())
      throw new Error("Expected a directory");

    const entries = await fs.opendir(directory);
    for await (const entry of entries) {
      if (entry.isDirectory()) directories.push(join(directory, entry.name));
      if (!entry.isFile()) continue;
      files.push(join(directory, entry.name));
      if (files.length === FILE_BATCH_SIZE) await countFiles();
    }
    directory = directories.pop();
  }

  if (files.length) await countFiles();
  if (!Number.isSafeInteger(bytes)) throw new Error("Folder size too large");
  return bytes;
}

export async function folderSize(path: string): Promise<number> {
  if (!isAbsolute(path)) throw new Error("Expected an absolute folder path");
  const root = resolve(path);
  const pending = scans.get(root);
  if (pending) return pending;

  const scan = limitScans(async () => {
    try {
      return await measureFolder(root);
    } catch {
      // Filesystem errors can include private paths. Don't expose those over IPC.
      throw new Error("Unable to measure folder");
    } finally {
      scans.delete(root);
    }
  });
  scans.set(root, scan);
  return scan;
}

export async function sourceType(path: string): Promise<SourceType> {
  if (!isAbsolute(path)) throw new Error("Expected an absolute source path");
  const stats = await fs.lstat(path);
  // The backup stores the link itself. access() would follow its target.
  if (stats.isSymbolicLink()) return "symlink";
  if (!stats.isDirectory() && !stats.isFile())
    throw new Error("Unsupported source type");
  await fs.access(path, fs.constants.R_OK);
  if (stats.isDirectory()) return "directory";
  return "file";
}

export async function sourceSize(path: string): Promise<number> {
  const type = await sourceType(path);
  if (type === "directory") return folderSize(path);
  return (await fs.lstat(path)).size;
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    const stats = await fs.lstat(path);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

export async function suggestedFolders() {
  const home = app.getPath("home");
  const folders: SuggestedFolder[] = [];

  for (const kind of SUGGESTED_FOLDER_KINDS) {
    let path: string;

    try {
      path = app.getPath(kind);
    } catch {
      // Not every platform defines every user folder.
      continue;
    }

    // Unconfigured XDG user dirs fall back to the home directory.
    if (path === home || folders.some((folder) => folder.path === path))
      continue;

    if (await isDirectory(path)) folders.push({ kind, path });
  }

  return folders;
}
