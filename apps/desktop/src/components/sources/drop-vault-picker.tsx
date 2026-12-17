import { resolveStorageProviderType } from "@blinkdisk/constants/providers";
import { useAppTranslation } from "@blinkdisk/hooks/use-app-translation";
import type { ZVaultType } from "@blinkdisk/schemas/vault";
import { Button } from "@blinkdisk/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@blinkdisk/ui/dialog";
import { ProviderArt } from "@desktop/components/vaults/provider-art";
import { useCreateVaultDialog } from "@desktop/hooks/state/use-create-vault-dialog";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { useRef } from "react";

type Props = {
  vaults: ZVaultType[];
  count: number;
  onChoose: (vaultId: string) => void;
  onCancel: () => void;
};

export function DropVaultPicker({ vaults, count, onChoose, onCancel }: Props) {
  const { t } = useAppTranslation("folder.dropzone");
  const { openCreateVault } = useCreateVaultDialog();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <DialogContent
        initialFocus={titleRef}
        className="ph-no-capture ph-mask flex max-h-[calc(100dvh-2rem)] w-108 flex-col gap-5 p-7"
      >
        <DialogHeader className="pr-7">
          <DialogTitle ref={titleRef} tabIndex={-1} className="outline-none">
            {t(
              vaults.length
                ? "vault:home.chooseVault"
                : "vault:home.createVault",
            )}
          </DialogTitle>
          <DialogDescription>
            {vaults.length ? t("review", { count }) : t("empty")}
          </DialogDescription>
        </DialogHeader>
        {vaults.length ? (
          <div className="-m-1 grid min-h-0 grid-cols-1 gap-2 overflow-y-auto p-1">
            {vaults.map(({ id, name, provider }) => (
              <button
                type="button"
                key={id}
                className="bg-card hover:bg-muted flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition-colors"
                onClick={() => onChoose(id)}
              >
                <ProviderArt provider={provider} className="size-9" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate font-medium" title={name}>
                    {name}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {t(
                      `vault:providers.${resolveStorageProviderType(provider)}.name`,
                    )}
                  </span>
                </span>
                <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
              </button>
            ))}
          </div>
        ) : (
          <Button
            onClick={() => {
              onCancel();
              openCreateVault();
            }}
          >
            <PlusIcon />
            {t("vault:home.createVault")}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
