import { LogoMark } from "@blinkdisk/components/logo";
import type { StorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { cn } from "@blinkdisk/utils/class";
import { showErrorToast } from "@blinkdisk/utils/error-toast";
import { Trans } from "@blinkdisk/utils/i18n";
import kopiaLogo from "@desktop/assets/kopia.svg";
import { ImportVaultProviders } from "@desktop/components/dialogs/create-vault/cloudblink-import";
import { CreateVaultConfig } from "@desktop/components/dialogs/create-vault/config";
import { CreateVaultDetails } from "@desktop/components/dialogs/create-vault/details";
import { CreateVaultProviders } from "@desktop/components/dialogs/create-vault/providers";
import { UnlockVault } from "@desktop/components/dialogs/create-vault/unlock";
import { CreateVaultVariant } from "@desktop/components/dialogs/create-vault/variant";
import { providerIcons } from "@desktop/components/icons/providers";
import { useCreatingVault } from "@desktop/hooks/mutations/use-create-vault";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { useAccountId } from "@desktop/hooks/use-account-id";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useRef } from "react";

type CreateVaultDialogProps = {
  onOpenVault?: (vaultId: string) => Promise<boolean>;
};

export function CreateVaultDialog({ onOpenVault }: CreateVaultDialogProps) {
  const { t } = useAppTranslation("vault.createDialog");
  const { accountId } = useAccountId();
  const navigate = useNavigate();
  const { data: vaults } = useVaultList();
  const {
    isOpen,
    setIsOpen,
    options,
    setOptions,
    resetOptions,
    openCreateVault,
  } = useCreateVaultDialog();
  const {
    step,
    provider,
    config,
    autoSelectedProvider,
    importOrigin,
    importRepoId,
  } = options;
  const creating = useCreatingVault();
  const busy = creating || step === "CLOUD_CONNECT";
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isOpen) titleRef.current?.focus();
  }, [isOpen, step]);

  async function openVault(vaultId: string) {
    if (!accountId) return;
    try {
      if (onOpenVault) {
        if (!(await onOpenVault(vaultId))) return;
      } else {
        await navigate({
          to: "/$accountId/$vaultId",
          params: { accountId, vaultId },
        });
      }
      setIsOpen(false);
      if (onOpenVault) resetOptions();
    } catch (error) {
      showErrorToast(error);
    }
  }

  function selectProvider(newProvider: StorageProviderType) {
    setOptions({
      provider: newProvider,
      config: provider !== newProvider ? undefined : config,
      step: "CONFIG",
      autoSelectedProvider: false,
    });
  }

  function goBack() {
    if (importOrigin === "onboardingConfig") return setIsOpen(false);
    if (step === "PROVIDER" && importOrigin === "cloud") {
      return openCreateVault({
        step: "DETAILS",
        provider: "CLOUDBLINK",
        autoSelectedProvider: true,
      });
    }
    if (
      step === "PROVIDER" ||
      (step === "DETAILS" && provider === "CLOUDBLINK")
    ) {
      return openCreateVault();
    }
    setOptions({
      step: step === "CONFIG" ? "PROVIDER" : "CONFIG",
      importRepoId: undefined,
    });
  }

  const canGoBack =
    step !== "VARIANT" &&
    !autoSelectedProvider &&
    !(step === "PROVIDER" && importOrigin === "direct");
  const showImportLink =
    step === "VARIANT" || (step === "DETAILS" && autoSelectedProvider);
  const unlocking = step === "UNLOCK";
  const cloudPicker =
    step === "CLOUD_ACCOUNTS" ||
    step === "CLOUD_CONNECT" ||
    step === "CLOUD_VAULTS";
  const isChoosingStorage = step === "VARIANT" || step === "PROVIDER";
  const ProviderIcon =
    step === "CONFIG" && provider ? providerIcons[provider] : null;
  function title() {
    if (step === "CONFIG" && provider)
      return t(`vault:providers.${provider}.name`);
    if (step === "PROVIDER" && importOrigin) return <ImportTitle />;
    if (step === "PROVIDER") return t("providers.title");
    return t(vaults?.length ? "title.default" : "title.first");
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!busy) setIsOpen(open);
      }}
      onClosed={resetOptions}
    >
      <DialogContent
        showCloseButton={!busy}
        initialFocus={titleRef}
        className={cn(
          "ph-no-capture ph-mask",
          "flex flex-col gap-5 p-7 compact:py-5",
          unlocking || cloudPicker
            ? "w-120 compact:gap-4"
            : isChoosingStorage
              ? "w-176 compact:gap-3"
              : "w-132 compact:w-164 compact:gap-3",
        )}
      >
        {!unlocking && !cloudPicker && (
          <DialogHeader className="shrink-0 pr-9">
            <div className="flex items-center gap-2.5">
              {canGoBack && (
                <Button
                  aria-label={t("back")}
                  disabled={creating}
                  className="-my-1 -ml-2.5"
                  onClick={goBack}
                  variant="ghost"
                  size="icon-sm"
                >
                  <ArrowLeftIcon />
                </Button>
              )}
              {ProviderIcon && (
                <span aria-hidden="true">
                  <ProviderIcon className="size-7" />
                </span>
              )}
              <DialogTitle
                ref={titleRef}
                tabIndex={-1}
                className="text-[22px] outline-none"
              >
                {title()}
              </DialogTitle>
            </div>
            <DialogDescription
              className={cn(step !== "VARIANT" && !importOrigin && "sr-only")}
            >
              {importOrigin
                ? t(step === "CONFIG" ? "import.config" : "import.description")
                : t("description")}
            </DialogDescription>
          </DialogHeader>
        )}
        {step === "VARIANT" ? (
          <CreateVaultVariant
            selectCloud={() => {
              setOptions({
                provider: "CLOUDBLINK",
                config: undefined,
                step: "DETAILS",
                autoSelectedProvider: false,
              });
            }}
            selectCustom={() =>
              setOptions({ step: "PROVIDER", autoSelectedProvider: false })
            }
          />
        ) : cloudPicker || (step === "PROVIDER" && importOrigin) ? (
          <ImportVaultProviders
            step={step}
            titleRef={titleRef}
            selectProvider={selectProvider}
            onOpenVault={openVault}
          />
        ) : step === "PROVIDER" ? (
          <CreateVaultProviders selectProvider={selectProvider} />
        ) : step === "CONFIG" && isOpen ? (
          <CreateVaultConfig
            config={config}
            provider={provider}
            importOnly={!!importOrigin}
            onOpenExisting={openVault}
            onSubmit={(config, repoId) => {
              if (!repoId && importOrigin) return;
              setOptions({
                config,
                step: repoId === undefined ? "DETAILS" : "UNLOCK",
                importRepoId: repoId,
                autoSelectedProvider: false,
              });
            }}
          />
        ) : unlocking && provider && config && importRepoId ? (
          <UnlockVault
            titleRef={titleRef}
            onBack={goBack}
            provider={provider}
            config={config}
            repoId={importRepoId}
            fromSelection={importOrigin === "onboardingConfig"}
            onOpenVault={openVault}
          />
        ) : step === "DETAILS" ? (
          <CreateVaultDetails
            creating={creating}
            providerType={provider}
            onSubmit={() => setIsOpen(false)}
            config={config}
            autoSelectedProvider={autoSelectedProvider}
            onChangeStorage={() =>
              setOptions({
                step: "VARIANT",
                autoSelectedProvider: false,
              })
            }
          />
        ) : null}
        {showImportLink && (
          <p className="text-muted-foreground flex shrink-0 items-center justify-center gap-1.5 text-[13px]">
            {t("import.prompt")}
            <button
              type="button"
              disabled={creating}
              className="text-accent-foreground rounded-sm font-medium hover:underline disabled:opacity-50"
              onClick={() =>
                openCreateVault({
                  step: "PROVIDER",
                  importOrigin: autoSelectedProvider ? "cloud" : "variant",
                })
              }
            >
              {t("import.link")}
            </button>
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ImportTitle() {
  return (
    <Trans
      i18nKey="vault:createDialog.import.title"
      components={[
        <span
          key="kopia"
          className="mx-0.5 inline-flex items-center gap-1.5 align-top"
        >
          <img src={kopiaLogo} alt="" className="h-[1.05em] w-auto" />
          Kopia
        </span>,
        <span
          key="blinkdisk"
          className="ml-0.5 inline-flex items-center gap-1.5 align-top"
        >
          <LogoMark className="h-[1.25em] w-auto" />
          BlinkDisk
        </span>,
      ]}
    />
  );
}
