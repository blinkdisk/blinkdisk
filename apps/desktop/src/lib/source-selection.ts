import type { SourceType } from "@blinkdisk/schemas/source";
import type { RawSource } from "@desktop/lib/source";
import { vaultApi } from "@desktop/lib/vault";

export type SourceSelection = { path: string; type: SourceType; name: string };
type SelectionError = "unreadable" | "unavailable" | "duplicate" | "draft";
type Selection = SourceSelection | { error: SelectionError };

function comparablePath(path: string, windows: boolean) {
  const normalized = windows ? path.replaceAll("\\", "/").toLowerCase() : path;
  return normalized.replace(/\/+$/, "");
}

async function inspectPath(path: string): Promise<Selection> {
  if (!path) return { error: "unreadable" };

  try {
    const [type, name] = await Promise.all([
      window.electron.fs.sourceType(path),
      window.electron.path.basename(path),
    ]);
    return { path, type, name: name || path };
  } catch {
    return { error: "unreadable" };
  }
}

// Creating an existing source replaces its policy. Include unfinished policies
// for the local profile, and check again on every form submission.
async function existingLocations(vaultId: string) {
  const { data } = await vaultApi(vaultId).get<{
    localHost: string;
    localUsername: string;
    sources: Pick<RawSource, "source">[];
    drafts?: RawSource["source"][];
  }>("/api/v1/sources", { params: { includeDrafts: true } });
  const host = data.localHost || window.electron.os.hostName(vaultId);
  const user = data.localUsername || window.electron.os.userName(vaultId);
  if (!host || !user) return null;
  const windows = window.electron.os.platform() === "win32";
  const locations = new Map<string, "duplicate" | "draft">();
  for (const draft of data.drafts ?? []) {
    if (draft.host === host && draft.userName === user)
      locations.set(comparablePath(draft.path, windows), "draft");
  }
  for (const { source } of data.sources) {
    if (source.host === host && source.userName === user)
      locations.set(comparablePath(source.path, windows), "duplicate");
  }
  return { locations, windows };
}

export async function inspectSource(
  vaultId: string | undefined,
  path: string,
): Promise<Selection> {
  if (!vaultId) return { error: "unavailable" };
  const selection = await inspectPath(path);
  if ("error" in selection) return selection;
  try {
    const existing = await existingLocations(vaultId);
    if (!existing) return { error: "unavailable" };
    const error = existing.locations.get(
      comparablePath(path, existing.windows),
    );
    return error ? { error } : selection;
  } catch {
    return { error: "unavailable" };
  }
}

export async function inspectDrop(
  vaultId: string,
  files?: ArrayLike<File>,
  signal?: AbortSignal,
): Promise<Selection | { items: SourceSelection[]; skipped: number }> {
  if (!files?.length) return { error: "unreadable" };

  // The native FileList is only available during the synchronous drop event.
  const paths = Array.from(files, (file) => {
    try {
      return window.electron.fs.getPathFromFile(file);
    } catch {
      return "";
    }
  });
  if (paths.length === 1) return inspectSource(vaultId, paths[0] ?? "");
  if (!paths.some(Boolean)) return { error: "unreadable" };

  const existing = await existingLocations(vaultId).catch(() => null);
  if (!existing) return { error: "unavailable" };
  const { locations, windows } = existing;

  const pending: string[] = [];
  let reason: SelectionError | undefined;
  for (const path of paths) {
    if (!path) {
      reason ??= "unreadable";
      continue;
    }
    const key = comparablePath(path, windows);
    const conflict = locations.get(key);
    if (conflict) {
      reason ??= conflict;
      continue;
    }
    locations.set(key, "duplicate");
    pending.push(path);
  }

  const items: SourceSelection[] = [];
  const batchSize = 8;
  for (let i = 0; i < pending.length; i += batchSize) {
    if (signal?.aborted) return { error: "unavailable" };
    const batch = await Promise.all(
      pending.slice(i, i + batchSize).map(inspectPath),
    );
    for (const result of batch) {
      if ("error" in result) reason ??= result.error;
      else items.push(result);
    }
  }

  if (!items.length) return { error: reason ?? "unreadable" };
  return { items, skipped: paths.length - items.length };
}
