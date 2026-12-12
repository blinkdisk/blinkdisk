import { TRIAL_DAYS } from "@blinkdisk/constants/space";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import { PasswordStrengthMeter } from "@desktop/components/dialogs/create-vault/details";
import { CloudBlinkSetup } from "@desktop/components/dialogs/create-vault/storage-note";
import { useOnboardingProgress } from "@desktop/components/onboarding/progress";
import {
  OnboardingHeading,
  OnboardingSection,
} from "@desktop/components/onboarding/step";
import { useCreateVaultForm } from "@desktop/hooks/forms/use-create-vault-form";
import { useCreatingVault } from "@desktop/hooks/mutations/use-create-vault";
import { useOnboarding } from "@desktop/hooks/state/use-onboarding";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useFirstBackup } from "@desktop/hooks/use-first-backup";
import { useTheme } from "@desktop/hooks/use-theme";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRightIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";

export function OnboardingPassword() {
  const { storage, setView } = useOnboarding();
  const creating = useCreatingVault();
  if (storage !== "CLOUDBLINK")
    return <PasswordForm trial={false} creating={creating} />;
  return (
    <CloudBlinkSetup
      creating={creating}
      onChangeStorage={() => setView("storage")}
    >
      {(trial) => <PasswordForm trial={trial} creating={creating} />}
    </CloudBlinkSetup>
  );
}

function PasswordForm({
  trial,
  creating,
}: {
  trial: boolean;
  creating: boolean;
}) {
  const { t } = useAppTranslation("onboarding.password");
  const { dark } = useTheme();
  const { accountId } = useAccountId();
  const { storage, provider, config } = useOnboarding();
  const { selected } = useOnboardingProgress().folderSelection;
  const { startFirstBackup } = useFirstBackup();
  const navigate = useNavigate();

  const [hasSavedPassword, setHasSavedPassword] = useState(false);

  const form = useCreateVaultForm({
    providerType: storage === "CLOUDBLINK" ? "CLOUDBLINK" : provider,
    config: storage === "CLOUDBLINK" ? undefined : config,
    onSuccess: async ({ vaultId }) => {
      if (!accountId) return;

      void startFirstBackup(vaultId, selected);

      await navigate({
        to: "/onboarding/$accountId/$vaultId",
        params: { accountId, vaultId },
        replace: true,
      });
    },
  });

  const password = useStore(form.store, (store) => store.values.password);

  return (
    <>
      <OnboardingHeading
        title={t(storage === "CUSTOM" ? "custom.title" : "title")}
        description={t(
          storage === "CUSTOM" ? "custom.description" : "description",
        )}
      />
      <OnboardingSection className="compact:mt-3.5 mt-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              creating ||
              !hasSavedPassword ||
              form.state.isSubmitting ||
              !selected.length
            )
              return;
            form.handleSubmit(e);
          }}
          className="ph-no-capture ph-mask compact:grid-cols-2 compact:gap-3 grid grid-cols-1 gap-4"
        >
          <div className="flex flex-col gap-2">
            <form.AppField
              name="password"
              listeners={{ onChange: () => setHasSavedPassword(false) }}
            >
              {(field) => (
                <field.Password
                  disabled={creating}
                  className="ph-no-capture ph-mask"
                  autoFocus
                  label={{ title: t("password.label") }}
                  placeholder={t("password.placeholder")}
                />
              )}
            </form.AppField>
            <PasswordStrengthMeter dark={dark} password={password || ""} />
          </div>
          <form.AppField
            name="confirmPassword"
            validators={{
              onChangeListenTo: ["password"],
              onChange: ({ value, fieldApi }) =>
                value !== fieldApi.form.getFieldValue("password")
                  ? { code: "custom", message: "password_mismatch" }
                  : undefined,
            }}
          >
            {(field) => (
              <field.Password
                disabled={creating}
                className="ph-no-capture ph-mask"
                label={{ title: t("confirmPassword.label") }}
                placeholder={t("confirmPassword.placeholder")}
              />
            )}
          </form.AppField>
          <Alert
            variant="warn"
            className="col-span-full text-amber-800 dark:text-amber-400"
          >
            <TriangleAlertIcon />
            <AlertTitle>{t("warning.title")}</AlertTitle>
            <AlertDescription className="text-[0.8125rem] text-current!">
              {t("warning.description")}
            </AlertDescription>
            <label
              htmlFor="has-saved-password"
              className="text-foreground col-span-full mt-3 flex items-center gap-3 border-t border-amber-500/20 pt-3 font-medium"
            >
              <Checkbox
                id="has-saved-password"
                disabled={creating || !password}
                checked={hasSavedPassword}
                onCheckedChange={(checked) => setHasSavedPassword(!!checked)}
              />
              {t("warning.confirm")}
            </label>
          </Alert>
          <form.AppForm>
            <form.Submit
              size="lg"
              className="col-span-full mt-1 w-full"
              disabled={creating || !hasSavedPassword || !selected.length}
            >
              {t("submit")}
            </form.Submit>
          </form.AppForm>
        </form>
        {trial && (
          <p className="text-muted-foreground compact:mt-1.5 mt-3 text-center text-[0.8125rem] leading-5 text-balance">
            {t("trial", { days: TRIAL_DAYS })}{" "}
            <a
              href={`${process.env.MARKETING_URL}/cloudblink?ref=desktop#pricing`}
              target="_blank"
              rel="noreferrer"
              className="text-accent-foreground inline-flex items-center gap-0.5 rounded font-medium hover:underline"
            >
              {t("plans")}
              <ArrowUpRightIcon className="size-3.5" />
            </a>
          </p>
        )}
      </OnboardingSection>
    </>
  );
}
