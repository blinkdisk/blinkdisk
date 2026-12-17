import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import {
  matchesVaultCoreId,
  vaultCoreId,
} from "@blinkdisk/utils/vault-core-id";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { getVaultCollection } from "@desktop/lib/db";
import { getMissingRcloneRemote } from "@desktop/lib/rclone-validation";
import { telemetryErrorCode } from "@desktop/lib/telemetry-error";
import { usePostHog } from "posthog-js/react";
import { useEffect, useRef, useState } from "react";

export type VaultAction = "CREATE" | "IMPORT" | "SETUP" | "UPDATE";

export type ProviderFormProps<T extends ProviderConfig = ProviderConfig> = {
  action: VaultAction;
  config?: T;
  onSubmit: (config: T, repoId?: string) => void;
  onOpenExisting?: (vaultId: string) => void;
};

export type ConfigIssue =
  | { code: "VAULT_VALIDATION_FAILED"; message: string }
  | { code: "VAULT_ALREADY_EXISTS"; id: string; name: string }
  | { code: "VAULT_NOT_FOUND" };

export function useConfigValidation<T extends ProviderConfig>(
  providerType: StorageProviderType,
  action: VaultAction,
  onSubmit: ProviderFormProps<T>["onSubmit"],
) {
  const { accountId } = useAccountId();
  const { t } = useAppTranslation("vault.createDialog.config.validationError");
  const posthog = usePostHog();
  const [issue, setIssue] = useState<ConfigIssue>();
  const active = useRef(true);
  const request = useRef<symbol | null>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      request.current = null;
    };
  }, [providerType, action, accountId]);

  function clearIssue() {
    request.current = null;
    setIssue(undefined);
  }

  async function submit({
    value,
    formApi,
  }: {
    value: T;
    formApi: { state: { values: T } };
  }) {
    if (!active.current || request.current || action === "UPDATE") return;
    if (action === "SETUP") return onSubmit(value);

    setIssue(undefined);
    const id = Symbol();
    request.current = id;
    const current = () =>
      active.current &&
      id === request.current &&
      formApi.state.values === value;

    function fail(code?: string, error?: string) {
      const remote =
        providerType === "RCLONE" && error && "remotePath" in value
          ? getMissingRcloneRemote(error, value.remotePath)
          : undefined;
      posthog.capture("vault_config_validation_failed", {
        provider: providerType,
        reason: remote
          ? "RCLONE_REMOTE_NOT_CONFIGURED"
          : telemetryErrorCode(code),
      });
      setIssue({
        code: "VAULT_VALIDATION_FAILED",
        message: remote
          ? t("rcloneRemoteNotConfigured", { remote })
          : t("fallback"),
      });
    }

    let repoId: string | undefined;
    try {
      const result = await window.electron.vault.validate({
        type: providerType,
        config: value,
        probeOnly: true,
      });
      if (!current()) return;
      if (result.code === "NOT_INITIALIZED" && result.uniqueID === undefined) {
        if (action === "IMPORT") {
          setIssue({ code: "VAULT_NOT_FOUND" });
          return;
        }
      } else {
        if (result.error || result.code || !result.uniqueID)
          return fail(result.code, result.error);

        const uniqueID = result.uniqueID;
        // A malformed or empty repository ID must never fall back to creation.
        vaultCoreId(uniqueID);
        const existing = getVaultCollection(accountId)
          .find({ status: "ACTIVE" })
          .fetch()
          .find((vault) => matchesVaultCoreId(vault.coreId, uniqueID));
        if (existing) {
          setIssue({
            code: "VAULT_ALREADY_EXISTS",
            id: existing.id,
            name: existing.name,
          });
          return;
        }
        repoId = uniqueID;
      }
    } catch {
      if (current()) fail();
      return;
    } finally {
      if (request.current === id) request.current = null;
    }

    if (repoId) return onSubmit(value, repoId);
    return onSubmit(value);
  }

  return { issue, onSubmit: submit, listeners: { onChange: clearIssue } };
}
