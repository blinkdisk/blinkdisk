import {
  resolveStorageProviderType,
  type StorageProviderType,
} from "@blinkdisk/constants/providers";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZFilesystemConfig,
  type ZFilesystemConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export type LocalFilesystemProviderType = Extract<
  StorageProviderType,
  | "INTERNAL_DRIVE"
  | "EXTERNAL_DRIVE"
  | "NETWORK_DRIVE"
  | "FILESYSTEM"
  | "NETWORK_ATTACHED_STORAGE"
>;

export function useLocalFilesystemForm({
  action,
  config,
  onSubmit,
  providerType,
}: ProviderFormProps<ZFilesystemConfigType> & {
  providerType: LocalFilesystemProviderType;
}) {
  const { issue, ...validation } = useConfigValidation(
    resolveStorageProviderType(providerType),
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      path: "",
      ...config,
    },
    validators: {
      onSubmit: ZFilesystemConfig,
    },
    ...validation,
  });

  return { form, issue };
}
