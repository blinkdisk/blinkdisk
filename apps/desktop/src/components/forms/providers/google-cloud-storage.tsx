import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZGoogleCloudStorageConfigType } from "@blinkdisk/schemas/providers";
import { CreateVaultAlerts } from "@desktop/components/dialogs/create-vault/alerts";
import { ProviderSubmitButton } from "@desktop/components/forms/providers/submit-button";
import { useGoogleCloudStorageForm } from "@desktop/hooks/forms/providers/use-google-cloud-storage-form";
import type { VaultAction } from "@desktop/hooks/use-config-validation";

export type GoogleCloudStorageFormProps = {
  action: VaultAction;
  config?: ZGoogleCloudStorageConfigType;
  onSubmit: (config: ZGoogleCloudStorageConfigType) => void;
};

export function GoogleCloudStorageForm({
  action,
  config,
  onSubmit,
}: GoogleCloudStorageFormProps) {
  const { t } = useAppTranslation(
    "vault.providers.GOOGLE_CLOUD_STORAGE.fields",
  );

  const form = useGoogleCloudStorageForm({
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
      <form.AppField name="credentials">
        {(field) => (
          <field.Text
            label={{ title: t("credentials.label"), required: true }}
            placeholder={t("credentials.placeholder")}
            as="textarea"
            spellCheck={false}
            className="min-h-24 font-mono"
          />
        )}
      </form.AppField>
      <CreateVaultAlerts form={form} action={action} />
      <ProviderSubmitButton action={action} form={form} />
    </form>
  );
}
