import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZAzureBlobStorageConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useAzureBlobStorageForm } from "@desktop/hooks/forms/providers/use-azure-blob-storage-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type AzureBlobStorageFormProps =
  ProviderFormProps<ZAzureBlobStorageConfigType>;

export function AzureBlobStorageForm(props: AzureBlobStorageFormProps) {
  const { t } = useAppTranslation("vault.providers.AZURE_BLOB_STORAGE.fields");

  const { form, issue } = useAzureBlobStorageForm(props);

  return (
    <StorageForm
      action={props.action}
      form={form}
      issue={issue}
      onOpenExisting={props.onOpenExisting}
    >
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="account">
          {(field) => (
            <field.Text
              label={{ title: t("account.label"), required: true }}
              placeholder={t("account.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="container">
          {(field) => (
            <field.Text
              label={{ title: t("container.label"), required: true }}
              placeholder={t("container.placeholder")}
            />
          )}
        </form.AppField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="domain">
          {(field) => (
            <field.Text
              label={{ title: t("domain.label") }}
              placeholder={t("domain.placeholder")}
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
      <form.AppField name="key">
        {(field) => (
          <field.Password
            label={{ title: t("key.label") }}
            placeholder={t("key.placeholder")}
          />
        )}
      </form.AppField>
      <form.AppField name="sasToken">
        {(field) => (
          <field.Password
            label={{ title: t("sasToken.label") }}
            placeholder={t("sasToken.placeholder")}
          />
        )}
      </form.AppField>
    </StorageForm>
  );
}
