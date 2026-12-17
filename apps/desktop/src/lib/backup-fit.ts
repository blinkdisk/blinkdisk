import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_STORAGE } from "@blinkdisk/constants/space";
import type { VaultHealth } from "@desktop/lib/backup-health";
export type ComparisonSpace = {
  capacity: number;
  used: number;
  trialEndsAt?: Date | string | null;
};

export function estimateBackupFit(
  health: VaultHealth | null | undefined,
  space?: ComparisonSpace | null,
) {
  if (!health || health.isUnavailable) return { state: "unavailable" } as const;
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

  const capacity = space?.capacity ?? TRIAL_STORAGE;
  const used = space?.used ?? 0;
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
    trial: !space || !!space.trialEndsAt,
    planIndex,
  } as const;
}
