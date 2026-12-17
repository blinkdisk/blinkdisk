import { SUBSCRIPTION_PLANS } from "@blinkdisk/constants/plans";
import { TRIAL_STORAGE } from "@blinkdisk/constants/space";
import { estimateBackupFit } from "@desktop/lib/backup-fit";
import { getVaultHealth } from "@desktop/lib/backup-health";

describe("optional CloudBlink size comparison", () => {
  const gb = 1_000_000_000;
  const complete = { ...getVaultHealth([]), latest: 1, totalSize: 40 * gb };

  it("uses the trial only for new spaces, with decimal storage units", () => {
    expect(
      estimateBackupFit({ ...complete, totalSize: TRIAL_STORAGE }, null),
    ).toMatchObject({
      state: "ready",
      remaining: 0,
      capacity: TRIAL_STORAGE,
      trial: true,
      planIndex: 0,
    });
    expect(
      estimateBackupFit({ ...complete, totalSize: TRIAL_STORAGE + 1 }, null),
    ).toMatchObject({ remaining: -1 });
  });

  it("counts occupied capacity exactly once in both the trial estimate and the plan suggestion", () => {
    expect(
      estimateBackupFit(complete, {
        capacity: TRIAL_STORAGE,
        used: 80 * gb,
        trialEndsAt: new Date(Date.now() + 60_000),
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
      expect(estimateBackupFit({ ...complete, totalSize }, null)).toMatchObject(
        {
          planIndex: index,
        },
      );
      expect(
        estimateBackupFit({ ...complete, totalSize: totalSize + 1 }, null),
      ).toMatchObject({
        planIndex: index + 1 < SUBSCRIPTION_PLANS.length ? index + 1 : -1,
      });
    });
  });

  it("does not assume trial eligibility when account metadata is missing", () => {
    expect(estimateBackupFit(complete, undefined)).toEqual({
      state: "unavailable",
    });
    expect(
      estimateBackupFit(complete, {
        capacity: TRIAL_STORAGE,
        used: 0,
        trialEndsAt: "invalid",
      }),
    ).toEqual({ state: "unavailable" });
  });

  it("ends the trial at its deadline while still accounting for stored bytes", () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    try {
      const space = { capacity: TRIAL_STORAGE, used: 10 * gb };
      expect(
        estimateBackupFit(complete, {
          ...space,
          trialEndsAt: new Date(now + 1),
        }),
      ).toMatchObject({ trial: true, remaining: TRIAL_STORAGE - 50 * gb });
      for (const trialEndsAt of [
        new Date(now),
        new Date(now - 1).toISOString(),
      ]) {
        expect(
          estimateBackupFit(complete, { ...space, trialEndsAt }),
        ).toMatchObject({
          trial: false,
          capacity: 0,
          total: 50 * gb,
          remaining: -50 * gb,
        });
      }
    } finally {
      clock.mockRestore();
    }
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
    expect(estimateBackupFit(null, null)).toEqual({ state: "unavailable" });
    expect(
      estimateBackupFit({ ...complete, isUnavailable: true }, null),
    ).toEqual({
      state: "unavailable",
    });
    expect(estimateBackupFit({ ...complete, hasPending: true }, null)).toEqual({
      state: "partial",
    });
    expect(
      estimateBackupFit({ ...complete, sourcesWithIssues: 1 }, null),
    ).toEqual({
      state: "partial",
    });
    expect(estimateBackupFit(getVaultHealth([]), null)).toEqual({
      state: "empty",
    });
    for (const totalSize of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(estimateBackupFit({ ...complete, totalSize }, null)).toEqual({
        state: "empty",
      });
  });
});
