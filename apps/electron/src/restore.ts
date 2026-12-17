import { chmod, readdir, symlink } from "node:fs/promises";
import { platform } from "node:os";
import { dirname, join } from "node:path";
import type { ZRestoreDirectoryType } from "@blinkdisk/schemas/directory";
import { isValidPathComponent } from "@blinkdisk/utils/path-component";
import { fileExists } from "@electron/fs";
import {
  activeVaultIds,
  queueRestore,
  type ReportProgress,
  type RestoreResult,
} from "@electron/restore-history";
import { fetchVault } from "@electron/vault/fetch";
import { getVault } from "@electron/vault/manage";
import type { VaultInstance } from "@electron/vault/types";
import { window } from "@electron/window";
import { app, dialog } from "electron";
import pLimit from "p-limit";

export { dismissRestores, listRestores } from "@electron/restore-history";

function restoreVault(accountId: string, vaultId: string) {
  if (!activeVaultIds(accountId)?.has(vaultId))
    throw new Error("VAULT_NOT_FOUND");
  return getVault(vaultId);
}

type RestoreTask = {
  id?: string;
  status?: string;
  counters?: Record<string, { value: number }> | null;
  error?: string;
};

export type RestoreItem = {
  objectId: string;
  name: string;
  type: "FILE" | "SYMLINK" | "DIRECTORY";
};

export function splitFileName(name: string): {
  baseName: string;
  extension: string;
} {
  const parts = name.split(".");
  if (parts.length > 1) {
    return {
      baseName: parts.slice(0, -1).join("."),
      extension: parts.at(-1) || "",
    };
  }
  return { baseName: name, extension: "" };
}

export function generateDuplicateName(
  baseName: string,
  extension: string,
  counter: number,
): string {
  return `${baseName} (${counter})${extension ? `.${extension}` : ""}`;
}

async function restore(
  item: RestoreItem,
  directory: string,
  vault: VaultInstance,
  onProgress?: ReportProgress,
): Promise<RestoreResult> {
  if (!isValidPathComponent(item.name, platform())) return "FAILED";
  let path = join(directory, item.name);
  const pathExists = await fileExists(path);

  if (pathExists) {
    const { baseName: fileBaseName, extension: fileExtension } = splitFileName(
      item.name,
    );

    let counter = 1;
    while (true) {
      const newPath = join(
        directory,
        generateDuplicateName(fileBaseName, fileExtension, counter++),
      );

      const exists = await fileExists(newPath);
      if (!exists) {
        path = newPath;
        break;
      }
    }
  }

  if (item.type === "DIRECTORY") {
    const res = (await fetchVault(vault, {
      method: "POST",
      path: `/api/v1/restore`,
      data: {
        root: item.objectId,
        options: {
          incremental: false,
          ignoreErrors: true,
          restoreDirEntryAtDepth: 1000000,
          minSizeForPlaceholder: 1000000,
        },
        fsOutput: {
          targetPath: path,
          skipOwners: false,
          skipPermissions: false,
          skipTimes: false,
          ignorePermissionErrors: true,
          overwriteFiles: false,
          overwriteDirectories: false,
          overwriteSymlinks: false,
          writeFilesAtomically: false,
          writeSparseFiles: false,
        },
      },
    })) as RestoreTask;

    const result = await waitForRestore(vault, res, item.objectId, onProgress);
    if (!res?.id || result === "UNKNOWN") return result;
    return finishFolder(path, result, false);
  } else if (item.type === "SYMLINK") {
    const res = (await fetchVault(vault, {
      method: "GET",
      path: `/api/v1/objects/${item.objectId}`,
      search: {
        fname: item.name,
      },
      raw: true,
    })) as string;

    if (!res) return "FAILED";
    await symlink(res, path);
  } else {
    const result = await fetchVault(vault, {
      method: "GET",
      path: `/api/v1/objects/${item.objectId}`,
      search: {
        fname: item.name,
      },
      filePath: path,
    });
    if (result === "CLEANUP_NEEDED") return result;
  }
  return "COMPLETE";
}

type RestoreScope = {
  accountId: string;
  vaultId: string;
};

async function chooseDestination(
  accountId: string,
  vaultId: string,
  dialogTitle: string,
) {
  if (!window) throw new Error("WINDOW_NOT_INITIALIZED");
  restoreVault(accountId, vaultId);

  try {
    const result = await dialog.showOpenDialog(window, {
      defaultPath: app.getPath("downloads"),
      properties: ["openDirectory"],
      title: dialogTitle,
    });
    if (!result.canceled) return result.filePaths[0];
  } catch {
    throw new Error("Could not select restore destination");
  }
}

export async function restoreSingle({
  accountId,
  item,
  vaultId,
  dialogTitle,
}: RestoreScope & {
  item: RestoreItem;
  dialogTitle: string;
}) {
  const destination = await chooseDestination(accountId, vaultId, dialogTitle);
  if (!destination) return false;
  // The account or vault may have changed while the native picker was open.
  const vault = restoreVault(accountId, vaultId);

  queueRestore(
    accountId,
    {
      destination,
      label: item.name,
      files: item.type !== "DIRECTORY" ? 1 : 0,
      directories: item.type === "DIRECTORY" ? 1 : 0,
      vaultId,
    },
    (report) => restore(item, destination, vault, report),
  );

  return true;
}

