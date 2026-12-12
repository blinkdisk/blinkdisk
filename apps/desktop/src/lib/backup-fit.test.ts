import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_STORAGE } from "@blinkdisk/constants/space";
import { estimateBackupFit } from "@desktop/lib/backup-fit";
import { getVaultHealth } from "@desktop/lib/backup-health";

describe("optional CloudBlink size comparison", () => {
  const gb = 1_000_000_000;
  const complete = { ...getVaultHealth([]), latest: 1, totalSize: 40 * gb };

  it("uses the trial only for new spaces, with decimal storage units", () => {
    expect(
      estimateBackupFit({ ...complete, totalSize: TRIAL_STORAGE }),
    ).toMatchObject({
      state: "ready",
      remaining: 0,
      capacity: TRIAL_STORAGE,
      trial: true,
      planIndex: 0,
    });
    expect(
      estimateBackupFit({ ...complete, totalSize: TRIAL_STORAGE + 1 }),
    ).toMatchObject({ remaining: -1 });
  });

  it("counts occupied capacity exactly once in both the trial estimate and the plan suggestion", () => {
    expect(
      estimateBackupFit(complete, {
        capacity: TRIAL_STORAGE,
        used: 80 * gb,
        trialEndsAt: new Date(),
      }),
    ).toMatchObject({
      size: 40 * gb,
      total: 120 * gb,
      remaining: TRIAL_STORAGE - 120 * gb,
      trial: true,
      planIndex: 0,
    });
    expect(
      estimateBackupFit(complete, { capacity: 200 * gb, used: 161 * gb }),
    ).toMatchObject({
      remaining: -gb,
      total: 201 * gb,
      trial: false,
      planIndex: 1,
    });
  });

  it("uses exact bytes at every tier boundary, including the custom tier", () => {
    SUBSCRIPTION_PLANS.forEach((plan, index) => {
      const totalSize = plan.storageGB * gb;
      expect(estimateBackupFit({ ...complete, totalSize })).toMatchObject({
        planIndex: index,
      });
      expect(
        estimateBackupFit({ ...complete, totalSize: totalSize + 1 }),
      ).toMatchObject({
        planIndex: index + 1 < SUBSCRIPTION_PLANS.length ? index + 1 : -1,
      });
    });
  });

  it("does not offer an expired account another trial", () => {
    expect(estimateBackupFit(complete, { capacity: 0, used: 0 })).toMatchObject(
      {
        capacity: 0,
        trial: false,
        planIndex: 0,
      },
    );
  });

  it("withholds recommendations for unknown, incomplete and unhealthy backups", () => {
    expect(estimateBackupFit(null)).toEqual({ state: "unavailable" });
    expect(estimateBackupFit({ ...complete, isUnavailable: true })).toEqual({
      state: "unavailable",
    });
    expect(estimateBackupFit({ ...complete, hasPending: true })).toEqual({
      state: "partial",
    });
    expect(estimateBackupFit({ ...complete, sourcesWithIssues: 1 })).toEqual({
      state: "partial",
    });
    expect(estimateBackupFit(getVaultHealth([]))).toEqual({ state: "empty" });
    for (const totalSize of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(estimateBackupFit({ ...complete, totalSize })).toEqual({
        state: "empty",
      });
  });
});
