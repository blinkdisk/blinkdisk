import {
  type SourceType,
  sourceTypeFromKopiaEntryType,
  sourceTypeWithFallback,
} from "@blinkdisk/schemas/source";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";

export function getPathName(path: string) {
  const parts = path.split(/[\\/]+/).filter(Boolean);
  return parts.at(-1) || path;
}

// Compare paths lexically. A symlink and its target are distinct backup sources.
export function sourcePathKey(path: string, windows: boolean) {
  const value = windows ? path.replaceAll("\\", "/").toLowerCase() : path;
  const volume = windows
    ? (value.match(/^(?:[a-z]:|\/\/[^/]+\/[^/]+)/)?.[0] ?? "")
    : "";
  const rest = value.slice(volume.length);
  const rooted = rest.startsWith("/") || volume.startsWith("//");
  const parts: string[] = [];
  for (const part of rest.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (parts.length && parts.at(-1) !== "..") parts.pop();
      else if (!rooted) parts.push(part);
    } else parts.push(part);
  }
  return volume + (rooted ? "/" : "") + parts.join("/");
}

export type RawSource = Omit<CoreSourceItem, "id" | "type"> & {
  type?: SourceType;
};

export function normalizeSource(item: RawSource): CoreSourceItem {
  const { host, userName, path } = item.source;
  return {
    ...item,
    id: buildSourceId({ device: host, user: userName, path }),
    type:
      item.type ??
      sourceTypeFromKopiaEntryType(item.lastSnapshot?.rootEntry?.type) ??
      sourceTypeWithFallback(item.initialSourceType),
  };
}

export type SourceIdParts = {
  device: string;
  user: string;
  path: string;
};

export function buildSourceId({ device, user, path }: SourceIdParts) {
  return `${user}@${device}:${path}`;
}

export function parseSourceId(sourceId: string): SourceIdParts | null {
  const userSeparator = sourceId.indexOf("@");
  const pathSeparator = sourceId.indexOf(":");

  if (
    userSeparator <= 0 ||
    pathSeparator <= 0 ||
    userSeparator >= pathSeparator ||
    pathSeparator >= sourceId.length - 1
  ) {
    return null;
  }

  return {
    user: sourceId.slice(0, userSeparator),
    device: sourceId.slice(userSeparator + 1, pathSeparator),
    path: sourceId.slice(pathSeparator + 1),
  };
}
