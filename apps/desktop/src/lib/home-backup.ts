import { getErrorCode } from "@blinkdisk/utils/error";
import type { VaultHealth } from "@desktop/lib/backup-health";
import { getBackupStartCoordinator } from "@desktop/lib/backup-start-latch";
import { startBackup } from "@desktop/lib/start-backup";

type HomeVault = {
  id: string;
  refresh: () => Promise<{ data?: VaultHealth | null; isError: boolean }>;
  canStart: () => boolean;
};

export async function backUpHomeVault({ id, refresh, canStart }: HomeVault) {
  const coordinator = getBackupStartCoordinator(id);
  if (coordinator.get()) return "busy";
  if (!canStart()) return "unavailable";

  // The card may still be showing the previous poll, including a cached
  // result from before the drive was unplugged or a scheduled run started.
  const { data, isError } = await refresh();
  if (isError || !data?.localProfile) return "unavailable";
  const { localProfile } = data;
  if (!data.localSources.length) return "empty";
  const localSources = data.localSources.filter(
    (source) => !source.policyPaused,
  );
  if (!localSources.length) return "policyPaused";
  if (localSources.some(({ status }) => status === "PAUSED")) return "paused";
  if (!canStart()) return "unavailable";
  if (
    localSources.some(
      ({ status }) => status === "PENDING" || status === "UPLOADING",
    )
  )
    return "busy";
  if (localSources.some(({ status }) => status !== "IDLE"))
    return "unavailable";
  if (!coordinator.begin(localSources)) return "busy";

  try {
    const { data: result } = await startBackup(id, localProfile);
    const accepted = localSources.filter(
      ({ id }) => result.sources[id]?.success,
    );
    if (accepted.length !== localSources.length) {
      // Rejected sources won't get a new task. Wait only for the ones the
      // engine accepted, so the retry button doesn't stall on the watchdog.
      coordinator.release();
      if (!accepted.length) return "unavailable";
      if (coordinator.begin(accepted)) coordinator.settle();
      // The core omits sources paused between the preflight and the upload.
      // Only treat an omitted source as intentional after confirming its policy.
      const omitted = localSources.filter(({ id }) => !result.sources[id]);
      if (
        omitted.length + accepted.length === localSources.length &&
        canStart()
      ) {
        const latest = await refresh().catch(() => undefined);
        if (
          latest &&
          !latest.isError &&
          omitted.every(({ id }) =>
            latest.data?.localSources.some(
              (source) => source.id === id && source.policyPaused,
            ),
          )
        )
          return "started";
      }
      return "partial";
    }
    coordinator.settle();
    return "started";
  } catch (error) {
    coordinator.release();
    if (getErrorCode(error) === "BACKUPS_PAUSED") return "paused";
    return "unavailable";
  }
}
