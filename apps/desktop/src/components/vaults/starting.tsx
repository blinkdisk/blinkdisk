import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import VaultIcon from "@desktop/components/icons/vault";
import { useVaultStatus } from "@desktop/hooks/queries/use-vault-status";
import { useTaskDialog } from "@desktop/hooks/state/use-task-dialog";
import { ScrollTextIcon } from "lucide-react";

export function VaultStarting() {
  const { t } = useAppTranslation("vault.starting");
  const { initTask } = useVaultStatus();
  const { openTaskDialog } = useTaskDialog();

  return (
    <div className="app-page flex min-h-0 flex-1 flex-col items-center overflow-y-auto">
      <div className="my-auto flex shrink-0 flex-col items-center text-center">
        <span aria-hidden="true">
          <VaultIcon className="size-20 drop-shadow-md" />
        </span>
        <h1 className="page-title mt-6" aria-live="polite">
          {t("title")}
        </h1>
        <p className="text-muted-foreground mt-2 text-sm">{t("description")}</p>
        {initTask && (
          <Button
            variant="secondary"
            size="sm"
            className="mt-6"
            onClick={() => openTaskDialog({ taskId: initTask })}
          >
            <ScrollTextIcon />
            {t("logs")}
          </Button>
        )}
      </div>
    </div>
  );
}
