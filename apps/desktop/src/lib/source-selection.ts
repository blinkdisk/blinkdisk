import type { SourceType } from "@blinkdisk/schemas/source";
import { getDraftPolicyUserName } from "@desktop/lib/policy-target";
import type { RawSource } from "@desktop/lib/source";
import { vaultApi } from "@desktop/lib/vault";

type Selection =
  | { path: string; type: SourceType; name: string }
  | {
      error: "multiple" | "unreadable" | "unavailable" | "duplicate" | "draft";
    };

function comparablePath(path: string, windows: boolean) {
  const normalized = windows ? path.replaceAll("\\", "/").toLowerCase() : path;
  return normalized.replace(/\/+$/, "");
}

export async function inspectSource(
  vaultId: string | undefined,
  path: string,
): Promise<Selection> {
  if (!vaultId) return { error: "unavailable" };
  if (!path) return { error: "unreadable" };

  let type: SourceType;
  let name: string;
  try {
    [type, name] = await Promise.all([
      window.electron.fs.sourceType(path),
      window.electron.path.basename(path),
    ]);
  } catch {
    return { error: "unreadable" };
  }

  // Creating an existing source replaces its policy. Check the current local
  // profile, including unfinished policies, before either action can save.
  try {
    const { data } = await vaultApi(vaultId).get<{
      localHost: string;
      localUsername: string;
      sources: Pick<RawSource, "source">[];
    }>("/api/v1/sources");
    const host = data.localHost || window.electron.os.hostName(vaultId);
    const user = data.localUsername || window.electron.os.userName(vaultId);
    if (!host || !user) return { error: "unavailable" };
    const draft = getDraftPolicyUserName(user);
    const windows = window.electron.os.platform() === "win32";
    const key = comparablePath(path, windows);
    for (const { source } of data.sources) {
      if (source.host !== host || comparablePath(source.path, windows) !== key)
        continue;
      if (source.userName === user) return { error: "duplicate" };
      if (source.userName === draft) return { error: "draft" };
    }
  } catch {
    return { error: "unavailable" };
  }

  return { path, type, name: name || path };
}

export async function inspectDrop(
  vaultId: string,
  files?: ArrayLike<File>,
): Promise<Selection> {
  if (!files?.length || !files[0]) return { error: "unreadable" };
  if (files.length > 1) return { error: "multiple" };
  try {
    return inspectSource(vaultId, window.electron.fs.getPathFromFile(files[0]));
  } catch {
    return { error: "unreadable" };
  }
}
