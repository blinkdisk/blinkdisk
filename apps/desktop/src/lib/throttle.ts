import {
  ZVaultThrottle,
  type ZVaultThrottleType,
} from "@blinkdisk/schemas/vault";
import { fromBits, toBits } from "@desktop/lib/bandwith";

const DEFAULT_THROTTLE_LIMIT = {
  value: 10,
  unit: "Mbps",
} as const;

export type CoreThrottle = {
  readsPerSecond?: number;
  writesPerSecond?: number;
  listsPerSecond?: number;
  maxUploadSpeedBytesPerSecond?: number;
  maxDownloadSpeedBytesPerSecond?: number;
  concurrentReads?: number;
  concurrentWrites?: number;
};

type Direction = ZVaultThrottleType["upload"];

function fromBytesPerSecond(bytes?: number): Direction {
  return bytes
    ? { enabled: true, limit: fromBits(bytes * 8) }
    : { enabled: false, limit: DEFAULT_THROTTLE_LIMIT };
}

function toBytesPerSecond(direction: Direction) {
  if (!direction.enabled) return undefined;
  const bits = toBits(direction.limit);
  return bits === undefined ? undefined : bits / 8;
}

export function convertThrottleFromCore(
  policy: CoreThrottle,
): ZVaultThrottleType;
export function convertThrottleFromCore(
  policy: CoreThrottle | null | undefined,
): ZVaultThrottleType | null;
export function convertThrottleFromCore(
  policy: CoreThrottle | null | undefined,
): ZVaultThrottleType | null {
  if (!policy) return null;
  return {
    upload: fromBytesPerSecond(policy.maxUploadSpeedBytesPerSecond),
    download: fromBytesPerSecond(policy.maxDownloadSpeedBytesPerSecond),
  };
}

export function limitsChanged(
  values: ZVaultThrottleType,
  baseline: ZVaultThrottleType,
) {
  return (
    rateChanged(values.upload, baseline.upload) ||
    rateChanged(values.download, baseline.download)
  );
}

export function rateChanged(value: Direction, baseline: Direction) {
  return (
    value.enabled !== baseline.enabled ||
    toBytesPerSecond(value) !== toBytesPerSecond(baseline)
  );
}

export function convertThrottleToCore(
  values: ZVaultThrottleType,
  current: CoreThrottle = {},
  baseline = convertThrottleFromCore(current),
): CoreThrottle {
  ZVaultThrottle.parse(values);

  // The core replaces the whole limits object. Retain its exact values for
  // untouched speeds (including fractional bytes) and non-speed limits.
  return {
    ...current,
    maxUploadSpeedBytesPerSecond: rateChanged(values.upload, baseline.upload)
      ? toBytesPerSecond(values.upload)
      : current.maxUploadSpeedBytesPerSecond,
    maxDownloadSpeedBytesPerSecond: rateChanged(
      values.download,
      baseline.download,
    )
      ? toBytesPerSecond(values.download)
      : current.maxDownloadSpeedBytesPerSecond,
  };
}
