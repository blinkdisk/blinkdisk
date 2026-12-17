import { join } from "node:path";
import { BACKUP_PAUSE_MINUTES } from "@blinkdisk/constants/backup";
import {
  type BackupPauseState,
  getBackupPause,
  setBackupPause,
} from "@electron/backup-pause";
import { platform } from "@electron/path";
import { store } from "@electron/store";
import { vaults } from "@electron/vault/manage";
import { focusWindow } from "@electron/window";
import {
  app,
  dialog,
  Menu,
  type MenuItemConstructorOptions,
  nativeImage,
  Tray,
} from "electron";

let tray: Tray | null = null;

const pauseLabels = {
  15: "For 15 minutes",
  60: "For 1 hour",
  240: "For 4 hours",
};

export function createTray() {
  const iconsPath = !app.isPackaged
    ? join("assets", "tray")
    : join(process.resourcesPath, "assets", "tray");

  const fileName =
    platform === "mac"
      ? "mac-Template.png"
      : platform === "win"
        ? "win.ico"
        : "linux.png";

  const trayIcon = nativeImage.createFromPath(join(iconsPath, fileName));

  tray = new Tray(trayIcon);
  refreshTray();
  store.onDidChange("onboarding", refreshTray);

  tray.on("click", () => focusWindow());
  tray.on("double-click", () => focusWindow());
  tray.on("right-click", () => tray?.popUpContextMenu());
}

function pauseStatus({ until, error, onBattery, metered }: BackupPauseState) {
  if (error) return "Could not update all backups";
  if (until === "indefinite") return "Backups paused until you resume";
  if (until)
    return `Backups paused until ${new Date(until).toLocaleTimeString(undefined, { timeStyle: "short" })}`;
  if (onBattery) return "Scheduled backups paused on battery";
  if (metered) return "Scheduled network backups paused";
  return null;
}

async function changePause(until: BackupPauseState["until"]) {
  try {
    const next = await setBackupPause({ until });
    if (next.error)
      dialog.showErrorBox(
        "BlinkDisk",
        "Some backup engines could not apply the change. Check your backup settings in BlinkDisk.",
      );
  } catch {
    dialog.showErrorBox(
      "BlinkDisk",
      "Could not save your backup settings. Please try again.",
    );
  }
}

export function refreshTray() {
  if (!tray || tray.isDestroyed()) return;
  const pause = getBackupPause();
  const { until, onBattery, metered } = pause;
  const onboarding =
    !store.get("onboarding.completedAt") &&
    (store.get("onboarding.startedAt") || Object.keys(vaults).length === 0);
  const menu: MenuItemConstructorOptions[] = [
    { label: "Open", click: () => focusWindow() },
  ];
  const status = pauseStatus(pause);
  if (status) menu.push({ label: status, enabled: false });
  if (until) {
    menu.push({
      label:
        onBattery || metered
          ? until === "indefinite"
            ? "End manual pause"
            : "End timed pause"
          : "Resume backups",
      click: () => changePause(null),
    });
  } else if (!onboarding) {
    menu.push({
      label: "Pause all backups",
      submenu: [
        ...BACKUP_PAUSE_MINUTES.map((minutes) => ({
          label: pauseLabels[minutes],
          click: () => changePause(Date.now() + minutes * 60_000),
        })),
        { type: "separator" },
        { label: "Until I resume", click: () => changePause("indefinite") },
      ],
    });
  }
  menu.push({ label: "Quit", click: () => app.quit() });
  tray.setToolTip(status ? `BlinkDisk · ${status}` : "BlinkDisk");
  tray.setContextMenu(Menu.buildFromTemplate(menu));
}
