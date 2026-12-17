import {
  getStorageProvider,
  resolveStorageProviderType,
  type StorageProviderType,
} from "@blinkdisk/constants/providers";
import { settleMutation } from "@blinkdisk/forms/settle-mutation";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { ZCreateVaultDetails } from "@blinkdisk/schemas/vault";
import { CustomError } from "@blinkdisk/utils/error";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import {
  type CreateVaultResponse,
  useCreateVault,
} from "@desktop/hooks/mutations/use-create-vault";
import { onlineManager } from "@tanstack/react-query";
import { useRef } from "react";

export function useCreateVaultForm({
  providerType,
  onSuccess,
  config,
}: {
  providerType?: StorageProviderType;
  onSuccess?: (res: CreateVaultResponse) => void | Promise<void>;
  config?: ProviderConfig;
}) {
  const { t } = useAppTranslation("vault.providers");

  const submitting = useRef(false);
  const { mutateAsync } = useCreateVault(async (res) => {
    form.reset();
    try {
      await onSuccess?.(res);
    } catch (error) {
      // The vault already exists if navigation fails.
      showErrorToast(error);
    }
  }, providerType);
  const displayProviderType = providerType
    ? resolveStorageProviderType(providerType)
    : undefined;

  const form = useAppForm({
    defaultValues: {
      name: displayProviderType ? t(`${displayProviderType}.name`) : "",
      password: "",
      confirmPassword: "",
    },
    validators: {
      onSubmit: ZCreateVaultDetails,
    },
    onSubmit: async ({ value }) => {
      if (!providerType || submitting.current) return;
      // Avoid queuing a remote vault creation after the user leaves this form.
      if (
        !getStorageProvider(providerType)?.local &&
        !onlineManager.isOnline()
      ) {
        showErrorToast(new CustomError("STORAGE_UNREACHABLE"));
        return;
      }

      submitting.current = true;
      try {
        await settleMutation(
          mutateAsync({
            name: value.name,
            provider: providerType,
            config: config || {},
            password: value.password,
          }),
        );
      } finally {
        submitting.current = false;
      }
    },
  });

  return form;
}