export async function restoreMultiple({
  accountId,
  vaultId,
  items,
  dialogTitle,
}: RestoreScope & {
  items: RestoreItem[];
  dialogTitle: string;
}) {
  if (!items.length) return false;
  const directory = await chooseDestination(accountId, vaultId, dialogTitle);
  if (!directory) return false;
  const vault = restoreVault(accountId, vaultId);

  queueRestore(
    accountId,
    {
      destination: directory,
      label: items.length === 1 ? items[0]?.name : undefined,
      files: items.filter((item) => item.type !== "DIRECTORY").length,
      directories: items.filter((item) => item.type === "DIRECTORY").length,
      vaultId,
    },
    async (report) => {
      const limit = pLimit(10);
      let settled = 0;
      const results = await Promise.all(
        items.map((item) =>
          limit(async () => {
            const result = await restore(item, directory, vault).catch(
              () => "FAILED" as const,
            );
            report(++settled / items.length);
            return result;
          }),
        ),
      );

      if (results.includes("UNKNOWN")) return "UNKNOWN";
      const cleanupNeeded = results.includes("CLEANUP_NEEDED");
      if (
        results.every(
          (result) => result === "COMPLETE" || result === "CLEANUP_NEEDED",
        )
      )
        return cleanupNeeded ? "CLEANUP_NEEDED" : "COMPLETE";
      if (
        cleanupNeeded ||
        results.includes("COMPLETE") ||
        results.includes("PARTIAL")
      )
        return "PARTIAL";
      return results.includes("FAILED") ? "FAILED" : "CANCELED";
    },
  );

  return true;
}

export async function restoreDirectory({
  accountId,
  vaultId,
  objectId,
  label,
  options,
}: RestoreScope & {
  objectId: string;
  label?: string;
  options: ZRestoreDirectoryType;
}) {
  const vault = restoreVault(accountId, vaultId);

  queueRestore(
    accountId,
    {
      label,
      destination:
        options.type === "UNPACKED"
          ? options.directoryPath
          : dirname(options.filePath),
      files: 0,
      directories: 1,
      vaultId,
    },
    async (report) => {
      const res = (await fetchVault(vault, {
        method: "POST",
        path: `/api/v1/restore`,
        data: {
          root: objectId,
          options: {
            incremental: false,
            ignoreErrors: true,
            restoreDirEntryAtDepth: 1000000,
            minSizeForPlaceholder: 1000000,
          },
          ...(options.type === "ZIP"
            ? {
                zipFile: options.filePath,
                uncompressedZip: !options.compress,
              }
            : {
                fsOutput: {
                  targetPath: options.directoryPath,
                  skipOwners: false,
                  skipPermissions: false,
                  skipTimes: false,
                  ignorePermissionErrors: true,
                  overwriteFiles: true,
                  overwriteDirectories: true,
                  overwriteSymlinks: true,
                  writeFilesAtomically: false,
                  writeSparseFiles: false,
                },
              }),
        },
      })) as RestoreTask;
      const result = await waitForRestore(vault, res, objectId, report);
      if (options.type === "ZIP" || !res?.id || result === "UNKNOWN")
        return result;
      return finishFolder(options.directoryPath, result, true);
    },
  );

  return true;
}

function terminalStatus(task: RestoreTask): RestoreResult | undefined {
  if (task.status === "FAILED" || task.status === "CANCELED")
    return task.status;
  if (task.status === "SUCCESS") {
    return task.counters?.["Ignored Errors"]?.value ||
      task.counters?.["Skipped Files"]?.value
      ? "PARTIAL"
      : "COMPLETE";
  }
}

async function waitForRestore(
  vault: VaultInstance,
  started: RestoreTask,
  objectId: string,
  report?: ReportProgress,
): Promise<RestoreResult> {
  if (!started?.id) return started?.error ? "FAILED" : "UNKNOWN";
  const immediate = terminalStatus(started);
  if (immediate) return immediate;
  const total = report
    ? await getDirectoryItemCount(vault, objectId).catch(() => 0)
    : 0;

  while (true) {
    const task = (await fetchVault(vault, {
      method: "GET",
      path: `/api/v1/tasks/${started.id}`,
    }).catch(() => undefined)) as RestoreTask | undefined;
    if (!task) return "UNKNOWN";
    const result = terminalStatus(task);
    if (result) return result;
    if (task.status !== "RUNNING" && task.status !== "CANCELING")
      return "UNKNOWN";

    if (report) {
      const count =
        (task.counters?.["Restored Files"]?.value || 0) +
        (task.counters?.["Restored Directories"]?.value || 0) +
        (task.counters?.["Restored Symlinks"]?.value || 0) +
        (task.counters?.["Skipped Files"]?.value || 0);
      report(total > 0 ? count / total : 0, task.status);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

// Work around missing parent folder permissions in Kopia (kopia/kopia#4324).
async function finishFolder(
  path: string,
  result: RestoreResult,
  includeChildren: boolean,
): Promise<RestoreResult> {
  try {
    await chmod(path, 0o755);
    if (includeChildren) {
      const entries = await readdir(path, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        try {
          await chmod(join(path, entry.name), 0o755);
        } catch {
          if (result === "COMPLETE") result = "PARTIAL";
        }
      }
    }
  } catch {
    if (result === "COMPLETE") return "PARTIAL";
  }
  return result;
}

async function getDirectoryItemCount(vault: VaultInstance, objectId: string) {
  const stats = (await fetchVault(vault, {
    method: "GET",
    path: `/api/v1/objects/${objectId}`,
  })) as {
    summary: {
      files: number;
      symlinks: number;
      dirs: number;
    };
  };

  return (
    (stats?.summary?.files || 0) +
    (stats?.summary?.symlinks || 0) +
    (stats?.summary?.dirs || 0)
  );
}

export async function checkEmpty({ directoryPath }: { directoryPath: string }) {
  try {
    const files = await readdir(directoryPath);
    return files.length === 0;
  } catch {
    throw new Error("Could not check restore destination");
  }
}
