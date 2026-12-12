import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZBackblazeConfigType } from "@blinkdisk/schemas/providers";
import { CreateVaultAlerts } from "@desktop/components/dialogs/create-vault/alerts";
import { ProviderSubmitButton } from "@desktop/components/forms/providers/submit-button";
import { useBackblazeForm } from "@desktop/hooks/forms/providers/use-backblaze-form";
import type { VaultAction } from "@desktop/hooks/use-config-validation";

export type BackblazeFormProps = {
  action: VaultAction;
  config?: ZBackblazeConfigType;
  onSubmit: (config: ZBackblazeConfigType) => void;
};

export function BackblazeForm({
  action,
  config,
  onSubmit,
}: BackblazeFormProps) {
  const { t } = useAppTranslation("vault.providers.BACKBLAZE.fields");

  const form = useBackblazeForm({
    action,
    config,
    onSubmit,
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit(e);
      }}
      className="flex w-full flex-col gap-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="bucket">
          {(field) => (
            <field.Text
              label={{ title: t("bucket.label"), required: true }}
              placeholder={t("bucket.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="prefix">
          {(field) => (
            <field.Text
              label={{ title: t("prefix.label") }}
              placeholder={t("prefix.placeholder")}
            />
          )}
        </form.AppField>
      </div>
      <form.AppField name="keyId">
        {(field) => (
          <field.Text
            label={{ title: t("keyId.label"), required: true }}
            placeholder={t("keyId.placeholder")}
          />
        )}
      </form.AppField>
      <form.AppField name="keySecret">
        {(field) => (
          <field.Password
            label={{ title: t("keySecret.label"), required: true }}
            placeholder={t("keySecret.placeholder")}
          />
        )}
      </form.AppField>
      <CreateVaultAlerts form={form} action={action} />
      <ProviderSubmitButton action={action} form={form} />
    </form>
  );
}
