import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_STORAGE } from "@blinkdisk/constants/space";
import type { VaultHealth } from "@desktop/lib/backup-health";
import {
  type CloudBlinkSpace,
  resolveCloudBlinkSpace,
} from "@desktop/lib/cloudblink-space";

export function estimateBackupFit(
  health: VaultHealth | null | undefined,
  comparison: CloudBlinkSpace | null | undefined,
) {
  const { space, trial } = resolveCloudBlinkSpace(comparison);
  if (space === undefined || !health || health.isUnavailable)
    return { state: "unavailable" } as const;
  if (
    health.hasPending ||
    health.sourcesWithIssues ||
    health.hasUnknownPausedSize
  )
    return { state: "partial" } as const;
  if (
    !health.latest ||
    !Number.isFinite(health.totalSize) ||
    health.totalSize <= 0
  )
    return { state: "empty" } as const;

  const capacity = space === null ? TRIAL_STORAGE : space.capacity;
  const used = space === null ? 0 : space.used;
  const total = used + health.totalSize;
  const planIndex = SUBSCRIPTION_PLANS.findIndex(
    (plan) => plan.storageGB * 1_000_000_000 >= total,
  );
  return {
    state: "ready",
    size: health.totalSize,
    total,
    used,
    capacity,
    remaining: capacity - total,
    trial: space === null || trial === "active",
    planIndex,
  } as const;
}
