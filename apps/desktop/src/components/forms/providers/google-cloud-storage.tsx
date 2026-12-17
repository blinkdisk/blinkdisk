import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZGoogleCloudStorageConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useGoogleCloudStorageForm } from "@desktop/hooks/forms/providers/use-google-cloud-storage-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type GoogleCloudStorageFormProps =
  ProviderFormProps<ZGoogleCloudStorageConfigType>;

export function GoogleCloudStorageForm(props: GoogleCloudStorageFormProps) {
  const { t } = useAppTranslation(
    "vault.providers.GOOGLE_CLOUD_STORAGE.fields",
  );

  const { form, issue } = useGoogleCloudStorageForm(props);

  return (
    <StorageForm
      action={props.action}
      form={form}
      issue={issue}
      onOpenExisting={props.onOpenExisting}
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
    </StorageForm>
  );
}
