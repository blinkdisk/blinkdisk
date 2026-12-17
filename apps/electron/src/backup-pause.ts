import {
  readBackupSensors,
  watchBackupSensors,
} from "@electron/backup-sensors";
import { store } from "@electron/store";
import { updateVaultPauses } from "@electron/vault/backup-pause";
import { sendWindow } from "@electron/window";

export type BackupPausePreferences = {
  pauseOnBattery: boolean;
  pauseOnMetered: boolean;
  until: number | "indefinite" | null;
};

export type BackupPauseState = BackupPausePreferences & {
  onBattery: boolean | null;
  metered: boolean | null;
  error: boolean;
};

const key = "preferences.backupPause";
let preferences: BackupPausePreferences = {
  pauseOnBattery: false,
  pauseOnMetered: false,
  until: null,
};
let state: BackupPauseState = {
  ...preferences,
  onBattery: null,
  metered: null,
  error: false,
};
let revision = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let stopWatching: (() => void) | undefined;
let updateTray: (() => void) | undefined;

function activePause(value: unknown): value is number | "indefinite" {
  if (value === "indefinite") return true;
  const now = Date.now();
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value > now &&
    value <= now + 24 * 60 * 60 * 1000
  );
}

function publish(next: BackupPauseState) {
  if (
    (Object.keys(next) as (keyof BackupPauseState)[]).every(
      (key) => next[key] === state[key],
    )
  )
    return;
  state = next;
  sendWindow("backupPause.change", state);
  updateTray?.();
}

function sensors() {
  return {
    battery: preferences.pauseOnBattery,
    metered: preferences.pauseOnMetered,
  };
}

function watch() {
  stopWatching?.();
  stopWatching = watchBackupSensors(refresh, sensors());
}

async function refresh(sample = true) {
  const version = ++revision;
  clearTimeout(timer);
  const { battery, metered } = sensors();
  let reading = { onBattery: state.onBattery, metered: state.metered };
  if (sample && (battery || metered)) {
    try {
      reading = await readBackupSensors({ battery, metered });
    } catch {
      reading = { onBattery: null, metered: null };
    }
    if (version !== revision) return;
  }

  if (preferences.until !== null && !activePause(preferences.until)) {
    preferences = { ...preferences, until: null };
    // Resume even if the settings file cannot be updated. Startup also
    // checks the deadline before starting any engine.
    try {
      store.set(key, preferences);
    } catch {}
  }
  const { until } = preferences;
  const onBattery = battery ? reading.onBattery : null;
  const onMetered = metered ? reading.metered : null;
  const local = until ? "all" : onBattery ? "scheduled" : "off";
  const network = onMetered && !until ? "scheduled" : local;
  publish({
    ...preferences,
    onBattery,
    metered: onMetered,
    error: state.error,
  });

  // Recheck the wall clock after sleep and time changes. Sensors can also
  // miss notifications when the OS changes networks without reconnecting.
  if (typeof until === "number" || battery || metered) {
    const delay =
      typeof until === "number" ? Math.min(until - Date.now(), 60_000) : 60_000;
    timer = setTimeout(refresh, delay);
  }
  await updateVaultPauses({ local, network }, (error) =>
    publish({ ...state, error }),
  );
}

export async function initializeBackupPause(onChange: () => void) {
  updateTray = onChange;
  const saved = store.get(key) as Partial<BackupPausePreferences> | undefined;
  preferences = {
    pauseOnBattery: saved?.pauseOnBattery === true,
    pauseOnMetered: saved?.pauseOnMetered === true,
    until: activePause(saved?.until) ? saved.until : null,
  };
  await refresh();
  if (updateTray === onChange) watch();
}

export function stopBackupPause() {
  revision++;
  clearTimeout(timer);
  stopWatching?.();
  stopWatching = undefined;
  updateTray = undefined;
}

export function getBackupPause() {
  return state;
}

export async function setBackupPause(patch: Partial<BackupPausePreferences>) {
  if (
    !patch ||
    typeof patch !== "object" ||
    Array.isArray(patch) ||
    Object.keys(patch).length === 0 ||
    !Object.entries(patch).every(([name, value]) => {
      if (name === "until") return value === null || activePause(value);
      return (
        (name === "pauseOnBattery" || name === "pauseOnMetered") &&
        typeof value === "boolean"
      );
    })
  )
    throw new TypeError("Invalid backup pause setting");

  const next = { ...preferences, ...patch };
  try {
    store.set(key, next);
  } catch {
    throw new Error("Could not save backup pause settings");
  }
  const changed =
    preferences.pauseOnBattery !== next.pauseOnBattery ||
    preferences.pauseOnMetered !== next.pauseOnMetered;
  preferences = next;
  if (changed) watch();
  await refresh(changed || !next.until);
  return state;
}
