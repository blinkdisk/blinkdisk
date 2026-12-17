import { cn } from "@blinkdisk/utils/class";
import { CreateVaultAlerts } from "@desktop/components/dialogs/create-vault/alerts";
import {
  ProviderSubmitButton,
  type ProviderSubmitButtonProps,
} from "@desktop/components/forms/providers/submit-button";
import type { ConfigIssue } from "@desktop/hooks/use-config-validation";
import type { ReactNode } from "react";

type StorageFormProps = ProviderSubmitButtonProps & {
  form: {
    state: { isSubmitting: boolean };
    handleSubmit: () => Promise<void>;
  };
  issue?: ConfigIssue;
  onOpenExisting?: (vaultId: string) => void;
  className?: string;
  children: ReactNode;
};

export function StorageForm({
  action,
  form,
  issue,
  onOpenExisting,
  className,
  children,
}: StorageFormProps) {
  const connected = issue?.code === "VAULT_ALREADY_EXISTS";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!connected && !form.state.isSubmitting) void form.handleSubmit();
      }}
      className={cn(
        "ph-no-capture ph-mask flex w-full flex-col gap-4",
        className,
      )}
    >
      {children}
      <CreateVaultAlerts issue={issue} onOpenExisting={onOpenExisting} />
      {!connected && <ProviderSubmitButton action={action} form={form} />}
    </form>
  );
}
