import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { cn } from "@blinkdisk/utils/class";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useRefreshAccount } from "@desktop/hooks/use-refresh-account";
import { KeyRoundIcon } from "lucide-react";

export function SessionRecovery({ compact = false }: { compact?: boolean }) {
  const { t } = useAppTranslation("error.ACCOUNT_SESSION_UNAVAILABLE");
  const { openAuthDialog } = useAuthDialog();
  const { refresh, isPending } = useRefreshAccount();

  return (
    <Alert
      className={compact ? "rounded-[14px] p-3.5 compact:p-2.5" : "surface p-5"}
    >
      {!compact && <KeyRoundIcon />}
      <AlertTitle className="line-clamp-none font-semibold">
        {t("title")}
      </AlertTitle>
      <AlertDescription
        className={cn("mt-1 gap-3", compact && "text-xs leading-relaxed")}
      >
        <p>{t("description")}</p>
        <div className={cn("flex gap-2", compact && "w-full flex-col")}>
          <Button
            size="sm"
            onClick={() => openAuthDialog("login", "reconnect")}
          >
            {t("signIn")}
          </Button>
          <Button
            size="sm"
            variant={compact ? "ghost" : "secondary"}
            onClick={refresh}
            loading={isPending}
          >
            {t("cloudblink:page.retry")}
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}
