import { sourceTypeFromKopiaEntryType } from "@blinkdisk/schemas/source";
import type { CoreBackupItem } from "@desktop/hooks/queries/core/use-backup-list";
import type { CoreSourceItem } from "@desktop/hooks/queries/core/use-source-list";

export function getBackupSourceType(
  backup: CoreBackupItem,
  source: CoreSourceItem,
) {
  return sourceTypeFromKopiaEntryType(backup.rootEntryType) ?? source.type;
}

export function getBackupDisplayName(backup: {
  description: string;
  startTime: string;
}): string {
  if (backup.description) return backup.description;
  return formatBackupDate(backup);
}

export function formatBackupDate(backup: { startTime: string }): string {
  return new Date(backup.startTime).toLocaleString(undefined, {
    timeStyle: "short",
    dateStyle: "short",
  });
}
