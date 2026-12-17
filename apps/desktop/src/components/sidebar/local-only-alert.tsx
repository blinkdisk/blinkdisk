import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { CloudBlinkLogo } from "@desktop/components/icons/cloudblink";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, XIcon } from "lucide-react";

export function SidebarLocalOnlyAlert() {
  const { t } = useAppTranslation("sidebar.localOnlyAlert");
  const [, setCloudBackupDismissedAt] = useAppStorage(
    "sidebarAlerts.dismissed.cloudBackup",
  );

  return (
    <div
      role="note"
      aria-label={t("sidebar:links.cloudblink")}
      className="surface relative rounded-[14px] p-3.5 compact:p-3"
    >
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("dismiss")}
        className="text-muted-foreground absolute right-2 top-2"
        onClick={() => setCloudBackupDismissedAt(new Date().toISOString())}
      >
        <XIcon />
      </Button>
      <div className="flex h-5 items-center pr-6">
        <CloudBlinkLogo className="h-[13px] w-auto max-w-full [&_path:nth-child(-n+2)]:fill-accent-foreground" />
      </div>
      <p className="text-muted-foreground mt-2.5 text-xs leading-relaxed compact:hidden">
        {t("description")}
      </p>
      <Button
        size="sm"
        nativeButton={false}
        render={<Link to="/$accountId/cloudblink" from="/$accountId" />}
        className="mt-3 h-8 w-full text-xs compact:mt-2"
      >
        {t("button")}
        <ArrowRightIcon className="size-3.5" />
      </Button>
    </div>
  );
}
