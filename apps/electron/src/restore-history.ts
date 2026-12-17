import { randomUUID } from "node:crypto";
import { platform } from "node:os";
import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { collections } from "@electron/db";
import { log } from "@electron/log";
import { globalConfigDirectory } from "@electron/path";
import { store } from "@electron/store";
import { safeStorage } from "electron";
import Store from "electron-store";
import { z } from "zod";

const ZRecord = z.object({
  id: z.uuid(),
  accountId: z.string().min(1),
  vaultId: z.string().min(1),
  status: z.enum([
    "COMPLETE",
    "CLEANUP_NEEDED",
    "PARTIAL",
    "FAILED",
    "CANCELED",
    "UNKNOWN",
  ]),
  progress: z.number().min(0).max(1),
  files: z.number().int().nonnegative().optional(),
  directories: z.number().int().nonnegative().optional(),
  startedAt: z.number().int().nonnegative(),
  finishedAt: z.number().int().nonnegative().optional(),
  encryptedDetails: z.string().optional(),
});
const ZDetails = z.object({
  destination: z.string(),
  label: z.string().optional(),
});

type Stored = z.infer<typeof ZRecord>;
type Details = z.infer<typeof ZDetails>;
export type RestoreResult = Stored["status"];
type ActiveStatus = "RUNNING" | "CANCELING";
export type ReportProgress = (progress: number, status?: ActiveStatus) => void;
type Entry = Omit<Stored, "status"> & { status: ActiveStatus | RestoreResult };
type Restore = Omit<Entry, "accountId" | "encryptedDetails"> & Partial<Details>;

let entries = new Map<string, Entry>();
const details = new Map<string, Partial<Details>>();
let history: Store<{ entries: Stored[] }> | undefined;

export function activeVaultIds(accountId: string) {
  if (
    !accountId ||
    typeof accountId !== "string" ||
    accountId !== (store.get("currentAccountId") ?? LOCAL_ACCOUNT_ID) ||
    (accountId !== LOCAL_ACCOUNT_ID &&
      store.get(`accounts.${accountId}.active`) !== true) ||
    !Object.hasOwn(collections, accountId)
  )
    return;

  const vaults = collections[accountId]?.vault
    .find({ status: "ACTIVE" })
    .fetch();
  return new Set(vaults?.map((vault) => vault.id));
}

function load() {
  if (history) return;
  try {
    const disk = new Store<{ entries: Stored[] }>({
      name: "restore-history",
      cwd: globalConfigDirectory(),
    });
    const saved = disk.get("entries");
    const records = new Map<string, Entry>();
    if (Array.isArray(saved)) {
      for (const raw of saved) {
        const parsed = ZRecord.safeParse(raw);
        if (parsed.success) records.set(parsed.data.id, parsed.data);
      }
    }
    // Merge newer in-memory restores after the records already on disk.
    for (const [id, entry] of entries) records.set(id, entry);
    entries = records;
    history = disk;
  } catch {
    log.warn("Could not read restore history");
  }
}

function active(status: Entry["status"]): status is ActiveStatus {
  return status === "RUNNING" || status === "CANCELING";
}

function save(dismissed?: Set<string>) {
  load();
  if (!history) return false;
  try {
    const records: Stored[] = [];
    for (const entry of entries.values()) {
      if (dismissed?.has(entry.id)) continue;
      // The Core stops with the app. A restart cannot confirm an in-flight result.
      records.push({
        ...entry,
        status: active(entry.status) ? "UNKNOWN" : entry.status,
      });
    }
    history.set("entries", records);
    return true;
  } catch {
    log.warn("Could not write restore history");
    return false;
  }
}

function canEncrypt() {
  if (!safeStorage.isEncryptionAvailable()) return false;
  if (platform() !== "linux") return true;
  // The app also enables Electron's basic_text fallback for other preferences.
  return ["gnome_libsecret", "kwallet", "kwallet5", "kwallet6"].includes(
    safeStorage.getSelectedStorageBackend(),
  );
}

function encrypt(value: Details) {
  try {
    if (canEncrypt())
      return safeStorage
        .encryptString(JSON.stringify(value))
        .toString("base64");
  } catch {
    // Keep private details in memory when the OS key store is unavailable.
  }
}

function privateDetails({ id, encryptedDetails }: Entry) {
  const cached = details.get(id);
  if (cached) return cached;
  if (!encryptedDetails) return;
  try {
    if (!canEncrypt()) return;
    const decoded = safeStorage.decryptString(
      Buffer.from(encryptedDetails, "base64"),
    );
    const value = ZDetails.parse(JSON.parse(decoded));
    details.set(id, value);
    return value;
  } catch {
    // The local key may have changed since this restore ran.
    details.set(id, {});
  }
}

export function queueRestore(
  accountId: string,
  {
    vaultId,
    files,
    directories,
    destination,
    label,
  }: Details & Pick<Stored, "vaultId" | "files" | "directories">,
  run: (report: ReportProgress) => Promise<RestoreResult>,
) {
  const id = randomUUID();
  const value = { destination, label };
  const entry: Entry = {
    id,
    accountId,
    vaultId,
    files,
    directories,
    status: "RUNNING",
    progress: 0,
    startedAt: Date.now(),
    encryptedDetails: encrypt(value),
  };
  entries.set(id, entry);
  details.set(id, value);
  save();

  queueMicrotask(async () => {
    try {
      entry.status = await run((fraction, state = "RUNNING") => {
        entry.status = state;
        // Reaching the item count doesn't mean the task has finished.
        entry.progress = Math.max(0, Math.min(0.99, fraction || 0));
      });
    } catch {
      entry.status = "FAILED";
    }
    if (entry.status === "COMPLETE") entry.progress = 1;
    entry.finishedAt = Date.now();
    save();
  });
}

export async function listRestores({
  accountId,
}: {
  accountId: string;
}): Promise<Restore[]> {
  const vaults = activeVaultIds(accountId);
  if (!vaults?.size) return [];
  // The store may have been unavailable for the entire restore.
  if (!history && entries.size) save();
  else load();
  const result: Restore[] = [];
  for (const entry of entries.values()) {
    if (entry.accountId !== accountId || !vaults.has(entry.vaultId)) continue;
    const { accountId: _, encryptedDetails: __, ...summary } = entry;
    result.push({ ...summary, ...privateDetails(entry) });
  }
  return result.reverse();
}

export async function dismissRestores({
  accountId,
  ids,
}: {
  accountId: string;
  ids: string[];
}) {
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string"))
    throw new TypeError("Invalid restore IDs");
  const vaults = activeVaultIds(accountId);
  if (!vaults?.size) return;
  load();
  const dismissed = new Set<string>();
  for (const id of ids) {
    const entry = entries.get(id);
    if (
      entry?.accountId === accountId &&
      vaults.has(entry.vaultId) &&
      !active(entry.status)
    )
      dismissed.add(id);
  }
  if (!dismissed.size) return;
  if (!save(dismissed)) throw new Error("Could not dismiss restores");
  for (const id of dismissed) {
    entries.delete(id);
    details.delete(id);
  }
}
