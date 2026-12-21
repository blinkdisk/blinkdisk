import { FormDisabledContext } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Loader } from "@blinkdisk/ui/loader";
import { SettingsPanel, SettingsRow } from "@desktop/components/settings";
import { VaultConfigSettings } from "@desktop/components/vaults/settings/config";
import { VaultMaintenanceSettings } from "@desktop/components/vaults/settings/maintenance";
import { VaultThrottleSettings } from "@desktop/components/vaults/settings/throttle";
import { useUpdateVaultForm } from "@desktop/hooks/forms/use-update-vault-form";
import { useVault } from "@desktop/hooks/queries/use-vault";
import { useDeleteVaultDialog } from "@desktop/hooks/state/use-delete-vault-dialog";
import { useMoveVaultsDialog } from "@desktop/hooks/state/use-move-vaults-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useVaultId } from "@desktop/hooks/use-vault-id";
import { ArrowUpDownIcon, RotateCwIcon, TrashIcon } from "lucide-react";
import { useContext } from "react";

export function VaultGeneralSettings() {
  const { t } = useAppTranslation("settings.vault.general");
  const { openDeleteVaultDialog } = useDeleteVaultDialog();
  const { openMoveVaultsDialog } = useMoveVaultsDialog();
  const { vaultId } = useVaultId();
  const { data } = useVault();
  const vault = data?.id === vaultId ? data : undefined;
  const { isLocalAccount } = useAccountId();

  const disabled = useContext(FormDisabledContext);

  return (
    <>
      <SettingsPanel>
        {vault ? (
          <VaultNameEditor name={vault.name} />
        ) : (
          <SettingsRow title={t("name.label")} className="compact:py-3">
            <Loader small className="my-3" />
          </SettingsRow>
        )}
        {isLocalAccount ? (
          <SettingsRow
            title={t("move.title")}
            description={t("move.description")}
            className="compact:py-3"
            separated
          >
            <Button
              disabled={disabled || !vault}
              onClick={() =>
                vaultId && openMoveVaultsDialog({ vaultIds: [vaultId] })
              }
              variant="secondary"
              size="sm"
            >
              <ArrowUpDownIcon /> {t("move.button")}
            </Button>
          </SettingsRow>
        ) : null}
      </SettingsPanel>
      <VaultThrottleSettings />
      <VaultConfigSettings />
      <VaultMaintenanceSettings />
      <SettingsPanel>
        <SettingsRow
          title={t("delete.title")}
          className="compact:py-3"
          description={
            vault
              ? t(
                  vault.provider === "CLOUDBLINK"
                    ? "delete.cloud"
                    : "delete.description",
                )
              : undefined
          }
        >
          <Button
            disabled={disabled || !vault}
            onClick={() => vaultId && openDeleteVaultDialog({ vaultId })}
            variant="destructive-secondary"
            size="sm"
          >
            <TrashIcon /> {t("delete.button")}
          </Button>
        </SettingsRow>
      </SettingsPanel>
    </>
  );
}

function VaultNameEditor({ name }: { name: string }) {
  const { t } = useAppTranslation("settings.vault.general");
  const { form, save, saving, saved, saveFailed } = useUpdateVaultForm(name);
  const disabled = useContext(FormDisabledContext);
  const message = t(
    saving
      ? "saving"
      : saveFailed
        ? "saveFailed"
        : saved
          ? "saved"
          : "description",
  );

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) void save();
      }}
      onBlur={(event) => {
        if (disabled || !(event.target instanceof HTMLInputElement)) return;
        if (event.currentTarget.contains(event.relatedTarget)) return;
        void save();
      }}
    >
      <SettingsRow
        title={t("name.label")}
        description={message}
        className="compact:py-3"
      >
        <span className="sr-only" role="status">
          {message}
        </span>
        <div className="flex items-center gap-2">
          <form.AppField name="name">
            {(field) => (
              <field.Text
                label={{
                  title: t("name.label"),
                  labelClassName: "sr-only",
                  required: true,
                }}
                maxLength={30}
                placeholder={t("name.placeholder")}
                className="w-72"
              />
            )}
          </form.AppField>
          {saveFailed && (
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={disabled || saving}
            >
              <RotateCwIcon />
              {t("retry")}
            </Button>
          )}
        </div>
      </SettingsRow>
    </form>
  );
}
