import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZWebDavConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import { useWebDavForm } from "@desktop/hooks/forms/providers/use-webdav-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type WebDavFormProps = ProviderFormProps<ZWebDavConfigType>;

export function WebDavForm(props: WebDavFormProps) {
  const { t } = useAppTranslation("vault.providers.WEBDAV.fields");

  const { form, issue } = useWebDavForm(props);

  return (
    <StorageForm
      action={props.action}
      form={form}
      issue={issue}
      onOpenExisting={props.onOpenExisting}
    >
      <form.AppField name="url">
        {(field) => (
          <field.Text
            label={{ title: t("url.label"), required: true }}
            placeholder={t("url.placeholder")}
          />
        )}
      </form.AppField>
      <div className="grid grid-cols-2 gap-3">
        <form.AppField name="user">
          {(field) => (
            <field.Text
              label={{ title: t("user.label") }}
              placeholder={t("user.placeholder")}
            />
          )}
        </form.AppField>
        <form.AppField name="password">
          {(field) => (
            <field.Password
              label={{ title: t("password.label") }}
              placeholder={t("password.placeholder")}
            />
          )}
        </form.AppField>
      </div>
    </StorageForm>
  );
}
