import { log } from "@electron/log";
import { getBackupNotificationPermission } from "@electron/notification-permission";
import { globalConfigDirectory, platform } from "@electron/path";
import { store } from "@electron/store";
import { focusWindow } from "@electron/window";
import { Notification } from "electron";
import Store from "electron-store";

type Preferences = {
  failed: boolean;
  partial: boolean;
  reminders: boolean;
};

const preferencesKey = "preferences.backupNotifications";

export function getBackupNotifications(): Preferences {
  try {
    const saved = store.get(preferencesKey) as Partial<Preferences> | undefined;
    return {
      failed: saved?.failed !== false,
      partial: saved?.partial === true,
      reminders: saved?.reminders !== false,
    };
  } catch {
    throw new Error("Could not read notification preferences");
  }
}

export function setBackupNotifications(key: unknown, enabled: unknown) {
  if (
    (key !== "failed" && key !== "partial" && key !== "reminders") ||
    typeof enabled !== "boolean"
  )
    throw new TypeError("Invalid notification preference");

  const updated = { ...getBackupNotifications(), [key]: enabled };
  try {
    store.set(preferencesKey, updated);
    return updated;
  } catch {
    throw new Error("Could not save notification preferences");
  }
}

type Problem = "FAILED" | "PARTIAL";
export type BackupEvent = {
  source: string;
  status: Problem | "SUCCESS" | "REMOVED";
  id: string;
};
type Alert = {
  id: string;
  status: Problem;
  reminded: boolean;
  triggeredAt: number;
};

const day = 24 * 60 * 60 * 1000;
const pending = new Map<string, Alert>();
let timer: ReturnType<typeof setTimeout> | undefined;
let nextBatchAt = 0;
let history: Store<Record<string, Alert>> | undefined;
let episodes: Record<string, Alert> | undefined;
let clickState: "starting" | "requested" | "ready" = "starting";

// Vaults can finish a backup before the app protocol and initial window exist.
export function enableBackupNotificationClicks() {
  const requested = clickState === "requested";
  clickState = "ready";
  if (requested) focusWindow();
}

// Keep only unresolved incidents on this device, outside the renderer's store.
function activeEpisodes() {
  if (!episodes) {
    try {
      history = new Store<Record<string, Alert>>({
        name: "backup-alerts",
        cwd: globalConfigDirectory(),
      });
      episodes = history.store;
    } catch {
      log.warn("Could not read backup notification history");
      episodes = {};
    }
  }
  return episodes;
}

function saveHistory() {
  try {
    if (history && episodes) history.store = episodes;
  } catch {
    log.warn("Could not save backup notification history");
  }
}

function eligible({ status, reminded }: Alert, settings: Preferences) {
  if (status === "PARTIAL") return settings.partial;
  return settings.failed && (!reminded || settings.reminders);
}

export function handleBackupEvent({ source, status, id }: BackupEvent) {
  const active = activeEpisodes();
  // Batching must not shift the next reminder past an exact daily or weekly run.
  if (pending.get(source)?.status === status) return;
  pending.delete(source);
  if (status === "SUCCESS" || status === "REMOVED") {
    if (active[source]) {
      delete active[source];
      saveHistory();
    }
    return;
  }

  const previous = active[source];
  // A partial backup never repeats or resets a full failure's cooldown.
  if (previous?.id === id || (previous && status === "PARTIAL")) return;
  const reminded = previous?.status === "FAILED";
  const now = Date.now();
  if (
    reminded &&
    now < previous.triggeredAt + (previous.reminded ? 7 : 3) * day
  )
    return;
  const alert = { id, status, reminded, triggeredAt: now };
  try {
    if (!eligible(alert, getBackupNotifications())) return;
  } catch {
    log.warn("Could not check backup notification preferences");
    return;
  }

  pending.set(source, alert);
  scheduleBatch();
}

function scheduleBatch() {
  // Group failures from a single run across vaults and limit bursts to one per minute.
  if (!timer && pending.size)
    timer = setTimeout(showBatch, Math.max(2_000, nextBatchAt - Date.now()));
}

async function showBatch() {
  // Electron's macOS presenter can request authorization when first created.
  // Keep the queue live during the lookup so recoveries can still cancel alerts.
  if (platform === "mac" && pending.size) {
    const checking = new Map(pending);
    if ((await getBackupNotificationPermission()) !== "authorized") {
      for (const [source, event] of checking) {
        if (pending.get(source) === event) pending.delete(source);
      }
      timer = undefined;
      scheduleBatch();
      return;
    }
  }
  timer = undefined;
  const active = activeEpisodes();
  const previous = new Map<string, Alert | undefined>();
  const batch = new Map(pending);
  pending.clear();

  function failed() {
    log.warn("Could not show a backup notification");
    for (const [source, old] of previous) {
      if (active[source]?.id !== batch.get(source)?.id) continue;
      if (old) active[source] = old;
      else delete active[source];
    }
    saveHistory();
  }

  try {
    if (!batch.size || !Notification.isSupported()) return;
    const settings = getBackupNotifications();
    for (const [source, event] of batch) {
      if (!eligible(event, settings)) batch.delete(source);
    }
    const first = batch.values().next().value;
    if (!first) return;
    const notification = new Notification({
      title:
        batch.size > 1
          ? "Several backups need attention"
          : first.status === "FAILED"
            ? "A backup failed"
            : "Some files couldn’t be backed up",
      body: "Open BlinkDisk to see what happened.",
    });
    notification.once("click", () => {
      if (clickState === "ready") focusWindow();
      else clickState = "requested";
    });
    notification.once("failed", failed);
    for (const [source, event] of batch) {
      previous.set(source, active[source]);
      active[source] = event;
    }
    nextBatchAt = Date.now() + 60_000;
    notification.show();
    saveHistory();
  } catch {
    failed();
  }
}
