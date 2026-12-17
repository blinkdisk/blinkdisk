import { useAppForm } from "@blinkdisk/forms/use-app-form";
import {
  ZBackblazeConfig,
  type ZBackblazeConfigType,
} from "@blinkdisk/schemas/providers";
import {
  type ProviderFormProps,
  useConfigValidation,
} from "@desktop/hooks/use-config-validation";

export function useBackblazeForm({
  action,
  config,
  onSubmit,
}: ProviderFormProps<ZBackblazeConfigType>) {
  const { issue, ...validation } = useConfigValidation(
    "BACKBLAZE",
    action,
    onSubmit,
  );

  const form = useAppForm({
    defaultValues: {
      bucket: "",
      keyId: "",
      keySecret: "",
      prefix: "",
      ...config,
    } as ZBackblazeConfigType,
    validators: {
      onSubmit: ZBackblazeConfig,
    },
    ...validation,
  });

  return { form, issue };
}
