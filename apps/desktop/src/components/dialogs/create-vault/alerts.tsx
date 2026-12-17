import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { ConfigValidationError } from "@desktop/components/errors/config-validation";
import { VaultExistsError } from "@desktop/components/errors/vault-exists";
import type { ConfigIssue } from "@desktop/hooks/use-config-validation";
import { FolderSearchIcon } from "lucide-react";

type CreateVaultAlertsProps = {
  issue?: ConfigIssue;
  onOpenExisting?: (vaultId: string) => void;
};

export function CreateVaultAlerts({
  issue,
  onOpenExisting,
}: CreateVaultAlertsProps) {
  const { t } = useAppTranslation("vault.createDialog.config.import");
  if (!issue) return null;

  if (issue.code === "VAULT_VALIDATION_FAILED")
    return <ConfigValidationError message={issue.message} />;
  if (issue.code === "VAULT_ALREADY_EXISTS")
    return (
      <VaultExistsError
        name={issue.name}
        onOpen={onOpenExisting && (() => onOpenExisting(issue.id))}
      />
    );

  return (
    <Alert className="bg-muted">
      <FolderSearchIcon />
      <AlertTitle>{t("emptyTitle")}</AlertTitle>
      <AlertDescription className="text-[13px] leading-5">
        {t("emptyDescription")}
      </AlertDescription>
    </Alert>
  );
}
