import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZS3CompatibleConfigType } from "@blinkdisk/schemas/providers";
import { CreateVaultAlerts } from "@desktop/components/dialogs/create-vault/alerts";
import { ProviderSubmitButton } from "@desktop/components/forms/providers/submit-button";
import { useS3CompatibleForm } from "@desktop/hooks/forms/providers/use-s3-compatible-form";
import type { VaultAction } from "@desktop/hooks/use-config-validation";

export type S3CompatibleFormProps = {
  action: VaultAction;
  config?: ZS3CompatibleConfigType;
  onSubmit: (config: ZS3CompatibleConfigType) => void;
};

export function S3CompatibleForm({
  action,
  config,
  onSubmit,
}: S3CompatibleFormProps) {
  const { t } = useAppTranslation("vault.providers.S3_COMPATIBLE.fields");

  const form = useS3CompatibleForm({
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
      className="@container flex w-full flex-col gap-4 compact:gap-2"
    >
      <form.AppField name="endpoint">
        {(field) => (
          <field.Text
            label={{ title: t("endpoint.label"), required: true }}
            placeholder={t("endpoint.placeholder")}
          />
        )}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="bucket">
          {(field) => (
            <field.Text
              label={{ title: t("bucket.label"), required: true }}
              placeholder={t("bucket.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="region">
          {(field) => (
            <field.Text
              label={{ title: t("region.label") }}
              placeholder={t("region.placeholder")}
            />
          )}
        </form.AppField>
      </div>
      <div className="grid gap-4 compact:gap-2.5 compact:@xl:grid-cols-2">
        <form.AppField name="accessKeyId">
          {(field) => (
            <field.Text
              label={{ title: t("accessKeyId.label"), required: true }}
              placeholder={t("accessKeyId.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="accessKeySecret">
          {(field) => (
            <field.Password
              label={{ title: t("accessKeySecret.label"), required: true }}
              placeholder={t("accessKeySecret.placeholder")}
            />
          )}
        </form.AppField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="sessionToken">
          {(field) => (
            <field.Password
              label={{ title: t("sessionToken.label") }}
              placeholder={t("sessionToken.placeholder")}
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
      <div className="bg-muted grid gap-3 rounded-xl p-3.5 compact:@xl:grid-cols-2 compact:@xl:gap-6 compact:@xl:py-1.5">
        <form.AppField name="disableTls">
          {(field) => <field.Switch label={{ title: t("disableTls.label") }} />}
        </form.AppField>
        <form.AppField name="disableTlsVerification">
          {(field) => (
            <field.Switch
              label={{ title: t("disableTlsVerification.label") }}
            />
          )}
        </form.AppField>
      </div>
      <CreateVaultAlerts form={form} action={action} />
      <ProviderSubmitButton action={action} form={form} />
    </form>
  );
}
