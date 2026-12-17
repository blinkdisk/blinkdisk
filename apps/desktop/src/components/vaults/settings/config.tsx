import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Skeleton } from "@blinkdisk/ui/skeleton";
import { providerForms } from "@desktop/components/forms/providers";
import {
  SettingsGroup,
  SettingsPanel,
  SettingsRow,
} from "@desktop/components/settings";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useVaultConfig } from "@desktop/hooks/queries/use-vault-config";
import { LockKeyholeIcon, RefreshCwIcon } from "lucide-react";
import { useMemo } from "react";

export function VaultConfigSettings() {
  const { t } = useAppTranslation("settings.vault.config");

  const { data: vault } = useVault();
  const {
    data: config,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useVaultConfig();
  const displayProviderType = vault
    ? resolveStorageProviderType(vault.provider)
    : null;

  const Form = useMemo(
    () => (displayProviderType ? providerForms[displayProviderType] : null),
    [displayProviderType],
  );

  if (!vault || vault.provider === "CLOUDBLINK") return null;
  return (
    <SettingsGroup title={t("title")}>
      <SettingsPanel>
        <SettingsRow fullWidth className="ph-no-capture ph-mask">
          <p className="text-muted-foreground mb-4 flex items-center gap-2 text-[13px]">
            <LockKeyholeIcon className="size-3.5" />
            {t("description")}
          </p>
          {isPending ? (
            <Skeleton width="100%" height={42} />
          ) : isError || !config ? (
            <div
              className="flex items-center justify-between gap-4 text-sm"
              role="status"
            >
              {t(isError ? "loadError" : "missing")}
              {isError && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => refetch()}
                  loading={isFetching}
                >
                  <RefreshCwIcon />
                  {t("retry")}
                </Button>
              )}
            </div>
          ) : (
            <FormDisabledContext.Provider value={true}>
              {Form && config && (
                <Form
                  action="UPDATE"
                  // @ts-expect-error Find a better way to type this
                  config={config}
                  onSubmit={() => null}
                />
              )}
            </FormDisabledContext.Provider>
          )}
        </SettingsRow>
      </SettingsPanel>
    </SettingsGroup>
  );
}
