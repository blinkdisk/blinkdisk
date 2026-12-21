import { getErrorCode } from "@blinkdisk/utils/error";
import { z } from "zod";

const cycle = z.object({ enabled: z.boolean(), seconds: z.number() });

export const maintenanceStatus = z.object({
  revision: z.string(),
  mode: z.enum(["automatic", "manual", "external"]),
  owner: z.string(),
  ownerId: z.string().optional(),
  localId: z.string(),
  devices: z.array(
    z.object({ id: z.string(), profile: z.string(), lastSeen: z.string() }),
  ),
  thisComputer: z.boolean(),
  eligible: z.boolean(),
  coordinated: z.boolean(),
  overdue: z.boolean(),
  legacy: z.boolean(),
  imported: z.boolean(),
  running: z.boolean(),
  busy: z.boolean(),
  conflict: z.boolean().optional(),
  recover: z.string().optional(),
  failed: z.boolean(),
  attention: z.boolean(),
  issue: z
    .enum([
      "clock",
      "storageFull",
      "index",
      "cloudUpdate",
      "profile",
      "conflict",
      "reviewKopia",
    ])
    .optional(),
  full: cycle,
  quick: cycle,
  nextFull: z.string().optional(),
  nextQuick: z.string().optional(),
  lastFull: z.string().optional(),
  lastQuick: z.string().optional(),
});

export type MaintenanceStatus = z.infer<typeof maintenanceStatus>;
export type MaintenanceCycle = "quick" | "full";
export type MaintenanceChange = Partial<
  Pick<MaintenanceStatus, "full" | "quick" | "mode" | "recover">
> & {
  deviceId?: string;
  confirm?: boolean;
  resolve?: boolean;
};

export const maintenancePath = "/api/v1/repo/maintenance";

export const intervalUnits = {
  days: 86400,
  hours: 3600,
  minutes: 60,
} as const;

export type IntervalUnit = keyof typeof intervalUnits;

export function intervalParts(seconds: number) {
  const unit =
    (Object.keys(intervalUnits) as IntervalUnit[]).find(
      (key) => seconds > 0 && seconds % intervalUnits[key] === 0,
    ) ?? "minutes";
  return { unit, amount: seconds / intervalUnits[unit] };
}

export function customInterval(value: string, unit: IntervalUnit) {
  if (!/^\d+$/.test(value)) return null;
  const seconds = Number(value) * intervalUnits[unit];
  return seconds >= 60 && seconds <= 365 * intervalUnits.days ? seconds : null;
}

function indexIssue(mode?: MaintenanceStatus["mode"]) {
  return mode === "external" ? "externalIndex" : "index";
}

export function maintenanceNotice(status: MaintenanceStatus) {
  if (status.issue === "index") return indexIssue(status.mode);
  if (status.issue) return status.issue;
  if (status.recover) return "interrupted";
  if (status.busy) return "busy";
  if (status.failed) return "failed";
  if (status.attention) return "overdue";
}

export function maintenanceErrorKey(
  error: unknown,
  mode?: MaintenanceStatus["mode"],
) {
  switch (getErrorCode(error)) {
    case "MAINTENANCE_OWNER":
    case "MAINTENANCE_CHANGED":
      return "changed";
    case "MAINTENANCE_BUSY":
      return "busy";
    case "MAINTENANCE_CLOCK":
      return "clock";
    case "MAINTENANCE_INDEX":
      return indexIssue(mode);
    case "MAINTENANCE_PROFILE":
      return "profile";
    case "MAINTENANCE_UNCONFIRMED":
      return "unconfirmed";
    case "STORAGE_FULL":
      return "storageFull";
    case "CLOUD_LISTING_UNVERIFIED":
      return "cloudUpdate";
    default:
      return "error";
  }
}
