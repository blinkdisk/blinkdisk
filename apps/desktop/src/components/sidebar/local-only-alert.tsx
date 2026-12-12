import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { Artwork } from "@desktop/components/artwork";
import { useAppStorage } from "@desktop/hooks/use-app-storage";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon, XIcon } from "lucide-react";

export function SidebarLocalOnlyAlert() {
  const { t } = useAppTranslation("sidebar.localOnlyAlert");
  const [, setCloudBackupDismissedAt] = useAppStorage(
    "sidebarAlerts.dismissed.cloudBackup",
  );

  return (
    <div className="relative overflow-hidden rounded-[14px] border border-primary/15 bg-linear-to-br from-accent to-card p-3.5 compact:p-3">
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("dismiss")}
        className="text-muted-foreground absolute right-2 top-2"
        onClick={() => setCloudBackupDismissedAt(new Date().toISOString())}
      >
        <XIcon />
      </Button>
      <Artwork name="cloud" className="mb-1 size-13 compact:hidden" />
      <p className="pr-3 text-[13px] font-semibold">{t("title")}</p>
      <p className="text-muted-foreground mt-1 text-xs leading-relaxed compact:hidden">
        {t("description")}
      </p>
      <Link
        to="/$accountId/cloudblink"
        from="/$accountId"
        className="text-accent-foreground mt-2.5 flex items-center gap-1 text-xs font-semibold hover:underline underline-offset-3"
      >
        {t("button")}
        <ArrowRightIcon className="size-3.5" />
      </Link>
    </div>
  );
}
