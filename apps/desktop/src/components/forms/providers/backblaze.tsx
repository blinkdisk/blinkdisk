import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZBackblazeConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useBackblazeForm } from "@desktop/hooks/forms/providers/use-backblaze-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type BackblazeFormProps = ProviderFormProps<ZBackblazeConfigType>;

export function BackblazeForm(props: BackblazeFormProps) {
  const { t } = useAppTranslation("vault.providers.BACKBLAZE.fields");

  const { form, issue } = useBackblazeForm(props);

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
    </StorageForm>
  );
}
