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
const batchInterval = 60_000;
const maxRetries = 2;
const pending = new Map<string, { alert: Alert; retries: number }>();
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
  if (status === "SUCCESS" || status === "REMOVED") {
    pending.delete(source);
    if (active[source]) {
      delete active[source];
      saveHistory();
    }
    return;
  }

  // Only an escalation may replace a queued alert before delivery.
  const queued = pending.get(source);
  if (queued && (queued.alert.status === "FAILED" || status === "PARTIAL"))
    return;

  const previous = active[source];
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

  pending.set(source, { alert, retries: 0 });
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
  // A delayed delivery error can move the deadline while this batch is
  // queued, including while macOS is checking notification permissions.
  if (Date.now() < nextBatchAt) {
    scheduleBatch();
    return;
  }
  const active = activeEpisodes();
  const previous = new Map<string, Alert | undefined>();
  const batch = new Map(pending);
  pending.clear();

  function failed() {
    log.warn("Could not show a backup notification");
    for (const [source, { alert, retries }] of batch) {
      if (previous.has(source)) {
        // A delayed OS failure must not undo a recovery or a newer alert.
        if (active[source] !== alert) continue;
        const old = previous.get(source);
        if (old) active[source] = old;
        else delete active[source];
      }
      if (retries < maxRetries && !pending.has(source)) {
        pending.set(source, { alert, retries: retries + 1 });
      }
    }
    if (previous.size) saveHistory();
    nextBatchAt = Date.now() + batchInterval;
    scheduleBatch();
  }

  try {
    if (!batch.size) return;
    const settings = getBackupNotifications();
    for (const [source, { alert }] of batch) {
      if (!eligible(alert, settings)) batch.delete(source);
    }
    const first = batch.values().next().value?.alert;
    if (!first) return;
    if (!Notification.isSupported()) return failed();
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
    for (const [source, { alert }] of batch) {
      previous.set(source, active[source]);
      active[source] = alert;
    }
    nextBatchAt = Date.now() + batchInterval;
    notification.show();
    saveHistory();
  } catch {
    failed();
  }
}
