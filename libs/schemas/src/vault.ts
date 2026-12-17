import { LATEST_VAULT_VERSION } from "@blinkdisk/constants/vault";
import { VaultStatus } from "@blinkdisk/db/schema";
import { ZConfigLevel, ZVaultEncryptedConfig } from "@schemas/config";
import { ZProviderType } from "@schemas/providers";
import { ZDateString } from "@schemas/shared/date";
import { ZVaultId } from "@schemas/shared/id";
import { ZKopiaHostName, ZKopiaUserName } from "@schemas/shared/profile";
import { z } from "zod";

const ZVaultName = z.string().min(1).max(30);

const ZVaultStatus = z.enum(VaultStatus);

const ZVaultPassword = z.string().min(1).max(128);

const ZVaultCoreId = z.string().min(1).max(244);

const ZVaultVersion = z.number().int().min(1).max(LATEST_VAULT_VERSION);

const ZVaultSpaceId = z.string().min(1);

export const ZVaultOptions = z.object({
  version: z.literal(2),
  encryption: z.enum([
    "AES256-GCM-HMAC-SHA256",
    "CHACHA20-POLY1305-HMAC-SHA256",
  ]),
  hash: z.enum([
    "BLAKE2B-256-128",
    "BLAKE2B-256",
    "BLAKE2S-128",
    "BLAKE2S-256",
    "BLAKE3-256",
    "BLAKE3-256-128",
    "HMAC-SHA224",
    "HMAC-SHA256",
    "HMAC-SHA256-128",
    "HMAC-SHA3-224",
    "HMAC-SHA3-256",
  ]),
  splitter: z.enum([
    "DYNAMIC-4M-BUZHASH",
    "DYNAMIC",
    "DYNAMIC-128K-BUZHASH",
    "DYNAMIC-128K-RABINKARP",
    "DYNAMIC-1M-BUZHASH",
    "DYNAMIC-1M-RABINKARP",
    "DYNAMIC-256K-BUZHASH",
    "DYNAMIC-256K-RABINKARP",
    "DYNAMIC-2M-BUZHASH",
    "DYNAMIC-2M-RABINKARP",
    "DYNAMIC-4M-RABINKARP",
    "DYNAMIC-512K-BUZHASH",
    "DYNAMIC-512K-RABINKARP",
    "DYNAMIC-8M-BUZHASH",
    "DYNAMIC-8M-RABINKARP",
    "FIXED",
    "FIXED-128K",
    "FIXED-1M",
    "FIXED-256K",
    "FIXED-2M",
    "FIXED-4M",
    "FIXED-512K",
    "FIXED-8M",
  ]),
  errorCorrectionAlgorithm: z.literal("REED-SOLOMON-CRC32"),
  errorCorrectionOverhead: z.number().min(0).max(100),
});

export type ZVaultOptionsType = z.infer<typeof ZVaultOptions>;

export const ZVault = z.object({
  id: ZVaultId,
  coreId: ZVaultCoreId,
  status: ZVaultStatus,
  name: ZVaultName,
  version: ZVaultVersion,
  provider: ZProviderType,
  configLevel: ZConfigLevel,
  options: ZVaultOptions,
  spaceId: ZVaultSpaceId.nullable().optional(),
  createdAt: ZDateString,
});

export type ZVaultType = z.infer<typeof ZVault>;

const ZCreateVault = z.object({
  id: ZVaultId,
  coreId: ZVaultCoreId.optional(),
  name: ZVaultName,
  provider: ZProviderType,
  config: ZVaultEncryptedConfig,
  userName: ZKopiaUserName,
  hostName: ZKopiaHostName,
});

export type ZCreateVaultType = z.infer<typeof ZCreateVault>;

export const ZCreateVaultDetails = z.object({
  name: ZVaultName,
  password: ZVaultPassword,
  confirmPassword: ZVaultPassword,
});

export const ZVaultPasswordForm = z.object({
  password: ZVaultPassword,
});

export type ZVaultPasswordFormType = z.infer<typeof ZVaultPasswordForm>;

export const ZUpdateVaultForm = z.object({
  name: ZVaultName,
});

export type ZUpdateVaultFormType = z.infer<typeof ZUpdateVaultForm>;

export const BITS_PER_UNIT = {
  bps: 1,
  Kbps: 1_000,
  Mbps: 1_000_000,
  Gbps: 1_000_000_000,
} as const;

const ZBandwith = z.object({
  value: z.number().optional(),
  unit: z.enum(["bps", "Kbps", "Mbps", "Gbps"]),
});

export type ZBandwithType = z.infer<typeof ZBandwith>;

const ZThrottleDirection = z
  .object({
    enabled: z.boolean(),
    limit: ZBandwith,
  })
  .superRefine(({ enabled, limit }, ctx) => {
    if (!enabled) return;
    const bits = (limit.value ?? 0) * BITS_PER_UNIT[limit.unit];
    if (!Number.isFinite(bits) || bits / 8 <= 0) {
      ctx.addIssue({
        path: ["limit"],
        code: "custom",
        message: "invalid_transfer_limit",
      });
    }
  });

export const ZVaultThrottle = z.object({
  upload: ZThrottleDirection,
  download: ZThrottleDirection,
});

export type ZVaultThrottleType = z.infer<typeof ZVaultThrottle>;

export const ZPushVaults = z.object({
  added: z.array(ZVault),
  modified: z.array(ZVault),
});
