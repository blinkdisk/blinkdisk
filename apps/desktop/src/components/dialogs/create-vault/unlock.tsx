import {
  getStorageProvider,
  type StorageProviderType,
} from "@blinkdisk/constants/providers";
import { useAppForm } from "@blinkdisk/forms/use-app-form";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ProviderConfig } from "@blinkdisk/schemas/providers";
import { ZCreateVaultDetails } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import { Checkbox } from "@blinkdisk/ui/checkbox";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { getErrorCode } from "@blinkdisk/utils/error";
import {
  importedBlinkDiskVaultId,
  matchesVaultCoreId,
} from "@blinkdisk/utils/vault-core-id";
import { Artwork } from "@desktop/components/artwork";
import { useCreateVault } from "@desktop/hooks/mutations/use-create-vault";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { onlineManager } from "@tanstack/react-query";
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CircleAlertIcon,
  ImportIcon,
} from "lucide-react";
import { type Ref, useId, useRef, useState } from "react";
import { toast } from "sonner";

type UnlockVaultProps = {
  titleRef: Ref<HTMLHeadingElement>;
  onBack: () => void;
  provider: StorageProviderType;
  config: ProviderConfig;
  repoId: string;
  fromSelection: boolean;
  onOpenVault: (vaultId: string) => Promise<void>;
};

const schema = ZCreateVaultDetails.omit({ confirmPassword: true });

function errorKey(error: unknown) {
  switch (getErrorCode(error)) {
    case "INVALID_PASSWORD":
      return "password";
    case "VAULT_NOT_FOUND":
      return "missing";
    case "INCORRECT_VAULT":
      return "changed";
    case "VAULT_ALREADY_EXISTS":
      return "duplicate";
    case "NOT_ALLOWED":
      return "account";
    default:
      return "unavailable";
  }
}

function vaultLocation(config: ProviderConfig) {
  if ("path" in config) return config.path;
  if ("bucket" in config || "container" in config) {
    const root = "bucket" in config ? config.bucket : config.container;
    return config.prefix ? [root, config.prefix].join("/") : root;
  }
}

