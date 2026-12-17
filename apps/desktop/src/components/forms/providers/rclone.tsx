import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZRcloneConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useRcloneForm } from "@desktop/hooks/forms/providers/use-rclone-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type RcloneFormProps = ProviderFormProps<ZRcloneConfigType>;

export function RcloneForm(props: RcloneFormProps) {
  const { t } = useAppTranslation("vault.providers.RCLONE.fields");

  const { form, issue } = useRcloneForm(props);

  return (
    <StorageForm
      action={props.action}
      form={form}
      issue={issue}
      onOpenExisting={props.onOpenExisting}
    >
      <form.AppField name="remotePath">
        {(field) => (
          <field.Text
            label={{
              title: t("remotePath.label"),
              description: t("remotePath.description"),
              required: true,
            }}
            placeholder={t("remotePath.placeholder")}
          />
        )}
      </form.AppField>
      <form.AppField name="rclonePath">
        {(field) => (
          <field.Text
            label={{ title: t("rclonePath.label") }}
            placeholder={t("rclonePath.placeholder")}
          />
        )}
      </form.AppField>
    </StorageForm>
  );
}
