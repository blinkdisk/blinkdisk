import { useBackupList } from "@desktop/hooks/queries/core/use-backup-list";
import { useBackupId } from "@desktop/hooks/use-backup-id";
import { useMemo } from "react";

export function useBackup() {
  const { data: backups, isPending, isError, refetch } = useBackupList();
  const { backupId } = useBackupId();

  const backup = useMemo(() => {
    return backups?.find(
      (backup) =>
        backup.id === backupId &&
        !!backup.rootID &&
        !backup.incomplete &&
        backup.rootEntryType === "d",
    );
  }, [backups, backupId]);

  return { data: backup, isPending, isError, refetch };
}
