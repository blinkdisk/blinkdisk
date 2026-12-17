import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZRcloneConfig,
  type ZRcloneConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useRcloneForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZRcloneConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "RCLONE",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      remotePath: "",
      rclonePath: "",
      ...config,
    } as ZRcloneConfigType,
    validators: {
      onSubmit: ZRcloneConfig,
    },
    ...validation,
  });

  return { form, issue };
}
