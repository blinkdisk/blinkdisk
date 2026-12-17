import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZFilesystemConfigType } from "@blinkdisk/schemas/providers";
import { StorageForm } from "@desktop/components/forms/providers/form";
import {
  type LocalFilesystemProviderType,
  useLocalFilesystemForm,
} from "@desktop/hooks/forms/providers/use-local-filesystem-form";
import type { ProviderFormProps } from "@desktop/hooks/use-config-validation";

export type LocalFilesystemFormProps =
  ProviderFormProps<ZFilesystemConfigType> & {
    providerType: LocalFilesystemProviderType;
  };

export function LocalFilesystemForm(props: LocalFilesystemFormProps) {
  const { action, providerType } = props;
  const displayProviderType = resolveStorageProviderType(providerType);
  const importing = action === "IMPORT";
  const { t } = useAppTranslation(
    `vault.providers.${displayProviderType}.fields`,
  );

  const { form, issue } = useLocalFilesystemForm(props);

  return (
    <StorageForm
      action={props.action}
      form={form}
      issue={issue}
      onOpenExisting={props.onOpenExisting}
    >
      <form.AppField name="path">
        {(field) => (
          <field.Path
            label={{
              required: true,
              title: t(
                importing
                  ? "vault:createDialog.config.import.label"
                  : "path.label",
              ),
              description:
                action === "UPDATE" || importing
                  ? undefined
                  : t(
                      action === "SETUP"
                        ? "vault:setup.config.folder"
                        : "vault:createDialog.config.folder",
                    ),
            }}
            placeholder={t(
              importing
                ? "vault:createDialog.config.import.placeholder"
                : "path.placeholder",
            )}
            title={t(
              importing
                ? "vault:createDialog.config.import.dialogTitle"
                : "path.dialogTitle",
            )}
            type="directory"
          />
        )}
      </form.AppField>
    </StorageForm>
  );
}
