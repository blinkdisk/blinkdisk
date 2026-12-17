import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZWebDavConfig,
  type ZWebDavConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useWebDavForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZWebDavConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "WEBDAV",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      url: "",
      user: "",
      password: "",
      ...config,
    } as ZWebDavConfigType,
    validators: {
      onSubmit: ZWebDavConfig,
    },
    ...validation,
  });

  return { form, issue };
}
