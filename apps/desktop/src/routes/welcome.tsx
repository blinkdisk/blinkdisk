import { LOCAL_ACCOUNT_ID } from "@blinkdisk/constants/account";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { Artwork } from "@desktop/components/artwork";
import { WelcomeScene } from "@desktop/components/onboarding/welcome-scene";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { createFileRoute } from "@tanstack/react-router";
import { BellIcon, CloudIcon, KeyRoundIcon, LogInIcon } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/welcome")({
  component: RouteComponent,
});

const accountFeatures = [
  { key: "cloudblink", icon: CloudIcon },
  { key: "sync", icon: KeyRoundIcon },
  { key: "notifications", icon: BellIcon },
] as const;

function RouteComponent() {
  const { t } = useAppTranslation("auth.welcome");
  const { openAuthDialog } = useAuthDialog();
  const navigate = Route.useNavigate();
  const [isSkipDialogOpen, setIsSkipDialogOpen] = useState(false);

  async function skipAuth() {
    await window.electron.store.set("hasSkippedAuth", true);
    await window.electron.store.set("currentAccountId", LOCAL_ACCOUNT_ID);

    navigate({
      to: "/$accountId",
      params: { accountId: LOCAL_ACCOUNT_ID },
      replace: true,
    });
  }

  return (
    <WelcomeScene title={t("title")} description={t("description")}>
      <Button onClick={() => openAuthDialog("login")} size="xl">
        <LogInIcon />
        {t("signIn")}
      </Button>
      <Button
        onClick={() => setIsSkipDialogOpen(true)}
        size="xl"
        variant="secondary"
      >
        {t("skip")}
      </Button>

      <Dialog open={isSkipDialogOpen} onOpenChange={setIsSkipDialogOpen}>
        <DialogContent className="w-112">
          <DialogHeader>
            <Artwork name="drive" className="mb-2 size-16" />
            <DialogTitle>{t("skipDialog.title")}</DialogTitle>
            <DialogDescription>{t("skipDialog.description")}</DialogDescription>
          </DialogHeader>
          <ul className="my-6 grid gap-3">
            {accountFeatures.map(({ key, icon: Icon }) => (
              <li key={key} className="flex items-center gap-3">
                <Icon className="text-muted-foreground size-4 shrink-0" />
                {t(`skipDialog.points.${key}`)}
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              onClick={() => setIsSkipDialogOpen(false)}
              variant="secondary"
            >
              {t("skipDialog.cancel")}
            </Button>
            <Button onClick={skipAuth}>{t("skipDialog.continue")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WelcomeScene>
  );
}
