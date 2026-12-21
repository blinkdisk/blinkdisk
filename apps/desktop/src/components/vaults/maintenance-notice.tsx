import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { useVaultMaintenance } from "@desktop/hooks/queries/core/use-vault-maintenance";
import { maintenanceNotice } from "@desktop/lib/maintenance";
import { useNavigate } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";

export function MaintenanceNotice() {
  const { t } = useAppTranslation("settings.vault.maintenance");
  const { data } = useVaultMaintenance();
  const navigate = useNavigate({ from: "/$accountId/$vaultId" });
  if (!data?.attention) return null;
  const reason = maintenanceNotice(data);
  if (!reason) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-5 py-4"
    >
      <div className="flex min-w-52 flex-1 items-start gap-3">
        <CircleAlertIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="text-sm font-medium">{t("attention")}</p>
          <p className="text-muted-foreground mt-1 text-[13px] leading-5">
            {t(`issues.${reason}`)}
          </p>
        </div>
      </div>
      <Button
        size="sm"
        variant="secondary"
        onClick={() =>
          navigate({
            to: "/$accountId/$vaultId/settings",
            search: { maintenance: true },
          })
        }
      >
        {t("review")}
      </Button>
    </div>
  );
}
