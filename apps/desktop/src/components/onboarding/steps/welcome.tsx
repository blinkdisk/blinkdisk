import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import { WelcomeScene } from "@desktop/components/onboarding/welcome-scene";
import { useAuthDialog } from "@desktop/hooks/state/use-auth-dialog";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { ArrowRightIcon, ImportIcon, LogInIcon } from "lucide-react";

export function OnboardingWelcome() {
  const { t } = useAppTranslation("onboarding.welcome");
  const { isOnlineAccount } = useAccountId();
  const { setView } = useOnboarding();
  const { openAuthDialog } = useAuthDialog();
  const { openImportVault } = useCreateVaultDialog();

  return (
    <WelcomeScene
      title={t("title")}
      description={t("description")}
      secondaryAction={
        <Button
          variant="ghost"
          size="sm"
          className="text-foreground/80 hover:text-foreground text-[13px]"
          onClick={openImportVault}
        >
          <ImportIcon />
          {t("importVault")}
        </Button>
      }
    >
      <Button size="xl" onClick={() => setView("folders")}>
        {t("start")}
        <ArrowRightIcon />
      </Button>
      {!isOnlineAccount ? (
        <Button
          size="xl"
          variant="secondary"
          onClick={() => openAuthDialog("login")}
        >
          <LogInIcon />
          {t("signIn")}
        </Button>
      ) : null}
    </WelcomeScene>
  );
}
