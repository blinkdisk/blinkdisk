export type CloudBlinkSpace = {
  capacity: number;
  used: number;
  trialEndsAt?: Date | string | null;
};

export function resolveCloudBlinkSpace(
  space: CloudBlinkSpace | null | undefined,
) {
  if (space?.trialEndsAt == null) return { space, trial: "none" } as const;

  const end = new Date(space.trialEndsAt).getTime();
  if (!Number.isFinite(end))
    return { space: undefined, trial: "none" } as const;
  if (end > Date.now()) return { space, trial: "active" } as const;

  // Storage cleanup can lag behind expiry. Keep usage for plan estimates.
  return { space: { ...space, capacity: 0 }, trial: "expired" } as const;
}
