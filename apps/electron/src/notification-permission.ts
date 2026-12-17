import { createRequire as createNativeRequire } from "node:module";
import { release } from "node:os";
import { join } from "node:path";
import { APP_ID } from "@blinkdisk/constants/app";
import { platform } from "@electron/path";
import { app, shell } from "electron";

export type BackupNotificationPermission =
  | "notDetermined"
  | "authorized"
  | "denied"
  | "unavailable";

async function permission(
  request: boolean,
): Promise<BackupNotificationPermission> {
  // An unpackaged app would request permission for Electron instead of BlinkDisk.
  if (platform !== "mac" || !app.isPackaged) return "unavailable";
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const native = createNativeRequire(import.meta.url)(
      join(process.resourcesPath, "binaries", "notification-permission.node"),
    ) as (request: boolean) => Promise<unknown>;
    const result = native(request);
    // Bound a stalled system lookup, but let users decide in their own time.
    const status = request
      ? await result
      : await Promise.race([
          result,
          new Promise((resolve) => {
            timeout = setTimeout(() => resolve("unavailable"), 5000);
          }),
        ]);
    if (
      status === "authorized" ||
      status === "denied" ||
      status === "notDetermined"
    )
      return status;
  } catch {
    // A native load error can include the full path to the application.
  } finally {
    clearTimeout(timeout);
  }
  return "unavailable";
}

export function getBackupNotificationPermission() {
  return permission(false);
}

let requesting: Promise<BackupNotificationPermission> | undefined;
export function requestBackupNotificationPermission() {
  requesting ??= getBackupNotificationPermission()
    .then((status) => (status === "notDetermined" ? permission(true) : status))
    .finally(() => {
      requesting = undefined;
    });
  return requesting;
}

export async function openBackupNotificationSettings() {
  if (platform !== "mac") return;
  const pane =
    Number.parseInt(release(), 10) >= 22
      ? "com.apple.Notifications-Settings.extension"
      : "com.apple.preference.notifications";
  try {
    await shell.openExternal(`x-apple.systempreferences:${pane}?id=${APP_ID}`);
  } catch {
    throw new Error("Could not open notification settings");
  }
}
