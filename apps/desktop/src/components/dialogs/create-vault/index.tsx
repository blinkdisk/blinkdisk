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
import { CreateVaultConfig } from "@desktop/components/dialogs/create-vault/config";
import { CreateVaultDetails } from "@desktop/components/dialogs/create-vault/details";
import { CreateVaultProviders } from "@desktop/components/dialogs/create-vault/providers";
import { CreateVaultVariant } from "@desktop/components/dialogs/create-vault/variant";
import { providerIcons } from "@desktop/components/icons/providers";
import { useCreatingVault } from "@desktop/hooks/mutations/use-create-vault";
import { useVaultList } from "@desktop/hooks/queries/use-vault-list";
import {
  type CreateVaultStep,
  useCreateVaultDialog,
} from "@desktop/hooks/state/use-create-vault-dialog";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useRef } from "react";

const backButton: Record<CreateVaultStep, CreateVaultStep> = {
  VARIANT: "VARIANT",
  PROVIDER: "VARIANT",
  CONFIG: "PROVIDER",
  DETAILS: "CONFIG",
};

export function CreateVaultDialog() {
  const { t } = useAppTranslation("vault.createDialog");
  const { data: vaults } = useVaultList();
  const { isOpen, setIsOpen, options, setOptions, resetOptions } =
    useCreateVaultDialog();
  const { step, provider, config, autoSelectedProvider } = options;
  const creating = useCreatingVault();
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (isOpen) titleRef.current?.focus();
  }, [isOpen, step]);

  const canGoBack = step !== "VARIANT" && !autoSelectedProvider;
  const isChoosingStorage = step === "VARIANT" || step === "PROVIDER";
  const ProviderIcon =
    step === "CONFIG" && provider ? providerIcons[provider] : null;
  const title =
    step === "CONFIG" && provider
      ? t(`vault:providers.${provider}.name`)
      : step === "PROVIDER"
        ? t("providers.title")
        : vaults?.length
          ? t("title.default")
          : t("title.first");

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!creating) setIsOpen(open);
      }}
      onClosed={resetOptions}
    >
      <DialogContent
        showCloseButton={!creating}
        initialFocus={titleRef}
        className={cn(
          "ph-no-capture ph-mask",
          "flex flex-col gap-5 p-7 compact:gap-3 compact:py-5",
          isChoosingStorage ? "w-176" : "w-132 compact:w-164",
        )}
      >
        <DialogHeader className="shrink-0 pr-9">
          <div className="flex items-center gap-2.5">
            {canGoBack && (
              <Button
                aria-label={t("back")}
                disabled={creating}
                className="-my-1 -ml-2.5"
                onClick={() =>
                  setOptions({
                    step:
                      step === "DETAILS" && provider === "CLOUDBLINK"
                        ? "VARIANT"
                        : backButton[step],
                  })
                }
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
              {title}
            </DialogTitle>
          </div>
          <DialogDescription
            className={step === "VARIANT" ? undefined : "sr-only"}
          >
            {t("description")}
          </DialogDescription>
        </DialogHeader>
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
        ) : step === "PROVIDER" ? (
          <CreateVaultProviders
            selectProvider={(newProvider) => {
              setOptions({
                provider: newProvider,
                config: provider !== newProvider ? undefined : config,
                step: "CONFIG",
                autoSelectedProvider: false,
              });
            }}
          />
        ) : step === "CONFIG" ? (
          <CreateVaultConfig
            config={config}
            provider={provider}
            onSubmit={(config) => {
              setOptions({
                config,
                step: "DETAILS",
                autoSelectedProvider: false,
              });
            }}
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
      </DialogContent>
    </Dialog>
  );
}
