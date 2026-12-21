import {
  customInterval,
  intervalParts,
  maintenanceErrorKey,
  maintenanceStatus,
} from "@desktop/lib/maintenance";

describe("vault maintenance", () => {
  it.each([
    ["1", "minutes", 60],
    ["96", "hours", 345600],
    ["365", "days", 31536000],
    ["0", "minutes", null],
    ["-1", "hours", null],
    ["1.5", "days", null],
    ["366", "days", null],
    ["8761", "hours", null],
    ["", "hours", null],
    ["1e2", "minutes", null],
  ] as const)("validates %s %s", (value, unit, result) => {
    expect(customInterval(value, unit)).toBe(result);
  });

  it.each([
    60, 2700, 3600, 10800, 86400, 604800, 31536000,
  ])("preserves custom interval %s", (seconds) => {
    const parts = intervalParts(seconds);
    expect(customInterval(String(parts.amount), parts.unit)).toBe(seconds);
  });

  it("never treats an old or disconnected server as a maintenance owner", () => {
    expect(maintenanceStatus.safeParse({}).success).toBe(false);
    expect(
      maintenanceStatus.safeParse({ thisComputer: true, mode: "automatic" })
        .success,
    ).toBe(false);
  });
  it("shows a clear reason without propagating storage details", () => {
    expect(maintenanceErrorKey({ code: "STORAGE_FULL" })).toBe("storageFull");
    expect(maintenanceErrorKey({ code: "MAINTENANCE_OWNER" })).toBe("changed");
    expect(maintenanceErrorKey({ code: "MAINTENANCE_INDEX" })).toBe("index");
    expect(maintenanceErrorKey(new Error("sensitive path"))).toBe("error");
  });
  it("does not claim to have paused Kopia when a vault check fails", () => {
    const error = { code: "MAINTENANCE_INDEX" };
    expect(maintenanceErrorKey(error, "external")).toBe("externalIndex");
    expect(maintenanceErrorKey(error, "manual")).toBe("index");
  });
});
