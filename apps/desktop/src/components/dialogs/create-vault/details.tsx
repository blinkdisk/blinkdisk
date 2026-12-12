import {
  getStorageProvider,
  type StorageProviderType,
} from "@blinkdisk/constants/providers";
import { useStore } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { Alert, AlertDescription, AlertTitle } from "@blinkdisk/ui/alert";
import { Button } from "@blinkdisk/ui/button";
import { Artwork } from "@desktop/components/artwork";
import {
  CloudBlinkSetup,
  CloudBlinkStorageNote,
} from "@desktop/components/dialogs/create-vault/storage-note";
import { providerIcons } from "@desktop/components/icons/providers";
import { useCreateVaultForm } from "@desktop/hooks/forms/use-create-vault-form";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useTheme } from "@desktop/hooks/use-theme";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeftRightIcon, KeyRoundIcon } from "lucide-react";
import { useId } from "react";

type CreateVaultDetailsProps = {
  creating: boolean;
  providerType?: StorageProviderType;
  onSubmit?: () => void;
  config?: ProviderConfig;
  autoSelectedProvider?: boolean;
  onChangeStorage?: () => void;
};

function getPasswordScore(password: string) {
  if (!password) return 0;

  let score = 0;
  if (password.length >= 14) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^a-zA-Z\d]/.test(password)) score++;

  return Math.min(score, 4);
}

export function PasswordStrengthMeter({
  dark,
  password,
}: {
  dark: boolean;
  password: string;
}) {
  const { t } = useAppTranslation("vault.createDialog.details");
  const score = getPasswordScore(password);
  const activeBars = password ? Math.max(score, 1) : 0;
  const colors = [
    dark ? "#454545" : "#ddd",
    "#ef4836",
    "#f6b44d",
    "#2b90ef",
    "#25c281",
  ];

  return (
    <div className="flex h-1 gap-1">
      <meter
        aria-label={t("password.strength")}
        value={activeBars}
        min={0}
        max={4}
        className="sr-only"
      />
      {[1, 2, 3, 4].map((bar) => (
        <div
          className="flex-1 rounded-full transition-colors"
          key={bar}
          style={{
            backgroundColor: bar <= activeBars ? colors[activeBars] : colors[0],
          }}
        />
      ))}
    </div>
  );
}

export function CreateVaultDetails(props: CreateVaultDetailsProps) {
  const navigate = useNavigate({ from: "/$accountId" });
  if (props.providerType !== "CLOUDBLINK")
    return <VaultDetailsForm {...props} />;

  return (
    <CloudBlinkSetup
      creating={props.creating}
      onChangeStorage={props.onChangeStorage}
      onViewPlan={async () => {
        await navigate({ to: "/$accountId/cloudblink" });
        props.onSubmit?.();
      }}
    >
      {() => <VaultDetailsForm {...props} />}
    </CloudBlinkSetup>
  );
}

function VaultDetailsForm({
  creating,
  providerType,
  onSubmit,
  config,
  autoSelectedProvider,
  onChangeStorage,
}: CreateVaultDetailsProps) {
  const { t } = useAppTranslation("vault.createDialog.details");
  const { dark } = useTheme();
  const { accountId } = useAccountId();
  const reconnectHintId = useId();
  const warningId = useId();

  const navigate = useNavigate({ from: "/$accountId" });

  const form = useCreateVaultForm({
    config,
    providerType,
    onSuccess: async (res) => {
      if (!accountId) return;

      await navigate({
        to: "/$accountId/$vaultId",
        params: {
          accountId,
          vaultId: res.vaultId,
        },
      });

      onSubmit?.();
    },
  });

  const password = useStore(form.store, (store) => store.values.password);
  const ProviderIcon = providerType ? providerIcons[providerType] : null;
  const destination =
    providerType &&
    getStorageProvider(providerType)?.local &&
    config &&
    "path" in config
      ? config.path
      : undefined;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (creating || form.state.isSubmitting) return;
        form.handleSubmit(e);
      }}
      className="flex shrink-0 flex-col gap-4 compact:gap-3"
    >
      {providerType === "CLOUDBLINK" ? (
        <div className="border-primary/20 from-accent/75 to-card flex items-center gap-3 rounded-xl border bg-linear-to-r p-3 pr-4 compact:py-2">
          <Artwork name="cloud" className="size-14 compact:size-11" />
          <div className="mr-auto grid gap-0.5">
            <p className="font-semibold">
              {t("vault:providers.CLOUDBLINK.name")}
            </p>
            <p className="text-muted-foreground text-[13px] leading-4">
              <CloudBlinkStorageNote />
            </p>
          </div>
          {autoSelectedProvider && (
            <Button
              disabled={creating}
              onClick={onChangeStorage}
              type="button"
              variant="secondary"
              size="sm"
              className="px-3 text-[13px]"
            >
              <ArrowLeftRightIcon />
              {t("storage.change")}
            </Button>
          )}
        </div>
      ) : ProviderIcon ? (
        <div className="bg-muted flex items-center gap-3 rounded-xl p-3.5 compact:py-2">
          <span aria-hidden="true">
            <ProviderIcon className="size-9" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold">
              {t(`vault:providers.${providerType}.name`)}
            </p>
            {destination && (
              <p
                className="text-muted-foreground truncate text-[13px]"
                title={destination}
              >
                {destination}
              </p>
            )}
          </div>
        </div>
      ) : null}
      <form.AppField name="name">
        {(field) => (
          <field.Text
            disabled={creating}
            label={{ title: t("name.label") }}
            aria-required
            placeholder={t("name.placeholder")}
          />
        )}
      </form.AppField>
      <div className="grid gap-4 compact:grid-cols-2 compact:gap-3">
        <div className="flex flex-col gap-2">
          <form.AppField name="password">
            {(field) => (
              <field.Password
                disabled={creating}
                label={{ title: t("password.label") }}
                aria-describedby={
                  providerType === "CLOUDBLINK"
                    ? warningId
                    : `${reconnectHintId} ${warningId}`
                }
                aria-required
                autoComplete="new-password"
                placeholder={t("password.placeholder")}
              />
            )}
          </form.AppField>
          <PasswordStrengthMeter dark={dark} password={password} />
        </div>
        <form.AppField
          name="confirmPassword"
          validators={{
            onChangeListenTo: ["password"],
            onChange: ({ value, fieldApi }) => {
              if (value !== fieldApi.form.getFieldValue("password"))
                return { code: "custom", message: "password_mismatch" };

              return undefined;
            },
          }}
        >
          {(field) => (
            <field.Password
              disabled={creating}
              label={{ title: t("confirmPassword.label") }}
              aria-required
              autoComplete="new-password"
              placeholder={t("confirmPassword.placeholder")}
            />
          )}
        </form.AppField>
      </div>
      {providerType !== "CLOUDBLINK" && (
        <p
          id={reconnectHintId}
          className="text-muted-foreground -mt-2 text-[13px] leading-5"
        >
          {t("password.reconnect")}
        </p>
      )}
      <Alert
        id={warningId}
        role="note"
        className="border-amber-500/25 bg-amber-500/7 text-amber-900 compact:py-2 dark:text-amber-200"
      >
        <KeyRoundIcon />
        <AlertTitle className="line-clamp-none font-semibold">
          {t("warning.title")}
        </AlertTitle>
        <AlertDescription className="text-[13px] leading-5 text-inherit">
          {t("warning.description")}
        </AlertDescription>
      </Alert>
      <form.AppForm>
        <form.Submit disabled={creating} className="mt-1 compact:mt-0">
          {t("submit")}
        </form.Submit>
      </form.AppForm>
    </form>
  );
}