export function UnlockVault({
  titleRef,
  onBack,
  provider,
  config,
  repoId,
  fromSelection,
  onOpenVault,
}: UnlockVaultProps) {
  const { t } = useAppTranslation("vault.createDialog.import");
  const providerName = t(`vault:providers.${provider}.name`);
  const { data: vaults } = useVaultList();
  const [issue, setIssue] = useState<
    ReturnType<typeof errorKey> | "offline" | null
  >(null);
  const errorId = useId();
  const maintenanceId = useId();
  const nativeVault = !!importedBlinkDiskVaultId(repoId);
  const [manageMaintenance, setManageMaintenance] = useState(false);
  const submitting = useRef(false);
  const existing = vaults?.find((vault) =>
    matchesVaultCoreId(vault.coreId, repoId),
  );
  const { mutateAsync, isPending } = useCreateVault(
    async ({ vaultId, maintenanceSetupFailed }) => {
      if (maintenanceSetupFailed) toast.warning(t("maintenanceError"));
      form.reset();
      await onOpenVault(vaultId);
    },
    provider,
  );
  const form = useAppForm({
    defaultValues: { name: providerName, password: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      if (submitting.current || existing) return;
      if (!getStorageProvider(provider)?.local && !onlineManager.isOnline()) {
        setIssue("offline");
        return;
      }
      submitting.current = true;
      setIssue(null);
      try {
        await mutateAsync({
          name: value.name.trim() || providerName,
          password: value.password,
          provider,
          config,
          importRepoId: repoId,
          ...(!nativeVault && manageMaintenance
            ? { manageMaintenance: true }
            : {}),
        });
      } catch (error) {
        setIssue(errorKey(error));
      } finally {
        submitting.current = false;
      }
    },
  });

  if (existing && !isPending)
    return (
      <div className="flex flex-col gap-4">
        <DialogHeader className="pr-8">
          <DialogTitle ref={titleRef} tabIndex={-1}>
            {t("vault:createDialog.config.existsError.title")}
          </DialogTitle>
          <DialogDescription role="status">
            {t("errors.duplicate")}
          </DialogDescription>
        </DialogHeader>
        <Button onClick={() => onOpenVault(existing.id)}>
          {t("vault:createDialog.config.existsError.open")}
        </Button>
      </div>
    );

  const location = vaultLocation(config);
  return (
    <>
      <DialogHeader className="flex-row items-center gap-3.5 pr-8">
        <Artwork name="key" className="-ml-1 size-16 compact:size-14" />
        <div className="min-w-0">
          <DialogTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-[23px] outline-none"
          >
            {t("unlock")}
          </DialogTitle>
          <DialogDescription className="mt-1 flex min-w-0 items-center text-[13px]">
            <span
              dir="rtl"
              className="truncate text-left"
              title={location ?? providerName}
            >
              <bdi className={location ? "ph-mask" : undefined}>
                {location ?? providerName}
              </bdi>
            </span>
          </DialogDescription>
        </div>
      </DialogHeader>
      <form
        className="flex min-w-0 shrink-0 flex-col gap-4 compact:gap-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!form.state.isSubmitting) void form.handleSubmit();
        }}
      >
        <form.AppField name="name">
          {(field) => (
            <field.Text
              disabled={isPending}
              label={{ title: t("name") }}
              aria-required
              autoComplete="off"
              maxLength={30}
            />
          )}
        </form.AppField>
        <form.AppField
          name="password"
          listeners={{
            onChange: () => {
              if (issue === "password") setIssue(null);
            },
          }}
        >
          {(field) => (
            <field.Password
              disabled={isPending}
              label={{ title: t("password") }}
              placeholder={t("placeholder")}
              autoComplete="current-password"
              aria-invalid={issue === "password" || undefined}
              aria-describedby={issue === "password" ? errorId : undefined}
              aria-required
            />
          )}
        </form.AppField>
        {issue && (
          <div
            id={errorId}
            role="alert"
            className="text-destructive flex items-start gap-2 text-[13px] leading-5"
          >
            <CircleAlertIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            {t(`errors.${issue}`)}
          </div>
        )}
        {nativeVault ? (
          <p className="text-muted-foreground text-[13px] leading-5">
            {t("maintenanceExisting")}
          </p>
        ) : (
          <label
            htmlFor={maintenanceId}
            className="flex items-start gap-3 rounded-lg border px-3.5 py-3"
          >
            <Checkbox
              id={maintenanceId}
              checked={manageMaintenance}
              onCheckedChange={setManageMaintenance}
              disabled={isPending}
              className="mt-0.5"
            />
            <span>
              <span className="block text-sm font-medium">
                {t("maintenance")}
              </span>
              <span className="text-muted-foreground mt-1 block text-[13px] leading-5">
                {t(
                  manageMaintenance ? "maintenanceEnabled" : "maintenanceKeep",
                )}
              </span>
            </span>
          </label>
        )}
        <div className="text-muted-foreground flex items-start gap-2.5 text-[13px] leading-5">
          <CalendarClockIcon
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0"
          />
          <div>
            <p>{t("schedule")}</p>
            {fromSelection && <p>{t("selection")}</p>}
          </div>
        </div>
        <div className="mt-1 flex gap-3">
          <Button
            type="button"
            disabled={isPending}
            aria-label={t("vault:createDialog.back")}
            variant="secondary"
            onClick={onBack}
          >
            <ArrowLeftIcon />
            {t("back")}
          </Button>
          <form.AppForm>
            <form.Submit disabled={isPending} className="flex-1">
              <ImportIcon />
              {t("submit")}
            </form.Submit>
          </form.AppForm>
        </div>
      </form>
    </>
  );
}
